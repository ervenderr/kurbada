// The tricycle: a small motorcycle on the left with a roofed sidecar on the kerb side. Positions are relative to the body centre, nose towards +Z.
import * as THREE from 'three';
import { curve, patch, ribbon, steps } from './geometry.js';
import { GLASS, STYLE } from './materials.js';
import { uvOf } from './decals.js';

const { lerp } = THREE.MathUtils;
const HUB = -0.302; // wheel centres once the springs settle
const BIKE = 0.46; // the motorcycle's centre line
const VINYL = { color: 0x1a1a1b, rough: 0.5 };
const LINING = { color: 0x77766c, rough: 0.75 };

export function buildTricycle(b, spec) {
  addMotorcycle(b, spec);
  addSidecar(b, spec);
  addRoof(b);
}

// A curved strip over a wheel. a0 and a1 are angles from the rear, over the top.
function fender(b, layer, look, [x, y, z], radius, half, a0, a1) {
  const shape = (a, s) => {
    const r = radius + 0.02 * (1 - s * s);
    return [x + s * half, y + Math.sin(a) * r, z - Math.cos(a) * r];
  };
  const [arc, across] = [steps(a0, a1, b.n(14)), steps(-1, 1, b.n(6))];
  b.add(layer, patch(shape, arc, across, { from: [x, y, z] }), look);
  b.add('trim', patch(shape, arc, [-1, 0, 1], { from: [x, y, z], inside: true, lift: 0.004 }), STYLE.under);
}

