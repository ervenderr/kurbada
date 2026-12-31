// Kawasaki Dominar 400: a muscular naked cruiser. A trapezoid lamp under a tinted visor, a broad tank with its own small
// screen, an upside-down fork, a split seat, twin upright tail lamps and a stubby muffler with two outlets. The makers do
// not publish every size here, so wheelbase, tyres and all the lines of the body are estimates.
import * as THREE from 'three';
import { CLEAR, LOOK, V, addControls, addFork, addMirrors, bolt, brakeDisc, facing, hose, inlay, loft, markOn, mudguard, panels, patch, plate, plateHolder, rearGuard, sheet, shock, steps, tint, turned } from './parts.js';

const DARK = tint(LOOK.plastic, 0x2c2e31);
const MAIN = facing([0, 1.108, 0.655], [0, 0.72, -0.69]);
const TANK = facing([0, 1.006, 0.452], [0, 0.93, -0.37]);
export const instruments = [{ frame: MAIN, size: [0.166, 0.07], part: [0.5, 1] }, { frame: TANK, size: [0.086, 0.0363], part: [0, 0.5], onTank: true }];
// A flat six-sided plate, wide at the top.
const six = (w, h, d, bevel) => plate([[-w * 0.68, -h], [w * 0.68, -h], [w, h * 0.25], [w * 0.88, h], [-w * 0.88, h], [-w, h * 0.25]], d, bevel);

export function build(kit, rig, eye) {
  const { steer: b, body } = kit;
  addControls(kit, rig, { barRadius: 0.014, bar: [[0, 1.056, 0.585], [0.075, 1.056, 0.585], [0.15, 1.062, 0.56]] });
  buildFront(b, rig);
  addMirrors(b, rig, eye, [[0.222, 1.085, 0.515], [0.235, 1.12, 0.53], [0.32, 1.18, 0.555]]);
  hose(b, [[-0.245, 1.08, 0.515], [-0.18, 1.085, 0.61], [-0.14, 1.0, 0.68], [-0.095, 0.9, 0.66], [-0.055, 0.8, 0.55]], 0.0036);
  hose(b, [[-0.2, 1.08, 0.55], [-0.165, 1.07, 0.64], [-0.145, 1.0, 0.7], [-0.14, 0.8, 0.77], [-0.12, 0.5, 0.92]], 0.0042);
  hose(b, [[0.215, 1.07, 0.54], [0.165, 1.075, 0.63], [0.13, 1.0, 0.68], [0.08, 0.9, 0.64], [0.06, 0.8, 0.55]], 0.0036);
  hose(b, [[-0.23, 1.04, 0.5], [-0.14, 1.02, 0.56], [-0.05, 0.93, 0.62]], 0.0048);
  hose(b, [[0.23, 1.04, 0.5], [0.14, 1.02, 0.56], [0.05, 0.93, 0.62]], 0.0048);

  addFork(b, rig, { spread: 0.1, top: 1.0, upsideDown: true, tube: LOOK.steel, leg: tint(LOOK.black, 0x2a2b2d), r: 0.021 });
  b.add('trim', b.box([0.27, 0.045, 0.075], [0, 0.8, 0.765], [-0.43, 0, 0], 0.014), LOOK.black);
  const { front, radius } = rig.wheels;
  mudguard(b, 'paint', undefined, { y: radius, z: front, r: radius + 0.032, width: 0.064, from: -0.95, to: 0.62, drop: 0.045 });
  for (const s of [-1, 1]) b.add('trim', b.box([0.014, 0.12, 0.08], [s * 0.072, radius + 0.16, front - 0.05], [-0.43, 0, 0], 0.005), DARK);
  brakeDisc(b, 0.068, radius, front, 0.155);
  buildBody(body, rig);
}

