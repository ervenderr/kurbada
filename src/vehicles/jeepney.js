// The jeepney: a long stainless passenger body behind an old flat hood. Positions are relative to the body centre, nose towards +Z.
import * as THREE from 'three';
import { curve, patch, ribbon, steps } from './geometry.js';
import { GLASS, STYLE } from './materials.js';
import { uvOf } from './decals.js';

const { lerp } = THREE.MathUtils;
const W = 0.94; // half width of the body
const BACK = -2.85;
const CAB = 1.42; // the windscreen
const SPLIT = 0.42; // cab in front, passengers behind
const LOW = -0.36; // floor
const SILL = 0.36; // bottom of the side openings
const HEAD = 1.02; // top of them
const EAVES = 1.13;
const POSTS = [SPLIT, -0.38, -1.18, -1.98, BACK + 0.05];
const TARP = { color: 0x23405e, rough: 0.9 };
const VINYL = { color: 0x7a1518, rough: 0.45 };
const LINING = { color: 0x8f8b80, rough: 0.7 };

export function buildJeepney(b, spec) {
  const hubY = spec.wheel.y - spec.suspension.rest + 0.06; // wheel centres once the springs settle
  addNose(b, spec, hubY);
  addCab(b);
  addPassengerBody(b, spec, hubY);
  addRoof(b);
  addInterior(b);
  addRear(b);
}

