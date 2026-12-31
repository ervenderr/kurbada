// Motorcycles with their riders: a scooter, an underbone and a 400cc-class sport bike. The origin is on the ground
// under the middle of the bike, nose towards +Z, and +X is the rider's left.
import { patch, steps } from './geometry.js';
import { STYLE } from './materials.js';
import { uvOf } from './decals.js';
import { addPerson } from './person.js';
import { limb, shell } from './shapes.js';

const VINYL = { color: 0x141416, rough: 0.6 };
const both = (make) => [1, -1].forEach(make);

function fender(b, layer, look, [y, z], radius, half, a0, a1) {
  const at = (a, s) => { const r = radius + 0.018 * (1 - s * s); return [s * half, y + Math.sin(a) * r, z - Math.cos(a) * r]; };
  const [arc, across] = [steps(a0, a1, b.n(12)), steps(-1, 1, b.n(5))];
  b.add(layer, patch(at, arc, across, { from: [0, y, z] }), look);
  b.add('trim', patch(at, arc, [-1, 0, 1], { from: [0, y, z], inside: true, lift: 0.004 }), STYLE.under);
}

function fork(b, spec, [topY, topZ], thick = 0.022) {
  const { y, front } = spec.hub;
  both((s) => {
    b.add('trim', b.tube([[s * 0.085, y, front], [s * 0.085, y + (topY - y) * 0.45, front + (topZ - front) * 0.45]], thick, 10), STYLE.iron);
    b.add('trim', b.tube([[s * 0.085, y + (topY - y) * 0.4, front + (topZ - front) * 0.4], [s * 0.085, topY, topZ]], thick * 0.75, 8), STYLE.chrome);
  });
  b.add('trim', b.drum(0.105, 0.006, [0.06, y, front], 'x', 20), STYLE.dull); // brake disc
  b.add('trim', b.drum(0.012, 0.2, [0, y, front], 'x', 8), STYLE.iron);
}

function bars(b, [hx, hy, hz], [cy, cz]) {
  both((s) => {
    b.add('trim', b.tube([[0, cy, cz], [s * hx * 0.4, cy + (hy - cy) * 0.7, cz], [s * hx, hy, hz]], 0.012, 6), STYLE.plastic);
    b.add('trim', b.tube([[s * (hx - 0.06), hy, hz + 0.01], [s * (hx + 0.06), hy, hz - 0.015]], 0.018, 8), STYLE.rubber);
    b.add('trim', b.tube([[s * (hx - 0.1), hy, hz + 0.04], [s * (hx + 0.04), hy - 0.01, hz + 0.055]], 0.006, 4), STYLE.dull);
    b.add('trim', b.tube([[s * (hx - 0.11), hy, hz + 0.02], [s * (hx - 0.03), hy + 0.16, hz + 0.03]], 0.006, 4), STYLE.plastic);
    b.add('trim', b.box([0.13, 0.08, 0.02], [s * (hx + 0.01), hy + 0.19, hz + 0.03], [0, 0, s * 0.1], 0.02), STYLE.plastic);
    b.add('trim', b.box([0.11, 0.062, 0.004], [s * (hx + 0.01), hy + 0.19, hz + 0.018], [0, 0, s * 0.1], 0.001), STYLE.chrome);
  });
}

function rearEnd(b, [y, z], plateY) {
  b.add('trim', b.box([0.15, 0.06, 0.05], [0, y, z], [0, 0, 0], 0.02), STYLE.tail);
  both((s) => b.add('trim', b.box([0.05, 0.04, 0.04], [s * 0.13, y - 0.02, z], [0, 0, 0], 0.015), STYLE.amber));
  b.add('trim', b.box([0.16, 0.26, 0.015], [0, plateY + 0.03, z + 0.03], [0.25, 0, 0], 0), STYLE.plastic);
  b.add('decal', patch((x, h) => [x, plateY + h, z - 0.002 + h * 0.25], [0.1, -0.1], [-0.05, 0.05], { from: [0, plateY, 0], uv: uvOf('sedan', 'plate') }));
}

function silencer(b, points, r) {
  b.add('trim', b.tube(points.slice(0, -1), 0.018, 8), STYLE.dull);
  b.add('trim', limb(b, points.slice(-2), [r * 0.8, r, r * 0.92], { round: 12, along: 3 }), STYLE.plastic);
  b.add('trim', limb(b, [points.at(-1), points.at(-1).map((v, i) => v + (v - points.at(-2)[i]) * 0.04)], [r * 0.9, r * 0.7], { round: 12, along: 1 }), STYLE.dull);
}

