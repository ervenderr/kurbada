// The rider's own engine, always one cylinder. What is known of each bike decides the numbers; the rest is by ear and by
// spectrum, not from recordings. Idle speeds and the Dominar's and Click's redlines are estimates.
// blow: seconds the spent gas takes to leave, longer for a big cylinder, shorter with four valves and a short stroke.
// pipe: metres of exhaust. muffle: Hz the silencer lets through. body: [Hz, sharpness, level] of silencer and frame.
// intake: [Hz, level] of the airbox. thin: Hz below which the sound fades, lower for a big short silencer. drive: how hard it is pushed. scream: extra edge towards the redline.
// bark: extra edge just after the throttle opens. whine: [times per cycle, level] of gears. whirr: [Hz per m/s, level] of the belt.
// gears, idle and clutch only matter while bike.rpm is missing.
export const RIDER_ENGINES = {
  // Honda Click125: 52.4 x 57.9 mm, two valves, long soft silencer, belt drive
  scooter: { blow: 0.0011, pipe: 0.95, muffle: 1300, body: [[125, 1.3, 0.55], [310, 1.6, 0.8], [760, 1.8, 0.6]], intake: [380, 0.5], thin: 90, bite: 0.16, drive: 0.9, scream: 0.3, bark: 0.2, rattle: 0.12, whine: [11, 0.02], whirr: [62, 0.014], pops: 0, level: 0.38, idle: 1700, redline: 9500, gears: [34] },
  // Suzuki Raider R150 Fi: 62.0 x 48.8 mm, twin cam, four valves, slim long silencer
  underbone: { blow: 0.0005, pipe: 1.05, muffle: 3600, body: [[150, 1.3, 0.4], [430, 1.6, 0.9], [1150, 1.8, 1.1], [2500, 1.8, 0.8]], intake: [1300, 2.6], thin: 170, bite: 0.2, drive: 1.3, scream: 2.4, bark: 0.5, rattle: 0.13, whine: [17, 0.012], whirr: [0, 0], pops: 0.02, level: 0.3, idle: 1500, redline: 11500, gears: [12, 19, 25.5, 31.5, 36.5, 42] },
  // Kawasaki Dominar 400: 373 cc, four valves, short wide silencer. Bore and stroke are an estimate: 89 x 60 mm
  big: { blow: 0.0008, pipe: 1.3, muffle: 2000, body: [[88, 1.2, 0.7], [175, 1.4, 1.2], [400, 1.4, 0.6], [1000, 1.4, 1.8]], intake: [300, 0.9], thin: 95, bite: 0.45, drive: 0.9, scream: 0.5, bark: 1.6, rattle: 0.09, whine: [23, 0.012], whirr: [0, 0], pops: 0.05, level: 0.56, idle: 1500, redline: 9500, gears: [18.5, 26, 32.5, 38, 42.5, 46.5] },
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