function addNose(b, { wheel }, hubY) {
  // Hood: a rounded box that narrows towards the grille.
  const halfWidth = curve([[1.3, 0.6], [1.5, 0.59], [2.1, 0.5], [2.72, 0.43]]);
  const top = curve([[1.3, 0.4], [1.5, 0.39], [2.2, 0.335], [2.6, 0.29], [2.72, 0.25]]);
  const hood = (z, t) => {
    const [c, s] = [Math.cos(t), Math.sin(t)];
    const r = (Math.abs(c) ** 7 + s ** 7) ** (-1 / 7);
    return [halfWidth(z) * c * r, -0.2 + (top(z) + 0.2 + 0.035 * (1 - Math.abs(c)) ** 1.5) * s * r, z];
  };
  const axis = { from: [0, -0.2, 2] };
  const angles = steps(0, Math.PI / 2, b.n(16));
  b.both('paint', patch(hood, [1.36, 1.5, ...steps(1.6, 2.6, b.n(5)), 2.66, 2.72], angles, axis));
  b.both('trim', ribbon(hood, steps(1.4, 2.7, b.n(8)).map((z) => [z, 0.72]), 0.008, axis), STYLE.gap);
  b.both('trim', ribbon(hood, steps(1.4, 2.7, b.n(8)).map((z) => [z, Math.PI / 2 - 0.02]), 0.022, { ...axis, lift: 0.006 }), STYLE.chrome);
  for (let i = 0; i < b.n(7); i++) b.both('trim', ribbon(hood, [[1.7 + i * 0.09, 0.2], [1.66 + i * 0.09, 0.45]], 0.03, axis), STYLE.gap); // louvres

  // Grille: chrome shell, dark core and upright bars.
  b.add('trim', b.box([0.8, 0.5, 0.06], [0, -0.0, 2.73], [0, 0, 0], 0.03), STYLE.chrome);
  b.add('trim', b.box([0.66, 0.4, 0.05], [0, -0.0, 2.75], [0, 0, 0], 0.01), STYLE.gap);
  const bars = b.full ? 11 : 6;
  for (let i = 0; i < bars; i++) b.add('trim', b.drum(0.013, 0.4, [lerp(-0.3, 0.3, i / (bars - 1)), -0.0, 2.775], 'y', 8), STYLE.chrome);
  b.add('trim', b.box([0.7, 0.035, 0.03], [0, 0.0, 2.785], [0, 0, 0], 0.012), STYLE.chrome);
  // Round headlamps stand on the wings beside it.
  for (const [x, y, r] of [[0.56, 0.1, 0.105]]) {
    const bowl = (a, t) => [x + Math.cos(a) * r * Math.sin(t), y + Math.sin(a) * r * Math.sin(t), 2.68 - Math.cos(t) * 0.16];
    b.both('trim', patch(bowl, steps(0, Math.PI * 2, b.n(20)), steps(0.02, Math.PI / 2, b.n(5)), { from: [x, y, 2.75] }), STYLE.chrome);
    b.both('trim', new THREE.TorusGeometry(r, 0.016, b.full ? 8 : 4, b.full ? 24 : 8).translate(x, y, 2.685), STYLE.chrome);
    b.both('trim', b.drum(r - 0.006, 0.02, [x, y, 2.675], 'z', 22), STYLE.reflector);
    b.both('trim', b.drum(0.045, 0.03, [x, y, 2.68], 'z', 14), STYLE.headlamp);
    b.both('glass', patch((a, t) => [x + Math.cos(a) * r * t, y + Math.sin(a) * r * t, 2.69 + 0.035 * (1 - t * t)], steps(0, Math.PI * 2, b.n(18)), steps(0.01, 1, b.n(3)), { from: [x, y, 2] }), GLASS.clear);
    b.both('trim', b.drum(0.042, 0.05, [0.78, 0.05, 2.62], 'z', 14), STYLE.amber);
  }

  // Wings: a sheet that rises in front of the wheel, runs flat, then falls to the running board.
  const f = wheel.front;
  const along = curve([[0, 2.74], [0.12, 2.72], [0.3, 2.55], [0.5, f + 0.15], [0.68, f - 0.3], [0.85, 1.56], [1, 1.45]]);
  const height = curve([[0, -0.42], [0.12, -0.2], [0.3, 0.0], [0.5, 0.045], [0.68, 0.0], [0.85, -0.29], [1, -0.4]]);
  const wing = (t, s) => {
    const roll = Math.max(0, (s - 0.86) / 0.14); // the outer edge curls down
    return [0.42 + 0.52 * Math.min(s, 0.86) / 0.86 + 0.05 * Math.sin((roll * Math.PI) / 2), height(t) - 0.075 * (1 - Math.cos((roll * Math.PI) / 2)), along(t)];
  };
  const across = [0, 0.4, 0.86, ...steps(0.86, 1, b.n(5)).slice(1)];
  const under = { from: [0.7, -0.5, f] };
  b.both('paint', patch(wing, steps(0, 1, b.n(22)), across, under));
  b.both('trim', patch(wing, steps(0, 1, b.n(18)), [0, 0.86, 1], { ...under, inside: true, lift: 0.008 }), STYLE.under);
  b.both('trim', ribbon(wing, steps(0.02, 0.98, b.n(18)).map((t) => [t, 0.985]), 0.02, { ...under, lift: 0.004 }), STYLE.chrome);
  b.both('trim', b.box([0.04, 0.5, 1.2], [0.44, -0.12, 2.05]), STYLE.under);
  b.both('trim', b.box([0.4, 0.04, 1.1], [0.79, -0.43, 0.96], [0, 0, 0], 0.012), STYLE.steel); // running board
  b.add('trim', b.box([0.8, 0.16, 5.3], [0, -0.42, -0.1]), STYLE.under); // chassis rails
  b.add('trim', b.drum(0.045, 1.3, [0, hubY, f], 'x', 8), STYLE.iron);

  // Bumper: a chrome tube with uprights, plate and driving lamps.
  b.add('trim', b.tube([[-0.98, -0.34, 2.72], [-0.86, -0.34, 2.88], [-0.5, -0.34, 2.93], [0.5, -0.34, 2.93], [0.86, -0.34, 2.88], [0.98, -0.34, 2.72]], 0.055, 12), STYLE.chrome);
  b.add('trim', b.tube([[-0.5, -0.32, 2.9], [-0.48, -0.1, 2.92], [0.48, -0.1, 2.92], [0.5, -0.32, 2.9]], 0.022, 8), STYLE.chrome);
  for (const x of [0.3]) {
    b.both('trim', b.drum(0.06, 0.05, [x, -0.2, 2.95], 'z', 18, 1.1), STYLE.chrome);
    b.both('trim', b.drum(0.055, 0.01, [x, -0.2, 2.977], 'z', 18), { ...STYLE.reflector, color: 0xf0d890, glow: 0.35 });
  }
  b.add('decal', patch((x, y) => [x, y, 2.992], [-0.19, 0.19], [-0.41, -0.27], { uv: uvOf('jeepney', 'plate') }));
  // Trumpet horns on the hood.
  for (const [x, z] of [[0.2, 1.72], [0.3, 1.62]]) {
    const y = top(1.7) + 0.09;
    const horn = (a, t) => { const r = 0.014 + 0.045 * t ** 4; return [x + Math.cos(a) * r, y + Math.sin(a) * r, z + 0.42 * t]; };
    b.both('trim', patch(horn, steps(0, Math.PI * 2, b.n(12)), steps(0, 1, b.n(7)), { from: [x, y, z + 0.2] }), STYLE.chrome);
    b.both('trim', b.drum(0.05, 0.005, [x, y, z + 0.405], 'z', 12), STYLE.gap);
    b.both('trim', b.box([0.02, 0.09, 0.03], [x, y - 0.045, z + 0.12]), STYLE.chrome);
  }
  // Winged ornament at the tip of the hood.
  b.add('trim', b.drum(0.022, 0.09, [0, top(2.6) + 0.07, 2.6], 'y', 10, 0.5), STYLE.chrome);
  for (const s of [-1, 1]) for (const k of [0, 1, 2]) b.add('trim', b.box([0.13 - k * 0.025, 0.016, 0.03], [s * (0.07 - k * 0.008), top(2.6) + 0.13 - k * 0.022, 2.59 - k * 0.015], [0, s * 0.5, s * 0.45], 0.006), STYLE.chrome);
}

