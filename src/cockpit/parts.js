// What every bike has: controls round each grip, mirrors, cables, fork, wheels, mudguards.
import * as THREE from 'three';
import { Builder, mirrored, patch, ribbon, steps } from '../vehicles/geometry.js';
import { MARKS } from './gauges.js';
import { CLEAR, LOOK, tint } from './materials.js';
import { inlay, loft, outline, panels, plate, sheet, turned } from './shapes.js';

export const TAU = Math.PI * 2;
const V = (...v) => new THREE.Vector3(...v);
const FLIP = new THREE.Matrix4().makeScale(-1, 1, 1);

// The parts of a bike that move separately. Levers and the throttle grip are modelled in their grip's frame.
export const createKit = (full) => ({ full, body: new Builder(full), steer: new Builder(full), clutch: new Builder(full), brake: new Builder(full), throttle: new Builder(full) });

// The left grip's frame: +X outward along the grip, +Z forward. The right one is its mirror image.
export function gripFrame({ grip }) {
  const x = V(Math.cos(grip.sweep) * Math.cos(grip.drop), -Math.sin(grip.drop), -Math.sin(grip.sweep) * Math.cos(grip.drop));
  const z = V(Math.sin(grip.sweep), 0, Math.cos(grip.sweep));
  const y = z.clone().cross(x).normalize();
  return new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)).setPosition(grip.x, grip.y, grip.z);
}
export const mirrorFrame = (m) => FLIP.clone().multiply(m).multiply(FLIP);

// A frame at `at` whose +Z is `normal`, with +X to the right of someone looking at it.
export function facing(at, normal, up = V(0, 1, 0)) {
  const z = V(...normal).normalize();
  const x = up.clone().cross(z).normalize();
  return new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z).setPosition(...at);
}

// A printed mark on a flat spot. `frame` faces outward along +Z.
export function mark(b, name, width, frame) {
  if (!b.full) return;
  const [x, y, w, h] = MARKS[name].map((v) => v / 1024);
  const g = new THREE.PlaneGeometry(width, (width * h) / w);
  const { uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, x + uv.getX(i) * w, 1 - y - h + uv.getY(i) * h);
  b.add('decal', g.applyMatrix4(frame));
}

// A printed mark that follows a sheet, on both sides of the bike. Corners [u, v]: lower front, lower rear, upper rear, upper front.
export function markOn(b, name, surface, corners) {
  if (!b.full) return;
  const [x, y, w, h] = MARKS[name].map((v) => v / 1024);
  const g = inlay(b, surface, corners, 0.0045);
  const { uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, x + uv.getX(i) * w, 1 - y - h + uv.getY(i) * h);
  b.both('decal', g);
}

export const bolt = (b, frame, r = 0.005, look = LOOK.steel) => {
  if (!b.full) return;
  b.add('trim', b.drum(r, 0.004, [0, 0, 0.002], 'z', 14, 0.88).applyMatrix4(frame), look);
  b.add('trim', b.drum(r * 0.52, 0.001, [0, 0, 0.0042], 'z', 6).applyMatrix4(frame), LOOK.gap);
};

const PIVOT = [-0.117, -0.004, 0.044]; // of a lever, in the grip's frame
export const leverPivot = (frame) => V(...PIVOT).applyMatrix4(frame);

function lever(b, look) {
  const rows = [[-0.012, 0, 0, 0.011, 0.0075, 3], [0.004, 0.003, 0, 0.012, 0.007, 3], [0.022, 0.011, 0, 0.0085, 0.0058, 2.6], [0.05, 0.02, 0, 0.0072, 0.005, 2.4], [0.1, 0.0245, 0, 0.0072, 0.0048, 2.4], [0.145, 0.0235, 0, 0.0068, 0.0046, 2.4], [0.168, 0.0215, 0, 0.0055, 0.0045, 2.2]];
  const droop = 0.17;
  b.add('trim', loft(b, 'x', rows, { around: 14, along: 4 }).rotateX(droop), look);
  b.add('trim', new THREE.SphereGeometry(0.0082, b.n(14), b.n(10)).translate(0.173, 0, 0.0205).rotateX(droop), look);
  b.add('trim', b.drum(0.006, 0.019, [0, 0, 0], 'y', 12), LOOK.steel);
}

