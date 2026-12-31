// "Lawin Twin 450": an upright roadster with round clocks, a wide bar and a long steel tank.
import * as THREE from 'three';
import { DIALS } from './gauges.js';
import { CLEAR, LOOK, V, addControls, addFork, addMirrors, bolt, brakeDisc, facing, hose, loft, mark, mudguard, patch, plate, steps, tint, turned } from './parts.js';

const CREAM = { color: 0xd9cfb4, rough: 0.16, metal: 0 };
const CLOCK = { r: 0.047, x: 0.056, y: 1.093, z: 0.665, tilt: 0.82 };
const NORMAL = [0, Math.sin(CLOCK.tilt), -Math.cos(CLOCK.tilt)];

// Where the instruments sit: frames that face the rider.
export const instruments = {
  dials: [{ frame: facing([CLOCK.x, CLOCK.y, CLOCK.z], NORMAL), r: CLOCK.r, ...DIALS.speed, value: (bike) => bike.speed * 3.6 }, { frame: facing([-CLOCK.x, CLOCK.y, CLOCK.z], NORMAL), r: CLOCK.r, ...DIALS.rpm, value: (bike) => bike.rpm / 1000 }],
  screen: { frame: facing([0, CLOCK.y - 0.033, CLOCK.z - 0.0335], NORMAL), size: [0.03, 0.0386] },
};

