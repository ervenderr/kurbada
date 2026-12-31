// Units: metres, seconds, m/s. `lat` everywhere in this folder is metres to the right of the centre line as that
// driver sees it, so every vehicle's own lane is centred on +1.75, whichever way it goes.
const kmh = (v) => v / 3.6;

// share: how common. speed: what they like to ride at on a clear flat road. accel, brake: comfortable, headway and gap:
// to the vehicle in front. side: sideways m/s² they accept in bends. climb and descend: how much slopes slow them.
// lane: where in the lane they ride. passes: 'any' filters and overtakes, 'clear' overtakes with a clear view,
// 'stopped' only goes round what stands still. stops: [metres between, seconds] of picking up passengers.
export const KINDS = {
  motorcycle: { share: 0.5, models: { scooter: 4, scooterBox: 2, underbone: 4, underbonePair: 2, sport: 3 }, speed: [kmh(44), kmh(68)], accel: 2.3, brake: 2.4, headway: 0.9, gap: 1.6, side: 3.6, climb: 1.5, descend: 0.5, lane: [1.1, 2.7], passes: 'any', patience: 0.6 },
  tricycle: { share: 0.08, models: { tricycle: 1 }, speed: [kmh(22), kmh(30)], accel: 0.9, brake: 1.8, headway: 1.2, gap: 2, side: 1.6, climb: 8, descend: 1, lane: [2.2, 2.6], passes: 'stopped', patience: 3, stops: [[350, 900], [5, 10]] },
  jeepney: { share: 0.12, models: { jeepney: 1 }, speed: [kmh(33), kmh(43)], accel: 0.9, brake: 1.6, headway: 1.3, gap: 2.4, side: 1.9, climb: 9, descend: 2, lane: [1.75, 2], passes: 'stopped', patience: 3, stops: [[300, 900], [6, 13]] },
  sedan: { share: 0.1, models: { sedan: 1 }, speed: [kmh(44), kmh(60)], accel: 1.6, brake: 2, headway: 1.2, gap: 2.4, side: 2.7, climb: 1.5, descend: 0.5, lane: [1.65, 1.9], passes: 'clear', patience: 2.5 },
  suv: { share: 0.08, models: { suv: 1 }, speed: [kmh(46), kmh(64)], accel: 1.6, brake: 2, headway: 1.2, gap: 2.4, side: 2.6, climb: 1, descend: 0.5, lane: [1.65, 1.9], passes: 'clear', patience: 2 },
  pickup: { share: 0.05, models: { pickup: 1 }, speed: [kmh(44), kmh(60)], accel: 1.4, brake: 2, headway: 1.2, gap: 2.4, side: 2.4, climb: 1.5, descend: 0.7, lane: [1.65, 1.9], passes: 'clear', patience: 2.5 },
  truck: { share: 0.05, models: { truck: 1 }, speed: [kmh(34), kmh(44)], accel: 0.6, brake: 1.5, headway: 1.5, gap: 2.8, side: 1.5, climb: 14, descend: 4, lane: [1.75, 1.9], passes: 'stopped', patience: 5 },
  bus: { share: 0.02, models: { bus: 1 }, speed: [kmh(38), kmh(48)], accel: 0.7, brake: 1.5, headway: 1.5, gap: 2.8, side: 1.6, climb: 7, descend: 3, lane: [1.75, 1.85], passes: 'stopped', patience: 5, stops: [[600, 1500], [8, 14]] },
};

export const TRAFFIC = {
  count: 36, // so that there are still 30 while the next ones wait for a hidden place
  capacity: 46, // a riding group may go over `count`
  ahead: 900, // of the player, along the road
  behind: 300,
  leeway: 120, // past those before a vehicle is taken away
  spawnEvery: 0.1, // seconds between attempts
  roadEnd: 40, // metres before the last of the drawn road where vehicles stop
  quietAhead: 45, // empty road in front of the player after a restart
  quietBehind: 25,
  jump: 60, // metres in one step that count as a restart somewhere else
  tooFar: 600, // level metres at which nobody notices something appear
  maxBrake: 7.5,
  edge: 0.15, // kept from the outside of the shoulder
  group: { chance: 0.4, size: [2, 4], spacing: 15 },
  giveUp: 45, // seconds without moving before a stuck vehicle out of sight is taken away
};

export const PLAYER = { half: { x: 0.42, z: 1.05 }, eye: 1.4, room: 0.4, hornBraking: 3.4, hornEvery: 3.5, passGap: 1.5, passSpeed: 3 };

export const LEVELS = { close: 26, cheap: 125, stay: 4 }; // metres from the camera

// Linear colours.
export const PAINTS = {
  motorcycle: [[0.45, 0.01, 0.012], [0.012, 0.05, 0.3], [0.012, 0.013, 0.015], [0.55, 0.56, 0.58], [0.6, 0.2, 0.01], [0.04, 0.16, 0.06], [0.1, 0.1, 0.11]],
  tricycle: [[0.008, 0.12, 0.06], [0.62, 0.62, 0.58], [0.55, 0.36, 0.02], [0.4, 0.015, 0.015]],
  jeepney: [[0.42, 0.015, 0.015], [0.01, 0.045, 0.28], [0.6, 0.6, 0.58], [0.5, 0.3, 0.01], [0.01, 0.14, 0.06]],
  truck: [[0.6, 0.61, 0.6], [0.02, 0.07, 0.3], [0.35, 0.02, 0.02], [0.04, 0.16, 0.1]],
  bus: [[0.88, 0.87, 0.83]],
  car: [[0.66, 0.67, 0.68], [0.3, 0.31, 0.33], [0.013, 0.013, 0.015], [0.09, 0.1, 0.11], [0.28, 0.012, 0.014], [0.012, 0.035, 0.13], [0.36, 0.3, 0.22]],
};
export const CLOTHES = [[0.5, 0.5, 0.48], [0.03, 0.035, 0.045], [0.33, 0.03, 0.03], [0.03, 0.07, 0.2], [0.05, 0.13, 0.07], [0.45, 0.3, 0.05], [0.14, 0.14, 0.15], [0.02, 0.02, 0.022]];