// Grip, switches, lever and its perch on each side. options: { clutch, disc, bar: points from the middle to the grip }
export function addControls(kit, rig, { clutch = true, barRadius = 0.011, bar, reservoir = true, grips = LOOK.rubber }) {
  const { steer: b, throttle } = kit;
  const frame = gripFrame(rig);
  const left = (g, look, layer = 'trim') => b.add(layer, g.applyMatrix4(frame), look);
  const right = (g, look, layer = 'trim') => b.add(layer, mirrored(g.index ? g : g.setIndex([...Array(g.attributes.position.count).keys()])).applyMatrix4(mirrorFrame(frame)), look);
  const pair = (g, look) => b.both('trim', g.applyMatrix4(frame), look);

  // Rubber with raised rings between two flanges, and a bar-end weight.
  const rings = [[-0.066, 0.0135], [-0.066, 0.0215], [-0.061, 0.0215], [-0.058, 0.0172]];
  const count = kit.full ? 22 : 3;
  for (let i = 0; i < count; i++) {
    const x = -0.056 + (i / count) * 0.112;
    const w = 0.112 / count;
    const bulge = 0.0006 * Math.sin((i / count) * Math.PI);
    rings.push([x + w * 0.08, 0.0158 + bulge], [x + w * 0.2, 0.0168 + bulge], [x + w * 0.74, 0.0168 + bulge], [x + w * 0.86, 0.0158 + bulge]);
  }
  rings.push([0.058, 0.0172], [0.061, 0.0185], [0.0655, 0.018], [0.066, 0.012]);
  const rubber = turned(b, rings, 16);
  left(rubber.clone(), grips);
  throttle.add('trim', mirrored(rubber), grips);
  pair(turned(b, [[0.066, 0.001], [0.0661, 0.0125], [0.069, 0.0158], [0.086, 0.0158], [0.0885, 0.014], [0.0888, 0.001]]), LOOK.steel);

  // Switch pods.
  const pod = () => loft(b, 'x', [[-0.108, 0, 0, 0.018, 0.018, 2.6], [-0.1055, 0, 0, 0.0235, 0.0225, 3], [-0.074, 0, 0, 0.0245, 0.0235, 3], [-0.0705, 0, 0, 0.02, 0.02, 2.6]], { along: 2, around: 24 });
  pair(pod(), LOOK.plastic);
  pair(turned(b, [[-0.0905, 0.0247], [-0.0903, 0.0255], [-0.0893, 0.0255], [-0.0891, 0.0247]], 24), LOOK.gap);
  const toRider = (x, y, angle = 0.62) => facing([x, y + 0.0235 * Math.sin(angle), -0.0235 * Math.cos(angle)], [0, Math.sin(angle), -Math.cos(angle)]);
  const button = (put, size, x, angle, look, rise = 0.006) => put(b.box([...size, rise * 2], [0, 0, 0], [0, 0, 0], 0.0022).applyMatrix4(toRider(x, 0, angle)), look);
  const grey = tint(LOOK.smooth, 0x3b3d40);
  button(left, [0.017, 0.009], -0.081, 0.12, grey, 0.007); // indicators
  button(left, [0.014, 0.011], -0.082, -0.42, LOOK.smooth); // horn
  button(left, [0.02, 0.009], -0.09, 1.05, grey); // beam
  button(right, [0.02, 0.011], -0.088, 1.0, LOOK.red, 0.007); // engine stop
  button(right, [0.013, 0.011], -0.084, 0.05, grey); // starter
  const spot = (x, angle, r = 0.0268) => facing([x, r * Math.sin(angle), -r * Math.cos(angle)], [0, Math.sin(angle), -Math.cos(angle)]);
  mark(b, 'turn', 0.0075, new THREE.Matrix4().multiplyMatrices(frame, spot(-0.0965, 0.12, 0.0246)));
  mark(b, 'horn', 0.0075, new THREE.Matrix4().multiplyMatrices(frame, spot(-0.0965, -0.42, 0.0246)));
  mark(b, 'beam', 0.0072, new THREE.Matrix4().multiplyMatrices(frame, spot(-0.0765, 1.02, 0.0246)));
  const other = mirrorFrame(frame);
  const flipSpot = (x, angle, r) => facing([-x, r * Math.sin(angle), -r * Math.cos(angle)], [0, Math.sin(angle), -Math.cos(angle)]);
  mark(b, 'stop', 0.0075, new THREE.Matrix4().multiplyMatrices(other, flipSpot(-0.0755, 0.75, 0.0246)));
  mark(b, 'start', 0.0075, new THREE.Matrix4().multiplyMatrices(other, flipSpot(-0.0965, 0.05, 0.0246)));

  // Lever perches: a clamp round the bar and an arm to the pivot.
  pair(turned(b, [[-0.13, 0.012], [-0.13, 0.0172], [-0.1115, 0.0172], [-0.1115, 0.012]], 22), LOOK.black);
  pair(b.box([0.021, 0.013, 0.042], [-0.12, -0.002, 0.029], [0.08, 0, 0], 0.005), LOOK.black);
  for (const dy of [-0.0105, 0.009]) pair(b.box([0.024, 0.0045, 0.022], [...PIVOT].map((v, i) => v + (i === 1 ? dy : 0)), [0.17, 0, 0], 0.002), LOOK.black);
  pair(b.drum(0.0062, 0.024, PIVOT, 'y', 6), LOOK.steel);
  lever(kit.clutch, tint(rig.lever.left === 0x1b1c1e ? LOOK.black : LOOK.alloy, rig.lever.left));
  lever(kit.brake, tint(rig.lever.right === 0x1b1c1e ? LOOK.black : LOOK.alloy, rig.lever.right));

  // Brake fluid reservoir on the right (and the left on a scooter, whose left lever is the rear brake).
  const tank = (put) => {
    put(b.box([0.05, 0.024, 0.036], [-0.139, 0.025, 0.03], [0, 0, 0], 0.005), LOOK.black);
    put(b.box([0.053, 0.0065, 0.039], [-0.139, 0.0395, 0.03], [0, 0, 0], 0.0028), tint(LOOK.plastic, 0x101112));
    put(b.drum(0.0062, 0.002, [-0.139, 0.024, 0.0114], 'z', 18), tint(LOOK.gloss, 0x9c7a35));
    put(turned(b, [[-0.19, 0.004], [-0.19, 0.0085], [-0.165, 0.0095], [-0.16, 0.012]], 12).translate(0, 0.012, 0.034), LOOK.black);
  };
  if (reservoir) {
    tank(right);
    const lid = new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0.139, 0.0432, 0.03);
    lid.multiply(new THREE.Matrix4().makeRotationZ(Math.PI)); // reads from the seat
    mark(b, 'fluid', 0.031, new THREE.Matrix4().multiplyMatrices(other, lid));
    for (const s of [-1, 1]) bolt(b, new THREE.Matrix4().multiplyMatrices(other, new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0.139 + s * 0.0215, 0.0424, 0.03 + s * 0.0135)), 0.0032);
  }
  if (!clutch) tank(left);
  else left(turned(b, [[-0.165, 0.0035], [-0.165, 0.006], [-0.15, 0.006], [-0.149, 0.0085], [-0.139, 0.0085], [-0.138, 0.006], [-0.128, 0.006]], 14).translate(0, -0.004, 0.05), LOOK.alloy); // cable adjuster

  if (bar) {
    const inner = V(-0.06, 0, 0).applyMatrix4(frame);
    const outerPart = [V(-0.13, 0, 0).applyMatrix4(frame), inner].map((p) => p.toArray());
    b.both('trim', b.tube([...bar, ...outerPart], barRadius, 16), LOOK.black);
  }
  return frame;
}

