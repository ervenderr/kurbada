// Draws every vehicle with one instanced mesh per model and level of detail.
import * as THREE from 'three';
import { VEHICLES } from '../vehicles/config.js';
import { bake, materialsOf } from '../vehicles/bake.js';
import { LEVELS } from './config.js';

const FAR_BIKE = 'underbone'; // far away every motorcycle is the same few boxes
const PER_INSTANCE = [['aPaint', 'paint'], ['aCloth', 'cloth'], ['aState', 'lights'], ['aPlate', 'plate']];

function instanced(model, level, capacity) {
  const { body, glass } = bake(model, level);
  const material = materialsOf(model, level);
  const geometry = new THREE.BufferGeometry().setIndex(body.index);
  for (const [name, a] of Object.entries(body.attributes)) geometry.setAttribute(name, a);
  for (const [name] of PER_INSTANCE) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.InstancedMesh(geometry, material.body, capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.receiveShadow = level < 2;
  const meshes = [mesh];
  if (glass) {
    const panes = new THREE.InstancedMesh(glass, material.glass, capacity);
    panes.instanceMatrix = mesh.instanceMatrix;
    meshes.push(panes);
  }
  for (const m of meshes) {
    m.frustumCulled = false; // the box round all instances is nearly always in view
    m.count = 0;
    m.visible = false;
  }
  return { mesh, meshes, count: 0 };
}

export function createDrawing(scene, capacity) {
  const sets = new Map(); // model -> [close, cheap, far]
  const group = new THREE.Group();
  group.name = 'traffic';
  scene.add(group);
  for (const [model, { kind }] of Object.entries(VEHICLES)) {
    const levels = [0, 1].map((level) => instanced(model, level, capacity));
    levels.push(kind === 'motorcycle' && model !== FAR_BIKE ? null : instanced(model, 2, capacity));
    // Close vehicles cast the cheap version's shadow: their matrices follow the cheap ones and count only for shadows.
    const { mesh } = levels[1];
    mesh.castShadow = true;
    mesh.onBeforeShadow = () => { mesh.count = levels[1].count; };
    mesh.onAfterShadow = () => { mesh.count = levels[1].count - levels[0].count; };
    group.add(...levels.flatMap((l) => l?.meshes ?? []));
    sets.set(model, levels);
  }
  for (const levels of sets.values()) levels[2] ??= sets.get(FAR_BIKE)[2];

  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const position = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);

  function put(set, v) {
    const i = set.count++;
    set.mesh.setMatrixAt(i, matrix);
    const { attributes } = set.mesh.geometry;
    for (const [name, key] of PER_INSTANCE) attributes[name].setXYZ(i, v[key][0], v[key][1], v[key][2]);
  }

  // Each vehicle has view { x, y, z, yaw, pitch, lean }, paint, cloth and lights.
  return function draw(list, eye) {
    for (const levels of sets.values()) for (const set of levels) set.count = 0;
    for (const v of list) {
      const far = Math.hypot(v.view.x - eye.x, v.view.y - eye.y, v.view.z - eye.z);
      const stay = (level) => (v.level <= level ? LEVELS.stay : 0); // so it does not flicker between two versions
      v.level = far < LEVELS.close + stay(0) ? 0 : far < LEVELS.cheap + stay(1) ? 1 : 2;
    }
    // Close ones go last into the cheap mesh.
    for (const pass of [1, 2, 0]) {
      for (const v of list) {
        if (v.level !== pass) continue;
        const { x, y, z, yaw, pitch, lean } = v.view;
        matrix.compose(position.set(x, y, z), turn.setFromEuler(euler.set(-pitch, yaw, lean)), one);
        const levels = sets.get(v.model);
        put(levels[pass], v);
        if (pass === 0) put(levels[1], v);
      }
    }
    for (const levels of sets.values()) {
      levels.forEach((set, level) => {
        for (const m of set.meshes) {
          m.count = level === 1 ? set.count - levels[0].count : set.count;
          m.visible = set.count > 0;
        }
        if (!set.count) return;
        set.mesh.instanceMatrix.needsUpdate = true;
        for (const [name] of PER_INSTANCE) set.mesh.geometry.attributes[name].needsUpdate = true;
      });
    }
  };
}
