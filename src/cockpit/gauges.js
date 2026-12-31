// Instruments: what they read (plain numbers, testable) and how they are drawn. A screen is redrawn only when a value
// on it changes.
import * as THREE from 'three';
import { FUEL, RIGS } from './config.js';

// The time now, written the way the phone beside it writes the time of arrival.
const wall = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const clock = () => wall.format(Date.now()).replace(/\s?[ap]m$/i, '');
const SWEEP = 2.25; // radians either side of straight up

// Turn from straight up, clockwise, of a value on a round scale.
export const needleAngle = (value, max) => -SWEEP + 2 * SWEEP * Math.max(0, Math.min(1.03, value / max));

// What the screens show, in the steps they show it. `ridden` is metres since the start of the ride.
export function readout(bike, ridden = 0, out = {}) {
  const { rpm } = RIGS[bike.kind];
  out.speed = Math.round(bike.speed * 3.6);
  out.rpm = Math.round((Math.max(0, Math.min(rpm.max, bike.rpm)) / rpm.max) * 40); // bars out of 40
  out.gear = bike.gear;
  out.fuel = Math.max(0, Math.min(8, Math.ceil((FUEL.full - ridden / FUEL.range) * 8)));
  out.trip = Math.floor(ridden / 100);
  return out;
}

// Calls draw(values) when any of them differs from last time. Returns whether it did.
export function onChange(draw) {
  let last = null;
  return (values) => {
    if (last && Object.keys(values).every((k) => values[k] === last[k])) return false;
    last = { ...values };
    draw(last);
    return true;
  };
}

const BARS = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', N: 'ABFEcb', D: 'bcdeg', '-': 'g', ' ': '' };
// Seven-segment figures, right-aligned at x. Unlit segments stay faintly visible, as on a real LCD.
function figures(g, text, x, y, h, on, off) {
  const w = h * 0.5;
  const t = h * 0.115;
  const m = t * 0.18;
  const shapes = {
    a: [t * 0.5, 0, w - t, t, 1], g: [t * 0.5, h / 2 - t / 2, w - t, t, 1], d: [t * 0.5, h - t, w - t, t, 1],
    f: [0, t * 0.5, t, h / 2 - t, 0], b: [w - t, t * 0.5, t, h / 2 - t, 0], e: [0, h / 2 + t * 0.5, t, h / 2 - t, 0], c: [w - t, h / 2 + t * 0.5, t, h / 2 - t, 0],
  };
  [...text].reverse().forEach((char, i) => {
    const lit = char === 'N' ? 'abcef' : BARS[char] ?? '';
    g.save();
    g.transform(1, 0, -0.09, 1, x - w - i * (w + t * 1.5) + h * 0.045, y);
    for (const [name, [sx, sy, sw, sh, flat]] of Object.entries(shapes)) {
      g.fillStyle = lit.includes(name) ? on : off;
      g.beginPath();
      const c = t / 2;
      if (flat) for (const [px, py] of [[sx + m, sy + c], [sx + c, sy], [sx + sw - c, sy], [sx + sw - m, sy + c], [sx + sw - c, sy + sh], [sx + c, sy + sh]]) g.lineTo(px, py);
      else for (const [px, py] of [[sx + c, sy + m], [sx + sw, sy + c], [sx + sw, sy + sh - c], [sx + c, sy + sh - m], [sx, sy + sh - c], [sx, sy + c]]) g.lineTo(px, py);
      g.fill();
    }
    g.restore();
  });
}
function label(g, text, x, y, size, color, align = 'left', weight = 600) {
  g.font = `${weight} ${size}px "Helvetica Neue", Arial, sans-serif`;
  g.textAlign = align;
  g.fillStyle = color;
  g.fillText(text, x, y);
}
function pump(g, x, y, s, color) {
  g.fillStyle = color;
  g.fillRect(x, y, s * 0.6, s);
  g.fillRect(x - s * 0.1, y + s, s * 0.8, s * 0.12);
  g.clearRect(x + s * 0.1, y + s * 0.12, s * 0.4, s * 0.28);
  g.strokeStyle = color;
  g.lineWidth = s * 0.1;
  g.beginPath();
  for (const [px, py] of [[0.6, 0.55], [0.8, 0.55], [0.8, 0.9], [0.95, 0.9], [0.95, 0.3], [0.75, 0.1]]) g.lineTo(x + s * px, y + s * py);
  g.stroke();
}

