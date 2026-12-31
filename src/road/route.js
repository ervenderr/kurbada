// The road as a line you can ask questions about. Distances `s` are metres from the start; offsets are metres from the
// centre line, positive to the right when facing the finish. Yaw 0 faces +Z. Positive curvature bends left.
import { ROUTE } from '../config.js';

const CELL = 40; // metres; size of the lookup squares used to find the nearest piece of road
const HALF = ROUTE.laneWidth + ROUTE.shoulder;
const BLEND = 45; // metres over which the natural ground meets the road

const mod = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createRoute({ points, grid, sourceLength }, heights) {
  const count = points.length / 3;
  if (!Number.isInteger(count) || count < 3) throw new Error('route.json has no usable points');
  if (heights.length !== grid.rows * grid.cols) throw new Error('heights.bin does not match route.json');
  const S = new Float64Array(count);
  for (let i = 1; i < count; i++) S[i] = S[i - 1] + Math.hypot(points[i * 3] - points[i * 3 - 3], points[i * 3 + 2] - points[i * 3 - 1]);
  const length = S[count - 1];
  const spacing = length / (count - 1);
  const yaws = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const a = Math.max(0, i - 1) * 3;
    const b = Math.min(count - 1, i + 1) * 3;
    const yaw = Math.atan2(points[b] - points[a], points[b + 2] - points[a + 2]);
    yaws[i] = i ? yaws[i - 1] + mod(yaw - yaws[i - 1]) : yaw; // unwrapped, so it can be blended
  }
  const bends = yaws.map((_, i) => (yaws[Math.min(count - 1, i + 2)] - yaws[Math.max(0, i - 2)]) / ((Math.min(count - 1, i + 2) - Math.max(0, i - 2)) * spacing));

  const cells = new Map();
  const key = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  for (let i = 0; i < count; i++) {
    const k = key(points[i * 3], points[i * 3 + 2]);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(i);
  }

  // Everything about the road at `s`. Past either end it holds the end's values.
  function at(s, out = {}) {
    const f = Math.max(0, Math.min(count - 1.000001, s / spacing));
    const i = Math.floor(f);
    const t = f - i;
    const mix = (k) => points[i * 3 + k] + (points[i * 3 + 3 + k] - points[i * 3 + k]) * t;
    out.x = mix(0);
    out.y = mix(1);
    out.z = mix(2);
    out.yaw = yaws[i] + (yaws[i + 1] - yaws[i]) * t;
    out.curvature = bends[i] + (bends[i + 1] - bends[i]) * t;
    out.grade = (points[i * 3 + 4] - points[i * 3 + 1]) / spacing;
    return out;
  }

  // The world position `offset` metres to the right of the centre line.
  function place(s, offset, out = {}) {
    at(s, out);
    out.x -= Math.cos(out.yaw) * offset;
    out.z += Math.sin(out.yaw) * offset;
    return out;
  }

  function closest(i, x, z, best) {
    const a = i * 3;
    const dx = points[a + 3] - points[a];
    const dz = points[a + 5] - points[a + 2];
    const t = Math.max(0, Math.min(1, ((x - points[a]) * dx + (z - points[a + 2]) * dz) / (dx * dx + dz * dz)));
    const ex = x - points[a] - dx * t;
    const ez = z - points[a + 2] - dz * t;
    const d2 = ex * ex + ez * ez;
    if (d2 >= best.d2) return;
    best.d2 = d2;
    best.s = (i + t) * spacing;
    best.offset = Math.sign(dx * ez - dz * ex || 1) * Math.sqrt(d2);
  }

  // Nearest point on the road. Pass the last `s` as `hint` when following something: it is faster and cannot jump
  // to another bend. Without a hint it returns null when the road is more than `reach` metres away.
  function project(x, z, hint, reach = 80) {
    const best = { d2: Infinity, s: 0, offset: 0 };
    if (hint !== undefined) {
      const mid = Math.round(hint / spacing);
      for (let i = Math.max(0, mid - 20); i < Math.min(count - 1, mid + 20); i++) closest(i, x, z, best);
      return best;
    }
    const n = Math.ceil(reach / CELL);
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (const i of cells.get(`${cx + a},${cz + b}`) ?? []) if (i < count - 1) closest(i, x, z, best);
    return best.d2 <= reach * reach ? best : null;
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

  // Height of what you see and stand on: road level near the road, natural ground away from it.
  function groundHeight(x, z) {
    const near = project(x, z, undefined, HALF + BLEND);
    if (!near) return surveyHeight(x, z);
    const road = at(near.s).y;
    const t = Math.max(0, Math.min(1, (Math.abs(near.offset) - HALF) / BLEND));
    return road + (surveyHeight(x, z) - road) * t * t * (3 - 2 * t);
  }

  return { length, sourceLength, laneWidth: ROUTE.laneWidth, halfWidth: ROUTE.laneWidth, shoulder: ROUTE.shoulder, grid, at, place, project, surveyHeight, groundHeight };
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
