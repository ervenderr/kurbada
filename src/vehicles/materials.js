// The few materials every vehicle shares. Colour, roughness, metal and glow are stored per vertex,
// so rubber, chrome, seats and lamps are all one draw call.
import * as THREE from 'three';
import { drawDecals } from './decals.js';

const surface = (color, rough, metal = 0, glow = 0) => ({ color, rough, metal, glow });
export const STYLE = {
  rubber: surface(0x151516, 0.85),
  plastic: surface(0x17181a, 0.55),
  gloss: surface(0x08090a, 0.12),
  gap: surface(0x030303, 0.9),
  under: surface(0x0c0c0d, 0.95),
  cabin: surface(0x2c2b2a, 0.85),
  seat: surface(0x3a3836, 0.8),
  chrome: surface(0xd6d9dc, 0.09, 1),
  steel: surface(0xb4b8bb, 0.24, 1),
  dull: surface(0x8b8f92, 0.45, 0.9),
  alloy: surface(0xa9adb1, 0.3, 0.9),
  iron: surface(0x4a4a4b, 0.6, 0.7),
  headlamp: surface(0xfff3dc, 0.2, 0, 1.6),
  reflector: surface(0xc9ced2, 0.12, 1, 0.12),
  tail: surface(0xb40a10, 0.2, 0, 0.55),
  amber: surface(0xd86a08, 0.25, 0, 0.3),
};
export const GLASS = {
  window: { color: 0x0a0f12, alpha: 0.76 },
  windscreen: { color: 0x0e1518, alpha: 0.5 },
  clear: { color: 0xcfd8dc, alpha: 0.14 },
  screen: { color: 0x9fb0b4, alpha: 0.2 },
  red: { color: 0x7d060b, alpha: 0.55 },
};

const trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
trim.onBeforeCompile = (shader) => {
  const swap = (source, chunk, code) => {
    const include = `#include <${chunk}>`;
    if (!source.includes(include)) throw new Error(`Shader chunk not found: ${chunk}`);
    return source.replace(include, `${include}\n${code}`);
  };
  shader.vertexShader = swap(swap(shader.vertexShader, 'common', 'attribute vec3 surface; varying vec3 vSurface;'), 'begin_vertex', 'vSurface = surface;');
  let f = swap(shader.fragmentShader, 'common', 'varying vec3 vSurface;');
  f = swap(f, 'roughnessmap_fragment', 'roughnessFactor = vSurface.x;');
  f = swap(f, 'metalnessmap_fragment', 'metalnessFactor = vSurface.y;');
  shader.fragmentShader = swap(f, 'emissivemap_fragment', 'totalEmissiveRadiance += vColor.rgb * vSurface.z;');
};
const glass = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.03, metalness: 0, envMapIntensity: 1.8 });

export const paintMaterial = (color) => new THREE.MeshPhysicalMaterial({ color, metalness: 0.2, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.03 });

// Without a browser there is no canvas, so tests get plain decals.
function decalMaterial(kind) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.05, alphaTest: 0.5 });
  if (typeof document === 'undefined') return material;
  const map = new THREE.CanvasTexture(drawDecals(kind));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  material.map = map;
  return material;
}

const decals = new Map();
export function layerMaterials(kind) {
  if (!decals.has(kind)) decals.set(kind, decalMaterial(kind));
  return { trim, glass, decal: decals.get(kind) };
}

const lens = (color, glow, emissiveIntensity) => new THREE.MeshStandardMaterial({ color, roughness: 0.15, emissive: glow, emissiveIntensity });
export const SIREN = {
  red: { on: lens(0xff1420, 0xff2a20, 9), off: lens(0x6a0910, 0x6a0910, 0.1) },
  blue: { on: lens(0x1440ff, 0x2a5cff, 9), off: lens(0x0a1c70, 0x0a1c70, 0.1) },
};
