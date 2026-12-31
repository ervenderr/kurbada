// The SUV and the pickup share a nose, a lower body and a cab. The origin is on the ground, nose towards +Z.
import * as THREE from 'three';
import { curve, patch, ribbon, steps } from './geometry.js';
import { STYLE } from './materials.js';
import { uvOf } from './decals.js';
import { sides, wrap } from './shapes.js';

const { clamp, lerp } = THREE.MathUtils;
const TINTED = { color: 0x07090b, rough: 0.05 };
const FRONT = 1.86;
const NOSE = FRONT + 1;

export function buildUtility(b, spec) {
  const { half, rear, tail, belt, cab } = spec.body;
  const { y: hub, front: axle, rear: back, radius } = spec.hub;
  const top = curve([[rear - 1, belt], [-1, belt], [0.6, belt], [1.2, belt - 0.02], [FRONT, belt - 0.07], [FRONT + 0.5, belt - 0.1], [NOSE, belt - 0.11]]);
  const skin = wrap({
    half, front: FRONT, rear,
    nose: (y) => 2.33 - 0.16 * clamp((y - 0.82) / 0.35, 0, 1) ** 2 - 0.1 * clamp((0.55 - y) / 0.3, 0, 1),
    tail: (y) => tail + 0.05 * clamp((y - 0.9) / 0.3, 0, 1),
    inset: (y, p) => 0.035 * clamp((y - 0.72) / 0.4, 0, 1.2) ** 2 + 0.05 * clamp((0.6 - y) / 0.25, 0, 1.2) ** 2 + 0.012 * Math.exp(-(((y - 0.93) / 0.025) ** 2)) + 0.045 * clamp((y - top(p) + 0.05) / 0.05, 0, 1) ** 2,
  });
  const from = [0, 0.7, 0];
  const rows = [0, 0.12, 0.3, 0.5, ...(b.full ? [0.66, 0.72, 0.78] : [0.72]), 0.93, 0.97, 1];
  const ps = sides(b, skin, { front: FRONT, rear, arches: [axle, back], R: radius + 0.075, hub, sill: 0.36, top, rows, under: STYLE.plastic });
  // Hood, and a deck behind it that the cab covers.
  const lid = (p, s) => { const [x, y, z] = skin(p, top(p)); return [x * (1 - s), y + (p > 0 ? 0.05 : 0) * (1 - (1 - s) ** 2.4), z]; };
  b.both('paint', patch(lid, ps.filter((p) => p > (spec.bed ? cab.rear - 0.1 : rear - 1.01)), [0, 0.1, 0.4, 0.7, 1], { from: [0, 0, 0.8] }));
  b.add('trim', b.box([half * 1.7, 0.12, 3.9], [0, 0.4, 0], [0, 0, 0], 0), STYLE.under);

  addNose(b, skin, top, belt);
  addCab(b, { half: half - 0.03, y0: belt - 0.03, ...cab }, spec.bed);
  if (spec.bed) addBed(b, skin, { half, rear, tail, belt, from: cab.rear - 0.1 });

  // Lamps, bumper and plate at the back.
  const strip = (us, ys, look, lift = 0.006) => b.both('trim', patch(skin, us, ys, { from, lift }), look);
  strip(steps(rear - 0.02, rear - 0.52, b.n(6)), steps(belt - 0.32, belt - 0.05, b.n(3)), STYLE.tail);
  strip(steps(rear - 0.05, rear - 0.5, b.n(6)), [belt - 0.22, belt - 0.17], { ...STYLE.amber, color: 0xc9ced2 }, 0.012);
  strip(steps(rear, rear - 1, b.n(8)), [0.4, 0.6], STYLE.plastic, 0.02);
  b.add('trim', b.box([0.9, 0.04, 0.02], [0, belt - 0.1, tail - 0.01], [0, 0, 0], 0.008), STYLE.chrome);
  b.add('decal', patch((x, y) => [x, y, tail - 0.012], [0.2, -0.2], [0.68, 0.82], { from: [0, 0.75, 0], uv: uvOf('sedan', 'plate') }));
  b.both('trim', patch(skin, ps.filter((p) => p > back + radius + 0.12 && p < axle - radius - 0.12), [0.37, 0.52], { from, lift: 0.014 }), STYLE.plastic); // sill
  for (const p of [0.75, -0.15, ...(spec.bed ? [] : [-0.95])]) b.both('trim', ribbon(skin, steps(0.5, belt - 0.03, b.n(6)).map((y) => [p, y]), 0.008, { from }), STYLE.gap);
  for (const p of [0.02, -0.82]) b.both('trim', b.box([0.03, 0.03, 0.2], [half - 0.01, belt - 0.13, p], [0, 0, 0], 0.01), STYLE.chrome);
  b.both('paint', b.box([0.2, 0.15, 0.11], [half + 0.12, belt + 0.12, 0.72], [0, 0.1, 0], 0.05));
  b.both('trim', b.box([0.17, 0.12, 0.012], [half + 0.12, belt + 0.12, 0.665], [0, 0.1, 0], 0.005), STYLE.chrome);
}