// Rev bars fanned round a point below the screen, with a number every `step` thousand.
function revBars(g, v, { max, red }, { x, y, r, width, spread, step }, [on, off, hot, ink]) {
  const ray = (share, d) => { const a = needleAngle(share, 1) * spread; return [x + Math.sin(a) * d, y - Math.cos(a) * d]; };
  for (let i = 0; i < 40; i++) {
    const isRed = ((i + 0.5) / 40) * max >= red;
    g.fillStyle = i < v.rpm ? (isRed ? hot : on) : off;
    g.beginPath();
    for (const [share, d] of [[i / 40, r], [(i + 0.72) / 40, r], [(i + 0.72) / 40, r - width], [i / 40, r - width]]) g.lineTo(...ray(share, d));
    g.fill();
  }
  for (let k = 0; k <= max; k += step) {
    const [tx, ty] = ray(k / max, r - width - 16);
    label(g, String(k / 1000), tx, ty + 7, 19, k >= red ? hot : ink, 'center');
  }
}
function bars(g, count, x, y, on, off, { w = 30, h = 8, gap = 12, grow = 0 } = {}) {
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i < count ? on : off;
    g.fillRect(x, y - i * gap, w + i * grow, h);
  }
}

const DRAW = {
  // Honda Click125: white figures on a dark panel, fuel to the left. The real one has no rev counter either.
  scooter(g, v, W, H) {
    g.fillStyle = '#06080b';
    g.fillRect(0, 0, W, H);
    const [on, off, ink] = ['#eef5fa', 'rgba(170,200,220,0.06)', '#a9bcc8'];
    g.strokeStyle = '#4f6472';
    g.lineWidth = 3;
    g.beginPath();
    for (const [x, y] of [[104, 24], [408, 24], [446, 118], [400, 214], [112, 214], [66, 118]]) g.lineTo(x, y);
    g.closePath();
    g.stroke();
    figures(g, String(v.speed).padStart(3, ' '), 344, 46, 144, on, off);
    label(g, 'km/h', 354, 188, 24, ink);
    pump(g, 24, 204, 24, ink);
    bars(g, v.fuel, 22, 176, on, off, { w: 22, h: 11, gap: 17, grow: 2 });
    label(g, 'ECO', 490, 62, 25, '#58d98a', 'right', 800);
    label(g, '14.2V', 494, 190, 21, ink, 'right');
    label(g, 'ODO', 28, 266, 20, ink);
    label(g, `${(4812 + v.trip / 10).toFixed(1)} km`, 80, 266, 27, on);
    label(g, clock(), 486, 266, 30, on, 'right');
  },
  // Suzuki Raider R150 Fi: dark figures on a pale screen, the revs in an arc over the speed. The colours are an estimate.
  underbone(g, v, W, H) {
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#c3d2d8');
    sky.addColorStop(1, '#a3b5bd');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    const [on, off] = ['#0b1114', 'rgba(11,17,20,0.07)'];
    revBars(g, v, RIGS.underbone.rpm, { x: 256, y: 296, r: 284, width: 40, spread: 0.52, step: 2000 }, [on, off, '#c22312', on]);
    figures(g, String(v.speed).padStart(3, ' '), 322, 118, 104, on, off);
    label(g, 'km/h', 334, 222, 22, on);
    g.lineWidth = 4;
    g.strokeStyle = on;
    g.beginPath();
    g.roundRect(408, 196, 78, 82, 8);
    g.stroke();
    figures(g, v.gear ? String(v.gear) : 'N', 462, 206, 62, on, off);
    pump(g, 26, 250, 22, on);
    bars(g, v.fuel, 54, 268, on, off, { w: 26, h: 7, gap: 10, grow: 2 });
    label(g, `${(12630 + v.trip / 10).toFixed(1)} km`, 128, 268, 23, on);
    label(g, clock(), 384, 268, 23, on, 'right');
  },
  // Kawasaki Dominar 400: the upper half is the screen behind the bar, the lower half the small one on the tank.
  big(g, v, W) {
    g.fillStyle = '#05070a';
    g.fillRect(0, 0, W, 432);
    const [on, off, ink] = ['#f1f5f7', 'rgba(170,195,210,0.07)', '#aab8c0'];
    revBars(g, v, RIGS.big.rpm, { x: 256, y: 420, r: 410, width: 40, spread: 0.27, step: 1000 }, [on, off, '#ff3a24', ink]);
    figures(g, String(v.speed).padStart(3, ' '), 326, 98, 104, on, off);
    label(g, 'km/h', 338, 200, 22, ink);
    pump(g, 442, 188, 18, ink);
    bars(g, v.fuel, 466, 202, on, off, { w: 26, h: 6, gap: 9 });
    label(g, 'ABS', 28, 200, 20, '#ffb45a', 'left', 800);

    figures(g, v.gear ? String(v.gear) : 'N', 110, 244, 160, v.gear ? on : '#49e07c', off);
    label(g, 'GEAR', 34, 424, 18, ink);
    label(g, clock(), 484, 306, 62, on, 'right');
    label(g, 'TRIP', 212, 354, 24, ink);
    label(g, (v.trip / 10).toFixed(1), 484, 354, 34, on, 'right');
    label(g, 'ODO', 212, 402, 24, ink);
    label(g, (8204 + v.trip / 10).toFixed(1), 484, 402, 34, on, 'right');
  },
};
const SCREENS = { scooter: [512, 288, 1.0], underbone: [512, 288, 0.16], big: [512, 432, 1.0] }; // pixels, and how much it glows

