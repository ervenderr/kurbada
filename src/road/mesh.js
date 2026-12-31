// Turns the road profile and the ground lattice into triangles. No three.js here, so tests can check the result.
// Positions are relative to an origin that is a multiple of 64 m, so textures line up between pieces.
import { FAR, LAND, PROFILE, SURFACE } from './config.js';
import { hash } from './noise.js';
import { COLUMNS, PAVED, isConcrete } from './profile.js';

const { cell, step } = LAND;
const HALF = PROFILE.half;
const FLAP = 0.9; // how far the strip carries on under the ground, so no gap can show
export const ORIGIN = 64;
export const snap = (v) => Math.floor(v / ORIGIN) * ORIGIN;

const builder = (extra) => ({ position: [], normal: [], extra: Object.fromEntries(extra.map((k) => [k, []])), index: [] });
const finish = ({ position, normal, extra, index }, x, z) => ({
  x, z, index: new Uint32Array(index), position: new Float32Array(position), normal: new Float32Array(normal),
  extra: Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, new Float32Array(v)])),
});

// The road strip from row `from` to row `to`. `every` thins the rows and `columns` picks from COLUMNS.
// extra.road = offset, metres along from extra.base, concrete, ditch depth 0..1. extra.base = whole 64 m pieces.
export function* buildStrip(route, from, to, { every = 1, columns = COLUMNS.map((_, i) => i) } = {}) {
  const { line, profile } = route;
  const out = builder(['road', 'base', 'ground']);
  const ox = snap(line.X[from]);
  const oz = snap(line.Z[from]);
  const base = Math.floor(((from - line.first) * line.spacing) / ORIGIN);
  const across = [...columns.slice(1).reverse().map((c) => [c, -1]), ...columns.map((c) => [c, 1])];
  const width = across.length + 2; // plus a flap at each edge, tucked under the ground
  const last = line.count - 1;
  const rows = [];
  for (let i = from; i < to; i += every) rows.push(i);
  rows.push(to);
  const y = (i, c, side) => line.Y[i] + profile.columnHeight(i, c, side);
  for (const [r, i] of rows.entries()) {
    const s = (i - line.first) * line.spacing;
    const before = Math.max(0, i - 1);
    const after = Math.min(last, i + 1);
    const run = (after - before) * line.spacing;
    let moved = 0;
    const add = (offset, height, nx, ny, nz, c, side) => {
      out.position.push(line.X[i] - line.COS[i] * offset - ox, height, line.Z[i] + line.SIN[i] * offset - oz);
      out.normal.push(nx, ny, nz);
      const o = Math.abs(offset);
      out.extra.road.push(offset, s - base * ORIGIN, isConcrete(s) ? 1 : 0, profile.ditchAt(i, side < 0 ? 0 : 1));
      out.extra.base.push(base);
      out.extra.ground.push(o, c === COLUMNS.length - 1 ? moved : o > PAVED ? 0.35 : 0);
    };
    for (const [k, [c, side]] of across.entries()) {
      const offset = COLUMNS[c] * side;
      const height = y(i, c, side);
      const [lc, ls] = across[Math.max(0, k - 1)];
      const [rc, rs] = across[Math.min(across.length - 1, k + 1)];
      let flap = 0; // height of the strip's hidden edge, just under the ground
      let nx;
      let ny;
      let nz;
      if (c === COLUMNS.length - 1) {
        // match the ground's shading where the two meet
        const px = line.X[i] - line.COS[i] * offset;
        const pz = line.Z[i] + line.SIN[i] * offset;
        nx = (route.land.height(px - step, pz) - route.land.height(px + step, pz)) / (2 * step);
        nz = (route.land.height(px, pz - step) - route.land.height(px, pz + step)) / (2 * step);
        ny = 1;
        flap = route.land.height(px - line.COS[i] * FLAP * side, pz + line.SIN[i] * FLAP * side) - 0.08;
        moved = route.land.moved(px, pz);
      } else {
        const slope = (y(i, rc, rs) - y(i, lc, ls)) / (COLUMNS[rc] * rs - COLUMNS[lc] * ls);
        const grade = (y(after, c, side) - y(before, c, side)) / run;
        // right is (-cos, sin), forward is (sin, cos)
        nx = slope * line.COS[i] - grade * line.SIN[i];
        nz = -slope * line.SIN[i] - grade * line.COS[i];
        ny = 1;
      }
      const l = Math.hypot(nx, ny, nz);
      if (k === 0) add(offset - FLAP, flap, nx / l, ny / l, nz / l, c, side);
      add(offset, height, nx / l, ny / l, nz / l, c, side);
      if (k === across.length - 1) add(offset + FLAP, flap, nx / l, ny / l, nz / l, c, side);
    }
    if (r) {
      const a = (r - 1) * width;
      const b = r * width;
      for (let k = 0; k < width - 1; k++) out.index.push(a + k, a + k + 1, b + k, a + k + 1, b + k + 1, b + k);
    }
    if (r % 6 === 5) yield;
  }
  return finish(out, ox, oz);
}

