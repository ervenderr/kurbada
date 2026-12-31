export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const toward = (v, goal, step) => v + clamp(goal - v, -step, step);
export function smooth(from, to, v) {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}

// One step of a damped spring, in place: `spring` is { x, v }.
export function settle(spring, goal, rate, damping, dt) {
  const pull = rate * rate * (goal - spring.x) - 2 * damping * rate * spring.v;
  spring.v += pull * dt;
  spring.x += spring.v * dt;
  return pull;
}
