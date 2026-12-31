// Turns a model into one geometry with one material, plus its clear glass for the close-up version.
// Levels: 0 close up, 1 the cheap version, 2 a few boxes for far away. All of it is shared and must not be disposed.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VEHICLES, wheelsOf } from './config.js';
import { RECTS, uvOf } from './decals.js';
import { Builder, mirrored } from './geometry.js';
import { STYLE, bodyMaterial, glassMaterial } from './materials.js';
import { buildBus, buildTruck } from './heavy.js';
import { buildJeepney } from './jeepney.js';
import { buildMotorcycle } from './motorcycle.js';
import { addPerson } from './person.js';
import { buildSedan } from './sedan.js';
import { buildSteering, buildTricycle } from './tricycle.js';
import { buildUtility } from './utility.js';
import { addWheel } from './wheel.js';

const JEEPNEY = { wheel: { radius: 0.38, x: 0.8, y: -0.25, front: 2.05, rear: -1.65 }, suspension: { rest: 0.32 } };
const TRICYCLE = { wheel: { front: 0.72, rear: -0.55 }, drawn: VEHICLES.tricycle.drawn };

// Someone sitting sideways: built facing forwards, then turned.
function turned(b, turn, at, person) {
  const own = new Builder(b.full);
  addPerson(own, person);
  for (const g of own.layers.trim) b.layers.trim.push(g.rotateY(turn).translate(...at));
}

const BODY = {
  motorcycle: buildMotorcycle,
  tricycle(b) {
    buildTricycle(b, TRICYCLE);
    buildSteering(b, TRICYCLE);
    addPerson(b, { x: 0.46, hip: [0.32, -0.28], lean: 0.05, hands: [0.31, 0.56, 0.27], feet: [0.16, -0.29, 0.06], wide: 0.2, head: 'open', tint: false });
    addPerson(b, { x: -0.18, hip: [0.07, -0.58], lean: -0.05, hands: [0.13, 0.12, -0.25], feet: [0.1, -0.36, -0.12], head: 'bare', trousers: 1 });
  },
  jeepney(b) {
    buildJeepney(b, JEEPNEY);
    addPerson(b, { x: 0.45, hip: [0.15, 0.66], lean: -0.05, hands: [0.17, 0.46, 1.0], feet: [0.12, -0.32, 1.12], head: 'bare' });
    const seated = { hip: [0.2, 0], lean: 0, hands: [0.12, 0.27, 0.3], feet: [0.1, -0.32, 0.4], head: 'bare' };
    [[1, 0.0], [1, -1.3], [1, -2.2], [-1, -0.5], [-1, -1.7]].forEach(([s, z], i) => turned(b, -s * Math.PI / 2, [s * 0.74, 0, z], { ...seated, trousers: i % 2 }));
  },
  sedan(b) {
    buildSedan(b, { wheel: { ...VEHICLES.sedan.hub } });
    addPerson(b, { x: 0.36, hip: [-0.07, -0.1], lean: -0.22, hands: [0.15, 0.29, 0.46], feet: [0.12, -0.33, 0.7], head: 'bare' });
  },
  suv: buildUtility,
  pickup: buildUtility,
  truck: buildTruck,
  bus: buildBus,
};

const fill = (count, values) => new THREE.Float32BufferAttribute(Float32Array.from({ length: count * values.length }, (_, i) => values[i % values.length]), values.length);