// Adds one 32 m square of ground, clipped where the road strip covers it. `every` thins the 2 m lattice.
// skirt(di, dj) says whether the side facing that neighbour needs a flap to hide a change of detail.
function addSquare(out, route, ox, oz, i, j, every, skirt) {
  const { land } = route;
  const { h, d, moved } = land.square(i, j);
  const { N, ROW } = land;
  const n = N / every + 1;
  const start = out.position.length / 3;
  const push = (x, y, z, nx, nz, dist, earth) => {
    const l = Math.hypot(nx, 1, nz);
    out.position.push(x, y, z);
    out.normal.push(nx / l, 1 / l, nz / l);
    out.extra.ground.push(dist, earth);
    return out.position.length / 3 - 1;
  };
  for (let b = 0; b < n; b++) {
    for (let a = 0; a < n; a++) {
      const k = (b * every + 1) * ROW + a * every + 1;
      push(i * cell + a * every * step - ox, h[k], j * cell + b * every * step - oz, (h[k - 1] - h[k + 1]) / (2 * step), (h[k - ROW] - h[k + ROW]) / (2 * step), d[k], moved[k]);
    }
  }
  const { position: P, normal: M } = out;
  const G = out.extra.ground;
  const cuts = new Map();
  const cut = (p, q) => {
    const id = p < q ? p * 1e6 + q : q * 1e6 + p;
    if (cuts.has(id)) return cuts.get(id);
    const t = (HALF - G[p * 2]) / (G[q * 2] - G[p * 2]);
    const mix = (A, w, o) => A[p * w + o] + (A[q * w + o] - A[p * w + o]) * t;
    const v = push(mix(P, 3, 0), mix(P, 3, 1), mix(P, 3, 2), mix(M, 3, 0) / mix(M, 3, 1), mix(M, 3, 2) / mix(M, 3, 1), HALF, mix(G, 2, 1));
    cuts.set(id, v);
    return v;
  };
  const seen = (v) => G[v * 2] >= HALF;
  const triangle = (...v) => {
    const kept = v.filter(seen).length;
    if (!kept) return;
    if (kept === 3) {
      out.index.push(...v);
      return;
    }
    const shape = [];
    for (let e = 0; e < 3; e++) {
      const [p, q] = [v[e], v[(e + 1) % 3]];
      if (seen(p)) shape.push(p);
      if (seen(p) !== seen(q)) shape.push(cut(p, q));
    }
    for (let e = 2; e < shape.length; e++) out.index.push(shape[0], shape[e - 1], shape[e]);
  };
  for (let b = 0; b < n - 1; b++) {
    for (let a = 0; a < n - 1; a++) {
      const v = start + b * n + a;
      triangle(v, v + n, v + 1);
      triangle(v + 1, v + n, v + n + 1);
    }
  }
  const flap = (first, stride, flip) => {
    for (let a = 0; a < n - 1; a++) {
      const p = start + first + a * stride;
      const q = p + stride;
      if (!seen(p) || !seen(q)) continue;
      const low = [p, q].map((v) => {
        const w = push(P[v * 3], P[v * 3 + 1] - every * 0.8, P[v * 3 + 2], 0, 0, G[v * 2], G[v * 2 + 1]);
        for (let o = 0; o < 3; o++) M[w * 3 + o] = M[v * 3 + o];
        return w;
      });
      if (flip) out.index.push(p, low[0], q, q, low[0], low[1]);
      else out.index.push(p, q, low[0], q, low[1], low[0]);
    }
  };
  if (skirt(0, -1)) flap(0, 1, false);
  if (skirt(0, 1)) flap((n - 1) * n, 1, true);
  if (skirt(-1, 0)) flap(0, n, true);
  if (skirt(1, 0)) flap(n - 1, n, false);
}

