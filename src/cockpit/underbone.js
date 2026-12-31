// Suzuki Raider R150 Fi: a very slim underbone. A sharp lamp on the bar cowl, a low narrow bar, a bare step-over spine
// where a tank would be, an open liquid-cooled engine, thin wheels and a long slim muffler. Sizes from the published
// length, width and wheelbase; the lines of the body are estimates.
import { LOOK, V, addControls, addFork, addMirrors, bolt, brakeDisc, facing, hose, inlay, loft, mark, markOn, mudguard, panels, patch, plateHolder, rearGuard, sheet, shock, steps, tint, turned } from './parts.js';

const DARK = tint(LOOK.plastic, 0x2c2e31);
const METER = facing([0, 1.05, 0.498], [0, 0.82, -0.57]);
const SILVER = { color: 0xd9dee2, rough: 0.3 };
const BRONZE = tint(LOOK.alloy, 0x8c8172);
export const instruments = [{ frame: METER, size: [0.132, 0.0743] }];

export function build(kit, rig, eye) {
  const { steer: b, body } = kit;
  addControls(kit, rig, { bar: [[0, 0.965, 0.5], [0.08, 0.965, 0.5], [0.15, 0.966, 0.478]] });
  buildCowl(b);
  addMirrors(b, rig, eye, [[0.17, 0.985, 0.47], [0.186, 1.03, 0.478], [0.262, 1.105, 0.51]]);
  hose(b, [[-0.2, 0.985, 0.49], [-0.16, 1.005, 0.555], [-0.13, 0.93, 0.6], [-0.1, 0.78, 0.63], [-0.09, 0.45, 0.8]], 0.0042);
  hose(b, [[0.2, 0.975, 0.49], [0.165, 0.99, 0.55], [0.12, 0.92, 0.57], [0.07, 0.8, 0.54]], 0.0034);
  hose(b, [[-0.17, 0.945, 0.45], [-0.11, 0.9, 0.48], [-0.05, 0.8, 0.5]], 0.0042);
  hose(b, [[0.17, 0.945, 0.45], [0.11, 0.9, 0.48], [0.05, 0.8, 0.5]], 0.0042);

  addFork(b, rig, { spread: 0.078, top: 0.61, r: 0.0135 });
  b.add('trim', b.tube([[0, 0.95, 0.535], [0, 0.6, 0.72]], 0.022, 12), LOOK.black);
  b.add('trim', b.box([0.185, 0.03, 0.045], [0, 0.592, 0.731], [-0.45, 0, 0], 0.01), LOOK.black);
  const { front, radius } = rig.wheels;
  mudguard(b, 'paint', undefined, { y: radius, z: front, r: radius + 0.028, width: 0.045, from: -1.15, to: 0.72, drop: 0.045 });
  for (const s of [-1, 1]) b.add('trim', b.box([0.012, 0.11, 0.07], [s * 0.056, radius + 0.2, front - 0.09], [-0.45, 0, 0], 0.004), DARK);
  brakeDisc(b, 0.052, radius, front, 0.12);
  buildBody(body, rig);
}