function addCab(b) {
  // Cowl, dashboard and a flat two-piece windscreen in a steel frame.
  b.add('paint', b.box([1.86, 0.77, 0.1], [0, -0.005, CAB + 0.02], [0, 0, 0], 0.03));
  b.add('trim', b.box([1.7, 0.2, 0.3], [0, 0.3, CAB - 0.18], [0, 0, 0], 0.05), VINYL);
  const [y0, y1, rake] = [0.38, HEAD - 0.02, -0.12];
  const screen = (x, t) => [x, lerp(y0, y1, t), CAB + 0.04 + rake * t];
  const out = { from: [0, 0.6, 0] };
  b.both('glass', patch(screen, [0.03, 0.86], [0.05, 0.95], out), GLASS.windscreen);
  for (const t of [0.02, 0.98]) b.add('trim', b.box([1.84, 0.05, 0.05], screen(0, t), [0, 0, 0], 0.015), STYLE.steel);
  for (const x of [-0.89, 0, 0.89]) b.add('trim', b.tube([screen(x, 0), screen(x, 1)], x ? 0.032 : 0.02), STYLE.steel);
  for (const x of [-0.5, 0.42]) b.add('trim', b.tube([screen(x, 0.03), screen(x - 0.22, 0.5)].map(([a, y, z]) => [a, y, z + 0.03]), 0.007, 5), STYLE.plastic);
  // Tassels and a mirror behind the glass.
  b.add('trim', b.box([0.34, 0.09, 0.03], [0, 0.86, CAB - 0.16], [0, 0, 0], 0.02), STYLE.chrome);
  for (let i = 0; i < b.n(20); i++) b.add('trim', b.box([0.05, 0.07, 0.012], [lerp(-0.8, 0.8, i / (b.n(20) - 1)), 0.94, CAB - 0.1], [0, 0, 0], 0), i % 2 ? { color: 0xd8a516, rough: 0.8 } : { color: 0xb3151c, rough: 0.8 });

  // Low cab doors with an open window above.
  const door = (z, y) => [W - 0.01 - 0.03 * Math.max(0, (z - 0.9) / 0.6) ** 2, y, z];
  b.both('trim', patch(door, [SPLIT, 0.9, CAB], [-0.41, 0.3], { from: [0, 0, 0.9] }), STYLE.steel);
  b.both('trim', patch(door, [SPLIT, CAB], [-0.41, 0.3], { from: [0, 0, 0.9], inside: true, lift: 0.02 }), LINING);
  b.both('decal', patch(door, [1.3, 0.9, 0.52], [-0.32, 0.23], { from: [0, 0, 0.9], lift: 0.006, uv: uvOf('jeepney', 'door') }));
  b.both('trim', b.tube([[W, 0.31, SPLIT], [W, 0.31, 1.2], [W - 0.04, 0.38, CAB]], 0.022), STYLE.chrome);
  b.both('trim', b.box([0.03, 0.03, 0.12], [W + 0.015, 0.16, 0.56], [0, 0, 0], 0.01), STYLE.chrome);
  // Big mirrors on arms.
  b.both('trim', b.tube([[W - 0.06, 0.45, CAB], [W + 0.12, 0.5, CAB + 0.14], [W + 0.16, 0.62, CAB + 0.16]], 0.01, 6), STYLE.chrome);
  b.both('trim', b.box([0.15, 0.24, 0.045], [W + 0.16, 0.72, CAB + 0.16], [0, 0.15, 0], 0.02), STYLE.chrome);
}