function buildFront(b, rig) {
  // Top clamp with fork caps and risers.
  const axis = [0, Math.cos(rig.steer.rake), -Math.sin(rig.steer.rake)];
  const top = facing([0, 1.0, 0.64], axis);
  const place = (g) => g.applyMatrix4(top);
  const half = [[0, 0.05], [0.07, 0.05], [0.09, 0.072], [0.112, 0.072], [0.134, 0.046], [0.13, 0.02], [0.08, -0.012], [0.05, -0.036], [0, -0.038]];
  b.add('trim', place(plate([...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y])], 0.024, 0.004)), LOOK.black);
  for (const s of [-1, 1]) {
    b.add('trim', place(b.drum(0.025, 0.012, [s * 0.1, 0.04, 0.016], 'z', 28, 0.94)), LOOK.alloy);
    b.add('trim', place(b.drum(0.012, 0.007, [s * 0.1, 0.04, 0.024], 'z', 6)), LOOK.steel);
    b.add('trim', b.box([0.034, 0.05, 0.04], [s * 0.045, 1.032, 0.587], [0, 0, 0], 0.006), LOOK.black);
    b.add('trim', b.box([0.036, 0.014, 0.046], [s * 0.045, 1.073, 0.585], [0, 0, 0], 0.005), LOOK.black);
    for (const dz of [-0.016, 0.016]) bolt(b, new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(s * 0.045, 1.0795, 0.585 + dz), 0.005);
  }
  b.add('trim', place(b.drum(0.02, 0.013, [0, 0.004, 0.018], 'z', 6)), LOOK.steel);

  // Wide main screen behind the bar.
  const put = (g) => g.applyMatrix4(MAIN);
  b.add('trim', put(six(0.118, 0.056, 0.04, 0.006).translate(0, 0, -0.022)), DARK);
  b.add('trim', put(six(0.11, 0.049, 0.006, 0.002).translate(0, 0, 0.0014)), LOOK.gloss);
  [tint(LOOK.amber, 0x0f6a30), LOOK.amber, tint(LOOK.amber, 0x12408f), LOOK.red].forEach((look, i) => b.add('trim', put(b.drum(0.0026, 0.0012, [(i - 1.5) * 0.026, 0.0415, 0.0046], 'z', 12)), look));

  // Lamp: a broad trapezoid in a dark mask, light lines down its sides, painted cheeks and a small tinted visor.
  const mask = sheet([
    [[0, 1.03, 0.785], [0, 0.965, 0.838], [0, 0.855, 0.8]],
    [[0.07, 1.026, 0.77], [0.076, 0.962, 0.822], [0.052, 0.858, 0.788]],
    [[0.112, 1.005, 0.735], [0.122, 0.95, 0.775], [0.078, 0.866, 0.752]],
    [[0.118, 0.995, 0.67], [0.124, 0.945, 0.68], [0.085, 0.875, 0.68]],
  ]);
  b.both('trim', panels(b, mask, [0, 2], [0, 2], { along: 5 }), LOOK.gloss);
  b.both('paint', panels(b, mask, [2, 3], [0, 2], { along: 4 }));
  b.both('trim', inlay(b, mask, [[0.05, 0.62], [1.35, 0.62], [1.3, 1.02], [0.05, 1.02]], 0.004), LOOK.headlamp);
  b.both('trim', inlay(b, mask, [[0.05, 1.16], [1.25, 1.16], [1.1, 1.72], [0.05, 1.72]], 0.004), tint({ ...LOOK.headlamp, glow: 0.5 }, 0xc9d3da));
  b.both('trim', inlay(b, mask, [[1.55, 0.4], [1.85, 0.5], [1.75, 1.7], [1.5, 1.7]], 0.005), LOOK.headlamp);
  b.add('trim', b.box([0.17, 0.11, 0.05], [0, 0.94, 0.69], [0, 0, 0], 0.012), DARK);
  const visor = (u, v) => [u * (0.108 - 0.03 * v), 1.022 + v * 0.125, 0.79 - v * 0.085 - u * u * (0.055 - 0.02 * v)];
  b.add('glass', patch(visor, steps(-1, 1, b.n(16)), steps(0, 1, b.n(6)), { from: [0, 1.05, 0.4] }), { ...CLEAR.smoke, alpha: 0.72 });
  b.both('trim', b.tube([[0.1, 0.9, 0.7], [0.165, 0.9, 0.71]], 0.006, 6), LOOK.black);
  b.both('trim', loft(b, 'x', [[0.155, 0.71, 0.9, 0.012, 0.009], [0.2, 0.705, 0.9, 0.015, 0.011], [0.225, 0.7, 0.9, 0.005, 0.005]], { along: 4, around: 16 }), LOOK.amber);
}