function addMotorcycle(b, { wheel }) {
  const rear = wheel.rear;
  const at = (x, y, z) => [BIKE + x, y, z];
  const both = (make) => [-1, 1].forEach((s) => make(s));
  // Frame and swing arm.
  b.add('trim', b.tube([at(0, 0.36, 0.47), at(0, 0.06, 0.4), at(0, -0.3, 0.24), at(0, -0.32, -0.1)], 0.02), STYLE.plastic);
  b.add('trim', b.tube([at(0, 0.34, 0.45), at(0, 0.16, 0.1), at(0, 0.13, -0.3), at(0, 0.18, -0.72)], 0.02), STYLE.plastic);
  both((s) => {
    b.add('trim', b.tube([at(s * 0.07, -0.26, -0.08), at(s * 0.075, HUB, rear)], 0.016), STYLE.dull);
    b.add('trim', b.tube([at(s * 0.085, HUB + 0.02, rear), at(s * 0.09, 0.13, rear + 0.1)], 0.013), STYLE.chrome);
    if (b.full) for (let i = 0; i < 7; i++) b.add('trim', new THREE.TorusGeometry(0.024, 0.005, 4, 10).rotateX(Math.PI / 2 - 0.24).translate(...at(s * 0.0875, lerp(-0.2, 0.06, i / 6), rear + lerp(0.02, 0.085, i / 6))), STYLE.plastic);
    b.add('trim', b.drum(0.017, 0.12, at(s * 0.15, -0.3, 0.05), 'x', 8), STYLE.rubber); // foot pegs
  });
  // Engine: crankcase, finned cylinder leaning forwards, carburettor.
  b.add('trim', b.box([0.2, 0.2, 0.32], at(0, -0.21, 0.05), [0, 0, 0], 0.05), STYLE.dull);
  b.add('trim', b.drum(0.085, 0.25, at(0, -0.2, 0.0), 'x', 20), STYLE.alloy);
  b.add('trim', b.drum(0.06, 0.262, at(0, -0.2, 0.13), 'x', 18), STYLE.dull);
  for (let i = 0; i < b.n(7); i++) b.add('trim', b.box([0.16, 0.009, 0.16], at(0, -0.09 + i * 0.024, 0.15 + i * 0.006), [0.24, 0, 0], 0), STYLE.dull);
  b.add('trim', b.box([0.11, 0.17, 0.11], at(0, -0.02, 0.17), [0.24, 0, 0], 0.01), STYLE.iron);
  b.add('trim', b.box([0.05, 0.08, 0.4], at(0.09, -0.24, -0.3), [0.03, 0, 0], 0.02), STYLE.plastic); // chain case
  // Exhaust sweeps under the engine to a silencer on the outside.
  b.add('trim', b.tube([at(0.03, -0.03, 0.26), at(0.05, -0.14, 0.34), at(0.1, -0.34, 0.24), at(0.13, -0.36, -0.1), at(0.14, -0.33, -0.25)], 0.017, 10), STYLE.chrome);
  b.add('trim', b.tube([at(0.14, -0.335, -0.22), at(0.145, -0.29, -0.5), at(0.15, -0.24, -0.82)], 0.036, 12), STYLE.chrome);
  b.add('trim', b.drum(0.03, 0.01, at(0.15, -0.238, -0.825), 'z', 12), STYLE.gap);

  // Tank: a teardrop lofted from nose to seat.
  const width = curve([[-0.02, 0.055], [0.12, 0.105], [0.28, 0.135], [0.4, 0.1], [0.45, 0.03]]);
  const height = curve([[-0.02, 0.08], [0.12, 0.13], [0.28, 0.165], [0.4, 0.12], [0.45, 0.03]]);
  const tank = (z, a) => [BIKE + Math.sin(a) * width(z), 0.2 + Math.cos(a) * height(z) * (Math.cos(a) > 0 ? 1 : 0.55), z];
  const inTank = { from: [BIKE, 0.2, 0.2] };
  b.add('paint', patch(tank, [-0.02, ...steps(0.04, 0.4, b.n(8)), 0.43, 0.45], steps(0, Math.PI * 2, b.n(20)), inTank));
  b.add('trim', b.drum(0.032, 0.02, at(0, 0.37, 0.26), 'y', 16), STYLE.chrome);
  for (const s of [1, -1]) b.add('trim', ribbon(tank, steps(0.06, 0.38, b.n(6)).map((z) => [z, s * 1.45]), 0.03, { ...inTank, lift: 0.003 }), { color: 0xe9e6da, rough: 0.3 });
  // Seat, side covers, tail and luggage rail.
  const seat = (z, a) => {
    const wide = lerp(0.1, 0.135, THREE.MathUtils.smoothstep(-z, -0.05, 0.3));
    const r = (Math.abs(Math.cos(a)) ** 4 + Math.abs(Math.sin(a)) ** 4) ** -0.25;
    return [BIKE + Math.sin(a) * r * wide, 0.2 + 0.03 * THREE.MathUtils.smoothstep(-z, 0.25, 0.4) + Math.cos(a) * r * 0.055, z];
  };
  b.add('trim', patch(seat, steps(0.05, -0.7, b.n(9)), steps(0, Math.PI * 2, b.n(16)), { from: [BIKE, 0.2, -0.3] }), VINYL);
  for (const z of [0.05, -0.7]) b.add('trim', patch((a, t) => { const [x, y] = seat(z, a); return [BIKE + (x - BIKE) * t, 0.21 + (y - 0.21) * t, z]; }, steps(0, Math.PI * 2, b.n(16)), [0.01, 1], { from: [BIKE, 0.2, -0.3] }), VINYL);
  both((s) => {
    b.add('paint', b.box([0.02, 0.17, 0.3], at(s * 0.105, 0.07, -0.2), [0, 0, s * 0.12], 0.009));
    b.add('trim', b.tube([at(s * 0.12, 0.2, -0.5), at(s * 0.13, 0.27, -0.66), at(s * 0.1, 0.28, -0.8), at(0, 0.28, -0.82)], 0.009, 6), STYLE.chrome);
  });
  fender(b, 'paint', undefined, at(0, HUB, rear), 0.325, 0.07, -0.05, 1.9);
  b.add('trim', b.box([0.13, 0.07, 0.05], at(0, 0.14, -0.84), [0, 0, 0], 0.02), STYLE.tail);
  b.add('decal', patch((x, y) => [BIKE + x, y, -0.875], [0.09, -0.09], [0.0, 0.075], { uv: uvOf('tricycle', 'plate') }));
  b.add('trim', b.box([0.19, 0.085, 0.01], at(0, 0.0375, -0.868), [0, 0, 0], 0), STYLE.plastic);
}

