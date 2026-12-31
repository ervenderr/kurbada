// The sedan body, also used for the police car. Positions are relative to the body centre, nose towards +Z.
// The lower body is one skin wrapped round the car: `p` runs along the side as z, then on round each corner to the centre line.
import * as THREE from 'three';
import { curve, patch, pocketWalls, ribbon, steps } from './geometry.js';
import { GLASS, STYLE } from './materials.js';
import { uvOf } from './decals.js';

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const HALF = 0.875; // widest point
const FRONT = 1.74; // where the corners start
const REAR = -1.8;
const NOSE = FRONT + 1;
const TAIL = REAR - 1;
const EDGE = 0.045; // radius of the shoulder

// Quarter of a rounded rectangle: 0 is the side, 1 the centre line.
function corner(t, n) {
  const c = Math.cos((t * Math.PI) / 2);
  const s = Math.sin((t * Math.PI) / 2);
  const r = (Math.abs(c) ** n + s ** n) ** (-1 / n);
  return [c * r, s * r];
}

// Heights of the lines that run round the body, by position.
const sill = curve([[TAIL, -0.44], [-2.0, -0.46], [-1.7, -0.485], [1.7, -0.485], [2.0, -0.48], [NOSE, -0.47]]);
const intakeLow = curve([[TAIL, -0.33], [-1.7, -0.4], [1.7, -0.4], [NOSE, -0.4]]);
const intakeHigh = curve([[TAIL, -0.2], [-1.7, -0.25], [1.7, -0.25], [2.1, -0.24], [NOSE, -0.2]]);
const lampLow = curve([[TAIL, 0.095], [-2.0, 0.1], [-1.5, 0.11], [0, 0.09], [1.5, 0.085], [1.74, 0.075], [2.2, 0.005], [NOSE, -0.035]]);
const lampHigh = curve([[TAIL, 0.235], [-2.0, 0.255], [-1.5, 0.235], [0, 0.19], [1.4, 0.165], [1.74, 0.155], [2.2, 0.095], [NOSE, 0.07]]);
const shoulder = curve([[TAIL, 0.365], [-2.0, 0.378], [-1.4, 0.367], [0, 0.327], [0.9, 0.308], [1.5, 0.26], [1.74, 0.235], [2.2, 0.17], [NOSE, 0.145]]);
const crown = curve([[TAIL, 0], [-2.2, 0.03], [-1.8, 0.04], [0, 0.05], [1.2, 0.062], [1.74, 0.06], [2.2, 0.045], [NOSE, 0]]);
const plan = curve([[REAR, 0.835], [-1.2, 0.868], [0, HALF], [1.1, 0.868], [FRONT, 0.845]]);
const nose = curve([[-0.48, 2.1], [-0.38, 2.17], [-0.24, 2.205], [-0.1, 2.2], [0.0, 2.175], [0.1, 2.12], [0.16, 2.06]]);
const tail = curve([[-0.46, -2.07], [-0.32, -2.15], [-0.15, -2.165], [0.04, -2.14], [0.09, -2.11], [0.32, -2.07], [0.37, -2.08]]);