function buildBody(b, rig) {
  buildTank(b);
  // Split seat over a slim tail that ends in two upright lamps.
  b.add('trim', loft(b, 'z', [[-0.42, 0, 0.8, 0.1, 0.025, 3], [-0.34, 0, 0.782, 0.13, 0.042, 3], [-0.2, 0, 0.762, 0.136, 0.042, 3], [-0.04, 0, 0.785, 0.1, 0.038, 3], [0.03, 0, 0.82, 0.06, 0.028, 3]], { around: 32, along: 5 }), LOOK.seat);
  b.add('trim', loft(b, 'z', [[-0.78, 0, 0.918, 0.045, 0.012, 3], [-0.7, 0, 0.904, 0.08, 0.03, 3], [-0.52, 0, 0.872, 0.105, 0.036, 3], [-0.41, 0, 0.842, 0.1, 0.03, 3], [-0.385, 0, 0.83, 0.07, 0.015, 3]], { around: 32, along: 5 }), LOOK.seat);
  const tail = sheet([
    [[0.09, 0.775, 0.02], [0.128, 0.73, 0.02], [0.105, 0.63, 0.04]],
    [[0.115, 0.76, -0.2], [0.145, 0.725, -0.2], [0.11, 0.65, -0.16]],
    [[0.112, 0.825, -0.42], [0.138, 0.785, -0.42], [0.092, 0.715, -0.38]],
    [[0.085, 0.885, -0.65], [0.102, 0.85, -0.66], [0.062, 0.795, -0.62]],
    [[0.045, 0.915, -0.83], [0.05, 0.88, -0.85], [0.04, 0.84, -0.81]],
  ]);
  b.both('paint', panels(b, tail, [0, 4], [0, 2], { along: 5 }));
  b.both('trim', inlay(b, tail, [[0.1, 1.3], [1.8, 1.35], [1.5, 2], [0, 2]], 0.003), DARK);
  // Side cover between the seat, the frame and the engine.
  const cover = sheet([
    [[0.118, 0.75, 0.12], [0.135, 0.66, 0.11], [0.125, 0.58, 0.07]],
    [[0.12, 0.7, -0.05], [0.142, 0.6, -0.06], [0.125, 0.5, -0.07]],
    [[0.112, 0.67, -0.2], [0.13, 0.62, -0.19], [0.11, 0.55, -0.16]],
  ]);
  b.both('trim', panels(b, cover, [0, 2], [0, 2], { along: 4 }), DARK);
  b.add('trim', loft(b, 'z', [[-0.82, 0, 0.87, 0.035, 0.02, 3], [-0.5, 0, 0.8, 0.09, 0.04, 3], [0, 0, 0.71, 0.1, 0.06, 3]], { around: 18, along: 3 }), DARK);
  b.both('trim', b.box([0.014, 0.075, 0.03], [0.034, 0.875, -0.848], [0.25, 0, 0.12], 0.005), { ...LOOK.tail, glow: 1.2 });
  b.both('trim', b.tube([[0.12, 0.835, -0.46], [0.142, 0.87, -0.55], [0.122, 0.92, -0.71], [0.07, 0.935, -0.79]], 0.012, 10), LOOK.alloy);
  rearGuard(b, [[0.86, -0.64, -0.81, 0.045], [0.77, -0.62, -0.825, 0.066], [0.67, -0.7, -0.84, 0.058], [0.56, -0.79, -0.84, 0.044]], DARK);
  plateHolder(b, 0.61, -0.87);
  b.both('trim', b.tube([[0.03, 0.72, -0.82], [0.105, 0.725, -0.825]], 0.005, 6), LOOK.black);
  b.both('trim', b.box([0.05, 0.022, 0.03], [0.12, 0.725, -0.825], [0, 0, 0], 0.008), LOOK.amber);

  buildEngine(b);
  const { rear, radius } = rig.wheels;
  b.both('trim', b.box([0.035, 0.07, 0.42], [0.115, 0.345, -0.27], [-0.1, 0, 0], 0.012), LOOK.black);
  shock(b, [0, 0.4, -0.13], [0, 0.68, -0.05], 0.036, LOOK.red);
  b.add('trim', b.drum(0.014, 0.27, [0, radius, rear], 'x', 10), LOOK.steel);
  b.add('trim', turned(b, [[-0.002, 0.07], [0.002, 0.07], [0.002, 0.1], [-0.002, 0.1], [-0.002, 0.07]], 28).translate(0.092, radius, rear), LOOK.steel);
  for (const y of [0.098, -0.098]) b.add('trim', b.tube([[0.092, radius + y, rear], [0.092, 0.37 + y * 0.4, 0.0]], 0.007, 4), LOOK.iron);
  brakeDisc(b, -0.088, radius, rear, 0.115);
  mudguard(b, 'trim', DARK, { y: radius, z: rear, r: radius + 0.028, width: 0.078, from: -0.75, to: 0.75 });
  for (const s of [-1, 1]) {
    b.add('trim', b.tube([[s * 0.1, 0.33, -0.1], [s * 0.225, 0.33, -0.1]], 0.012, 8), LOOK.rubber);
    b.add('trim', b.tube([[s * 0.12, 0.46, -0.4], [s * 0.21, 0.46, -0.41]], 0.01, 8), LOOK.rubber);
    b.add('trim', b.tube([[s * 0.13, 0.33, -0.08], [s * 0.14, 0.31, 0.06], [s * 0.18, 0.315, 0.08]], 0.007, 6), LOOK.steel);
  }
}

