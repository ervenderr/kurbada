// What each model is made of. Units: metres, radians. +X is the vehicle's left, nose towards +Z.
// `half` is the box used for collisions, `lift` raises models built round their body centre so the origin is on the
// ground, `hub` is where the wheel centres are and `drawn` lists the wheels when they are not in the usual four places.
import { SEDAN } from '../config.js';

const car = { radius: 0.37, y: 0.37, x: 0.8, front: 1.42, rear: -1.38 };
const suvTyre = { width: 0.24, rim: 0.25, style: 'alloy' };
const moto = { radius: 0.29, y: 0.29, front: 0.64, rear: -0.62 };
const inLine = ({ front, rear }) => [{ x: 0, z: front }, { x: 0, z: rear }];

const bike = (style, extra) => ({ kind: 'motorcycle', style, sign: 'sedan', half: { x: 0.4, z: 0.98 }, height: 1.6, ...extra });
const scooterHub = { ...moto, radius: 0.27, y: 0.27, front: 0.63, rear: -0.6 };
const scooter = { hub: scooterHub, drawn: inLine(scooterHub), tyre: { width: 0.1, rim: 0.18, style: 'mag' }, hands: [0.3, 0.98, 0.24], rider: { hip: [0.89, -0.24], lean: 0.08, hands: [0.3, 1.0, 0.24], feet: [0.11, 0.33, 0.24], head: 'open' } };
const underbone = { hub: moto, drawn: inLine(moto), tyre: { width: 0.085, rim: 0.215, style: 'mag' }, hands: [0.31, 1.0, 0.24], rider: { hip: [0.89, -0.2], lean: 0.16, hands: [0.31, 1.02, 0.24], feet: [0.2, 0.32, -0.02], wide: 0.15 } };
const sportHub = { ...moto, radius: 0.31, y: 0.31, front: 0.7, rear: -0.68 };

export const VEHICLES = {
  scooter: bike('scooter', scooter),
  scooterBox: bike('scooter', { ...scooter, box: [0.88, -0.86], half: { x: 0.4, z: 1.06 }, rider: { ...scooter.rider, head: 'helmet', trousers: 1 } }),
  underbone: bike('underbone', underbone),
  underbonePair: bike('underbone', {
    ...underbone, rider: { ...underbone.rider, hip: [0.88, -0.13], head: 'open', trousers: 1 },
    pillion: { hip: [0.97, -0.58], lean: 0.1, hands: [0.16, 0.98, -0.24], feet: [0.19, 0.42, -0.4], wide: 0.35, tint: false },
  }),
  sport: bike('sport', { hub: sportHub, drawn: inLine(sportHub), tyre: { width: 0.15, rim: 0.215, style: 'mag' }, hands: [0.3, 0.97, 0.33], rider: { hip: [0.92, -0.28], lean: 0.5, hands: [0.3, 1.0, 0.34], feet: [0.19, 0.39, -0.24], wide: 0.2, bag: true } }),
  tricycle: { kind: 'tricycle', sign: 'tricycle', half: { x: 0.77, z: 0.98 }, height: 1.8, lift: 0.582, tyre: { width: 0.085, rim: 0.215, style: 'moto' }, hub: { radius: 0.28, y: 0.28, front: 0.72, rear: -0.55 }, drawn: [{ x: 0.46, z: 0.72 }, { x: 0.46, z: -0.55 }, { x: -0.67, z: -0.3 }] },
  jeepney: { kind: 'jeepney', sign: 'jeepney', half: { x: 1.02, z: 3.05 }, height: 2.45, lift: 0.89, tyre: { width: 0.21, rim: 0.215, style: 'steel' }, hub: { radius: 0.38, y: 0.38, x: 0.8, front: 2.05, rear: -1.65 } },
  sedan: { kind: 'sedan', sign: 'sedan', half: { x: 0.95, z: 2.23 }, height: 1.5, lift: 0.685, tyre: { width: 0.2, rim: 0.232, style: 'alloy' }, hub: { radius: SEDAN.wheel.radius, y: SEDAN.wheel.radius, x: SEDAN.wheel.x, front: SEDAN.wheel.front, rear: SEDAN.wheel.rear } },
  suv: {
    kind: 'suv', sign: 'sedan', half: { x: 0.98, z: 2.37 }, height: 1.85, tyre: suvTyre, hub: car,
    body: { half: 0.93, rear: -1.95, tail: -2.35, belt: 1.12, cab: { y1: 1.8, front: 0.2, noseLow: 1.3, noseHigh: 0.55, rear: -1.8, tailLow: -2.32, tailHigh: -2.12, lean: 0.17 } },
  },
  pickup: {
    kind: 'pickup', sign: 'sedan', half: { x: 0.98, z: 2.6 }, height: 1.82, tyre: suvTyre, bed: true, hub: { ...car, rear: -1.62 },
    body: { half: 0.93, rear: -2.2, tail: -2.58, belt: 1.1, cab: { y1: 1.76, front: 0.25, noseLow: 1.3, noseHigh: 0.55, rear: -0.55, tailLow: -0.92, tailHigh: -0.78, lean: 0.16 } },
  },
  truck: { kind: 'truck', sign: 'truck', half: { x: 1.12, z: 2.98 }, height: 2.4, tyre: { width: 0.24, rim: 0.23, style: 'steel' }, hub: { radius: 0.41, y: 0.41, x: 0.83, front: 1.95, rear: -1.7 }, dual: 0.27 },
  bus: { kind: 'bus', sign: 'bus', half: { x: 1.3, z: 5.24 }, height: 3.35, tyre: { width: 0.28, rim: 0.29, style: 'steel' }, hub: { radius: 0.5, y: 0.5, x: 1.05, front: 3.1, rear: -2.9 } },
};

export function wheelsOf({ hub, drawn, dual }) {
  if (drawn) return drawn;
  const places = [1, -1].flatMap((s) => [{ x: s * hub.x, z: hub.front }, { x: s * hub.x, z: hub.rear }]);
  return dual ? [...places, ...[1, -1].map((s) => ({ x: s * (hub.x - dual), z: hub.rear }))] : places;
}
