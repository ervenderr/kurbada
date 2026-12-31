// "Dagit 150": a sporty underbone. Painted cowl round the bar, digital meter, slim centre spine, clutch lever.
import * as THREE from 'three';
import { LOOK, V, addControls, addFork, addMirrors, bolt, brakeDisc, facing, hose, loft, mark, mudguard, patch, steps, tint, turned } from './parts.js';

const METER = { at: [0, 1.108, 0.52], normal: [0, 0.8, -0.62] };
export const instruments = { dials: [], screen: { frame: facing(METER.at, METER.normal), size: [0.156, 0.0878] } };

export function build(kit, rig, eye) {
  const { steer: b, body } = kit;
  addControls(kit, rig, { bar: [[0, 1.012, 0.512], [0.09, 1.012, 0.512], [0.17, 1.014, 0.49]] });

  // Cowl: black shell on the rider's side, painted nose on the road side.
  const rows = [[-0.215, 0.468, 1.006, 0.02, 0.018, 2.6], [-0.19, 0.478, 1.01, 0.034, 0.028, 2.8], [-0.12, 0.515, 1.02, 0.062, 0.041, 3], [0, 0.535, 1.024, 0.08, 0.046, 3.2], [0.12, 0.515, 1.02, 0.062, 0.041, 3], [0.19, 0.478, 1.01, 0.034, 0.028, 2.8], [0.215, 0.468, 1.006, 0.02, 0.018, 2.6]];
  b.add('trim', loft(b, 'x', rows, { around: 40, along: 6 }), LOOK.plastic);
  const outer = rows.map(([x, z, y, d, h, n]) => [x * 0.985, z + 0.004, y - 0.002, d + 0.0045, h + 0.0045, n]);
  b.add('paint', loft(b, 'x', outer, { around: 30, along: 4, arc: [-1.35, 2.3], span: [-0.185, 0.185] }));
  b.add('trim', loft(b, 'x', outer.map(([x, z, y, d, h, n]) => [x, z, y, d + 0.0008, h + 0.0008, n]), { around: 4, along: 4, arc: [2.24, 2.32], span: [-0.186, 0.186] }), { color: 0xe4e8ea, rough: 0.2 });
  // Headlight under the nose.
  b.add('trim', loft(b, 'x', [[-0.1, 0.565, 1.005, 0.02, 0.012, 2.4], [-0.07, 0.6, 1.0, 0.024, 0.024, 2.4], [0, 0.612, 0.997, 0.026, 0.03, 2.4], [0.07, 0.6, 1.0, 0.024, 0.024, 2.4], [0.1, 0.565, 1.005, 0.02, 0.012, 2.4]], { around: 24 }), LOOK.headlamp);

  // Meter: a housing with a hood and a glossy window.
  const { frame, size: [w, h] } = instruments.screen;
  const put = (g) => g.applyMatrix4(frame);
  b.add('trim', put(loft(b, 'z', [[-0.034, 0, -0.004, w * 0.5, h * 0.5, 5], [-0.012, 0, 0, w * 0.61, h * 0.68, 5], [0.003, 0, 0, w * 0.605, h * 0.67, 5], [0.0055, 0, 0, w * 0.585, h * 0.63, 5]], { around: 48, along: 3 })), LOOK.plastic);
  b.add('trim', put(b.box([w * 1.15, h * 1.2, 0.004], [0, 0, 0.0036], [0, 0, 0], 0.0018)), LOOK.gloss);
  const hood = (u, v) => [u * w * (0.625 - 0.03 * v), h * (0.55 + 0.13 * Math.sqrt(Math.max(0, 1 - u ** 4))) + v * 0.004, -0.008 + v * 0.03 * (1 - 0.35 * u * u)];
  b.add('trim', put(patch(hood, steps(-1, 1, b.n(24)), steps(0, 1, b.n(5)), { from: [0, 0, 0] })), LOOK.smooth);
  for (const s of [-1, 1]) {
    b.add('trim', put(b.drum(0.0048, 0.006, [s * w * 0.55, -h * 0.5, 0.004], 'z', 18)), LOOK.smooth); // trip buttons
    bolt(b, new THREE.Matrix4().multiplyMatrices(frame, new THREE.Matrix4().setPosition(s * w * 0.55, h * 0.47, 0.005)), 0.0028, LOOK.black);
  }
  [LOOK.amber, tint(LOOK.amber, 0x0f6a30), tint(LOOK.amber, 0x12408f), LOOK.amber].forEach((look, i) => b.add('trim', put(b.drum(0.0026, 0.0012, [(i - 1.5) * 0.02, h * 0.545, 0.0056], 'z', 12)), look));
  // Two screws and the panel gap of the cowl.
  for (const s of [-1, 1]) {
    bolt(b, facing([s * 0.115, 1.0405, 0.465], [0, 0.62, -0.78]), 0.0045, LOOK.black);
    b.add('trim', b.tube(steps(-0.9, 0.9, 6).map((t) => [s * 0.152, 1.0165 + Math.sin(t + 0.6) * 0.037, 0.495 - Math.cos(t + 0.6) * 0.051]), 0.0011, 4), LOOK.gap);
  }
  // Air slots either side of the middle.
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.add('trim', b.box([0.026 - i * 0.004, 0.0032, 0.006], [s * (0.074 + i * 0.002), 1.022 - i * 0.0085, 0.4585 + i * 0.0002], [0.1, 0, 0], 0.001), LOOK.gap);
  mark(b, 'tyre', 0.05, facing([0, 1.0195, 0.4532], [0, 0.12, -1]));

  addMirrors(b, rig, eye, [[0.212, 1.03, 0.485], [0.222, 1.075, 0.497], [0.29, 1.135, 0.535]]);
  hose(b, [[-0.215, 1.02, 0.5], [-0.17, 1.05, 0.56], [-0.13, 0.99, 0.6], [-0.09, 0.8, 0.6], [-0.09, 0.45, 0.8]], 0.0042);
  hose(b, [[0.21, 1.015, 0.5], [0.165, 1.045, 0.565], [0.12, 0.98, 0.59], [0.07, 0.82, 0.55]], 0.0034);
  hose(b, [[-0.205, 0.985, 0.455], [-0.15, 0.955, 0.47], [-0.09, 0.9, 0.5], [-0.05, 0.8, 0.5]], 0.0042);
  hose(b, [[0.205, 0.985, 0.455], [0.15, 0.955, 0.47], [0.09, 0.9, 0.5], [0.05, 0.8, 0.5]], 0.0042);

  addFork(b, rig, { spread: 0.085, top: 0.78, r: 0.0145 });
  b.add('trim', b.tube([[0, 0.99, 0.51], [0, 0.72, 0.64]], 0.024, 14), LOOK.black);
  b.add('trim', b.box([0.21, 0.03, 0.06], [0, 0.745, 0.66], [-0.45, 0, 0], 0.01), LOOK.black);
  mudguard(b, 'paint', undefined, { y: 0.29, z: 0.88, r: 0.318, width: 0.05, from: -1.2, to: 0.65 });
  brakeDisc(b, 0.06, 0.29, 0.88, 0.12);
  buildBody(body, rig);
}

