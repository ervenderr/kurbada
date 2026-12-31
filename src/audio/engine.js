import { ENGINE, ENGINE_OF, ENGINES, RIDE_SOUND, RIDER_ENGINES } from './config.js';

export const startEngine = (spec) => ({ rpm: spec.idle, gear: 0, shifting: 0, load: 0 });
export const engineFor = (kind) => ENGINES[ENGINE_OF.find(([pattern]) => pattern.test(kind))[1]];

// Simulated gearbox: rpm follows road speed, so it climbs, drops at each change, and climbs again.
export function stepEngine(state, spec, { speed, throttle }, dt) {
  const v = Math.abs(speed);
  const rpmIn = (gear) => (v / spec.gears[gear]) * spec.redline;
  let { gear } = state;
  let shifting = Math.max(0, state.shifting - dt);
  if (!shifting) {
    if (gear < spec.gears.length - 1 && rpmIn(gear) > spec.redline * ENGINE.upAt) gear += 1;
    else if (gear > 0 && rpmIn(gear - 1) < spec.redline * ENGINE.downAt) gear -= 1;
    if (gear !== state.gear) shifting = ENGINE.shiftSeconds;
  }
  const slipping = spec.idle + throttle * ENGINE.clutch * (spec.redline - spec.idle);
  const target = Math.min(spec.redline, Math.max(gear === 0 ? slipping : spec.idle, rpmIn(gear)));
  const blend = 1 - Math.exp(-ENGINE.rate * dt);
  return {
    gear,
    shifting,
    rpm: state.rpm + (target - state.rpm) * blend,
    load: state.load + ((shifting ? 0.1 : throttle) - state.load) * blend,
  };
}

const share = (v, full) => Math.min(1, Math.max(0, v / full));
export const startRide = () => ({ kind: null, gear: 0, cut: 0, spare: null });

// What the rider hears from their own bike right now, as plain numbers. Returns [next state, sound].
export function rideSound(state, bike, dt) {
  const { speed, kind } = bike;
  const spec = RIDER_ENGINES[kind];
  const same = state.kind === kind;
  const spare = bike.rpm ? null : stepEngine(same && state.spare ? state.spare : startEngine(spec), spec, bike, dt); // no rpm from the bike
  const gear = spare ? spare.gear : bike.gear ?? 0;
  const shifted = same && gear !== state.gear && speed > 1;
  const cut = shifted ? RIDE_SOUND.shift : Math.max(0, state.cut - dt);
  const fallen = bike.state === 'fallen';
  const loose = !fallen && (bike.surface ?? 'asphalt') !== 'asphalt';
  const wind = share(speed, RIDE_SOUND.windFull);
  const calm = 1 - share(speed, RIDE_SOUND.natureFade);
  const skid = share((bike.slip ?? 0) - RIDE_SOUND.skidFrom, 1 - RIDE_SOUND.skidFrom) * share(speed, 3);
  return [{ kind, gear, cut, spare }, {
    rpm: spare ? spare.rpm : bike.rpm,
    load: fallen || cut > 0 ? 0 : bike.throttle,
    shifted,
    wind: wind ** 1.7 * RIDE_SOUND.windGain,
    windHz: RIDE_SOUND.windHz[0] + speed * RIDE_SOUND.windHz[1],
    roll: fallen ? 0 : share(speed, 20) * RIDE_SOUND.rollGain,
    gravel: loose ? share(speed, RIDE_SOUND.gravelFull) * RIDE_SOUND.gravelGain : 0,
    skid: loose ? 0 : skid * RIDE_SOUND.skidGain,
    scrape: fallen ? share(speed, 6) * RIDE_SOUND.scrapeGain : 0,
    nature: calm * calm,
  }];
}