function addNose(b, skin, top, belt) {
  const from = [0, 0.7, 0];
  const on = (us, ys, look, lift = 0.006) => b.both('trim', patch(skin, us, ys, { from, lift }), look);
  const [lo, hi] = [belt - 0.33, belt - 0.17];
  on(steps(FRONT + 0.12, FRONT + 0.56, b.n(6)), [lo + 0.02, hi], STYLE.gloss);
  on(steps(FRONT + 0.3, FRONT + 0.5, b.n(3)), [lo + 0.05, hi - 0.03], { ...STYLE.headlamp, glow: 0.9 }, 0.012);
  on(steps(FRONT + 0.14, FRONT + 0.27, b.n(3)), [lo + 0.05, hi - 0.03], STYLE.reflector, 0.012);
  on(steps(FRONT + 0.6, NOSE, b.n(4)), [lo - 0.08, hi], STYLE.gap);
  for (const y of [lo - 0.02, lo + 0.05, lo + 0.12]) on(steps(FRONT + 0.6, NOSE, b.n(4)), [y - 0.014, y + 0.014], STYLE.chrome, 0.018);
  on(steps(FRONT, NOSE, b.n(8)), [0.37, 0.53], STYLE.plastic, 0.02);
  on(steps(FRONT + 0.5, NOSE, b.n(4)), [0.55, 0.64], STYLE.gap, 0.008);
  on(steps(FRONT + 0.18, FRONT + 0.36, b.n(2)), [0.56, 0.63], { ...STYLE.reflector, glow: 0.3 }, 0.01);
  b.both('trim', ribbon((p, s) => { const [x, y, z] = skin(p, top(p)); return [x * (1 - s), y + 0.05 * (1 - (1 - s) ** 2.4), z]; }, steps(1.15, FRONT + 0.42, b.n(6)).map((p) => [p, 0.14]), 0.008, { from: [0, 0, 1.5], lift: 0.009 }), STYLE.gap);
  b.add('decal', patch((x, y) => [x, y, 2.362], [-0.2, 0.2], [0.44, 0.56], { from: [0, 0.5, 0], uv: uvOf('sedan', 'plate') }));
}

