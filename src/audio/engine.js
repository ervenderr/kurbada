import { ENGINE } from './config.js';

export const startEngine = (spec) => ({ rpm: spec.idle, gear: 0, shifting: 0, load: 0 });

// Simulated gearbox: rpm follows road speed, so it climbs, drops at each change, and climbs again.
export function stepEngine(state, spec, { speed, throttle }, dt) {
  const v = Math.abs(speed);
  const rpmIn = (gear) => (v / spec.gears[gear]) * spec.redline;
  let { gear } = state;
  let shifting = Math.max(0, state.shifting - dt);
  if (!shifting) {
    if (speed < 0) gear = 0;
    else if (gear < spec.gears.length - 1 && rpmIn(gear) > spec.redline * ENGINE.upAt) gear += 1;
    else if (gear > 0 && rpmIn(gear - 1) < spec.redline * ENGINE.downAt) gear -= 1;
    if (gear !== state.gear) shifting = ENGINE.shiftSeconds;
  }
  const press = Math.min(1, Math.abs(throttle));
  const slipping = spec.idle + press * ENGINE.clutch * (spec.redline - spec.idle);
  const target = Math.min(spec.redline, Math.max(gear === 0 ? slipping : spec.idle, rpmIn(gear)));
  const blend = 1 - Math.exp(-ENGINE.rate * dt);
  return {
    gear,
    shifting,
    rpm: state.rpm + (target - state.rpm) * blend,
    load: state.load + ((shifting ? 0.1 : press) - state.load) * blend,
  };
}
