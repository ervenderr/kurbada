// The small cab-over truck and the provincial bus. The origin is on the ground, nose towards +Z.
import * as THREE from 'three';
import { patch, ribbon, steps } from './geometry.js';
import { STYLE } from './materials.js';
import { uvOf } from './decals.js';
import { sides, wrap } from './shapes.js';

const { clamp, lerp } = THREE.MathUtils;
const PANE = { color: 0x080b0e, rough: 0.05 };
const WOOD = { color: 0x6b4a2c, rough: 0.9 };

// Panes, stripes and lamps are laid on the skin: both sides, `us` round the body and `ys` in height.
const layer = (b, skin, from) => (us, ys, look, lift = 0.008) => b.both('trim', patch(skin, us, ys, { from, lift }), look);

export function buildTruck(b, spec) {
  const { y: hub, front: axle, rear: back, radius } = spec.hub;
  const [front, rear, y0, y1] = [2.55, 1.3, 0.55, 2.2];
  const skin = wrap({
    half: 0.98, front, rear, bow: 5,
    nose: (y) => 2.95 - 0.2 * clamp((y - 1.3) / 0.9, 0, 1) ** 1.3 - 0.04 * clamp((0.8 - y) / 0.3, 0, 1),
    tail: () => 1.18,
    inset: (y) => 0.05 * clamp((y - 1.25) / 0.95, 0, 1) + 0.07 * clamp((y - 2.08) / 0.12, 0, 1) ** 2,
  });
  const from = [0, 1.3, 1.9];
  const ps = sides(b, skin, { front, rear, arches: [axle], R: radius + 0.09, hub, sill: y0, top: () => y1, rows: [0, 0.2, 0.4, 0.6, 0.92, 0.96, 1], under: STYLE.plastic });
  b.both('paint', patch((p, s) => { const [x, y, z] = skin(p, y1); return [x * (1 - s), y + 0.04 * (1 - (1 - s) ** 2), z]; }, ps, [0, 0.2, 0.6, 1], { from }));
  const on = layer(b, skin, from);
  on(steps(front + 0.42, front + 1, b.n(8)), steps(1.36, 2.04, b.n(3)), PANE);
  on(steps(rear + 0.12, front + 0.25, b.n(4)), [1.34, 2.0], PANE);
  on(steps(front + 0.3, front + 1, b.n(8)), [1.12, 1.27], STYLE.gloss);
  on(steps(front + 0.34, front + 0.62, b.n(4)), [0.88, 1.03], STYLE.reflector);
  on(steps(front + 0.42, front + 0.56, b.n(3)), [0.91, 1.0], { ...STYLE.headlamp, glow: 0.8 }, 0.014);
  on(steps(front + 0.16, front + 0.3, b.n(3)), [0.88, 1.03], STYLE.amber);
  on(steps(front, front + 1, b.n(8)), [0.5, 0.8], { color: 0xc9cbc8, rough: 0.5 }, 0.03);
  for (const z of [rear + 0.06, front - 0.02]) b.both('trim', ribbon(skin, steps(0.95, 2.05, b.n(5)).map((y) => [z, y]), 0.01, { from }), STYLE.gap);
  b.both('trim', b.tube([[0.97, 1.35, 2.62], [1.13, 1.45, 2.8], [1.13, 1.9, 2.8]], 0.012, 6), STYLE.plastic);
  b.both('trim', b.box([0.2, 0.36, 0.05], [1.13, 1.7, 2.8], [0, 0.15, 0], 0.03), STYLE.plastic);
  b.both('decal', patch(skin, steps(2.35, 1.42, 3), [0.98, 1.26], { from, lift: 0.01, uv: uvOf('truck', 'door') }));
  b.add('decal', patch((x, y) => [x, y, 2.985], [-0.2, 0.2], [0.56, 0.7], { from, uv: uvOf('truck', 'plate') }));
  for (const x of [-0.3, 0.3]) b.add('trim', b.tube([[x - 0.26, 1.36, 2.96], [x + 0.2, 1.72, 2.9]], 0.009, 4), STYLE.plastic);

  // Chassis, tank and axle.
  b.both('trim', b.box([0.1, 0.2, 5.2], [0.4, 0.68, -0.25], [0, 0, 0], 0), STYLE.under);
  b.add('trim', b.drum(0.1, 1.5, [0, hub, back], 'x', 10), STYLE.iron);
  b.add('trim', b.box([1.2, 0.5, 1.3], [0, 0.65, 1.9], [0, 0, 0], 0), STYLE.under);
  b.add('trim', b.drum(0.24, 0.75, [0.72, 0.66, 0.55], 'z', 18), STYLE.dull);
  b.add('trim', b.box([0.42, 0.36, 0.5], [-0.74, 0.64, 0.55], [0, 0, 0], 0.02), STYLE.plastic);
  b.both('trim', b.box([0.5, 0.42, 0.012], [0.75, 0.42, back - 0.6], [0, 0, 0], 0), STYLE.rubber);

  // Drop-side bed: boards between steel posts.
  const [z0, z1, floor, rim] = [-2.92, 1.08, 0.98, 1.58];
  const mid = (z0 + z1) / 2;
  const long = z1 - z0;
  b.add('trim', b.box([2.06, 0.1, long], [0, floor, mid], [0, 0, 0], 0.01), STYLE.iron);
  for (let i = 0; i < 3; i++) {
    const y = floor + 0.15 + i * 0.185;
    b.both('paint', b.box([0.035, 0.165, long - 0.04], [1.02, y, mid], [0, 0, 0], 0.008));
    b.add('paint', b.box([2.02, 0.165, 0.035], [0, y, z0 + 0.02], [0, 0, 0], 0.008));
  }
  for (const z of steps(z0 + 0.06, z1 - 0.06, 5)) b.both('trim', b.box([0.05, rim - floor + 0.06, 0.07], [1.045, (rim + floor) / 2, z], [0, 0, 0], 0.008), STYLE.iron);
  b.add('trim', b.box([2.06, 1.15, 0.05], [0, 1.6, z1], [0, 0, 0], 0.01), STYLE.iron); // headboard
  b.add('decal', patch((x, y) => [x, y, z0 - 0.002], [0.8, -0.8], [floor + 0.2, floor + 0.46], { from: [0, 1, 0], uv: uvOf('truck', 'tail') }));
  // Load of sacks under a tarpaulin that sags between them.
  const tarp = (u, z) => {
    const w = Math.sin(u);
    const lump = 0.05 * Math.sin(z * 4.1) * Math.cos(u) + 0.03 * Math.sin(z * 9 + u * 3);
    return [w * 0.99, rim - 0.14 + (0.62 + lump) * Math.max(0, Math.cos(u)) ** 0.55 * (1 - 0.25 * clamp((-z - 2.1) / 0.7, 0, 1)), z];
  };
  const [us, zs] = [steps(-1.55, 1.55, b.n(14)), steps(z0 + 0.12, z1 - 0.06, b.n(18))];
  b.add('trim', patch(tarp, us, zs, { from: [0, 1, mid] }), { color: 0x3d5a3a, rough: 0.8 });
  b.add('trim', patch((u, t) => { const [x, y, z] = tarp(u, zs[0]); return [x, lerp(rim - 0.2, y, t), z]; }, us, [0, 1], { from: [0, 1, 0] }), { color: 0x34503a, rough: 0.85 });
  for (const z of [-2.2, -1.2, -0.2, 0.6]) b.add('trim', ribbon(tarp, us.map((u) => [u, z]), 0.03, { from: [0, 1, z], lift: 0.012 }), { color: 0xd3c28a, rough: 0.9 });
  // Lamps under the bed.
  b.add('trim', b.box([2.0, 0.12, 0.08], [0, 0.72, z0 + 0.1], [0, 0, 0], 0.01), STYLE.iron);
  b.both('trim', b.box([0.2, 0.11, 0.05], [0.84, 0.84, z0 + 0.03], [0, 0, 0], 0.012), STYLE.tail);
  b.both('trim', b.box([0.12, 0.11, 0.05], [0.67, 0.84, z0 + 0.03], [0, 0, 0], 0.012), STYLE.amber);
  b.add('decal', patch((x, y) => [x, y, z0 + 0.05], [0.2, -0.2], [0.66, 0.8], { from: [0, 0.7, 0], uv: uvOf('truck', 'plate') }));
}

