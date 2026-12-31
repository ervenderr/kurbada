// Painted signs, plates and stripes, one canvas per kind. All names, plates and routes are invented.
const PLATE = [0, 0, 256, 96];
// `plates`: where the grid of numbers starts and how many there are across and down. `plate` is the first of them.
export const RECTS = {
  sedan: { size: [1024, 976], plate: PLATE, plates: [0, 4, 10] },
  jeepney: {
    size: [2048, 1136], plate: [0, 1024, 256, 96], plates: [1024, 7, 1], side: [0, 128, 2048, 384], route: [288, 0, 880, 112], rear: [1184, 0, 640, 112],
    door: [0, 528, 512, 384], visor: [928, 528, 1120, 128], panel: [928, 672, 512, 256],
  },
  tricycle: { size: [1024, 720], plate: [0, 512, 256, 96], plates: [512, 4, 2], side: [0, 112, 384, 384], front: [656, 112, 368, 384], roof: [288, 0, 736, 96] },
  truck: { size: [1024, 368], plate: [0, 256, 256, 96], plates: [256, 4, 1], door: [288, 0, 480, 128], tail: [0, 128, 768, 120] },
  bus: { size: [2048, 624], plate: [0, 512, 256, 96], plates: [512, 7, 1], route: [288, 0, 768, 120], side: [0, 128, 1400, 240], stripe: [1424, 128, 560, 240] },
};

// [left, bottom, right, top] texture coordinates of a named area.
export function uvOf(kind, name) {
  const { size: [w, h], [name]: [x, y, rw, rh] } = RECTS[kind];
  return [x / w, 1 - (y + rh) / h, (x + rw) / w, 1 - y / h];
}

// From the first number plate to number `n`, in texture coordinates.
export function plateShift(kind, n) {
  const { size: [w, h], plates: [, across, down] } = RECTS[kind];
  const i = n % (across * down);
  return [((i % across) * PLATE[2]) / w, (-Math.floor(i / across) * PLATE[3]) / h, 0];
}

const SIGN = '"Arial Black", "Helvetica Neue", Arial, sans-serif';

