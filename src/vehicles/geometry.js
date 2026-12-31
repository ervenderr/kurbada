// Building blocks for the vehicle bodies: curved patches from a surface function, ribbons for panel gaps, and a
// builder that merges everything into one geometry per material.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const EPS = 1e-4;
const { lerp, clamp } = THREE.MathUtils;

// `count` + 1 evenly spaced values.
export const steps = (from, to, count) => Array.from({ length: count + 1 }, (_, i) => lerp(from, to, i / count));

// A smooth line through [x, y] points that never overshoots them.
export function curve(points) {
  const slope = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const tangent = points.map((_, i) => {
    if (i === 0 || i === slope.length) return 0; // level ends, so the two halves of a car meet smoothly
    const [a, b] = [slope[i - 1], slope[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (x) => {
    if (x <= points[0][0]) return points[0][1];
    if (x >= points.at(-1)[0]) return points.at(-1)[1];
    const i = points.findIndex(([px]) => px > x) - 1;
    const [[x0, y0], [x1, y1]] = [points[i], points[i + 1]];
    const h = x1 - x0;
    const t = (x - x0) / h;
    const s = 1 - t;
    return y0 * (1 + 2 * t) * s * s + y1 * t * t * (3 - 2 * t) + h * tangent[i] * t * s * s - h * tangent[i + 1] * t * t * s;
  };
}

function normalAt(fn, u, v, [u0, u1], [v0, v1], out) {
  const at = (a, b) => new THREE.Vector3(...fn(clamp(a, u0, u1), clamp(b, v0, v1)));
  const du = at(u + EPS, v).sub(at(u - EPS, v));
  const dv = at(u, v + EPS).sub(at(u, v - EPS));
  out.crossVectors(du, dv);
  if (out.length() > 1e-13) return out.normalize();
  // A pole, where one direction has no length: look a little further in.
  const inward = (x, a, b) => x + (x < (a + b) / 2 ? 1 : -1) * (b - a) * 0.02;
  const [uu, vv] = [inward(u, u0, u1), inward(v, v0, v1)];
  du.copy(at(uu + EPS, vv)).sub(at(uu - EPS, vv));
  dv.copy(at(uu, vv + EPS)).sub(at(uu, vv - EPS));
  return out.crossVectors(du, dv).normalize();
}

// A grid over fn(u, v) -> [x, y, z] at the given stations. It faces away from the point `from` (or towards it with
// `inside`), `lift` moves it along its normal, `skip(u, v)` leaves holes and `uv` is its [left, bottom, right, top] in a texture.
export function patch(fn, us, vs, { from = [0, 0, 0], inside = false, lift = 0, skip, uv = [0, 0, 1, 1] } = {}) {
  const ur = [Math.min(us[0], us.at(-1)), Math.max(us[0], us.at(-1))];
  const vr = [Math.min(vs[0], vs.at(-1)), Math.max(vs[0], vs.at(-1))];
  const normal = new THREE.Vector3();
  const [mu, mv] = [(us[0] + us.at(-1)) / 2 + EPS, (vs[0] + vs.at(-1)) / 2 + EPS];
  const outward = new THREE.Vector3(...fn(mu, mv)).sub(new THREE.Vector3(...from));
  const sign = normalAt(fn, mu, mv, ur, vr, normal).dot(outward) < 0 !== inside ? -1 : 1;
  const flip = (sign < 0) !== ((us.at(-1) < us[0]) !== (vs.at(-1) < vs[0]));

  const position = [];
  const normals = [];
  const uvs = [];
  us.forEach((u, i) => vs.forEach((v, j) => {
    normalAt(fn, u, v, ur, vr, normal).multiplyScalar(sign);
    const p = fn(u, v);
    position.push(p[0] + normal.x * lift, p[1] + normal.y * lift, p[2] + normal.z * lift);
    normals.push(normal.x, normal.y, normal.z);
    uvs.push(lerp(uv[0], uv[2], i / (us.length - 1)), lerp(uv[1], uv[3], j / (vs.length - 1)));
  }));
  const index = [];
  for (let i = 0; i < us.length - 1; i++) {
    for (let j = 0; j < vs.length - 1; j++) {
      if (skip?.((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2)) continue;
      const a = i * vs.length + j;
      const [b, c, d] = [a + vs.length, a + vs.length + 1, a + 1];
      index.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry.setIndex(index);
}

// The four side walls of a pocket sunk `depth` into the surface, facing into it.
export function pocketWalls(fn, us, vs, depth, options = {}) {
  const ur = [Math.min(...us), Math.max(...us)];
  const vr = [Math.min(...vs), Math.max(...vs)];
  const mid = [(ur[0] + ur[1]) / 2, (vr[0] + vr[1]) / 2];
  const n = new THREE.Vector3();
  const away = new THREE.Vector3(...fn(...mid)).sub(new THREE.Vector3(...(options.from ?? [0, 0, 0])));
  const sign = normalAt(fn, ...mid, ur, vr, n).dot(away) < 0 ? -1 : 1;
  const sunk = (u, v, t) => {
    const p = fn(u, v);
    normalAt(fn, u, v, ur, vr, n).multiplyScalar(-sign * depth * t);
    return [p[0] + n.x, p[1] + n.y, p[2] + n.z];
  };
  const centre = sunk(...mid, 0.5);
  const facing = { from: centre, inside: true };
  return [
    ...[us[0], us.at(-1)].map((u) => patch((t, v) => sunk(u, v, t), [0, 1], vs, facing)),
    ...[vs[0], vs.at(-1)].map((v) => patch((u, t) => sunk(u, v, t), us, [0, 1], facing)),
  ];
}

// A thin strip along a path of [u, v] points on a surface: panel gaps, seals, trim.
export function ribbon(fn, path, width, { from = [0, 0, 0], lift = 0.0025 } = {}) {
  const points = path.map(([u, v]) => new THREE.Vector3(...fn(u, v)));
  const wide = [-Infinity, Infinity];
  const normal = new THREE.Vector3();
  const origin = new THREE.Vector3(...from);
  const position = [];
  const normals = [];
  const index = [];
  points.forEach((p, i) => {
    normalAt(fn, ...path[i], wide, wide, normal);
    if (normal.dot(p.clone().sub(origin)) < 0) normal.negate();
    const along = points[Math.min(i + 1, points.length - 1)].clone().sub(points[Math.max(i - 1, 0)]);
    const across = along.cross(normal).normalize().multiplyScalar(width / 2);
    for (const side of [-1, 1]) {
      const q = p.clone().addScaledVector(across, side).addScaledVector(normal, lift);
      position.push(q.x, q.y, q.z);
      normals.push(normal.x, normal.y, normal.z);
    }
    if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geometry.setIndex(index);
}

export function mirrored(geometry) {
  const copy = geometry.clone();
  for (const name of ['position', 'normal']) {
    const a = copy.attributes[name];
    for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i));
  }
  const uv = copy.attributes.uv; // turned round, so text still reads left to right
  if (uv) {
    let [low, high] = [Infinity, -Infinity];
    for (let i = 0; i < uv.count; i++) [low, high] = [Math.min(low, uv.getX(i)), Math.max(high, uv.getX(i))];
    for (let i = 0; i < uv.count; i++) uv.setX(i, low + high - uv.getX(i));
  }
  const { array } = copy.index;
  for (let i = 0; i < array.length; i += 3) [array[i], array[i + 1]] = [array[i + 1], array[i]];
  return copy;
}

function indexed(geometry) {
  return geometry.index ? geometry : geometry.setIndex([...Array(geometry.attributes.position.count).keys()]);
}

// Collects pieces per material layer. `full` is the close-up car; otherwise it makes the cheap version for traffic.
export class Builder {
  constructor(full) {
    this.full = full;
    this.layers = { paint: [], trim: [], glass: [], decal: [] };
  }

  // Segment count for this level of detail.
  n(count) {
    return this.full ? count : Math.max(1, Math.round(count * 0.4));
  }

  // `style`: { color, rough, metal, glow, alpha, tint, lamp }. `tint` 1 takes the vehicle's paint colour, 2 its rider's cloth.
  // `lamp` 1 lights up with the brakes, 2 blinks.
  add(layer, geometry, style = {}) {
    const g = indexed(geometry);
    const { count } = g.attributes.position;
    if (layer === 'trim' || layer === 'glass') {
      const { color = 0xffffff, rough = 0.5, metal = 0, glow = 0, alpha = 1, tint = 0, lamp = 0 } = style;
      const c = new THREE.Color(color);
      const fill = (values) => new THREE.Float32BufferAttribute(Array.from({ length: count }, () => values).flat(), values.length);
      g.setAttribute('color', fill(layer === 'glass' ? [c.r, c.g, c.b, alpha] : [c.r, c.g, c.b]));
      if (layer === 'trim') g.setAttribute('surface', fill([rough, metal, glow])).setAttribute('mark', fill([tint, lamp]));
    }
    if (layer !== 'decal') g.deleteAttribute('uv');
    this.layers[layer].push(g);
    return this;
  }

  // The same piece on both sides of the car.
  both(layer, geometry, style) {
    const other = mirrored(indexed(geometry));
    return this.add(layer, geometry, style).add(layer, other, style);
  }

  // A box with softened edges, turned by `rotate` before it is placed.
  box([w, h, d], [x, y, z], rotate = [0, 0, 0], radius = 0.02) {
    const r = Math.min(radius, w / 2.01, h / 2.01, d / 2.01);
    const g = this.full && r > 0.004 ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d);
    return g.rotateX(rotate[0]).rotateY(rotate[1]).rotateZ(rotate[2]).translate(x, y, z);
  }

  tube(points, radius, sides = 8, closed = false) {
    const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed, 'catmullrom', 0.3);
    const length = points.length === 2 ? 1 : this.n((points.length - 1) * 4);
    return new THREE.TubeGeometry(path, length, radius, this.full ? sides : 4, closed);
  }

  // A disc or drum. `axis` is the direction its flat face points.
  drum(radius, depth, [x, y, z], axis = 'z', sides = 24, taper = 1) {
    const g = new THREE.CylinderGeometry(radius * taper, radius, depth, this.full ? sides : 8);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    if (axis === 'x') g.rotateZ(-Math.PI / 2);
    return g.translate(x, y, z);
  }

  build() {
    return Object.entries(this.layers).filter(([, pieces]) => pieces.length).map(([layer, pieces]) => {
      const geometry = mergeGeometries(pieces);
      if (!geometry) throw new Error(`Vehicle layer "${layer}" could not be merged`);
      pieces.forEach((p) => p.dispose());
      return { layer, geometry };
    });
  }
}
