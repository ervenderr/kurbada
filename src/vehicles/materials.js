// What vehicles are made of. Colour, roughness, metal and glow are stored per vertex, so paint, rubber, chrome, seats,
// lamps and painted signs are all one draw call. Paint and clothes colours, wheel spin and lamps come from each instance.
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
  tail: { ...surface(0xa00408, 0.2, 0, 0.55), lamp: 1 },
  amber: { ...surface(0xd86a08, 0.25, 0, 0.3), lamp: 2 },
};
export const GLASS = {
  window: { color: 0x0a0f12, alpha: 0.76 },
  windscreen: { color: 0x0e1518, alpha: 0.5 },
  clear: { color: 0xcfd8dc, alpha: 0.14 },
  screen: { color: 0x9fb0b4, alpha: 0.2 },
  red: { color: 0x7d060b, alpha: 0.55 },
};


// Vertex data: surface = roughness, metal, glow; info = tint, lamp (-1 on a number plate), and the axle's y and z for parts that spin.
// Instance data: aPaint, aCloth, and aState = wheel angle, brake lights 0..1, blinkers 0..1, and aPlate = which number.
const VERTEX = [
  ['common', `attribute vec3 surface; attribute vec4 info; attribute vec3 aPaint; attribute vec3 aCloth; attribute vec3 aState; attribute vec3 aPlate;
varying vec3 vSurface; varying float vPaint;
vec2 roll(vec2 p) { float c = cos(aState.x); float s = sin(aState.x); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }`],
  ['uv_vertex', `#ifdef USE_MAP
if (info.y < -0.5) vMapUv += aPlate.xy;
#endif`],
  ['beginnormal_vertex', 'if (info.z > 0.0) objectNormal.yz = roll(objectNormal.yz);'],
  ['begin_vertex', `if (info.z > 0.0) transformed.yz = info.zw + roll(transformed.yz - info.zw);
vSurface = surface;
vPaint = 1.0 - step(0.5, abs(info.x - 1.0));
if (info.y > 1.5) vSurface.z *= aState.z; else if (info.y > 0.5) vSurface.z *= 0.5 + 3.5 * aState.y;`],
  ['color_vertex', 'if (info.x > 1.5) vColor.rgb *= aCloth; else if (info.x > 0.5) vColor.rgb *= aPaint;'],
];
// The sky map is open down to the horizon, but this road runs between hills: near level, vehicles mirror those instead.
// Kept dark, or the sides seen from behind would lose their paint colour in the reflection.
const HILLS = ['lights_fragment_maps', `{
  float up = transformDirectionByInverseViewMatrix(reflect(-geometryViewDir, geometryNormal), viewMatrix).y;
  vec3 around = mix(vec3(0.075, 0.08, 0.065), vec3(1.0), smoothstep(0.05, 0.5, up));
  radiance *= around;
#ifdef USE_CLEARCOAT
  clearcoatRadiance *= around;
#endif
}`];
const FRAGMENT = [
  HILLS,
  ['common', 'varying vec3 vSurface; varying float vPaint;'],
  ['roughnessmap_fragment', 'roughnessFactor = vSurface.x;'],
  ['metalnessmap_fragment', 'metalnessFactor = vSurface.y;'],
  ['emissivemap_fragment', 'totalEmissiveRadiance += vColor.rgb * vSurface.z;'],
];

function patchShader(source, edits) {
  return edits.reduce((code, [chunk, extra]) => {
    const include = `#include <${chunk}>`;
    if (!code.includes(include)) throw new Error(`Shader chunk not found: ${chunk}`);
    return code.replace(include, `${include}\n${extra}`);
  }, source);
}

// Without a browser there is no canvas, so tests get plain signs.
const signs = new Map();
function signTexture(kind) {
  if (typeof document === 'undefined') return null;
  if (!signs.has(kind)) {
    const map = new THREE.CanvasTexture(drawDecals(kind));
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    signs.set(kind, map);
  }
  return signs.get(kind);
}

// `gloss` adds a clear coat over the paint, for vehicles close by.
export function bodyMaterial(kind, gloss) {
  const base = { vertexColors: true, roughness: 1, metalness: 1, map: signTexture(kind) };
  const material = gloss ? new THREE.MeshPhysicalMaterial({ ...base, clearcoat: 1, clearcoatRoughness: 0.04 }) : new THREE.MeshStandardMaterial(base);
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = patchShader(shader.vertexShader, VERTEX);
    shader.fragmentShader = patchShader(shader.fragmentShader, gloss ? [...FRAGMENT, ['lights_physical_fragment', 'material.clearcoat *= vPaint * 0.6;']] : FRAGMENT);
  };
  material.customProgramCacheKey = () => `vehicle-${gloss}`;
  return material;
}
export const glassMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.03, metalness: 0, envMapIntensity: 1.8 });
glassMaterial.onBeforeCompile = (shader) => { shader.fragmentShader = patchShader(shader.fragmentShader, [HILLS]); };
