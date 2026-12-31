import { SEDAN } from '../config.js';

// Per-kind specs. Everything not listed comes from SEDAN. Units: metres, seconds, kilograms, radians.
// `seat` is the driver's hips and `cabin` the upper collision box, both relative to the body centre.
// Wheels go front right, front left, rear right, rear left; +X is the car's left.
const sedan = {
  ...SEDAN,
  health: 300,
  color: 0x8e1b1b,
  cabin: { x: 0.75, y: 0.27, z: 1.12, offset: -0.2 },
  seat: { x: 0.36, y: -0.12, z: -0.02 },
  tyre: { width: 0.2, rim: 0.232, style: 'alloy' },
  weightShift: 0.22, // grip moved to the front wheels under full braking, to the rear under power
  handbrakeGrip: 0.8, // rear tyres while sliding
  handbrakeDecel: 2.2,
  slideFade: 1.5, // per second: how fast grip returns after the handbrake, slower with the throttle down
  driftAngle: 0.6, // past this angle a slide is held back, so a drift does not become a spin
  driftHold: 9,
  lean: { roll: 0.0065, pitch: 0.0035, max: 0.07 }, // drawn only: radians per m/s² of cornering and braking
};

export const VEHICLES = {
  sedan,
  police: {
    ...sedan,
    mass: 1450,
    health: 420,
    color: 0xe9ebec,
    engineForce: 12500,
    topSpeed: 47,
    grip: 2.3,
  },
  jeepney: {
    ...sedan,
    mass: 2900,
    health: 650,
    color: 0xb01c1c,
    half: { x: 0.95, y: 0.45, z: 2.95 },
    centerOfMass: -0.45,
    cabin: { x: 0.9, y: 0.4, z: 2.1, offset: -0.8 },
    wheel: { radius: 0.38, x: 0.8, y: -0.25, front: 2.05, rear: -1.65 },
    tyre: { width: 0.21, rim: 0.215, style: 'steel' },
    suspension: { rest: 0.32, stiffness: 34, compression: 2.6, relaxation: 3.6, travel: 0.25, maxForce: 90000 },
    engineForce: 13500,
    reverseForce: 9000,
    topSpeed: 25,
    topReverse: 7,
    brakeDecel: 7,
    grip: 1.6,
    handbrakeGrip: 0.95,
    steer: 0.62,
    steerAtSpeed: 0.12,
    steerRate: 4,
    seat: { x: 0.45, y: 0.12, z: 0.62 },
    lean: { roll: 0.011, pitch: 0.006, max: 0.09 },
  },
  tricycle: {
    ...sedan,
    mass: 360,
    health: 140,
    color: 0x0c6b48,
    half: { x: 0.7, y: 0.36, z: 1.0 },
    centerOfMass: -0.34,
    cabin: { x: 0.6, y: 0.4, z: 0.7, offset: -0.1 },
    wheel: { radius: 0.28, x: 0.62, y: -0.12, front: 0.72, rear: -0.55 },
    tyre: { width: 0.085, rim: 0.215, style: 'moto' },
    // Only three of its four physics wheels are drawn: the motorcycle's two and the sidecar's one.
    drawn: [{ wheel: 1, x: 0.46, z: 0.72 }, { wheel: 3, x: 0.46, z: -0.55 }, { wheel: 2, x: -0.67, z: -0.3 }],
    suspension: { rest: 0.24, stiffness: 42, compression: 3.4, relaxation: 5, travel: 0.18, maxForce: 14000 },
    engineForce: 2100,
    reverseForce: 900,
    topSpeed: 19,
    topReverse: 3,
    brakeDecel: 8,
    grip: 1.45,
    handbrakeGrip: 0.85,
    driftAngle: 0.45,
    steer: 0.75,
    steerAtSpeed: 0.2,
    steerRate: 11,
    seat: { x: 0.46, y: 0.29, z: -0.2 },
    lean: { roll: 0.009, pitch: 0.007, max: 0.1 },
  },
};

export const DAMAGE = {
  bulletMax: 40, // most one hit can take off, so a "headshot" through a window is not special
  crashSpeed: 2.2, // sudden change in m/s that starts to hurt; hard braking stays far below this
  crash: 11, // health lost per m/s beyond that, for a car of `crashMass`
  smokeBelow: 0.4, // share of full health
};

export const SMOKE = { puffs: 72, every: 0.08, life: 2.2, rise: 1.4, size: 0.5, grow: 1.3 };
export const SIREN_HZ = 2.4;

export const drawnWheels = (spec) => spec.drawn ?? [0, 1, 2, 3].map((wheel) => ({
  wheel, x: (wheel % 2 ? 1 : -1) * spec.wheel.x, z: wheel < 2 ? spec.wheel.front : spec.wheel.rear,
}));
