// The vehicles on the road round the player: where they appear, how they move and when they leave. No drawing here.
import { GRAVITY } from '../config.js';
import { VEHICLES } from '../vehicles/config.js';
import { plateShift } from '../vehicles/decals.js';
import { overlaps } from './boxes.js';
import { CLOTHES, KINDS, PAINTS, PLAYER, TRAFFIC } from './config.js';
import { createDriver } from './driver.js';
import { createGuide } from './guide.js';
import { createRoad } from './road.js';

const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

export function createSim({ route, random, horn = () => {} }) {
  const road = createRoad(route);
  const guide = createGuide(road);
  guide.length = route.length;
  const say = (v) => {
    if (v.quiet > 0) return;
    v.quiet = PLAYER.hornEvery;
    horn(v);
  };
  const drive = createDriver({ guide, random, say, roadEdge: route.halfWidth + route.shoulder });
  const list = [];
  const player = { id: 0, s: -1e6, offset: 0, lat: 0, goal: 0, vel: 0, speed: 0, dir: 1, wide: PLAYER.half.x, half: PLAYER.half, position: { x: 0, y: 0, z: 0 }, yaw: 0 };
  const everyone = []; // the list and the player, refilled each step
  everyone.player = player;
  const stats = { blocked: 0 }; // times a last-moment stop was needed
  const from = {};
  const a = {};
  const b = {};
  let nextId = 1;
  const plated = {}; // number plates given out, by kind of sign
  let sinceSpawn = 0;
  let turn = 0;

  const span = ([lo, hi]) => lo + (hi - lo) * random();
  const choose = (all) => all[Math.floor(random() * all.length)];
  function weighted(weights) {
    let r = random() * Object.values(weights).reduce((x, y) => x + y, 0);
    for (const [name, w] of Object.entries(weights)) if ((r -= w) <= 0) return name;
    return Object.keys(weights)[0];
  }
  const shares = Object.fromEntries(Object.entries(KINDS).map(([kind, { share }]) => [kind, share]));

  // Puts the vehicle on the road surface at its s and lat, resting on both axles.
  function place(v) {
    v.offset = v.lat * v.dir;
    v.vel = v.speed * v.dir;
    road.place(v.s, v.offset, from);
    const reach = v.half.z * 0.6;
    const front = road.at(v.s + reach * v.dir, a).y;
    const back = road.at(v.s - reach * v.dir, b).y;
    v.position.x = from.x;
    v.position.y = (front + back) / 2;
    v.position.z = from.z;
    v.pitch = Math.atan((front - back) / (2 * reach));
    v.yaw = from.yaw + (v.dir < 0 ? Math.PI : 0) - v.turn;
    v.curve = from.curvature * v.dir;
    v.slim = v.half.x + (v.half.z ** 2 * Math.abs(v.curve)) / 2; // room it takes going straight on
    v.wide = v.slim + v.half.z * Math.abs(Math.sin(v.turn)) * 0.8;
  }

  function make({ kind, model = weighted(KINDS[kind].models), s, dir, want = span(KINDS[kind].speed), lane = span(KINDS[kind].lane) }) {
    const k = KINDS[kind];
    const { sign } = VEHICLES[model];
    plated[sign] = (plated[sign] ?? 0) + 1;
    const v = {
      id: nextId++, kind, model, s, dir, want, cruise: lane, lat: lane, goal: lane, latSpeed: 0, turn: 0, speed: 0, vel: 0, offset: 0, accel: 0,
      half: VEHICLES[model].half, wide: VEHICLES[model].half.x, slim: VEHICLES[model].half.x, position: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, lean: 0, curve: 0, wheel: random() * 6, still: 0,
      lead: null, meet: null, yields: null, pass: null, stop: null, hold: false, evading: false, gone: false, tight: false, held: 0, quiet: 0, think: random() * 0.12, span,
      nextStop: k.stops ? s + dir * span(k.stops[0]) : 0,
      paint: choose(PAINTS[kind] ?? PAINTS.car), cloth: choose(CLOTHES), plate: plateShift(sign, plated[sign]), lights: [0, 0, 0], level: 2,
      before: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, lean: 0, wheel: 0 }, view: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, lean: 0 },
    };
    place(v);
    v.lat = v.cruise = Math.max(lane, v.wide + 0.1);
    place(v);
    return v;
  }

  // Room for a new vehicle: nobody on its side close enough to have to brake, nobody on the other side near it.
  function fits(v) {
    if (v.s < road.from + 8 || v.s > road.to - 8) return false;
    for (const o of everyone) {
      const gap = Math.abs(o.s - v.s) - o.half.z - v.half.z;
      if (gap < (o.dir === v.dir ? 6 + 1.4 * Math.max(o.speed, v.speed) * (o.kind === 'motorcycle' && v.kind === 'motorcycle' ? 0.4 : 1) : o.pass ? 90 : 2)) return false;
    }
    return true;
  }

  // `allowed` has the last word on a vehicle that is about to appear.
  function add(options, allowed = () => true) {
    const v = make(options);
    v.speed = options.speed ?? Math.min(v.want, guide.bendSpeed(v.kind, v.s, v.dir)) * 0.95 * guide.slopeFactor(v.kind, v.s, v.dir);
    if (!options.force && (!fits(v) || !allowed(v))) return null;
    place(v);
    remember(v);
    list.push(v);
    everyone.push(v);
    return v;
  }

  // Motorcycles out for a ride together.
  function addGroup(leader, allowed) {
    const count = Math.round(span(TRAFFIC.group.size));
    for (let i = 1; i <= count && list.length < TRAFFIC.capacity; i++) {
      const s = leader.s - leader.dir * i * TRAFFIC.group.spacing;
      add({ kind: 'motorcycle', model: random() < 0.7 ? 'sport' : undefined, s, dir: leader.dir, want: leader.want, lane: i % 2 ? 1.35 : 2.4 }, allowed);
    }
  }
  function addSome(options, allowed) {
    const v = add({ kind: weighted(shares), ...options }, allowed);
    if (v?.model === 'sport' && random() < TRAFFIC.group.chance) addGroup(v, allowed);
    return v;
  }

  // Out of the player's sight: too far to notice, or all of it behind the ground.
  function hidden(v) {
    const { x, y, z } = player.position;
    if (Math.hypot(v.position.x - x, v.position.z - z) > TRAFFIC.tooFar) return true;
    return !guide.inView({ x, y: y + PLAYER.eye, z }, { x: v.position.x, y: v.position.y + VEHICLES[v.model].height, z: v.position.z });
  }

  // One attempt to bring somebody in, out of the player's sight.
  function spawn() {
    const oncoming = list.filter((v) => v.dir < 0).length;
    const dir = random() < (oncoming < list.length * 0.5 ? 0.75 : 0.25) ? -1 : 1;
    // Slow vehicles stay near the player for longer, so motorcycles have to be topped up to stay the most common.
    const bikes = list.filter((v) => v.kind === 'motorcycle').length;
    const kind = bikes < list.length * KINDS.motorcycle.share ? 'motorcycle' : weighted(shares);
    const usual = ((KINDS[kind].speed[0] + KINDS[kind].speed[1]) / 2) * 0.85;
    const fromBehind = dir > 0 && usual + (random() - 0.5) * 4 > player.speed;
    const s = fromBehind ? player.s - TRAFFIC.behind * (0.85 + 0.2 * random()) : player.s + TRAFFIC.ahead * (0.9 + 0.2 * random());
    if (s < road.to - 8) return addSome({ kind, s, dir }, hidden);
    return addSome({ kind, s: player.s + 260 + random() * (road.to - player.s - 260), dir }, hidden); // the road ends: any hidden place left
  }

  function remove(i) {
    list[i].gone = true;
    list.splice(i, 1);
  }

  // Looks at one vehicle a step, because looking whether the player can see it is slow.
  function leave() {
    turn = (turn + 1) % Math.max(1, list.length);
    const v = list[turn];
    if (!v) return;
    const rel = v.s - player.s;
    const out = rel > TRAFFIC.ahead + TRAFFIC.leeway || rel < -TRAFFIC.behind - TRAFFIC.leeway;
    const ended = (v.dir > 0 ? road.to - v.s : v.s - road.from) < TRAFFIC.roadEnd;
    if (ended) v.hold = true; // stands there until nobody is looking
    if ((out || ended || v.still > TRAFFIC.giveUp) && hidden(v)) remove(turn);
  }

  function refreshEveryone() {
    everyone.length = 0;
    everyone.push(player, ...list);
  }

  // Empties the road and fills it again round the player: at the start and after a jump.
  function rebuild() {
    for (let i = list.length - 1; i >= 0; i--) remove(i);
    refreshEveryone();
    for (let tries = 0; tries < 400 && list.length < TRAFFIC.count; tries++) {
      const rel = -TRAFFIC.behind + random() * (TRAFFIC.behind + TRAFFIC.ahead);
      const quiet = (r) => r > -TRAFFIC.quietBehind && r < TRAFFIC.quietAhead;
      if (!quiet(rel)) addSome({ s: player.s + rel, dir: random() < 0.5 ? 1 : -1 }, (v) => !quiet(v.s - player.s));
    }
  }

  function clear(s, radius) {
    for (let i = list.length - 1; i >= 0; i--) if (Math.abs(list[i].s - s) < radius) remove(i);
    refreshEveryone();
  }

  function remember(v) {
    const { before } = v;
    before.x = v.position.x;
    before.y = v.position.y;
    before.z = v.position.z;
    before.yaw = v.yaw;
    before.pitch = v.pitch;
    before.lean = v.lean;
    before.wheel = v.wheel;
  }

  const touching = (v, room) => {
    for (const o of everyone) if (o !== v && Math.abs(o.s - v.s) < o.half.z + v.half.z + 3 && overlaps(v, o, room)) return true;
    return false;
  };

  function move(v, dt) {
    const { s, lat, turn } = v;
    v.speed = Math.max(0, v.speed + v.accel * dt);
    v.s += (v.speed * v.dir * dt) / Math.max(0.5, 1 + from0(v) * v.offset);
    v.lat += v.latSpeed * dt;
    const heading = Math.max(-0.45, Math.min(0.45, Math.atan2(v.latSpeed, Math.max(v.speed, 1.5))));
    v.turn += (heading - v.turn) * ease(7, dt);
    place(v);
    if (touching(v, 0.05) && (!v.tight || touching(v, 0))) {
      // The drivers should have prevented this. Give up the sideways part first, then stop dead.
      stats.blocked++;
      v.lat = lat;
      v.turn = turn;
      v.latSpeed = 0;
      place(v);
      if (touching(v, 0.05)) {
        v.s = s;
        v.speed = 0;
        place(v);
        v.tight = true; // from here it may creep past, as long as nothing touches
      }
    } else if (v.tight) v.tight = touching(v, 0.05);
    v.still = v.speed < 0.1 && !v.hold ? v.still + dt : 0;
    v.wheel += (v.speed * dt) / VEHICLES[v.model].hub.radius;
    if (v.kind === 'motorcycle') {
      const lean = Math.atan((-(v.speed ** 2) * v.curve) / GRAVITY) + Math.max(-0.2, Math.min(0.2, v.latSpeed * 0.12));
      v.lean += (lean - v.lean) * ease(5, dt);
    }
    const brake = v.accel < -0.6 || (v.speed < 0.3 && !v.stop) ? 1 : 0;
    v.lights[1] += (brake - v.lights[1]) * ease(18, dt);
  }
  const from0 = (v) => v.curve * v.dir; // the road's own curvature: the outside of a bend is longer

  function step(dt) {
    refreshEveryone();
    for (const v of list) remember(v);
    for (const v of list) drive(v, everyone, dt);
    for (const v of list) move(v, dt);
    leave();
    sinceSpawn += dt;
    if (sinceSpawn < TRAFFIC.spawnEvery || list.length >= TRAFFIC.count) return;
    sinceSpawn = 0;
    refreshEveryone();
    spawn();
  }

  return { list, player, guide, stats, add, clear, rebuild, step };
}