// Everything that turns with the front wheel.
export function buildSteering(b, spec) {
  const front = spec.wheel.front;
  const at = (x, y, z) => [BIKE + x, y, z];
  for (const s of [-1, 1]) {
    b.add('trim', b.tube([at(s * 0.075, HUB, front), at(s * 0.075, -0.02, front - 0.12)], 0.021, 10), STYLE.alloy);
    b.add('trim', b.tube([at(s * 0.075, -0.04, front - 0.11), at(s * 0.075, 0.42, front - 0.27)], 0.016, 8), STYLE.chrome);
    // Handlebar, grip, lever and mirror.
    b.add('trim', b.tube([at(0, 0.46, front - 0.28), at(s * 0.1, 0.47, front - 0.29), at(s * 0.18, 0.55, front - 0.34), at(s * 0.34, 0.55, front - 0.43)], 0.011, 8), STYLE.chrome);
    b.add('trim', b.tube([at(s * 0.24, 0.55, front - 0.375), at(s * 0.36, 0.55, front - 0.44)], 0.018, 8), STYLE.rubber);
    b.add('trim', b.tube([at(s * 0.22, 0.545, front - 0.33), at(s * 0.35, 0.53, front - 0.38)], 0.005, 5), STYLE.chrome);
    b.add('trim', b.tube([at(s * 0.2, 0.55, front - 0.35), at(s * 0.25, 0.68, front - 0.33)], 0.006, 5), STYLE.chrome);
    b.add('trim', b.drum(0.052, 0.018, at(s * 0.26, 0.72, front - 0.33), 'z', 18), STYLE.plastic);
    b.add('trim', b.drum(0.046, 0.004, at(s * 0.26, 0.72, front - 0.341), 'z', 18), STYLE.chrome);
    b.add('trim', b.drum(0.026, 0.05, at(s * 0.14, 0.36, front - 0.2), 'z', 12), STYLE.amber);
  }
  b.add('trim', b.box([0.2, 0.03, 0.06], at(0, 0.41, front - 0.27), [0, 0, 0], 0.01), STYLE.dull);
  // Headlamp and clocks.
  const lamp = (a, t) => [BIKE + Math.cos(a) * 0.09 * Math.sin(t), 0.37 + Math.sin(a) * 0.09 * Math.sin(t), front - 0.14 - Math.cos(t) * 0.12];
  b.add('trim', patch(lamp, steps(0, Math.PI * 2, b.n(18)), steps(0.02, Math.PI / 2, b.n(5)), { from: [BIKE, 0.37, front] }), STYLE.chrome);
  b.add('trim', b.drum(0.086, 0.014, at(0, 0.37, front - 0.138), 'z', 20), STYLE.reflector);
  b.add('trim', b.drum(0.036, 0.024, at(0, 0.37, front - 0.134), 'z', 14), STYLE.headlamp);
  b.add('trim', new THREE.TorusGeometry(0.089, 0.009, b.full ? 6 : 4, b.full ? 22 : 8).translate(...at(0, 0.37, front - 0.133)), STYLE.chrome);
  for (const x of [-0.045, 0.045]) b.add('trim', b.drum(0.036, 0.05, at(x, 0.485, front - 0.22), 'y', 14), STYLE.plastic);
  fender(b, 'paint', undefined, at(0, HUB, front), 0.312, 0.06, 0.25, 2.45);
}

const LEFT = 0.2; // the sidecar tub, beside the motorcycle
const RIGHT = -0.56;
const MID = (LEFT + RIGHT) / 2;
const TAIL = -0.86;
const FLOOR = -0.4;