export function buildSedan(b, spec, { police = false } = {}) {
  const { wheel } = spec;
  const hubY = -0.355; // where the wheel centres sit once the springs settle
  const R = wheel.radius + 0.042;
  const arches = [wheel.front, wheel.rear];

  const bottom = (p) => {
    const z = arches.find((a) => Math.abs(p - a) < R);
    return z === undefined ? sill(p) : hubY + Math.sqrt(R * R - (p - z) ** 2);
  };

  // The skin at path position p and height y.
  function skin(p, y) {
    const top = shoulder(p);
    let inset = y > -0.06 ? 0.05 * ((y + 0.06) / (top + 0.06)) ** 2 : 0.06 * ((-0.06 - y) / 0.42) ** 2;
    const side = 1 - smoothstep(p, FRONT - 0.5, FRONT - 0.05) - (1 - smoothstep(p, REAR + 0.05, REAR + 0.5));
    const below = lampHigh(p) - y;
    if (below > 0) inset += 0.015 * Math.exp(-below / 0.07) * smoothstep(below, 0, 0.012) * side; // crease along the doors
    inset -= 0.014 * smoothstep(intakeHigh(p) - y, 0, 0.025) * side; // sill skirt
    const round = Math.max(0, (y - (top - EDGE)) / EDGE);
    inset += EDGE * (1 - Math.sqrt(1 - Math.min(1, round) ** 2));
    for (const a of arches) inset -= 0.016 * (1 - smoothstep((Math.hypot(p - a, y - hubY) - R) / 0.07, 0, 1));
    const lipZ = EDGE * (1 - Math.sqrt(1 - Math.min(1, round) ** 2));
    const width = plan(clamp(p, REAR, FRONT)) - inset;
    if (p > FRONT) {
      const [x, z] = corner(Math.min(1, p - FRONT), 3.1);
      return [x * width, y, FRONT + (nose(y) - lipZ - FRONT) * z];
    }
    if (p < REAR) {
      const [x, z] = corner(Math.min(1, REAR - p), 4);
      return [x * width, y, REAR + (tail(y) + lipZ - REAR) * z];
    }
    return [width, y, p];
  }

  // Seven lines from sill to shoulder; v counts them, so grid rows land on the creases and openings.
  const LINES = 6;
  function height(p, v) {
    const [low, top] = [bottom(p), shoulder(p)];
    const lines = [low, intakeLow(p), intakeHigh(p), lampLow(p), lampHigh(p), top - EDGE, top];
    for (let i = 1; i < 4; i++) lines[i] = Math.max(lines[i], lines[i - 1] + 0.008);
    const i = Math.min(LINES - 1, Math.floor(v));
    const f = v - i;
    return i === LINES - 1 ? top - EDGE + EDGE * Math.sin((f * Math.PI) / 2) : lerp(lines[i], lines[i + 1], f);
  }
  const body = (p, v) => skin(p, height(p, v));

  const around = (a) => [a - R - 1e-3, ...steps(Math.PI, 0, b.n(14)).map((t) => a + (R - 1e-4) * Math.cos(t)), a + R + 1e-3];
  const lampEnd = FRONT + 0.52;
  const grilleStart = FRONT + 0.56;
  const intakeStart = FRONT + 0.34;
  const fog = [FRONT + 0.1, FRONT + 0.27];
  const tailEnd = REAR - 0.58;
  const ps = [
    ...steps(TAIL, tailEnd, b.n(6)), ...steps(tailEnd, REAR - 0.02, b.n(8)).slice(1), ...around(wheel.rear),
    ...steps(wheel.rear + R + 0.03, wheel.front - R - 0.03, b.n(14)), ...around(wheel.front), FRONT - 0.01,
    ...steps(FRONT + 0.02, fog[0], 1), ...steps(fog[0], fog[1], b.n(2)).slice(1), ...steps(fog[1], intakeStart, 1).slice(1),
    ...steps(intakeStart, lampEnd, b.n(3)).slice(1), grilleStart, ...steps(grilleStart, NOSE, b.n(7)).slice(1),
  ];
  const band = (from, to, count) => steps(from, to, b.n(count)).slice(1);
  const rows = [0, 1, ...band(1, 1.8, 1), 2, ...band(2, 3, 4), ...band(3, 3.86, 2), 4, ...band(4, 5, 2), ...band(5, 6, 3)];
  const between = (p, [a, z]) => p > Math.min(a, z) && p < Math.max(a, z);
  const openings = [
    { p: [FRONT - 0.01, lampEnd], v: [3, 4] }, { p: [grilleStart, NOSE], v: [3, 4] }, { p: [intakeStart, NOSE], v: [1, 2] },
    { p: fog, v: [1, 2] }, { p: [REAR - 0.02, tailEnd], v: [3, 4] },
  ];
  const [headlight, grille, intake, fogPocket, tailLight] = openings;
  b.both('paint', patch(body, ps, rows, { skip: (p, v) => openings.some((o) => between(p, o.p) && between(v, o.v)) || (v < 1 && (p < tailEnd || p > intakeStart)) }));
  // Unpainted lower edges of both bumpers.
  b.both('trim', patch(body, steps(TAIL, tailEnd, b.n(6)), [0, 1]), STYLE.plastic);
  b.both('trim', patch(body, steps(intakeStart, NOSE, b.n(5)), [0, 1]), STYLE.plastic);

  // Hood and boot lid: lines of constant z from the shoulder to the middle, over a gentle crown.
  const lid = (p, s) => {
    const [x, y, z] = skin(p, shoulder(p));
    const across = x * (1 - s);
    const bulge = p > 0 ? 0.012 * smoothstep(0.56 - across, 0, 0.05) * smoothstep(NOSE - 0.35 - p, 0, 0.4) : 0;
    return [across, y + crown(p) * (1 - (1 - s) ** 2.2) + bulge, z];
  };
  const lids = [0, 0.06, ...steps(0.14, 1, b.n(6))];
  const rim = ps.map((p) => clamp(p, TAIL + 0.001, NOSE - 0.001)); // the same stations as the skin, or light shows through the seam
  b.both('paint', patch(lid, rim.filter((p) => p > 0.55), lids, { from: [0, -1, 1.5] }));
  b.both('paint', patch(lid, rim.filter((p) => p < -1.25), lids, { from: [0, -1, -1.8] }));

  addCabin(b, lid);

  const gap = (path, fn = skin, width = 0.007) => b.both('trim', ribbon(fn, path, width, { from: [0, -0.3, 0], lift: 0.004 }), STYLE.gap);
  const downTo = (z, low) => steps(shoulder(z) - 0.005, low, b.n(18)).map((y) => [z, y]);
  gap(downTo(0.8, -0.47));
  gap(downTo(-0.36, -0.47));
  gap([...steps(shoulder(-1.06) - 0.005, 0.0, b.n(8)).map((y) => [-1.06 + 0.02 * (0.3 - y), y]), [-1.03, -0.05], [-0.98, -0.12], [-0.93, -0.2], [-0.9, -0.3], [-0.89, -0.4], [-0.89, -0.47]]);
  gap(steps(-0.88, 0.79, b.n(12)).map((z) => [z, -0.425]));
  gap(steps(1.12, FRONT + 0.4, b.n(14)).map((p) => [p, 0.07]), lid);
  gap([[FRONT + 0.4, shoulder(FRONT + 0.4) - 0.002], [FRONT + 0.4, shoulder(FRONT + 0.4) - 0.032]]);
  gap(steps(FRONT + 0.4, NOSE, b.n(8)).map((p) => [p, shoulder(p) - 0.03]));
  gap(steps(-1.7, REAR - 0.3, b.n(4)).map((p) => [p, 0.1]), lid);
  gap(steps(shoulder(REAR - 0.3), lampHigh(REAR - 0.3), 4).map((y) => [REAR - 0.3, y]));
  gap(steps(TAIL, tailEnd, b.n(6)).map((p) => [p, lampLow(p) - 0.05]));
  gap(steps(FRONT - 0.3, FRONT + 0.05, b.n(4)).map((p) => [p, -0.03])); // bumper to wing
  gap(steps(REAR + 0.13, tailEnd, b.n(8)).map((p) => [p, 0.03]));

  // Wheel wells: a painted lip, then a dark liner.
  for (const a of arches) {
    const arc = steps(0.0, Math.PI, b.n(16));
    const lip = (t, d) => {
      const [z, y] = [a + (R - 1e-3) * Math.cos(t), hubY + (R - 1e-3) * Math.sin(t)];
      return [skin(z, y)[0] - d, y, z];
    };
    b.both('paint', patch(lip, arc, [0, 0.045], { from: [0.8, hubY, a], inside: true }));
    b.both('trim', patch((t, x) => [x, hubY + (R + 0.004) * Math.sin(t), a + (R + 0.004) * Math.cos(t)], arc, [0.5, 0.81], { from: [0.65, hubY, a], inside: true }), STYLE.under);
    b.both('trim', patch((t, r) => [0.5, hubY + R * r * Math.sin(t), a + R * r * Math.cos(t)], arc, [0, 1]), STYLE.under);
  }
  b.add('trim', b.box([1.0, 0.1, 3.9], [0, -0.42, 0], [0, 0, 0], 0), STYLE.under);
  b.add('trim', b.box([1.56, 0.08, 1.85], [0, -0.43, 0.02], [0, 0, 0], 0), STYLE.under);
  b.add('trim', b.box([1.3, 0.3, 0.25], [0, -0.2, 1.92], [0, 0, 0], 0), STYLE.under);
  b.add('trim', b.box([1.3, 0.3, 0.25], [0, -0.2, -1.94], [0, 0, 0], 0), STYLE.under);

  const pocket = ({ p, v }, depth, floor, walls, count = 6) => {
    const [us, vs] = [steps(p[0], p[1], b.n(count)), steps(v[0], v[1], b.n(2))];
    b.both('trim', patch(body, us, vs, { lift: -depth }), floor);
    // The two halves of the car meet at the nose, so there is no wall there.
    if (b.full) pocketWalls(body, us, vs, depth).forEach((wall, i) => { if (i !== 1 || p[1] !== NOSE) b.both('trim', wall, walls); });
    return [us, vs];
  };
  // Headlights: dark housing, two projectors, a light strip and a clear cover.
  const [lu, lv] = pocket(headlight, 0.05, STYLE.gloss, STYLE.reflector, 10);
  b.both('glass', patch(body, lu, lv, { lift: -0.002 }), GLASS.clear);
  const eye = (p, v, depth) => new THREE.Vector3(...body(p, v)).add(new THREE.Vector3(-depth * 0.5, 0, -depth)); // sunk behind the surface
  for (const [p, r] of b.full ? [[FRONT + 0.2, 0.032], [FRONT + 0.36, 0.028]] : [[FRONT + 0.28, 0.035]]) {
    const at = eye(p, 3.45, 0.05).toArray();
    b.both('trim', b.drum(r + 0.007, 0.03, at, 'z', 20), STYLE.chrome);
    b.both('trim', b.drum(r, 0.034, [at[0], at[1], at[2] + 0.002], 'z', 20), STYLE.headlamp);
  }
  b.both('trim', ribbon(body, steps(FRONT + 0.02, lampEnd - 0.02, b.n(10)).map((p) => [p, 3.87]), 0.009, { lift: -0.006 }), { ...STYLE.headlamp, glow: 1.1 });

  // Grille and lower intake: recessed, with bars across.
  pocket(grille, 0.045, STYLE.gap, STYLE.plastic);
  pocket(intake, 0.07, STYLE.gap, STYLE.plastic);
  pocket(fogPocket, 0.03, STYLE.gloss, STYLE.plastic, 3);
  b.both('trim', patch(body, steps(fog[0] + 0.035, fog[1] - 0.035, 2), [1.3, 1.7], { lift: -0.012 }), { ...STYLE.reflector, glow: 0.3 });
  const bars = (opening, at, look, width) => at.forEach((v) => b.both('trim', ribbon(body, steps(opening.p[0], opening.p[1], b.n(7)).map((p) => [p, v]), width, { lift: -0.006 }), look));
  bars(grille, [3.3, 3.62], STYLE.gloss, 0.014);
  bars(grille, [3.94], STYLE.chrome, 0.013);
  bars(intake, b.full ? [1.25, 1.5, 1.75] : [1.5], STYLE.plastic, 0.012);

  // Tail lights: a glowing band behind red lenses.
  const [tu, tv] = pocket(tailLight, 0.035, { ...STYLE.tail, glow: 0.12 }, STYLE.tail, 8);
  b.both('trim', ribbon(body, tu.map((p) => [p, 3.7]), 0.02, { lift: -0.012 }), { ...STYLE.tail, glow: 1.3 });
  b.both('trim', ribbon(body, tu.slice(Math.ceil(tu.length / 2)).map((p) => [p, 3.25]), 0.03, { lift: -0.014 }), STYLE.reflector);
  b.both('glass', patch(body, tu, tv, { lift: -0.001 }), GLASS.red);
  b.both('trim', b.box([0.16, 0.035, 0.012], [0.58, -0.25, -2.125]), STYLE.tail); // reflectors

  addFittings(b, { skin, police });
  if (police) addPolice(b, { skin, lid });
}

