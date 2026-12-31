// People seated on motorcycles and in open vehicles. Simple, but with real proportions: about 1.68 m tall.
import * as THREE from 'three';
import { patch, steps } from './geometry.js';
import { STYLE } from './materials.js';
import { joint, limb } from './shapes.js';

const SKIN = { color: 0x8a5a3c, rough: 0.6 };
const HAIR = { color: 0x0d0b0a, rough: 0.75 };
const SHOE = { color: 0x1a1a1c, rough: 0.7 };
const DENIM = { color: 0x232c3d, rough: 0.9 };
const KHAKI = { color: 0x6d6350, rough: 0.9 };
export const CLOTH = { color: 0xffffff, rough: 0.85, tint: 2 };
const TAU = Math.PI * 2;

function egg(b, [x, y, z], [rx, ry, rz], { from = 0, to = Math.PI, a0 = 0, a1 = TAU, round = 16 } = {}) {
  const at = (a, t) => [x + Math.sin(a) * Math.sin(t) * rx, y + Math.cos(t) * ry, z + Math.cos(a) * Math.sin(t) * rz];
  return patch(at, steps(a0, a1, Math.max(6, b.n(round))), steps(Math.max(0.02, from), Math.min(Math.PI - 0.02, to), Math.max(4, b.n(10))), { from: [x, y, z] });
}

function helmet(b, at, tilt, tint, open) {
  const look = { color: tint ? 0xffffff : 0x111215, rough: 0.18, tint: tint ? 1 : 0 };
  const place = (g) => g.rotateX(tilt).translate(...at);
  b.add('trim', place(egg(b, [0, 0, -0.005], [0.122, 0.15, 0.142], { to: open ? 1.85 : 2.6 })), look);
  if (open) {
    b.add('trim', place(egg(b, [0, -0.02, 0.0], [0.082, 0.115, 0.1])), SKIN);
    b.add('trim', place(egg(b, [0, 0.015, 0.004], [0.124, 0.15, 0.148], { from: 1.15, to: 1.95, a0: -1.2, a1: 1.2 })), STYLE.gloss);
  } else {
    b.add('trim', place(egg(b, [0, 0, 0.002], [0.122, 0.15, 0.142], { from: 1.18, to: 1.72, a0: -1.15, a1: 1.15 })), STYLE.gloss);
    b.add('trim', place(egg(b, [0, -0.012, 0.012], [0.112, 0.145, 0.14], { from: 1.72, to: 2.45, a0: -1.3, a1: 1.3 })), look);
    b.add('trim', place(egg(b, [0, -0.012, 0.012], [0.114, 0.147, 0.142], { from: 1.95, to: 2.08, a0: -0.25, a1: 0.25 })), STYLE.gap);
  }
}

// `hip` is the middle of the hips, `lean` how far the back tips forwards. `hands` and `feet` are for the left (+X) side and are mirrored.
export function addPerson(b, { x = 0, hip: [hy, hz], lean = 0.15, hands, feet, head = 'helmet', tint = true, trousers = 0, wide = 0, bag = false }) {
  const rider = head === 'helmet' || head === 'open'; // passengers sit half hidden, so their joints stay plain
  const up = (d, out = 0) => [x, hy + Math.cos(lean) * d - Math.sin(lean) * out, hz + Math.sin(lean) * d + Math.cos(lean) * out];
  const [, neckY, neckZ] = up(0.52);
  const jacket = limb(b, [up(-0.06), up(0.1, -0.02), up(0.26, -0.035), up(0.4, -0.02), up(0.5)], [0.13, 0.135, 0.145, 0.13, 0.06], { flat: 1.3, round: 14, along: 3 });
  b.add('trim', jacket, CLOTH);
  if (bag) b.add('trim', b.box([0.28, 0.4, 0.15], up(0.27, -0.21), [lean, 0, 0], 0.05), { color: 0x1c1e22, rough: 0.9 });
  const at = [x, neckY + 0.13, neckZ + 0.045];
  b.add('trim', limb(b, [[x, neckY - 0.04, neckZ], [x, neckY + 0.08, neckZ + 0.025]], [0.055, 0.05]), SKIN);
  if (rider) helmet(b, at, 0.08, tint, head === 'open');
  else {
    b.add('trim', egg(b, at, [0.08, 0.115, 0.098]), SKIN);
    b.add('trim', egg(b, [at[0], at[1] + 0.012, at[2] - 0.012], [0.09, 0.118, 0.103], { to: 1.35 }), HAIR);
  }
  const leg = trousers ? KHAKI : DENIM;
  for (const s of [1, -1]) {
    const side = (p) => [x + s * (p[0]), p[1], p[2]];
    const [, sy, sz] = up(0.43);
    const shoulder = side([0.175, sy, sz]);
    const hand = side(hands);
    const elbow = joint(shoulder, hand, 0.29, 0.27, [s * 0.75, -0.75, -0.25]);
    const wrist = [0, 1, 2].map((i) => elbow[i] + (hand[i] - elbow[i]) * 0.92);
    b.add('trim', limb(b, [side([0.1, sy + 0.02, sz]), shoulder, elbow, wrist], [0.05, 0.064, 0.05, 0.034], { along: 5 }), CLOTH);
    if (rider) b.add('trim', egg(b, elbow, [0.052, 0.052, 0.052], { round: 8 }), CLOTH);
    b.add('trim', egg(b, hand, [0.045, 0.04, 0.055], { round: 8 }), SKIN);
    const hipSide = side([0.09, hy - 0.01, hz]);
    const foot = side(feet);
    const ankle = [foot[0], foot[1] + 0.08, foot[2] - 0.06];
    const knee = joint(hipSide, ankle, 0.43, 0.42, [s * (0.12 + wide), 0.7, 0.7]);
    b.add('trim', limb(b, [hipSide, knee, ankle], [0.092, 0.066, 0.046], { along: 7 }), leg);
    if (rider) b.add('trim', egg(b, knee, [0.07, 0.07, 0.07], { round: 10 }), leg); // rounds off the bend
    b.add('trim', b.box([0.09, 0.085, 0.25], [foot[0], foot[1] + 0.03, foot[2]], [0, 0, 0], 0.035), SHOE);
  }
}
