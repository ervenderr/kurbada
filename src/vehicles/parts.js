import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VEHICLES, drawnWheels } from './config.js';
import { layerMaterials, paintMaterial } from './materials.js';
import { modelOf } from './model.js';

const cache = new Map();

// The cheap version of a vehicle: one geometry per material, for drawing many at once with InstancedMesh.
// The origin is the body centre. Wheels are baked in at rest height. `paint` marks the part to tint: its colour is white.
// The result is shared, so do not dispose of it.
export function bakeParts(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const { body, wheels, steering } = modelOf(kind, false);
  const spec = VEHICLES[kind];
  const y = spec.wheel.y - spec.suspension.rest;
  const placed = drawnWheels(spec).map(({ x, z }) => (x > 0 ? wheels.left : wheels.right).clone().translate(x, y, z));
  const extra = { trim: placed };
  for (const { layer, geometry } of steering ?? []) extra[layer] = [...(extra[layer] ?? []), geometry];
  const materials = { ...layerMaterials(kind), paint: paintMaterial(0xffffff) };
  const parts = body.map(({ layer, geometry }) => ({
    geometry: extra[layer] ? mergeGeometries([geometry, ...extra[layer]]) : geometry,
    material: materials[layer],
    paint: layer === 'paint',
  }));
  cache.set(kind, parts);
  return parts;
}
