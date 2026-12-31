import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STEP } from '../src/config.js';
import { overlaps } from '../src/traffic/boxes.js';
import { create } from '../src/traffic/index.js';
import { createSim } from '../src/traffic/sim.js';
import { headless, realRoute } from './world.js';

const route = realRoute();
const MINUTE = 60 / STEP.dt;

// A player who keeps to the lane, slows for bends and for whatever is in front, and sometimes stops for a while.
function ride(seed, { s = 1500, kmh = 50, offset = () => 1.75, stops = true } = {}) {
  const ctx = headless(route);
  ctx.trafficSeed = seed;
  const bike = { s, offset: offset(0), position: { x: 0, y: 0, z: 0 }, yaw: 0, speed: 0 };
  const put = () => {
    const { x, y, z, yaw } = route.place(bike.s, bike.offset);
    Object.assign(bike.position, { x, y, z });
    bike.yaw = yaw;
  };
  put();
  ctx.bike = bike;
  const module = create(ctx);
  let time = 0;
  return {
    ctx, bike, put,
    step() {
      const { list, sim } = ctx.traffic;
      let want = stops && time % 120 > 100 ? 0 : Math.min(kmh / 3.6, sim.guide.bendSpeed('motorcycle', bike.s, 1));
      for (const v of list) {
        const gap = v.s - bike.s - v.half.z - 1.05;
        if (v.s > bike.s && gap < 55 && Math.abs(v.offset - bike.offset) < v.wide + 0.6) want = Math.min(want, Math.max(0, v.vel + (gap - 6) * 0.5));
      }
      bike.speed = Math.max(0, bike.speed + Math.max(-7 * STEP.dt, Math.min(3 * STEP.dt, want - bike.speed)));
      bike.s += bike.speed * STEP.dt;
      bike.offset = offset(time);
      put();
      time += STEP.dt;
      module.fixedUpdate(STEP.dt);
    },
  };
}

// Checked without the traffic's own idea of what can be seen: does the ground block the line from the rider's eyes?
function inSight(a, b) {
  const [p, q] = [route.at(a), route.at(b)];
  for (let t = 0.03; t < 0.98; t += 0.03) {
    if (route.groundHeight(p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t) > p.y + (q.y - p.y) * t + 1.5) return false;
  }
  return true;
}

for (const seed of [1, 2]) {
  test(`ten minutes among 30 vehicles without a touch, seed ${seed}`, () => {
    const world = ride(seed);
    const { list, sim } = world.ctx.traffic;
    const { player } = sim;
    const known = new Set(list.map((v) => v.id));
    const outside = new Map(); // id -> steps over the centre line without overtaking
    const kinds = new Set();
    let total = 0;
    let bikes = 0;
    let spent = 0;
    for (let i = 0; i < 10 * MINUTE; i++) {
      const began = performance.now();
      world.step();
      spent += performance.now() - began;
      total += list.length;
      for (const v of list) {
        kinds.add(v.kind);
        if (v.kind === 'motorcycle') bikes++;
        if (!known.has(v.id)) {
          known.add(v.id);
          const ahead = v.s - player.s;
          if (ahead > 0 && ahead < 250) assert.ok(!inSight(player.s, v.s), `a ${v.kind} appeared ${ahead.toFixed(0)} m ahead in plain view`);
        }
        const out = !v.pass && v.lat - v.half.x < -0.05 ? (outside.get(v.id) ?? 0) + 1 : 0;
        outside.set(v.id, out);
        assert.ok(out < 6 / STEP.dt, `${v.kind} ${v.id} stayed on the wrong side without overtaking`);
        assert.ok(Number.isFinite(v.position.x + v.position.y + v.yaw + v.pitch + v.lean));
        assert.ok(!overlaps(v, player), `${v.kind} went through the player at ${player.s.toFixed(0)} m`);
        for (const o of list) {
          if (o.id > v.id && Math.abs(o.s - v.s) < 14) assert.ok(!overlaps(v, o), `${v.kind} and ${o.kind} touch at ${v.s.toFixed(0)} m`);
        }
      }
    }
    const steps = 10 * MINUTE;
    assert.ok(total / steps > 27, `only ${(total / steps).toFixed(1)} vehicles on average`);
    assert.ok(bikes / total > 0.35, 'motorcycles should be the most common');
    assert.ok(kinds.size >= 7, `only saw ${[...kinds]}`);
    assert.ok(sim.stats.blocked < 60, `${sim.stats.blocked} last-moment stops: the drivers are not looking ahead`);
    assert.ok(spent / steps < 1, `${(spent / steps).toFixed(2)} ms a step`);
  });
}

