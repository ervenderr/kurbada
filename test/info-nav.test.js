import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STEP } from '../src/config.js';
import { create as createBike } from '../src/bike/index.js';
import { createAutopilot } from '../src/core/autopilot.js';
import { TRIP } from '../src/hud/config.js';
import { create as createHud } from '../src/hud/index.js';
import { createPace, createTrip, describe, findManoeuvres, finishOf, nextManoeuvre, showDistance, showDuration } from '../src/hud/nav.js';
import { headless, realRoute } from './world.js';

const route = realRoute();
const pace = createPace(route);
const finish = finishOf(route);

// Rides with `speedAt(s)`, noting the estimate every 10 s, then checks each estimate against what really happened.
function ride(speedAt, from = 15) {
  const trip = createTrip(route, pace);
  trip.begin(from);
  const notes = [];
  let s = from;
  let seconds = 0;
  while (s < finish) {
    const v = speedAt(s);
    s += v * STEP.dt;
    seconds += STEP.dt;
    trip.step(s, v, STEP.dt);
    if (Math.floor(seconds / 10) > notes.length) notes.push({ seconds, eta: trip.secondsLeft, left: trip.distanceLeft, s });
  }
  return { trip, notes, seconds };
}

test('ETA is within 10% and distance within 20 m at the pace it assumes', () => {
  const { notes, seconds } = ride(pace.speedAt);
  assert.ok(notes.length > 50);
  for (const n of notes) {
    const real = seconds - n.seconds;
    assert.ok(Math.abs(n.eta - real) <= Math.max(3, real * 0.1), `at ${n.s.toFixed(0)} m: said ${n.eta.toFixed(0)} s, took ${real.toFixed(0)} s`);
    assert.ok(Math.abs(n.left - (finish - n.s)) < 20);
  }
});

test('ETA learns a slow rider: within 10% for the second half', () => {
  const { notes, seconds } = ride((s) => pace.speedAt(s) * 0.7);
  const first = notes[0];
  assert.ok(first.eta < (seconds - first.seconds) * 0.8, 'starts from the expected pace');
  for (const n of notes.filter((n) => n.s > route.length / 2)) {
    const real = seconds - n.seconds;
    assert.ok(Math.abs(n.eta - real) <= Math.max(3, real * 0.1), `at ${n.s.toFixed(0)} m: said ${n.eta.toFixed(0)} s, took ${real.toFixed(0)} s`);
  }
});

test('a ride on the real bike: ETA, distance left and finish statistics', () => {
  const ctx = headless(route);
  const module = createBike(ctx);
  const drive = createAutopilot({ route });
  const trip = createTrip(route, pace);
  trip.begin(ctx.bike.s);
  const notes = [];
  let steps = 0;
  let top = 0;
  while (ctx.bike.s <= route.length - TRIP.finishGap && steps < 60 * 1500) {
    drive(ctx.bike, ctx.input);
    module.fixedUpdate(STEP.dt);
    trip.step(ctx.bike.s, ctx.bike.speed, STEP.dt);
    top = Math.max(top, ctx.bike.speed);
    if (++steps % 600 === 0) notes.push([steps * STEP.dt, trip.secondsLeft]);
  }
  const seconds = steps * STEP.dt;
  for (const [at, eta] of notes) assert.ok(Math.abs(eta - (seconds - at)) <= Math.max(4, (seconds - at) * 0.1), `at ${at} s: said ${eta}, took ${seconds - at}`);
  assert.ok(trip.distanceLeft < 20, `${trip.distanceLeft} m left at the finish`);
  const { stats } = trip;
  assert.ok(Math.abs(stats.seconds - seconds) < 0.1);
  assert.ok(Math.abs(stats.metres / (finish - 15) - 1) < 0.02, `${stats.metres} m ridden`);
  assert.ok(Math.abs(stats.average - stats.metres / stats.seconds) < 1e-9);
  assert.equal(stats.top, top);
  assert.equal(stats.falls, 0);
});

test('finish statistics count falls, survive being moved after one, and start again on a restart', () => {
  const trip = createTrip(route, pace);
  trip.begin(3000);
  for (let i = 1; i <= 600; i++) trip.step(3000 + i / 6, 10, 1 / 60);
  trip.fall();
  trip.fall();
  assert.equal(trip.stats.falls, 2);
  assert.ok(Math.abs(trip.stats.seconds - 10) < 1e-6 && Math.abs(trip.stats.average - 10) < 1e-6);
  const before = trip.secondsLeft;
  trip.step(3400, 0, 1 / 60); // stood up further along
  assert.ok(Math.abs(trip.stats.metres - 100) < 1e-6 && trip.stats.falls === 2);
  assert.ok(trip.secondsLeft < before && trip.secondsLeft > before * 0.9);
  trip.begin(500);
  assert.deepEqual([trip.stats.falls, trip.stats.from, trip.stats.metres], [0, 500, 0]);
  assert.equal(createTrip(route, pace).stats.average, 0);
});

