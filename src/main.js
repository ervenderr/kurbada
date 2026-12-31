import * as THREE from 'three';
import { BENCH, ROUTE, STEP } from './config.js';
import { createLoop } from './core/loop.js';
import { createEvents } from './core/events.js';
import { createInput } from './core/input.js';
import { createRenderer, createAdaptiveResolution } from './core/renderer.js';
import { createStreamer } from './core/streamer.js';
import { loadRoute } from './road/route.js';
import { MODULES } from './modules.js';
import { createBenchmark } from './bench.js';
import { START } from './bike/config.js';

const query = new URLSearchParams(location.search);
const benchmarking = query.has('bench');
const $ = (id) => document.getElementById(id);

async function start() {
  const { renderer, scene, camera, follow, resize, setPixelRatio, draw } = createRenderer($('app'));
  const route = await loadRoute();
  const input = createInput(renderer.domElement);
  const events = createEvents();
  const loading = new THREE.LoadingManager();
  const ctx = {
    scene, camera, renderer, route, input, events, loading,
    streamer: createStreamer({ scene, route }),
    settings: { bike: query.get('bike') ?? 'underbone', horizonLock: 0.35, volume: 0.8, mirrors: true, mouseLook: true },
    bike: null, traffic: null, game: null,
  };
  let state = 'menu'; // menu, riding, finished
  const set = (next) => {
    state = next;
    input.clear();
    events.emit('state', { state });
  };
  ctx.game = {
    get state() { return state; },
    play() {
      set('riding');
      if (!benchmarking && ctx.settings.mouseLook) renderer.domElement.requestPointerLock()?.catch?.((err) => console.warn('Mouse look is off, pointer lock failed:', err.message));
    },
    pause: () => set('menu'),
    restart(s = START.s) {
      ctx.traffic.clear?.(s, 60);
      ctx.bike.reset(s);
      ctx.streamer.fill(s);
      ctx.game.play();
    },
  };

  // A module may be async: models and textures load before the first frame.
  const modules = [];
  for (const create of MODULES) modules.push(await create(ctx));

  let bench = null;
  if (benchmarking) {
    bench = createBenchmark(ctx, renderer, query);
    ctx.bike.reset(bench.from);
    setPixelRatio(1);
    resize(BENCH.width, BENCH.height);
  } else {
    addEventListener('resize', () => resize(innerWidth, innerHeight));
    resize(innerWidth, innerHeight);
  }
  const adapt = benchmarking ? null : createAdaptiveResolution(setPixelRatio);

  const advance = createLoop({
    step: STEP.dt,
    maxSteps: STEP.maxPerFrame,
    fixedUpdate(dt) {
      for (const m of modules) m.fixedUpdate?.(dt);
      if (state === 'riding' && ctx.bike.s > route.length - ROUTE.finishGap) {
        set('finished');
        events.emit('finish', {});
      }
    },
    update(dt, alpha) {
      for (const m of modules) m.update?.(dt, alpha);
    },
  });
  ctx.streamer.fill(ctx.bike.s);
  advance(0); // place everything before the first frame, which is drawn behind the menu
  follow(ctx.bike.view.position);
  renderer.compile(scene, camera);
  draw(0);
  events.emit('ready', {});
  if (benchmarking) ctx.game.play();
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement !== renderer.domElement && state === 'riding') ctx.game.pause();
  });

  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const frameMs = Math.max(0, now - last);
    last = now;
    const began = performance.now();
    const dt = frameMs / 1000;
    if (state === 'riding') {
      input.poll();
      bench?.applyInput();
      ctx.autopilot?.(ctx.bike, input); // checkers set this
      advance(dt);
    }
    ctx.streamer.update(ctx.bike.s);
    follow(ctx.bike.view.position);
    const resolution = state === 'riding' ? adapt?.(dt) : null; // before drawing: changing resolution clears the canvas
    draw(dt);
    if (resolution) $('perf').textContent = `${Math.round(1000 / resolution.ms)} fps · ${resolution.dpr.toFixed(2)}x`;

    const result = bench?.record(frameMs, performance.now() - began);
    if (result) {
      console.log(`BENCH ${JSON.stringify(result)}`);
      window.__bench = result;
    }
  });

  if (import.meta.env.DEV) window.__game = { ctx, modules, advance };
}

start().catch((err) => {
  console.error('Game failed to start:', err);
  $('play').textContent = 'Could not start. Refresh to retry';
});