// A hose or cable through points, with a metal ferrule at its start.
export function hose(b, points, radius = 0.0035, look = LOOK.hose) {
  b.add('trim', b.tube(points, radius, 8), look);
}

// options: { stalk: points from the perch to the head in bike coordinates }. Returns the glass's frame.
export function mirrorPlace(rig, eye) {
  const [x, y, z] = rig.mirror.at;
  const toEye = V(-x, eye.y - y, eye.z - z).normalize();
  return facing(rig.mirror.at, toEye.multiplyScalar(0.55).add(V(0, 0, -0.45)).toArray());
}
// Sweeps a mirror's outer end up, head and glass alike.
const skewed = (g, rig, side = 1) => g.applyMatrix4(new THREE.Matrix4().makeShear(-side * rig.mirror.skew, 0, 0, 0, 0, 0));
export function addMirrors(b, rig, eye, stalk, look = LOOK.smooth) {
  const place = mirrorPlace(rig, eye);
  const { size: [w, h], shape: n } = rig.mirror;
  const head = loft(b, 'z', [[-0.03, 0, 0, w * 0.34, h * 0.34, n], [-0.0275, 0, 0, w * 0.55, h * 0.55, n], [-0.018, 0, 0, w * 0.86, h * 0.86, n], [-0.006, 0, 0, w * 1.0, h * 1.0, n], [0.002, 0, 0, w * 1.01, h * 1.02, n], [0.0045, 0, 0, w * 0.975, h * 0.97, n], [0.003, 0, 0, w * 0.93, h * 0.92, n]].map((r, i) => (i === 6 ? [0.0046, 0, 0, w * 0.93, h * 0.92, n] : r)), { around: 44, along: 3 });
  b.both('trim', skewed(head, rig).applyMatrix4(place), look);
  const back = new THREE.CircleGeometry(1, b.n(20)).rotateY(Math.PI).scale(w * 0.34, h * 0.34, 1).translate(0, 0, -0.03);
  b.both('trim', skewed(back, rig).applyMatrix4(place), look);
  const root = V(0, -h * 0.35, -0.026).applyMatrix4(place).toArray();
  b.both('trim', b.tube([...stalk, root], 0.0052, 12), LOOK.black);
  b.both('trim', new THREE.SphereGeometry(0.0105, b.n(14), b.n(10)).translate(...root), LOOK.black);
  b.both('trim', b.drum(0.0095, 0.015, stalk[0], 'y', 6), LOOK.black);
}
// The reflecting face, slightly bulged so its picture bends towards the edge. Mirrored left to right, as a mirror is.
export function mirrorGlass(rig, side) {
  const { size: [w, h], shape: n } = rig.mirror;
  const g = new THREE.ShapeGeometry(new THREE.Shape(outline(w * 0.935, h * 0.93, n, 48).map(([x, y]) => new THREE.Vector2(x, y))));
  const { position, uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) {
    const [x, y] = [position.getX(i) / w, position.getY(i) / h];
    uv.setXY(i, 0.5 - x * 0.5, 0.5 + y * 0.5);
  }
  return skewed(g, rig, side).translate(0, 0, 0.0042);
}

