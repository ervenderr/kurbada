import { patch, steps } from './geometry.js';
import { STYLE } from './materials.js';

const TAU = Math.PI * 2;

// Adds a wheel centred on the origin with its axle along X and its outside facing +X.
// style: 'mag' three double spokes for motorcycles, 'mag5' five, 'alloy' five double spokes, 'steel' a dished truck wheel, 'moto' wire spokes with a narrow tyre.
export function addWheel(b, { radius: R, width, rim, style }) {
  const h = width / 2;
  const turn = steps(0, TAU, b.full ? 28 : 12);
  // Revolves [radius, x] points round the axle.
  const lathe = (points, look, from = [0, 0, 0], inside = false) => b.add('trim', patch((a, t) => {
    const i = Math.min(Math.floor(t), points.length - 2);
    const [[r0, x0], [r1, x1]] = [points[i], points[i + 1]];
    const f = t - i;
    const r = r0 + (r1 - r0) * f;
    return [x0 + (x1 - x0) * f, Math.cos(a) * r, Math.sin(a) * r];
  }, turn, steps(0, points.length - 1, points.length - 1), { from, inside }), look);

  const wall = R - rim;
  const sides = b.full ? [1, -1] : [1];
  for (const s of sides) {
    lathe([[rim, s * h * 0.82], [rim + wall * 0.2, s * h], [rim + wall * 0.62, s * h * 1.05], [R - wall * 0.14, s * h * 0.96], [R - 0.004, s * h * 0.78]], STYLE.rubber);
  }
  if (b.full) {
    // Tread: raised ribs with darker grooves between them, and cuts across the shoulders.
    const ribs = 4;
    const rib = (h * 1.56) / ribs;
    for (let i = 0; i < ribs; i++) {
      const x = -h * 0.78 + rib * i;
      lathe([[R, x + 0.004], [R, x + rib - 0.004]], STYLE.rubber);
      if (i) lathe([[R - 0.007, x - 0.005], [R - 0.007, x + 0.005]], STYLE.gap);
    }
    for (let i = 0; i < 28; i++) {
      const a = (TAU * i) / 28;
      for (const s of [-1, 1]) {
        b.add('trim', patch((t, w) => [s * h * (0.52 + 0.4 * t), Math.cos(a + w) * (R + 0.001 - (t > 0.7 ? 0.008 : 0)), Math.sin(a + w) * (R + 0.001 - (t > 0.7 ? 0.008 : 0))], [0, 1], [0, 0.03]), STYLE.gap);
      }
    }
  } else lathe([[R, -h * 0.8], [R, h * 0.8]], STYLE.rubber);

  if (style === 'mag' || style === 'mag5') {
    const pairs = style === 'mag5' ? 5 : 3;
    const spread = 0.84 / pairs;
    const look = { color: 0x1b1c1f, rough: 0.35, metal: 0.4 };
    lathe([[rim + 0.004, -h * 0.8], [rim - 0.022, -h * 0.5], [rim - 0.022, h * 0.5], [rim + 0.004, h * 0.8]], look, [0, 0, 0], true);
    for (const s of [1, -1]) lathe([[rim - 0.02, s * h * 0.55], [rim + 0.004, s * h * 0.84]], look, [0, 0, 0]);
    b.add('trim', b.drum(0.042, width * 1.1, [0, 0, 0], 'x', 14), STYLE.dull);
    for (let i = 0; i < pairs * 2; i++) {
      const root = (Math.PI / pairs) * i;
      const a = root + (i % 2 ? -spread : spread);
      b.add('trim', b.tube([[0, Math.cos(root) * 0.03, Math.sin(root) * 0.03], [0, Math.cos(a) * (rim - 0.012), Math.sin(a) * (rim - 0.012)]], 0.011, 6), look);
    }
    return;
  }

  if (style === 'moto') {
    lathe([[rim, -h * 0.8], [rim - 0.018, -h * 0.3], [rim - 0.018, h * 0.3], [rim, h * 0.8]], STYLE.chrome, [0, 0, 0], true);
    lathe([[rim, -h * 0.8], [rim, h * 0.8]], STYLE.chrome);
    b.add('trim', b.drum(0.05, width * 1.5, [0, 0, 0], 'x', 16), STYLE.dull);
    const spokes = b.full ? 28 : 8;
    for (let i = 0; i < spokes; i++) {
      const a = (TAU * i) / spokes;
      const lean = a + (i % 2 ? 0.35 : -0.35);
      const x = i % 4 < 2 ? 0.03 : -0.03;
      b.add('trim', b.tube([[x, Math.cos(a) * 0.045, Math.sin(a) * 0.045], [0, Math.cos(lean) * (rim - 0.015), Math.sin(lean) * (rim - 0.015)]], 0.0022, 4), STYLE.chrome);
    }
    return;
  }

  const metal = style === 'steel' ? STYLE.steel : STYLE.alloy;
  // Barrel seen through the spokes, with the brake disc behind them.
  lathe([[rim, h * 0.82], [rim - 0.012, h * 0.8], [rim - 0.022, h * 0.62], [rim - 0.03, -h * 0.6]], metal, [0, 0, 0], true);
  b.add('trim', b.drum(rim - 0.02, 0.01, [-h * 0.55, 0, 0], 'x', 24), STYLE.gap);
  if (style === 'steel') {
    lathe([[rim - 0.02, h * 0.55], [rim * 0.78, h * 0.2], [rim * 0.55, h * 0.3], [rim * 0.4, h * 0.75], [rim * 0.3, h * 0.8], [0.001, h * 0.85]], STYLE.steel, [-1, 0, 0]);
    for (let i = 0; b.full && i < 6; i++) {
      const a = (TAU * i) / 6;
      b.add('trim', b.drum(0.014, 0.03, [h * 0.72, Math.cos(a) * rim * 0.48, Math.sin(a) * rim * 0.48], 'x', 6), STYLE.chrome);
      b.add('trim', b.drum(rim * 0.1, 0.012, [h * 0.26, Math.cos(a + 0.5) * rim * 0.7, Math.sin(a + 0.5) * rim * 0.7], 'x', 10), STYLE.gap);
    }
    return;
  }
  if (b.full) b.add('trim', b.drum(rim * 0.72, 0.02, [-h * 0.05, 0, 0], 'x', 28), STYLE.dull);
  const spokes = 5;
  for (let i = 0; i < spokes; i++) {
    for (const split of b.full ? [-1, 1] : [0]) {
      // Each spoke is a tapered bar that bows outwards from hub to rim.
      const a = (TAU * i) / spokes;
      const bar = (t, w) => {
        const r = 0.03 + (rim - 0.042) * t;
        const angle = a + split * (0.13 + 0.1 * t) * (0.35 + 0.65 * t);
        const half = (split ? 0.013 : 0.03) + 0.006 * (1 - t);
        const corner = [[-1, -0.024], [-0.75, 0], [0.75, 0], [1, -0.024]][w];
        const x = h * (0.62 + 0.18 * Math.sin(t * Math.PI * 0.8)) + corner[1];
        const across = corner[0] * half;
        return [x, Math.cos(angle) * r - Math.sin(angle) * across, Math.sin(angle) * r + Math.cos(angle) * across];
      };
      const faces = (t, v) => { // straight lines between the four corners
        const i0 = Math.min(2, Math.floor(v));
        const [p, q] = [bar(t, i0), bar(t, i0 + 1)];
        return p.map((c, k) => c + (q[k] - c) * (v - i0));
      };
      b.add('trim', patch(faces, steps(0, 1, b.n(3)), [0, 1, 2, 3], { from: [-1, 0, 0] }), metal);
    }
  }
  b.add('trim', b.drum(0.045, 0.03, [h * 0.72, 0, 0], 'x', 16, 0.85), metal);
  if (b.full) b.add('trim', b.drum(0.026, 0.006, [h * 0.72 + 0.017, 0, 0], 'x', 12), STYLE.chrome);
}
