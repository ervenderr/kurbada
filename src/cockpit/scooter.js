// Honda Click125: V-shaped front apron with slim twin lamps low on it, a painted cowl round the bar with a dark screen,
// a flat raised floor and a muffler that kicks up on the right. Sizes from the published length, width and wheelbase;
// the lines of the body are estimates.
import * as THREE from 'three';
import { CLEAR, LOOK, addControls, addFork, addMirrors, brakeDisc, facing, hose, inlay, loft, mark, mudguard, panels, patch, plate, plateHolder, sheet, shock, steps, tint, turned } from './parts.js';

const DARK = tint(LOOK.plastic, 0x1d1e20);
const METER = facing([0, 1.093, 0.478], [0, 0.8, -0.6]);
export const instruments = [{ frame: METER, size: [0.14, 0.0788] }];

export function build(kit, rig, eye) {
  const { steer: b, body } = kit;
  addControls(kit, rig, { clutch: false });
  buildCowl(b);
  addMirrors(b, rig, eye, [[0.15, 1.028, 0.455], [0.166, 1.075, 0.462], [0.262, 1.142, 0.49]]);
  hose(b, [[-0.17, 0.995, 0.45], [-0.13, 0.95, 0.5], [-0.05, 0.86, 0.5]], 0.0045);
  hose(b, [[0.17, 0.995, 0.45], [0.13, 0.95, 0.5], [0.05, 0.86, 0.5]], 0.0045);

  addFork(b, rig, { spread: 0.068, top: 0.52, r: 0.0135 });
  b.add('trim', b.tube([[0, 0.96, 0.51], [0, 0.5, 0.735]], 0.02, 12), LOOK.black);
  b.add('trim', b.box([0.175, 0.035, 0.05], [0, 0.505, 0.735], [-0.46, 0, 0], 0.01), LOOK.black);
  const { front, radius } = rig.wheels;
  mudguard(b, 'paint', undefined, { y: radius, z: front, r: radius + 0.03, width: 0.056, from: -0.95, to: 0.95, drop: 0.045 });
  mudguard(b, 'trim', DARK, { y: radius, z: front, r: radius + 0.026, width: 0.05, from: -1.75, to: -0.9, drop: 0.03 });
  for (const s of [-1, 1]) b.add('trim', b.box([0.01, 0.12, 0.06], [s * 0.06, radius + 0.17, front - 0.05], [-0.46, 0, 0], 0.004), DARK);
  brakeDisc(b, 0.05, radius, front, 0.095);
  buildBody(body, rig);
}

function buildCowl(b) {
  // Painted shell in front with a pointed nose, dark plastic towards the rider.
  const front = sheet([
    [[0, 1.075, 0.53], [0, 1.045, 0.625], [0, 0.965, 0.585]],
    [[0.075, 1.068, 0.505], [0.08, 1.036, 0.59], [0.07, 0.962, 0.56]],
    [[0.128, 1.046, 0.47], [0.136, 1.02, 0.53], [0.125, 0.968, 0.515]],
    [[0.163, 1.016, 0.445], [0.166, 1.003, 0.465], [0.162, 0.982, 0.455]],
  ]);
  b.both('paint', panels(b, front, [0, 3], [0, 2], { along: 5 }));
  b.both('trim', inlay(b, front, [[0, 0.25], [1.5, 0.45], [1.0, 1.0], [0, 1.45]]), LOOK.gloss); // dark badge panel on the nose
  const back = sheet([
    [[0, 1.075, 0.53], [0, 1.055, 0.445], [0, 1.0, 0.425], [0, 0.965, 0.585]],
    [[0.075, 1.068, 0.505], [0.08, 1.045, 0.432], [0.08, 0.995, 0.418], [0.07, 0.962, 0.56]],
    [[0.128, 1.046, 0.47], [0.13, 1.025, 0.42], [0.13, 0.987, 0.41], [0.125, 0.968, 0.515]],
    [[0.163, 1.016, 0.445], [0.166, 1.006, 0.408], [0.166, 0.982, 0.402], [0.162, 0.982, 0.455]],
  ]);
  b.both('trim', panels(b, back, [0, 3], [0, 3], { along: 5 }), DARK);
  b.both('paint', inlay(b, back, [[0.95, 0.05], [2.85, 0.05], [2.75, 0.8], [1.2, 0.9]]));

  // Six-sided meter: wide at the top, with a glossy rim and a short dark visor.
  const six = (w, h) => [[-w * 0.86, h], [w * 0.86, h], [w, h * 0.35], [w * 0.7, -h], [-w * 0.7, -h], [-w, h * 0.35]].reverse();
  const put = (g) => g.applyMatrix4(METER);
  b.add('trim', put(plate(six(0.108, 0.06), 0.05, 0.006).translate(0, 0, -0.027)), DARK);
  b.add('trim', put(plate(six(0.1, 0.053), 0.006, 0.002).translate(0, 0, 0.0014)), LOOK.gloss);
  [LOOK.amber, tint(LOOK.amber, 0x12408f), LOOK.amber].forEach((look, i) => b.add('trim', put(b.drum(0.0026, 0.0012, [(i - 1) * 0.024, 0.0455, 0.0046], 'z', 12)), look));
  const visor = (u, v) => [u * (0.092 - 0.02 * v), 0.056 + v * 0.006 - u * u * 0.004, 0.004 + v * 0.026 * (1 - 0.5 * u * u)];
  b.add('trim', put(patch(visor, steps(-1, 1, b.n(16)), steps(0, 1, b.n(4)))), LOOK.gloss);
  mark(b, 'tyre', 0.05, facing([0, 1.024, 0.4315], [0, 0.35, -1]));
}

