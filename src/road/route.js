// The road as a line you can ask questions about. Distances `s` are metres from the start; offsets are metres from the
// centre line, positive to the right when facing the finish. Yaw 0 faces +Z. Positive curvature bends left.
import { ROUTE } from '../config.js';
import { PROFILE } from './config.js';
import { createLand, createNatural } from './land.js';
import { bump, createProfile } from './profile.js';

const CELL = 40; // metres; size of the lookup squares used to find the nearest piece of road
const ALL = 1e9;

const mod = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// `lead` counts the points before the start and after the finish: drawn, but not part of the ride.
export function createRoute({ points, grid, sourceLength, lead = { before: 0, after: 0 } }, heights) {
  const total = points.length / 3;
  const first = lead.before;
  const end = total - 1 - lead.after; // row of the finish
  if (!Number.isInteger(total) || end - first < 2) throw new Error('route.json has no usable points');
  if (heights.length !== grid.rows * grid.cols) throw new Error('heights.bin does not match route.json');
  let length = 0;
  for (let i = first + 1; i <= end; i++) length += Math.hypot(points[i * 3] - points[i * 3 - 3], points[i * 3 + 2] - points[i * 3 - 1]);
  const spacing = length / (end - first);
  const column = (k) => Float64Array.from({ length: total }, (_, i) => points[i * 3 + k]);
  const [X, Y, Z] = [column(0), column(1), column(2)];
  const YAW = new Float64Array(total);
  for (let i = 0; i < total; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(total - 1, i + 1);
    const yaw = Math.atan2(X[b] - X[a], Z[b] - Z[a]);
    YAW[i] = i ? YAW[i - 1] + mod(yaw - YAW[i - 1]) : yaw; // unwrapped, so it can be blended
  }
  const BEND = YAW.map((_, i) => (YAW[Math.min(total - 1, i + 2)] - YAW[Math.max(0, i - 2)]) / ((Math.min(total - 1, i + 2) - Math.max(0, i - 2)) * spacing));

  const cells = new Map();
  const key = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  for (let i = 0; i < total - 1; i++) {
    const k = key(X[i], Z[i]);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(i);
  }

  // Everything about the road at `s`; y is the centre line's. Past either end it holds the end's values.
  function at(s, out = {}) {
    const f = Math.max(first, Math.min(end - 0.000001, first + s / spacing));
    const i = Math.floor(f);
    const t = f - i;
    out.x = X[i] + (X[i + 1] - X[i]) * t;
    out.y = Y[i] + (Y[i + 1] - Y[i]) * t;
    out.z = Z[i] + (Z[i + 1] - Z[i]) * t;
    out.yaw = YAW[i] + (YAW[i + 1] - YAW[i]) * t;
    out.curvature = BEND[i] + (BEND[i + 1] - BEND[i]) * t;
    out.grade = (Y[i + 1] - Y[i]) / spacing;
    return out;
  }

  // The world position `offset` metres to the right of the centre line, on the drawn surface out to the strip's edge.
  function place(s, offset, out = {}) {
    at(s, out);
    const f = Math.max(first, Math.min(end - 0.000001, first + s / spacing));
    out.x -= Math.cos(out.yaw) * offset;
    out.y += profile.heightAt(Math.floor(f), f % 1, offset);
    out.z += Math.sin(out.yaw) * offset;
    return out;
  }

  // Tries the piece of road from row i to i + 1. `f` is a row number with a fraction.
  function closest(i, x, z, best) {
    const dx = X[i + 1] - X[i];
    const dz = Z[i + 1] - Z[i];
    const t = Math.max(0, Math.min(1, ((x - X[i]) * dx + (z - Z[i]) * dz) / (dx * dx + dz * dz)));
    const ex = x - X[i] - dx * t;
    const ez = z - Z[i] - dz * t;
    const d2 = ex * ex + ez * ez;
    if (d2 >= best.d2) return;
    best.d2 = d2;
    best.f = i + t;
    best.right = dx * ez - dz * ex;
  }
  const finish = (best) => {
    best.d = Math.sqrt(best.d2);
    best.offset = best.right < 0 ? -best.d : best.d;
    best.s = (best.f - first) * spacing;
    return best;
  };

  function search(x, z, reach, from, to) {
    const best = { d2: ALL, f: 0, right: 0 };
    const n = Math.ceil(reach / CELL);
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (const i of cells.get(`${cx + a},${cz + b}`) ?? []) if (i >= from && i < to) closest(i, x, z, best);
    return best.d2 <= reach * reach ? finish(best) : null;
  }

  function nearestFrom(row, x, z, range = 3, from = 0, to = total - 1) {
    const best = { d2: ALL, f: 0, right: 0 };
    for (let i = Math.max(from, row - range); i < Math.min(to, row + range); i++) closest(i, x, z, best);
    return finish(best);
  }

  // Nearest point on the road. Pass the last `s` as `hint` when following something: it is faster and cannot jump
  // to another bend. Without a hint it returns null when the road is more than `reach` metres away.
  function project(x, z, hint, reach = 80) {
    if (hint === undefined) return search(x, z, reach, first, end);
    return nearestFrom(Math.max(first, Math.min(end, first + Math.round(hint / spacing))), x, z, 20, first, end);
  }

  // Height of the natural ground from the survey grid, treetops included.
  function surveyHeight(x, z) {
    const c = Math.max(0, Math.min(grid.cols - 1.001, (x - grid.x) / grid.dx));
    const r = Math.max(0, Math.min(grid.rows - 1.001, (z - grid.z) / grid.dz));
    const j = Math.floor(c);
    const i = Math.floor(r);
    const h = (a, b) => heights[(i + a) * grid.cols + j + b] / 10;
    const u = c - j;
    const v = r - i;
    return h(0, 0) * (1 - v) * (1 - u) + h(1, 0) * v * (1 - u) + h(0, 1) * (1 - v) * u + h(1, 1) * v * u;
  }

  const line = { count: total, first, end, spacing, X, Y, Z, YAW, BEND, SIN: YAW.map(Math.sin), COS: YAW.map(Math.cos), nearestFrom };
  const natural = createNatural(grid, heights);
  const profile = createProfile(line, natural);
  const land = createLand({ line, profile, natural });

  // Height of what you see and stand on: the road strip, or the ground around it.
  function groundHeight(x, z) {
    const near = search(x, z, PROFILE.half, 0, total - 1);
    if (!near) return land.height(x, z);
    const i = Math.min(total - 2, Math.floor(near.f));
    const t = near.f - i;
    return Y[i] + (Y[i + 1] - Y[i]) * t + profile.heightAt(i, t, near.offset);
  }

  return {
    length, sourceLength, laneWidth: ROUTE.laneWidth, halfWidth: ROUTE.laneWidth, shoulder: ROUTE.shoulder, grid, at, place, project, surveyHeight, groundHeight, bump,
    line, profile, land, // for src/road/ only
  };
}

export async function loadRoute(base = 'route/') {
  const get = async (name) => {
    const response = await fetch(base + name);
    if (!response.ok) throw new Error(`Could not load ${name}: ${response.status}`);
    return response;
  };
  const [json, bin] = await Promise.all([get('route.json').then((r) => r.json()), get('heights.bin').then((r) => r.arrayBuffer())]);
  return createRoute(json, new Int16Array(bin));
}