function addSidecar(b, spec) {
  // The tub's skin runs forwards along the kerb side (0 to 1), round the nose (1 to 2) and back along the bike (2 to 3).
  const half = (LEFT - RIGHT) / 2;
  const plan = (u) => {
    if (u <= 1) return [RIGHT, lerp(TAIL, 0.35, u)];
    if (u >= 2) return [LEFT, lerp(0.35, TAIL, u - 2)];
    const a = (u - 1) * Math.PI;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const r = (Math.abs(c) ** 3 + s ** 3) ** (-1 / 3);
    return [MID - half * c * r, 0.35 + 0.42 * s * r];
  };
  // The kerb side dips to let passengers in.
  const rim = curve([[0, 0.2], [0.3, 0.2], [0.44, -0.12], [0.8, -0.14], [0.98, 0.14], [1.2, 0.24], [1.5, 0.26], [1.8, 0.24], [2.2, 0.2], [3, 0.2]]);
  const skin = (u, t) => {
    const [x, z] = plan(u);
    const tuck = 0.09 * (1 - t) ** 2.2; // the bottom curls under
    return [lerp(x, MID, tuck), lerp(FLOOR, rim(u), t), z - (u > 1 && u < 2 ? tuck * 1.2 * Math.sin((u - 1) * Math.PI) : 0)];
  };
  const from = [MID, -0.1, -0.1];
  const us = [...steps(0, 1, b.n(16)), ...steps(1, 2, b.n(18)).slice(1), ...steps(2, 3, b.n(3)).slice(1)];
  const ts = steps(0, 1, b.n(7));
  b.add('paint', patch(skin, us, ts, { from }));
  b.add('trim', patch(skin, us, steps(0, 1, 2), { from, inside: true, lift: 0.015 }), LINING);
  b.add('trim', b.tube(us.map((u) => skin(u, 1)), 0.014, 6), STYLE.chrome);
  b.add('trim', ribbon(skin, us.map((u) => [u, 0.12]), 0.03, { from, lift: 0.004 }), STYLE.chrome);
  b.add('paint', patch((x, y) => [x, y, TAIL], [RIGHT, LEFT], [FLOOR, 0.2], { from }));
  b.add('trim', patch((x, y) => [x, y, TAIL + 0.015], [RIGHT, LEFT], [FLOOR, 0.6], { from, inside: true }), LINING);
  b.add('trim', b.box([LEFT - RIGHT - 0.03, 0.03, 1.3], [MID, FLOOR + 0.02, -0.2], [0, 0, 0], 0), STYLE.dull);
  // Painted panels: kerb side behind and below the door, and the nose.
  b.add('decal', patch(skin, steps(0.02, 0.32, b.n(3)), steps(0.18, 0.95, b.n(4)), { from, lift: b.full ? 0.004 : 0.012, uv: uvOf('tricycle', 'side') }));
  b.add('decal', patch(skin, steps(1.32, 1.68, 6), steps(0.24, 0.95, b.n(5)), { from, lift: b.full ? 0.004 : 0.02, uv: uvOf('tricycle', 'front') }));
  for (const u of [1.22, 1.78]) {
    const [x, , z] = skin(u, 0.6);
    b.add('trim', b.drum(0.055, 0.07, [x, 0.02, z + 0.035], 'z', 18), STYLE.chrome);
    b.add('trim', b.drum(0.046, 0.01, [x, 0.02, z + 0.07], 'z', 18), { ...STYLE.reflector, glow: 0.4 });
  }
  b.add('trim', b.tube([[RIGHT + 0.02, -0.34, 0.6], [RIGHT + 0.14, -0.34, 0.84], [LEFT - 0.14, -0.34, 0.84], [LEFT - 0.02, -0.34, 0.6]], 0.02, 8), STYLE.chrome); // bumper
  for (const [y, look] of [[0.12, STYLE.tail], [0.03, STYLE.amber]]) for (const x of [RIGHT + 0.08, LEFT - 0.08]) b.add('trim', b.drum(0.032, 0.025, [x, y, TAIL - 0.01], 'z', 14), look);

  // Bench, wheel guard and the bars that tie it to the motorcycle.
  b.add('trim', b.box([0.7, 0.12, 0.42], [MID, -0.08, -0.6], [0, 0, 0], 0.04), { color: 0x7a1518, rough: 0.45 });
  b.add('trim', b.box([0.7, 0.42, 0.09], [MID, 0.2, -0.79], [-0.1, 0, 0], 0.035), { color: 0x7a1518, rough: 0.45 });
  b.add('trim', b.box([0.68, 0.24, 0.38], [MID, -0.26, -0.6], [0, 0, 0], 0), LINING);
  const [, , side] = spec.drawn;
  fender(b, 'paint', undefined, [side.x, HUB, side.z], 0.33, 0.085, 0.1, 3.0);
  for (const z of [0.12, -0.45]) b.add('trim', b.tube([[LEFT - 0.05, -0.36, z], [BIKE, -0.33, z]], 0.018, 6), STYLE.iron);
  b.add('trim', b.tube([[RIGHT + 0.1, HUB, side.z], [side.x, HUB, side.z]], 0.02, 6), STYLE.iron);
}