function topBox(b, y, z) {
  b.add('trim', b.box([0.42, 0.3, 0.4], [0, y + 0.17, z], [0, 0, 0], 0.05), { color: 0x17181b, rough: 0.5 });
  b.add('trim', b.box([0.43, 0.02, 0.41], [0, y + 0.22, z], [0, 0, 0], 0), STYLE.gap);
  b.add('trim', b.box([0.3, 0.05, 0.01], [0, y + 0.12, z - 0.2], [0, 0, 0], 0), { ...STYLE.tail, lamp: 0, glow: 0.1 });
  b.add('trim', b.box([0.2, 0.03, 0.36], [0, y, z + 0.06], [0, 0, 0], 0.01), STYLE.iron);
}

function scooter(b, spec) {
  const { y, front, rear } = spec.hub;
  // Leg shield: a curved panel that leans back towards the rider.
  const shield = (u, t) => {
    const w = 0.2 * (0.72 + 0.4 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)));
    return [Math.sin(u) * w * 1.12, 0.3 + 0.6 * t, 0.5 - 0.17 * t + (Math.cos(u) - 1) * 0.16 + 0.035 * Math.sin(Math.PI * t)];
  };
  const [us, ts] = [steps(-1.15, 1.15, b.n(12)), steps(0, 1, b.n(8))];
  b.add('paint', patch(shield, us, ts, { from: [0, 0.6, 0] }));
  b.add('trim', patch(shield, us, ts, { from: [0, 0.6, 0], inside: true, lift: 0.012 }), STYLE.plastic);
  b.add('trim', patch(shield, steps(-0.32, 0.32, 2), steps(0.05, 0.62, b.n(4)), { from: [0, 0.6, 0], lift: 0.006 }), STYLE.plastic);
  both((s) => b.add('trim', patch(shield, steps(s * 0.5, s * 0.95, 2), steps(0.56, 0.7, 2), { from: [0, 0.6, 0], lift: 0.007 }), STYLE.amber));
  // Handlebar cover with the headlamp in its nose.
  b.add('paint', shell(b, [[0.2, 0.93, 0.98, 0.04], [0.28, 0.91, 1.05, 0.13], [0.38, 0.9, 1.03, 0.12], [0.44, 0.93, 0.98, 0.05]], { along: 6 }));
  b.add('trim', shell(b, [[0.36, 0.925, 1.005, 0.095], [0.44, 0.93, 1.0, 0.085], [0.458, 0.95, 0.985, 0.04]], { along: 4 }), { ...STYLE.headlamp, glow: 1.3 });
  bars(b, spec.hands, [0.97, 0.27]);
  b.add('trim', b.box([0.3, 0.07, 0.42], [0, 0.29, 0.24], [0, 0, 0], 0.03), STYLE.plastic); // floor
  both((s) => b.add('paint', b.box([0.03, 0.09, 0.5], [s * 0.165, 0.28, 0.2], [0, 0, 0], 0.014)));
  // Tail: narrow at the knees, wide under the seat, rising to the lamp.
  b.add('paint', shell(b, [[-0.86, 0.68, 0.74, 0.03], [-0.76, 0.56, 0.78, 0.1], [-0.45, 0.42, 0.77, 0.155], [-0.12, 0.3, 0.73, 0.15], [0.02, 0.28, 0.66, 0.11], [0.06, 0.3, 0.6, 0.06]], { along: 14, n: 3 }));
  b.add('trim', shell(b, [[-0.74, 0.77, 0.84, 0.07], [-0.55, 0.74, 0.86, 0.125], [-0.25, 0.7, 0.8, 0.14], [0.0, 0.66, 0.75, 0.09], [0.05, 0.67, 0.71, 0.04]], { along: 10, n: 3 }), VINYL);
  both((s) => b.add('trim', b.tube([[s * 0.12, 0.8, -0.6], [s * 0.13, 0.86, -0.78], [0, 0.87, -0.88]], 0.012, 6), STYLE.dull));
  // Engine and drive case beside the rear wheel.
  b.add('trim', b.box([0.11, 0.17, 0.5], [0.13, y + 0.03, rear + 0.2], [0.05, 0, 0], 0.05), STYLE.iron);
  b.add('trim', b.drum(0.09, 0.03, [0.19, y + 0.05, rear + 0.36], 'x', 18), STYLE.plastic);
  b.add('trim', b.tube([[0.15, y, rear], [0.15, 0.6, rear - 0.05]], 0.018, 6), STYLE.dull);
  silencer(b, [[-0.08, 0.3, -0.15], [-0.15, 0.24, -0.3], [-0.17, 0.27, -0.4], [-0.18, 0.38, -0.82]], 0.055);
  fork(b, spec, [0.6, 0.46], 0.02);
  fender(b, 'paint', undefined, [y, front], 0.3, 0.075, 0.5, 2.5);
  fender(b, 'trim', STYLE.plastic, [y, rear], 0.31, 0.075, -0.2, 1.4);
  rearEnd(b, [0.71, -0.87], 0.5);
}