test('traffic copes with a player who rides on the wrong side and weaves', () => {
  for (const offset of [() => -1.75, (t) => 0.4 + 2.2 * Math.sin(t * 0.5)]) {
    const world = ride(5, { kmh: 40, offset, stops: false });
    const { list, sim } = world.ctx.traffic;
    for (let i = 0; i < 3 * MINUTE; i++) {
      world.step();
      for (const v of list) for (const o of list) if (o.id > v.id && Math.abs(o.s - v.s) < 14) assert.ok(!overlaps(v, o));
    }
    assert.ok(list.some((v) => v.dir < 0 && v.s > sim.player.s), 'oncoming traffic dried up');
  }
});

test('a queue forms behind a stopped vehicle and motorcycles filter past it', () => {
  let r = 7;
  const random = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  const sim = createSim({ route, random });
  // The shortest view on the road, so that nobody dares to overtake.
  let at = 1000;
  for (let s = 1000; s < 9000; s += 10) if (sim.guide.sight(s, 1) < sim.guide.sight(at, 1)) at = s;
  Object.assign(sim.player, { s: at - 200, offset: 60, lat: 60, goal: 60 });
  const stopped = sim.add({ kind: 'truck', s: at, dir: 1, speed: 0, lane: 1.8 });
  stopped.hold = true;
  const cars = ['sedan', 'jeepney', 'suv', 'pickup'].map((kind, i) => sim.add({ kind, s: at - 40 - i * 28, dir: 1, force: true }));
  const bikes = [0, 1, 2].map((i) => sim.add({ kind: 'motorcycle', s: at - 165 - i * 25, dir: 1, force: true }));
  assert.ok([...cars, ...bikes].every(Boolean));
  let queued = false;
  const steps = 60 / STEP.dt;
  for (let i = 0; i < steps; i++) {
    sim.step(STEP.dt);
    queued ||= cars.every((v) => v.speed < 0.3 && v.s < at) && bikes.some((v) => v.s > at);
  }
  assert.ok(queued, 'no queue');
  assert.ok(bikes.filter((v) => v.s > at + 5).length >= 2, `motorcycles at ${bikes.map((v) => (v.s - at).toFixed(0))}`);
});

test('vehicles brake behind the player, sound the horn when cut off, and overtake a slow one', () => {
  const setup = (kind, gap, speed) => {
    const ctx = headless(route);
    const bike = { s: 3000, offset: 1.75, position: { x: 0, y: 0, z: 0 }, yaw: 0, speed: 0 };
    ctx.bike = bike;
    ctx.horns = 0;
    ctx.events.on('horn', ({ position }) => { assert.ok(Number.isFinite(position.x)); ctx.horns++; });
    const { fixedUpdate } = create(ctx);
    // The straightest place there is.
    const { sim } = ctx.traffic;
    for (let s = 1000; s < 9000; s += 10) if (sim.guide.sight(s - 60, 1) > sim.guide.sight(bike.s - 60, 1)) bike.s = s;
    const put = () => { const p = route.place(bike.s, bike.offset); Object.assign(bike.position, { x: p.x, y: p.y, z: p.z }); bike.yaw = p.yaw; };
    put();
    fixedUpdate(STEP.dt);
    const empty = () => { for (const v of [...sim.list]) if (v !== car) sim.clear(v.s, 0.01); };
    let car = null;
    empty();
    car = sim.add({ kind, s: bike.s - gap, dir: 1, speed, want: 14, force: true });
    return { ctx, bike, car, run(seconds, each = () => {}) { for (let i = 0; i < seconds / STEP.dt; i++) { bike.s += bike.speed * STEP.dt; put(); fixedUpdate(STEP.dt); empty(); each(); assert.ok(!overlaps(car, sim.player), 'hit the player'); } } };
  };
  const cut = setup('jeepney', 12, 13); // stops dead right in front of it
  cut.run(3);
  assert.ok(cut.car.speed < 0.5 && cut.car.s < cut.bike.s);
  assert.ok(cut.ctx.horns > 0, 'no horn');

  const slow = setup('sedan', 40, 13);
  slow.bike.speed = 4;
  let nearest = Infinity;
  slow.run(25, () => { if (Math.abs(slow.car.s - slow.bike.s) < 2) nearest = Math.min(nearest, Math.abs(slow.car.offset - slow.bike.offset) - slow.car.half.x - 0.42); });
  assert.ok(slow.car.s > slow.bike.s + 5, `still ${(slow.bike.s - slow.car.s).toFixed(0)} m behind`);
  assert.ok(nearest > 0.5, `passed ${nearest.toFixed(2)} m from the player`);
});

