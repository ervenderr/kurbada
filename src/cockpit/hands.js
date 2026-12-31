// Gloved hands, sleeves and the rider. The left hand is modelled in its grip's frame (+X outward along the grip, +Y up,
// +Z forward) and mirrored for the right.
import * as THREE from 'three';
import { mirrored, patch, steps } from '../vehicles/geometry.js';
import { SKIN } from './config.js';
import { LOOK, tint } from './materials.js';
import { blend, limb, loft, pad, skin } from './shapes.js';

const { smoothstep, lerp } = THREE.MathUtils;
const FINGERS = [-0.037, -0.0125, 0.0125, 0.035]; // index to little finger, along the grip
const SIZE = [1, 1.04, 1, 0.88];
const SQUEEZE = 0.019; // metres the fingers on the lever pull back
const WRIST = [0, 0.013, -0.12];

function finger(x, i, onLever) {
  const r = SIZE[i];
  const path = onLever
    ? [[x, 0.036, -0.008], [x - 0.002, 0.031, 0.040], [x - 0.003, 0.014, 0.070], [x - 0.003, -0.012, 0.077]]
    : [[x, 0.036, -0.010], [x, 0.025, 0.033], [x, -0.012, 0.035], [x, -0.028, 0.010]];
  const [a, b, c, d] = path;
  return blend(0.005, limb(a, b, 0.0122 * r, 0.0112 * r), limb(b, c, 0.0116 * r, 0.0102 * r), limb(c, d, 0.0104 * r, 0.0092 * r));
}

function handDistance() {
  const bones = FINGERS.map((x, i) => limb([x * 0.66, 0.02, -0.09], [x, 0.0365, -0.01], 0.0145, 0.0128 * SIZE[i]));
  const back = blend(0.013, ...bones, limb([-0.02, 0.006, -0.072], [0.024, 0.006, -0.066], 0.017), limb([-0.012, 0.014, -0.09], [-0.014, 0.012, -0.13], 0.024), limb([0.012, 0.014, -0.09], [0.012, 0.012, -0.13], 0.024));
  const thumb = blend(0.007, limb([-0.03, 0.01, -0.07], [-0.053, 0.0, -0.028], 0.0165, 0.0135), limb([-0.053, 0.0, -0.028], [-0.054, -0.024, 0.002], 0.0135, 0.0115), limb([-0.054, -0.024, 0.002], [-0.044, -0.031, 0.021], 0.0112, 0.0095));
  const palm = blend(0.012, back, thumb);
  // Fingers meet the palm softly but keep a crease between each other.
  const fingers = FINGERS.map((x, i) => finger(x, i, i < 2));
  return (x, y, z) => {
    let d = Infinity;
    for (const f of fingers) d = Math.min(d, f(x, y, z));
    const p = palm(x, y, z);
    const h = Math.max(0.009 - Math.abs(d - p), 0) / 0.009;
    return Math.min(d, p) - h * h * 0.00225;
  };
}

function restyle(geometry, styleAt) {
  const { position, color, surface } = geometry.attributes;
  const c = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const s = styleAt(position.getX(i), position.getY(i), position.getZ(i));
    if (!s) continue;
    c.set(s.color);
    color.setXYZ(i, c.r, c.g, c.b);
    surface.setXYZ(i, s.rough, s.metal, s.glow);
  }
}