function buildTank(b) {
  b.add('paint', loft(b, 'z', [[-0.07, 0, 0.82, 0.075, 0.035, 2.6], [0, 0, 0.85, 0.1, 0.065, 2.8], [0.12, 0, 0.872, 0.128, 0.1, 3], [0.27, 0, 0.888, 0.146, 0.116, 3.2], [0.4, 0, 0.89, 0.142, 0.112, 3.2], [0.5, 0, 0.885, 0.12, 0.085, 3], [0.56, 0, 0.88, 0.07, 0.05, 2.6]], { around: 48, along: 6 }));
  // Shoulders: creased panels that stand out from the tank and reach forward past the fork.
  const shoulder = sheet([
    [[0.146, 0.895, 0.75], [0.162, 0.86, 0.785], [0.15, 0.77, 0.7]],
    [[0.139, 0.96, 0.6], [0.208, 0.89, 0.62], [0.17, 0.68, 0.575]],
    [[0.128, 0.986, 0.4], [0.222, 0.895, 0.4], [0.172, 0.655, 0.45]],
    [[0.12, 0.965, 0.2], [0.182, 0.88, 0.19], [0.14, 0.745, 0.22]],
    [[0.092, 0.9, 0.0], [0.135, 0.835, -0.02], [0.115, 0.745, 0.02]],
  ]);
  b.both('paint', panels(b, shoulder, [0, 4], [0, 2], { along: 5 }));
  b.both('trim', inlay(b, shoulder, [[0.25, 1.4], [2.2, 1.5], [1.7, 2], [0.1, 2]], 0.004), DARK);
  b.both('trim', inlay(b, shoulder, [[0.3, 1.27], [2.5, 1.35], [2.4, 1.42], [0.3, 1.37]], 0.004), LOOK.alloy);
  markOn(b, 'bigName', shoulder, [[1.2, 0.95], [2.75, 0.95], [2.7, 0.42], [1.2, 0.5]]);
  // Console down the middle: the small screen, then the filler cap.
  b.add('trim', loft(b, 'z', [[0.16, 0, 0.972, 0.03, 0.012, 3], [0.26, 0, 0.99, 0.05, 0.016, 3], [0.38, 0, 0.994, 0.062, 0.016, 3], [0.5, 0, 0.966, 0.06, 0.016, 3], [0.54, 0, 0.945, 0.04, 0.012, 3]], { around: 24, along: 4 }), DARK);
  b.add('trim', six(0.062, 0.028, 0.012, 0.003).translate(0, 0, -0.002).applyMatrix4(TANK), LOOK.gloss);
  const cap = facing([0, 1.0085, 0.315], [0, 1, -0.1], V(0, 0, 1));
  b.add('trim', b.drum(0.034, 0.009, [0, 0, 0], 'z', 36, 0.94).applyMatrix4(cap), LOOK.black);
  b.add('trim', b.drum(0.027, 0.005, [0, 0, 0.005], 'z', 32, 0.93).applyMatrix4(cap), LOOK.alloy);
  b.add('trim', b.box([0.011, 0.02, 0.003], [0, -0.01, 0.0078], [0, 0, 0], 0.001).applyMatrix4(cap), LOOK.black);
}