function buildBody(b, rig) {
  const { rear, radius } = rig.wheels;
  // Nose and leg shields sweep from the headstock down past the knees.
  const nose = [[0.6, 0.64, 0, 0.05, 0.05, 2.6], [0.7, 0.655, 0, 0.09, 0.075, 2.8], [0.8, 0.62, 0, 0.1, 0.08, 2.8], [0.9, 0.575, 0, 0.082, 0.055, 2.8], [0.945, 0.55, 0, 0.05, 0.03, 2.6]].map(([y, z, x, w, d, n]) => [y, x, z, w, d, n]);
  b.add('paint', loft(b, 'y', nose, { around: 36, along: 6 }));
  for (const s of [-1, 1]) {
    const wing = (u, v) => {
      const y = 0.3 + u * 0.58;
      const flare = Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.05));
      return [s * (0.085 + 0.115 * flare * v ** 0.7 + 0.012 * Math.sin(v * 3)), y - 0.05 * v, 0.6 - 0.02 * u - v * (0.14 + 0.1 * (1 - u))];
    };
    b.add('paint', patch(wing, steps(0, 1, b.n(18)), steps(0, 1, b.n(12)), { from: [0, 0.6, 0.35] }));
    const inner = (u, v) => { const p = wing(u, v); return [p[0] - s * 0.006, p[1], p[2] - 0.006]; };
    b.add('trim', patch(inner, steps(0, 1, b.n(14)), steps(0, 1, b.n(10)), { from: [0, 0.6, 0.35], inside: true }), LOOK.plastic);
  }
  b.both('trim', loft(b, 'x', [[0.09, 0.665, 0.79, 0.012, 0.008, 2.2], [0.12, 0.64, 0.79, 0.022, 0.016, 2.4], [0.155, 0.6, 0.795, 0.01, 0.01, 2.2]], { around: 18 }), LOOK.amber);
  // Spine between the knees, black on top with painted flanks, a key and a fuel lid.
  const spine = [[-0.05, 0, 0.735, 0.085, 0.07, 3], [0.1, 0, 0.72, 0.075, 0.095, 3], [0.26, 0, 0.74, 0.07, 0.125, 3], [0.4, 0, 0.79, 0.078, 0.125, 3], [0.48, 0, 0.82, 0.075, 0.1, 2.8], [0.515, 0, 0.83, 0.045, 0.06, 2.6]];
  b.add('trim', loft(b, 'z', spine, { around: 36, along: 6 }), LOOK.plastic);
  for (const s of [1, -1]) {
    const wider = spine.map(([z, x, y, w, h, n]) => [z, x, y, w + 0.006, h, n]);
    b.add('paint', loft(b, 'z', wider, { around: 14, along: 5, arc: s > 0 ? [-0.7, 0.75] : [Math.PI - 0.75, Math.PI + 0.7], span: [-0.05, 0.47] }));
    mark(b, 'dagit', 0.13, facing([s * 0.0835, 0.755, 0.27], [s, 0.1, 0], V(0, 1, 0.25)));
  }
  const key = facing([0.0, 0.903, 0.4], [0, 0.86, -0.5]);
  b.add('trim', b.drum(0.017, 0.008, [0, 0, 0.002], 'z', 28, 0.94).applyMatrix4(key), LOOK.black);
  b.add('trim', b.drum(0.01, 0.004, [0, 0, 0.007], 'z', 24).applyMatrix4(key), LOOK.steel);
  b.add('trim', b.box([0.024, 0.0028, 0.03], [0, 0, 0.024], [0, 0, 0], 0.0012).applyMatrix4(key), LOOK.rubber);
  mark(b, 'fuel', 0.06, facing([0, 0.852, 0.2], [0, 1, -0.32], V(0, 0, 1)));

  b.add('trim', loft(b, 'z', [[-0.74, 0, 0.87, 0.04, 0.02, 2.8], [-0.68, 0, 0.862, 0.09, 0.036, 2.8], [-0.42, 0, 0.83, 0.115, 0.045, 2.8], [-0.2, 0, 0.785, 0.125, 0.045, 2.8], [-0.02, 0, 0.785, 0.095, 0.04, 2.6], [0.05, 0, 0.8, 0.06, 0.025, 2.4]], { around: 30, along: 5 }), LOOK.seat);
  b.add('paint', loft(b, 'z', [[-0.82, 0, 0.83, 0.03, 0.015, 2.4], [-0.72, 0, 0.8, 0.09, 0.035, 2.6], [-0.42, 0, 0.72, 0.115, 0.07, 2.8], [-0.12, 0, 0.68, 0.105, 0.085, 2.8], [0.02, 0, 0.68, 0.07, 0.06, 2.6]], { around: 30, along: 5 }));
  b.add('trim', b.box([0.13, 0.035, 0.04], [0, 0.8, -0.79], [0.35, 0, 0], 0.012), LOOK.tail);
  b.both('trim', b.tube([[0.08, 0.86, -0.42], [0.095, 0.89, -0.6], [0.05, 0.905, -0.74], [0, 0.908, -0.76]], 0.011, 10), LOOK.black);

  b.add('trim', b.box([0.2, 0.19, 0.3], [0, 0.36, 0.13], [0, 0, 0], 0.045), LOOK.cast);
  b.both('trim', b.drum(0.075, 0.03, [0.112, 0.36, 0.15], 'x', 28, 0.9), LOOK.alloy);
  for (let i = 0; i < 7; i++) b.add('trim', b.box([0.14 - (i % 2) * 0.014, 0.13, 0.011], [0, 0.4, 0.29 + i * 0.019], [0.12, 0, 0], 0.003), i % 2 ? LOOK.iron : LOOK.cast);
  b.add('trim', b.tube([[-0.04, 0.38, 0.41], [-0.06, 0.27, 0.42], [-0.08, 0.23, 0.2], [-0.12, 0.25, -0.1], [-0.14, 0.3, -0.24]], 0.015, 12), LOOK.chrome);
  b.add('trim', turned(b, [[-0.66, 0.02], [-0.655, 0.036], [-0.63, 0.044], [-0.32, 0.044], [-0.22, 0.028], [-0.18, 0.016]], 22).rotateY(-Math.PI / 2).rotateX(0.24).translate(-0.15, 0.24, 0), LOOK.black);
  b.both('trim', b.tube([[0.085, 0.37, 0.0], [0.105, 0.32, rear + 0.15], [0.105, radius, rear - 0.03]], 0.018, 10), LOOK.black);
  b.both('trim', b.tube([[0.115, 0.33, rear + 0.03], [0.11, 0.68, rear + 0.08]], 0.018, 10), LOOK.red);
  mudguard(b, 'trim', LOOK.plastic, { y: radius, z: rear, r: 0.325, width: 0.062, from: -1.7, to: 0.4 });
  b.both('trim', b.tube([[0.09, 0.27, 0.02], [0.19, 0.27, 0.02]], 0.012, 10), LOOK.rubber);
  b.add('trim', b.box([0.012, 0.06, 0.4], [0.115, 0.31, -0.2], [0, 0, 0], 0.006), LOOK.black);
  brakeDisc(b, -0.075, radius, rear, 0.1);
  b.add('trim', b.box([0.19, 0.11, 0.004], [0, 0.6, -0.72], [0.35, 0, 0], 0.002), { color: 0xd8d8d2, rough: 0.5 });
}
