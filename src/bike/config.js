// Invented names on the figures of three real Philippine models: Click125, Raider R150 Fi and Dominar 400. What the makers do not publish is marked "estimate".
// topSpeed in m/s; to60 is seconds from 0 to 60 km/h on the flat. maxLean in radians, brake in m/s². seat is the height of
// the rider's eyes, seatHeight that of the seat itself.
// engine.curve is [rpm, Nm] at full throttle, through the published torque and power peaks; the rest of it is an estimate.
// engine.reach is m/s at the redline in each gear, engine.braking Nm of drag at the redline: estimates.
// topSpeed and to60 are kept by reach and dragArea: test/bike.test.js measures them. Change one, tune the other.
export const BIKES = {
  scooter: {
    name: 'Tikling 125', cc: 124.9, mass: 111, wheelbase: 1.28, seatHeight: 0.769,
    topSpeed: 100 / 3.6, to60: 6.3, // estimates
    seat: 1.32, brake: 7, maxLean: 0.72, cgHeight: 0.58, grip: 1.02, dragArea: 0.455, agility: 1.1, dive: 0.0095,
    engine: {
      curve: [[0, 5], [2000, 8], [3500, 10], [5000, 10.8], [7000, 10.4], [8500, 9.634], [9500, 7.6], [10000, 0]],
      automatic: true, redline: 9500, idle: 1700, clutch: 4200, braking: 1.8, // estimates
      reach: [12, 34], // the lowest and highest ratio; the belt picks anything between
    },
  },
  underbone: {
    name: 'Siklab 150', cc: 147.3, mass: 109, wheelbase: 1.28, seatHeight: 0.765,
    topSpeed: 135 / 3.6, to60: 4.3, // estimates
    seat: 1.36, brake: 7.5, maxLean: 0.8, cgHeight: 0.6, grip: 1.14, dragArea: 0.345, agility: 1, dive: 0.0075,
    engine: {
      curve: [[0, 5], [3000, 9.5], [6000, 12.3], [8500, 13.8], [10000, 12.96], [11500, 10], [12000, 0]],
      redline: 11500, idle: 1500, clutch: 5000, braking: 4, shiftTime: 0.16, // estimates
      reach: [14, 19, 25.5, 31.5, 36.5, 42],
    },
  },
  big: {
    name: 'Kalakian 400', cc: 373, seatHeight: 0.8, // the seat, mass and wheelbase are estimates
    mass: 187, wheelbase: 1.453, topSpeed: 155 / 3.6, to60: 3.1, // the top speed is an estimate
    seat: 1.42, brake: 8.5, maxLean: 0.87, cgHeight: 0.62, grip: 1.3, dragArea: 0.52, agility: 0.94, dive: 0.006,
    engine: {
      curve: [[0, 14], [2000, 25], [4500, 32], [7000, 35], [8800, 31.93], [9500, 27], [10000, 0]], // of two published powers, 40 PS
      redline: 9500, idle: 1500, clutch: 5000, braking: 11, shiftTime: 0.12, // estimates
      reach: [17.4, 26, 32.5, 38, 42.5, 46.5],
    },
  },
};
export const RIDER_MASS = 75;
export const START = { s: 15, offset: 1.75 };

export const DRIVE = {
  efficiency: { belt: 0.8, chain: 0.88 }, // share of the engine's push that reaches the road
  airDensity: 1.16,
  rolling: 0.016,
  beltRpm: [0.45, 0.8], // share of redline the scooter's belt holds at closed and full throttle
  shiftUp: [0.45, 0.97], // share of redline, closed and full throttle
  shiftDown: [0.27, 0.46],
  easing: 0.7, // below this share of the averaged throttle he is going off the gas
  shiftGap: 0.5, // seconds between shifts
  loadTime: [7, 2], // seconds of throttle the gearbox averages, shut and open, so neither tapping the key nor a bend makes it hunt
  rpmTime: 0.06,
};

// How on/off keys become a hand on the bar and the levers. Units: full travels per second.
export const HANDS = {
  tip: [1.38, 0.47], lift: [1.72, 2.47], // away from the resting hand and back to it, each when close to it and at a full travel
  throttleOn: 1.6, throttleOff: 6,
  brakeOn: 3, brakeOff: 9,
};

// With the steering released: the share of the coming bend's lean he keeps, how many seconds ahead he looks, and the most
// of full lean this may use.
export const HOLD = { share: 1, ahead: 0.2, most: 0.7 };

export const RIDE = {
  walk: [2.2, 4.2], // m/s: below the first the bar steers, above the second lean does (12 km/h is 3.3)
  barMax: 0.6, // radians, at walking pace
  tightest: 4, // metres, smallest turn radius once leaning
  leanSpeed: 16.2, // how fast lean builds, 1/s, at walking pace
  leanSlowdown: 89.8, // m/s at which it takes twice as long
  leanDamping: 0.95,
  counter: 2, // the bar shows this much more countersteer than the path needs, for tyre slip
  footDown: 0.5, // m/s
  sway: 0.012, // radians of balancing at walking pace
  slipFrom: 0.85, // share of the grip in use where the tyres start to slide a little
  trust: 0.93, // most of the grip steering alone will use
  loseGrip: 8, // how fast going over the limit turns into a fall
  regain: 2,
};

export const SURFACES = {
  asphalt: { grip: 1, drag: 0, rough: 0 },
  shoulder: { grip: 0.6, drag: 0.5, rough: 0.014 },
  ground: { grip: 0.42, drag: 1.8, rough: 0.035 },
};

export const SUSPENSION = {
  heave: { rate: 20, damping: 0.4 }, // rate in radians per second
  pitch: { rate: 13, damping: 0.6 },
  shake: 0.6, // radians of lean per metre of roughness
  steepest: 1, // metres up or down per metre ridden, where the ground has a step
  settle: 2, // m/s it sinks or rises on top of that
};

export const FALL = {
  seconds: 2.5,
  lean: 1.32,
  leanRate: 7,
  slide: 5.5, // m/s²
  pastShoulder: 2.5, // metres off the shoulder before falling whatever the ground does
  drop: 0.6, // metres above or below the road
  standSafe: 12, // metres to the nearest vehicle when standing up
  standSeconds: 4, // and at least this long before one arrives
  search: 600, // metres either way
};

export const TOUCH = {
  half: { x: 0.38, z: 1 }, // the bike seen from above
  barrierFall: 3, // m/s into the barrier
  nudge: 2.2, // m/s against a vehicle or a post, below which his feet hold the bike up
  room: 0.13, // metres his feet keep from a vehicle: the traffic stops dead for a bike within 0.1
  walkRound: 0.6, // radians per second he swings it aside while held back
  scrape: 4, // m/s² while rubbing along it
  bounce: 0.25,
};