// Windows, pillars and roof. `q` runs round the cabin: -1 is the middle of the windscreen, 0 to 1 the side, 2 the middle of the rear window.
function addCabin(b, lid) {
  const loop = (q, { w, front, noseZ, rear, tailZ }) => {
    if (q < 0) {
      const [x, z] = corner(-q, 3.4);
      return [x * w, front + (noseZ - front) * z];
    }
    if (q > 1) {
      const [x, z] = corner(q - 1, 3.6);
      return [x * w, rear + (tailZ - rear) * z];
    }
    return [w, lerp(front, rear, q)];
  };
  const BASE = { w: 0.782, front: 0.8, noseZ: 1.2, rear: -1.42, tailZ: -1.88 };
  const TOP = { w: 0.565, front: 0.0, noseZ: 0.24, rear: -0.84, tailZ: -1.06 };
  const eaves = curve([[-1.1, 0.725], [-0.6, 0.757], [-0.1, 0.762], [0.25, 0.735]]);
  // Glass runs straight up to a knee, then the panel rounds over into the roof.
  const glasshouse = (q, v) => {
    const [bx, bz] = loop(q, BASE);
    const [tx, tz] = loop(q, TOP);
    const end = smoothstep(Math.max(-q, q - 1), 0, 0.5);
    const [kx, ky] = [lerp(0.62, 0.9, end), lerp(0.88, 0.94, end)];
    let [f, g] = [(v / 0.86) * kx, (v / 0.86) * ky];
    if (v > 0.86) {
      const t = (v - 0.86) / 0.14;
      f = (1 - t) ** 2 * kx + 2 * t * (1 - t) * (kx / ky) + t * t;
      g = (1 - t) ** 2 * ky + 2 * t * (1 - t) + t * t;
    }
    const bow = 0.012 * Math.sin(Math.PI * Math.min(1, v / 0.86)); // slight curve in the glass
    const zAt = clamp(bz, -1.98, 1.5);
    const low = lid(zAt, clamp(1 - bx / 0.78, 0, 1))[1] - 0.012;
    return [lerp(bx, tx, f) * (1 + bow), lerp(low, eaves(tz), g), lerp(bz, tz, f)];
  };
  const from = [0, 0.3, -0.35];
  const windows = [
    { q: [-1, -0.2], v: [0.07, 0.86] }, { q: [0.07, 0.475], v: [0.07, 0.86] }, { q: [0.525, 0.86], v: [0.07, 0.86] }, { q: [1.24, 2], v: [0.07, 0.86] },
  ];
  const qs = [...steps(-1, -0.2, b.n(10)), ...steps(-0.2, 0.07, b.n(4)).slice(1), ...steps(0.07, 0.475, b.n(5)).slice(1), 0.525, ...steps(0.525, 0.86, b.n(4)).slice(1), ...steps(0.86, 1.24, b.n(6)).slice(1), ...steps(1.24, 2, b.n(9)).slice(1)];
  const vs = [0, ...steps(0.07, 0.86, b.n(5)), ...steps(0.86, 1, b.n(5)).slice(1)];
  const open = (q, v) => windows.some((w) => q > w.q[0] && q < w.q[1] && v > w.v[0] && v < w.v[1]);
  const pillar = (q, v) => q > 0.475 && q < 0.525 && v < 0.86;
  b.both('paint', patch(glasshouse, qs, vs, { from, skip: (q, v) => open(q, v) || pillar(q, v) }));
  b.both('trim', patch(glasshouse, [0.475, 0.525], steps(0, 0.86, 3), { from }), STYLE.gloss);
  if (b.full) b.both('trim', patch(glasshouse, qs, vs, { from, lift: 0.02, inside: true, skip: open }), STYLE.cabin); // lining
  for (const { q, v } of windows) {
    const [us, hs] = [steps(q[0], q[1], b.n(8)), steps(v[0], v[1], b.n(5))];
    b.both('glass', patch(glasshouse, us, hs, { from, lift: -0.004 }), q[0] === -1 ? GLASS.windscreen : GLASS.window);
    // Rubber seal round each window; the centre line of the front and rear glass has none.
    const edge = [...hs.map((h) => [us[0], h]), ...us.map((u) => [u, hs.at(-1)]), ...[...hs].reverse().map((h) => [us.at(-1), h]), ...[...us].reverse().map((u) => [u, hs[0]])];
    const seal = edge.filter(([u]) => u > -0.999 && u < 1.999);
    const runs = q[0] === -1 ? [[...us.map((u) => [u, hs.at(-1)]), ...[...hs].reverse().map((h) => [us.at(-1), h]), ...[...us].reverse().map((u) => [u, hs[0]])]]
      : q[1] === 2 ? [[...[...us].reverse().map((u) => [u, hs[0]]), ...hs.map((h) => [us[0], h]), ...us.map((u) => [u, hs.at(-1)])]] : [seal];
    for (const run of runs) b.both('trim', ribbon(glasshouse, run, 0.02, { from, lift: 0.002 }), STYLE.gloss);
  }
  b.both('trim', ribbon(glasshouse, steps(0.03, 0.93, b.n(10)).map((q) => [q, 0.045]), 0.013, { from, lift: 0.005 }), STYLE.chrome);

  const roof = (z, s) => {
    const q = z > TOP.front ? -1 : z < TOP.rear ? 1 : 0;
    const span = q < 0 ? (z - TOP.front) / (TOP.noseZ - TOP.front) : q > 0 ? (TOP.rear - z) / (TOP.rear - TOP.tailZ) : 0;
    const x = TOP.w * (1 - Math.min(1, span) ** (q < 0 ? 3.4 : 3.6)) ** (1 / (q < 0 ? 3.4 : 3.6));
    return [x * (1 - s), eaves(z) + 0.05 * (1 - (1 - s) ** 2) * (1 - Math.min(1, span) ** 2 * 0.75), z];
  };
  const zs = [...[1, 0.97, 0.88, 0.7, 0.4].map((t) => lerp(TOP.rear, TOP.tailZ, t)), ...steps(TOP.rear, TOP.front, b.n(6)), ...[0.4, 0.7, 0.88, 0.97, 1].map((t) => lerp(TOP.front, TOP.noseZ, t))];
  b.both('paint', patch(roof, zs, steps(0, 1, b.n(7)), { from: [0, 0, -0.4] }));
  b.both('trim', patch((z, s) => { const [x, y, d] = roof(z, s); return [x, y - 0.03, d]; }, zs, [0, 1], { from: [0, 2, -0.4] }), STYLE.cabin);
  b.both('trim', ribbon(roof, steps(-0.84, -0.05, 4).map((z) => [z, 0.1]), 0.012, { from: [0, 0, -0.4] }), STYLE.gap);

  // Wipers lie across the bottom of the windscreen.
  for (const [a, z] of [[-0.98, -0.42], [-0.3, -0.75]]) {
    const at = (q, v) => { const [x, y, d] = glasshouse(q, v); return [x, y + 0.012, d + 0.012]; };
    b.add('trim', b.tube([at(a, 0.02), at((a + z) / 2, 0.06), at(z, 0.1)], 0.006, 5), STYLE.plastic);
  }
  addInterior(b);
}