export function addHand(b, color) {
  const size = b.full ? SKIN.hand : SKIN.cheapHand;
  const distance = handDistance();
  const bounds = [[-0.082, -0.05, -0.137], [0.056, 0.062, 0.096]];
  const accent = tint(LOOK.cloth, color);
  const hand = skin(distance, bounds, size);
  b.add('trim', hand, LOOK.leather);
  restyle(hand, (x, y, z) => (y > 0.016 && z > -0.082 && z < -0.03 && Math.abs(x) < 0.043 ? accent : null));
  if (b.full) {
    // Raised pieces: a moulded knuckle guard and a pad on each finger.
    const guard = pad([-0.001, 0.045, -0.008], [0.047, 0.016, 0.0135], 0.006, -0.12);
    b.add('trim', skin((x, y, z) => Math.max(distance(x, y, z) - 0.0036, guard(x, y, z)), [[-0.056, 0.026, -0.03], [0.052, 0.064, 0.014]], 0.0026), LOOK.black);
    FINGERS.forEach((x, i) => {
      const f = finger(x, i, i < 2);
      const region = pad([x - 0.001, 0.044, i < 2 ? 0.029 : 0.023], [0.0072, 0.012, 0.0085], 0.003, 0.15);
      b.add('trim', skin((a, c, d) => Math.max(f(a, c, d) - 0.0019, region(a, c, d)), [[x - 0.013, 0.026, 0.008], [x + 0.013, 0.058, 0.044]], 0.0023), LOOK.rubber);
    });
  }
  // Cuff with a pull strap, over the end of the sleeve.
  b.add('trim', loft(b, 'z', [[-0.178, 0, 0.007, 0.0455, 0.0385], [-0.15, 0, 0.009, 0.0435, 0.036], [-0.122, 0, 0.0125, 0.0395, 0.0305], [-0.108, 0, 0.0135, 0.0385, 0.028]], { along: 3 }), LOOK.leather);
  for (const [z, w, h] of [[-0.177, 0.0462, 0.0392], [-0.109, 0.0395, 0.029]]) b.add('trim', loft(b, 'z', [[z - 0.003, 0, 0.0085, w, h], [z, 0, 0.0085, w + 0.0014, h + 0.0014], [z + 0.003, 0, 0.0085, w, h]], { along: 2 }), accent);
  b.add('trim', loft(b, 'z', [[-0.143, 0, 0.011, 0.043, 0.0352], [-0.142, 0, 0.011, 0.0445, 0.0368], [-0.126, 0, 0.012, 0.042, 0.0335], [-0.125, 0, 0.012, 0.0402, 0.0315]], { along: 2, arc: [0.35, Math.PI * 1.1] }), LOOK.rubber);
}

// Lets the two fingers on the lever pull: a second shape the mesh blends towards.
export function addSqueeze(geometry) {
  const from = geometry.attributes.position;
  const to = from.clone();
  for (let i = 0; i < from.count; i++) {
    const pull = smoothstep(from.getZ(i), 0.004, 0.068) * smoothstep(-from.getX(i), -0.004, 0.004) * smoothstep(from.getY(i), -0.03, -0.02);
    to.setZ(i, from.getZ(i) - SQUEEZE * pull);
  }
  geometry.morphAttributes.position = [to];
  return geometry;
}
export function mirroredHand(geometry) {
  const copy = mirrored(geometry);
  const to = geometry.morphAttributes.position[0].clone();
  for (let i = 0; i < to.count; i++) to.setX(i, -to.getX(i));
  copy.morphAttributes.position = [to];
  return copy;
}

export const SLEEVE = 0.34; // metres from wrist to elbow
export const wrist = new THREE.Vector3(...WRIST);

// A jacket sleeve from the wrist at the origin back along -Z, creased where it bunches up.
export function addSleeve(b, color) {
  const fn = (t, v) => {
    const crease = 0.0032 * Math.sin(t * 34 + Math.sin(v + 0.6) * 1.7) * smoothstep(t, 0.02, 0.2) + 0.002 * Math.sin(t * 71 + Math.cos(v * 2) * 2.3);
    const r = lerp(0.033, 0.062, t ** 0.7) + crease * (0.65 + 0.35 * Math.sin(v * 2 + t * 5));
    return [Math.cos(v) * r * 1.06, Math.sin(v) * r * 0.94 - 0.008 * Math.sin(t * Math.PI), -0.022 - t * (SLEEVE - 0.022)];
  };
  b.add('trim', patch(fn, steps(0, 1, b.n(48)), steps(0, Math.PI * 2, b.n(28)), { from: fn(0.5, 0).map((c, i) => (i ? c : 0)) }), tint(LOOK.cloth, color));
  // Reflective piping along the outside.
  const pipe = (t, w) => {
    const p = fn(t, 0.35 + w * 0.09);
    return [p[0] * 1.02, p[1] * 1.02, p[2]];
  };
  b.add('trim', patch(pipe, steps(0.1, 1, b.n(40)), [-1, 1], { from: [0, 0, -SLEEVE / 2] }), { color: 0xa9aeb0, rough: 0.35, metal: 0.4 });
}