function underbone(b, spec) {
  const { y, front, rear } = spec.hub;
  // Side fairing: sweeps from the headstock down past the engine.
  both((s) => {
    const panel = (u, t) => [s * (0.03 + 0.15 * Math.sin((Math.PI / 2) * Math.min(1, u * 2.2)) * (1 - 0.3 * t) * (1 - 0.35 * u)), 0.87 - 0.14 * u - t * (0.3 + 0.2 * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.1))), 0.47 - 0.5 * u - 0.07 * t];
    const [us, ts] = [steps(0, 1, b.n(10)), steps(0, 1, b.n(6))];
    b.add('paint', patch(panel, us, ts, { from: [0, 0.6, 0.25] }));
    b.add('trim', patch(panel, us, ts, { from: [0, 0.6, 0.25], inside: true, lift: 0.01 }), STYLE.plastic);
    b.add('trim', patch(panel, steps(0.1, 0.75, b.n(5)), [0.42, 0.58], { from: [0, 0.6, 0.25], lift: 0.005 }), { color: 0xe8e8e4, rough: 0.35 });
    b.add('trim', b.drum(0.02, 0.14, [s * 0.2, 0.31, -0.06], 'x', 8), STYLE.rubber);
  });
  b.add('paint', shell(b, [[-0.02, 0.6, 0.7, 0.05], [0.1, 0.55, 0.76, 0.085], [0.3, 0.6, 0.85, 0.09], [0.46, 0.72, 0.88, 0.07]], { along: 6 }));
  // Headlamp cowl.
  b.add('paint', shell(b, [[0.26, 0.9, 0.98, 0.05], [0.34, 0.86, 1.03, 0.12], [0.48, 0.84, 0.98, 0.12], [0.56, 0.88, 0.93, 0.05]], { along: 7 }));
  both((s) => b.add('trim', b.box([0.085, 0.05, 0.05], [s * 0.052, 0.905, 0.535], [0.3, s * 0.35, s * 0.15], 0.015), { ...STYLE.headlamp, glow: 1.4 }));
  bars(b, spec.hands, [0.95, 0.3]);
  // Tail and one long seat.
  b.add('paint', shell(b, [[-0.92, 0.8, 0.85, 0.03], [-0.8, 0.72, 0.86, 0.085], [-0.5, 0.6, 0.8, 0.12], [-0.2, 0.52, 0.75, 0.12], [0.02, 0.52, 0.7, 0.07]], { along: 10 }));
  b.add('trim', shell(b, [[-0.82, 0.84, 0.88, 0.06], [-0.6, 0.8, 0.87, 0.115], [-0.3, 0.72, 0.8, 0.13], [0.0, 0.7, 0.77, 0.09], [0.06, 0.71, 0.74, 0.04]], { along: 9, n: 3 }), VINYL);
  both((s) => b.add('trim', b.tube([[s * 0.11, 0.84, -0.66], [s * 0.13, 0.9, -0.84], [0, 0.91, -0.94]], 0.012, 6), STYLE.dull));
  engine(b, 0.36, 0.08, 0.9);
  swingarm(b, spec);
  silencer(b, [[-0.05, 0.42, 0.24], [-0.1, 0.24, 0.16], [-0.13, 0.24, -0.25], [-0.17, 0.42, -0.84]], 0.05);
  fork(b, spec, [0.8, 0.44]);
  fender(b, 'paint', undefined, [y, front], 0.325, 0.06, 0.55, 2.3);
  fender(b, 'trim', STYLE.plastic, [y, rear], 0.35, 0.06, 0.0, 1.5);
  rearEnd(b, [0.82, -0.94], 0.58);
}

function engine(b, y, z, k) {
  b.add('trim', b.box([0.24 * k, 0.22 * k, 0.36 * k], [0, y, z], [0, 0, 0], 0.05), STYLE.iron);
  b.add('trim', b.drum(0.095 * k, 0.29 * k, [0, y, z - 0.06], 'x', 18), STYLE.dull);
  for (let i = 0; i < b.n(6); i++) b.add('trim', b.box([0.19 * k, 0.012, 0.18 * k], [0, y + 0.1 + i * 0.03, z + 0.14 + i * 0.012], [0.35, 0, 0], 0), STYLE.iron);
}

function swingarm(b, { hub: { y, rear } }) {
  both((s) => {
    b.add('trim', b.tube([[s * 0.09, 0.38, -0.12], [s * 0.095, y, rear]], 0.02, 6), STYLE.iron);
    b.add('trim', b.tube([[s * 0.1, y + 0.03, rear + 0.04], [s * 0.1, 0.68, rear + 0.14]], 0.022, 8), { color: 0xb3261a, rough: 0.4 });
  });
  b.add('trim', b.box([0.03, 0.05, 0.46], [0.11, y + 0.05, rear + 0.24], [-0.1, 0, 0], 0.01), STYLE.plastic);
  b.add('trim', b.drum(0.09, 0.05, [0, y, rear], 'x', 16), STYLE.iron);
}