function addInterior(b) {
  // A tub, open at the top, so nothing shows through the floor.
  const wall = (w, h, d, at) => b.add('trim', b.box([w, h, d], at, [0, 0, 0], 0), STYLE.cabin);
  wall(1.5, 0.03, 2.5, [0, -0.36, -0.3]);
  for (const s of [-1, 1]) wall(0.03, 0.6, 2.1, [s * 0.755, -0.07, -0.25]);
  wall(1.5, 0.6, 0.03, [0, -0.07, 0.95]);
  wall(1.3, 0.03, 0.55, [0, 0.27, -1.45]);
  b.add('trim', b.box([1.42, 0.2, 0.36], [0, 0.2, 0.84], [0, 0, 0], 0.06), STYLE.plastic); // dashboard
  b.add('trim', b.box([0.3, 0.05, 0.16], [0.36, 0.31, 0.76], [0.2, 0, 0], 0.02), STYLE.plastic);
  for (const x of [-0.36, 0.36]) {
    b.add('trim', b.box([0.5, 0.16, 0.5], [x, -0.17, 0.08], [-0.12, 0, 0], 0.05), STYLE.seat);
    b.add('trim', b.box([0.48, 0.6, 0.14], [x, 0.14, -0.24], [-0.24, 0, 0], 0.06), STYLE.seat);
    b.add('trim', b.box([0.26, 0.17, 0.1], [x, 0.5, -0.33], [-0.2, 0, 0], 0.04), STYLE.seat);
    b.add('trim', b.box([0.26, 0.14, 0.09], [x, 0.43, -1.2], [-0.25, 0, 0], 0.04), STYLE.seat);
  }
  b.add('trim', b.box([1.3, 0.16, 0.5], [0, -0.15, -0.75], [-0.1, 0, 0], 0.05), STYLE.seat);
  b.add('trim', b.box([1.3, 0.58, 0.14], [0, 0.13, -1.08], [-0.3, 0, 0], 0.05), STYLE.seat);
  const ring = new THREE.TorusGeometry(0.18, 0.015, b.full ? 8 : 4, b.full ? 24 : 10).rotateX(-0.4).translate(0.36, 0.24, 0.5);
  b.add('trim', ring, STYLE.plastic);
  if (b.full) b.add('trim', b.box([0.32, 0.05, 0.03], [0.36, 0.24, 0.5], [-0.4, 0, 0], 0.01), STYLE.plastic);
  b.add('trim', b.box([0.2, 0.06, 0.03], [0, 0.63, 0.2], [0.2, 0, 0], 0.012), STYLE.plastic); // rear-view mirror
}

