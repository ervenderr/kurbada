// Rides the lane by itself: benchmark, tests and checkers use it. It only sets the inputs a player has.
import { GRAVITY } from '../config.js';

const LOOK = 0.55; // seconds ahead
const SIDE_GRIP = 5.5; // m/s² of cornering it plans for
const KEEP = 9; // metres behind the vehicle in front, plus a second of travel
const BRAKING = 3.5; // m/s² it plans for

export function createAutopilot({ route, traffic, cruise = 50 / 3.6, lane = route.laneWidth / 2 }) {
  const p = {};
  return function drive(bike, input) {
    const v = Math.max(1, bike.speed);
    let target = cruise;
    for (let d = 0; d < 90; d += 3) {
      const bend = Math.abs(route.at(bike.s + d, p).curvature);
      target = Math.min(target, Math.sqrt(SIDE_GRIP / Math.max(bend, 1e-4) + 2 * BRAKING * d));
    }
    for (const other of traffic?.list ?? []) {
      const gap = other.s - other.half.z - bike.s;
      if (gap < -2 || gap > 90 || Math.abs(other.offset - bike.offset) > other.half.x + 0.8) continue;
      const theirs = Math.max(0, other.speed * other.dir);
      target = Math.min(target, Math.sqrt(theirs * theirs + 2 * BRAKING * Math.max(0, gap - KEEP - theirs)));
    }
    const push = (target - bike.speed) * 0.6;
    input.throttle = Math.max(0, Math.min(1, push + 0.12));
    input.brake = Math.max(0, Math.min(1, -push - 0.2));
    route.at(bike.s + v * LOOK, p);
    const drift = Math.atan2(Math.sin(bike.yaw - route.at(bike.s).yaw), Math.cos(bike.yaw - route.at(bike.s).yaw)); // positive: pointing left of the road
    const right = -p.curvature * v * v + (lane - bike.offset) * 1.6 + drift * v * 2.4; // wanted sideways acceleration
    input.steer = Math.max(-1, Math.min(1, Math.atan(right / GRAVITY) / bike.spec.maxLean));
  };
}
