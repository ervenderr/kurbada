// Metres and seconds. Everything the roadside can be tuned with.
export const CLEAR = 5.6; // nothing but rails, posts and signs stands closer to the centre line than this
export const BARRIER = {
  offset: 5.3, // centre line of the posts
  fall: 2.6, // metres of drop 25 m out before the outside of a bend gets a rail
  sheer: 5.5, // this much drop gets one on a straight too
  bend: 1 / 140, // curvature that counts as a bend
  join: 26, // shorter gaps are closed
  shortest: 24,
  tight: 1 / 55, // bends that get concrete instead of steel
  lead: 12, // metres the concrete starts before such a bend
  face: { rail: 0.085, concrete: 0.28 }, // how far each kind sticks out from `offset` towards the road
};
export const SIGHT = 36; // metres of road a rider should see through the inside of a bend
export const DITCH = 6.2; // the drain on the uphill side ends here, so posts there stand further out
export const POLE = { gap: 44, offset: 6.6, height: 9.2, sag: 1.1 };
export const KM_START = 46; // number on the first kilometre post
export const VILLAGES = { count: 5, length: 240, apart: 1100, firstAfter: 250 };

// How far the modelled plants reach before flat cards take over, and the most that may be drawn at once.
export const GRASS = { reach: 46, most: 5000 };
export const BUSH = { reach: 62, most: 420 };
export const TREE = { reach: 78, most: 180 };
export const SHADE = 56; // metres within which plants throw shadows
export const LEAF_LIGHT = { sun: 0.5, scattered: 0.2 }; // shares of the sun that pass through leaves: straight, and leaf to leaf even in shadow
export const FADE = 10; // metres over which one version dissolves into the other
export const REFILL = 7; // metres ridden between refills of the near plants
export const SLOT = 25; // metres of road per bundle of plants

export const HILLS = {
  from: 70, // metres from the road where the hill forest takes over from the planted roadside
  dense: 240,
  to: 800,
  denseGap: 9,
  farGap: 24, // these are pictures of several trees
  tile: 900,
};

export const DETAIL = { ahead: 4, behind: 1 }; // chunks in which signs and wires are drawn