// A rounded block: a sphere pushed out towards its corners.
function mirrorShell(b) {
  const g = new THREE.SphereGeometry(1, b.full ? 14 : 8, b.full ? 10 : 6);
  const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(a, i);
    v.multiplyScalar((Math.abs(v.x) ** 3.4 + Math.abs(v.y) ** 3.4 + Math.abs(v.z) ** 3.4) ** (-1 / 3.4));
    a.setXYZ(i, v.x * (0.108 - 0.012 * v.y), v.y * 0.07, v.z * (0.065 - 0.012 * v.x));
  }
  g.computeVertexNormals();
  return g.rotateY(0.12).translate(0.955, 0.43, 0.655);
}

function addFittings(b, { skin, police }) {
  const kind = police ? 'police' : 'sedan';
  for (const z of [-0.18, -0.88]) {
    const [x, y] = skin(z, 0.24);
    b.both('paint', b.box([0.03, 0.026, 0.19], [x + 0.016, y, z], [0, 0, 0.1], 0.011));
    b.both('trim', b.box([0.012, 0.05, 0.11], [x + 0.001, y, z], [0, 0, 0.1], 0.005), STYLE.gap);
  }
  // Mirrors: painted shell on a black foot, glass facing back.
  const shell = mirrorShell(b);
  b.both('paint', shell);
  b.both('trim', b.box([0.18, 0.11, 0.012], [0.955, 0.43, 0.586], [0, 0.1, 0], 0.03), STYLE.gloss);
  b.both('trim', b.box([0.155, 0.09, 0.012], [0.955, 0.43, 0.58], [0, 0.1, 0], 0.03), STYLE.chrome);
  b.both('trim', b.box([0.14, 0.035, 0.06], [0.83, 0.365, 0.66], [0, 0, 0.35], 0.015), STYLE.plastic);
  // Plates and a boot handle strip.
  const plateAt = (y, z, facing) => patch((x, h) => [x, y + h, z], facing > 0 ? [-0.18, 0.18] : [0.18, -0.18], [-0.066, 0.066], { from: [0, y, 0], uv: uvOf(kind, 'plate') });
  b.add('decal', plateAt(-0.13, 2.226, 1));
  b.add('trim', b.box([0.39, 0.15, 0.02], [0, -0.13, 2.212], [0, 0, 0], 0.006), STYLE.plastic);
  b.add('decal', plateAt(0.13, -2.142, -1));
  b.add('trim', b.box([0.39, 0.15, 0.03], [0, 0.13, -2.125], [0, 0, 0], 0.006), STYLE.plastic);
  b.add('trim', b.box([0.52, 0.025, 0.03], [0, 0.222, -2.11], [0, 0, 0], 0.01), STYLE.chrome);
  b.add('trim', b.drum(0.024, 0.1, [-0.55, -0.43, -2.08], 'z', 14), STYLE.dull);
  b.add('trim', b.drum(0.019, 0.104, [-0.55, -0.43, -2.08], 'z', 14), STYLE.gap);
}

