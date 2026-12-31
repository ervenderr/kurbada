// Everything tunable about the road and the ground. Metres unless noted. "Out" means away from the centre line.
export const PROFILE = {
  half: 8, // the road strip reaches this far out; beyond it the ground is a world-aligned grid
  crown: 0.015, // sideways slope from the centre line on a straight
  maxBank: 0.035, // sideways slope in the tightest bends
  bankPerBend: 1.1, // bank for each unit of curvature
  shoulderFall: 0.035,
  ditch: { from: 5.15, to: 6.05, wall: 0.04, lip: 0.15, depth: 0.45 },
  fillDrop: 0.75, // how far the verge falls by the strip's edge on the downhill side
  cutRise: 1.7, // and how far it rises on the uphill side
};

export const LAND = {
  cell: 32, // squares the ground is built in; all layouts are multiples of it
  step: 2, // finest grid
  coarse: 60, // squares centred further out than this use every other sample
  reach: 112, // the ground is detailed this far out
  cutSlope: [1.15, 2.2], // rise over run of the cut banks, varied along the road
  fillSlope: 0.72,
  merge: 6, // over which the exact road edge hands over to the slopes of every nearby piece of road
  rough: { size: [17, 5.3], height: [1.7, 0.55] },
};

export const FAR = {
  cell: 128, // squares beyond the height grid
  x: 10240,
  z: 7680, // the world's half size; hidden by the camera's far limit
  block: 2560, // drawn as one piece; must divide both half sizes doubled
  coarse: 600, // this far from the road the squares are 64 m
  rise: 2600, // over which the survey's edge turns into invented ridges
  ridge: 1900, // width of one ridge
  east: 1150, // height of the Sierra Madre
  west: 160,
};

export const SURFACE = {
  slab: 4, // concrete slab length; must divide 64
  sections: [220, 760], // length of each stretch of asphalt
  concrete: [120, 420],
  studs: 12, // between road studs
};