// Gives every piece the same vertex data, so all of them merge. Signs keep their texture coordinates; everything
// else points at the white corner of the sign texture.
function unify(geometry, layer, sign, hub) {
  const { count } = geometry.attributes.position;
  const { mark } = geometry.attributes;
  const [w, h] = RECTS[sign].size;
  const g = geometry;
  if (layer === 'paint') g.setAttribute('color', fill(count, [1, 1, 1])).setAttribute('surface', fill(count, [0.32, 0.25, 0]));
  if (layer === 'decal') g.setAttribute('color', fill(count, [1, 1, 1])).setAttribute('surface', fill(count, [0.38, 0.05, 0]));
  if (layer === 'glass') {
    const rgba = g.attributes.color;
    const rgb = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) rgb[i * 3 + k] = rgba.getComponent(i, k) * 0.6;
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3)).setAttribute('surface', fill(count, [0.06, 0, 0]));
  }
  if (layer !== 'decal') g.setAttribute('uv', fill(count, [1 - 4 / w, 4 / h]));
  const [left, bottom, right, top] = uvOf(sign, 'plate');
  const { uv } = g.attributes;
  const onPlate = (i) => layer === 'decal' && Math.abs(uv.getX(i) * 2 - left - right) < right - left + 1e-4 && Math.abs(uv.getY(i) * 2 - bottom - top) < top - bottom + 1e-4;
  const info = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) info.set([layer === 'paint' ? 1 : mark?.getX(i) ?? 0, onPlate(i) ? -1 : mark?.getY(i) ?? 0, hub?.y ?? 0, hub?.z ?? 0], i * 4);
  g.setAttribute('info', new THREE.BufferAttribute(info, 4));
  g.deleteAttribute('mark');
  return g;
}

function clearPanes(glass) {
  const alpha = glass.attributes.color;
  const { array } = glass.index;
  const kept = [];
  for (let i = 0; i < array.length; i += 3) if (alpha.getW(array[i]) > 0.3) kept.push(array[i], array[i + 1], array[i + 2]);
  return kept.length ? glass.setIndex(kept) : null;
}

function detailed(model, full) {
  const spec = VEHICLES[model];
  const collect = (make) => {
    const b = new Builder(full);
    make(b);
    return b.build();
  };
  const parts = [];
  let glass = null;
  for (const { layer, geometry } of collect((b) => BODY[spec.kind](b, spec))) {
    geometry.translate(0, spec.lift ?? 0, 0);
    if (layer === 'glass' && full) glass = geometry;
    else {
      const piece = layer === 'glass' ? clearPanes(geometry) : geometry;
      if (piece) parts.push(unify(piece, layer, spec.sign));
    }
  }
  const [{ geometry: left }] = collect((b) => addWheel(b, { ...spec.tyre, radius: spec.hub.radius }));
  const right = mirrored(left);
  for (const { x, z } of wheelsOf(spec)) parts.push(unify((x >= 0 ? left : right).clone().translate(x, spec.hub.y, z), 'trim', spec.sign, { y: spec.hub.y, z }));
  const body = mergeGeometries(parts);
  if (!body) throw new Error(`Vehicle "${model}" could not be merged`);
  return { body, glass };
}