// extra.ground = distance from the road, moved earth (1 cut away .. -1 filled in).
export function* buildGround(route, squares, every) {
  const out = builder(['ground']);
  const own = new Set(squares.map(({ i, j }) => `${i},${j}`));
  const ox = snap(squares[0].i * cell);
  const oz = snap(squares[0].j * cell);
  for (const { i, j } of squares) {
    route.land.square(i, j); // the slow part, kept for next time
    yield;
    addSquare(out, route, ox, oz, i, j, Math.max(every, route.land.square(i, j).every), (di, dj) => !own.has(`${i + di},${j + dj}`));
    yield;
  }
  return finish(out, ox, oz);
}

// Everything outside the corridor: 32 m squares, then 64 m, then 128 m beyond the survey. One piece per block.
// Roughly how far a point is from the road, good to 50 m once it is a few hundred metres away.
function awayFrom(line, x, z) {
  let best = Infinity;
  for (let i = 0; i < line.count; i += 25) best = Math.min(best, (line.X[i] - x) ** 2 + (line.Z[i] - z) ** 2);
  return Math.sqrt(best);
}

export function* buildFar(route) {
  const { land, grid, line } = route;
  const inside = (x, z) => x >= grid.x && x + FAR.cell <= grid.x + (grid.cols - 1) * grid.dx && z >= grid.z && z + FAR.cell <= grid.z + (grid.rows - 1) * grid.dz;
  const sizes = new Map();
  const sizeAt = (x, z) => {
    if (!inside(x, z)) return FAR.cell;
    const k = `${x},${z}`;
    if (!sizes.has(k)) {
      sizes.set(k, awayFrom(line, x + FAR.cell / 2, z + FAR.cell / 2) < FAR.coarse ? cell : cell * 2);
    }
    return sizes.get(k);
  };
  for (let bz = -FAR.z; bz < FAR.z; bz += FAR.block) {
    for (let bx = -FAR.x; bx < FAR.x; bx += FAR.block) {
      const out = builder(['ground']);
      for (let z = bz; z < bz + FAR.block; z += FAR.cell) {
        for (let x = bx; x < bx + FAR.block; x += FAR.cell) {
          const size = sizeAt(x, z);
          const n = FAR.cell / size;
          const edge = [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([a, b]) => sizeAt(x + a * FAR.cell, z + b * FAR.cell) !== size);
          for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) addFar(out, route, bx, bz, x + a * size, z + b * size, size, edge);
        }
        yield null;
      }
      yield finish(out, bx, bz);
    }
  }
}

function addFar(out, { land, line }, ox, oz, x, z, size, flaps) {
  const i = x / cell;
  const j = z / cell;
  if (size === cell && land.inCorridor(i, j)) return;
  const at = out.at ??= new Map(); // corners shared inside a block
  const corner = (cx, cz) => {
    const k = `${cx},${cz}`;
    if (at.has(k)) return at.get(k);
    const h = land.farHeight(cx, cz);
    const nx = (land.farHeight(cx - 24, cz) - land.farHeight(cx + 24, cz)) / 48;
    const nz = (land.farHeight(cx, cz - 24) - land.farHeight(cx, cz + 24)) / 48;
    const l = Math.hypot(nx, 1, nz);
    out.position.push(cx - ox, h, cz - oz);
    out.normal.push(nx / l, 1 / l, nz / l);
    out.extra.ground.push(awayFrom(line, cx, cz), 0);
    at.set(k, out.position.length / 3 - 1);
    return out.position.length / 3 - 1;
  };
  const v = [corner(x, z), corner(x + size, z), corner(x, z + size), corner(x + size, z + size)];
  out.index.push(v[0], v[2], v[1], v[1], v[2], v[3]);
  const flap = (p, q) => {
    const low = [p, q].map((c) => {
      const { position: P, normal: M } = out;
      P.push(P[c * 3], P[c * 3 + 1] - size / 4, P[c * 3 + 2]);
      M.push(M[c * 3], M[c * 3 + 1], M[c * 3 + 2]);
      out.extra.ground.push(out.extra.ground[c * 2], 0);
      return P.length / 3 - 1;
    });
    out.index.push(p, q, low[0], q, low[1], low[0]);
  };
  const open = (a, b) => flaps || land.inCorridor(i + a, j + b);
  if (open(0, -1)) flap(v[0], v[1]);
  if (open(1, 0)) flap(v[1], v[3]);
  if (open(0, 1)) flap(v[3], v[2]);
  if (open(-1, 0)) flap(v[2], v[0]);
}

