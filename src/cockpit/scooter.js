// "Simoy 125": a round-faced scooter with a flat floor, a leg shield with a glovebox, and no clutch.
import * as THREE from 'three';
import { CLEAR, LOOK, addControls, addFork, addMirrors, bolt, brakeDisc, facing, hose, loft, mark, mudguard, patch, steps, tint, turned } from './parts.js';

const METER = { at: [0, 1.104, 0.485], normal: [0, 0.78, -0.64] };
export const instruments = { dials: [], screen: { frame: facing(METER.at, METER.normal), size: [0.146, 0.082] } };

export function build(kit, rig, eye) {
  const { steer: b, body } = kit;
  addControls(kit, rig, { clutch: false, grips: tint(LOOK.rubber, 0x232120) });

  // One smooth cover from switch to switch: painted front, dark back.
  const rows = [[-0.212, 0.448, 1.004, 0.024, 0.021, 2.2], [-0.18, 0.462, 1.01, 0.043, 0.034, 2.4], [-0.1, 0.497, 1.02, 0.073, 0.047, 2.5], [0, 0.51, 1.022, 0.088, 0.054, 2.5], [0.1, 0.497, 1.02, 0.073, 0.047, 2.5], [0.18, 0.462, 1.01, 0.043, 0.034, 2.4], [0.212, 0.448, 1.004, 0.024, 0.021, 2.2]];
  b.add('trim', loft(b, 'x', rows, { around: 40, along: 6 }), tint(LOOK.plastic, 0x3b3835));
  const outer = rows.map(([x, z, y, d, h, n]) => [x * 0.985, z + 0.003, y, d + 0.0045, h + 0.0045, n]);
  b.add('paint', loft(b, 'x', outer, { around: 32, along: 4, arc: [-1.7, 2.45], span: [-0.18, 0.18] }));
  b.add('trim', loft(b, 'x', outer.map(([x, z, y, d, h, n]) => [x, z, y, d + 0.0012, h + 0.0012, n]), { around: 3, along: 4, arc: [2.42, 2.5], span: [-0.181, 0.181] }), LOOK.chrome);
  b.add('trim', turned(b, [[0, 0.055], [0.006, 0.06], [0.016, 0.06], [0.02, 0.054]], 36).rotateY(-Math.PI / 2).translate(0, 1.015, 0.585), LOOK.chrome);
  b.add('trim', new THREE.SphereGeometry(0.055, b.n(24), b.n(12)).scale(1, 1, 0.4).translate(0, 1.015, 0.594), LOOK.headlamp);

  // Oval meter with a chrome ring, sunk behind a small visor.
  const { frame, size: [w, h] } = instruments.screen;
  const put = (g) => g.applyMatrix4(frame);
  b.add('trim', put(loft(b, 'z', [[-0.045, 0, -0.01, w * 0.55, h * 0.6, 2.8], [-0.012, 0, 0, w * 0.69, h * 0.84, 2.9], [0.005, 0, 0, w * 0.685, h * 0.83, 2.9]], { around: 52, along: 4 })), tint(LOOK.plastic, 0x3b3835));
  b.add('trim', put(loft(b, 'z', [[0.0, 0, 0, w * 0.665, h * 0.8, 2.9], [0.0055, 0, 0, w * 0.665, h * 0.8, 2.9], [0.0095, 0, 0, w * 0.64, h * 0.755, 2.9], [0.0085, 0, 0, w * 0.615, h * 0.71, 2.9]].sort((p, q) => p[0] - q[0]), { around: 56, along: 3 })), LOOK.chrome);
  b.add('trim', put(new THREE.CircleGeometry(1, b.n(52)).scale(w * 0.64, h * 0.745, 1).translate(0, 0, 0.0042)), LOOK.gloss);
  [LOOK.amber, tint(LOOK.amber, 0x12408f), LOOK.amber].forEach((look, i) => b.add('trim', put(b.drum(0.003, 0.0012, [(i - 1) * 0.024, h * 0.595, 0.0052], 'z', 12)), look));

  const screen = (u, v) => [u * (0.13 - 0.045 * v * v), 1.062 + v * 0.1, 0.572 - v * 0.05 - u * u * 0.08 - 0.01];
  b.add('glass', patch(screen, steps(-1, 1, b.n(18)), steps(0, 1, b.n(8)), { from: [0, 1.1, 0.3] }), CLEAR.smoke);
  b.add('trim', b.tube(steps(-1, 1, 14).map((u) => screen(u, 1)), 0.0022, 6), LOOK.rubber);
  for (const s of [-0.7, 0.7]) bolt(b, facing(screen(s, 0.1), [0, 0.4, -1]), 0.0045, LOOK.chrome);
  for (const s of [-1, 1]) bolt(b, facing([s * 0.12, 1.02, 0.4235], [0, 0.1, -1]), 0.0045, LOOK.black);
  mark(b, 'tyre', 0.052, facing([0, 1.014, 0.4205], [0, -0.05, -1]));

  addMirrors(b, rig, eye, [[0.2, 1.032, 0.47], [0.212, 1.08, 0.485], [0.285, 1.145, 0.525]], LOOK.chrome);
  hose(b, [[-0.21, 1.01, 0.47], [-0.17, 1.02, 0.53], [-0.12, 0.95, 0.56], [-0.05, 0.86, 0.53]], 0.0042);
  hose(b, [[0.21, 1.01, 0.47], [0.17, 1.02, 0.53], [0.12, 0.95, 0.56], [0.05, 0.86, 0.53]], 0.0042);
  hose(b, [[-0.2, 0.985, 0.43], [-0.14, 0.955, 0.45], [-0.07, 0.915, 0.48]], 0.0045);

  addFork(b, rig, { spread: 0.075, top: 0.52, r: 0.0145 });
  b.add('trim', b.tube([[0, 0.98, 0.5], [0, 0.5, 0.735]], 0.022, 14), LOOK.black);
  b.add('trim', b.box([0.19, 0.03, 0.06], [0, 0.505, 0.735], [-0.46, 0, 0], 0.01), LOOK.black);
  mudguard(b, 'paint', undefined, { y: 0.265, z: 0.86, r: 0.3, width: 0.062, from: -1.3, to: 0.9, drop: 0.035 });
  brakeDisc(b, 0.055, 0.265, 0.86, 0.095);
  buildBody(body, rig);
}

