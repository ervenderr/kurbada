// Suzuki Raider R150 Fi: a very slim underbone. A sharp lamp on the bar cowl, a low narrow bar, a bare step-over spine
// where a tank would be, an open liquid-cooled engine, thin wheels and a long slim muffler. Sizes from the published
// length, width and wheelbase; the lines of the body are estimates.
import { LOOK, V, addControls, addFork, addMirrors, brakeDisc, facing, hose, inlay, loft, mark, mudguard, panels, patch, plateHolder, sheet, shock, steps, tint, turned } from './parts.js';

const DARK = tint(LOOK.plastic, 0x1d1e20);
const METER = facing([0, 1.05, 0.498], [0, 0.82, -0.57]);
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

  addFork(b, rig, { spread: 0.078, top: 0.76, r: 0.0135 });
  b.add('trim', b.tube([[0, 0.95, 0.51], [0, 0.72, 0.625]], 0.022, 12), LOOK.black);
  b.add('trim', b.box([0.19, 0.03, 0.05], [0, 0.735, 0.665], [-0.45, 0, 0], 0.01), LOOK.black);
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
  // Leg shields: a beak under the bar that opens into two short wings beside the radiator.
  const shield = sheet([
    [[0, 0.9, 0.56], [0.05, 0.9, 0.545], [0.075, 0.885, 0.46]],
    [[0, 0.8, 0.655], [0.078, 0.805, 0.6], [0.122, 0.815, 0.44]],
    [[0, 0.7, 0.685], [0.092, 0.71, 0.61], [0.158, 0.735, 0.38]],
    [[0, 0.625, 0.645], [0.096, 0.605, 0.575], [0.168, 0.62, 0.345]],
    [[0, 0.585, 0.59], [0.08, 0.5, 0.535], [0.15, 0.5, 0.35]],
    [[0, 0.56, 0.56], [0.058, 0.4, 0.5], [0.105, 0.39, 0.4]],
  ]);
  b.both('paint', panels(b, shield, [0, 2.9], [0, 1], { along: 6 }));
  b.both('paint', panels(b, shield, [0, 5], [1, 2], { along: 5 }));
  b.both('trim', panels(b, shield, [2.9, 5], [0, 1], { along: 5 }), DARK);
  b.both('trim', inlay(b, shield, [[1.35, 1.08], [1.6, 1.62], [1.85, 1.6], [1.75, 1.08]], 0.004), LOOK.amber);
  b.both('trim', inlay(b, shield, [[2.3, 1.12], [2.6, 1.9], [4.3, 1.75], [3.7, 1.12]], 0.003), DARK); // vent
  b.add('trim', b.box([0.17, 0.17, 0.03], [0, 0.57, 0.44], [0.12, 0, 0], 0.008), LOOK.iron);

  // Bare black spine between the knees, then painted flanks that run back into a sharp, high tail.
  b.add('trim', loft(b, 'z', [[-0.06, 0, 0.695, 0.08, 0.055, 3], [0.08, 0, 0.665, 0.066, 0.075, 3], [0.22, 0, 0.675, 0.06, 0.08, 3], [0.36, 0, 0.73, 0.062, 0.1, 3], [0.45, 0, 0.795, 0.062, 0.09, 3], [0.5, 0, 0.83, 0.04, 0.05, 2.6]], { around: 32, along: 5 }), DARK);
  const flank = sheet([
    [[0.064, 0.79, 0.4], [0.092, 0.74, 0.39], [0.078, 0.64, 0.36]],
    [[0.07, 0.72, 0.17], [0.1, 0.665, 0.16], [0.08, 0.57, 0.16]],
    [[0.096, 0.725, -0.05], [0.124, 0.685, -0.05], [0.095, 0.6, -0.02]],
    [[0.108, 0.768, -0.28], [0.128, 0.742, -0.28], [0.092, 0.672, -0.24]],
    [[0.086, 0.835, -0.53], [0.102, 0.815, -0.54], [0.062, 0.765, -0.5]],
    [[0.028, 0.905, -0.78], [0.034, 0.888, -0.8], [0.02, 0.868, -0.76]],
  ]);
  b.both('paint', panels(b, flank, [0, 5], [0, 2], { along: 4 }));
  b.both('trim', inlay(b, flank, [[0.3, 1.5], [2.4, 1.62], [2.2, 2], [0.1, 2]], 0.003), DARK);
  b.both('trim', inlay(b, flank, [[2.2, 1.1], [4.4, 1.08], [4.2, 1.3], [2.5, 1.35]], 0.003), { color: 0xd9dee2, rough: 0.3 });
  for (const s of [1, -1]) mark(b, 'raider', 0.17, facing([s * 0.107, 0.655, 0.085], [s, -0.18, 0.06], V(0, 1, 0)));
  const key = facing([0, 0.882, 0.4], [0, 0.86, -0.5]);
  b.add('trim', b.drum(0.017, 0.008, [0, 0, 0.002], 'z', 28, 0.94).applyMatrix4(key), LOOK.black);
  b.add('trim', b.drum(0.01, 0.004, [0, 0, 0.007], 'z', 24).applyMatrix4(key), LOOK.steel);
  b.add('trim', b.box([0.024, 0.0028, 0.03], [0, 0, 0.024], [0, 0, 0], 0.0012).applyMatrix4(key), LOOK.rubber);
  mark(b, 'fuel', 0.055, facing([0, 0.768, 0.24], [0, 1, -0.3], V(0, 0, 1)));

  b.add('trim', loft(b, 'z', [[-0.74, 0, 0.905, 0.03, 0.01, 3], [-0.64, 0, 0.88, 0.076, 0.026, 3], [-0.42, 0, 0.808, 0.106, 0.036, 3], [-0.3, 0, 0.762, 0.116, 0.036, 3], [-0.14, 0, 0.732, 0.12, 0.034, 3], [0.0, 0, 0.733, 0.088, 0.03, 3], [0.07, 0, 0.738, 0.05, 0.016, 3]], { around: 30, along: 5 }), LOOK.seat);
  b.both('trim', b.tube([[0.1, 0.8, -0.42], [0.112, 0.855, -0.54], [0.09, 0.91, -0.7], [0.04, 0.925, -0.77]], 0.01, 10), LOOK.black);
  b.both('trim', inlay(b, sheet([[[0, 0.898, -0.822], [0, 0.868, -0.812]], [[0.034, 0.9, -0.806], [0.03, 0.872, -0.798]], [[0.066, 0.882, -0.71], [0.06, 0.862, -0.7]]]), [[0, 0], [2, 0], [2, 1], [0, 1]]), { ...LOOK.tail, glow: 1 });
  b.add('trim', patch((u, v) => [v * (0.04 - 0.01 * u), 0.86 - u * 0.36, -0.72 - u * 0.13 + 0.015 * v * v], steps(0, 1, b.n(6)), steps(-1, 1, 4)), DARK);
  plateHolder(b, 0.63, -0.825, 0.19);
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
  const lean = 0.75; // the cylinder tips well forward
  b.add('trim', b.box([0.19, 0.19, 0.3], [0, 0.36, 0.1], [0, 0, 0], 0.045), LOOK.cast);
  b.add('trim', b.drum(0.082, 0.03, [-0.108, 0.36, 0.05], 'x', 30, 0.9), tint(LOOK.alloy, 0x8c8172)); // clutch cover
  b.add('trim', b.drum(0.06, 0.03, [-0.104, 0.35, 0.19], 'x', 24, 0.9), LOOK.cast);
  b.add('trim', b.drum(0.072, 0.03, [0.108, 0.36, 0.17], 'x', 28, 0.9), tint(LOOK.alloy, 0x8c8172));
  for (let i = 0; i < 5; i++) b.add('trim', b.box([0.13 - (i % 2) * 0.012, 0.016, 0.13], [0, 0.44 + i * 0.016 * Math.cos(lean), 0.2 + i * 0.016 * Math.sin(lean)], [lean, 0, 0], 0.003), i % 2 ? LOOK.iron : LOOK.cast);
  b.add('trim', b.box([0.15, 0.075, 0.14], [0, 0.53, 0.28], [lean, 0, 0], 0.02), LOOK.alloy); // twin-cam head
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
