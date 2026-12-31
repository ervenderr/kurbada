// One sheet with every sign, tarpaulin and shop front, drawn at load. All names are invented.
import * as THREE from 'three';

const SIZE = 2048;
const TARP = { w: 512, h: 256 };
const FONT = 'Arial Black, Impact, Arial, sans-serif';

const SHOPS = [
  ['ALING CORING', 'SARI-SARI STORE', '#c8102e', '#ffe14a'], ['TINDAHAN NI', 'MANG ISKO', '#0b6b3a', '#ffffff'], ['JHEN-JHEN STORE', 'E-LOAD NA DITO!', '#1746a2', '#ffe14a'],
  ['KA BERTING', 'STORE & BIGASAN', '#f2b705', '#7a1010'], ['3 MARIAS', 'SARI-SARI STORE', '#8a1c7c', '#ffffff'], ['NANAY LUZ', 'LUTONG ULAM', '#e8590c', '#ffffff'],
];
const CAFES = [
  ['KAPE SA ULAP', 'RIDERS WELCOME · OVERLOOKING', '#2b2118', '#f3dfb4'], ['TANAW VIEW DECK', 'KAPE · BULALO · SILOG', '#123b2a', '#ffffff'], ['BULALOHAN NI TATA', 'HIGOP NA, KUYA!', '#a3160f', '#ffe14a'],
  ['LAMIG GRILL & KAPE', 'FREE PARKING · FREE VIEW', '#0e4c6b', '#ffd23f'],
];
const TARPS = [
  ['MALIGAYANG PAGDATING', 'BRGY. SAN ROQUE ITAAS', '#0b6b3a', '#ffe14a'], ['WELCOME', 'BRGY. MAPULANG LUPA', '#1746a2', '#ffffff'], ['MABUHAY!', 'SITIO BAGONG SILANG', '#c8102e', '#ffffff'],
  ['HAPPY FIESTA!', 'BRGY. STA. LUCIA GULOD', '#f2b705', '#a3160f'], ['TULOY PO KAYO', 'SITIO MATANGLAWIN', '#0e6b6b', '#ffffff'],
  ['INGAT SA BIYAHE', 'SALAMAT PO, RIDERS!', '#c8102e', '#ffe14a'], ['DRIVE SAFELY', 'MAY NAGHIHINTAY SA IYO', '#1746a2', '#ffe14a'], ['BUKO JUICE', 'BUKO PIE · SUMAN · SAGING', '#0b8a3a', '#ffffff'],
  ['VULCANIZING', '24 HRS · HANGIN · GULONG', '#f2f2f2', '#c8102e'], ['LOT FOR SALE', '300 SQM · OVERLOOKING', '#ffffff', '#1746a2'],
];
const WALL = [...SHOPS, ...CAFES, ...TARPS]; // 20 tarpaulins, four to a row
const DIAMONDS = ['bendLeft', 'bendRight', 'winding', 'steepDown', 'children'];
const KM = 10;

const rect = (x, y, w, h) => [(x + 2) / SIZE, 1 - (y + h - 2) / SIZE, (x + w - 2) / SIZE, 1 - (y + 2) / SIZE];
const tarp = (i) => rect((i % 4) * TARP.w, Math.floor(i / 4) * TARP.h, TARP.w, TARP.h);
export const PICTURE = {
  shop: (i) => tarp(i % SHOPS.length),
  cafe: (i) => tarp(SHOPS.length + (i % CAFES.length)),
  tarp: (i) => tarp(SHOPS.length + CAFES.length + (i % TARPS.length)),
  stall: tarp(17),
  vulcanizing: tarp(18),
  diamond: Object.fromEntries(DIAMONDS.map((name, i) => [name, rect(i * 256, 1280, 256, 256)])),
  limit: rect(1280, 1280, 256, 256),
  chevronRight: rect(1536, 1280, 256, 256),
  chevronLeft: rect(1792, 1280, 256, 256),
  goods: rect(0, 1536, 1024, 256),
  km: (i) => rect((i % KM) * 128, 1792, 128, 256),
  shed: rect(1024, 1536, 1024, 128),
  menu: rect(1280, 1792, 256, 256),
  posters: rect(1536, 1792, 512, 256),
};