test('loaded trucks crawl uphill, and motorcycles lean into bends', () => {
  const sim = createSim({ route, random: () => 0.5 });
  let steep = 200;
  let bend = 200;
  for (let s = 200; s < 9500; s += 10) {
    if (sim.guide.slope(s) > sim.guide.slope(steep)) steep = s;
    if (Math.abs(route.at(s).curvature) > Math.abs(route.at(bend).curvature)) bend = s;
  }
  const run = (kind, s) => {
    Object.assign(sim.player, { s: s - 100, offset: 60, lat: 60 });
    const v = sim.add({ kind, s: s - 50, dir: 1, force: true });
    while (v.s < s) sim.step(STEP.dt);
    sim.clear(s, 5000);
    return v;
  };
  assert.ok(run('truck', steep).speed < 25 / 3.6);
  assert.ok(run('motorcycle', steep).speed > 30 / 3.6);
  const rider = run('motorcycle', bend);
  assert.ok(rider.lean * route.at(bend).curvature < 0 && Math.abs(rider.lean) > 0.15, `lean ${rider.lean}`);
});

test('clear empties a stretch, a jump fills the road again, and close passes are reported', () => {
  const world = ride(3, { kmh: 45 });
  const { list, clear } = world.ctx.traffic;
  clear(1500, 150);
  assert.ok(list.every((v) => Math.abs(v.s - 1500) >= 150));
  world.bike.s = 7000;
  world.put();
  world.step();
  assert.equal(world.ctx.traffic.list, list);
  assert.ok(list.length >= 27 && list.every((v) => Math.abs(v.s - 7300) < 700));
  assert.ok(list.every((v) => v.s - 7000 < -20 || v.s - 7000 > 40), 'somebody is on top of the player');
  const passes = [];
  world.ctx.events.on('pass', (p) => passes.push(p));
  for (let i = 0; i < 3 * MINUTE; i++) world.step();
  assert.ok(passes.length && passes.every(({ id, gap }) => id > 0 && gap >= 0 && gap < 1.5));
});

test('nobody vanishes in view at either end of the road, and it stays busy up to the finish', () => {
  for (const [s, seed] of [[9000, 5], [9000, 6], [20, 1]]) {
    const world = ride(seed, { s, stops: false });
    const { list, sim } = world.ctx.traffic;
    world.step();
    let before = [...list];
    let least = Infinity;
    for (let i = 0; i < 75 / STEP.dt && world.bike.s < route.length - 40; i++) {
      world.step();
      least = Math.min(least, list.length);
      for (const v of before) {
        if (!v.gone) continue;
        const { x, z } = v.position;
        const { position: eye } = sim.player;
        if (Math.hypot(x - eye.x, z - eye.z) > 595) continue;
        assert.ok(!sim.guide.inView({ ...eye, y: eye.y + 1.4 }, { x, y: v.position.y + 1.5, z }), `a ${v.kind} vanished ${(v.s - world.bike.s).toFixed(0)} m away in plain view`);
      }
      before = [...list];
    }
    assert.ok(least >= 30, `down to ${least} vehicles`);
  }
});

// A player standing still at `s`, and only the vehicles the test puts there.
function standing(s, offset = 1.75) {
  const sim = createSim({ route, random: () => 0.5 });
  const { x, y, z, yaw } = route.place(s, offset);
  Object.assign(sim.player, { s, offset, lat: offset, goal: offset, yaw });
  Object.assign(sim.player.position, { x, y, z });
  const run = (seconds, mine) => {
    for (let i = 0; i < seconds / STEP.dt; i++) {
      for (const v of [...sim.list]) if (!mine.includes(v)) sim.clear(v.s, 0.01);
      sim.step(STEP.dt);
    }
  };
  return { sim, run };
}

