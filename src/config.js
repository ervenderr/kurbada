// Units: metres, seconds, kilograms, radians. Y is up. Shared values only: each module keeps its own in its config.js.
export const GRAVITY = 9.81;

export const STEP = { dt: 1 / 60, maxPerFrame: 5 }; // past this the game slows down instead of spiralling

export const ROUTE = {
  from: 5000, // metres along the mapped highway from its western end
  to: 15000,
  spacing: 2, // between stored points
  laneWidth: 3.5, // the map gives 7 m for two lanes
  shoulder: 1.5,
  maxGrade: 0.12,
  finishGap: 40, // the ride ends this far before the mapped line does
  origin: { lat: 14.6092, lon: 121.3147 }, // world 0, 0
  speedLimit: 50 / 3.6, // signs on this road say 50 km/h; the map has no limit for it
};

export const CHUNK = {
  length: 250,
  ahead: 8, // chunks built in front of the bike
  behind: 2,
  near: 1, // chunks either side of the bike's own that get full detail
  budgetMs: 2, // building time allowed per frame
};

export const RENDER = {
  fov: 72,
  near: 0.08, // the handlebar is close
  far: 7000,
  minDpr: 0.6,
  maxDpr: 1.5,
  slowMs: 1000 / 55, // lower the resolution when frames run slower than this
  fastMs: 17.5, // raise it again when they run faster than this
  shadowSize: 2048,
  shadowRange: 60,
  exposure: 0.85,
  skyLight: 0.75,
  sunLight: 7,
  groundBounce: 0x6f7a55,
  haze: 0xb4c4cc,
  hazeDensity: 0.00035,
};

export const BENCH = {
  width: 1920,
  height: 1080,
  warmup: 3, // seconds of shader compiling and loading to ignore
  seconds: 40,
  p95LimitMs: 17,
  missedMs: 25, // longer than this means a 60 Hz refresh was skipped
  missedLimit: 0.01, // share of frames
  hitchMs: 50,
};

// Base for the traffic models in src/vehicles/.
export const SEDAN = {
  mass: 1250,
  half: { x: 0.88, y: 0.32, z: 2.15 },
  centerOfMass: -0.35,
  wheel: { radius: 0.33, x: 0.78, y: -0.1, front: 1.35, rear: -1.3 },
  suspension: { rest: 0.32, stiffness: 38, compression: 3.2, relaxation: 5, travel: 0.25, maxForce: 40000 },
  topSpeed: 42,
};