function addPassengerBody(b, { wheel }, hubY) {
  const R = wheel.radius + 0.07;
  const lean = (y) => 0.03 * (1 - ((y - 0.05) / 0.45) ** 2); // the panels belly out a little
  const wall = (z, y) => [W + lean(y), y, z];
  const from = [0, 0, -1.2];
  const low = (z) => (Math.abs(z - wheel.rear) < R ? hubY + Math.sqrt(R * R - (z - wheel.rear) ** 2) : -0.43);
  const zs = [SPLIT, -0.3, -0.8, wheel.rear + R + 1e-3, ...steps(0, Math.PI, b.n(14)).map((t) => wheel.rear + (R - 1e-4) * Math.cos(t)), wheel.rear - R - 1e-3, -2.4, BACK];
  const lower = (z, t) => wall(z, lerp(low(z), -0.02, t));
  b.both('trim', patch(lower, zs, [0, 0.5, 1], { from }), STYLE.steel);
  b.both('trim', patch(wall, [SPLIT, BACK], [-0.43, 0.0, SILL], { from, inside: true, lift: 0.03 }), LINING);
  // Pressed ribs along the steel below the painting.
  if (b.full) for (const y of [-0.09, -0.16]) b.both('trim', ribbon(wall, [[SPLIT - 0.02, y], [-1.0, y], [BACK + 0.02, y]], 0.022, { from, lift: 0.007 }), STYLE.chrome);
  b.both('decal', patch(wall, steps(SPLIT, BACK, b.n(4)), steps(-0.02, SILL - 0.03, b.n(4)), { from, uv: uvOf('jeepney', 'side') }));
  for (const [y, w] of [[-0.02, 0.028], [SILL - 0.02, 0.05]]) b.both('trim', ribbon(wall, [[SPLIT, y], [-1.2, y], [BACK, y]], w, { from, lift: 0.01 }), STYLE.chrome);
  // Wheel arch trim and liner.
  const arch = steps(0.12, Math.PI - 0.12, b.n(16));
  b.both('trim', patch((t, r) => { const y = hubY + (R - 0.01 + r) * Math.sin(t); return [W + lean(y) + 0.035, y, wheel.rear + (R - 0.01 + r) * Math.cos(t)]; }, arch, [0, 0.05], { from }), STYLE.chrome);
  b.both('trim', patch((t, x) => [x, hubY + R * Math.sin(t), wheel.rear + R * Math.cos(t)], arch, [0.5, 0.97], { from: [0.7, hubY, wheel.rear], inside: true }), STYLE.under);
  b.both('trim', patch((t, r) => [0.5, hubY + R * r * Math.sin(t), wheel.rear + R * r * Math.cos(t)], arch, [0, 1]), STYLE.under);
  b.add('trim', b.drum(0.05, 1.3, [0, hubY, wheel.rear], 'x', 8), STYLE.iron);
  b.both('trim', b.box([0.24, 0.3, 0.012], [0.8, -0.48, wheel.rear - 0.55]), STYLE.rubber); // mud flap

  // Posts, the rail along the openings and the header above them.
  for (const z of POSTS) b.both('trim', b.box([0.05, HEAD - SILL + 0.06, 0.07], [W - 0.005, (HEAD + SILL) / 2, z], [0, 0, 0], 0.012), STYLE.steel);
  b.both('trim', b.box([0.07, 0.045, SPLIT - BACK], [W, SILL + 0.005, (SPLIT + BACK) / 2], [0, 0, 0], 0.018), STYLE.steel);
  b.both('trim', b.box([0.05, 0.15, CAB - BACK], [W, HEAD + 0.055, (CAB + BACK) / 2 - 0.02], [0, 0, 0], 0.015), STYLE.steel);
  // Rolled rain covers under the eaves, held by straps.
  for (let i = 0; i < POSTS.length - 1; i++) {
    const [a, z] = [POSTS[i] - 0.05, POSTS[i + 1] + 0.05];
    const roll = (t, u) => {
      const sag = 0.012 * Math.sin(t * 19) + 0.02 * Math.sin(t * Math.PI);
      const r = 0.048 + 0.005 * Math.sin(u * 5 + t * 6);
      return [W + 0.045 + r * Math.cos(u), HEAD - 0.045 - sag + r * Math.sin(u), lerp(a, z, t)];
    };
    const mid = roll(0.5, 0);
    b.both('trim', patch(roll, steps(0, 1, b.n(8)), steps(0, Math.PI * 2, b.n(10)), { from: [mid[0] - 0.048, HEAD - 0.065, mid[2]] }), TARP);
    if (b.full) for (const t of [0.2, 0.8]) b.both('trim', b.box([0.108, 0.112, 0.022], [W + 0.045, HEAD - 0.058, lerp(a, z, t)], [0, 0, 0], 0), { color: 0xc9c3b0, rough: 0.9 });
  }
}