// Pieces sewn onto a surface: the part of it inside `region`, raised by `lift`, over a slightly wider dark seam.
function sewn(b, surface, region, bounds, lift, look, seam = 0.006) {
  if (!b.full) return;
  const piece = (raise, wider) => {
    const g = skin((x, y, z) => Math.max(surface(x, y, z) - raise, region(x, y, z) - wider), bounds, SKIN.panel);
    const { position } = g.attributes;
    const hidden = Array.from({ length: position.count }, (_, i) => surface(position.getX(i), position.getY(i), position.getZ(i)) < -0.004);
    const { array } = g.index;
    return g.setIndex([...array].filter((_, i) => { const t = i - (i % 3); return !(hidden[array[t]] && hidden[array[t + 1]] && hidden[array[t + 2]]); }));
  };
  if (seam) b.add('trim', piece(lift * 0.5, seam), LOOK.gap);
  b.add('trim', piece(lift, 0), look);
}
// Cloth bunching up across a limb: deeper where `where` (0..1) says so.
const folds = (d, x, y, z, where) => d + 0.0045 * where * (Math.sin(y * 105 + Math.sin(x * 17 + z * 9) * 2.1) + 0.6 * Math.sin(y * 61 - x * 38 + z * 27));
const REFLECTIVE = { color: 0xb4babd, rough: 0.35, metal: 0.4 };

// The rider without the head, which would block the view from inside it. Joints come from the bike's rig.
export function addRider(b, rig, seat, elbow) {
  const both = (f) => { const [p, q] = [f(1), f(-1)]; return (x, y, z) => Math.min(p(x, y, z), q(x, y, z)); };
  const side = ([x, y, z], s) => [x * s, y, z];
  const shoulder = [0.175, seat - 0.275, -0.14];
  const [, hipY, hipZ] = rig.hip;
  const smooth = blend(0.09, both((s) => limb([0.045 * s, hipY + 0.04, hipZ + 0.01], [0.055 * s, seat - 0.37, -0.15], 0.122, 0.122)), both((s) => limb([0, seat - 0.3, -0.15], side(shoulder, s), 0.095, 0.074)), both((s) => limb(side(shoulder, s), side(elbow, s), 0.07, 0.055)));
  const waist = hipY + 0.05;
  const torso = (x, y, z) => folds(smooth(x, y, z), x, y, z, 0.35 + 0.65 * Math.max(1 - Math.abs(y - waist - 0.06) / 0.12, smoothstep(Math.abs(x), 0.17, 0.24)));
  const legs = blend(0.05, both((s) => limb(side(rig.hip, s), side(rig.knee, s), 0.098, 0.072)), both((s) => limb(side(rig.knee, s), side(rig.foot, s), 0.07, 0.047)));
  const shoes = both((s) => blend(0.03, limb([rig.foot[0] * s, rig.foot[1] + 0.05, rig.foot[2]], side(rig.foot, s), 0.052, 0.045), limb(side(rig.foot, s), side(rig.toe, s), 0.045, 0.04)));
  const cell = b.full ? SKIN.body : SKIN.cheapBody;
  const box = [[-0.62, 0.15, -0.5], [0.62, seat + 0.2, 0.62]];
  const cloth = tint(LOOK.cloth, rig.jacket);
  const chest = [[-0.62, hipY - 0.15, -0.42], [0.62, seat - 0.05, 0.3]];
  b.add('trim', skin(torso, chest, cell), cloth);
  b.add('trim', skin((x, y, z) => folds(legs(x, y, z), x, y, z, 0.7), box, cell * 1.25), tint(LOOK.cloth, 0x1d2530));
  b.add('trim', skin(shoes, [[-0.32, 0.12, -0.25], [0.32, 0.5, 0.6]], cell), LOOK.leather);

  // Jacket: a coloured yoke over the shoulders, a reflective chevron, a ribbed panel down the spine and a dark hem.
  const top = seat - 0.275;
  const back = (z) => z + 0.17; // only what is behind the arms' line, out of the rider's own view
  const yoke = (x, y) => top - 0.03 - 0.28 * Math.abs(x) - y; // lower edge, negative above it
  sewn(b, torso, (x, y, z) => Math.max(yoke(x, y), Math.abs(x) - 0.165, back(z)), [[-0.2, top - 0.12, -0.34], [0.2, top + 0.16, -0.13]], 0.005, tint(LOOK.cloth, rig.glove));
  sewn(b, torso, (x, y, z) => Math.max(Math.abs(yoke(x, y) - 0.032) - 0.009, Math.abs(x) - 0.15, back(z)), [[-0.19, top - 0.17, -0.34], [0.19, top + 0.02, -0.13]], 0.004, REFLECTIVE, 0);
  sewn(b, torso, (x, y, z) => Math.max(Math.abs(x) - 0.034, y - top + 0.095, waist + 0.045 - y, back(z)) - 0.0015 * Math.sin(y * 190), [[-0.06, waist, -0.36], [0.06, top - 0.06, -0.13]], 0.007, LOOK.leather);
  sewn(b, torso, (x, y, z) => Math.max(Math.abs(y - waist + 0.012) - 0.02, back(z)), [[-0.24, waist - 0.06, -0.38], [0.24, waist + 0.04, -0.13]], 0.006, LOOK.leather, 0);
  for (const s of [-1, 1]) {
    // Guard on the shoulder's point and a side seam from the armpit to the hem.
    const cap = limb([s * 0.2, top + 0.035, -0.15], [s * 0.215, top - 0.03, -0.14], 0.047);
    sewn(b, torso, cap, [[Math.min(s * 0.1, s * 0.31), top - 0.12, -0.27], [Math.max(s * 0.1, s * 0.31), top + 0.12, -0.02]], 0.007, LOOK.leather);
    sewn(b, torso, (x, y, z) => Math.max(Math.abs(x - s * (0.105 + 0.12 * (y - waist))) - 0.0045, y - top + 0.11, waist + 0.02 - y, back(z)), [[Math.min(s * 0.05, s * 0.19), waist, -0.36], [Math.max(s * 0.05, s * 0.19), top - 0.07, -0.13]], 0.0025, tint(LOOK.cloth, rig.glove), 0);
  }
}

