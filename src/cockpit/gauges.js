// Instruments: what they read (plain numbers, testable) and how they are drawn. A screen is redrawn only when a value
// on it changes.
import * as THREE from 'three';
import { FUEL, RIGS } from './config.js';

// The same time the clock on the wall shows. Redrawn whenever another reading changes, which is often enough.
const clock = () => new Date().toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' }).replace(/ ?[ap]m$/i, '');
const SWEEP = 2.25; // radians either side of straight up
export const DIALS = { speed: { max: 200, step: 20 }, rpm: { max: 11, step: 1 } };

// Turn of a needle from straight up, clockwise.
export const needleAngle = (value, max) => -SWEEP + 2 * SWEEP * Math.max(0, Math.min(1.03, value / max));

// What the screens show, in the steps they show it.
export function readout(bike, out = {}) {
  const { rpm } = RIGS[bike.kind];
  out.speed = Math.round(bike.speed * 3.6);
  out.rpm = Math.round((Math.max(0, Math.min(rpm.max, bike.rpm)) / rpm.max) * 40); // bars out of 40
  out.gear = bike.gear;
  out.fuel = Math.max(0, Math.min(8, Math.ceil((FUEL.full - bike.s / FUEL.range) * 8)));
  out.trip = Math.floor(bike.s / 100);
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

const DRAW = {
  // Dark figures on a pale reflective screen.
  scooter(g, v, W, H) {
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#a9b7a4');
    sky.addColorStop(1, '#8d9c8b');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    const [on, off] = ['#10160f', 'rgba(16,22,15,0.07)'];
    figures(g, String(v.speed).padStart(3, ' '), 340, 78, 138, on, off);
    label(g, 'km/h', 356, 214, 30, on);
    for (let i = 0; i < 20; i++) {
      g.fillStyle = i < v.rpm / 2 ? on : off;
      g.fillRect(34 + i * 22.4, 24 - (i > 14 ? 6 : 0), 17, 26 + (i > 14 ? 6 : 0));
    }
    label(g, 'x1000 r/min', 478, 72, 17, on, 'right');
    label(g, 'D', 404, 152, 74, on, 'left', 700);
    pump(g, 36, 88, 34, on);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i < v.fuel ? on : off;
      g.fillRect(36, 232 - i * 13, 26 + i * 3, 9);
    }
    label(g, `ODO ${(4812 + v.trip / 10).toFixed(1)} km`, 34, 272, 23, on);
    label(g, clock(), 478, 272, 26, on, 'right');
  },
  // White figures on black, with the revs as a band across the top.
  underbone(g, v, W, H) {
    g.fillStyle = '#04070a';
    g.fillRect(0, 0, W, H);
    const [on, off] = ['#e9f4fb', 'rgba(150,190,215,0.075)'];
    for (let i = 0; i < 40; i++) {
      const t = i / 39;
      const top = 52 - 34 * Math.sin(Math.min(1, t * 1.35) * 1.45);
      const red = i >= 35;
      g.fillStyle = i < v.rpm ? (red ? '#ff3b26' : '#5fc8ff') : red ? 'rgba(255,60,40,0.24)' : off;
      g.beginPath();
      for (const [x, y] of [[24 + i * 11.7, top], [33 + i * 11.7, top], [29 + i * 11.7, 80], [20 + i * 11.7, 80]]) g.lineTo(x, y);
      g.fill();
    }
    for (let k = 0; k <= 12; k += 2) label(g, String(k), 25 + (k / 12) * 460, 101, 18, k > 10 ? '#ff5a44' : '#9fb7c6', 'center');
    figures(g, String(v.speed).padStart(3, ' '), 346, 112, 122, on, off);
    label(g, 'km/h', 358, 232, 25, '#9fb7c6');
    g.strokeStyle = '#5fc8ff';
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect(400, 116, 84, 92, 10);
    g.stroke();
    figures(g, v.gear ? String(v.gear) : 'N', 464, 128, 68, v.gear ? on : '#49e07c', off);
    pump(g, 26, 118, 28, '#9fb7c6');
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i < v.fuel ? (v.fuel < 2 ? '#ff5a44' : on) : off;
      g.fillRect(28, 226 - i * 9.5, 40 - i * 1.5, 6.5);
    }
    label(g, `${(12630 + v.trip / 10).toFixed(1)} km`, 26, 268, 21, '#9fb7c6');
    label(g, clock(), 484, 268, 21, '#9fb7c6', 'right');
  },
  // The small window between the big twin's clocks.
  big(g, v, W, H) {
    g.fillStyle = '#0b0d0a';
    g.fillRect(0, 0, W, H);
    const [on, off] = ['#ffb45a', 'rgba(255,170,80,0.07)'];
    label(g, 'GEAR', W / 2, 30, 20, on, 'center');
    figures(g, v.gear ? String(v.gear) : 'N', W / 2 + 34, 44, 124, v.gear ? on : '#49e07c', off);
    pump(g, 24, 196, 26, on);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i < v.fuel ? on : off;
      g.fillRect(60 + i * 17, 198, 13, 26);
    }
    label(g, `${(8204 + v.trip / 10).toFixed(1)}`, W / 2, 268, 27, on, 'center');
  },
};
const SCREENS = { scooter: [512, 288, 0.12], underbone: [512, 288, 1.1], big: [224, 288, 1.0] }; // pixels, and how much it glows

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

