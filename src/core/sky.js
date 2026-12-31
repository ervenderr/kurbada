// The air: a sky painted once into a cube map (haze, sun glow, raymarched clouds), and fog that uses the same haze
// colours, so far ridges turn blue and melt into the horizon.
import * as THREE from 'three';

// About 10 in the morning: the sun stands in the south-east. +X is east, +Z south.
export const SUN_DIR = new THREE.Vector3(0.47, 0.7, 0.54).normalize();
const FACE = 1024;
// Radiance on the scale of the sun light in renderer.js, where a sunlit white wall is about 2.
const AIR = {
  haze: [0.70, 0.83, 0.95], // horizon away from the sun
  glow: [1.35, 1.22, 1.0], // horizon under the sun
  zenith: [0.10, 0.235, 0.56],
  shade: [0.24, 0.40, 0.62], // thin air in front of a near ridge
  ridges: [1200, 6500], // metres over which the first turns into the horizon
};

const vec = (v) => `vec3(${v.map((n) => n.toFixed(4)).join(', ')})`;
const HAZE = `
  vec3 hazeToward(vec3 dir) {
    float s = max(dot(normalize(vec3(dir.x, 0.0, dir.z) + 1e-5), ${vec(new THREE.Vector3(SUN_DIR.x, 0, SUN_DIR.z).normalize().toArray())}), 0.0);
    return mix(${vec(AIR.haze)}, ${vec(AIR.glow)}, s * s * s * 0.55);
  }`;

// Every material with fog picks this up, so it must run before the first one is compiled.
export function installHaze() {
  const chunk = THREE.ShaderChunk;
  chunk.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth;\n varying vec3 vFogRay;\n#endif';
  chunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth = -mvPosition.z;\n vFogRay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif';
  // The road mixes towards fogColor by its own rule, which is also the one below. The name stands for the air in that
  // direction, so ground, plants and vehicles all fade alike.
  chunk.fog_pars_fragment = `#ifdef USE_FOG
    uniform vec3 fogColor;
    uniform float fogDensity;
    varying float vFogDepth;
    varying vec3 vFogRay;
    ${HAZE}
    vec3 airToward(vec3 ray) {
      return mix(${vec(AIR.shade)}, hazeToward(ray), smoothstep(${AIR.ridges.map((v) => v.toFixed(1)).join(', ')}, length(ray)));
    }
    #define fogColor airToward(vFogRay)
  #endif`;
  chunk.fog_fragment = `#ifdef USE_FOG
    float fogReach = min(vFogDepth, 1600.0) + max(vFogDepth - 1600.0, 0.0) * 0.42;
    float fogAmount = max(1.0 - exp(-fogDensity * fogDensity * fogReach * fogReach), smoothstep(5200.0, 6900.0, vFogDepth));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogAmount);
  #endif`;
}