function buildBody(b, rig) {
  buildApron(b);
  // Raised floor with rubber strips over painted-edged sills.
  b.add('trim', b.box([0.33, 0.035, 0.42], [0, 0.315, 0.29], [0, 0, 0], 0.012), DARK);
  for (let i = -3; i <= 3; i++) if (i) b.add('trim', b.box([0.016, 0.006, 0.3], [i * 0.04, 0.335, 0.29], [0, 0, 0], 0.0025), LOOK.rubber);
  const sill = sheet([
    [[0.155, 0.345, 0.47], [0.17, 0.3, 0.48], [0.11, 0.2, 0.46]],
    [[0.165, 0.33, 0.25], [0.178, 0.29, 0.25], [0.12, 0.19, 0.25]],
    [[0.15, 0.36, 0.05], [0.168, 0.31, 0.04], [0.12, 0.2, 0.02]],
    [[0.14, 0.44, -0.1], [0.15, 0.36, -0.1], [0.11, 0.24, -0.1]],
  ]);
  b.both('trim', panels(b, sill, [0, 3], [0, 2]), DARK);

  // Tail: a dark pedestal under a painted wedge that sweeps up to a point.
  b.add('trim', loft(b, 'y', [[0.3, 0, 0.0, 0.13, 0.08, 4], [0.5, 0, 0.01, 0.12, 0.08, 4], [0.72, 0, 0.0, 0.1, 0.09, 4]], { around: 24, along: 3 }), DARK);
  b.add('trim', loft(b, 'z', [[-0.76, 0, 0.8, 0.03, 0.02, 3], [-0.5, 0, 0.72, 0.09, 0.05, 3], [-0.2, 0, 0.62, 0.12, 0.09, 3], [0, 0, 0.6, 0.1, 0.09, 3]], { around: 20, along: 3 }), DARK);
  const side = sheet([
    [[0.09, 0.715, 0.09], [0.112, 0.62, 0.125], [0.1, 0.42, 0.1]],
    [[0.122, 0.72, -0.05], [0.158, 0.64, -0.02], [0.145, 0.44, 0.03]],
    [[0.138, 0.735, -0.22], [0.176, 0.675, -0.2], [0.155, 0.53, -0.14]],
    [[0.132, 0.765, -0.4], [0.165, 0.72, -0.4], [0.125, 0.625, -0.36]],
    [[0.1, 0.81, -0.6], [0.124, 0.775, -0.61], [0.085, 0.715, -0.57]],
    [[0.045, 0.852, -0.78], [0.056, 0.832, -0.8], [0.035, 0.8, -0.755]],
  ]);
  b.both('paint', panels(b, side, [0, 5], [0, 2], { along: 4 }));
  b.both('trim', inlay(b, side, [[0.05, 1.45], [2.6, 1.5], [1.7, 2], [0, 2]], 0.004), DARK);
  b.both('trim', inlay(b, side, [[1.9, 1.12], [4.6, 1.1], [4.4, 1.3], [2.1, 1.3]], 0.003), LOOK.gloss);
  const seen = facing([0.171, 0.695, -0.13], [1, 0.42, 0.06], new THREE.Vector3(0, 1, -0.12));
  mark(b, 'click', 0.15, seen);
  mark(b, 'click', 0.15, facing([-0.171, 0.695, -0.13], [-1, 0.42, 0.06], new THREE.Vector3(0, 1, -0.12)));

  // Two-level seat, split grab rails, a wide V tail lamp and the long rear guard.
  b.add('trim', loft(b, 'z', [[-0.73, 0, 0.862, 0.05, 0.014, 3], [-0.62, 0, 0.838, 0.108, 0.034, 3], [-0.44, 0, 0.803, 0.132, 0.045, 3], [-0.36, 0, 0.765, 0.138, 0.046, 3], [-0.18, 0, 0.731, 0.138, 0.04, 3], [0.02, 0, 0.73, 0.108, 0.035, 3], [0.1, 0, 0.722, 0.06, 0.018, 3]], { around: 32, along: 5 }), LOOK.seat);
  b.both('trim', b.tube([[0.125, 0.79, -0.46], [0.142, 0.835, -0.56], [0.12, 0.872, -0.7], [0.055, 0.882, -0.77]], 0.012, 10), LOOK.black);
  const lamp = sheet([
    [[0, 0.846, -0.822], [0, 0.812, -0.815]],
    [[0.04, 0.852, -0.808], [0.036, 0.826, -0.802]],
    [[0.088, 0.846, -0.71], [0.086, 0.822, -0.705]],
  ]);
  b.both('trim', panels(b, lamp, [0, 1.5], [0, 1], { along: 5 }), { ...LOOK.tail, glow: 1 });
  b.both('trim', panels(b, lamp, [1.5, 2], [0, 1], { along: 5, lift: 0.002 }), LOOK.amber);
  b.add('trim', patch((u, v) => [v * (0.055 - 0.015 * u), 0.8 - u * 0.34, -0.74 - u * 0.12 + 0.02 * v * v], steps(0, 1, b.n(6)), steps(-1, 1, 4)), DARK);
  plateHolder(b, 0.6, -0.835, 0.19);

  // Swinging engine: belt case and air box on the left, radiator and muffler on the right.
  const { rear, radius } = rig.wheels;
  b.add('trim', loft(b, 'z', [[-0.5, 0.115, 0.265, 0.035, 0.062, 3.4], [-0.42, 0.12, 0.265, 0.042, 0.085, 3.4], [-0.2, 0.12, 0.28, 0.042, 0.07, 3.4], [-0.02, 0.12, 0.295, 0.042, 0.088, 3.4], [0.06, 0.115, 0.295, 0.03, 0.06, 3.4]], { around: 28, along: 4 }), tint(LOOK.cast, 0x55585a));
  b.add('trim', b.box([0.09, 0.12, 0.26], [0.12, 0.42, -0.36], [0.12, 0, 0], 0.03), DARK);
  b.add('trim', b.box([0.16, 0.16, 0.22], [0, 0.33, -0.04], [0, 0, 0], 0.04), LOOK.cast);
  b.add('trim', b.box([0.05, 0.16, 0.16], [-0.12, 0.31, -0.03], [0, 0, 0], 0.03), DARK);
  for (let i = 0; i < 5; i++) b.add('trim', b.box([0.006, 0.006, 0.11], [-0.147, 0.265 + i * 0.022, -0.03], [0, 0, 0], 0.002), LOOK.steel);
  b.add('trim', b.tube([[-0.06, 0.24, 0.0], [-0.12, 0.2, -0.08], [-0.145, 0.24, -0.2]], 0.015, 10), LOOK.steel);
  const muffler = (g) => g.rotateY(-Math.PI / 2).rotateX(0.27).translate(-0.155, 0.185, 0);
  b.add('trim', muffler(turned(b, [[-0.66, 0.018], [-0.665, 0.03], [-0.65, 0.05], [-0.6, 0.056], [-0.32, 0.056], [-0.22, 0.034], [-0.18, 0.016]], 24)), LOOK.black);
  b.add('trim', b.box([0.012, 0.075, 0.26], [-0.21, 0.325, -0.46], [0.27, 0, 0], 0.005), LOOK.alloy);
  shock(b, [0.115, 0.32, rear - 0.05], [0.115, 0.66, rear + 0.03], 0.026, LOOK.red);
  b.add('trim', b.tube([[-0.09, 0.3, -0.05], [-0.09, radius, rear]], 0.018, 8), LOOK.black);
  b.add('trim', b.drum(0.012, 0.22, [0, radius, rear], 'x', 10), LOOK.steel);
  mudguard(b, 'trim', DARK, { y: radius, z: rear, r: 0.285, width: 0.055, from: -1.2, to: 0.3 });
}