// The printed faces of the big twin's clocks, side by side: speed left, revs right.
export function dialFaces() {
  const R = 256;
  const { g, texture } = canvas(R * 4, R * 2);
  const face = (cx, { max, step }, title, unit, redFrom) => {
    const fill = g.createRadialGradient(cx, R, 20, cx, R, R);
    fill.addColorStop(0, '#191a1b');
    fill.addColorStop(1, '#0b0c0d');
    g.fillStyle = fill;
    g.fillRect(cx - R, 0, R * 2, R * 2);
    const ray = (v, r) => {
      const a = needleAngle(v, max);
      return [cx + Math.sin(a) * r, R - Math.cos(a) * r];
    };
    if (redFrom) {
      g.strokeStyle = '#c2261a';
      g.lineWidth = 15;
      g.beginPath();
      g.arc(cx, R, 219, needleAngle(redFrom, max) - Math.PI / 2, needleAngle(max, max) - Math.PI / 2);
      g.stroke();
    }
    for (let v = 0; v <= max + 1e-6; v += step / 4) {
      const major = Math.abs(v / step - Math.round(v / step)) < 1e-6;
      g.strokeStyle = '#f0ead9';
      g.lineWidth = major ? 7 : 3;
      g.beginPath();
      g.moveTo(...ray(v, major ? 194 : 208));
      g.lineTo(...ray(v, 226));
      g.stroke();
      if (major && (step === 1 || (v / step) % 1 === 0)) {
        const [x, y] = ray(v, 160);
        label(g, String(Math.round(v)), x, y + 13, step === 1 ? 42 : 35, redFrom && v >= redFrom ? '#e2422f' : '#f0ead9', 'center', 500);
      }
    }
    label(g, unit, cx, R + 92, 25, '#cfc8b6', 'center', 500);
    label(g, title, cx, R - 62, 23, '#c99a4b', 'center', 700);
  };
  face(R, DIALS.speed, 'LAWIN', 'km/h', 0);
  face(R * 3, DIALS.rpm, 'TWIN 450', '×1000 r/min', RIGS.big.rpm.red / 1000);
  texture.needsUpdate = true;
  return texture;
}

// Small printed marks shared by all bikes: [x, y, width, height] in the picture.
export const MARKS = { horn: [0, 0, 128, 128], turn: [128, 0, 128, 128], beam: [256, 0, 128, 128], stop: [384, 0, 128, 128], start: [512, 0, 128, 128], fluid: [0, 128, 320, 160], lawin: [0, 300, 512, 128], dagit: [512, 300, 512, 128], simoy: [0, 440, 512, 128], fuel: [512, 128, 384, 150], tyre: [512, 440, 400, 120] };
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
  label(g, 'LAWIN', 330, 402, 118, '#e9dfc3', 'center', 800);
  label(g, 'DAGIT 150', 856, 396, 88, '#f2f5f7', 'center', 900);
  label(g, 'Simoy', 350, 540, 112, '#f4efe6', 'center', 700);
  g.restore();
  label(g, 'UNLEADED ONLY', 704, 180, 40, '#e8e8e4', 'center', 700);
  label(g, 'RON 91 OR HIGHER', 704, 226, 34, '#d8d8d4', 'center');
  label(g, 'TIRE PRESSURE  29 / 33 PSI', 712, 490, 26, '#e8e8e4', 'center', 700);
  label(g, 'READ OWNER MANUAL', 712, 526, 26, '#e8e8e4', 'center');
  texture.needsUpdate = true;
  return texture;
}
