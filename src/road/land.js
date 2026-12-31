// The shape of the ground outside the road strip. Hills come from the survey; around the road they are cut back or
// filled so no bank is steeper than it could stand. Heights live on a world-aligned 2 m lattice, in 32 m squares, and
// everything (meshes, groundHeight) reads that lattice, so what you stand on is what is drawn.
import { FAR, LAND, PROFILE } from './config.js';
import { clamp, lerp, noise, smoothstep } from './noise.js';
import { COLUMNS } from './profile.js';

const { cell, step, reach } = LAND;
const N = cell / step;
const ROW = N + 3; // one extra sample all round, for normals
const HALF = PROFILE.half;
const JOIN = 2.5; // a little more than one lattice square
const cellKey = (i, j) => (i + 2048) * 4096 + j + 2048;

// The survey as a smooth surface, treetop noise softened, with invented ridges beyond its edge.
export function createNatural(grid, heights) {
  const { rows, cols } = grid;
  const at = (r, c) => heights[clamp(r, 0, rows - 1) * cols + clamp(c, 0, cols - 1)] / 10;
  const w = (t) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6];
  const maxX = grid.x + (cols - 1) * grid.dx;
  const maxZ = grid.z + (rows - 1) * grid.dz;

  function survey(x, z) {
    const c = (clamp(x, grid.x, maxX) - grid.x) / grid.dx;
    const r = (clamp(z, grid.z, maxZ) - grid.z) / grid.dz;
    const j = Math.floor(c);
    const i = Math.floor(r);
    const u = w(c - j);
    const v = w(r - i);
    let h = 0;
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) h += at(i + a - 1, j + b - 1) * v[a] * u[b];
    return h;
  }

  return function natural(x, z) {
    const h = survey(x, z);
    const out = Math.hypot(Math.max(grid.x - x, x - maxX, 0), Math.max(grid.z - z, z - maxZ, 0));
    if (!out) return h;
    // folded noise makes ridges; bending its input keeps them off the grid's straight lines
    const bx = x * 0.83 - z * 0.56 + noise(x / 2300, z / 2300) * 700;
    const bz = x * 0.56 + z * 0.83 + noise(x / 2300 + 7, z / 2300) * 700;
    const crest = (size, seed) => 1 - Math.sqrt(noise(bx / size + seed, bz / size - seed) ** 2 + 0.012);
    const ridges = crest(FAR.ridge, 3) ** 2 * 0.72 + crest(FAR.ridge / 2.6, 9) * 0.28;
    const peak = lerp(FAR.west, FAR.east, smoothstep(-5000, 5500, x - z * 0.35));
    return lerp(h, 120 + peak * ridges, smoothstep(0, FAR.rise, out));
  };
}