test('a stop is not a slow pace: the ETA holds while standing and stays right after it', () => {
  for (const before of [0, 1000, 3000]) {
    for (const stop of [15, 60, 300]) {
      const trip = createTrip(route, pace);
      let s = 4000 - before;
      trip.begin(s);
      const go = () => { const v = pace.speedAt(s); s += v * STEP.dt; trip.step(s, v, STEP.dt); };
      while (s < 4000) go();
      const arrival = trip.now + trip.secondsLeft * 1000;
      for (let t = 0; t < stop; t += STEP.dt) trip.step(s, 0, STEP.dt);
      const late = (trip.now + trip.secondsLeft * 1000 - arrival) / 1000;
      assert.ok(Math.abs(late - stop) < 0.1, `a stop of ${stop} s moves the arrival by ${late} s`);
      while (s < finish - 500) {
        const real = pace.between(s, finish);
        assert.ok(Math.abs(trip.secondsLeft / real - 1) < 0.1, `${before} m, then ${stop} s standing, at ${s.toFixed(0)} m: said ${trip.secondsLeft}, takes ${real}`);
        go();
      }
    }
  }
});

test('the clock is the one of the scene: mid-morning at the start, whatever the computer says', () => {
  const trip = createTrip(route, pace);
  trip.begin(15);
  const start = new Date(trip.now);
  assert.deepEqual([start.getHours(), start.getMinutes()], [10, 0]);
  for (let i = 0; i < 60 * 90; i++) trip.step(15, 0, 1 / 60);
  assert.ok(Math.abs(trip.now - start - 90000) < 1);
  const arrival = new Date(trip.now + trip.secondsLeft * 1000);
  assert.ok(arrival.getHours() === 10 && arrival.getMinutes() < 20, String(arrival));
  const ctx = headless(route);
  createHud(ctx);
  assert.equal(new Date(ctx.clock()).getHours(), 10);
});

test('manoeuvres on the real road: hairpins and sharp bends with the right side, wiggles left out', () => {
  const list = findManoeuvres(route);
  const kinds = (kind) => list.filter((m) => m.kind === kind);
  assert.ok(kinds('hairpin').length >= 4 && kinds('hairpin').length <= 10, `${kinds('hairpin').length} hairpins`);
  assert.ok(kinds('sharp').length >= 10 && kinds('series').length >= 2);
  assert.ok(list.length < 45, `${list.length} is every wiggle`);
  for (let i = 1; i < list.length; i++) assert.ok(list[i].from >= list[i - 1].to, 'in order, not overlapping');
  // checked against the road itself: how far the direction really turns
  for (const m of [...kinds('hairpin'), ...kinds('sharp')]) {
    const turn = ((route.at(m.to + 4).yaw - route.at(m.from - 4).yaw) * 180) / Math.PI;
    assert.equal(turn > 0 ? 'left' : 'right', m.side);
    assert.ok(Math.abs(turn) > (m.kind === 'hairpin' ? 115 : 35), `${m.kind} at ${m.from} turns ${turn.toFixed(0)}°`);
  }
  assert.equal(list.at(-1).kind, 'finish');
});

test('the next manoeuvre counts down, then hands over', () => {
  const list = findManoeuvres(route);
  for (let s = 0; s < finish; s += 7) {
    const { now, distance, left } = nextManoeuvre(list, s);
    assert.ok(now.to >= s && distance >= 0 && left >= 0, `at ${s}`);
    assert.ok(Math.abs(distance - Math.max(0, now.from - s)) < 1e-9);
  }
  const hairpin = list.find((m) => m.kind === 'hairpin');
  assert.equal(nextManoeuvre(list, hairpin.from - 5).distance, 5);
  assert.notEqual(nextManoeuvre(list, hairpin.to).now, hairpin);
  assert.equal(nextManoeuvre(list, route.length).now.kind, 'finish');
  assert.equal(describe(hairpin), `Hairpin ${hairpin.side}`);
  assert.deepEqual([showDistance(184), showDistance(1240), showDuration(719.6)], ['180 m', '1.2 km', '12:00']);
});
