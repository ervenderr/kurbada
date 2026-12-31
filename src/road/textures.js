// Surface textures: scanned ones from public/assets/road/, plus tree canopy, road damage and noise drawn here once.
import * as THREE from 'three';
import { hash, lerp, noise, smoothstep } from './noise.js';

export const LAYERS = ['asphalt', 'concrete', 'gravel', 'soil', 'grass', 'rock', 'canopy']; // order matches the shader
const SIZE = 1024;
const CANOPY = 64; // metres covered by the canopy layer
export const DAMAGE = { width: 8, length: 16, asphalt: 4, concrete: 2 }; // metres, and how many drawings of each

function canvas(width, height) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c.getContext('2d', { willReadFrequently: true });
}

function arrayTexture(data, width, height, layers, { srgb = false, anisotropy }) {
  const t = new THREE.DataArrayTexture(data, width, height, layers);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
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

// Road damage, one drawing per layer. Red: cracks, soft-edged so the shader can sharpen them. Green: tar.
// Blue: repaired patches. Nothing crosses the top or bottom edge, so any drawing can follow any other.
function paintDamage() {
  const [W, H] = [DAMAGE.width * 128, DAMAGE.length * 128];
  const layers = DAMAGE.asphalt + DAMAGE.concrete;
  const out = new Uint8Array(W * H * 4 * layers);
  const g = canvas(W, H);
  for (let layer = 0; layer < layers; layer++) {
    let seed = 0;
    const rnd = (a = 0, b = 1) => lerp(a, b, hash(++seed, 900 + layer));
    const concrete = layer >= DAMAGE.asphalt;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = g.lineJoin = 'round';
    const X = (m) => (m + DAMAGE.width / 2) * 128;
        // A jagged line that keeps its general direction; 'bend' is how far it strays, in pixels.
    const wander = (x, y, angle, length, bend) => {
      const points = [];
      const id = rnd(0, 500);
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      for (let d = 0; d < length; d += 5) {
        const side = noise(d / 170 + id, 1) * bend + noise(d / 31 + id, 5) * bend * 0.22 + noise(d / 9 + id, 9) * 3.5;
        const [px, py] = [x + cos * d - sin * side, y + sin * d + cos * side];
        if (py < 40 || py > H - 40) break;
        points.push([px, py]);
      }
      return points;
    };
    const stroke = (points, widths, colour) => {
      for (const w of widths) {
        g.strokeStyle = colour;
        g.lineWidth = w;
        g.beginPath();
        points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.stroke();
      }
    };
    const crack = (points, size) => stroke(points, [9 * size, 6 * size, 3.5 * size, 1.6 * size], 'rgb(64,0,0)');
    const tar = (points, width) => stroke(points, [width * 1.25, width, width * 0.8], 'rgb(0,85,0)');

    if (concrete) {
      for (let n = 0; n < 4; n++) {
        const line = wander(X(rnd(-3.4, 3.4)), rnd(0.1, 0.9) * H, rnd() < 0.5 ? rnd(-0.4, 0.4) : rnd(1.2, 1.9), rnd(180, 520), 30);
        if (rnd() < 0.4) tar(line, rnd(4, 7));
        else crack(line, rnd(0.6, 1.1));
      }
    } else {
      for (let n = 0; n < 2 + (layer % 2); n++) { // repaired patches with a tar outline
        const [w, h] = [rnd(0.8, 2.6) * 128, rnd(0.9, 4.2) * 128];
        const [x, y] = [X(rnd(-3.3, 1.4)), rnd(60, H - h - 60)];
        const corner = (cx, cy) => [cx + rnd(-9, 9), cy + rnd(-9, 9)];
        const box = [corner(x, y), corner(x + w, y), corner(x + w, y + h), corner(x, y + h)];
        g.fillStyle = `rgb(0,0,${Math.round(rnd(110, 235))})`;
        g.beginPath();
        box.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
        g.fill();
        const rim = [];
        for (let e = 0; e < 4; e++) for (let t = 0; t < 1; t += 0.04) rim.push([lerp(box[e][0], box[(e + 1) % 4][0], t) + rnd(-2, 2), lerp(box[e][1], box[(e + 1) % 4][1], t) + rnd(-2, 2)]);
        rim.push(rim[0]);
        tar(rim, rnd(3, 6));
      }
      for (let n = 0; n < 3; n++) { // cracks along the wheel paths and the edge
        const line = wander(X([-3.1, -2.4, -1, 0.15, 1, 2.6, 3.2][Math.floor(rnd(0, 6.99))]), rnd(0.03, 0.5) * H, Math.PI / 2, rnd(400, 1500), 26);
        if (rnd() < 0.45) tar(line, rnd(4, 8));
        else crack(line, rnd(0.7, 1.3));
      }
      for (let n = 0; n < 2; n++) { // across the lane
        const line = wander(X(rnd(-3.5, 0.5)), rnd(0.1, 0.9) * H, rnd(-0.15, 0.15), rnd(250, 520), 22);
        if (rnd() < 0.4) tar(line, rnd(4, 7));
        else crack(line, rnd(0.6, 1.1));
      }
      if (layer !== 1) { // a worn-out area, cracked like crocodile skin
        const [cx, cy] = [X([-2.5, -1, 1, 2.6][Math.floor(rnd(0, 3.99))]), rnd(0.25, 0.75) * H];
        for (let n = 0; n < 26; n++) {
          const [a, d] = [rnd(0, 6.28), Math.sqrt(rnd())];
          crack(wander(cx + Math.cos(a) * d * 60, cy + Math.sin(a) * d * 190, rnd(0, 6.28), rnd(40, 110), 14), rnd(0.35, 0.7));
        }
      }
    }
    out.set(g.getImageData(0, 0, W, H).data, W * H * 4 * layer);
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
    damage: arrayTexture(damage.data, damage.width, damage.height, damage.layers, { anisotropy }),
    noise: paintNoise(),
  };
}