// line: { count, X, Y, Z, SIN, COS, nearestFrom(row, x, z) }. profile: from createProfile.
export function createLand({ line, profile, natural }) {
  const { count, X, Y, Z } = line;
  const last = COLUMNS.length - 1;
  const edges = [-1, 1].map((side) => Float32Array.from({ length: count }, (_, i) => Y[i] + profile.columnHeight(i, last, side)));
  const steep = Float32Array.from({ length: count }, (_, i) => lerp(...LAND.cutSlope, noise(i / 45) * 0.5 + 0.5));
  const cells = new Map();
  const corridor = new Map(); // square -> the row of its nearest point on the road

  for (let i = 0; i < count; i++) {
    const n = Math.ceil(reach / cell);
    const ci = Math.floor(X[i] / cell);
    const cj = Math.floor(Z[i] / cell);
    for (let a = -n; a <= n; a++) {
      for (let b = -n; b <= n; b++) {
        const d = Math.hypot((ci + a + 0.5) * cell - X[i], (cj + b + 0.5) * cell - Z[i]);
        if (d > reach) continue;
        const k = cellKey(ci + a, cj + b);
        const known = corridor.get(k);
        if (!known || d < known.d) corridor.set(k, { i: ci + a, j: cj + b, d, row: i });
      }
    }
  }

  // Bumps too small for the survey to show.
  const rough = (x, z) => noise(x / LAND.rough.size[0], z / LAND.rough.size[0]) * LAND.rough.height[0] + noise(x / LAND.rough.size[1], z / LAND.rough.size[1]) * LAND.rough.height[1];

  // Road points close enough to shape a square, thinned to one in two.
  function around(cx, cz) {
    const found = [];
    const far = reach + cell;
    for (let i = 0; i < count; i += 2) if (Math.abs(X[i] - cx) < far && Math.abs(Z[i] - cz) < far) found.push(i);
    return found;
  }

  // Height, distance from the road and how much earth was moved, at one point.
  function shape(x, z, rows, out) {
    const hill = natural(x, z);
    let nearest = Infinity;
    let row = 0;
    let lo = -Infinity;
    let hi = Infinity;
    for (const i of rows) {
      const dx = x - X[i];
      const dz = z - Z[i];
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < nearest) {
        nearest = d;
        row = i;
      }
      const right = d > 0.01 ? (dz * line.SIN[i] - dx * line.COS[i]) / d : 0;
      const edge = lerp(edges[0][i], edges[1][i], right * 0.5 + 0.5);
      const run = Math.max(0, d - HALF);
      lo = Math.max(lo, edge - LAND.fillSlope * run);
      hi = Math.min(hi, edge + steep[i] * run);
    }
    if (nearest > reach) {
      out.h = hill + rough(x, z);
      out.d = Math.min(nearest, 200);
      out.moved = 0;
      return out;
    }
    let h = lo > hi ? (lo + hi) / 2 : clamp(hill, lo, hi);
    const at = line.nearestFrom(row, x, z);
    if (at.d < HALF + LAND.merge) {
      const side = at.offset < 0 ? 0 : 1;
      const i = Math.floor(at.f);
      const edge = lerp(edges[side][i], edges[side][Math.min(count - 1, i + 1)], at.f - i);
      const run = at.d - HALF;
      // straight from the strip's edge to JOIN metres out, so the lattice passes exactly through the edge
      const on = Math.max(run, JOIN);
      const more = side ? on - run : run - on;
      const beyond = run < JOIN ? natural(x - line.COS[i] * more, z + line.SIN[i] * more) : hill;
      const near = edge + (clamp(beyond - edge, -LAND.fillSlope * on, steep[i] * on) * run) / on;
      h = lerp(near, h, smoothstep(HALF + JOIN - 0.5, HALF + LAND.merge, at.d));
    }
    out.h = h + rough(x, z) * smoothstep(HALF + JOIN, HALF + 14, at.d);
    out.d = at.d;
    out.moved = clamp((hill - h) / 3, -1, 1);
    return out;
  }

  // Samples kept in a square: every one near the road, every other one further out, corners only outside the corridor.
  const spacingOf = (i, j) => {
    const known = corridor.get(cellKey(i, j));
    if (!known) return N;
    return known.d > LAND.coarse ? 2 : 1;
  };

  // Samples that are not kept go on the straight lines and flat triangles between those that are, and so do sides
  // facing a coarser square. Then the drawn mesh, the lattice and the neighbours all agree exactly.
  function thin(h, i, j) {
    const own = spacingOf(i, j);
    const n = (a, b) => (b + 1) * ROW + a + 1;
    for (const [di, dj, from, stride] of [[0, -1, n(0, 0), 1], [0, 1, n(0, N), 1], [-1, 0, n(0, 0), ROW], [1, 0, n(N, 0), ROW]]) {
      const other = spacingOf(i + di, j + dj);
      if (other <= own) continue;
      for (let a = 0; a < N; a++) {
        const start = from + Math.floor(a / other) * other * stride;
        h[from + a * stride] = lerp(h[start], h[start + other * stride], (a % other) / other);
      }
    }
    if (own === 2) {
      for (let b = 0; b <= N; b++) {
        for (let a = 0; a <= N; a++) {
          if (a % 2 && b % 2) h[n(a, b)] = (h[n(a + 1, b - 1)] + h[n(a - 1, b + 1)]) / 2;
          else if (a % 2) h[n(a, b)] = (h[n(a - 1, b)] + h[n(a + 1, b)]) / 2;
          else if (b % 2) h[n(a, b)] = (h[n(a, b - 1)] + h[n(a, b + 1)]) / 2;
        }
      }
    }
  }

  // One 32 m square of the lattice: heights, distances and moved earth, with a border one sample wide.
  function square(i, j) {
    const k = cellKey(i, j);
    let s = cells.get(k);
    if (s) return s;
    s = { h: new Float32Array(ROW * ROW), d: new Float32Array(ROW * ROW), moved: new Float32Array(ROW * ROW) };
    const rows = around((i + 0.5) * cell, (j + 0.5) * cell);
    const out = {};
    for (let b = 0; b < ROW; b++) {
      for (let a = 0; a < ROW; a++) {
        shape(i * cell + (a - 1) * step, j * cell + (b - 1) * step, rows, out);
        const n = b * ROW + a;
        s.h[n] = out.h;
        s.d[n] = out.d;
        s.moved[n] = out.moved;
      }
    }
    s.every = spacingOf(i, j);
    thin(s.h, i, j);
    cells.set(k, s);
    return s;
  }

  // Interpolates a square of heights as its two triangles do.
  const blend = (h00, h10, h01, h11, u, v) => (u + v <= 1 ? h00 + (h10 - h00) * u + (h01 - h00) * v : h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v));

  // Corner of the coarse ground outside the corridor.
  const farHeight = (x, z) => natural(x, z) + rough(x, z);

  // A stored value (h or moved) between lattice points.
  function sample(name, i, j, x, z) {
    const values = square(i, j)[name];
    const u = x / step - i * N;
    const v = z / step - j * N;
    const a = Math.min(N - 1, Math.floor(u));
    const b = Math.min(N - 1, Math.floor(v));
    const n = (b + 1) * ROW + a + 1;
    return blend(values[n], values[n + 1], values[n + ROW], values[n + ROW + 1], u - a, v - b);
  }

  function height(x, z) {
    const i = Math.floor(x / cell);
    const j = Math.floor(z / cell);
    if (corridor.has(cellKey(i, j))) return sample('h', i, j, x, z);
    const [x0, z0] = [i * cell, j * cell];
    return blend(farHeight(x0, z0), farHeight(x0 + cell, z0), farHeight(x0, z0 + cell), farHeight(x0 + cell, z0 + cell), x / cell - i, z / cell - j);
  }

  const moved = (x, z) => sample('moved', Math.floor(x / cell), Math.floor(z / cell), x, z);

  return { height, moved, square, farHeight, corridor, inCorridor: (i, j) => corridor.has(cellKey(i, j)), N, ROW };
}
