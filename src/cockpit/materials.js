// Cockpit surfaces. Colour, roughness, metal and glow are stored per vertex, so one material covers metal, rubber and
// plastic. A small painted texture adds grain, dust and wear, and a close-up shadow map lets parts shade each other.
import * as THREE from 'three';
import { SELF_SHADOW } from './config.js';

// The third number of `surface` glows when positive. From 0 to -1 it is plastic pebbling, below -1 it is leather or cloth.
const surface = (color, rough, metal = 0, glow = 0) => ({ color, rough, metal, glow });
export const LOOK = {
  rubber: surface(0x1b1b1c, 0.82, 0, -0.5),
  plastic: surface(0x2b2c2e, 0.6, 0, -0.75),
  smooth: surface(0x232426, 0.42, 0, -0.12),
  gloss: surface(0x0a0b0c, 0.13),
  gap: surface(0x030303, 0.95),
  seat: surface(0x161617, 0.7, 0, -1.6),
  chrome: surface(0xdfe2e4, 0.08, 1),
  steel: surface(0xb9bdc0, 0.26, 1),
  alloy: surface(0xa5aaae, 0.36, 1),
  cast: surface(0x6d7173, 0.52, 0.9, -0.5),
  black: surface(0x3a3b3d, 0.44, 0.7),
  iron: surface(0x454547, 0.6, 0.8),
  disc: surface(0x8d9194, 0.3, 1),
  gold: surface(0xb98a37, 0.28, 1),
  hose: surface(0x141415, 0.5, 0, -0.2),
  headlamp: surface(0xfff3dc, 0.15, 0, 1.4),
  reflector: surface(0xd4d8da, 0.1, 1, 0.1),
  tail: surface(0xb40a10, 0.2, 0, 0.5),
  amber: surface(0xd86a08, 0.2, 0, 0.25),
  red: surface(0xa3140f, 0.4),
  leather: surface(0x2a2929, 0.56, 0, -1.8),
  cloth: surface(0x2b2d30, 0.92, 0, -1.9),
};
export const tint = (look, color) => ({ ...look, color });
export const CLEAR = { smoke: { color: 0x15181a, alpha: 0.42 }, clear: { color: 0xc4cfd2, alpha: 0.1 }, lens: { color: 0xdfe6ea, alpha: 0.06 } };

// Repeating noise: R leather, G plastic pebbles, B dirt, A fine scratches.
function detailTexture() {
  const N = 256;
  const data = new Uint8Array(N * N * 4);
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const lattice = (cells) => {
    const v = Array.from({ length: cells * cells }, random);
    return (x, y) => {
      const [fx, fy] = [(x / N) * cells, (y / N) * cells];
      const [i, j] = [Math.floor(fx), Math.floor(fy)];
      const s = (t) => t * t * (3 - 2 * t);
      const [u, w] = [s(fx - i), s(fy - j)];
      const at = (a, c) => v[((j + c) % cells) * cells + ((i + a) % cells)];
      return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - w) + (at(0, 1) * (1 - u) + at(1, 1) * u) * w;
    };
  };
  // Distance to the two nearest of jittered points gives cells with creases between them.
  const cells = (count) => {
    const p = Array.from({ length: count * count }, () => [random(), random()]);
    return (x, y) => {
      const [fx, fy] = [(x / N) * count, (y / N) * count];
      let [a, b] = [9, 9];
      for (let j = Math.floor(fy) - 1; j <= Math.floor(fy) + 1; j++) for (let i = Math.floor(fx) - 1; i <= Math.floor(fx) + 1; i++) {
        const [u, v] = p[((j + count) % count) * count + ((i + count) % count)];
        const d = Math.hypot(i + u - fx, j + v - fy);
        if (d < a) [a, b] = [d, a];
        else if (d < b) b = d;
      }
      return Math.min(1, (b - a) * 1.6);
    };
  };
  const [hide, fine, pebble] = [cells(22), cells(46), cells(40)];
  const [n4, n9, n21, n60] = [lattice(4), lattice(9), lattice(21), lattice(60)];
  const scratch = new Float32Array(N * N);
  for (let i = 0; i < 90; i++) {
    let [x, y] = [random() * N, random() * N];
    const a = random() * 6.28;
    const strength = 0.3 + random() * 0.7;
    for (let k = 0, length = 10 + random() * 60; k < length; k++, x += Math.cos(a), y += Math.sin(a)) scratch[((Math.floor(y) + N * 9) % N) * N + ((Math.floor(x) + N * 9) % N)] = strength;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4;
    data[o] = 255 * (0.7 * hide(x, y) + 0.3 * fine(x, y));
    data[o + 1] = 255 * pebble(x, y);
    data[o + 2] = 255 * (0.45 * n4(x, y) + 0.3 * n9(x, y) + 0.17 * n21(x, y) + 0.08 * n60(x, y));
    data[o + 3] = 255 * scratch[y * N + x];
  }
  const texture = new THREE.DataTexture(data, N, N);
  Object.assign(texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true });
  return texture;
}