function addPolice(b, { skin, lid }) {
  const door = { from: [0, 0, 0], lift: b.full ? 0.0035 : 0.015 };
  b.both('decal', patch(skin, steps(0.78, -0.88, b.n(9)), steps(-0.4, 0.14, b.n(6)), { ...door, uv: uvOf('police', 'side') }));
  const half = uvOf('police', 'hood');
  // The hood text faces forwards, so its top points at the windscreen.
  b.add('decal', patch((x, z) => {
    const s = clamp(1 - Math.abs(x) / 0.8, 0, 1);
    return [x, lid(z, s)[1], z];
  }, steps(-0.42, 0.42, b.n(10)), steps(1.62, 1.42, 2), { from: [0, -1, 1.5], lift: b.full ? 0.004 : 0.015, uv: half }));
  // Push bar.
  for (const x of [-0.26, 0.26]) b.add('trim', b.tube([[x, -0.42, 2.18], [x, -0.36, 2.29], [x, 0.0, 2.27]], 0.022), STYLE.plastic);
  for (const y of [-0.34, -0.03]) b.add('trim', b.tube([[-0.42, y, 2.28], [0.42, y, 2.28]], 0.02), STYLE.plastic);
  // Light bar base; the lenses are separate meshes, because they flash.
  b.add('trim', b.box([1.06, 0.035, 0.2], [0, 0.835, -0.36], [0, 0, 0], 0.012), STYLE.plastic);
  for (const x of [-0.42, 0.42]) b.add('trim', b.box([0.05, 0.05, 0.12], [x, 0.8, -0.36], [0, 0, 0], 0.01), STYLE.plastic);
  b.add('trim', b.box([0.14, 0.08, 0.18], [0, 0.885, -0.36], [0, 0, 0], 0.02), STYLE.reflector);
  if (!b.full) for (const [x, color] of [[0.29, 0xb00a12], [-0.29, 0x0a28b0]]) b.add('trim', b.box([0.42, 0.085, 0.17], [x, 0.888, -0.36]), { color, rough: 0.15, glow: 0.05 });
}