function addRoof(b) {
  // One long shell with rounded eaves.
  const front = CAB + 0.1;
  const roof = (z, t) => {
    const [c, s] = [Math.cos(t), Math.sin(t)];
    const r = (c ** 3.4 + s ** 3.4) ** (-1 / 3.4);
    return [(W + 0.04) * c * r, EAVES - 0.03 + 0.17 * s * r, z];
  };
  const from = [0, 0.6, -0.7];
  const zs = [BACK - 0.06, BACK, -2, -1, 0, 1, front];
  const ts = steps(0, Math.PI / 2, b.n(12));
  b.both('trim', patch(roof, zs, ts, { from }), { ...STYLE.dull, rough: 0.35 });
  b.both('trim', patch(roof, [BACK, front], ts, { from, inside: true, lift: 0.02 }), LINING);
  for (const z of [front, BACK - 0.06]) b.both('trim', patch((t, k) => { const [x, y] = roof(z, t); return [x * k, lerp(EAVES - 0.03, y, k), z]; }, ts, [0, 1], { from }), STYLE.steel);
  b.both('trim', ribbon(roof, [[BACK, 0.06], [-1, 0.06], [front, 0.06]], 0.04, { from, lift: 0.006 }), STYLE.chrome);

  // Visor and route board over the windscreen.
  const visor = (x, t) => [x, EAVES + 0.05 - 0.13 * t, CAB + 0.1 + 0.26 * t - 0.09 * (x / 0.9) ** 2 * t];
  b.add('paint', patch(visor, steps(-0.95, 0.95, b.n(10)), [0, 0.5, 1], { from: [0, 0, 0.8] }));
  b.add('trim', patch(visor, steps(-0.95, 0.95, b.n(10)), [0, 1], { from: [0, 0, 0.8], inside: true, lift: 0.01 }), LINING);
  b.add('decal', patch(visor, steps(-0.82, 0.82, b.n(10)), [0.9, 0.1], { from: [0, 0, 0.8], lift: 0.006, uv: uvOf('jeepney', 'visor') }));
  b.add('trim', b.tube([-0.95, -0.5, 0, 0.5, 0.95].map((x) => visor(x, 1)), 0.014, 6), STYLE.chrome);
  b.add('paint', b.box([1.5, 0.24, 0.07], [0, 1.4, CAB - 0.02], [-0.06, 0, 0], 0.03));
  b.add('decal', patch((x, y) => [x, y, CAB + 0.021 + (1.4 - y) * -0.06], [-0.7, 0.7], [1.31, 1.49], { from: [0, 1.4, 0], uv: uvOf('jeepney', 'route') }));
  for (let i = 0; i < 5; i++) b.add('trim', b.drum(0.026, 0.05, [lerp(-0.6, 0.6, i / 4), 1.55, CAB - 0.02], 'z', 12), i % 2 ? STYLE.amber : { ...STYLE.amber, color: 0xb0121a });

  // Rack: rails on short legs, crossed by slats.
  const [rackY, z0, z1] = [1.42, 0.75, BACK + 0.2];
  b.both('trim', b.tube([[0.72, rackY, z0], [0.72, rackY, z1]], 0.018, 8), STYLE.steel);
  b.both('trim', b.tube([[0.72, rackY - 0.09, z0], [0.72, rackY - 0.09, z1]], 0.012, 6), STYLE.steel);
  const slats = b.full ? 9 : 5;
  for (let i = 0; i < slats; i++) {
    const z = lerp(z0, z1, i / (slats - 1));
    const y = i === 0 || i === slats - 1 ? rackY : rackY - 0.09;
    b.add('trim', b.tube([[-0.72, y, z], [0.72, y, z]], 0.012, 6), STYLE.steel);
    b.both('trim', b.tube([[0.72, rackY, z], [0.74, 1.24, z]], 0.012, 6), STYLE.steel);
  }
}

