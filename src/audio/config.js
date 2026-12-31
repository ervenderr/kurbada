// gears: road speed in m/s at which each gear reaches the redline.
export const ENGINES = {
  sedan: { idle: 800, redline: 6200, gears: [13, 21, 30, 39, 50], sample: 'engineSedan', gain: 0.34 },
  police: { idle: 850, redline: 6600, gears: [14, 23, 33, 43, 54], sample: 'engineSedan', gain: 0.36 },
  jeepney: { idle: 620, redline: 3400, gears: [7, 12, 18, 25, 34], sample: 'engineDiesel', gain: 0.42 },
  tricycle: { idle: 1300, redline: 8200, gears: [6, 10, 15, 21], sample: 'engineSingle', gain: 0.32 },
};
export const ENGINE = {
  upAt: 0.86, // share of the redline
  downAt: 0.58, // rpm the lower gear would have; well under upAt, or it would hunt
  clutch: 0.28, // share of the range the throttle can rev at a standstill
  rate: 14, // how fast rpm follows, per second
  shiftSeconds: 0.18,
  bakedRpm: 2400,
};

export const MIX = {
  volume: 0.8,
  voices: 26,
  hz: 30, // updates per second for continuous sounds
  smooth: 0.05,
  threshold: -16,
  ratio: 5,
  echo: 0.5,
  range: 260, // metres; nothing is heard past this
};

// near: metres within which a sound is at full volume. priority: higher ones take a place from lower ones.
export const SOUNDS = {
  pistol: { gain: 0.75, near: 14, priority: 5 },
  rifle: { gain: 0.8, near: 18, priority: 5 },
  crash: { gain: 0.9, near: 12, priority: 5 },
  impactWorld: { gain: 0.4, near: 6, priority: 2 },
  impactMetal: { gain: 0.45, near: 6, priority: 2 },
  impactBody: { gain: 0.5, near: 5, priority: 2 },
  punch: { gain: 0.6, near: 4, priority: 3 },
  whoosh: { gain: 0.22, near: 4, priority: 2 },
  magOut: { gain: 0.5, near: 3, priority: 3 },
  magIn: { gain: 0.55, near: 3, priority: 3 },
  empty: { gain: 0.6, near: 3, priority: 3 },
  hurt: { gain: 0.5, near: 3, priority: 4 },
  heartbeat: { gain: 0.6, near: 3, priority: 4 },
  stepHard: { gain: 0.28, near: 4, priority: 1 },
  stepRoad: { gain: 0.26, near: 4, priority: 1 },
  stepGrass: { gain: 0.24, near: 4, priority: 1 },
  horn: { gain: 0.42, near: 10, priority: 3 },
  hornJeepney: { gain: 0.42, near: 10, priority: 3 },
  bird: { gain: 0.09, near: 20, priority: 0 },
};

export const TRAFFIC = { slots: 4, range: 55, near: 6, gain: 0.26, pickHz: 5 };
export const SIREN = { slots: 2, range: 240, near: 16, gain: 0.32 };
export const TYRES = { slip: 2.2, full: 8, handbrakeSpeed: 5, near: 8, gain: 0.34 }; // sideways m/s where it starts and peaks
export const CRASH = { minChange: 2.5, full: 14, cooldown: 0.18, teleport: 0.6 }; // m/s lost in one physics step
export const STEPS = { walk: 0.75, run: 1.35, runSpeed: 4, teleport: 1.5 }; // metres per step
export const HEART = { below: 0.3, slow: 1.05, fast: 0.6 }; // share of health, seconds between beats
export const RELOAD_CLICK = 0.25; // the magazine goes in this long before the reload ends
export const AMBIENCE = { gain: 0.12, birds: [3, 9], horns: [14, 34] };
