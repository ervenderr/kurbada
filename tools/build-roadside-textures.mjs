// node tools/build-roadside-textures.mjs: makes the leaf atlas and the building surfaces in public/assets/roadside/.
// Photographs come from Poly Haven (CC0); cogon, banana, coconut, bamboo and hollow block are drawn here.
// The drawing runs in Chrome, so nothing needs installing.
import { mkdir, writeFile } from 'node:fs/promises';
import { openPage } from './chrome.mjs';
import { CELLS, ATLAS, SURFACES, SURFACE_SIZE } from '../src/roadside/atlas.js';

const OUT = new URL('../public/assets/roadside/', import.meta.url);
const LEAVES = {
  island: ['island_tree_02', 'leaves_diff', 'leaves_alpha'], anthurium: ['anthurium_botany_01', 'Diffuse', 'Alpha'],
  jacaranda: ['jacaranda_tree', 'leaves_diff', 'leaves_alpha'], fern: ['fern_02', 'Diffuse', 'Alpha'],
  pachira: ['pachira_aquatica_01', 'leaves_diff', 'leaves_alpha'], heart: ['shrub_03', 'Diffuse', 'Alpha'],
  nettle: ['shrub_01', 'Diffuse', 'Alpha'],
};
const BARKS = { barkPale: 'bark_platanus', barkDark: 'japanese_camphor_bark', barkPalm: 'palm_tree_bark' };

async function get(url) {
  const response = await fetch(url, { headers: { 'User-Agent': 'asset-fetch' } });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response;
}
const files = async (id) => (await get(`https://api.polyhaven.com/files/${id}`)).json();
const dataUrl = async (entry) => {
  const { url } = entry['1k'].jpg ?? entry['1k'].png;
  return `data:image/${url.endsWith('png') ? 'png' : 'jpeg'};base64,${Buffer.from(await (await get(url)).arrayBuffer()).toString('base64')}`;
};

const images = {};
for (const [name, [id, color, alpha]] of Object.entries(LEAVES)) {
  const f = await files(id);
  images[name] = await dataUrl(f[color]);
  images[`${name}Alpha`] = await dataUrl(f[alpha]);
}
for (const [name, id] of Object.entries(BARKS)) images[name] = await dataUrl((await files(id)).Diffuse);
for (const { name, photo } of SURFACES) {
  if (!photo) continue;
  const f = await files(photo);
  images[`s_${name}`] = await dataUrl(f.Diffuse);
  images[`n_${name}`] = await dataUrl(f.nor_gl);
}

