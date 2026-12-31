// Invented bikes. topSpeed in m/s; to60 is seconds from 0 to 60 km/h on the flat. maxLean in radians, brake in m/s².
// Those two promises are kept by engine.torque and dragArea: test/bike.test.js measures them. Change one, tune the other.
export const BIKES = {
  scooter: {
    name: 'Scooter 125', cc: 125, mass: 110, topSpeed: 95 / 3.6, to60: 6.5, brake: 7, maxLean: 0.72, seat: 1.32,
    wheelbase: 1.28, cgHeight: 0.58, grip: 1.02, dragArea: 0.62, agility: 1.1, dive: 0.0095,
    engine: {
      automatic: true, torque: 11, redline: 9500, idle: 1700, clutch: 4200, braking: 0.16,
      reach: [15, 34], // m/s at redline in the lowest and highest ratio; the belt picks anything between
    },
  },
  underbone: {
    name: 'Underbone 150', cc: 150, mass: 119, topSpeed: 125 / 3.6, to60: 4.6, brake: 7.5, maxLean: 0.8, seat: 1.36,
    wheelbase: 1.29, cgHeight: 0.6, grip: 1.14, dragArea: 0.385, agility: 1, dive: 0.0075,
    engine: { torque: 13.4, redline: 11000, idle: 1500, clutch: 5000, braking: 0.3, reach: [13, 19, 25, 31, 38], shiftTime: 0.16 },
  },
  big: {
    name: 'Twin 450', cc: 450, mass: 190, topSpeed: 180 / 3.6, to60: 2.7, brake: 8.5, maxLean: 0.87, seat: 1.42,
    wheelbase: 1.42, cgHeight: 0.62, grip: 1.3, dragArea: 0.45, agility: 0.94, dive: 0.006,
    engine: { torque: 46.5, redline: 10500, idle: 1300, clutch: 4500, braking: 0.28, reach: [21, 29, 36, 43, 50, 57], shiftTime: 0.12 },
  },
};
export const RIDER_MASS = 75;
export const START = { s: 15, offset: 1.75 };

export const DRIVE = {
  curve: [[0, 0.5], [0.2, 0.68], [0.45, 0.9], [0.68, 1], [0.85, 0.94], [1, 0.72], [1.06, 0]], // share of redline, share of torque
  efficiency: 0.88,
  airDensity: 1.16,
  rolling: 0.016,
  beltRpm: [0.45, 0.8], // share of redline the scooter's belt holds at closed and full throttle
  shiftUp: [0.45, 0.97], // share of redline, closed and full throttle
  shiftDown: [0.27, 0.6],
  shiftGap: 0.5, // seconds between shifts
  loadTime: 2, // seconds of throttle the gearbox averages, so tapping the key does not make it hunt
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
  scrape: 4, // m/s² while rubbing along it
  bounce: 0.25,
};