export function build(kit, rig, eye) {
  const { steer: b, body } = kit;
  const clampAt = V(0, 1.0, 0.597);
  addControls(kit, rig, { barRadius: 0.0135, bar: [[0, 1.052, 0.578], [0.07, 1.052, 0.578], [0.14, 1.058, 0.57]] });

  // Top clamp: a machined plate square to the steering axis, with fork caps, stem nut and risers.
  const axis = [0, Math.cos(rig.steer.rake), -Math.sin(rig.steer.rake)];
  const top = facing(clampAt.toArray(), axis);
  const place = (g) => g.applyMatrix4(top);
  const half = [[0, 0.046], [0.05, 0.05], [0.085, 0.072], [0.112, 0.07], [0.136, 0.046], [0.134, 0.022], [0.112, 0.004], [0.07, -0.02], [0.045, -0.036], [0, -0.038]];
  b.add('trim', place(plate([...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y])], 0.026, 0.004)), LOOK.alloy);
  for (const s of [-1, 1]) {
    b.add('trim', place(b.drum(0.026, 0.012, [s * 0.105, 0.04, 0.016], 'z', 32, 0.94)), LOOK.gold);
    b.add('trim', place(b.drum(0.013, 0.007, [s * 0.105, 0.04, 0.024], 'z', 6)), LOOK.gold);
    b.add('trim', place(b.drum(0.004, 0.008, [s * 0.105, 0.04, 0.0275], 'z', 10)), LOOK.steel);
    bolt(b, new THREE.Matrix4().multiplyMatrices(top, new THREE.Matrix4().setPosition(s * 0.132, 0.03, 0.013)), 0.005);
    // Risers.
    b.add('trim', b.box([0.034, 0.05, 0.04], [s * 0.045, 1.03, 0.58], [0, 0, 0], 0.006), LOOK.black);
    b.add('trim', b.box([0.034, 0.014, 0.046], [s * 0.045, 1.069, 0.578], [0, 0, 0], 0.005), LOOK.alloy);
    for (const dz of [-0.016, 0.016]) bolt(b, new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(s * 0.045, 1.0755, 0.578 + dz), 0.0052);
  }
  b.add('trim', place(b.drum(0.021, 0.013, [0, -0.004, 0.018], 'z', 6)), LOOK.steel);
  b.add('trim', place(b.drum(0.011, 0.005, [0, -0.004, 0.026], 'z', 24)), LOOK.gap);

  // Clocks: rubber-mounted cups with chrome rims on one bracket.
  for (const { frame, r } of instruments.dials) {
    const cup = turned(b, [[-0.062, 0.001], [-0.0618, r * 0.62], [-0.052, r * 0.86], [-0.03, r * 1.04], [0.004, r * 1.09]], 40).rotateY(-Math.PI / 2);
    b.add('trim', cup.applyMatrix4(frame), LOOK.smooth);
    b.add('trim', turned(b, [[0.0, r * 1.085], [0.004, r * 1.125], [0.0085, r * 1.12], [0.0105, r * 1.06], [0.0085, r * 1.005], [0.002, r * 0.995]], 48).rotateY(-Math.PI / 2).applyMatrix4(frame), LOOK.chrome);
    b.add('trim', b.drum(0.0075, 0.005, [0, 0, 0.0055], 'z', 20).applyMatrix4(frame), LOOK.gloss);
    b.add('glass', new THREE.CircleGeometry(r * 1.01, b.n(32)).translate(0, 0, 0.0088).applyMatrix4(frame), CLEAR.lens);
  }
  const { frame, size } = instruments.screen;
  b.add('trim', b.box([size[0] + 0.012, size[1] + 0.03, 0.016], [0, 0.007, -0.0092], [0, 0, 0], 0.005).applyMatrix4(frame), LOOK.plastic);
  [[-0.0115, LOOK.amber], [0, tint({ ...LOOK.amber, glow: 0.05 }, 0x0f5a2a)], [0.0115, tint(LOOK.amber, 0x123a86)]].forEach(([x, look]) => b.add('trim', b.drum(0.0032, 0.002, [x, size[1] / 2 + 0.0085, -0.0005], 'z', 14).applyMatrix4(frame), look));
  b.add('trim', b.box([0.13, 0.006, 0.03], clampAt.clone().add(V(0, 0.045, 0.045)).toArray(), [0.5, 0, 0], 0.002), LOOK.black);
  for (const s of [-1, 1]) b.add('trim', b.tube([[s * 0.04, 1.02, 0.625], [s * 0.05, 1.05, 0.66]], 0.006, 8), LOOK.black);

  // Headlight bowl on ears, and a small smoked screen.
  const lampRows = [[0.655, 0, 0.945, 0.02, 0.02, 2], [0.665, 0, 0.945, 0.05, 0.05, 2], [0.69, 0, 0.944, 0.077, 0.077, 2], [0.73, 0, 0.942, 0.092, 0.092, 2], [0.762, 0, 0.94, 0.096, 0.096, 2]];
  b.add('paint', loft(b, 'z', lampRows, { around: 44, along: 4 }));
  b.add('trim', turned(b, [[0.758, 0.096], [0.762, 0.1025], [0.774, 0.1025], [0.782, 0.095], [0.78, 0.09]], 44).rotateY(-Math.PI / 2).translate(0, 0.94, 0), LOOK.chrome);
  b.add('trim', new THREE.CircleGeometry(0.091, b.n(36)).translate(0, 0.94, 0.779), LOOK.headlamp);
  for (const s of [-1, 1]) {
    b.add('trim', b.box([0.008, 0.06, 0.09], [s * 0.102, 0.945, 0.69], [0.1, 0, 0], 0.003), LOOK.black);
    b.add('trim', b.drum(0.012, 0.012, [s * 0.104, 0.942, 0.73], 'x', 6), LOOK.steel);
    b.add('trim', b.tube([[s * 0.1, 0.9, 0.7], [s * 0.17, 0.9, 0.71]], 0.006, 8), LOOK.black);
    b.add('trim', loft(b, 'x', [[0.16, 0.71, 0.9, 0.017, 0.013], [0.18, 0.71, 0.9, 0.024, 0.019], [0.212, 0.71, 0.9, 0.022, 0.017], [0.22, 0.71, 0.9, 0.006, 0.005]], { along: 3, around: 18 }).scale(s, 1, 1), LOOK.amber);
  }
  const screen = (u, v) => [u * (0.125 - 0.03 * v ** 2), 1.018 + v * 0.125, 0.792 - v * 0.065 - u * u * 0.075];
  b.add('glass', patch(screen, steps(-1, 1, b.n(18)), steps(0, 1, b.n(8)), { from: [0, 1.05, 0.4] }), CLEAR.smoke);
  b.add('trim', b.tube(steps(-1, 1, 14).map((u) => screen(u, 1)), 0.0026, 6), LOOK.rubber);
  for (const s of [-0.62, 0.62]) bolt(b, facing(screen(s, 0.12), [0, 0.45, -1]), 0.005, LOOK.black);

  addMirrors(b, rig, eye, [[0.248, 1.09, 0.505], [0.262, 1.125, 0.525], [0.315, 1.18, 0.56]], LOOK.chrome);
  // Cables and the brake hose sweep forward of the clocks and down.
  hose(b, [[0.215, 1.075, 0.53], [0.15, 1.1, 0.64], [0.085, 1.06, 0.705], [0.07, 0.95, 0.64], [0.06, 0.8, 0.52]], 0.0036);
  hose(b, [[-0.25, 1.075, 0.49], [-0.17, 1.1, 0.625], [-0.11, 1.05, 0.7], [-0.085, 0.95, 0.65], [-0.05, 0.8, 0.53]], 0.0033);
  hose(b, [[-0.25, 1.065, 0.485], [-0.18, 1.085, 0.61], [-0.12, 1.03, 0.685], [-0.09, 0.94, 0.64], [-0.055, 0.8, 0.52]], 0.0033);
  hose(b, [[-0.2, 1.09, 0.545], [-0.14, 1.1, 0.65], [-0.12, 1.0, 0.71], [-0.135, 0.8, 0.77], [-0.12, 0.5, 0.93]], 0.0042);
  hose(b, [[-0.24, 1.05, 0.5], [-0.15, 1.035, 0.565], [-0.09, 1.0, 0.63], [-0.03, 0.93, 0.62]], 0.0048);
  hose(b, [[0.24, 1.05, 0.5], [0.15, 1.035, 0.565], [0.09, 1.0, 0.63], [0.03, 0.93, 0.62]], 0.0048);

  addFork(b, rig, { spread: 0.105, top: 0.995, upsideDown: false, tube: LOOK.chrome, leg: LOOK.black, r: 0.0205 });
  b.add('trim', b.box([0.25, 0.035, 0.07], [0, 0.8, 0.71], [-0.43, 0, 0], 0.012), LOOK.black);
  mudguard(b, 'paint', undefined, { y: 0.315, z: 1.0, r: 0.352, width: 0.066, from: -0.75, to: 0.5 });
  brakeDisc(b, 0.075, 0.315, 1.0, 0.15);

  buildBody(body, rig);
}

