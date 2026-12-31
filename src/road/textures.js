// Surface textures: scanned ones from public/assets/road/, plus tree canopy, road cracks and noise drawn here once.
import * as THREE from 'three';
import { hash, lerp, noise, smoothstep } from './noise.js';

export const LAYERS = ['asphalt', 'concrete', 'gravel', 'soil', 'grass', 'rock', 'canopy']; // order matches the shader
const SIZE = 1024;
const CANOPY = 64; // metres covered by the canopy layer
export const DAMAGE = { width: 4, length: 16, asphalt: 16, concrete: 4 }; // metres of one lane, and how many drawings of each

function canvas(width, height) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c.getContext('2d', { willReadFrequently: true });
}

function arrayTexture(data, width, height, layers, { srgb = false, anisotropy, format = THREE.RGBAFormat, wrap = THREE.RepeatWrapping }) {
  const t = new THREE.DataArrayTexture(data, width, height, layers);
  t.format = format;
  t.wrapS = t.wrapT = wrap;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; // the graphics card has it now
  return t;
}

// Treetops seen from above: overlapping domes with lumpy leaves. Writes colour and normal + roughness.
function paintCanopy(color, data, offset) {
  const height = new Float32Array(SIZE * SIZE);
  const tree = new Uint16Array(SIZE * SIZE);
  const scale = SIZE / CANOPY;
  for (let n = 0; n < 620; n++) {
    const r = lerp(1.3, 3.9, hash(n, 3) ** 1.5) * scale;
    const [cx, cy] = [hash(n, 1) * SIZE, hash(n, 2) * SIZE];
    const top = r * lerp(0.75, 1.15, hash(n, 4));
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const d = Math.hypot(x - cx, y - cy) / r + noise(x / 9 + n, y / 9) * 0.13;
        if (d >= 1) continue;
        const i = ((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE);
        const h = top * Math.sqrt(1 - d * d) + noise(x / 5, y / 5 + n) * 4.5 + noise(x / 2.2 + n, y / 2.2) * 2;
        if (h <= height[i]) continue;
        height[i] = h;
        tree[i] = n + 1;
      }
    }
  }
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      const at = (a, b) => height[((y + b + SIZE) % SIZE) * SIZE + ((x + a + SIZE) % SIZE)];
      const nx = (at(-1, 0) - at(1, 0)) * 0.42;
      const ny = (at(0, 1) - at(0, -1)) * 0.42; // green points up the image
      const l = Math.hypot(nx, ny, 1);
      const n = tree[i];
      const light = (0.35 + 0.65 * smoothstep(0, 34, height[i])) * lerp(0.75, 1.25, hash(n, 6)) * (1 + noise(x / 2, y / 2) * 0.18);
      const dry = hash(n, 7);
      const o = offset + i * 4;
      color[o] = lerp(66, 108, dry * dry) * light;
      color[o + 1] = lerp(88, 112, dry) * light;
      color[o + 2] = lerp(38, 46, hash(n, 8)) * light;
      color[o + 3] = 255;
      data[o] = (nx / l) * 127 + 128;
      data[o + 1] = (ny / l) * 127 + 128;
      data[o + 2] = 215;
      data[o + 3] = 255;
    }
  }
}