export function buildBus(b, spec) {
  const { y: hub, front: axle, rear: back, radius } = spec.hub;
  const [front, rear, y0, y1] = [4.75, -4.85, 0.42, 3.12];
  const skin = wrap({
    half: 1.23, front, rear, bow: 4.5,
    nose: (y) => 5.2 - 0.28 * clamp((y - 1.2) / 1.9, 0, 1) ** 1.6 - 0.05 * clamp((0.8 - y) / 0.4, 0, 1),
    tail: (y) => -5.2 + 0.1 * clamp((y - 1.6) / 1.5, 0, 1),
    inset: (y) => 0.05 * clamp((y - 1.4) / 1.7, 0, 1) ** 1.5 + 0.13 * clamp((y - 2.86) / 0.26, 0, 1) ** 2.4,
  });
  const from = [0, 1.7, 0];
  const ps = sides(b, skin, { front, rear, arches: [axle, back], R: radius + 0.09, hub, sill: y0, top: () => y1, rows: [0, 0.15, 0.35, 0.6, 0.9, 0.94, 0.97, 1], under: STYLE.plastic });
  b.both('paint', patch((p, s) => { const [x, y, z] = skin(p, y1); return [x * (1 - s), y + 0.05 * (1 - (1 - s) ** 2), z]; }, ps, [0, 0.15, 0.5, 1], { from }));
  b.add('trim', b.box([2.2, 0.1, 9.6], [0, 0.5, 0], [0, 0, 0], 0), STYLE.under);
  const on = layer(b, skin, from);
  // One dark band of side windows split by thin bars.
  on(steps(rear + 0.35, front - 1.0, b.n(10)), [1.5, 2.55], PANE);
  for (const z of steps(rear + 1.6, front - 2.3, 5)) on([z - 0.025, z + 0.025], [1.5, 2.55], STYLE.gloss, 0.014);
  b.both('trim', ribbon(skin, steps(rear + 0.35, front - 1, b.n(8)).map((z) => [z, 2.18]), 0.03, { from, lift: 0.014 }), STYLE.gloss);
  for (const y of [0.98, 1.44]) b.both('trim', ribbon(skin, steps(rear, front, b.n(12)).filter((z) => y > 1 || [axle, back].every((a) => Math.abs(z - a) > 0.62)).map((z) => [z, y]), 0.018, { from, lift: 0.008 }), STYLE.dull);
  // Folding door on the kerb side; the driver's window on the other.
  const kerb = (g) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, -p.getX(i)); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setX(i, -n.getX(i)); const { array } = g.index; for (let i = 0; i < array.length; i += 3) [array[i], array[i + 1]] = [array[i + 1], array[i]]; return g; };
  b.add('trim', kerb(patch(skin, [front - 0.82, front - 0.06], [0.55, 2.55], { from, lift: 0.012 })), PANE);
  for (const z of [front - 0.84, front - 0.44, front - 0.04]) b.add('trim', kerb(patch(skin, [z - 0.02, z + 0.02], [0.5, 2.6], { from, lift: 0.02 })), STYLE.dull);
  b.add('trim', patch(skin, [front - 0.8, front - 0.05], [1.45, 2.5], { from, lift: 0.01 }), PANE);
  // Windscreen, route board, lamps and bumper.
  on(steps(front + 0.34, front + 1, b.n(10)), steps(1.3, 2.62, b.n(4)), PANE);
  b.add('trim', b.box([0.03, 1.3, 0.03], [0, 1.96, 5.12], [-0.13, 0, 0], 0), STYLE.gloss);
  b.add('decal', patch((x, y) => [x, y, 5.05 - (y - 2.6) * 0.2], [-0.75, 0.75], [2.64, 2.86], { from, uv: uvOf('bus', 'route') }));
  on(steps(front + 0.3, front + 0.62, b.n(4)), [0.78, 1.0], STYLE.gloss);
  on(steps(front + 0.34, front + 0.46, b.n(2)), [0.81, 0.97], { ...STYLE.headlamp, glow: 0.8 }, 0.014);
  on(steps(front + 0.5, front + 0.6, b.n(2)), [0.81, 0.97], STYLE.reflector, 0.014);
  on(steps(front + 0.18, front + 0.28, b.n(2)), [0.78, 1.0], STYLE.amber);
  on(steps(front + 0.7, front + 1, b.n(3)), [0.72, 1.02], STYLE.gap);
  on(steps(front, front + 1, b.n(8)), [0.42, 0.66], STYLE.plastic, 0.025);
  b.both('trim', b.tube([[1.1, 2.75, 4.95], [1.22, 2.7, 5.3], [1.24, 2.45, 5.35]], 0.02, 6), STYLE.plastic);
  b.both('trim', b.box([0.2, 0.42, 0.08], [1.24, 2.22, 5.35], [0, 0.1, 0], 0.03), STYLE.plastic);
  b.add('decal', patch((x, y) => [x, y, 5.235], [-0.2, 0.2], [0.47, 0.61], { from, uv: uvOf('bus', 'plate') }));
  // Livery: the company's name, a fleet number and a coloured skirt.
  on(steps(rear + 0.02, front, b.n(8)).filter((z) => [axle, back].every((a) => Math.abs(z - a) > 0.62)), [0.43, 0.49], { color: 0x0b3f7a, rough: 0.35 });
  b.both('decal', patch(skin, steps(back - 0.72, -4.6, b.n(3)), [0.98, 1.44], { from, lift: 0.006, uv: uvOf('bus', 'stripe') }));
  b.both('decal', patch(skin, steps(axle - 0.7, back + 0.75, b.n(6)), [0.5, 1.44], { from, lift: 0.006, uv: uvOf('bus', 'side') }));
  // Back: window, engine grille, lamps.
  on(steps(rear - 1, rear - 0.45, b.n(6)), [1.75, 2.55], PANE);
  on(steps(rear - 1, rear - 0.6, b.n(4)), [0.75, 1.2], STYLE.gap);
  for (const y of [0.82, 0.92, 1.02, 1.12]) on(steps(rear - 1, rear - 0.6, b.n(3)), [y, y + 0.03], STYLE.plastic, 0.016);
  on(steps(rear - 0.32, rear - 0.55, b.n(3)), [0.95, 1.35], STYLE.tail);
  on(steps(rear - 0.32, rear - 0.55, b.n(3)), [0.76, 0.92], STYLE.amber);
  on(steps(rear, rear - 1, b.n(8)), [0.42, 0.62], STYLE.plastic, 0.025);
  b.add('decal', patch((x, y) => [x, y, -5.23], [0.75, -0.75], [1.32, 1.62], { from, uv: uvOf('bus', 'route') }));
  b.add('decal', patch((x, y) => [x, y, -5.235], [0.2, -0.2], [0.46, 0.6], { from, uv: uvOf('bus', 'plate') }));
  // Air conditioner on the roof.
  b.add('trim', b.box([1.5, 0.22, 2.2], [0, 3.24, -1.6], [0, 0, 0], 0.08), { color: 0xd9dbd8, rough: 0.5 });
  b.add('trim', b.box([1.1, 0.02, 1.7], [0, 3.36, -1.6], [0, 0, 0], 0), STYLE.gap);
}