function buildCowl(b) {
  // Painted face like an arrowhead with the lamp inside it, black towards the rider.
  const face = sheet([
    [[0, 1.05, 0.555], [0, 1.0, 0.655], [0, 0.875, 0.625]],
    [[0.055, 1.046, 0.54], [0.068, 0.995, 0.625], [0.042, 0.885, 0.605]],
    [[0.105, 1.022, 0.505], [0.122, 0.98, 0.55], [0.09, 0.915, 0.555]],
    [[0.155, 0.985, 0.455], [0.16, 0.965, 0.48], [0.15, 0.942, 0.475]],
  ]);
  b.both('paint', panels(b, face, [0, 3], [0, 2], { along: 5 }));
  b.both('trim', inlay(b, face, [[0, 1.08], [2.05, 1.0], [1.6, 1.62], [0, 1.95]], 0.003), LOOK.gloss);
  b.both('trim', inlay(b, face, [[0.08, 1.2], [1.6, 1.1], [1.35, 1.45], [0.08, 1.7]], 0.006), LOOK.headlamp);
  b.both('trim', inlay(b, face, [[0, 0.35], [1.0, 0.45], [0.6, 0.72], [0, 0.85]], 0.003), DARK); // intake over the lamp
  const back = sheet([
    [[0, 1.05, 0.555], [0, 1.015, 0.45], [0, 0.955, 0.435], [0, 0.875, 0.625]],
    [[0.055, 1.046, 0.54], [0.065, 1.01, 0.445], [0.065, 0.95, 0.433], [0.042, 0.885, 0.605]],
    [[0.105, 1.022, 0.505], [0.118, 0.992, 0.435], [0.118, 0.945, 0.425], [0.09, 0.915, 0.555]],
    [[0.155, 0.985, 0.455], [0.158, 0.97, 0.425], [0.158, 0.945, 0.42], [0.15, 0.942, 0.475]],
  ]);
  b.both('trim', panels(b, back, [0, 3], [0, 3], { along: 5 }), DARK);
  b.both('paint', inlay(b, back, [[1.05, 0.05], [2.85, 0.05], [2.8, 0.7], [1.6, 0.75]]));
  mark(b, 'tyre', 0.046, facing([0, 0.985, 0.4395], [0, 0.2, -1]));

  // Meter: a slim housing with a peak over it.
  const [w, h] = instruments[0].size;
  const put = (g) => g.applyMatrix4(METER);
  b.add('trim', put(loft(b, 'z', [[-0.04, 0, -0.006, w * 0.45, h * 0.45, 5], [-0.012, 0, 0, w * 0.6, h * 0.67, 5], [0.003, 0, 0, w * 0.6, h * 0.665, 5], [0.0055, 0, 0, w * 0.58, h * 0.63, 5]], { around: 40, along: 3 })), DARK);
  b.add('trim', put(b.box([w * 1.13, h * 1.2, 0.004], [0, 0, 0.0036], [0, 0, 0], 0.0018)), LOOK.gloss);
  const peak = (u, v) => [u * w * (0.6 - 0.05 * v), h * (0.62 + 0.12 * (1 - Math.abs(u))) + v * 0.004, -0.004 + v * 0.03 * (1 - 0.5 * u * u)];
  b.add('trim', put(patch(peak, steps(-1, 1, b.n(20)), steps(0, 1, b.n(5)))), LOOK.smooth);
  for (const s of [-1, 1]) b.add('trim', put(b.drum(0.0042, 0.006, [s * w * 0.45, -h * 0.565, 0.0055], 'z', 16)), LOOK.smooth);
  [LOOK.amber, tint(LOOK.amber, 0x0f6a30), tint(LOOK.amber, 0x12408f), LOOK.red].forEach((look, i) => b.add('trim', put(b.drum(0.0024, 0.0012, [(i - 1.5) * 0.02, h * 0.55, 0.0056], 'z', 12)), look));
}

