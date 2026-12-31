import { ROUTE } from '../config.js';

export const TITLE = 'Kurbada'; // Filipino for a bend in the road

// What the menu adds to the bikes' own specs in src/bike/config.js. hp as published for the Philippine models, except the
// Dominar: sources give 35 or 40 PS, and this is the higher one.
export const BIKE_CARDS = {
  scooter: { power: 11.5, note: 'Automatic, light and soft-spoken. Runs out of breath on the climbs.' },
  underbone: { power: 18.2, note: 'Six quick gears and an engine that lives near 10,000 rpm.' },
  big: { power: 39.5, note: 'One big cylinder, six gears and far more pull. Heavier to turn in.' },
};

export const PACE = {
  limit: ROUTE.speedLimit,
  sideGrip: 4, // m/s² of cornering the ETA expects
  accelerate: 1.5, // m/s²
  brake: 2,
  step: 5, // metres
  prior: 60, // seconds of riding before the rider's own pace counts as much as the expected one
  memory: 300, // seconds the rider's own pace is averaged over
  standing: 1, // m/s; slower than this is a stop, which says nothing about the pace after it
};

// Turn angles in degrees, everything else in metres.
export const BENDS = {
  curvature: 1 / 150, // straighter than this is not a bend
  minAngle: 35,
  sharpAngle: 70,
  sharpRadius: 32,
  hairpinAngle: 120,
  seriesGap: 130, // gentle bends closer than this are announced together
  seriesCount: 3,
};

export const TRIP = {
  finishGap: ROUTE.finishGap, // the ride ends this far before the end of the route, see src/main.js
  startHour: 10, // the sun in src/core/sky.js stands where it does at about 10 in the morning
  jump: 30, // further than this in one step is being put back on the road after a fall, not riding
};

export const GPS = {
  mapHz: 30,
  textHz: 5,
  tolerance: 3 / 3.6, // over the limit by this much before it warns
  behind: 0.3, // share of the map's height below the rider
  span: [230, 420], // metres of road shown ahead, standing still and at 80 km/h
  spanSpeed: 80 / 3.6,
  chunk: 250, // metres per piece of line
  lineStep: 4,
};
