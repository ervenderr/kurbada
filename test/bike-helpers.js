// Made-up roads and riders for the bike tests.
import { GRAVITY, STEP } from '../src/config.js';
import { create } from '../src/bike/index.js';
import { createRoute } from '../src/road/route.js';
import { headless } from './world.js';

// A road that bends by curvatureAt(s) and climbs steadily.
export function madeRoad({ length = 3000, curvatureAt = () => 0, grade = 0 } = {}) {
  const points = [];
  let [x, z, yaw] = [0, 0, 0];
  for (let s = 0; s <= length; s += 2) {
    points.push(x, s * grade, z);
    yaw += curvatureAt(s) * 2;
    x += Math.sin(yaw) * 2;
    z += Math.cos(yaw) * 2;
  }
  const grid = { x: -5000, z: -5000, dx: 10000, dz: 10000, rows: 2, cols: 2 };
  return createRoute({ points, grid, sourceLength: length }, new Int16Array(4));
}

// Endless flat asphalt, for turns no road has room for.
export const carPark = () => ({
  length: 1e6, laneWidth: 3.5, halfWidth: 3.5, shoulder: 1.5,
  at: (s, out = {}) => Object.assign(out, { x: 0, y: 0, z: s, yaw: 0, curvature: 0, grade: 0 }),
  place: (s, offset, out = {}) => Object.assign(out, { x: -offset, y: 0, z: s, yaw: 0, curvature: 0, grade: 0 }),
  project: () => ({ s: 5000, offset: 0 }),
  groundHeight: () => 0,
});

export function mount(kind, route) {
  const ctx = headless(route);
  ctx.settings.bike = kind;
  const module = create(ctx);
  const falls = [];
  ctx.events.on('fall', (e) => falls.push(e));
  const step = (inputs = {}) => {
    Object.assign(ctx.input, inputs);
    module.fixedUpdate(STEP.dt);
  };
  // Runs until `done` or the time is up, and returns the seconds it took.
  const run = (seconds, inputs, done = () => false) => {
    let t = 0;
    while (t < seconds - 1e-9 && !done()) {
      step(typeof inputs === 'function' ? inputs(t) : inputs);
      t += STEP.dt;
    }
    return t;
  };
  return { ctx, bike: ctx.bike, input: ctx.input, module, falls, step, run };
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const headingOff = (bike, route) => wrap(route.at(bike.s).yaw - bike.yaw); // positive: pointing right of the road

// A person on a keyboard: sees everything `delay` late, and can only press keys or not. Decides on lean the way a rider
// does: how much the coming bend needs, plus a bit to get back to the lane centre. Presses towards it until close.
export function keyboardRider(route, { delay = 0.25, slow = 45 / 3.6, fast = 55 / 3.6, look = 0.3, dead = 0.05, feel = 0.29, pull = 1.2, ahead = 1.4, corner = 5.2 } = {}) {
  const seen = [];
  const late = Math.round(delay / STEP.dt);
  const lane = route.laneWidth / 2;
  const keys = { throttle: 0, brake: 0, steer: 0 };
  const tight = corner / slow ** 2; // bends past this need less than the bottom of the band
  const bendLimit = (s) => {
    const bend = Math.abs(route.at(s).curvature);
    return bend > tight ? Math.sqrt(corner / bend) : fast;
  };
  let lean = 0;
  return function press(bike) {
    seen.push({ s: bike.s, offset: bike.offset, speed: bike.speed, lean: bike.lean, rate: (bike.lean - lean) / STEP.dt, off: headingOff(bike, route) });
    lean = bike.lean;
    if (seen.length <= late) return keys;
    const was = seen.shift();
    const v = Math.max(was.speed, 3);
    const bend = -route.at(was.s + v * (delay + look)).curvature;
    const side = lane - was.offset - v * was.off * ahead;
    const want = Math.atan((bend * v * v + side * pull) / GRAVITY);
    const gap = want - was.lean - (was.rate * feel) / bike.spec.agility; // he feels the bike tipping and lets go early
    keys.steer = Math.abs(gap) < dead * (keys.steer ? 0.5 : 1) ? 0 : Math.sign(gap);
    // Holds the speed by feel: gas until the top of the band, off until the bottom, brakes only when well over.
    // Only the few hairpins too tight for the bottom of the band make him slow down more.
    let top = fast;
    for (let d = 0; d < 40; d += 4) top = Math.min(top, Math.sqrt(bendLimit(was.s + d) ** 2 + 2 * 3 * d));
    if (was.speed < Math.min(slow + 0.7, top - 1.6)) keys.throttle = 1;
    if (was.speed > top - 1.2) keys.throttle = 0;
    keys.brake = was.speed > top ? 1 : 0;
    return keys;
  };
}