function buildBody(b, rig) {
  const { rear, radius } = rig.wheels;
  // Leg shield in layers: a dark core with a painted nose that hides the steering stem, and two sharp blades that stand
  // out from it and sweep back to a point, with the radiator's vent between them.
  const core = sheet([
    [[0, 0.915, 0.575], [0.05, 0.912, 0.555], [0.08, 0.895, 0.47]],
    [[0, 0.82, 0.69], [0.06, 0.82, 0.645], [0.112, 0.815, 0.46]],
    [[0, 0.72, 0.755], [0.07, 0.725, 0.69], [0.13, 0.73, 0.42]],
    [[0, 0.64, 0.765], [0.075, 0.635, 0.7], [0.138, 0.64, 0.38]],
    [[0, 0.6, 0.7], [0.07, 0.56, 0.64], [0.132, 0.53, 0.35]],
    [[0, 0.56, 0.6], [0.06, 0.45, 0.54], [0.105, 0.4, 0.37]],
  ]);
  b.both('paint', panels(b, core, [0, 2.7], [0, 1], { along: 6 }));
  b.both('paint', panels(b, core, [0, 1.3], [1, 2], { along: 6 }));
  b.both('trim', panels(b, core, [2.7, 5], [0, 1], { along: 5 }), DARK);
  b.both('trim', panels(b, core, [1.3, 5], [1, 2], { along: 5 }), DARK);
  const blade = sheet([
    [[0.066, 0.835, 0.655], [0.075, 0.775, 0.682], [0.08, 0.705, 0.708], [0.066, 0.7, 0.69]],
    [[0.128, 0.805, 0.5], [0.156, 0.735, 0.535], [0.148, 0.655, 0.58], [0.12, 0.645, 0.57]],
    [[0.156, 0.715, 0.355], [0.184, 0.655, 0.39], [0.17, 0.585, 0.445], [0.13, 0.575, 0.44]],
    [[0.156, 0.605, 0.27], [0.176, 0.565, 0.29], [0.166, 0.52, 0.335], [0.13, 0.515, 0.335]],
    [[0.14, 0.475, 0.225], [0.14, 0.475, 0.225], [0.14, 0.475, 0.225], [0.13, 0.475, 0.225]],
  ]);
  b.both('paint', panels(b, blade, [0, 4], [0, 3], { along: 6 }));
  b.both('trim', inlay(b, blade, [[0.12, 1.25], [0.95, 1.3], [0.75, 1.8], [0.08, 1.75]], 0.004), LOOK.amber);
  b.both('trim', inlay(b, blade, [[1.15, 0.72], [3.55, 0.5], [3.7, 0.95], [1.3, 1.0]], 0.003), SILVER);
  b.both('trim', inlay(b, blade, [[1.35, 1.45], [3.2, 1.35], [3.4, 1.9], [1.2, 1.95]], 0.003), DARK);
  const lower = sheet([
    [[0.078, 0.68, 0.705], [0.084, 0.655, 0.712], [0.076, 0.63, 0.7]],
    [[0.144, 0.6, 0.55], [0.162, 0.562, 0.555], [0.142, 0.515, 0.57]],
    [[0.15, 0.49, 0.41], [0.164, 0.455, 0.42], [0.14, 0.41, 0.445]],
    [[0.125, 0.365, 0.33], [0.125, 0.365, 0.33], [0.12, 0.365, 0.33]],
  ]);
  b.both('paint', panels(b, lower, [0, 3], [0, 2], { along: 6 }));
  b.add('trim', b.box([0.2, 0.2, 0.03], [0, 0.56, 0.45], [0.12, 0, 0], 0.008), LOOK.iron);

  // Bare black spine between the knees, then painted flanks that start under the bar and run back into a sharp, high tail.
  b.add('trim', loft(b, 'z', [[-0.06, 0, 0.695, 0.08, 0.055, 3], [0.08, 0, 0.665, 0.066, 0.075, 3], [0.22, 0, 0.675, 0.06, 0.08, 3], [0.36, 0, 0.73, 0.062, 0.1, 3], [0.45, 0, 0.795, 0.062, 0.09, 3], [0.5, 0, 0.83, 0.04, 0.05, 2.6]], { around: 32, along: 5 }), DARK);
  const flank = sheet([
    [[0.052, 0.9, 0.51], [0.082, 0.87, 0.5], [0.085, 0.82, 0.5]],
    [[0.064, 0.8, 0.38], [0.1, 0.75, 0.37], [0.092, 0.68, 0.38]],
    [[0.07, 0.725, 0.17], [0.108, 0.67, 0.16], [0.088, 0.58, 0.18]],
    [[0.096, 0.725, -0.05], [0.126, 0.682, -0.05], [0.1, 0.59, 0.0]],
    [[0.108, 0.768, -0.28], [0.13, 0.735, -0.28], [0.116, 0.64, -0.22]],
    [[0.086, 0.835, -0.53], [0.106, 0.806, -0.54], [0.094, 0.72, -0.47]],
    [[0.028, 0.905, -0.78], [0.036, 0.884, -0.8], [0.022, 0.842, -0.76]],
  ]);
  b.both('paint', panels(b, flank, [0, 6], [0, 2], { along: 4 }));
  b.both('trim', inlay(b, flank, [[0.9, 1.15], [2.9, 1.2], [3.3, 1.75], [1.2, 1.7]], 0.003), DARK);
  b.both('trim', inlay(b, flank, [[0.7, 1.02], [3.1, 1.02], [3.3, 1.14], [0.9, 1.12]], 0.003), SILVER);
  // Behind the rider's leg, where it can be read.
  markOn(b, 'underboneName', flank, [[3.95, 1.92], [5.5, 1.92], [5.5, 1.05], [3.95, 1.05]]);
  // Dark side cover and undertail: they close the space between the flank, the engine and the rear wheel.
  const cover = sheet([
    [[0.088, 0.65, 0.22], [0.108, 0.585, 0.2], [0.095, 0.515, 0.18]],
    [[0.096, 0.61, 0.0], [0.122, 0.53, -0.01], [0.105, 0.445, -0.03]],
    [[0.098, 0.665, -0.2], [0.118, 0.585, -0.17], [0.095, 0.495, -0.13]],
    [[0.07, 0.75, -0.48], [0.082, 0.695, -0.45], [0.06, 0.63, -0.38]],
  ]);
  b.both('trim', panels(b, cover, [0, 3], [0, 2], { along: 5 }), DARK);
  b.both('trim', inlay(b, cover, [[0.3, 1.1], [1.9, 1.1], [1.6, 1.5], [0.7, 1.5]], 0.004), LOOK.iron);
  b.add('trim', loft(b, 'z', [[-0.78, 0, 0.862, 0.028, 0.022, 3], [-0.62, 0, 0.8, 0.058, 0.045, 3], [-0.4, 0, 0.7, 0.075, 0.06, 3], [-0.18, 0, 0.63, 0.08, 0.06, 3]], { around: 20, along: 4 }), DARK);
  const key = facing([0, 0.857, 0.4], [0, 0.86, -0.5]);
  b.add('trim', b.drum(0.017, 0.008, [0, 0, 0.002], 'z', 28, 0.94).applyMatrix4(key), LOOK.black);
  b.add('trim', b.drum(0.01, 0.004, [0, 0, 0.007], 'z', 24).applyMatrix4(key), LOOK.steel);
  b.add('trim', b.box([0.024, 0.0028, 0.03], [0, 0, 0.024], [0, 0, 0], 0.0012).applyMatrix4(key), LOOK.rubber);
  mark(b, 'fuel', 0.055, facing([0, 0.768, 0.24], [0, 1, -0.3], V(0, 0, 1)));

  b.add('trim', loft(b, 'z', [[-0.74, 0, 0.905, 0.03, 0.01, 3], [-0.64, 0, 0.88, 0.076, 0.026, 3], [-0.42, 0, 0.808, 0.106, 0.036, 3], [-0.3, 0, 0.762, 0.116, 0.036, 3], [-0.14, 0, 0.732, 0.12, 0.034, 3], [0.0, 0, 0.733, 0.088, 0.03, 3], [0.07, 0, 0.738, 0.05, 0.016, 3]], { around: 30, along: 5 }), LOOK.seat);
  b.both('trim', b.tube([[0.1, 0.8, -0.42], [0.112, 0.855, -0.54], [0.09, 0.91, -0.7], [0.04, 0.925, -0.77]], 0.01, 10), LOOK.black);
  b.both('trim', inlay(b, sheet([[[0, 0.898, -0.822], [0, 0.868, -0.812]], [[0.034, 0.9, -0.806], [0.03, 0.872, -0.798]], [[0.066, 0.882, -0.71], [0.06, 0.862, -0.7]]]), [[0, 0], [2, 0], [2, 1], [0, 1]]), { ...LOOK.tail, glow: 1 });
  rearGuard(b, [[0.86, -0.62, -0.77, 0.03], [0.77, -0.6, -0.785, 0.05], [0.67, -0.68, -0.8, 0.046], [0.57, -0.75, -0.795, 0.036]], DARK);
  plateHolder(b, 0.625, -0.828, 0.19);
  b.both('trim', b.tube([[0.03, 0.7, -0.77], [0.1, 0.705, -0.775]], 0.005, 6), LOOK.black);
  b.both('trim', b.box([0.05, 0.022, 0.03], [0.115, 0.705, -0.775], [0, 0, 0], 0.008), LOOK.amber);

  buildEngine(b);
  // Box swingarm on a single red spring, chain on the left, disc on the right.
  b.both('trim', b.tube([[0.07, 0.36, -0.02], [0.085, 0.32, rear + 0.15], [0.085, radius, rear - 0.05]], 0.018, 8), LOOK.black);
  shock(b, [0, 0.36, -0.12], [0, 0.62, -0.03], 0.03, LOOK.red);
  b.add('trim', b.drum(0.012, 0.2, [0, radius, rear], 'x', 10), LOOK.steel);
  b.add('trim', turned(b, [[-0.002, 0.06], [0.002, 0.06], [0.002, 0.085], [-0.002, 0.085], [-0.002, 0.06]], 28).translate(0.064, radius, rear), LOOK.steel);
  for (const y of [0.083, -0.083]) b.add('trim', b.tube([[0.064, radius + y, rear], [0.064, 0.34 + y * 0.4, 0.0]], 0.006, 4), LOOK.iron);
  b.add('trim', b.box([0.012, 0.045, 0.32], [0.078, 0.395, -0.2], [0.06, 0, 0], 0.005), DARK);
  brakeDisc(b, -0.055, radius, rear, 0.095);
  mudguard(b, 'trim', DARK, { y: radius, z: rear, r: 0.31, width: 0.045, from: -0.7, to: 0.75 });
}