function buildBody(b, rig) {
  const { rear, radius } = rig.wheels;
  // Front apron: a rounded shield, painted outside, dark inside with a glovebox, key and bag hook.
  const width = (u) => 0.12 + 0.1 * Math.sin(Math.PI * Math.min(1, 0.18 + u * 0.72));
  const apron = (u, v) => [v * width(u), 0.33 + u * 0.6, 0.665 - u * 0.13 - 0.1 * v * v];
  b.add('paint', patch(apron, steps(0, 1, b.n(22)), steps(-1, 1, b.n(22)), { from: [0, 0.6, 0.3] }));
  const panel = (u, v) => [v * (width(u) - 0.004), 0.33 + u * 0.605, 0.575 - u * 0.11 - 0.02 * Math.abs(v) ** 6 * 0 + 0.018 * v * v];
  const dark = tint(LOOK.plastic, 0x8b8272); // warm grey inside the shield
  b.add('trim', patch(panel, steps(0, 1, b.n(20)), steps(-1, 1, b.n(20)), { from: [0, 0.6, 1] }), dark);
  for (const s of [-1, 1]) b.add('trim', b.tube(steps(0, 1, 12).map((u) => { const [p, q] = [apron(u, s), panel(u, s)]; return [p[0], (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]; }), 0.0085, 10), LOOK.rubber);
  const top = [apron(1, -1), apron(1, -0.5), apron(1, 0), apron(1, 0.5), apron(1, 1)].map(([x, y, z]) => [x, y + 0.002, z - 0.035]);
  b.add('trim', loft(b, 'x', top.map(([x, y, z]) => [x, z, y, 0.045 * (1 - 0.6 * Math.abs(x / 0.2) ** 3), 0.012, 2.6]), { around: 20, along: 5 }), dark);
  const box = facing([0.075, 0.76, 0.487], [0, 0.18, -1]);
  b.add('trim', b.box([0.15, 0.12, 0.014], [0, 0, 0.002], [0, 0, 0], 0.012).applyMatrix4(box), tint(LOOK.smooth, 0x9a907f));
  b.add('trim', b.box([0.036, 0.013, 0.008], [0, 0.042, 0.011], [0, 0, 0], 0.003).applyMatrix4(box), LOOK.black);
  const key = facing([-0.085, 0.83, 0.476], [0, 0.35, -1]);
  b.add('trim', b.drum(0.021, 0.01, [0, 0, 0.004], 'z', 30, 0.92).applyMatrix4(key), LOOK.black);
  b.add('trim', b.drum(0.011, 0.004, [0, 0, 0.01], 'z', 24).applyMatrix4(key), LOOK.steel);
  b.add('trim', b.box([0.003, 0.026, 0.034], [0, 0, 0.028], [0, 0, 0], 0.0012).applyMatrix4(key), LOOK.rubber);
  b.add('trim', b.tube([[-0.02, 0.7, 0.485], [-0.02, 0.695, 0.452], [-0.02, 0.712, 0.44]], 0.0055, 10), LOOK.chrome);
  mark(b, 'simoy', 0.12, facing([0, 0.78, 0.5645], [0, 0.2, 1]));
  b.both('trim', loft(b, 'x', [[0.1, 0.565, 0.86, 0.01, 0.012, 2.2], [0.135, 0.555, 0.86, 0.018, 0.024, 2.4], [0.17, 0.53, 0.86, 0.008, 0.012, 2.2]], { around: 18 }), LOOK.amber);

  // Floor with rubber strips, then the seat pedestal and rear body.
  b.add('trim', b.box([0.34, 0.05, 0.5], [0, 0.29, 0.34], [0, 0, 0], 0.02), dark);
  for (let i = -3; i <= 3; i++) if (i) b.add('trim', b.box([0.012, 0.006, 0.34], [i * 0.038, 0.317, 0.32], [0, 0, 0], 0.0025), LOOK.rubber);
  b.add('trim', loft(b, 'y', [[0.28, 0, 0.04, 0.15, 0.07, 3], [0.5, 0, 0.0, 0.14, 0.07, 3], [0.74, 0, -0.03, 0.12, 0.09, 3]], { around: 28, along: 4 }), dark);
  b.add('paint', loft(b, 'z', [[-0.84, 0, 0.69, 0.05, 0.035, 2.4], [-0.72, 0, 0.67, 0.115, 0.08, 2.5], [-0.45, 0, 0.62, 0.16, 0.125, 2.6], [-0.15, 0, 0.56, 0.165, 0.16, 2.6], [0.03, 0, 0.54, 0.13, 0.13, 2.6]], { around: 36, along: 6 }));
  b.add('trim', loft(b, 'z', [[-0.78, 0, 0.79, 0.05, 0.02, 2.6], [-0.7, 0, 0.785, 0.115, 0.04, 2.7], [-0.42, 0, 0.77, 0.14, 0.048, 2.7], [-0.2, 0, 0.745, 0.145, 0.046, 2.7], [0.0, 0, 0.74, 0.105, 0.04, 2.6], [0.06, 0, 0.735, 0.05, 0.02, 2.4]], { around: 32, along: 5 }), tint(LOOK.seat, 0x3a2a20));
  b.add('trim', loft(b, 'x', [[-0.08, -0.81, 0.69, 0.014, 0.016, 2.4], [0, -0.84, 0.69, 0.02, 0.026, 2.4], [0.08, -0.81, 0.69, 0.014, 0.016, 2.4]], { around: 18 }), LOOK.tail);
  b.add('trim', b.tube([[0.12, 0.76, -0.45], [0.13, 0.8, -0.68], [0.07, 0.82, -0.8], [-0.07, 0.82, -0.8], [-0.13, 0.8, -0.68], [-0.12, 0.76, -0.45]], 0.01, 10), LOOK.chrome);

  b.add('trim', b.box([0.09, 0.15, 0.44], [0.12, 0.3, -0.25], [0.04, 0, 0], 0.05), LOOK.cast);
  b.add('trim', b.drum(0.085, 0.03, [0.165, 0.3, -0.08], 'x', 28, 0.9), LOOK.black);
  b.add('trim', turned(b, [[-0.62, 0.02], [-0.615, 0.042], [-0.59, 0.052], [-0.28, 0.052], [-0.2, 0.03], [-0.17, 0.015]], 22).rotateY(-Math.PI / 2).rotateX(0.12).translate(-0.15, 0.24, 0), LOOK.black);
  b.both('trim', b.tube([[0.11, 0.3, rear - 0.04], [0.11, 0.6, rear + 0.02]], 0.017, 10), LOOK.steel);
  mudguard(b, 'trim', LOOK.plastic, { y: radius, z: rear, r: 0.295, width: 0.06, from: -1.7, to: -0.1 });
  b.add('trim', b.box([0.19, 0.11, 0.004], [0, 0.55, -0.83], [0.3, 0, 0], 0.002), { color: 0xd8d8d2, rough: 0.5 });
}