const PAINT = { color: 0xffffff, rough: 0.35, metal: 0.2, tint: 1 };
const DARK = { color: 0x0b0d0f, rough: 0.3 };
const TYRES = { color: 0x101011, rough: 0.9 };
// Far shapes: [size, position, look]. The dark slab near the ground stands in for wheels and shadow.
const BOXES = {
  motorcycle: () => [[[0.12, 0.56, 1.75], [0, 0.32, 0], TYRES], [[0.3, 0.42, 1.2], [0, 0.66, 0], PAINT], [[0.44, 0.56, 0.32], [0, 1.18, -0.15], { color: 0xffffff, rough: 0.9, tint: 2 }], [[0.25, 0.28, 0.28], [0, 1.54, -0.05], DARK], [[0.6, 0.06, 0.1], [0, 1.02, 0.3], DARK], [[0.16, 0.1, 0.05], [0, 0.94, 0.62], { ...STYLE.headlamp, glow: 2 }], [[0.12, 0.08, 0.05], [0, 0.78, -0.9], STYLE.tail]],
  tricycle: () => [[[1.4, 0.4, 1.7], [0, 0.32, -0.05], TYRES], [[0.76, 0.6, 1.5], [-0.2, 0.55, -0.1], PAINT], [[1.44, 0.14, 1.66], [0.04, 1.74, -0.1], PAINT], [[0.4, 0.62, 0.3], [0.46, 1.15, -0.25], { color: 0xffffff, rough: 0.9, tint: 2 }], [[0.16, 0.16, 0.1], [0.46, 0.95, 0.62], STYLE.reflector]],
  jeepney: () => [[[1.8, 0.5, 5.4], [0, 0.42, -0.1], TYRES], [[1.9, 0.75, 4.3], [0, 0.9, -0.75], { color: 0x9b8f86, rough: 0.35, metal: 0.5 }], [[1.94, 0.3, 3.2], [0, 1.06, -1.2], { color: 0x9a3b22, rough: 0.5 }], [[1.2, 0.7, 1.4], [0, 0.95, 2.0], PAINT], [[1.8, 0.7, 4.1], [0, 1.6, -0.75], DARK], [[1.96, 0.3, 4.4], [0, 2.1, -0.7], { color: 0xb8bbbd, rough: 0.35, metal: 0.6 }], [[1.7, 0.2, 0.2], [0, 2.12, 1.6], PAINT], [[0.8, 0.5, 0.05], [0, 0.89, 2.75], STYLE.chrome]],
  car: ({ height, half }) => [[[half.x * 1.9, 0.4, half.z * 1.86], [0, 0.32, 0], TYRES], [[half.x * 1.94, height * 0.36, half.z * 1.98], [0, height * 0.45, 0], PAINT], [[half.x * 1.6, height * 0.3, half.z * 0.98], [0, height * 0.76, -half.z * 0.16], DARK], [[half.x * 1.45, 0.06, half.z * 0.72], [0, height * 0.96, -half.z * 0.18], PAINT], ...[1, -1].flatMap((s) => [[[0.36, 0.12, 0.04], [s * 0.66, height * 0.5, half.z - 0.01], STYLE.headlamp], [[0.34, 0.14, 0.04], [s * 0.68, height * 0.56, -half.z + 0.01], STYLE.tail]])],
  truck: () => [[[2.0, 0.6, 5.7], [0, 0.42, 0], TYRES], [[1.94, 1.55, 1.6], [0, 1.38, 2.08], PAINT], [[1.8, 0.62, 1.4], [0, 1.72, 2.26], DARK], [[2.08, 0.65, 4.0], [0, 1.28, -0.92], PAINT], [[1.9, 0.5, 3.8], [0, 1.85, -0.92], { color: 0x3d5a3a, rough: 0.8 }]],
  bus: () => [[[2.4, 0.6, 10], [0, 0.42, 0], TYRES], [[2.46, 1.0, 10.3], [0, 1.0, 0], PAINT], [[2.44, 1.05, 10.2], [0, 2.02, 0], DARK], [[2.38, 0.6, 10.1], [0, 2.84, 0], PAINT], ...[1, -1].map((s) => [[0.24, 0.4, 0.05], [s * 1.0, 1.15, -5.17], STYLE.tail])],
};

function boxes(model) {
  const spec = VEHICLES[model];
  const b = new Builder(false);
  for (const [size, at, look] of (BOXES[spec.kind] ?? BOXES.car)(spec)) b.add('trim', b.box(size, at), look);
  return { body: unify(b.build()[0].geometry, 'trim', spec.sign), glass: null };
}

const cache = new Map();
export function bake(model, level) {
  if (!VEHICLES[model]) throw new Error(`Unknown vehicle model: ${model}`);
  const key = `${model}:${level}`;
  if (!cache.has(key)) cache.set(key, level === 2 ? boxes(model) : detailed(model, level === 0));
  return cache.get(key);
}

const materials = new Map();
export function materialsOf(model, level) {
  const { sign } = VEHICLES[model];
  const key = `${sign}:${level === 0}`;
  if (!materials.has(key)) materials.set(key, bodyMaterial(sign, level === 0));
  return { body: materials.get(key), glass: glassMaterial };
}
