// Shapes the bikes are made of: lofts through cross-sections, bevelled plates, and smooth skins around distance fields.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { curve, patch, steps } from '../vehicles/geometry.js';

const TAU = Math.PI * 2;
const pow = (v, e) => Math.sign(v) * Math.abs(v) ** e;
const PLACE = { // [along, across, up] -> [x, y, z]
  z: (t, a, u) => [a, u, t],
  x: (t, a, u) => [t, u, a],
  y: (t, a, u) => [a, t, u],
};

// A closed skin through sections [along, centre across, centre up, half width, half height, squareness (2 is an ellipse)].
// `axis` is the direction of `along`. `arc` limits it to part of the way round and `span` to part of its length, so a
// stripe follows the same surface as the body under it.
export function loft(b, axis, rows, { around = 28, along = 6, arc = [0, TAU], span, inside = false } = {}) {
  const sorted = [...rows].sort((p, q) => p[0] - q[0]);
  const at = [1, 2, 3, 4, 5].map((k) => curve(sorted.map((r) => [r[0], r[k] ?? 2.4])));
  const [first, last] = span ?? [sorted[0][0], sorted.at(-1)[0]];
  const fn = (t, v) => {
    const [ca, cu, w, h, n] = at.map((f) => f(t));
    return PLACE[axis](t, ca + w * pow(Math.cos(v), 2 / n), cu + h * pow(Math.sin(v), 2 / n));
  };
  const mid = (first + last) / 2;
  return patch(fn, steps(first, last, Math.max(2, b.n((sorted.length - 1) * along))), steps(...arc, Math.max(6, b.n(around))), { from: PLACE[axis](mid, at[0](mid), at[1](mid)), inside });
}

// A creased body panel. Each station is a line of [x, y, z] corners and all have the same number: smooth from station to
// station, straight from corner to corner. Returns the surface (u: station, v: corner) -> [x, y, z].
export function sheet(stations) {
  const last = stations[0].length - 1;
  const corners = stations[0].map((_, c) => [0, 1, 2].map((a) => curve(stations.map((s, i) => [i, s[c][a]]))));
  return (u, v) => {
    const c = Math.max(0, Math.min(last - 1, Math.floor(v)));
    return [0, 1, 2].map((a) => THREE.MathUtils.lerp(corners[c][a](u), corners[c + 1][a](u), v - c));
  };
}
// The panels between corners `from` and `to` of a sheet, each with its own normals so the creases stay sharp.
export function panels(b, surface, [u0, u1], [from, to], { along = 4, lift = 0 } = {}) {
  const us = steps(u0, u1, Math.max(2, b.n((u1 - u0) * along)));
  return mergeGeometries(steps(from, to, to - from).slice(0, -1).map((c) => patch(surface, us, [c, c + 1], { from: [0, ...surface((u0 + u1) / 2, (from + to) / 2).slice(1)], lift })));
}
// A four-sided piece lying on a sheet: lamps, stripes, badges' backgrounds. Corners [u, v] go round it.
export function inlay(b, surface, [p, q, r, s], lift = 0.003) {
  const { lerp } = THREE.MathUtils;
  const fn = (i, j) => surface(...[0, 1].map((a) => lerp(lerp(p[a], q[a], i), lerp(s[a], r[a], i), j)));
  return patch(fn, steps(0, 1, b.n(8)), steps(0, 1, b.n(5)), { from: [0, ...fn(0.5, 0.5).slice(1)], lift });
}

// A flat plate with bevelled edges, drawn in x, y and `depth` thick along z.
export function plate(points, depth, bevel = 0.0015, holes = []) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const [x, y, r] of holes) shape.holes.push(new THREE.Path().absarc(x, y, r, 0, TAU, true));
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 12 });
  return g.translate(0, 0, bevel - depth / 2);
}

// Points of a rounded outline: an ellipse whose corners grow squarer with `n`.
export const outline = (w, h, n = 2, count = 40) => steps(0, TAU, count).slice(0, -1).map((a) => [w * pow(Math.cos(a), 2 / n), h * pow(Math.sin(a), 2 / n)]);