function text(g, words, x, y, size, fill, { stroke, width = size * 0.12, font = SIGN, weight = 900, max } = {}) {
  g.font = `${weight} ${size}px ${font}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = width;
    g.strokeText(words, x, y, max);
  }
  g.fillStyle = fill;
  g.fillText(words, x, y, max);
}

function box(g, [x, y, w, h], fill) {
  g.fillStyle = fill;
  g.fillRect(x, y, w, h);
}

function gradient(g, [x, y, w, h], stops, down = true) {
  const fill = g.createLinearGradient(x, y, down ? x : x + w, down ? y + h : y);
  stops.forEach((color, i) => fill.addColorStop(i / (stops.length - 1), color));
  box(g, [x, y, w, h], fill);
}

function star(g, x, y, r, fill, points = 5, inner = 0.42) {
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (Math.PI * i) / points - Math.PI / 2;
    const d = i % 2 ? r * inner : r;
    g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

function rays(g, [x, y, w, h], cx, cy, count, color) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count;
    const b = a + Math.PI / count;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(a) * w, cy + Math.sin(a) * w);
    g.lineTo(cx + Math.cos(b) * w, cy + Math.sin(b) * w);
    g.fill();
  }
  g.restore();
}

// Layered speed stripes that swoop from one end to the other.
function swoosh(g, [x, y, w, h], colors) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  colors.forEach((color, i) => {
    const o = i * h * 0.085;
    g.beginPath();
    g.moveTo(x, y + h * 0.98 - o * 0.5);
    g.bezierCurveTo(x + w * 0.25, y + h * 0.9 - o, x + w * 0.5, y + h * 0.75 - o, x + w, y + h * 0.18 - o * 0.4);
    g.lineTo(x + w, y + h * 0.27 - o * 0.4);
    g.bezierCurveTo(x + w * 0.55, y + h * 0.86 - o, x + w * 0.3, y + h * 0.98 - o, x, y + h * 1.05 - o * 0.5);
    g.fillStyle = color;
    g.fill();
  });
  g.restore();
}

function plate(g, [x, y, w, h], number) {
  box(g, [x, y, w, h], '#e9e8e0');
  g.strokeStyle = '#23262a';
  g.lineWidth = 5;
  g.strokeRect(x + 6, y + 6, w - 12, h - 12);
  text(g, number, x + w / 2, y + h / 2 + 4, 58, '#1b1e22', { font: '"Arial Narrow", Arial, sans-serif', weight: 700, max: w - 32 });
}

// Invented numbers, all different.
const LETTERS = 'BCDFGHJKLMNPRSTVXZ';
const letters = (i) => [7, 5, 11].map((step, k) => LETTERS[(i * step + 3 + k * 4) % LETTERS.length]).join('');
const digits = (i, count) => String((i * 3571 + 4172) % 10 ** count).padStart(count, '0');
function plates(g, kind) {
  const [top, across, down] = RECTS[kind].plates;
  for (let i = 0; i < across * down; i++) {
    const number = kind === 'tricycle' ? `${digits(i, 4)} TX` : `${letters(i)} ${digits(i, kind === 'sedan' ? 4 : 3)}`;
    plate(g, [(i % across) * PLATE[2], top + Math.floor(i / across) * PLATE[3], PLATE[2], PLATE[3]], number);
  }
}

const DRAW = {
  sedan: () => {},
  jeepney(g, r) {
    const { side, route, rear, door, visor, panel } = r;
    // Side panel: sunset, stripes, name.
    gradient(g, side, ['#0d2f7a', '#1857b8', '#d8371f', '#f3b01b']);
    rays(g, side, side[0] + side[2] * 0.5, side[1] + side[3] * 1.05, 44, 'rgba(255,221,120,0.16)');
    swoosh(g, side, ['#f6f2e4', '#e8b21a', '#c8181e', '#f6f2e4', '#0b1f55']);
    text(g, 'HARI NG KALSADA', side[0] + side[2] * 0.47, side[1] + side[3] * 0.4, 150, '#ffd437', { stroke: '#7a0f12', width: 26, font: 'Georgia, serif', max: 1420 });
    for (const [x, y, s] of [[0.06, 0.3, 46], [0.12, 0.62, 28], [0.9, 0.62, 44], [0.95, 0.82, 26], [0.86, 0.86, 22]]) star(g, side[0] + side[2] * x, side[1] + side[3] * y, s, '#fdf3cf');
    for (const y of [side[1], side[1] + side[3] - 16]) box(g, [side[0], y, side[2], 16], '#f3d35a');
    // Boards.
    box(g, route, '#f7f4e6');
    box(g, [route[0], route[1], route[2], 8], '#c8181e');
    box(g, [route[0], route[1] + route[3] - 8, route[2], 8], '#c8181e');
    text(g, 'COGEO - TANAY', route[0] + route[2] / 2, route[1] + route[3] / 2 + 4, 82, '#123a9a', { max: route[2] - 40 });
    box(g, rear, '#f2c21c');
    text(g, 'VIA SAMPALOC', rear[0] + rear[2] / 2, rear[1] + rear[3] / 2 + 4, 66, '#a01318', { max: rear[2] - 40 });
    // Cab door.
    gradient(g, door, ['#1857b8', '#0d2f7a']);
    rays(g, door, door[0] + door[2] / 2, door[1] + door[3] / 2, 24, 'rgba(255,212,55,0.35)');
    star(g, door[0] + door[2] / 2, door[1] + door[3] / 2, 120, '#ffd437');
    star(g, door[0] + door[2] / 2, door[1] + door[3] / 2, 78, '#c8181e');
    // Visor over the windscreen and small body panels.
    gradient(g, visor, ['#c8181e', '#8f0f14']);
    text(g, 'LAKBAY RIZAL', visor[0] + visor[2] / 2, visor[1] + visor[3] / 2 + 4, 88, '#ffe28a', { stroke: '#3d0508', width: 12, font: 'Georgia, serif', max: visor[2] - 60 });
    gradient(g, panel, ['#d8371f', '#f3b01b'], false);
    swoosh(g, panel, ['#0d2f7a', '#f6f2e4', '#1857b8']);
    star(g, panel[0] + panel[2] * 0.78, panel[1] + panel[3] * 0.72, 40, '#fdf3cf');
  },
  tricycle(g, r) {
    const { side, front, roof } = r;
    gradient(g, side, ['#0c7a52', '#0a5c40']);
    swoosh(g, side, ['#f4f1e2', '#f2c21c', '#c8181e', '#f4f1e2']);
    text(g, 'BRGY. MALIGAYA', side[0] + side[2] * 0.5, side[1] + side[3] * 0.24, 62, '#f7e9a8', { stroke: '#06301f', max: side[2] - 50 });
    text(g, '047', side[0] + side[2] * 0.36, side[1] + side[3] * 0.5, 120, '#ffffff', { stroke: '#06301f' });
    gradient(g, front, ['#0c7a52', '#0a5c40']);
    rays(g, front, front[0] + front[2] / 2, front[1] + front[3], 26, 'rgba(242,194,28,0.6)');
    text(g, '047', front[0] + front[2] / 2, front[1] + front[3] * 0.4, 130, '#ffffff', { stroke: '#06301f' });
    box(g, roof, '#f2c21c');
    text(g, 'TRICYCLE 047', roof[0] + roof[2] / 2, roof[1] + roof[3] / 2 + 4, 70, '#0a4c35', { max: roof[2] - 40 });
  },
  truck(g, { door, tail }) {
    box(g, door, '#f1efe6');
    text(g, 'M. SALONGA', door[0] + door[2] / 2, door[1] + 46, 52, '#1c4d2b', { max: door[2] - 30 });
    text(g, 'GULAY AT PRUTAS', door[0] + door[2] / 2, door[1] + 94, 32, '#1c4d2b', { max: door[2] - 30 });
    box(g, tail, '#f2c21c');
    text(g, 'INGAT SA BIYAHE', tail[0] + tail[2] / 2, tail[1] + tail[3] / 2 + 4, 78, '#8f1216', { max: tail[2] - 40 });
  },
  bus(g, { route, side, stripe }) {
    box(g, route, '#0a0c0e');
    text(g, 'TANAY - CUBAO', route[0] + route[2] / 2, route[1] + route[3] / 2 + 4, 84, '#ffb422', { max: route[2] - 60 });
    gradient(g, side, ['#f4f3ee', '#e6e7e4']);
    swoosh(g, side, ['#0b3f7a', '#2f8fd0', '#f2b21a']);
    text(g, 'AMIHAN TRANSIT', side[0] + side[2] * 0.42, side[1] + side[3] * 0.36, 130, '#0b3f7a', { max: side[2] * 0.74, font: 'Georgia, serif' });
    box(g, stripe, '#f4f3ee');
    text(g, '4107', stripe[0] + stripe[2] / 2, stripe[1] + stripe[3] / 2, 150, '#0b3f7a');
  },
};

export function drawDecals(kind) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = RECTS[kind].size;
  const g = canvas.getContext('2d');
  if (!g) throw new Error(`No 2D canvas for the ${kind} decals`);
  DRAW[kind](g, RECTS[kind]);
  plates(g, kind);
  box(g, [canvas.width - 8, canvas.height - 8, 8, 8], '#fff'); // parts without a sign point here
  return canvas;
}