function buildApron(b) {
  // Stations run from under the bar to the floor; corners from the centre line round to the leg shield's edge.
  const apron = sheet([
    [[0, 0.945, 0.585], [0.07, 0.95, 0.57], [0.13, 0.955, 0.525], [0.15, 0.95, 0.475]],
    [[0, 0.815, 0.665], [0.09, 0.84, 0.63], [0.185, 0.875, 0.545], [0.205, 0.87, 0.465]],
    [[0, 0.69, 0.71], [0.09, 0.735, 0.668], [0.218, 0.79, 0.555], [0.232, 0.78, 0.462]],
    [[0, 0.585, 0.7], [0.078, 0.62, 0.665], [0.2, 0.66, 0.565], [0.218, 0.65, 0.465]],
    [[0, 0.5, 0.655], [0.055, 0.5, 0.64], [0.155, 0.49, 0.565], [0.182, 0.48, 0.468]],
    [[0, 0.43, 0.615], [0.045, 0.41, 0.605], [0.12, 0.35, 0.555], [0.155, 0.335, 0.46]],
  ]);
  b.both('paint', panels(b, apron, [0, 2.45], [0, 3], { along: 7 }));
  b.both('trim', panels(b, apron, [2.45, 5], [0, 2], { along: 6 }), DARK);
  b.both('paint', panels(b, apron, [2.45, 5], [2, 3], { along: 6 }));
  // The twin lamps slant up and out along the lower edge of the paint, each under a thin light line.
  b.both('trim', inlay(b, apron, [[2.72, 0.06], [2.0, 1.86], [2.52, 1.9], [3.35, 0.1]], 0.003), LOOK.gloss);
  b.both('trim', inlay(b, apron, [[2.9, 0.16], [2.22, 1.62], [2.44, 1.66], [3.2, 0.2]], 0.006), LOOK.headlamp);
  b.both('trim', inlay(b, apron, [[1.75, 1.3], [1.35, 2.0], [1.52, 2.0], [1.95, 1.3]], 0.004), LOOK.amber);
  b.both('trim', inlay(b, apron, [[0.35, 0.0], [0.55, 0.55], [1.55, 0.3], [1.75, 0.0]], 0.003), DARK); // slim centre strip
  // Dark inside: a pocket on the left, the key on the right and a bag hook between.
  const inner = sheet([
    [[0, 0.945, 0.585], [0.13, 0.955, 0.525], [0.15, 0.95, 0.475]],
    [[0, 0.965, 0.495], [0.12, 0.96, 0.48], [0.158, 0.93, 0.47]],
    [[0, 0.83, 0.462], [0.15, 0.84, 0.446], [0.205, 0.87, 0.465]],
    [[0, 0.7, 0.468], [0.17, 0.73, 0.446], [0.232, 0.78, 0.462]],
    [[0, 0.55, 0.468], [0.16, 0.58, 0.446], [0.218, 0.65, 0.465]],
    [[0, 0.33, 0.452], [0.12, 0.33, 0.446], [0.155, 0.335, 0.46]],
  ]);
  b.both('trim', panels(b, inner, [0, 5], [0, 2], { along: 5 }), DARK);
  b.add('trim', inlay(b, inner, [[1.35, 0.3], [1.35, 1.0], [2.5, 1.0], [2.5, 0.25]], 0.004), LOOK.rubber);
  b.add('trim', inlay(b, inner, [[1.35, 0.3], [1.35, 1.0], [1.5, 1.0], [1.5, 0.29]], 0.009), LOOK.smooth);
  const key = facing([-0.085, 0.885, 0.462], [0, 0.35, -1]);
  b.add('trim', b.drum(0.022, 0.012, [0, 0, 0.004], 'z', 28, 0.92).applyMatrix4(key), LOOK.black);
  b.add('trim', b.drum(0.0145, 0.012, [0, 0, 0.012], 'z', 24, 0.9).applyMatrix4(key), LOOK.smooth);
  b.add('trim', b.box([0.005, 0.026, 0.008], [0, 0, 0.02], [0, 0, 0], 0.002).applyMatrix4(key), LOOK.steel);
  b.add('trim', b.tube([[0, 0.76, 0.468], [0, 0.752, 0.44], [0, 0.77, 0.43]], 0.0055, 8), LOOK.black);
}