export function addHead(b, rig, seat) {
  const cell = b.full ? SKIN.panel : SKIN.cheapBody;
  const [, hy, hz] = [0, seat - 0.02, -0.1];
  b.add('trim', skin(limb([0, seat - 0.32, -0.15], [0, seat - 0.15, -0.13], 0.07, 0.06), [[-0.12, seat - 0.44, -0.27], [0.12, seat - 0.04, -0.02]], cell * 1.6), tint(LOOK.cloth, 0x1a1b1d));
  if (b.full) b.add('trim', loft(b, 'y', [[seat - 0.235, 0, -0.145, 0.088, 0.08], [seat - 0.2, 0, -0.142, 0.079, 0.073], [seat - 0.178, 0, -0.14, 0.074, 0.069], [seat - 0.176, 0, -0.14, 0.066, 0.061]], { along: 3, around: 28 }), tint(LOOK.cloth, rig.jacket)); // collar
  // Helmet: a shell drawn out to the back, with a dark visor, a chin bar and a small spoiler.
  const crown = blend(0.05, limb([0, hy + 0.018, hz - 0.03], [0, hy + 0.012, hz + 0.022], 0.127, 0.121), limb([0, hy - 0.075, hz - 0.01], [0, hy - 0.08, hz + 0.065], 0.093, 0.073));
  const spoiler = blend(0.02, limb([-0.045, hy + 0.09, hz - 0.135], [0.045, hy + 0.09, hz - 0.135], 0.013), limb([-0.06, hy + 0.078, hz - 0.115], [0.06, hy + 0.078, hz - 0.115], 0.02));
  const shell = blend(0.035, crown, spoiler);
  const opening = pad([0, hy + 0.012, hz + 0.14], [0.118, 0.047, 0.1], 0.03);
  const around = [[-0.17, hy - 0.19, hz - 0.19], [0.17, hy + 0.18, hz + 0.18]];
  b.add('trim', skin((x, y, z) => Math.max(shell(x, y, z), -opening(x, y, z)), around, cell), tint(LOOK.gloss, rig.paint));
  b.add('trim', skin((x, y, z) => Math.max(shell(x, y, z) + 0.006, opening(x, y, z) - 0.004), around, cell), LOOK.gloss);
  const solid = (x, y, z) => Math.max(shell(x, y, z), -opening(x, y, z) + 0.008);
  const graphic = tint(LOOK.gloss, rig.graphic);
  sewn(b, solid, (x, y, z) => Math.max(Math.abs(Math.abs(x) - 0.034) - 0.011, hy - 0.03 - y), around, 0.0018, graphic, 0); // twin stripes over the top
  sewn(b, solid, (x, y, z) => Math.max(Math.abs(y - hy + 0.045 - 0.5 * (z - hz)) - 0.016 - 0.12 * (z - hz), 0.05 - Math.abs(x), z - hz - 0.1), around, 0.0018, graphic, 0); // slash along each side
  sewn(b, solid, (x, y, z) => Math.max(Math.abs(x) - 0.018, Math.abs(y - hy - 0.03) - 0.012, z - hz), around, 0.004, LOOK.gap, 0); // rear vent
  sewn(b, solid, (x, y) => y - hy + 0.128, around, 0.004, LOOK.rubber, 0);
}
