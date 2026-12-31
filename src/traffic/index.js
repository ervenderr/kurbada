// Traffic: the simulation, tied to the player's bike, the shared events and the drawing.
import { PLAYER, TRAFFIC } from './config.js';
import { createDrawing } from './draw.js';
import { createSim } from './sim.js';

const TAU = Math.PI * 2;

function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function create(ctx) {
  const { route, events } = ctx;
  const sim = createSim({
    route,
    random: seeded(ctx.trafficSeed ?? (ctx.headless ? 1 : Date.now())),
    horn: (v) => events.emit('horn', { position: v.position }),
  });
  const { list, player } = sim;
  const sides = new Map(); // id -> was it ahead of the player
  let clock = 0;

  function watchPlayer() {
    const { bike } = ctx;
    const jumped = Math.abs(bike.s - player.s) > TRAFFIC.jump;
    const heading = Math.cos(bike.yaw - route.at(bike.s).yaw);
    player.s = bike.s;
    player.offset = player.lat = player.goal = bike.offset;
    player.speed = bike.speed;
    player.vel = bike.speed * heading;
    player.yaw = bike.yaw;
    player.position.x = bike.position.x;
    player.position.y = bike.position.y;
    player.position.z = bike.position.z;
    if (jumped) {
      sides.clear();
      sim.rebuild();
    }
  }

  // Tells the others when the player and a vehicle go past each other closely.
  function reportPasses() {
    for (const v of list) {
      const ahead = v.s > player.s;
      const was = sides.get(v.id);
      sides.set(v.id, ahead);
      if (was === undefined || was === ahead) continue;
      const gap = Math.abs(v.offset - player.offset) - v.half.x - PLAYER.half.x;
      if (gap < PLAYER.passGap && Math.abs(v.vel - player.vel) > PLAYER.passSpeed) events.emit('pass', { id: v.id, gap: Math.max(0, gap) });
    }
    if (sides.size > 200) sides.clear();
  }

  const draw = ctx.headless ? null : createDrawing(ctx.scene, TRAFFIC.capacity);
  ctx.traffic = { list, clear: sim.clear, sim };
  watchPlayer();

  return {
    fixedUpdate(dt) {
      watchPlayer();
      sim.step(dt);
      reportPasses();
    },
    update(dt, alpha) {
      if (!draw) return;
      if (Math.abs(ctx.bike.s - player.s) > TRAFFIC.jump) watchPlayer(); // moved while the game was paused
      clock += dt;
      const blink = clock % 0.8 < 0.45 ? 3 : 0.3;
      for (const v of list) {
        const { before, view, position } = v;
        view.x = before.x + (position.x - before.x) * alpha;
        view.y = before.y + (position.y - before.y) * alpha;
        view.z = before.z + (position.z - before.z) * alpha;
        view.yaw = before.yaw + (v.yaw - before.yaw) * alpha;
        view.pitch = before.pitch + (v.pitch - before.pitch) * alpha;
        view.lean = before.lean + (v.lean - before.lean) * alpha;
        v.lights[0] = (before.wheel + (v.wheel - before.wheel) * alpha) % TAU;
        v.lights[2] = v.stop ? blink : 1;
      }
      draw(list, ctx.camera.position);
    },
  };
}