const TOP = 1.13;

function addRoof(b) {
  // A curved canopy wide enough to shade the driver too.
  const [left, right, front, back] = [0.76, -0.68, 0.72, -0.94];
  const centre = (left + right) / 2;
  const roof = (x, z) => {
    const [u, v] = [(x - centre) / ((left - right) / 2), (z - (front + back) / 2) / ((front - back) / 2)];
    return [x, TOP + 0.11 * (1 - Math.abs(u) ** 3) * (1 - 0.7 * Math.abs(v) ** 4), z];
  };
  const [xs, zs] = [steps(right, left, b.n(12)), steps(back, front, b.n(10))];
  const from = [centre, 0, -0.1];
  b.add('paint', patch(roof, xs, zs, { from }));
  b.add('trim', patch(roof, xs, zs, { from, inside: true, lift: 0.015 }), LINING);
  // A flat valance hangs from the edge all round.
  const edge = [[right, back], [right, front], [left, front], [left, back], [right, back]];
  for (let i = 0; i < 4; i++) {
    const [[x0, z0], [x1, z1]] = [edge[i], edge[i + 1]];
    const strip = (t, h) => { const [x, y, z] = roof(lerp(x0, x1, t), lerp(z0, z1, t)); return [x, lerp(TOP - 0.07, y + 0.002, h), z]; };
    b.add('paint', patch(strip, steps(0, 1, b.n(12)), [0, 1], { from }));
    b.add('trim', patch(strip, [0, 1], [0, 0.6], { from, inside: true, lift: 0.004 }), LINING);
    b.add('trim', b.tube([strip(0, 0), strip(0.5, 0), strip(1, 0)], 0.011, 6), STYLE.chrome);
  }
  b.add('decal', patch((x, y) => [x, y, front + 0.014], [-0.42, 0.5], [TOP - 0.05, TOP + 0.055], { uv: uvOf('tricycle', 'roof') }));
  b.add('trim', b.box([0.96, 0.13, 0.014], [0.04, TOP, front + 0.005], [0, 0, 0], 0), STYLE.plastic);
  // Posts, and a clear screen in front of the passengers.
  const [x0, x1] = [RIGHT + 0.03, LEFT - 0.02];
  for (const x of [x0, x1]) {
    b.add('trim', b.tube([[x, 0.18, 0.5], [x, 0.7, 0.56], [x, TOP - 0.02, 0.5]], 0.016, 8), STYLE.chrome);
    b.add('trim', b.tube([[x, 0.15, TAIL + 0.02], [x, TOP - 0.02, TAIL + 0.02]], 0.016, 8), STYLE.chrome);
  }
  b.add('trim', b.tube([[BIKE + 0.12, 0.28, -0.78], [0.7, 0.5, -0.84], [0.7, TOP - 0.04, -0.84]], 0.013, 6), STYLE.chrome);
  b.add('trim', b.tube([[x1, 0.72, 0.555], [0.4, TOP - 0.1, 0.64], [0.7, TOP - 0.04, 0.68]], 0.011, 6), STYLE.chrome);
  b.add('glass', patch((x, t) => [x, lerp(0.27, 0.92, t), 0.57 + 0.05 * Math.sin(t * Math.PI) + 0.1 * (1 - ((x - MID) / 0.36) ** 2)], steps(x0, x1, b.n(8)), steps(0, 1, b.n(4)), { from }), GLASS.screen);
  b.add('trim', b.tube(steps(x0, x1, b.n(6)).map((x) => [x, 0.92, 0.57 + 0.1 * (1 - ((x - MID) / 0.36) ** 2)]), 0.009, 5), STYLE.chrome);
}