// Pillars and roof are painted; the windows are dark panes laid just outside them.
function addCab(b, { half, y0, y1, front, noseLow, noseHigh, rear, tailLow, tailHigh, lean }, single) {
  const up = (y) => (y - y0) / (y1 - y0);
  const skin = wrap({
    half, front, rear, bow: 5,
    nose: (y) => lerp(noseLow, noseHigh, up(y)) - 0.05 * clamp((up(y) - 0.9) / 0.1, 0, 1) ** 2,
    tail: (y) => lerp(tailLow, tailHigh, up(y)) + 0.04 * clamp((up(y) - 0.9) / 0.1, 0, 1) ** 2,
    inset: (y) => lean * up(y) + 0.09 * clamp((up(y) - 0.86) / 0.14, 0, 1) ** 2,
  });
  const from = [0, (y0 + y1) / 2, (front + rear) / 2];
  const ps = [...steps(rear - 1, rear, b.n(10)), ...steps(rear, front, b.n(4)).slice(1, -1), ...steps(front, front + 1, b.n(10))];
  b.both('paint', patch((p, v) => skin(p, lerp(y0, y1, v)), ps, [0, 0.4, 0.86, 0.91, 0.96, 1], { from }));
  b.both('paint', patch((p, s) => { const [x, y, z] = skin(p, y1); return [x * (1 - s), y + 0.045 * (1 - (1 - s) ** 2), z]; }, ps, steps(0, 1, b.n(5)), { from }));
  const pane = (p0, p1, v0 = 0.1, v1 = 0.84, look = TINTED) => {
    const us = steps(p0, p1, b.n(7));
    b.both('trim', patch((p, v) => skin(p, lerp(y0, y1, v)), us, steps(v0, v1, b.n(3)), { from, lift: 0.006 }), look);
  };
  const middle = lerp(rear, front, 0.42);
  pane(front + 0.57, front + 1, 0.08, 0.88);
  pane(middle + 0.04, front + 0.43);
  pane(single ? rear - 0.3 : lerp(rear, middle, 0.36), middle - 0.04);
  if (!single) pane(rear - 0.4, lerp(rear, middle, 0.36) - 0.06);
  pane(rear - 1, rear - 0.58, 0.16, 0.84);
  b.both('trim', ribbon((p, v) => skin(p, lerp(y0, y1, v)), steps(rear - 0.3, front + 0.4, b.n(8)).map((p) => [p, 0.07]), 0.016, { from, lift: 0.006 }), STYLE.chrome);
  if (!single) b.both('trim', b.tube([[half - lean - 0.12, y1 + 0.03, front - 0.05], [half - lean - 0.1, y1 + 0.075, front - 0.3], [half - lean - 0.1, y1 + 0.075, rear + 0.2], [half - lean - 0.12, y1 + 0.03, rear]], 0.016, 6), STYLE.dull); // roof rails
}

function addBed(b, skin, { half, rear, tail, belt, from: start }) {
  const deep = belt - 0.42;
  const end = tail + 0.1;
  const x = half - 0.12;
  const mid = (start + end) / 2;
  b.add('trim', b.box([x * 2, 0.03, start - end], [0, deep, mid], [0, 0, 0], 0), STYLE.plastic);
  b.both('trim', patch((z, y) => [x, y, z], [end, start], [deep, belt], { from: [9, 1, mid] }), STYLE.plastic);
  b.both('paint', b.box([0.13, 0.03, start - end + 0.06], [half - 0.085, belt, mid], [0, 0, 0], 0.012));
  b.add('trim', patch((u, y) => [u, y, end], [-x, x], [deep, belt], { from: [0, 1, -9] }), STYLE.plastic);
  b.add('paint', b.box([x * 2 + 0.1, 0.03, 0.11], [0, belt, tail + 0.075], [0, 0, 0], 0.012));
  b.both('trim', b.tube([[half - 0.12, belt, start - 0.06], [half - 0.26, belt + 0.42, start - 0.12], [0, belt + 0.44, start - 0.12]], 0.032, 8), STYLE.plastic); // roll bar
  // Something to carry: crates of vegetables and a sack.
  const crate = { color: 0x8a6a42, rough: 0.9 };
  b.add('trim', b.box([0.62, 0.32, 0.45], [0.36, deep + 0.18, mid + 0.25], [0, 0.05, 0], 0.01), crate);
  b.add('trim', b.box([0.56, 0.1, 0.4], [0.36, deep + 0.36, mid + 0.25], [0, 0.05, 0], 0.04), { color: 0x4c7a2c, rough: 0.9 });
  b.add('trim', b.box([0.62, 0.32, 0.45], [-0.36, deep + 0.18, mid + 0.2], [0, -0.08, 0], 0.01), crate);
  b.add('trim', b.box([0.56, 0.1, 0.4], [-0.36, deep + 0.36, mid + 0.2], [0, -0.08, 0], 0.04), { color: 0xb8521e, rough: 0.9 });
  b.add('trim', b.box([0.5, 0.26, 0.75], [0.1, deep + 0.14, mid - 0.45], [0, 0.4, 0], 0.11), { color: 0xc2b48c, rough: 0.95 });
}
