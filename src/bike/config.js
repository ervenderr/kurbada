// Invented bikes. topSpeed in m/s; to60 is seconds from 0 to 60 km/h on the flat. maxLean in radians.
export const BIKES = {
  scooter: { name: 'Scooter 125', cc: 125, mass: 110, topSpeed: 95 / 3.6, to60: 6.5, brake: 7, maxLean: 0.72, seat: 1.32 },
  underbone: { name: 'Underbone 150', cc: 150, mass: 119, topSpeed: 125 / 3.6, to60: 4.6, brake: 7.5, maxLean: 0.8, seat: 1.36 },
  big: { name: 'Twin 450', cc: 450, mass: 190, topSpeed: 180 / 3.6, to60: 2.7, brake: 8.5, maxLean: 0.87, seat: 1.42 },
};
export const RIDER_MASS = 75;
export const START = { s: 15, offset: 1.75 };
