// Everything you hear, made with Web Audio: silent unless riding with the tab in view.
import { BIRDS, MIX, RIDE_SOUND, RIDER_ENGINES } from './config.js';
import { rideSound, startRide } from './engine.js';
import { createMixer } from './mixer.js';
import { bakeSamples } from './samples.js';
import { createTrafficSound } from './traffic.js';

const between = ([low, high]) => low + Math.random() * (high - low);

export async function create(ctx) {
  if (ctx.headless) return {};
  const mixer = createMixer(new AudioContext({ latencyHint: 'interactive' }), bakeSamples());
  return connect(ctx, mixer);
}

export async function connect(ctx, mixer) {
  const { events, settings } = ctx;
  const { context, ears } = mixer;
  const loops = Object.fromEntries(['wind', 'roll', 'gravel', 'skid', 'scrape', 'insects'].map((name) => [name, mixer.loop(name)]));
  const traffic = createTrafficSound(mixer);
  const engine = await mixer.engine(RIDER_ENGINES[ctx.bike.kind]).catch((err) => {
    console.warn('No engine sound:', err.message);
    return null;
  });
  let ride = startRide();
  let wait = 0;
  let bird = 2;
  let sleep = 0;
  let volume = 0;

  function wake() {
    clearTimeout(sleep);
    context.resume().catch((err) => console.warn('Sound is off:', err.message));
    volume = settings.volume;
    mixer.setVolume(volume);
  }

  // Fades out first: stopping the clock at full volume would click.
  function hush() {
    clearTimeout(sleep);
    volume = 0;
    mixer.setVolume(0);
    sleep = setTimeout(() => context.suspend(), MIX.sleepMs);
  }

  const listen = () => (ctx.game.state === 'riding' && !document.hidden ? wake() : hush());
  events.on('state', listen);
  document.addEventListener('visibilitychange', listen);
  events.on('bike', ({ kind }) => engine?.choose(RIDER_ENGINES[kind]));
  events.on('fall', ({ speed }) => mixer.play('crash', { gain: 0.35 + Math.min(1, speed / 15) * 0.65 }));
  events.on('pass', () => mixer.play('whoosh', { gain: 0.3 + Math.min(1, ctx.bike.speed / 25), rate: 0.9 + Math.random() * 0.2 }));
  events.on('horn', ({ position }) => {
    const from = ctx.traffic?.list.find((v) => Math.hypot(v.position.x - position.x, v.position.z - position.z) < 1);
    mixer.play(/jeep|bus|truck/i.test(from?.kind) ? 'hornJeepney' : 'horn', { at: position, rate: from ? 0.92 + (from.id % 5) * 0.04 : 1.12 });
  });

  function moveEars() {
    const { position, yaw } = ctx.bike.view;
    Object.assign(ears, { x: position.x, y: position.y, z: position.z, rightX: -Math.cos(yaw), rightZ: Math.sin(yaw) });
  }

  function sing(nature, dt) {
    loops.insects.set(nature * RIDE_SOUND.insectGain);
    bird -= dt;
    if (bird > 0) return;
    bird = between(BIRDS.wait);
    if (nature < 0.05) return;
    const angle = Math.random() * Math.PI * 2;
    const away = between(BIRDS.away);
    const at = { x: ears.x + Math.sin(angle) * away, y: ears.y + 6, z: ears.z + Math.cos(angle) * away };
    mixer.play(BIRDS.names[Math.floor(Math.random() * BIRDS.names.length)], { at, gain: nature, rate: 0.9 + Math.random() * 0.2 });
  }

  function update(dt) {
    const { bike } = ctx;
    moveEars();
    const [next, sound] = rideSound(ride, bike, dt);
    ride = next;
    engine?.set(sound.rpm, sound.load, bike.speed);
    if (sound.shifted) mixer.play('clunk');
    loops.wind.set(sound.wind, 1, 0, sound.windHz);
    loops.roll.set(sound.roll, 0.7 + bike.speed / 40);
    loops.gravel.set(sound.gravel, 0.7 + bike.speed / 25);
    loops.skid.set(sound.skid, 0.95);
    loops.scrape.set(sound.scrape, 0.75 + bike.speed / 30);
    sing(sound.nature, dt);
    traffic(ctx.traffic?.list ?? [], dt);
    if (volume !== settings.volume) mixer.setVolume((volume = settings.volume));
  }

  return {
    update(dt) {
      if (ctx.input?.take('horn')) events.emit('horn', { position: ctx.bike.position }); // traffic listens too
      if (ctx.game.state !== 'riding' || context.state !== 'running') return;
      wait += dt;
      if (wait < 1 / RIDE_SOUND.hz - 0.002) return;
      update(wait);
      wait = 0;
    },
  };
}