function addInterior(b) {
  const mid = (SPLIT + BACK) / 2;
  b.add('trim', b.box([1.8, 0.05, CAB - BACK], [0, LOW, (CAB + BACK) / 2], [0, 0, 0], 0), STYLE.dull);
  // Two long benches face each other.
  b.both('trim', b.box([0.4, 0.1, SPLIT - BACK - 0.3], [0.7, 0.06, mid - 0.02], [0, 0, 0], 0.04), VINYL);
  b.both('trim', b.box([0.34, 0.36, SPLIT - BACK - 0.35], [0.73, -0.16, mid - 0.02], [0, 0, 0], 0), LINING);
  b.both('trim', b.box([0.07, 0.3, SPLIT - BACK - 0.3], [0.885, 0.29, mid - 0.02], [0, 0, -0.08], 0.03), VINYL);
  b.both('trim', b.tube([[0.42, 1.06, SPLIT - 0.1], [0.42, 1.06, BACK + 0.15]], 0.014, 6), STYLE.chrome); // hand rails
  // Driver's seat, wheel and gear stick; a bench for the front passengers.
  for (const [x, w] of [[0.45, 0.5], [-0.35, 0.85]]) {
    b.add('trim', b.box([w, 0.16, 0.46], [x, 0.0, 0.66], [0, 0, 0], 0.05), VINYL);
    b.add('trim', b.box([w, 0.5, 0.1], [x, 0.3, 0.44], [-0.12, 0, 0], 0.04), VINYL);
    b.add('trim', b.box([w * 0.9, 0.26, 0.4], [x, -0.2, 0.66], [0, 0, 0], 0), STYLE.under);
  }
  b.add('trim', new THREE.TorusGeometry(0.2, 0.014, b.full ? 8 : 4, b.full ? 24 : 10).rotateX(-0.75).translate(0.45, 0.42, 1.06), STYLE.plastic);
  b.add('trim', b.tube([[0.45, 0.42, 1.06], [0.45, 0.24, 1.24]], 0.018, 6), STYLE.chrome);
  b.add('trim', b.tube([[0.1, -0.3, 1.0], [0.12, 0.16, 0.9]], 0.01, 5), STYLE.chrome);
}

