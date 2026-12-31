import * as THREE from 'three';
import {
  EffectComposer, RenderPass, EffectPass, BloomEffect, HueSaturationEffect, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { RENDER } from '../config.js';
import { SUN_DIR, installHaze, paintSky } from './sky.js';

export const SHADOW_ONLY = 2; // layer of objects that cast a shadow but are not drawn

installHaze();

const LIGHT = {
  sun: 6.2,
  sunColor: 0xfff0d8,
  sky: 0.72, // strength of the light and reflections from the sky
  ground: 0x3d4a2c, // sunlit slopes seen from above, for light from below
  exposure: 0.8,
  haze: 0.0005, // per metre, squared exponential
  shadowRange: 55, // metres each way from the middle of the shadow map
  shadowAhead: 38, // the middle lies this far in front of the rider
};

export function createRenderer(container) {
  // antialias off: SMAA runs in the post chain, so MSAA would be wasted work
  const renderer = new THREE.WebGLRenderer({ antialias: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMappingExposure = LIGHT.exposure;
  renderer.info.autoReset = false; // the composer draws several times per frame; count them all
  renderer.prepasses = []; // extra pictures drawn before the frame, such as mirrors; here so the benchmark counts them
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xffffff, LIGHT.haze); // colours come from sky.js
  const camera = new THREE.PerspectiveCamera(RENDER.fov, 1, RENDER.near, RENDER.far);
  const sky = paintSky(renderer, { ground: LIGHT.ground });
  scene.background = sky.texture;
  scene.environment = sky.light;
  scene.environmentIntensity = LIGHT.sky;

  const sun = new THREE.DirectionalLight(LIGHT.sunColor, LIGHT.sun);
  const r = LIGHT.shadowRange;
  sun.castShadow = true;
  sun.shadow.mapSize.set(RENDER.shadowSize, RENDER.shadowSize);
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 500 });
  sun.shadow.camera.layers.enable(SHADOW_ONLY);
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  // Shadows cover the road in front of the rider. The map moves by whole texels, or its edges would shimmer.
  const across = new THREE.Vector3(0, 1, 0).cross(SUN_DIR).normalize();
  const upward = SUN_DIR.clone().cross(across);
  const texel = (2 * r) / RENDER.shadowSize;
  const ahead = new THREE.Vector3();
  function follow(pos) {
    camera.getWorldDirection(ahead).setY(0).normalize().multiplyScalar(LIGHT.shadowAhead);
    const at = sun.target.position.copy(pos).add(ahead);
    for (const axis of [across, upward]) {
      const d = at.dot(axis);
      at.addScaledVector(axis, Math.round(d / texel) * texel - d);
    }
    sun.position.copy(SUN_DIR).multiplyScalar(250).add(at);
  }

  // Contact shadows -> glow on bright reflections -> film-like tone curve -> smooth edges.
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  composer.addPass(new RenderPass(scene, camera));
  const ao = new N8AOPostPass(scene, camera, 1, 1);
  Object.assign(ao.configuration, { aoRadius: 1.4, distanceFalloff: 1, intensity: 1.7, halfRes: true, depthAwareUpsampling: true });
  ao.setQualityMode('Performance');
  ao.autoDetectTransparency = false; // smoke and flashes would switch on an extra pass over the whole scene
  composer.addPass(ao);
  composer.addPass(new EffectPass(
    camera,
    new BloomEffect({ intensity: 0.35, luminanceThreshold: 1, luminanceSmoothing: 0.3, mipmapBlur: true }),
    new VignetteEffect({ offset: 0.3, darkness: 0.4 }),
    new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
    new HueSaturationEffect({ saturation: 0.02 }),
  ));
  composer.addPass(new EffectPass(camera, new SMAAEffect()));

  let size = [1, 1];
  function resize(width, height) {
    size = [width, height];
    composer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  function setPixelRatio(value) {
    renderer.setPixelRatio(value);
    composer.setSize(...size);
  }
  function draw(dt) {
    renderer.info.reset();
    for (const pass of renderer.prepasses) pass(dt);
    composer.render(dt);
  }

  return { renderer, scene, camera, follow, resize, setPixelRatio, draw };
}

// Lowers render resolution when frames run slow and raises it back when there is headroom.
export function createAdaptiveResolution(setPixelRatio) {
  const max = Math.min(devicePixelRatio, RENDER.maxDpr);
  let dpr = max;
  let ema = 1000 / 60;
  let slowFor = 0;
  let fastFor = 0;
  setPixelRatio(dpr);

  const set = (value) => {
    dpr = THREE.MathUtils.clamp(value, RENDER.minDpr, max);
    setPixelRatio(dpr);
    slowFor = fastFor = 0;
  };
  return function adapt(dt) {
    ema += (Math.min(dt * 1000, 50) - ema) * 0.05; // one long hitch, such as loading, must not count as slow
    slowFor = ema > RENDER.slowMs ? slowFor + dt : 0;
    fastFor = ema < RENDER.fastMs ? fastFor + dt : 0;
    if (slowFor > 1 && dpr > RENDER.minDpr) set(dpr - 0.15);
    if (fastFor > 4 && dpr < max) set(dpr + 0.15);
    return { ms: ema, dpr };
  };
}