function fit(g, text, x, y, width, size, weight = '900') {
  let px = size;
  do g.font = `${weight} ${px}px ${FONT}`; while (g.measureText(text).width > width && --px > 8);
  g.fillText(text, x, y);
}

export function drawSigns(kmStart) {
  const canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
  const g = canvas.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const cell = (x, y, w, h, draw) => {
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.translate(x, y);
    draw(w, h);
    g.restore();
  };
  WALL.forEach(([top, bottom, back, ink], i) => cell((i % 4) * TARP.w, Math.floor(i / 4) * TARP.h, TARP.w, TARP.h, (w, h) => {
    const wash = g.createLinearGradient(0, 0, w, h);
    wash.addColorStop(0, back);
    wash.addColorStop(1, `color-mix(in srgb, ${back} 72%, black)`);
    g.fillStyle = wash;
    g.fillRect(0, 0, w, h);
    g.globalAlpha = 0.13;
    g.fillStyle = ink;
    for (let k = 0; k < 14; k++) {
      g.beginPath();
      g.moveTo(w / 2, h);
      g.lineTo(w / 2 + Math.cos((k / 14) * Math.PI) * w, h - Math.sin((k / 14) * Math.PI) * w);
      g.lineTo(w / 2 + Math.cos(((k + 0.5) / 14) * Math.PI) * w, h - Math.sin(((k + 0.5) / 14) * Math.PI) * w);
      g.fill();
    }
    g.globalAlpha = 1;
    g.fillStyle = ink;
    fit(g, top, w / 2, h * 0.4, w * 0.9, 78);
    fit(g, bottom, w / 2, h * 0.74, w * 0.86, 38);
    g.strokeStyle = ink;
    g.lineWidth = 6;
    g.strokeRect(10, 10, w - 20, h - 20);
  }));
  const arrow = (points) => {
    g.lineWidth = 26;
    g.lineJoin = 'round';
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    const [[ax, ay], [bx, by]] = points.slice(-2);
    const a = Math.atan2(by - ay, bx - ax);
    g.beginPath();
    g.moveTo(bx + Math.cos(a) * 34, by + Math.sin(a) * 34);
    for (const t of [2.35, -2.35]) g.lineTo(bx + Math.cos(a + t) * 40, by + Math.sin(a + t) * 40);
    g.fill();
  };
  // Drawn square; the board itself is turned to stand on its corner, so the drawing is turned back.
  DIAMONDS.forEach((name, i) => cell(i * 256, 1280, 256, 256, (w) => {
    g.fillStyle = '#f7b500';
    g.fillRect(0, 0, w, w);
    g.strokeStyle = g.fillStyle = '#111';
    g.lineWidth = 9;
    g.strokeRect(12, 12, w - 24, w - 24);
    g.translate(w / 2, w / 2);
    g.rotate(-Math.PI / 4);
    const flip = name === 'bendRight' ? 1 : -1;
    if (name.startsWith('bend')) arrow([[-28 * flip, 84], [-28 * flip, 0], [34 * flip, -48]]);
    if (name === 'winding') arrow([[20, 92], [20, 46], [-28, 14], [26, -26], [-6, -64]]);
    if (name === 'steepDown') {
      g.beginPath();
      g.moveTo(-86, -34);
      g.lineTo(86, 44);
      g.lineTo(-86, 44);
      g.fill();
      g.font = `900 40px ${FONT}`;
      g.fillText('12%', 26, -38);
    }
    if (name === 'children') {
      for (const [x, k] of [[-30, 1], [34, 0.78]]) {
        g.beginPath();
        g.arc(x, -48 * k, 15 * k, 0, 7);
        g.fill();
        g.lineWidth = 15 * k;
        g.beginPath();
        g.moveTo(x, -26 * k);
        g.lineTo(x, 18 * k);
        g.lineTo(x - 24 * k, 66 * k);
        g.moveTo(x, 18 * k);
        g.lineTo(x + 24 * k, 62 * k);
        g.moveTo(x - 30 * k, 12 * k);
        g.lineTo(x, -16 * k);
        g.lineTo(x + 30 * k, 8 * k);
        g.stroke();
      }
    }
  }));
  cell(1280, 1280, 256, 256, (w) => {
    g.fillStyle = '#f4f4f0';
    g.fillRect(0, 0, w, w);
    g.lineWidth = 30;
    g.strokeStyle = '#c8102e';
    g.beginPath();
    g.arc(w / 2, w / 2, 104, 0, 7);
    g.stroke();
    g.fillStyle = '#111';
    g.font = `900 112px ${FONT}`;
    g.fillText('50', w / 2, w / 2 + 6);
  });
  for (const [x, flip] of [[1536, 1], [1792, -1]]) {
    cell(x, 1280, 256, 256, (w) => {
      g.fillStyle = '#f7b500';
      g.fillRect(0, 0, w, w);
      g.fillStyle = '#111';
      g.translate(w / 2, w / 2);
      g.scale(flip, 1);
      g.beginPath();
      for (const [a, b] of [[-70, -112], [22, -112], [92, 0], [22, 112], [-70, 112], [0, 0]]) g.lineTo(a, b);
      g.fill();
    });
  }
  // Shelves of tins and bottles, with strips of sachets hanging in front.
  cell(0, 1536, 1024, 256, (w, h) => {
    g.fillStyle = '#1d1610';
    g.fillRect(0, 0, w, h);
    const inks = ['#d22', '#e8a013', '#2a62c9', '#1f8f4a', '#f3f1e8', '#7a2a8c', '#e8590c', '#111'];
    for (let r = 0; r < 4; r++) {
      const y = 70 + r * 60;
      for (let x = 6; x < w - 10; ) {
        const [bw, bh] = [14 + ((x * 7 + r * 13) % 17), 26 + ((x * 3 + r * 5) % 24)];
        g.fillStyle = inks[(x * 5 + r * 3) % 8];
        g.fillRect(x, y - bh, bw, bh);
        g.fillStyle = 'rgb(255 255 255 / 0.55)';
        g.fillRect(x + 2, y - bh * 0.65, bw - 4, bh * 0.25);
        x += bw + 3;
      }
      g.fillStyle = '#6b4a2b';
      g.fillRect(0, y, w, 6);
    }
    for (let x = 12; x < w; x += 46) {
      const ink = inks[(x * 11) % 7];
      for (let k = 0; k < 5 + (x % 4); k++) {
        g.fillStyle = k % 2 ? ink : `color-mix(in srgb, ${ink} 65%, white)`;
        g.fillRect(x, k * 17, 20, 16);
      }
    }
  });
  cell(1024, 1536, 1024, 128, (w, h) => {
    g.fillStyle = '#f4f1e4';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#0b6b3a';
    fit(g, 'WAITING SHED · PROYEKTO NG BARANGAY', w / 2, h / 2 + 4, w * 0.94, 60);
  });
  for (let i = 0; i < KM; i++) {
    cell(i * 128, 1792, 128, 256, (w, h) => {
      g.fillStyle = '#efece0';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#f7b500';
      g.fillRect(0, 0, w, 62);
      g.fillStyle = '#111';
      fit(g, 'KM', w / 2, 96, 100, 40);
      fit(g, String(kmStart + i), w / 2, 156, 108, 72);
    });
  }
  cell(1280, 1792, 256, 256, (w, h) => {
    g.fillStyle = '#1c2a22';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#f3efe0';
    ['MENU', 'KAPE  35', 'BULALO  250', 'TAPSILOG  95', 'HALO-HALO  80', 'BUKO  50'].forEach((t, i) => fit(g, t, w / 2, 28 + i * 40, 226, i ? 27 : 34, '700'));
  });
  cell(1536, 1792, 512, 256, (w, h) => {
    [['#c8102e', 'LOAD', '#fff'], ['#1746a2', 'YELO', '#fff'], ['#f2b705', 'BIGAS', '#111'], ['#0b8a3a', 'GULAMAN', '#fff']].forEach(([back, text, ink], i) => {
      g.fillStyle = back;
      g.fillRect((i * w) / 4, 0, w / 4, h);
      g.save();
      g.translate((i + 0.5) * (w / 4), h / 2);
      g.rotate(-Math.PI / 2);
      g.fillStyle = ink;
      fit(g, text, 0, 0, h * 0.85, 62);
      g.restore();
    });
  });
  // Sun and dust take the edge off fresh print.
  g.globalAlpha = 0.09;
  g.fillStyle = '#8d8570';
  g.fillRect(0, 0, SIZE, SIZE);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
