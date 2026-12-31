// What the GPS knows: how long the road takes, which bends are worth announcing, and how this ride is going. No DOM.
import { BENDS, PACE, TRIP } from './config.js';

export const finishOf = (route) => route.length - TRIP.finishGap;

// Seconds from the start to any point, riding at the limit and slowing for bends.
export function createPace(route) {
  const n = Math.ceil(route.length / PACE.step) + 1;
  const speed = new Float64Array(n);
  const time = new Float64Array(n);
  const p = {};
  for (let i = 0; i < n; i++) speed[i] = Math.min(PACE.limit, Math.sqrt(PACE.sideGrip / Math.max(Math.abs(route.at(i * PACE.step, p).curvature), 1e-6)));
  for (let i = 1; i < n; i++) speed[i] = Math.min(speed[i], Math.sqrt(speed[i - 1] ** 2 + 2 * PACE.accelerate * PACE.step));
  for (let i = n - 2; i >= 0; i--) speed[i] = Math.min(speed[i], Math.sqrt(speed[i + 1] ** 2 + 2 * PACE.brake * PACE.step));
  for (let i = 1; i < n; i++) time[i] = time[i - 1] + (2 * PACE.step) / (speed[i - 1] + speed[i]);
  const read = (list, s) => {
    const f = Math.max(0, Math.min(n - 1.000001, s / PACE.step));
    const i = Math.floor(f);
    return list[i] + (list[i + 1] - list[i]) * (f - i);
  };
  return { speedAt: (s) => read(speed, s), between: (from, to) => read(time, to) - read(time, from) };
}

const side = (sign) => (sign > 0 ? 'left' : 'right'); // positive curvature bends left

function findBends(route) {
  const bends = [];
  const p = {};
  let bend = null;
  for (let s = 0; s < route.length; s += 2) {
    const { curvature } = route.at(s, p);
    const sign = Math.abs(curvature) > BENDS.curvature ? Math.sign(curvature) : 0;
    if (bend && sign !== bend.sign) {
      bend.to = s;
      bends.push(bend);
      bend = null;
    }
    if (!sign) continue;
    bend ??= { sign, from: s, to: s, angle: 0, tightest: 0 };
    bend.angle += (Math.abs(curvature) * 2 * 180) / Math.PI;
    bend.tightest = Math.max(bend.tightest, Math.abs(curvature));
  }
  return bends.filter((b) => b.angle >= BENDS.minAngle).map(({ sign, from, to, angle, tightest }) => {
    const sharp = angle >= BENDS.sharpAngle || 1 / tightest < BENDS.sharpRadius;
    return { kind: angle >= BENDS.hairpinAngle ? 'hairpin' : sharp ? 'sharp' : 'bend', side: side(sign), from, to, angle, radius: 1 / tightest };
  });
}

// Bends in road order, with runs of gentle ones joined into a "series", and the finish last.
export function findManoeuvres(route) {
  const out = [];
  let run = [];
  const flush = () => {
    if (run.length >= BENDS.seriesCount) out.push({ kind: 'series', side: run[0].side, from: run[0].from, to: run.at(-1).to, count: run.length });
    else out.push(...run);
    run = [];
  };
  for (const bend of findBends(route)) {
    if (run.length && (bend.kind !== 'bend' || bend.from - run.at(-1).to > BENDS.seriesGap)) flush();
    if (bend.kind === 'bend') run.push(bend);
    else out.push(bend);
  }
  flush();
  const finish = finishOf(route);
  return [...out.filter((m) => m.from < finish), { kind: 'finish', side: 'left', from: finish, to: finish }];
}

// The manoeuvre the rider is in or comes to next, and the one after it. A bend is over once its middle is behind you.
export function nextManoeuvre(list, s) {
  const found = list.findIndex((m) => (m.kind === 'series' ? m.to : (m.from + m.to) / 2) > s);
  const at = found < 0 ? list.length - 1 : found;
  return { now: list[at], then: list[at + 1] ?? null, distance: Math.max(0, list[at].from - s), left: Math.max(0, list[at].to - s) };
}

export function describe({ kind, side: way, count }) {
  if (kind === 'series') return `${count} bends, first ${way}`;
  if (kind === 'finish') return 'Finish';
  return `${{ hairpin: 'Hairpin', sharp: 'Sharp', bend: 'Bend' }[kind]} ${way}`;
}

// One ride from start to finish. Call `step` once per simulation step while riding.
export function createTrip(route, pace) {
  const finish = finishOf(route);
  const startTime = new Date().setHours(TRIP.startHour, 0, 0, 0);
  let t;
  const trip = {
    begin(s) {
      t = { from: s, s, seconds: 0, metres: 0, top: 0, falls: 0, own: 0, expected: 0 };
    },
    step(s, speed, dt) {
      if (speed > PACE.standing && Math.abs(s - t.s) < TRIP.jump) {
        const fade = Math.exp(-dt / PACE.memory);
        t.own = t.own * fade + dt;
        t.expected = Math.max(0, t.expected * fade + pace.between(t.s, s));
      }
      t.metres += speed * dt;
      t.seconds += dt;
      t.top = Math.max(t.top, speed);
      t.s = s;
    },
    fall: () => { t.falls += 1; },
    get now() { return startTime + t.seconds * 1000; }, // the time of day in the scene, not the computer's
    get distanceLeft() { return Math.max(0, finish - t.s); },
    get secondsLeft() {
      const slower = (t.own + PACE.prior) / (t.expected + PACE.prior); // the rider's pace against the expected one
      return Math.max(0, pace.between(t.s, finish)) * slower;
    },
    get stats() {
      return { from: t.from, seconds: t.seconds, metres: t.metres, average: t.seconds ? t.metres / t.seconds : 0, top: t.top, falls: t.falls };
    },
  };
  trip.begin(0);
  return trip;
}

export const showDistance = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`);
export const showMinutes = (seconds) => (seconds < 60 ? 'under 1 min' : `${Math.round(seconds / 60)} min`);
export function showDuration(seconds) {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