// Telescopic fork, from the top clamp to the front axle.
export function addFork(b, rig, { spread, top, tube = LOOK.chrome, leg = LOOK.black, upsideDown = false, r = 0.0165 }) {
  const { radius, front } = rig.wheels;
  const along = V(0, Math.cos(rig.steer.rake), -Math.sin(rig.steer.rake));
  const axle = V(spread, radius, front);
  const height = (top - radius) / along.y;
  const at = (t) => axle.clone().addScaledVector(along, height * t).add(V(0, 0, -0.03 * (1 - t) * 0)).toArray();
  b.both('trim', b.tube([at(-0.03), at(0.52)], upsideDown ? r : r * 1.38, 18), upsideDown ? tube : leg);
  b.both('trim', b.tube([at(0.4), at(1)], upsideDown ? r * 1.35 : r, 18), upsideDown ? leg : tube);
  b.both('trim', b.tube([at(0.5), at(0.535)], r * 1.55, 18), LOOK.rubber);
  b.add('trim', b.drum(0.011, spread * 2 + 0.05, [0, radius, front], 'x', 12), LOOK.steel);
}

// Follows the top of a wheel from angle `from` to `to` (0 is straight up, positive towards the front).
export function mudguard(b, layer, look, { y, z, r, width, from, to, drop = 0.02 }) {
  const fn = (a, w) => {
    const rr = r - drop * Math.abs(w) ** 3;
    return [w * width, y + Math.cos(a) * rr, z + Math.sin(a) * rr];
  };
  b.add(layer, patch(fn, steps(from, to, b.n(20)), steps(-1, 1, b.n(10)), { from: [0, y, z] }), look);
}

export function brakeDisc(b, x, y, z, r, caliper = LOOK.black) {
  const ring = turned(b, [[-0.002, r * 0.64], [0.002, r * 0.64], [0.002, r], [-0.002, r], [-0.002, r * 0.64]], 36);
  b.add('trim', ring.translate(x, y, z), LOOK.disc);
  for (let i = 0; i < 5; i++) {
    const [s, c] = [Math.sin(i * TAU / 5), Math.cos(i * TAU / 5)];
    b.add('trim', b.tube([[x, y + c * 0.025, z + s * 0.025], [x, y + c * r * 0.72, z + s * r * 0.72]], 0.006, 6), LOOK.black);
  }
  b.add('trim', b.box([0.045, 0.075, 0.045], [x, y + r * 0.45, z - r * 0.78], [0.5, 0, 0], 0.01), caliper);
}

// An open coil spring round a damper, from one point to another.
export function shock(b, from, to, r, look) {
  const [p, q] = [V(...from), V(...to)];
  const put = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), q.clone().sub(p).normalize())).setPosition(p);
  const length = p.distanceTo(q);
  b.add('trim', turned(b, [[0, r * 0.45], [length, r * 0.45]], 10).applyMatrix4(put), LOOK.steel);
  b.add('trim', turned(b, steps(0, 1, 18).map((t, i) => [length * (0.12 + t * 0.7), i % 2 ? r : r * 0.72]), 12).applyMatrix4(put), look);
}

// The dark guard under a tail that hangs behind the wheel and carries the plate. Stations from the top down: [y, front z, rear z, half width].
export function rearGuard(b, stations, look) {
  const skin = sheet(stations.map(([y, front, rear, w]) => [[w * 0.9, y + 0.02, front], [w, y, rear + 0.02], [w * 0.8, y, rear], [0, y, rear - 0.006]]));
  b.both('trim', panels(b, skin, [0, stations.length - 1], [0, 3], { along: 4 }), look);
}

// The number plate, left blank, on its hanger under the tail.
export function plateHolder(b, y, z, width = 0.2) {
  b.add('trim', b.box([width, 0.11, 0.004], [0, y, z], [0.3, 0, 0], 0.002), { color: 0xd8d8d2, rough: 0.5 });
}

export { CLEAR, LOOK, V, inlay, loft, panels, patch, plate, sheet, ribbon, steps, tint, turned };
