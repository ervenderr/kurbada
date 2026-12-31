import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import {
  EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { RENDER } from '../config.js';

const SUN_DIR = new THREE.Vector3(0.5, 0.62, 0.42).normalize(); // mid-afternoon

function buildSky(size, { rayleigh, turbidity }) {
  const sky = new Sky();
  sky.scale.setScalar(size);
  const u = sky.material.uniforms;
  Object.assign(u.turbidity, { value: turbidity }); // haze
  Object.assign(u.rayleigh, { value: rayleigh });
  Object.assign(u.mieCoefficient, { value: 0.004 });
  Object.assign(u.mieDirectionalG, { value: 0.8 });
  Object.assign(u.cloudCoverage, { value: 0.45 });
  u.sunPosition.value.copy(SUN_DIR);
  return sky;
}

export function createRenderer(container) {
  // antialias off: SMAA runs in the post chain, so MSAA would be wasted work
  const renderer = new THREE.WebGLRenderer({ antialias: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMappingExposure = RENDER.exposure;
  renderer.info.autoReset = false; // the composer draws several times per frame; count them all
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(RENDER.haze, RENDER.hazeDensity);
  const camera = new THREE.PerspectiveCamera(RENDER.fov, 1, RENDER.near, RENDER.far);
  const sky = buildSky(RENDER.far * 0.9, { rayleigh: 1.1, turbidity: 7 });
  scene.add(sky);

  // Light and reflections come from the same sky, with sunlit ground below the horizon.
  const lightScene = new THREE.Scene();
  const lightSky = buildSky(400, { rayleigh: 0.35, turbidity: 9 }); // less blue, or shaded streets turn navy
  lightSky.material.uniforms.showSunDisc.value = 0; // the sun is its own light; twice would blow out reflections
  const bounce = new THREE.Mesh(
    new THREE.CircleGeometry(180, 32).rotateX(-Math.PI / 2).translate(0, -12, 0),
    new THREE.MeshBasicMaterial({ color: RENDER.groundBounce }),
  );
  lightScene.add(lightSky, bounce);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(lightScene, 0, 0.1, 1000).texture;
  scene.environmentIntensity = RENDER.skyLight;
  pmrem.dispose();

  const sun = new THREE.DirectionalLight(0xffe9cc, RENDER.sunLight);
  const r = RENDER.shadowRange;
  sun.castShadow = true;
  sun.shadow.mapSize.set(RENDER.shadowSize, RENDER.shadowSize);
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 500 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  // Shadows only cover the area around the player. Moving in coarse steps stops the edges shimmering.
  function follow(pos) {
    const snap = 4;
    sun.target.position.set(...[pos.x, pos.y, pos.z].map((v) => Math.round(v / snap) * snap));
    sun.position.copy(SUN_DIR).multiplyScalar(250).add(sun.target.position);
    sky.position.copy(pos);
  }

  // Contact shadows -> glow on bright reflections -> film-like tone curve -> smooth edges.
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  composer.addPass(new RenderPass(scene, camera));
  const ao = new N8AOPostPass(scene, camera, 1, 1);
  Object.assign(ao.configuration, { aoRadius: 2.2, distanceFalloff: 1, intensity: 2.6, halfRes: true, depthAwareUpsampling: true });
  ao.setQualityMode('Performance');
  ao.autoDetectTransparency = false; // smoke and flashes would switch on an extra pass over the whole scene
  composer.addPass(ao);
  composer.addPass(new EffectPass(
    camera,
    new BloomEffect({ intensity: 0.35, luminanceThreshold: 1, luminanceSmoothing: 0.3, mipmapBlur: true }),
    new VignetteEffect({ offset: 0.3, darkness: 0.4 }),
    new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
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