// Revolves [along, radius] points round the X axis.
export function turned(b, points, sides = 20) {
  const rows = points.map(([x, r]) => new THREE.Vector2(Math.max(r, 1e-5), x));
  return new THREE.LatheGeometry(rows, b.n(sides)).rotateZ(-Math.PI / 2);
}

// Distance to a limb that goes from radius ra to rb.
export function limb([ax, ay, az], [bx, by, bz], ra, rb = ra) {
  const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
  const inv = 1 / (dx * dx + dy * dy + dz * dz || 1);
  return (x, y, z) => {
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) * inv));
    return Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - ra - (rb - ra) * t;
  };
}
// Distance to a box with corners rounded by r; `turn` is a rotation about X.
export function pad([cx, cy, cz], [w, h, d], r, turn = 0) {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return (x, y, z) => {
    const [v, u] = [y - cy, z - cz];
    const qx = Math.abs(x - cx) - w + r;
    const qy = Math.abs(v * c + u * s) - h + r;
    const qz = Math.abs(u * c - v * s) - d + r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
  };
}
// Joins shapes with a fillet of size k.
export const blend = (k, ...parts) => (x, y, z) => {
  let d = parts[0](x, y, z);
  for (let i = 1; i < parts.length; i++) {
    const e = parts[i](x, y, z);
    const h = Math.max(k - Math.abs(d - e), 0) / k;
    d = Math.min(d, e) - h * h * k * 0.25;
  }
  return d;
};

// The surface where distance() is 0, as a smooth mesh with cells of `size` (naive surface nets).
export function skin(distance, [lo, hi], size) {
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / size) + 1);
  const field = new Float32Array(n[0] * n[1] * n[2]);
  const id = (i, j, k) => (k * n[1] + j) * n[0] + i;
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) field[id(i, j, k)] = distance(lo[0] + i * size, lo[1] + j * size, lo[2] + k * size);

  const vertex = new Int32Array(field.length).fill(-1);
  const position = [];
  const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const offsets = corners.map(([a, b, c]) => id(a, b, c));
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const first = id(i, j, k);
    const inside = field[first] < 0;
    let crossed = false;
    for (let c = 1; c < 8 && !crossed; c++) crossed = field[first + offsets[c]] < 0 !== inside;
    if (!crossed) continue; // nearly all of them
    const d = offsets.map((o) => field[first + o]);
    const sum = [0, 0, 0];
    let count = 0;
    for (const [p, q] of edges) {
      if (d[p] < 0 === d[q] < 0) continue;
      const t = d[p] / (d[p] - d[q]);
      for (let a = 0; a < 3; a++) sum[a] += corners[p][a] + (corners[q][a] - corners[p][a]) * t;
      count++;
    }
    if (!count) continue;
    vertex[id(i, j, k)] = position.length / 3;
    position.push(lo[0] + (i + sum[0] / count) * size, lo[1] + (j + sum[1] / count) * size, lo[2] + (k + sum[2] / count) * size);
  }
  const index = [];
  const quad = (a, b, c, d, flip) => index.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]));
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const here = field[id(i, j, k)] < 0;
    const v = (a, b, c) => vertex[id(i - a, j - b, k - c)];
    if (here !== field[id(i + 1, j, k)] < 0) quad(v(0, 1, 1), v(0, 0, 1), v(0, 0, 0), v(0, 1, 0), !here);
    if (here !== field[id(i, j + 1, k)] < 0) quad(v(1, 0, 1), v(1, 0, 0), v(0, 0, 0), v(0, 0, 1), !here);
    if (here !== field[id(i, j, k + 1)] < 0) quad(v(1, 1, 0), v(0, 1, 0), v(0, 0, 0), v(1, 0, 0), !here);
  }
  const e = size * 0.4;
  const normal = [];
  const g = new THREE.Vector3();
  for (let i = 0; i < position.length; i += 3) {
    const [x, y, z] = [position[i], position[i + 1], position[i + 2]];
    g.set(distance(x + e, y, z) - distance(x - e, y, z), distance(x, y + e, z) - distance(x, y - e, z), distance(x, y, z + e) - distance(x, y, z - e)).normalize();
    normal.push(g.x, g.y, g.z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  return geometry.setIndex(index);
}