function addRear(b) {
  // Corner panels leave the way in open in the middle.
  const face = { from: [0, 0.3, 0] };
  const z = BACK - 0.005;
  b.both('trim', patch((x, y) => [x, y, z], [0.4, W + 0.02], [-0.43, SILL], face), STYLE.steel);
  b.both('trim', patch((x, y) => [x, y, z + 0.03], [0.4, W], [-0.43, SILL], { from: [0, 0, -9] }), LINING);
  b.both('decal', patch((x, y) => [x, y, z], [0.46, 0.92], [0.02, 0.31], { ...face, lift: 0.004, uv: uvOf('jeepney', 'panel') }));
  b.both('trim', b.box([0.05, HEAD + 0.46, 0.05], [0.4, 0.3, z], [0, 0, 0], 0.015), STYLE.chrome);
  b.add('trim', b.box([1.9, 0.16, 0.05], [0, HEAD + 0.06, z], [0, 0, 0], 0.015), STYLE.steel);
  b.add('decal', patch((x, y) => [x, y, BACK - 0.068], [0.52, -0.52], [HEAD + 0.02, HEAD + 0.18], { ...face, uv: uvOf('jeepney', 'rear') }));
  b.both('trim', b.tube([[0.33, 0.1, z - 0.02], [0.33, 0.14, z - 0.08], [0.33, 0.85, z - 0.08], [0.33, 0.9, z - 0.02]], 0.014, 6), STYLE.chrome);
  // Step, bumper bars, lamps, plate.
  b.add('trim', b.box([0.86, 0.035, 0.3], [0, -0.52, z - 0.14], [0, 0, 0], 0.01), STYLE.steel);
  for (let i = 0; i < b.n(5); i++) b.add('trim', b.box([0.8, 0.008, 0.014], [0, -0.5, z - 0.03 - i * 0.05], [0, 0, 0], 0), STYLE.gap);
  b.both('trim', b.tube([[0.42, -0.42, z], [0.42, -0.5, z - 0.05]], 0.02, 6), STYLE.steel);
  b.both('trim', b.tube([[0.5, -0.36, z - 0.06], [0.98, -0.36, z - 0.05], [1.0, -0.36, z + 0.15]], 0.04, 10), STYLE.chrome);
  for (const [y, look] of [[-0.09, STYLE.tail], [-0.21, STYLE.amber]]) {
    b.both('trim', b.drum(0.052, 0.025, [0.78, y, z - 0.012], 'z', 18), STYLE.chrome);
    b.both('trim', b.drum(0.042, 0.032, [0.78, y, z - 0.014], 'z', 18, 1), look);
  }
  b.add('decal', patch((x, y) => [x, y, z - 0.012], [-0.44, -0.72], [-0.22, -0.12], { ...face, uv: uvOf('jeepney', 'plate') }));
}