// Cracks in one lane, one drawing per layer. Red: open cracks, brighter where they are wider. Green: cracks filled with
// tar. The shader bends every drawing differently at each place, so nothing may come closer to an edge than MARGIN.
const MARGIN = 58; // pixels
function paintDamage() {
  const [W, H] = [DAMAGE.width * 128, DAMAGE.length * 128];
  const layers = DAMAGE.asphalt + DAMAGE.concrete;
  const out = new Uint8Array(W * H * 2 * layers);
  const g = canvas(W, H);
  g.lineCap = 'round';
  for (let layer = 0; layer < layers; layer++) {
    let seed = 0;
    const rnd = (a = 0, b = 1) => lerp(a, b, hash(++seed, 900 + layer));
    const concrete = layer >= DAMAGE.asphalt;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighten';
    // A jagged line that keeps its general direction; 'bend' is how far it strays, in pixels.
    const wander = (x, y, angle, length, bend) => {
      const points = [];
      const id = rnd(0, 500);
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      for (let d = 0; d < length; d += 4) {
        const side = noise(d / 170 + id, 1) * bend + noise(d / 31 + id, 5) * bend * 0.3 + noise(d / 11 + id, 9) * 5 + noise(d / 4.7 + id, 13) * 2.5;
        const [px, py] = [x + cos * d - sin * side, y + sin * d + cos * side];
        if (px < MARGIN || px > W - MARGIN || py < MARGIN || py > H - MARGIN) break;
        points.push([px, py]);
      }
      return points;
    };
    // Thins out to nothing at its ends and in places between, as real cracks do.
    const crack = (points, size, open = 1) => {
      const id = rnd(0, 500);
      for (const [spread, level] of [[4.5, 0.3], [2.4, 0.65], [1, 1]]) {
        for (let i = 1; i < points.length; i++) {
          const end = Math.min(1, i / 12, (points.length - i) / 12);
          const wide = end * (0.62 + noise(i / 13 + id, 2) * 0.5 + noise(i / 3.1 + id, 7) * 0.3);
          if (wide < 0.06) continue;
          g.strokeStyle = `rgb(${Math.round(255 * level * open * Math.min(1, 0.35 + wide))},0,0)`;
          g.lineWidth = Math.max(0.7, size * wide * spread);
          g.beginPath();
          g.moveTo(...points[i - 1]);
          g.lineTo(...points[i]);
          g.stroke();
        }
      }
    };
    // Poured by hand: blobs, thin runs and places it missed.
    const tar = (points, width) => {
      const id = rnd(0, 500);
      for (const [spread, level] of [[1.5, 90], [1, 190], [0.6, 255]]) {
        g.strokeStyle = `rgb(0,${level},0)`;
        for (let i = 1; i < points.length; i++) {
          const wide = 0.8 + noise(i / 9 + id, 3) * 0.75 + noise(i / 2.7 + id, 6) * 0.3;
          if (wide < 0.25) continue;
          g.lineWidth = width * wide * spread;
          g.beginPath();
          g.moveTo(...points[i - 1]);
          g.lineTo(...points[i]);
          g.stroke();
        }
      }
    };
    // A crack, or its tarred remains, with side branches running off it.
    const split = (points, size, tarred, branches) => {
      if (tarred) tar(points, size * 3.2);
      else crack(points, size);
      for (let n = 0; n < branches && points.length > 20; n++) {
        const i = Math.floor(rnd(0.1, 0.9) * (points.length - 2));
        const [[ax, ay], [bx, by]] = [points[i], points[i + 1]];
        crack(wander(ax, ay, Math.atan2(by - ay, bx - ax) + (rnd() < 0.5 ? -1 : 1) * rnd(0.4, 1.2), rnd(30, 190), 12), size * rnd(0.35, 0.7), rnd(0.55, 0.9));
      }
    };

    if (concrete) {
      for (let n = 0; n < 2; n++) split(wander(rnd(0.2, 0.7) * W, rnd(0.05, 0.75) * H, rnd() < 0.5 ? rnd(-0.4, 0.4) : rnd(1.2, 1.9), rnd(180, 520), 30), rnd(1, 2), rnd() < 0.35, 1);
    } else {
      const along = Math.floor(rnd(0, 2.99));
      for (let n = 0; n < along; n++) { // along the wheel paths, the oil strip and the edge
        const x = [0.95, 1.7, 2.5, 3.1][Math.floor(rnd(0, 3.99))] * 128;
        split(wander(x, rnd(0.04, 0.6) * H, Math.PI / 2 + rnd(-0.05, 0.05), rnd(250, 1500), rnd(16, 40)), rnd(1, 2.4), rnd() < 0.4, Math.floor(rnd(0, 6)));
      }
      const across = Math.floor(rnd(0, 2.99));
      for (let n = 0; n < across; n++) split(wander(rnd(60, 220), rnd(0.06, 0.94) * H, rnd(-0.18, 0.18), rnd(150, 420), 20), rnd(0.9, 2), rnd() < 0.4, Math.floor(rnd(0, 3)));
      if (layer % 3 === 0) { // a worn-out area, cracked like crocodile skin
        const [cx, cy, long] = [[0.98, 2.53][layer % 2] * 128, rnd(0.25, 0.75) * H, rnd(90, 260)];
        for (let n = 0; n < long / 4; n++) {
          const [a, d] = [rnd(0, 6.28), Math.sqrt(rnd())];
          crack(wander(cx + Math.cos(a) * d * 58, cy + Math.sin(a) * d * long, rnd(0, 6.28), rnd(50, 130), 14), rnd(0.8, 1.5) * (1.2 - d * 0.6), 1 - d * 0.4);
        }
      }
    }
    const drawn = g.getImageData(0, 0, W, H).data;
    const start = W * H * 2 * layer;
    for (let i = 0; i < W * H; i++) {
      out[start + i * 2] = drawn[i * 4];
      out[start + i * 2 + 1] = drawn[i * 4 + 1];
    }
  }
  return { data: out, width: W, height: H, layers };
}