function canvas(w, h) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { g: c.getContext('2d'), texture };
}

export function createScreen(kind) {
  const [w, h, glow] = SCREENS[kind];
  const { g, texture } = canvas(w, h);
  const show = onChange((values) => {
    DRAW[kind](g, values, w, h);
    texture.needsUpdate = true;
  });
  return { texture, glow, show };
}

// Small printed marks shared by all bikes: [x, y, width, height] in the picture.
export const MARKS = { horn: [0, 0, 128, 128], turn: [128, 0, 128, 128], beam: [256, 0, 128, 128], stop: [384, 0, 128, 128], start: [512, 0, 128, 128], fluid: [0, 128, 320, 160], bigName: [0, 300, 512, 128], underboneName: [512, 300, 512, 128], click: [0, 440, 512, 128], fuel: [512, 128, 384, 150], tyre: [512, 440, 400, 120] };
export function markSheet() {
  const { g, texture } = canvas(1024, 1024);
  g.strokeStyle = g.fillStyle = '#e8e8e4';
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = 9;
  const line = (points, fill) => {
    g.beginPath();
    points.forEach(([x, y]) => g.lineTo(x, y));
    fill ? g.fill() : g.stroke();
  };
  line([[30, 52], [52, 52], [88, 28], [88, 100], [52, 76], [30, 76], [30, 52]], true);
  g.beginPath(); g.arc(92, 64, 20, -0.9, 0.9); g.stroke();
  line([[186, 34], [148, 64], [186, 94], [186, 34]], true);
  line([[198, 34], [236, 64], [198, 94], [198, 34]], true);
  g.beginPath(); g.arc(330, 64, 30, -Math.PI / 2, Math.PI / 2); g.closePath(); g.stroke();
  for (let i = 0; i < 4; i++) line([[274, 38 + i * 17], [312, 38 + i * 17]]);
  g.beginPath(); g.arc(448, 66, 34, -1.1, 4.2); g.stroke();
  line([[424, 90], [472, 42]]);
  g.beginPath(); g.arc(576, 66, 34, -0.9, 4.0); g.stroke();
  line([[590, 34], [566, 66], [586, 66], [562, 98]]);
  label(g, 'BRAKE FLUID', 160, 176, 34, '#e8e8e4', 'center', 700);
  label(g, 'DOT 4 ONLY FROM', 160, 216, 27, '#d8d8d4', 'center');
  label(g, 'SEALED CONTAINER', 160, 250, 27, '#d8d8d4', 'center');
  g.save();
  g.transform(1, 0, -0.2, 1, 0, 0);
  // Invented names: no maker's name or logo appears in the game.
  label(g, 'KALAKIAN 400', 330, 388, 68, '#e4e7e9', 'center', 800);
  label(g, 'SIKLAB 150', 850, 384, 60, '#f2f5f7', 'center', 900);
  label(g, 'Tikling 125', 358, 534, 104, '#17191c', 'center', 800);
  g.restore();
  label(g, 'UNLEADED ONLY', 704, 180, 40, '#e8e8e4', 'center', 700);
  label(g, 'RON 91 OR HIGHER', 704, 226, 34, '#d8d8d4', 'center');
  label(g, 'TIRE PRESSURE  29 / 33 PSI', 712, 490, 26, '#e8e8e4', 'center', 700);
  label(g, 'READ OWNER MANUAL', 712, 526, 26, '#e8e8e4', 'center');
  texture.needsUpdate = true;
  return texture;
}