function buildBody(b, rig) {
  const tank = [[-0.07, 0, 0.845, 0.085, 0.045, 2.6], [0.0, 0, 0.862, 0.108, 0.075, 2.6], [0.12, 0, 0.88, 0.137, 0.103, 2.7], [0.27, 0, 0.893, 0.158, 0.113, 2.8], [0.4, 0, 0.898, 0.15, 0.106, 2.8], [0.48, 0, 0.896, 0.118, 0.09, 2.6], [0.525, 0, 0.89, 0.07, 0.06, 2.4], [0.535, 0, 0.888, 0.03, 0.03, 2.2]];
  b.add('paint', loft(b, 'z', tank, { around: 56, along: 6 }));
  const over = tank.map(([z, x, y, w, h, n]) => [z, x, y, w + 0.0008, h + 0.0008, n]);
  for (const [p, q] of [[1.05, 1.24], [1.3, 1.335]]) b.both('trim', loft(b, 'z', over.slice(1, -1), { around: 8, along: 6, arc: [p, q] }), CREAM);
  b.both('trim', loft(b, 'z', over.slice(1, 5).map(([z, x, y, w, h, n]) => [z, x, y, w + 0.004, h, n]), { around: 14, along: 6, arc: [-0.45, 0.28] }), LOOK.rubber); // knee pads
  // Filler cap.
  const cap = facing([0, 1.0035, 0.3], [0, 1, -0.06], V(0, 0, 1));
  b.add('trim', b.drum(0.037, 0.008, [0, 0, 0], 'z', 40, 0.95).applyMatrix4(cap), LOOK.chrome);
  b.add('trim', b.drum(0.03, 0.006, [0, 0, 0.004], 'z', 36, 0.93).applyMatrix4(cap), LOOK.alloy);
  b.add('trim', b.box([0.012, 0.022, 0.003], [0, -0.012, 0.007], [0, 0, 0], 0.001).applyMatrix4(cap), LOOK.black);
  for (const s of [1, -1]) mark(b, 'lawin', 0.16, facing([s * 0.1605, 0.925, 0.3], [s, 0.12, 0.02]));

  // Seat, tail and side panels.
  b.add('trim', loft(b, 'z', [[-0.72, 0, 0.835, 0.05, 0.02, 2.8], [-0.66, 0, 0.835, 0.115, 0.042, 2.8], [-0.4, 0, 0.822, 0.135, 0.05, 2.8], [-0.2, 0, 0.8, 0.135, 0.05, 2.8], [-0.03, 0, 0.812, 0.105, 0.045, 2.6], [0.03, 0, 0.83, 0.075, 0.03, 2.4]], { around: 32, along: 5 }), LOOK.seat);
  b.add('paint', loft(b, 'z', [[-0.76, 0, 0.775, 0.05, 0.02, 2.4], [-0.68, 0, 0.768, 0.105, 0.036, 2.6], [-0.4, 0, 0.75, 0.115, 0.045, 2.6], [-0.1, 0, 0.74, 0.1, 0.05, 2.6]], { around: 28, along: 4 }));
  b.both('paint', loft(b, 'z', [[-0.3, 0.11, 0.665, 0.012, 0.06, 2.6], [-0.18, 0.118, 0.66, 0.018, 0.085, 2.6], [-0.03, 0.112, 0.66, 0.014, 0.075, 2.6]], { around: 20, along: 4 }));
  b.add('trim', b.box([0.13, 0.045, 0.03], [0, 0.755, -0.77], [0.2, 0, 0], 0.012), LOOK.tail);

  // Frame, engine and exhaust.
  const tube = (points, r, look = LOOK.black) => b.both('trim', b.tube(points, r, 10), look);
  tube([[0.03, 0.85, 0.54], [0.05, 0.62, 0.5], [0.09, 0.32, 0.4], [0.1, 0.27, 0.1], [0.1, 0.35, -0.08]], 0.015);
  tube([[0.03, 0.83, 0.5], [0.08, 0.77, 0.1], [0.1, 0.73, -0.15], [0.09, 0.75, -0.6]], 0.015);
  tube([[0.1, 0.35, -0.08], [0.1, 0.55, -0.12], [0.1, 0.73, -0.15]], 0.016);
  const { rear, radius } = rig.wheels;
  tube([[0.09, 0.39, -0.06], [0.115, 0.34, rear + 0.12], [0.115, radius, rear - 0.03]], 0.021);
  tube([[0.125, 0.38, rear + 0.04], [0.125, 0.74, rear - 0.03]], 0.012, LOOK.chrome);
  b.both('trim', turned(b, steps(0, 1, 28).map((t, i) => [0.42 + t * 0.26, i % 2 ? 0.027 : 0.021]), 14).rotateZ(Math.PI / 2).translate(0.125, 0, rear), LOOK.steel);
  b.add('trim', b.box([0.26, 0.2, 0.34], [0, 0.41, 0.12], [0, 0, 0], 0.05), LOOK.cast);
  b.both('trim', b.drum(0.092, 0.03, [0.14, 0.4, 0.19], 'x', 30, 0.9), LOOK.alloy);
  b.both('trim', b.drum(0.07, 0.03, [0.137, 0.42, 0.02], 'x', 26, 0.9), LOOK.alloy);
  for (let i = 0; i < 8; i++) b.add('trim', b.box([0.27 - (i % 2) * 0.012, 0.011, 0.17], [0, 0.51 + i * 0.021, 0.205], [0.16, 0, 0], 0.003), i % 2 ? LOOK.iron : LOOK.cast);
  b.add('trim', b.box([0.24, 0.07, 0.17], [0, 0.71, 0.235], [0.16, 0, 0], 0.025), LOOK.alloy);
  b.add('trim', b.box([0.24, 0.2, 0.035], [0, 0.56, 0.455], [0.12, 0, 0], 0.008), LOOK.iron);
  tube([[0.06, 0.66, 0.3], [0.075, 0.6, 0.4], [0.085, 0.38, 0.4], [0.12, 0.25, 0.25], [0.15, 0.25, -0.05], [0.16, 0.29, -0.2]], 0.019, LOOK.chrome);
  b.both('trim', turned(b, [[-0.72, 0.02], [-0.718, 0.036], [-0.7, 0.042], [-0.3, 0.042], [-0.2, 0.024], [-0.15, 0.02]], 24).rotateY(-Math.PI / 2).rotateX(0.12).translate(0.165, 0.255, 0), LOOK.chrome);
  mudguard(b, 'trim', LOOK.plastic, { y: radius, z: rear, r: 0.355, width: 0.08, from: -1.6, to: 0.35 });
  tube([[0.12, 0.35, -0.1], [0.2, 0.345, -0.1]], 0.012, LOOK.rubber);
  tube([[0.12, 0.47, -0.36], [0.2, 0.47, -0.36]], 0.01, LOOK.rubber);
  b.add('trim', b.box([0.014, 0.05, 0.42], [-0.128, 0.36, -0.2], [0.05, 0, 0], 0.004), LOOK.black);
  brakeDisc(b, -0.09, radius, rear, 0.115);
  b.add('trim', b.box([0.2, 0.13, 0.004], [0, 0.6, -0.8], [0.35, 0, 0], 0.002), { color: 0xd8d8d2, rough: 0.5 });
}