// Filled in by self-shadow.js.
export const SELF = { map: { value: null }, matrix: { value: new THREE.Matrix4() }, on: { value: 0 } };
const detail = { value: null };

// Cockpit parts shade each other through SELF, so the wide shadow map must skip the rider's own bike: that is what
// moving this much closer to the sun does.
const CLEARANCE = 1.7 / 499;

function dress(material, { perVertex }) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { selfMap: SELF.map, selfMatrix: SELF.matrix, selfOn: SELF.on, detailMap: detail });
    const swap = (source, from, to) => {
      if (!source.includes(from)) throw new Error(`Shader text not found: ${from}`);
      return source.replace(from, to);
    };
    let v = swap(shader.vertexShader, '#include <common>', `#include <common>
      ${perVertex ? 'attribute vec3 surface; varying vec3 vSurface;' : ''}
      uniform mat4 selfMatrix; varying vec3 vSelf; varying vec3 vPart; varying vec3 vPartNormal;`);
    v = swap(v, '#include <shadowmap_vertex>', `#include <shadowmap_vertex>
      ${perVertex ? 'vSurface = surface;' : ''}
      vPart = position; vPartNormal = normal;
      vSelf = (selfMatrix * modelMatrix * vec4(transformed + objectNormal * 0.0022, 1.0)).xyz;
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        vDirectionalShadowCoord[0].z -= ${CLEARANCE.toFixed(6)};
      #endif`);
    shader.vertexShader = v;

    let f = swap(shader.fragmentShader, '#include <common>', `#include <common>
      ${perVertex ? '#define DUST 1.0\nvarying vec3 vSurface;' : '#define DUST 0.22\nconst vec3 vSurface = vec3(0.0);'}
      varying vec3 vSelf; varying vec3 vPart; varying vec3 vPartNormal;
      uniform highp sampler2DShadow selfMap; uniform float selfOn; uniform sampler2D detailMap; uniform mat3 normalMatrix;
      vec2 partUv; vec3 partU, partV; float partLod, partDirt;
      vec4 detailAt(vec2 uv, float size) { return textureLod(detailMap, uv / size, log2(max(partLod * 256.0 / size, 1.0))); }
      float selfLight() {
        if (selfOn < 0.5 || any(greaterThan(abs(vSelf - 0.5), vec3(0.499)))) return 1.0;
        float r = ${(SELF_SHADOW.softness / SELF_SHADOW.size).toFixed(6)}, z = vSelf.z - 0.0012;
        return 0.2 * (texture(selfMap, vec3(vSelf.xy, z)) + texture(selfMap, vec3(vSelf.xy + vec2(r, 0.4 * r), z)) + texture(selfMap, vec3(vSelf.xy + vec2(-0.4 * r, r), z))
          + texture(selfMap, vec3(vSelf.xy + vec2(-r, -0.4 * r), z)) + texture(selfMap, vec3(vSelf.xy + vec2(0.4 * r, -r), z)));
      }`);
    f = swap(f, '#include <color_fragment>', `#include <color_fragment>
      {
        vec3 a = abs(vPartNormal);
        if (a.x > a.y && a.x > a.z) { partUv = vPart.zy; partU = vec3(0,0,1); partV = vec3(0,1,0); }
        else if (a.y > a.z) { partUv = vPart.xz; partU = vec3(1,0,0); partV = vec3(0,0,1); }
        else { partUv = vPart.xy; partU = vec3(1,0,0); partV = vec3(0,1,0); }
        vec3 across = fwidth(vPart);
        partLod = max(across.x, max(across.y, across.z));
        partDirt = smoothstep(0.35, 0.75, detailAt(partUv, 0.21).b * 0.6 + detailAt(partUv + 0.03, 0.057).b * 0.4);
        // Road dust settles on what faces up.
        float dust = partDirt * (0.03 + 0.13 * smoothstep(0.2, 0.9, normalize(vPartNormal).y)) * (1.0 - max(vSurface.z, 0.0)) * DUST;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.255, 0.20), dust);
      }`);
    f = swap(f, '#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      ${perVertex ? 'roughnessFactor = vSurface.x;' : ''}
      roughnessFactor = clamp(roughnessFactor + (partDirt - 0.35) * 0.16 * DUST + detailAt(partUv, 0.055).a * 0.1, 0.04, 1.0);`);
    f = swap(f, '#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${perVertex ? 'metalnessFactor = vSurface.y;' : ''}`);
    f = swap(f, '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * max(vSurface.z, 0.0);');
    if (perVertex) {
      f = swap(f, '#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (vSurface.z < 0.0) {
        bool hide = vSurface.z < -1.0;
        float size = hide ? 0.05 : 0.032, e = size / 256.0 * max(1.0, partLod * 256.0 / size);
        vec3 h = hide ? vec3(detailAt(partUv, size).r, detailAt(partUv + vec2(e, 0.0), size).r, detailAt(partUv + vec2(0.0, e), size).r)
                      : vec3(detailAt(partUv, size).g, detailAt(partUv + vec2(e, 0.0), size).g, detailAt(partUv + vec2(0.0, e), size).g);
        float k = (hide ? -vSurface.z - 1.0 : -vSurface.z) * (hide ? 0.00045 : 0.00016) / e;
        normal = normalize(normal - normalMatrix * (partU * (h.y - h.x) + partV * (h.z - h.x)) * k);
      }`);
    }
    f = swap(f, '#include <lights_fragment_begin>', swap(THREE.ShaderChunk.lights_fragment_begin, 'getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color *= selfLight();'));
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => `cockpit-${perVertex}`;
  return material;
}

const cache = new Map();
const once = (key, make) => cache.get(key) ?? cache.set(key, make()).get(key);
const ready = () => { detail.value ??= detailTexture(); };

export const trimMaterial = () => once('trim', () => (ready(), dress(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide }), { perVertex: true })));
// `coat` is how glossy the lacquer is: 1 shines, near 0 is matte.
export const paintMaterial = (color, coat) => once(`paint${color}`, () => (ready(), dress(new THREE.MeshPhysicalMaterial({ color, metalness: 0.35, roughness: 0.42, clearcoat: coat, clearcoatRoughness: 0.04 + (1 - coat) * 0.4, side: THREE.DoubleSide }), { perVertex: false })));
export const glassMaterial = () => once('glass', () => new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.04, metalness: 0, envMapIntensity: 1.3, side: THREE.DoubleSide }));
export const printMaterial = (key, map) => once(`print${key}`, () => (ready(), dress(new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { perVertex: false })));
export const screenMaterial = (map, glow) => (ready(), dress(new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: glow, roughness: 0.35 }), { perVertex: false }));
