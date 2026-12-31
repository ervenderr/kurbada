// Turns a vehicle kind into meshes. Geometry is built once per kind and shared by every car of that kind.
import * as THREE from 'three';
import { VEHICLES, drawnWheels } from './config.js';
import { Builder, mirrored } from './geometry.js';
import { SIREN, layerMaterials, paintMaterial } from './materials.js';
import { buildJeepney } from './jeepney.js';
import { buildSedan } from './sedan.js';
import { buildSteering, buildTricycle } from './tricycle.js';
import { addWheel } from './wheel.js';

const BODY = {
  sedan: buildSedan,
  police: (b, spec) => buildSedan(b, spec, { police: true }),
  jeepney: buildJeepney,
  tricycle: buildTricycle,
};
const cache = new Map();

function build(kind, full) {
  const spec = VEHICLES[kind];
  if (!spec) throw new Error(`Unknown vehicle kind: ${kind}`);
  const collect = (fill) => {
    const b = new Builder(full);
    fill(b);
    return b.build();
  };
  const [{ geometry: left }] = collect((b) => addWheel(b, { ...spec.tyre, radius: spec.wheel.radius }));
  const lens = (x) => new THREE.BoxGeometry(0.42, 0.085, 0.17).translate(x, 0.888, -0.36);
  return {
    body: collect((b) => BODY[kind](b, spec)),
    wheels: { left, right: mirrored(left) },
    steering: kind === 'tricycle' ? collect((b) => buildSteering(b, spec)) : null, // turns with the front wheel
    lenses: kind === 'police' ? [{ color: 'red', geometry: lens(0.29) }, { color: 'blue', geometry: lens(-0.29) }] : [],
  };
}

export function modelOf(kind, full) {
  const key = `${kind}:${full}`;
  if (!cache.has(key)) cache.set(key, build(kind, full));
  return cache.get(key);
}

// The close-up car. Only the paint belongs to it; everything else is shared.
export function buildMesh(kind, color) {
  const model = modelOf(kind, true);
  const materials = { ...layerMaterials(kind), paint: paintMaterial(color) };
  const group = new THREE.Group();
  const chassis = new THREE.Group(); // leans on the springs; the wheels stay flat
  group.add(chassis);
  const add = (parent, geometry, material, shadow = true) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  for (const { layer, geometry } of model.body) add(chassis, geometry, materials[layer], layer === 'paint' || layer === 'trim');
  const lenses = model.lenses.map(({ color: name, geometry }) => ({ ...SIREN[name], mesh: add(chassis, geometry, SIREN[name].off, false) }));
  const steering = model.steering && new THREE.Group();
  if (steering) {
    const [{ x, z }] = VEHICLES[kind].drawn; // turns about the front wheel
    steering.position.set(x, 0, z);
    chassis.add(steering);
    for (const { layer, geometry } of model.steering) add(steering, geometry, materials[layer]).position.set(-x, 0, -z);
  }
  const wheels = drawnWheels(VEHICLES[kind]).map((place) => ({ ...place, mesh: add(group, place.x > 0 ? model.wheels.left : model.wheels.right, materials.trim) }));
  return { group, chassis, wheels, lenses, steering, paint: materials.paint };
}