function buildEngine(b) {
  const beam = (points, r, look) => b.both('trim', b.tube(points, r, 10), look);
  beam([[0.05, 0.88, 0.56], [0.12, 0.72, 0.34], [0.135, 0.62, 0.05], [0.12, 0.42, -0.08]], 0.027, tint(LOOK.alloy, 0x84888b)); // perimeter frame
  beam([[0.06, 0.8, 0.54], [0.085, 0.5, 0.42], [0.09, 0.3, 0.36]], 0.017, LOOK.black);
  const block = tint(LOOK.cast, 0x44474a);
  b.add('trim', b.box([0.24, 0.23, 0.36], [0, 0.4, 0.12], [0, 0, 0], 0.05), block);
  b.add('trim', b.drum(0.1, 0.035, [-0.132, 0.41, 0.06], 'x', 32, 0.9), block);
  b.add('trim', b.drum(0.072, 0.012, [-0.15, 0.41, 0.06], 'x', 28, 0.94), LOOK.alloy);
  b.add('trim', b.drum(0.085, 0.035, [0.132, 0.4, 0.17], 'x', 30, 0.9), block);
  b.add('trim', b.drum(0.058, 0.012, [0.15, 0.4, 0.17], 'x', 24, 0.94), LOOK.alloy);
  for (let i = 0; i < 6; i++) b.add('trim', b.box([0.17 - (i % 2) * 0.012, 0.018, 0.17], [0, 0.52 + i * 0.018, 0.2 + i * 0.004], [0.24, 0, 0], 0.003), i % 2 ? LOOK.iron : block); // one big cylinder
  b.add('trim', b.box([0.19, 0.09, 0.19], [0, 0.665, 0.23], [0.24, 0, 0], 0.025), LOOK.alloy);
  // Radiator between the tank and the belly pan, boxed in by a shroud that hangs from the tank's shoulders.
  b.add('trim', b.box([0.27, 0.29, 0.035], [0, 0.575, 0.505], [0.2, 0, 0], 0.008), LOOK.iron);
  for (let i = 0; i < 9; i++) b.add('trim', b.box([0.25, 0.004, 0.006], [0, 0.46 + i * 0.029, 0.501 + i * 0.0058], [0.2, 0, 0], 0.001), LOOK.gap);
  const shroud = sheet([
    [[0.15, 0.8, 0.7], [0.2, 0.79, 0.61], [0.165, 0.77, 0.36]],
    [[0.148, 0.67, 0.625], [0.208, 0.66, 0.53], [0.165, 0.65, 0.335]],
    [[0.138, 0.53, 0.55], [0.188, 0.525, 0.475], [0.158, 0.52, 0.36]],
    [[0.12, 0.39, 0.47], [0.142, 0.385, 0.44], [0.135, 0.38, 0.4]],
  ]);
  b.both('trim', panels(b, shroud, [0, 3], [0, 2], { along: 6 }), DARK);
  b.both('paint', inlay(b, shroud, [[0.6, 1.05], [0.85, 1.75], [2.3, 1.45], [2.6, 1.02]], 0.004));
  b.both('trim', inlay(b, shroud, [[1.0, 0.2], [1.0, 0.75], [2.3, 0.7], [2.2, 0.2]], 0.003), LOOK.gap); // intake
  // Headstock cover between the tank and the fork.
  b.add('trim', loft(b, 'z', [[0.36, 0, 0.79, 0.1, 0.08, 3.4], [0.5, 0, 0.8, 0.11, 0.09, 3.4], [0.62, 0, 0.82, 0.07, 0.09, 3], [0.68, 0, 0.84, 0.045, 0.075, 3]], { around: 20, along: 4 }), DARK);
  // Air box and throttle body behind the cylinder.
  b.add('trim', b.box([0.19, 0.17, 0.2], [0, 0.63, -0.02], [0, 0, 0], 0.035), DARK);
  b.add('trim', b.tube([[0, 0.66, 0.15], [0, 0.64, 0.04]], 0.032, 14), LOOK.black);
  const belly = sheet([[[0, 0.3, 0.46], [0.09, 0.32, 0.44], [0.12, 0.4, 0.42]], [[0, 0.2, 0.3], [0.1, 0.21, 0.3], [0.142, 0.33, 0.28]], [[0, 0.19, 0.0], [0.09, 0.2, 0.0], [0.13, 0.28, -0.02]]]);
  b.both('trim', panels(b, belly, [0, 2], [0, 1]), DARK);
  b.both('paint', panels(b, belly, [0, 2], [1, 2]));

  b.add('trim', b.tube([[-0.03, 0.65, 0.33], [-0.045, 0.56, 0.42], [-0.07, 0.38, 0.43], [-0.12, 0.26, 0.3], [-0.15, 0.25, 0.05], [-0.16, 0.29, -0.12]], 0.022, 14), LOOK.steel);
  // Short fat muffler; two outlets, one over the other.
  const can = (g) => g.rotateX(0.3).translate(-0.178, 0.25, 0);
  b.add('trim', can(loft(b, 'z', [[-0.47, 0, 0, 0.042, 0.068, 3], [-0.45, 0, 0, 0.05, 0.08, 3], [-0.28, 0, 0, 0.052, 0.082, 3], [-0.16, 0, 0, 0.04, 0.055, 3], [-0.08, 0, 0.01, 0.024, 0.024, 2]], { around: 32, along: 4 })), tint(LOOK.black, 0x2a2b2d));
  b.add('trim', can(b.box([0.01, 0.1, 0.16], [-0.05, 0.0, -0.33], [0, 0, 0], 0.004)), LOOK.alloy);
  for (const y of [0.034, -0.034]) {
    b.add('trim', can(turned(b, [[-0.5, 0.02], [-0.503, 0.024], [-0.5, 0.028], [-0.44, 0.028]], 20).rotateY(-Math.PI / 2).translate(0, y, 0)), LOOK.chrome);
    b.add('trim', can(b.drum(0.021, 0.004, [0, y, -0.478], 'z', 18)), LOOK.gap);
  }
}