// Raised markers along the centre line: a low wedge every few metres. extra.color for a plain material.
export function buildStuds(route, from, to) {
  const { line } = route;
  const out = builder(['color']);
  const ox = snap(line.X[from]);
  const oz = snap(line.Z[from]);
  const p = {};
  const start = Math.ceil(((from - line.first) * line.spacing) / SURFACE.studs) * SURFACE.studs;
  for (let s = start; s < Math.min(route.length, (to - line.first) * line.spacing); s += SURFACE.studs) {
    if (s < 0 || hash(s, 5) < 0.18) continue; // some have been knocked off
    route.place(s, 0, p);
    const [sin, cos] = [Math.sin(p.yaw), Math.cos(p.yaw)];
    const add = (r, y, f, normal, shade) => {
      out.position.push(p.x - cos * r + sin * f - ox, p.y + y + p.grade * f, p.z + sin * r + cos * f - oz);
      out.normal.push(...normal);
      out.extra.color.push(...shade);
    };
    const top = [0.42, 0.4, 0.33];
    const lens = [0.95, 0.5, 0.06];
    const quad = (points, normal, shade) => {
      const v = out.position.length / 3;
      for (const [r, y, f] of points) add(r, y, f, normal, shade);
      out.index.push(v, v + 1, v + 2, v, v + 2, v + 3);
    };
    // r is right, f is forward; wound to face outwards
    quad([[-0.04, 0.019, -0.025], [0.04, 0.019, -0.025], [0.04, 0.019, 0.025], [-0.04, 0.019, 0.025]], [0, 1, 0], top);
    quad([[-0.05, -0.004, -0.055], [0.05, -0.004, -0.055], [0.04, 0.019, -0.025], [-0.04, 0.019, -0.025]], [-sin * 0.6, 0.8, -cos * 0.6], lens);
    quad([[0.05, -0.004, 0.055], [-0.05, -0.004, 0.055], [-0.04, 0.019, 0.025], [0.04, 0.019, 0.025]], [sin * 0.6, 0.8, cos * 0.6], lens);
    quad([[0.05, -0.004, -0.055], [0.05, -0.004, 0.055], [0.04, 0.019, 0.025], [0.04, 0.019, -0.025]], [-cos * 0.6, 0.8, sin * 0.6], top);
    quad([[-0.05, -0.004, 0.055], [-0.05, -0.004, -0.055], [-0.04, 0.019, -0.025], [-0.04, 0.019, 0.025]], [cos * 0.6, 0.8, -sin * 0.6], top);
  }
  return finish(out, ox, oz);
}

// Which rows and which ground squares belong to each chunk. The first and last also get the road outside the ride.
export function divide(route, chunkLength) {
  const { line, land, length } = route;
  const n = Math.ceil(length / chunkLength);
  const rowAt = (k) => (k <= 0 ? 0 : k >= n ? line.count - 1 : line.first + Math.round((k * chunkLength) / line.spacing));
  const chunks = Array.from({ length: n }, (_, k) => ({ from: rowAt(k), to: rowAt(k + 1), squares: [] }));
  for (const square of land.corridor.values()) {
    const k = Math.floor(((square.row - line.first) * line.spacing) / chunkLength);
    chunks[Math.max(0, Math.min(n - 1, k))].squares.push(square);
  }
  return chunks;
}

export function run(steps) {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}