function sport(b, spec) {
  const { y, front, rear } = spec.hub;
  // Fairing: a nose with two lamps, sides that wrap the engine, and a small screen.
  b.add('paint', shell(b, [[0.22, 0.86, 0.96, 0.1], [0.36, 0.78, 1.02, 0.18], [0.56, 0.74, 0.96, 0.16], [0.7, 0.78, 0.86, 0.07], [0.74, 0.8, 0.83, 0.02]], { along: 9 }));
  both((s) => {
    b.add('trim', b.box([0.12, 0.04, 0.09], [s * 0.085, 0.835, 0.655], [0.45, s * 0.65, s * 0.2], 0.015), { ...STYLE.headlamp, glow: 1.5 });
    const side = (u, t) => [s * (0.09 + (0.11 + 0.035 * Math.sin(Math.PI * t)) * Math.sin((Math.PI / 2) * Math.min(1, u * 2.4 + 0.1)) - 0.07 * u * u), 0.86 - 0.58 * t, 0.56 - 0.24 * t - u * (0.3 + 0.34 * t)];
    const [us, ts] = [steps(0, 1, b.n(8)), steps(0, 1, b.n(8))];
    b.add('paint', patch(side, us, ts, { from: [0, 0.6, 0.2] }));
    b.add('trim', patch(side, us, ts, { from: [0, 0.6, 0.2], inside: true, lift: 0.01 }), STYLE.plastic);
    b.add('trim', patch(side, steps(0.12, 0.9, 3), steps(0.55, 0.64, 1), { from: [0, 0.6, 0.2], lift: 0.005 }), STYLE.gloss);
    b.add('trim', b.drum(0.02, 0.12, [s * 0.2, 0.36, -0.22], 'x', 8), STYLE.rubber);
  });
  b.add('trim', patch((u, t) => [Math.sin(u) * 0.14 * (1 - 0.45 * t), 0.98 + 0.16 * t, 0.5 - 0.2 * t + (Math.cos(u) - 1) * 0.12], steps(-1.2, 1.2, b.n(8)), steps(0, 1, b.n(4)), { from: [0, 1, 0] }), { color: 0x0b0d10, rough: 0.08 });
  b.add('paint', shell(b, [[-0.14, 0.72, 0.82, 0.07], [0.0, 0.68, 0.94, 0.13], [0.16, 0.7, 1.0, 0.16], [0.28, 0.74, 0.95, 0.12], [0.32, 0.78, 0.88, 0.06]], { along: 9 }));
  b.add('trim', shell(b, [[-0.48, 0.77, 0.85, 0.08], [-0.3, 0.72, 0.82, 0.14], [-0.12, 0.71, 0.81, 0.1], [-0.08, 0.73, 0.79, 0.05]], { along: 7, n: 3 }), VINYL);
  b.add('paint', shell(b, [[-0.92, 0.92, 0.95, 0.03], [-0.76, 0.84, 0.97, 0.085], [-0.5, 0.72, 0.9, 0.12], [-0.3, 0.64, 0.76, 0.11]], { along: 8 }));
  b.add('trim', shell(b, [[-0.8, 0.95, 0.985, 0.05], [-0.65, 0.91, 0.965, 0.095], [-0.48, 0.86, 0.91, 0.08]], { along: 5, n: 3 }), VINYL);
  both((s) => b.add('trim', b.tube([[s * 0.1, 0.8, 0.36], [s * 0.12, 0.6, 0.05], [s * 0.12, 0.42, -0.16]], 0.03, 6), STYLE.dull)); // frame
  engine(b, 0.4, 0.08, 1.15);
  swingarm(b, spec);
  bars(b, spec.hands, [0.93, 0.36]);
  silencer(b, [[-0.05, 0.4, 0.26], [-0.1, 0.22, 0.16], [-0.13, 0.23, -0.25], [-0.2, 0.46, -0.72]], 0.062);
  fork(b, spec, [0.88, 0.42], 0.03);
  fender(b, 'paint', undefined, [y, front], 0.325, 0.075, 0.7, 2.2);
  rearEnd(b, [0.915, -0.93], 0.62);
}

const MAKE = { scooter, underbone, sport };

export function buildMotorcycle(b, spec) {
  MAKE[spec.style](b, spec);
  addPerson(b, spec.rider);
  if (spec.pillion) addPerson(b, spec.pillion);
  if (spec.box) topBox(b, ...spec.box);
}
