// Shapes the newer bodies share: rounded tubes and shells, limbs, and a skin wrapped round a car-like body.
import * as THREE from 'three';
import { curve, patch, steps } from './geometry.js';

const { clamp } = THREE.MathUtils;
const TAU = Math.PI * 2;
const power = (v, e) => Math.sign(v) * Math.abs(v) ** e;

// A closed shell along z. Each section is [z, bottom, top, half width]; `n` 2 is round, higher is boxier.
export function shell(b, sections, { n = 2.6, x = 0, along = 12, round = 16 } = {}) {
  const [low, high, wide] = [1, 2, 3].map((k) => curve(sections.map((s) => [s[0], s[k]])));
  const [z0, z1] = [sections[0][0], sections.at(-1)[0]];
  const at = (z, a) => [x + power(Math.cos(a), 2 / n) * wide(z), (low(z) + high(z)) / 2 + power(Math.sin(a), 2 / n) * ((high(z) - low(z)) / 2), z];
  const mid = (z0 + z1) / 2;
  const from = [x, (low(mid) + high(mid)) / 2, mid];
  const d = (z1 - z0) * 0.012;
  const body = patch(at, [z0, z0 + d, ...steps(z0 + d * 5, z1 - d * 5, b.n(along)), z1 - d, z1], steps(0, TAU, Math.max(6, b.n(round))), { from });
  return body;
}

// A tapering limb through points, thickest where `radii` says. `flat` squashes it sideways.
export function limb(b, points, radii, { flat = 1, round = 10, along = 4 } = {}) {
  const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.35);
  const radius = curve(radii.map((r, i) => [i / (radii.length - 1), r]));
  const [c, t, n, side] = [0, 0, 0, 0].map(() => new THREE.Vector3());
  const at = (u, a) => {
    path.getPoint(u, c);
    path.getTangent(u, t);
    side.set(1, 0, 0).addScaledVector(t, -t.x).normalize();
    n.crossVectors(t, side);
    const r = radius(u);
    c.addScaledVector(side, Math.cos(a) * r * flat).addScaledVector(n, Math.sin(a) * r);
    return [c.x, c.y, c.z];
  };
  const mid = path.getPoint(0.5).toArray();
  return patch(at, steps(0, 1, Math.max(points.length - 1, b.n((points.length - 1) * along))), steps(0, TAU, Math.max(5, b.n(round))), { from: mid });
}

// Where the elbow or knee goes when a limb of two bones reaches from `a` to `c`, bent towards `hint`.
export function joint(a, c, l1, l2, hint) {
  const from = new THREE.Vector3(...a);
  const reach = new THREE.Vector3(...c).sub(from);
  const d = Math.min(reach.length(), (l1 + l2) * 0.995);
  reach.normalize();
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const out = new THREE.Vector3(...hint);
  out.addScaledVector(reach, -out.dot(reach)).normalize();
  return from.addScaledVector(reach, along).addScaledVector(out, Math.sqrt(Math.max(0, l1 * l1 - along * along))).toArray();
}

// The skin of a car, bus or cab. `p` runs along the side as z, then on round each corner to the centre line, so
// p = front + 1 is the middle of the nose and p = rear - 1 the middle of the tail.
export function wrap({ half, front, rear, nose, tail, inset = () => 0, bow = 4 }) {
  const corner = (t) => {
    const [c, s] = [Math.cos((t * Math.PI) / 2), Math.sin((t * Math.PI) / 2)];
    const r = (Math.abs(c) ** bow + s ** bow) ** (-1 / bow);
    return [c * r, s * r];
  };
  return (p, y) => {
    const w = half - inset(y, p);
    if (p > front) {
      const [x, z] = corner(Math.min(1, p - front));
      return [x * w, y, front + (nose(y) - front) * z];
    }
    if (p < rear) {
      const [x, z] = corner(Math.min(1, rear - p));
      return [x * w, y, rear + (tail(y) - rear) * z];
    }
    return [w, y, p];
  };
}

// The painted sides and ends of a body, with wheel arches cut out and lined. `rows` are
// heights from 0 at the sill to 1 at the top; over a wheel they bunch up above the arch so creases stay level.
export function sides(b, skin, { front, rear, arches, R, hub, sill, top, rows, layer = 'paint', look, under }) {
  const bottom = (p) => {
    const z = arches.find((a) => Math.abs(p - a) < R);
    return z === undefined ? sill : Math.max(sill, hub + Math.sqrt(R * R - (p - z) ** 2));
  };
  const cuts = arches.flatMap((a) => [a - R - 1e-3, ...steps(Math.PI, 0, b.n(12)).map((t) => a + (R - 1e-4) * Math.cos(t)), a + R + 1e-3]);
  const rest = steps(rear, front, b.n(16)).filter((p) => arches.every((a) => Math.abs(p - a) > R + 0.04));
  const ps = [...steps(rear - 1, rear, b.n(12)), ...steps(front, front + 1, b.n(12)), ...cuts, ...rest].sort((a, z) => a - z).filter((p, i, all) => !i || p - all[i - 1] > 1e-6);
  const from = [0, (sill + top(0)) / 2, clamp(0, rear, front)];
  const height = (p, v) => {
    const i = Math.min(rows.length - 2, Math.floor(v));
    let low = bottom(p);
    for (let k = 1; k <= i; k++) low = Math.max(sill + (top(p) - sill) * rows[k], low + 0.006);
    return low + (Math.max(sill + (top(p) - sill) * rows[i + 1], low + 0.006) - low) * (v - i);
  };
  b.both(layer, patch((p, v) => skin(p, height(p, v)), ps, rows.map((_, i) => i), { from }), look);
  for (const a of arches) {
    const start = Math.asin(clamp((sill - hub) / R, -1, 1));
    const arc = steps(start, Math.PI - start, b.n(14));
    const at = (r) => (t) => [hub + r * Math.sin(t), a + r * Math.cos(t)];
    const x = skin(a, hub + R)[0];
    b.both('trim', patch((t, d) => { const [y, z] = at(R + 0.002)(t); return [x - d, y, z]; }, arc, [0, 0.34], { from: [x - 0.1, hub, a], inside: true }), under);
    b.both('trim', patch((t, r) => { const [y, z] = at(R * r)(t); return [x - 0.33, y, z]; }, arc, [0.01, 1], { from: [0, hub, a] }), under);
    b.both('trim', patch((t, r) => { const [y, z] = at(R + r)(t); return [skin(z, y)[0] + 0.012, y, z]; }, arc, [-0.004, 0.045], { from: [0, hub, a] }), under);
  }
  return ps;
}