// Everything below runs in the page.
async function paint(CELLS, ATLAS, SURFACES, SIZE) {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const range = (a, b) => a + (b - a) * rnd();
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const load = async (name) => {
    const image = new Image();
    image.src = window.src[name];
    await image.decode();
    return image;
  };
  const cut = {};
  for (const name of ['island', 'anthurium', 'jacaranda', 'fern', 'pachira', 'heart', 'nettle']) {
    const [color, alpha] = [await load(name), await load(`${name}Alpha`)];
    const c = canvas(1024, 1024);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(alpha, 0, 0, 1024, 1024);
    const a = g.getImageData(0, 0, 1024, 1024).data;
    g.clearRect(0, 0, 1024, 1024);
    g.drawImage(color, 0, 0, 1024, 1024);
    const d = g.getImageData(0, 0, 1024, 1024);
    for (let i = 0; i < d.data.length; i += 4) d.data[i + 3] = a[i] > 110 ? 255 : 0;
    g.putImageData(d, 0, 0);
    cut[name] = c;
  }
  // One leaf cut from a photo, turned so its stem is at the bottom. Rectangles are in 494ths of the photo.
  const leaf = (name, x0, y0, x1, y1, turn = 0) => {
    const k = 1024 / 494;
    const [w, h] = [(x1 - x0) * k, (y1 - y0) * k];
    const side = turn % 180 !== 0;
    const c = canvas(side ? h : w, side ? w : h);
    const g = c.getContext('2d');
    g.translate(c.width / 2, c.height / 2);
    g.rotate((turn * Math.PI) / 180);
    g.drawImage(cut[name], x0 * k, y0 * k, w, h, -w / 2, -h / 2, w, h);
    return c;
  };
  const island = [leaf('island', 6, 8, 75, 200), leaf('island', 80, 10, 170, 196), leaf('island', 252, 23, 324, 184), leaf('island', 6, 308, 94, 484), leaf('island', 104, 284, 178, 492), leaf('island', 204, 296, 280, 490)];
  const long = [leaf('anthurium', 236, 12, 488, 116, -90), leaf('anthurium', 16, 356, 362, 478, -90), leaf('anthurium', 380, 200, 462, 464)];
  const feather = [leaf('jacaranda', 80, 8, 490, 234, -90)];
  const hearts = [leaf('heart', 14, 152, 154, 316), leaf('heart', 232, 298, 374, 466), leaf('heart', 156, 60, 250, 178)];
  const nettles = [leaf('nettle', 212, 8, 338, 200), leaf('nettle', 98, 206, 234, 400), leaf('nettle', 348, 192, 458, 370)];
  const palmate = [leaf('pachira', 18, 18, 232, 270), leaf('pachira', 244, 14, 440, 226)];
  const fronds = [leaf('fern', 160, 8, 218, 382), leaf('fern', 58, 54, 128, 468)];

  const layer = canvas(ATLAS, ATLAS);
  const g = layer.getContext('2d');
  const inside = (name, draw) => {
    const [x, y, w, h] = CELLS[name];
    g.save();
    g.beginPath();
    g.rect(x + 2, y + 2, w - 4, h - 4);
    g.clip();
    g.translate(x, y);
    draw(w, h);
    g.restore();
    g.filter = 'none';
  };
  // Draws `image` with its stem end at (x, y), `length` long, leaning `angle` from straight up.
  const stamp = (image, x, y, length, angle, filter = 'none', squash = 1) => {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.filter = filter;
    const w = (image.width / image.height) * length * squash;
    g.drawImage(image, -w / 2, -length, w, length);
    g.restore();
  };
  const curve = (points, width, style) => {
    g.strokeStyle = style;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(...points[0]);
    g.quadraticCurveTo(...points[1], ...points[2]);
    g.stroke();
  };

  // Calls `draw` unless a leaf would cross the cell's edge, which would show as a straight cut.
  const whole = (w, h, x, y, long, a, rim, draw) => {
    const end = [x + Math.sin(a) * long, y - Math.cos(a) * long];
    if (Math.min(x, y, ...end) > rim && Math.max(x, end[0]) < w - rim && Math.max(y, end[1]) < h - rim) draw(long);
  };

  // A leafy branch: twigs fan out from the bottom middle, dark leaves at the back and light ones in front.
  const branch = (leaves, { twigs, perTwig, size, tint, spread = 1.25, turn = 0.9 }) => (w, h) => {
    const all = [];
    for (let t = 0; t < twigs; t++) {
      const a = (t / (twigs - 1) - 0.5) * 2 * spread + range(-0.1, 0.1);
      const reach = h * range(0.52, 0.72) * (1 - Math.abs(a) * 0.12);
      const tip = [w / 2 + Math.sin(a) * reach, h * 0.86 - Math.cos(a) * reach];
      const bend = [w / 2 + Math.sin(a * 0.5) * reach * 0.6, h * 0.86 - Math.cos(a * 0.5) * reach * 0.6];
      curve([[w / 2, h], bend, tip], w * 0.008, '#4c4a2c');
      for (let i = 0; i < perTwig; i++) {
        const f = 0.25 + (0.75 * (i + rnd())) / perTwig;
        const at = (k) => (1 - f) ** 2 * [w / 2, h][k] + 2 * f * (1 - f) * bend[k] + f * f * tip[k];
        all.push([at(0), at(1), a + (i % 2 ? 1 : -1) * range(0.2, turn), rnd()]);
      }
    }
    all.sort((p, q) => p[3] - q[3]);
    for (const [x, y, a, z] of all) whole(w, h, x, y, w * size * range(0.75, 1.15), a, w * 0.04, (long) => stamp(pick(leaves), x, y, long, a, tint(0.55 + z * 0.6), range(0.7, 1.05)));
  };
  // A piece of tree crown about a metre across: small leaves along side twigs, filling a ragged oval.
  const spray = (leaves, { twigs, perTwig, size, narrow = 1, droop = 0.25, tint }) => (w, h) => {
    const all = [];
    curve([[w / 2, h], [w * 0.48, h * 0.6], [w / 2, h * 0.2]], w * 0.009, '#4c4a2c');
    for (let t = 0; t < twigs; t++) {
      const f = (t + 0.5) / twigs;
      const side = t % 2 ? 1 : -1;
      const foot = [w / 2, h * (0.95 - 0.62 * f)];
      const a = side * (1.75 - 1.6 * f) + range(-0.15, 0.15); // the lowest twigs hang, the top ones stand
      const reach = 0.43 * range(0.8, 1.05);
      const tip = [w / 2 + Math.sin(a) * reach * w, h * 0.52 - Math.cos(a) * reach * h];
      const bend = [(foot[0] + tip[0]) / 2, (foot[1] + tip[1]) / 2 - h * 0.05];
      curve([foot, bend, tip], w * 0.005, '#55522f');
      const along = Math.atan2(tip[0] - foot[0], foot[1] - tip[1]);
      for (let i = 0; i < perTwig; i++) {
        const g = 0.12 + (0.88 * (i + rnd())) / perTwig;
        const at = (k) => (1 - g) ** 2 * foot[k] + 2 * g * (1 - g) * bend[k] + g * g * tip[k];
        const turn = along + (i % 2 ? 1 : -1) * range(0.15, 1.15);
        all.push([at(0) + range(-1, 1) * w * 0.03, at(1) + range(-1, 1) * h * 0.03, turn + (Math.sign(turn) * Math.PI - turn) * droop * rnd(), rnd()]);
      }
    }
    all.sort((p, q) => p[3] - q[3]);
    for (const [x, y, a, z] of all) whole(w, h, x, y, w * size * range(0.75, 1.15), a, 12, (long) => stamp(pick(leaves), x, y, long, a, tint(0.68 + z * 0.4), narrow * range(0.75, 1.05)));
  };
  inside('broad', spray(island, { twigs: 15, perTwig: 26, size: 0.1, tint: (b) => `hue-rotate(${range(0, 16)}deg) saturate(${range(0.7, 0.92)}) brightness(${b * 1.05})` }));
  inside('glossy', spray(long, { twigs: 13, perTwig: 17, size: 0.17, narrow: 0.62, droop: 0.5, tint: (b) => `hue-rotate(${range(-16, -4)}deg) saturate(${range(0.7, 0.95)}) brightness(${b * 1.6})` }));
  inside('feather', spray(feather, { twigs: 11, perTwig: 6, size: 0.26, droop: 0.15, tint: (b) => `saturate(0.95) hue-rotate(4deg) brightness(${b * 1.05})` }));
  inside('cassava', branch(palmate, { twigs: 6, perTwig: 5, size: 0.34, turn: 0.9, tint: (b) => `saturate(1.05) brightness(${b * 1.5})` }));
  inside('weeds', branch(nettles, { twigs: 9, perTwig: 9, size: 0.17, spread: 1.05, tint: (b) => `saturate(1.05) brightness(${b * 0.85})` }));
  inside('bougainvillea', (w, h) => {
    branch(island, { twigs: 7, perTwig: 12, size: 0.13, tint: (b) => `hue-rotate(25deg) brightness(${b})` })(w, h);
    for (let i = 0; i < 150; i++) {
      const a = range(-1.3, 1.3);
      const r = h * range(0.25, 0.8);
      const [x, y] = [w / 2 + Math.sin(a) * r * 0.85, h * 0.9 - Math.cos(a) * r];
      for (let p = 0; p < 3; p++) {
        g.fillStyle = `hsl(${range(312, 328)} ${range(55, 72)}% ${range(34, 54)}%)`;
        g.beginPath();
        g.ellipse(x + Math.cos(p * 2.1) * 6, y + Math.sin(p * 2.1) * 6, 9, 6, p * 2.1, 0, 7);
        g.fill();
      }
    }
  });
  // A mat of creepers with a ragged outline: thick in the middle, single runners at the edges.
  inside('vines', (w, h) => {
    const all = [];
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2;
      const reach = range(0.55, 0.93) * (0.88 + 0.12 * Math.sin(a * 5 + 1));
      const tip = [w / 2 + Math.cos(a) * reach * w * 0.5, h / 2 + Math.sin(a) * reach * h * 0.5];
      curve([[w / 2, h / 2], [w / 2 + Math.cos(a + 0.3) * reach * w * 0.25, h / 2 + Math.sin(a + 0.3) * reach * h * 0.25], tip], 2, '#5a5a30');
      for (let k = 0; k < 34; k++) {
        const f = Math.sqrt(rnd());
        all.push([w / 2 + (tip[0] - w / 2) * f + range(-10, 10), h / 2 + (tip[1] - h / 2) * f + range(-10, 10), Math.PI + range(-1.3, 1.3), rnd(), 1 - 0.35 * f]);
      }
    }
    all.sort((p, q) => p[3] - q[3]);
    for (const [x, y, a, z, k] of all) stamp(pick(hearts), x, y - 14, 36 * k * range(0.7, 1.25), a, `hue-rotate(${range(14, 36)}deg) saturate(0.95) brightness(${0.42 + z * 0.5})`);
  });
  // Cogon and other tall grass: long thin arching blades, green at the foot and straw at the tips.
  const blades = (count, { height, lean, dry, plumes = 0, width = 5 }) => (w, h) => {
    for (let i = 0; i < count; i++) {
      const z = i / count;
      const x = w * range(0.05, 0.95);
      const foot = h * (1 - 0.1 * rnd() * (0.3 + (2 * Math.abs(x - w / 2)) / w)); // an uneven bottom edge
      const top = h * height * range(0.5, 1) * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(0.92, Math.max(0.08, x / w))) ** 0.6);
      const reach = ((x - w / 2) * 0.3 + range(-1, 1) * w * lean) * (top / h);
      const tip = [x + reach, h - top];
      const mid = [x + reach * 0.25, h - top * 0.68];
      const old = rnd() < dry;
      const light = 17 + z * 24;
      const ink = g.createLinearGradient(0, h, 0, h - top);
      const hue = old ? range(40, 50) : range(68, 94);
      ink.addColorStop(0, `hsl(${hue} 26% ${light * 0.72}%)`);
      ink.addColorStop(0.55, `hsl(${hue} ${range(24, 36)}% ${light}%)`);
      ink.addColorStop(1, `hsl(${range(46, 76)} 30% ${light + 8}%)`);
      g.fillStyle = ink;
      const half = width * range(0.6, 1.2);
      g.beginPath();
      g.moveTo(x - half, foot);
      g.quadraticCurveTo(mid[0] - half, mid[1], ...tip);
      g.quadraticCurveTo(mid[0] + half, mid[1], x + half, foot);
      g.fill();
    }
    for (let i = 0; i < plumes; i++) {
      const x = w / 2 + range(-0.36, 0.36) * w;
      const lean2 = range(-0.14, 0.14);
      const top = h * range(0.72, 0.97);
      const tip = [x + lean2 * w, h - top];
      curve([[x, h], [x, h - top * 0.6], tip], 2.5, '#9a8f5c');
      const side = Math.sign(lean2);
      const long = h * range(0.13, 0.2);
      for (let k = 0; k < 130; k++) { // fine hairs that all trail to one side
        const f = rnd();
        const [px, py] = [tip[0] - lean2 * f * 60, tip[1] + f * long];
        const hair = range(6, 17) * Math.sin(0.35 + f * 2.5);
        curve([[px, py], [px + side * hair * 0.6 + range(-4, 4), py - hair * 0.5], [px + side * hair + range(-3, 3), py + hair * 0.35]], 1.3, `hsl(${range(34, 46)} ${range(20, 34)}% ${range(50, 74)}%)`);
      }
    }
  };
  inside('cogonA', blades(330, { height: 0.99, lean: 0.2, dry: 0.2, width: 3.2 }));
  inside('cogonB', blades(290, { height: 0.95, lean: 0.27, dry: 0.4, width: 3.6 }));
  inside('plumes', blades(260, { height: 0.72, lean: 0.26, dry: 0.4, plumes: 17, width: 3.2 }));
  // Short grass lying over the ground, seen from above, with a ragged edge.
  inside('turf', (w, h) => {
    for (let i = 0; i < 9000; i++) {
      const [u, t] = [range(-1, 1), range(-1, 1)];
      if (u ** 4 + t ** 4 > 0.75 + 0.2 * Math.sin(u * 9 + t * 5)) continue;
      const [x, y] = [w / 2 + u * w * 0.45, h / 2 + t * h * 0.4];
      const [long, turn] = [range(9, 24), rnd() * Math.PI * 2];
      const z = i / 9000;
      curve([[x, y], [x + Math.cos(turn) * long * 0.5, y + Math.sin(turn) * long * 0.5 + 2], [x + Math.cos(turn + 0.5) * long, y + Math.sin(turn + 0.5) * long]], range(1.2, 2.6), `hsl(${rnd() < 0.3 ? range(40, 50) : range(66, 92)} ${range(22, 34)}% ${17 + z * 18 + range(-3, 3)}%)`);
    }
  });
  inside('fernA', (w, h) => stamp(fronds[0], w / 2, h, h * 0.99, 0, 'saturate(1.15) brightness(1.55)', (w * 0.94) / ((fronds[0].width / fronds[0].height) * h)));
  inside('fernB', (w, h) => stamp(fronds[1], w / 2, h, h * 0.99, 0, 'saturate(1.15) brightness(1.65)', (w * 0.94) / ((fronds[1].width / fronds[1].height) * h)));
  inside('gabi', (w, h) => stamp(hearts[0], w / 2, h, h * 0.98, 0, 'hue-rotate(32deg) saturate(0.9) brightness(0.72)', 0.98));
  // Bamboo: thin twigs carrying drooping, pointed leaves.
  inside('bamboo', (w, h) => {
    const all = [];
    for (let t = 0; t < 13; t++) {
      const a = (t / 12 - 0.5) * 2.7;
      const reach = h * range(0.55, 0.85);
      const tip = [w / 2 + Math.sin(a) * reach * 0.62, h * 0.92 - Math.cos(a) * reach];
      curve([[w / 2, h], [w / 2 + Math.sin(a) * reach * 0.3, h * 0.9 - reach * 0.55], tip], 2.5, '#7c7c3c');
      for (let i = 0; i < 17; i++) {
        const f = 0.2 + 0.8 * rnd();
        all.push([w / 2 + (tip[0] - w / 2) * f, h * 0.95 + (tip[1] - h * 0.95) * f, a + range(-1.4, 1.4), rnd()]);
      }
    }
    all.sort((p, q) => p[3] - q[3]);
    for (const [x, y, a, z] of all) {
      const l = range(46, 92);
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.fillStyle = `hsl(${range(70, 92)} ${range(34, 50)}% ${18 + z * 26}%)`;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(7, -l * 0.4, 0, -l);
      g.quadraticCurveTo(-7, -l * 0.4, 0, 0);
      g.fill();
      g.restore();
    }
  });
  // Banana leaf: a broad blade with a pale rib, fine side veins and wind tears.
  inside('banana', (w, h) => {
    const half = (f) => w * 0.47 * Math.min(1, Math.sin(Math.PI * Math.min(1, 0.004 + f * 0.97)) ** 0.5);
    for (const side of [-1, 1]) {
      let gap = 0;
      for (let y = 6; y < h - 30; y += 1) {
        const f = y / h;
        if (gap > 0) gap--;
        else if (rnd() < 0.022) gap = range(3, 9);
        const reach = gap > 0 ? half(f) * range(0.12, 0.5) : half(f);
        const l = 31 + Math.sin(y * 0.55) * 2.4 + range(-1.6, 1.6);
        g.strokeStyle = `hsl(${88 + Math.sin(y * 0.02) * 5} 50% ${l}%)`;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(w / 2, y + 14);
        g.quadraticCurveTo(w / 2 + side * reach * 0.6, y + 4, w / 2 + side * reach, y - 8);
        g.stroke();
        if (reach === half(f) && rnd() < 0.5) {
          g.fillStyle = `hsl(48 45% ${range(28, 46)}%)`;
          g.fillRect(w / 2 + side * reach - 2, y - 9, 4, 3);
        }
      }
    }
    curve([[w / 2, h], [w / 2, h / 2], [w / 2, 10]], 9, 'hsl(72 45% 52%)');
    curve([[w / 2 + 3, h], [w / 2 + 3, h / 2], [w / 2 + 2, 10]], 3, 'hsl(80 40% 34%)');
  });
  // Coconut frond: a rib with long narrow leaflets, seen from above.
  inside('coconut', (w, h) => {
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < 62; i++) {
        const f = (i + pass * 0.5) / 62;
        const y = h * (0.94 - 0.9 * f);
        const reach = w * 0.485 * Math.min(1, Math.sin(Math.PI * (0.12 + f * 0.875)) ** 0.55);
        for (const side of [-1, 1]) {
          g.fillStyle = `hsl(${range(74, 92)} ${range(38, 50)}% ${(pass ? 27 : 17) + range(-4, 8)}%)`;
          const tip = [w / 2 + side * reach * range(0.85, 1), y - h * 0.075 * (0.4 + f) + pass * 5];
          g.beginPath();
          g.moveTo(w / 2, y);
          g.quadraticCurveTo(w / 2 + side * reach * 0.5, y - h * 0.036 - 3, ...tip);
          g.quadraticCurveTo(w / 2 + side * reach * 0.5, y - h * 0.036 + 3.5, w / 2, y + 4);
          g.fill();
        }
      }
    }
    curve([[w / 2, h], [w / 2, h / 2], [w / 2, h * 0.03]], 7, 'hsl(58 42% 42%)');
  });
  // Trunks fill their whole cell, so they are never see-through.
  const bark = async (name, photo, filter) => {
    const image = await load(photo);
    inside(name, (w, h) => {
      g.filter = filter;
      g.drawImage(image, 0, 0, (1024 * w) / h, 1024, 0, 0, w, h);
    });
  };
  await bark('barkPale', 'barkPale', 'brightness(1.5) saturate(0.8)');
  await bark('barkDark', 'barkDark', 'brightness(1.1) saturate(0.75)');
  await bark('barkPalm', 'barkPalm', 'brightness(1.35) saturate(0.6)');
  inside('culm', (w, h) => {
    const ink = g.createLinearGradient(0, 0, w, 0);
    for (const [at, l] of [[0, 26], [0.35, 46], [0.7, 38], [1, 24]]) ink.addColorStop(at, `hsl(68 42% ${l}%)`);
    g.fillStyle = ink;
    g.fillRect(0, 0, w, h);
    for (let y = 64; y < h; y += 128) {
      g.fillStyle = 'hsl(50 30% 62%)';
      g.fillRect(0, y - 5, w, 4);
      g.fillStyle = 'hsl(50 30% 20%)';
      g.fillRect(0, y - 1, w, 4);
    }
  });
  inside('bananaStem', (w, h) => {
    for (let x = 0; x < w; x += 2) {
      g.fillStyle = `hsl(${range(54, 76)} ${range(24, 38)}% ${range(28, 46)}%)`;
      g.fillRect(x, 0, 2, h);
    }
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `hsl(28 ${range(25, 40)}% ${range(14, 28)}% / 0.6)`;
      g.fillRect(rnd() * w, rnd() * h, range(3, 14), range(30, 190));
    }
  });

  // Colour bleeds out past the leaf edges, so small mip levels do not turn pale or black.
  const color = canvas(ATLAS, ATLAS);
  const cg = color.getContext('2d');
  cg.fillStyle = '#4a5c28';
  cg.fillRect(0, 0, ATLAS, ATLAS);
  for (const [name, [x, y, w, h]] of Object.entries(CELLS)) {
    cg.save();
    cg.beginPath();
    cg.rect(x, y, w, h);
    cg.clip();
    for (const blur of name === 'bougainvillea' ? [6, 3, 1] : [24, 10, 4, 2, 1]) {
      cg.filter = `blur(${blur}px)`;
      for (let i = 0; i < 4; i++) cg.drawImage(layer, x, y, w, h, x, y, w, h);
    }
    cg.filter = 'none';
    cg.drawImage(layer, x, y, w, h, x, y, w, h);
    cg.restore();
  }
  const alpha = canvas(ATLAS, ATLAS);
  const ag = alpha.getContext('2d');
  const d = g.getImageData(0, 0, ATLAS, ATLAS);
  for (let i = 0; i < d.data.length; i += 4) {
    d.data[i] = d.data[i + 1] = d.data[i + 2] = d.data[i + 3];
    d.data[i + 3] = 255;
  }
  ag.putImageData(d, 0, 0);

  // Building surfaces: one square per layer, stacked, for a texture array.
  const surface = canvas(SIZE, SIZE * SURFACES.length);
  const normal = canvas(SIZE, SIZE * SURFACES.length);
  const [sg, ng] = [surface.getContext('2d'), normal.getContext('2d')];
  for (const [i, { name, photo, filter = 'none', blocks }] of SURFACES.entries()) {
    const y = i * SIZE;
    for (const [c, key, flat] of [[sg, 's', '#ffffff'], [ng, 'n', '#8080ff']]) {
      c.fillStyle = flat;
      c.fillRect(0, y, SIZE, SIZE);
      if (!photo) continue;
      c.save();
      c.beginPath();
      c.rect(0, y, SIZE, SIZE);
      c.clip();
      c.filter = key === 's' ? filter : 'none';
      c.drawImage(await load(`${key}_${name}`), 0, y, SIZE, SIZE);
      c.restore();
    }
    if (!blocks) continue;
    // Hollow blocks, 40 x 20 cm: five courses and two and a half blocks to the metre.
    const [bw, bh] = [SIZE / 2, SIZE / 4];
    for (let r = 0; r < 4; r++) {
      for (let c = -1; c < 3; c++) {
        const x = c * bw + (r % 2 ? bw / 2 : 0);
        sg.fillStyle = `rgb(${range(0, 1) > 0.5 ? '255 255 255' : '0 0 0'} / ${range(0, 0.13)})`;
        const [rx, w] = [Math.max(0, x), Math.min(SIZE, x + bw) - Math.max(0, x)];
        if (w <= 0) continue;
        sg.fillRect(rx, y + r * bh, w, bh);
        sg.fillStyle = 'rgb(60 58 54 / 0.55)';
        sg.fillRect(rx, y + r * bh, w, 6);
        if (x >= 0) sg.fillRect(x, y + r * bh, 6, bh);
        ng.fillStyle = '#80b0e0';
        ng.fillRect(rx, y + r * bh + 6, w, 3);
        ng.fillStyle = '#8050e0';
        ng.fillRect(rx, y + r * bh, w, 3);
        if (x >= 0) {
          ng.fillStyle = '#b080e0';
          ng.fillRect(x, y + r * bh, 3, bh);
          ng.fillStyle = '#5080e0';
          ng.fillRect(x + 6, y + r * bh, 3, bh);
        }
      }
    }
  }
  return {
    'leaves.webp': color.toDataURL('image/webp', 0.86), 'leaves-alpha.webp': alpha.toDataURL('image/webp', 0.8),
    'surfaces.webp': surface.toDataURL('image/webp', 0.84), 'surfaces-normal.webp': normal.toDataURL('image/webp', 0.86),
  };
}

const page = await openPage('about:blank');
try {
  await page.evaluate('window.src = {}; 0');
  for (const [name, url] of Object.entries(images)) await page.evaluate(`window.src[${JSON.stringify(name)}] = ${JSON.stringify(url)}; 0`);
  const out = await page.evaluate(`(${paint})(${[CELLS, ATLAS, SURFACES, SURFACE_SIZE].map((v) => JSON.stringify(v)).join(',')})`);
  await mkdir(OUT, { recursive: true });
  for (const [name, url] of Object.entries(out)) {
    const bytes = Buffer.from(url.split(',')[1], 'base64');
    await writeFile(new URL(name, OUT), bytes);
    console.log(name, `${Math.round(bytes.length / 1024)} KB`);
  }
} finally {
  await page.close();
}