function buildEngine(b) {
  const lean = 0.62; // the cylinder tips well forward
  const [sin, cos] = [Math.sin(lean), Math.cos(lean)];
  const up = (d, x = 0, across = 0) => [x, 0.4 + d * cos - across * sin, 0.17 + d * sin + across * cos]; // along the cylinder
  b.add('trim', b.box([0.2, 0.2, 0.25], [0, 0.35, 0.16], [0, 0, 0], 0.05), LOOK.cast);
  b.add('trim', b.box([0.17, 0.17, 0.2], [0, 0.37, -0.02], [0.1, 0, 0], 0.045), LOOK.cast); // gearbox
  b.add('trim', b.box([0.15, 0.06, 0.26], [0, 0.25, 0.12], [0, 0, 0], 0.02), LOOK.cast); // sump
  // Covers in steps, bolted round the edge: clutch and pump on the right, generator and chain on the left.
  const cover = (side, y, z, r, look) => {
    b.add('trim', b.drum(r, 0.03, [side * 0.108, y, z], 'x', 32, 0.93), look);
    b.add('trim', b.drum(r * 0.72, 0.012, [side * 0.127, y, z], 'x', 28, 0.9), look);
    b.add('trim', b.drum(r * 0.32, 0.006, [side * 0.135, y, z], 'x', 20, 0.9), LOOK.steel);
    for (let i = 0; i < 7; i++) bolt(b, facing([side * 0.123, y + Math.cos(i * 0.9) * r * 0.84, z + Math.sin(i * 0.9) * r * 0.84], [side, 0, 0]), 0.0055);
  };
  cover(-1, 0.365, 0.06, 0.092, BRONZE);
  cover(-1, 0.33, 0.205, 0.056, LOOK.cast);
  cover(1, 0.35, 0.18, 0.085, BRONZE);
  b.add('trim', b.box([0.035, 0.11, 0.12], [0.1, 0.35, 0.03], [0, 0, 0], 0.014), DARK);
  b.add('trim', b.box([0.15, 0.13, 0.15], up(0.085), [lean, 0, 0], 0.016), LOOK.cast); // water jacket
  for (let i = 0; i < 4; i++) b.add('trim', b.box([0.156, 0.006, 0.156], up(0.045 + i * 0.026), [lean, 0, 0], 0.002), LOOK.iron);
  b.add('trim', b.box([0.17, 0.07, 0.165], up(0.185), [lean, 0, 0], 0.016), LOOK.alloy); // twin-cam head
  b.add('trim', b.box([0.165, 0.04, 0.17], up(0.235), [lean, 0, 0], 0.018), BRONZE);
  for (const s of [-1, 1]) for (const across of [-0.045, 0.045]) {
    b.add('trim', b.drum(0.03, 0.012, up(0.222, s * 0.084, across), 'x', 20, 0.9), BRONZE);
    bolt(b, facing(up(0.222, s * 0.09, across), [s, 0, 0]), 0.008);
  }
  // Throttle body and air box behind the head, water hose in front.
  b.add('trim', b.tube([up(0.19, 0, -0.08), [0, 0.6, 0.12]], 0.024, 14), LOOK.black);
  b.add('trim', b.box([0.12, 0.13, 0.17], [0, 0.565, 0.03], [0, 0, 0], 0.025), DARK);
  hose(b, [up(0.2, 0.05, 0.08), [0.075, 0.56, 0.42], [0.075, 0.6, 0.45]], 0.012);
  hose(b, [[-0.08, 0.3, 0.24], [-0.085, 0.34, 0.36], [-0.08, 0.47, 0.44]], 0.012);
  b.both('trim', b.tube([[0.05, 0.86, 0.47], [0.07, 0.62, 0.36], [0.075, 0.46, -0.0], [0.07, 0.36, -0.06]], 0.015, 8), LOOK.black);
  b.add('trim', b.tube([[-0.03, 0.51, 0.35], [-0.05, 0.4, 0.42], [-0.07, 0.25, 0.36], [-0.09, 0.21, 0.15], [-0.125, 0.235, -0.08], [-0.14, 0.3, -0.22]], 0.015, 12), LOOK.steel);
  // Long slim muffler with a bright shield and end cap.
  const muffler = (g) => g.rotateY(-Math.PI / 2).rotateX(0.33).translate(-0.142, 0.215, 0);
  b.add('trim', muffler(turned(b, [[-0.7, 0.014], [-0.705, 0.024], [-0.69, 0.037], [-0.66, 0.042], [-0.32, 0.04], [-0.25, 0.026], [-0.2, 0.016]], 24)), LOOK.black);
  b.add('trim', muffler(turned(b, [[-0.71, 0.02], [-0.708, 0.034], [-0.692, 0.041], [-0.662, 0.0435], [-0.655, 0.042]], 24)), LOOK.steel);
  b.add('trim', b.box([0.008, 0.055, 0.24], [-0.184, 0.38, -0.46], [0.33, 0, 0], 0.003), LOOK.alloy);
  for (const s of [-1, 1]) {
    b.add('trim', b.tube([[s * 0.08, 0.29, 0.0], [s * 0.19, 0.29, 0.0]], 0.012, 8), LOOK.rubber);
    b.add('trim', b.tube([[s * 0.09, 0.4, -0.27], [s * 0.17, 0.4, -0.28]], 0.01, 8), LOOK.rubber);
    b.add('trim', b.tube([[s * 0.11, 0.29, 0.02], [s * 0.115, 0.27, 0.15], [s * 0.15, 0.275, 0.17]], 0.006, 6), LOOK.steel); // gear and brake pedals
  }
}
