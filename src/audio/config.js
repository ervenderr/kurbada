// The rider's own engine. firings: where in one four-stroke cycle each cylinder fires (0..1).
// pipe: metres of exhaust, body: [Hz, sharpness, level] of the silencer and airbox.
// gears, idle, redline and clutch only matter while bike.rpm is missing.
export const RIDER_ENGINES = {
  scooter: { firings: [0], pipe: 0.95, muffle: 2100, body: [[125, 1.3, 0.55], [310, 1.6, 0.8], [760, 1.8, 0.75], [1500, 2, 0.4]], bite: 0.22, rattle: 0.16, whine: [11, 0.05], pops: 0, level: 0.34, idle: 1700, redline: 9500, gears: [34] },
  underbone: { firings: [0], pipe: 1.05, muffle: 3600, body: [[140, 1.3, 0.5], [390, 1.6, 0.9], [980, 1.8, 0.95], [2100, 2, 0.6]], bite: 0.34, rattle: 0.13, whine: [17, 0.012], pops: 0.02, level: 0.34, idle: 1500, redline: 11000, gears: [13, 19, 25, 31, 38] },
  big: { firings: [0, 0.375], pipe: 1.35, muffle: 3000, body: [[95, 1.2, 0.75], [240, 1.5, 0.95], [620, 1.7, 0.85], [1400, 2, 0.5]], bite: 0.3, rattle: 0.07, whine: [23, 0.014], pops: 0.05, level: 0.4, idle: 1300, redline: 10500, gears: [21, 29, 36, 43, 50, 57] },
};

// Other people's engines. gears: road speed in m/s at which each gear reaches the redline.
export const ENGINES = {
  sedan: { idle: 800, redline: 6200, gears: [13, 21, 30, 39, 50], sample: 'engineSedan', gain: 0.3 },
  diesel: { idle: 620, redline: 3400, gears: [7, 12, 18, 25, 34], sample: 'engineDiesel', gain: 0.42 },
  truck: { idle: 520, redline: 2500, gears: [5, 9, 14, 20, 28], sample: 'engineDiesel', gain: 0.55 },
  single: { idle: 1300, redline: 8200, gears: [6, 10, 15, 21, 28], sample: 'engineSingle', gain: 0.3 },
};
// First match on the vehicle's kind wins; anything unknown is a car.
export const ENGINE_OF = [[/jeep/i, 'diesel'], [/truck|bus/i, 'truck'], [/tricycle|motor|scooter|bike|underbone|big/i, 'single'], [/./, 'sedan']];

export const ENGINE = {
  upAt: 0.86, // share of the redline
  downAt: 0.58, // rpm the lower gear would have; well under upAt, or it would hunt
  clutch: 0.28, // share of the range the throttle can rev at a standstill
  rate: 14, // how fast rpm follows, per second
  shiftSeconds: 0.18,
  bakedRpm: 2400,
};

export const RIDE_SOUND = {
  shift: 0.12, // seconds the engine is unloaded after a gear change
  windFull: 38, // m/s
  windGain: 0.62,
  windHz: [260, 60], // cutoff standing still, and more per m/s
  rollGain: 0.13,
  gravelGain: 0.5,
  gravelFull: 9, // m/s
  skidFrom: 0.25, // bike.slip where the tyres are first heard
  skidGain: 0.3,
  scrapeGain: 0.55,
  natureFade: 11, // m/s at which birds and insects are lost in the wind
  insectGain: 0.075,
  hz: 60, // updates per second
};

export const MIX = {
  voices: 20,
  smooth: 0.04,
  threshold: -16,
  ratio: 5,
  range: 260, // metres; nothing is heard past this
  fade: 0.05, // time constant when starting and stopping everything
  sleepMs: 350, // after fading out, the audio thread is stopped
};

// near: metres within which a sound is at full volume. priority: higher ones take a place from lower ones.
export const SOUNDS = {
  crash: { gain: 0.8, near: 12, priority: 5 },
  clunk: { gain: 0.1, near: 3, priority: 1 },
  whoosh: { gain: 0.3, near: 3, priority: 2 },
  horn: { gain: 0.42, near: 10, priority: 3 },
  hornJeepney: { gain: 0.42, near: 10, priority: 3 },
  bird: { gain: 0.1, near: 20, priority: 0 },
  bird2: { gain: 0.08, near: 20, priority: 0 },
  coucal: { gain: 0.11, near: 20, priority: 0 },
};
export const BIRDS = { names: ['bird', 'bird2', 'coucal'], wait: [1.5, 6], away: [15, 60] }; // seconds, metres

export const TRAFFIC = { slots: 4, range: 110, near: 5, rollGain: 0.3, rollFull: 22, silent: 0.12 }; // silent: seconds to fade before a slot changes vehicle
export const SPEED_OF_SOUND = 343;