test('a motorcycle right behind a stopped player goes round on the side it can reach', () => {
  const { sim, run } = standing(4196);
  const bike = sim.add({ kind: 'motorcycle', s: 4196 - 2.4, dir: 1, speed: 0, lane: 3.07, force: true });
  bike.cruise = 2.45;
  run(25, [bike]);
  assert.ok(bike.s > 4200, `still ${(4196 - bike.s).toFixed(1)} m behind, at ${bike.lat.toFixed(2)}`);
});

test('oncoming traffic keeps flowing past a car that waits over the centre line', () => {
  const { sim, run } = standing(3720);
  const waiting = sim.add({ kind: 'sedan', s: 3714, dir: 1, speed: 0, lane: 1.75, force: true });
  Object.assign(waiting, { hold: true, cruise: 0.3, lat: 0.3, goal: 0.3 });
  waiting.pass = { over: sim.player, lat: 0.3, side: 1, trust: 1, abort: false, wait: true, since: 0 };
  const coming = [0, 1, 2].map((i) => sim.add({ kind: ['jeepney', 'pickup', 'sedan'][i], s: 3760 + i * 25, dir: -1, speed: 5, force: true }));
  run(25, [waiting, ...coming]);
  assert.ok(coming.every((v) => v.s < 3700), `oncoming at ${coming.map((v) => (v.s - 3714).toFixed(0))} m from the car`);
});

test('oncoming drivers leave a bus the room to finish going round a stopped player', () => {
  const { sim, run } = standing(1190);
  const bus = sim.add({ kind: 'bus', s: 1184, dir: 1, speed: 1.5, lane: 1.8, force: true });
  Object.assign(bus, { lat: -1.2, goal: -1.2, nextStop: 1e6 });
  bus.pass = { over: sim.player, lat: -1.2, side: 1, trust: 0.25, abort: false, wait: false, since: 3, encroaches: true };
  const coming = ['suv', 'motorcycle', 'motorcycle', 'truck'].map((kind, i) => sim.add({ kind, s: 1245 + i * 16, dir: -1, speed: 6, force: true }));
  run(45, [bus, ...coming]);
  assert.ok(bus.s > 1210, `the bus is still at ${(bus.s - 1190).toFixed(1)} m`);
  assert.ok(coming.every((v) => v.s < 1180), `oncoming at ${coming.map((v) => (v.s - 1190).toFixed(0))} m`);
});

test('nobody stays behind a slow player with a clear road, and all keep off the barrier', () => {
  const RAIL = 5.215;
  for (const seed of [555, 7919 * 2, 7919 * 7]) {
    const world = ride(seed, { s: 2000, kmh: 20, stops: false });
    const { list } = world.ctx.traffic;
    const behind = new Map();
    for (let i = 0; i < 5 * MINUTE; i++) {
      world.step();
      for (const v of list) {
        const gap = world.bike.s - v.s;
        if (v.kind === 'motorcycle' && v.dir > 0 && gap > 0 && gap < 30) {
          behind.set(v.id, (behind.get(v.id) ?? 0) + STEP.dt);
          assert.ok(behind.get(v.id) < 90, `motorcycle ${v.id} still behind after 90 s`);
        }
        if (i % 6 || Math.abs(v.offset) + v.wide < 4.8 || v.s < 0 || v.s > route.length) continue;
        for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const px = v.position.x + Math.sin(v.yaw) * v.half.z * z - Math.cos(v.yaw) * v.half.x * x;
          const pz = v.position.z + Math.cos(v.yaw) * v.half.z * z + Math.sin(v.yaw) * v.half.x * x;
          const at = route.project(px, pz, v.s, 20);
          if (at) assert.ok(Math.abs(at.offset) < RAIL, `a ${v.kind} is ${(Math.abs(at.offset) - RAIL).toFixed(2)} m into the barrier at ${v.s.toFixed(0)} m`);
        }
      }
    }
  }
});