// Four different tileable noises, finest detail in the last channel.
function paintNoise() {
  const size = 256;
  const out = new Uint8Array(size * size * 4);
  const tiled = (x, y, cells, seed) => {
    const i = Math.floor(x * cells);
    const j = Math.floor(y * cells);
    const u = smoothstep(0, 1, x * cells - i);
    const v = smoothstep(0, 1, y * cells - j);
    const h = (a, b) => hash(((i + a) % cells) + seed * 1000, (j + b) % cells);
    return lerp(lerp(h(0, 0), h(1, 0), u), lerp(h(0, 1), h(1, 1), u), v);
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      for (let k = 0; k < 4; k++) {
        const cells = [4, 6, 8, 32][k];
        const [a, b] = [x / size, y / size];
        const v = tiled(a, b, cells, k) * 0.5 + tiled(a, b, cells * 2, k + 10) * 0.28 + tiled(a, b, cells * 4, k + 20) * 0.22;
        out[(y * size + x) * 4 + k] = 255 * smoothstep(0.12, 0.88, v);
      }
    }
  }
  const t = new THREE.DataTexture(out, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export async function loadTextures(ctx, base = 'assets/road/') {
  const loader = new THREE.ImageLoader(ctx.loading);
  const anisotropy = Math.min(12, ctx.renderer.capabilities.getMaxAnisotropy());
  const bytes = SIZE * SIZE * 4;
  const scans = LAYERS.length - 1;
  const [color, data] = [new Uint8Array(bytes * LAYERS.length), new Uint8Array(bytes * LAYERS.length)];
  const images = await Promise.all(LAYERS.slice(0, scans).flatMap((name) => [loader.loadAsync(`${base}${name}.webp`), loader.loadAsync(`${base}${name}-data.webp`)]));
  const g = canvas(SIZE, SIZE);
  images.forEach((image, i) => {
    g.drawImage(image, 0, 0, SIZE, SIZE);
    (i % 2 ? data : color).set(g.getImageData(0, 0, SIZE, SIZE).data, bytes * (i >> 1));
  });
  paintCanopy(color, data, bytes * scans);
  const damage = paintDamage();
  return {
    color: arrayTexture(color, SIZE, SIZE, LAYERS.length, { srgb: true, anisotropy }),
    data: arrayTexture(data, SIZE, SIZE, LAYERS.length, { anisotropy }),
    damage: arrayTexture(damage.data, damage.width, damage.height, damage.layers, { anisotropy, format: THREE.RGFormat, wrap: THREE.ClampToEdgeWrapping }),
    noise: paintNoise(),
  };
}