const fragmentShader = `
  varying vec3 vRay;
  uniform float disc;
  const vec3 SUN = ${vec(SUN_DIR.toArray())};
  ${HAZE}
  float hash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  const float LOW = 1500.0, HIGH = 2350.0;
  // Fair-weather heaps: flat bases, rounded tops, clear gaps.
  float density(vec3 p, int octaves) {
    float h = (p.y - LOW) / (HIGH - LOW);
    if (h < 0.0 || h > 1.0) return 0.0;
    float region = noise(vec3(p.xz * 0.00034 + 3.3, 1.0)) * 0.6 + noise(vec3(p.xz * 0.0011, 4.0)) * 0.4;
    float body = smoothstep(0.5, 0.78, region);
    if (body <= 0.0) return 0.0;
    float n = 0.0, a = 0.5;
    vec3 q = p * 0.0031;
    for (int i = 0; i < octaves; i++) { n += a * noise(q); q = q * 2.17 + 3.1; a *= 0.56; }
    float shape = body * smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(body * 0.75, body * 0.75 + 0.3, h));
    return clamp((n - 1.1 + shape * 0.92) * 3.2, 0.0, 1.0);
  }
  void main() {
    vec3 dir = normalize(vRay);
    float up = max(dir.y, 0.0);
    float toSun = max(dot(dir, SUN), 0.0);
    vec3 haze = hazeToward(dir);
    vec3 sky = mix(${vec(AIR.zenith)}, haze, exp(-up * 4.2));
    sky += vec3(1.0, 0.9, 0.72) * (0.55 * pow(toSun, 24.0) + 0.22 * pow(toSun, 5.0)) * (1.0 - 0.4 * exp(-up * 6.0));
    // High thin veil.
    if (dir.y > 0.02) {
      vec2 v = dir.xz / (dir.y + 0.12);
      float veil = noise(vec3(v * vec2(1.1, 3.1), 2.0)) * 0.5 + noise(vec3(v * vec2(3.0, 9.0) + 5.0, 8.0)) * 0.3 + noise(vec3(v * 14.0, 3.0)) * 0.12;
      sky = mix(sky, haze * 1.25, smoothstep(0.42, 0.85, veil) * 0.45 * smoothstep(0.02, 0.3, dir.y));
    }
    sky += vec3(1.0, 0.93, 0.8) * disc * (60.0 * smoothstep(0.99994, 0.99998, toSun) + 2.5 * pow(toSun, 900.0));
    if (dir.y > 0.035) {
      float near = LOW / dir.y, far = HIGH / dir.y;
      const int STEPS = 72;
      float stride = (far - near) / float(STEPS);
      float t = near + stride * hash(dir * 917.0);
      float through = 1.0;
      vec3 light = vec3(0.0);
      float phase = 0.75 + 1.6 * pow(toSun, 8.0);
      for (int i = 0; i < STEPS && through > 0.02; i++, t += stride) {
        vec3 p = dir * t;
        float d = density(p, 6);
        if (d <= 0.0) continue;
        float above = density(p + SUN * 90.0, 4) * 90.0 + density(p + SUN * 240.0, 3) * 170.0 + density(p + SUN * 520.0, 3) * 280.0;
        float sun = exp(-above * 0.0062) * 0.6 + exp(-above * 0.0016) * 0.4;
        float h = (p.y - LOW) / (HIGH - LOW);
        vec3 lit = vec3(1.0, 0.95, 0.87) * 1.55 * sun * phase + vec3(0.42, 0.50, 0.62) * (0.45 + 0.65 * h);
        float gone = 1.0 - exp(-d * min(stride, 120.0) * 0.016);
        light += through * gone * lit;
        through *= 1.0 - gone;
      }
      float faint = exp(-near * 0.00009) * smoothstep(0.035, 0.12, dir.y);
      sky = mix(sky, sky * through + light, faint);
    }
    gl_FragColor = vec4(sky, 1.0);
  }`;

// Paints the sky once. `texture` is for scene.background; `light` is a softer copy without the sun, for reflections.
export function paintSky(renderer, { ground, face = FACE }) {
  const material = new THREE.ShaderMaterial({
    uniforms: { disc: { value: 1 } },
    vertexShader: 'varying vec3 vRay; void main() { vRay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const box = new THREE.Mesh(new THREE.BoxGeometry(100, 100, 100), material);
  const scene = new THREE.Scene();
  scene.add(box);
  const target = new THREE.WebGLCubeRenderTarget(face, { type: THREE.HalfFloatType });
  new THREE.CubeCamera(1, 200, target).update(renderer, scene);

  // The sun is its own light: with the disc, reflections would count it twice.
  material.uniforms.disc.value = 0;
  const bounce = new THREE.Mesh(new THREE.CircleGeometry(45, 32).rotateX(-Math.PI / 2).translate(0, -4, 0), new THREE.MeshBasicMaterial({ color: ground }));
  scene.add(bounce);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const light = pmrem.fromScene(scene, 0, 0.1, 1000).texture;
  pmrem.dispose();
  for (const mesh of [box, bounce]) { mesh.geometry.dispose(); mesh.material.dispose(); }
  return { texture: target.texture, light };
}
