// Puts a bike together: the detailed one you sit on, and buildBike() for parked bikes and the menu.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder, mirrored } from '../vehicles/geometry.js';
import { addWheel } from '../vehicles/wheel.js';
import { BIKES } from '../bike/config.js';
import { CAMERA, RIGS } from './config.js';
import * as big from './big.js';
import * as scooter from './scooter.js';
import * as underbone from './underbone.js';
import { dialFaces, markSheet, needleAngle } from './gauges.js';
import { SLEEVE, addHand, addHead, addRider, addSleeve, addSqueeze, mirroredHand, wrist } from './hands.js';
import { LOOK, glassMaterial, paintMaterial, printMaterial, screenMaterial, trimMaterial } from './materials.js';
import { createKit, gripFrame, leverPivot, mirrorFrame, mirrorGlass, mirrorPlace } from './parts.js';

export const MAKES = { scooter, underbone, big };
export const eyeOf = (kind) => new THREE.Vector3(0, BIKES[kind].seat, -CAMERA.back);

const cache = new Map();
const once = (key, make) => cache.get(key) ?? cache.set(key, make()).get(key);
let sheet = null;
const materialFor = (layer, color) => {
  if (layer === 'paint') return paintMaterial(color);
  if (layer === 'glass') return glassMaterial();
  if (layer === 'decal') return printMaterial('marks', (sheet ??= markSheet()));
  return trimMaterial();
};
const collect = (full, fill) => {
  const b = new Builder(full);
  fill(b);
  return b.build();
};
const single = (full, fill) => collect(full, fill)[0].geometry;

// Where the elbows are, so sleeves and shoulders meet.
export function elbowOf(rig) {
  const hand = wrist.clone().applyMatrix4(gripFrame(rig));
  return hand.add(new THREE.Vector3(0.2, -0.3, -0.93).normalize().multiplyScalar(SLEEVE));
}

const kitOf = (kind, full) => once(`${kind}:${full}`, () => {
  const kit = createKit(full);
  MAKES[kind].build(kit, RIGS[kind], eyeOf(kind));
  const { wheels } = RIGS[kind];
  // The shared wheel has one good side, so a second half faces the other way.
  const wheel = (width) => {
    const half = single(full, (b) => addWheel(b, { radius: wheels.radius, width, rim: wheels.rim, style: wheels.style }));
    return mergeGeometries([half, mirrored(half)]);
  };
  return {
    body: kit.body.build(), steer: kit.steer.build(), clutch: kit.clutch.build()[0].geometry, brake: mirrored(kit.brake.build()[0].geometry), throttle: kit.throttle.build()[0].geometry,
    front: wheel(wheels.frontWidth), rear: wheel(wheels.rearWidth),
  };
});
// `arms` adds plain forearms and fists, for riders without the detailed hands.
const riderOf = (kind, full, arms = null) => once(`rider:${kind}:${full}:${!!arms}`, () => single(full, (b) => addRider(b, RIGS[kind], BIKES[kind].seat, elbowOf(RIGS[kind]).toArray(), arms)));
const headOf = (kind, full) => once(`head:${kind}:${full}`, () => single(full, (b) => addHead(b, RIGS[kind], BIKES[kind].seat)));
const wristOf = (rig) => wrist.clone().applyMatrix4(gripFrame(rig)).toArray();

function mesh(parent, geometry, material) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

// The bike you ride. Everything that moves is a named part of the result.
export function buildCockpit(kind) {
  const rig = RIGS[kind];
  const make = MAKES[kind];
  const kit = kitOf(kind, true);
  const trim = trimMaterial();
  const group = new THREE.Group();
  const pivot = new THREE.Vector3(0, rig.steer.y, rig.steer.z);
  const steer = new THREE.Group(); // turns about the headstock
  const fixed = new THREE.Group(); // holds parts modelled in the bike's own coordinates
  steer.position.copy(pivot);
  fixed.position.copy(pivot).negate();
  steer.add(fixed);
  group.add(steer);
  for (const { layer, geometry } of kit.body) mesh(group, geometry, materialFor(layer, rig.paint));
  for (const { layer, geometry } of kit.steer) mesh(fixed, geometry, materialFor(layer, rig.paint));

  const wheels = [kit.front, kit.rear].map((geometry, i) => {
    const m = mesh(i ? group : fixed, geometry, trim);
    m.position.set(0, rig.wheels.radius, i ? rig.wheels.rear : rig.wheels.front);
    return m;
  });

  const frames = [gripFrame(rig), mirrorFrame(gripFrame(rig))];
  const leftHand = once(`hand:${rig.glove}`, () => addSqueeze(single(true, (b) => addHand(b, rig.glove))));
  const rightHand = once(`right:${rig.glove}`, () => mirroredHand(leftHand));
  const sleeve = once(`sleeve:${rig.jacket}`, () => single(true, (b) => addSleeve(b, rig.jacket)));
  const elbow = elbowOf(rig);
  const sides = frames.map((frame, i) => {
    const holder = new THREE.Group();
    holder.applyMatrix4(frame);
    fixed.add(holder);
    const lever = mesh(fixed, i ? kit.brake : kit.clutch, trim);
    lever.quaternion.copy(holder.quaternion);
    lever.position.copy(leverPivot(frames[0]));
    if (i) lever.position.x *= -1;
    const twist = i ? mesh(holder, kit.throttle, trim) : null;
    const hand = mesh(holder, i ? rightHand : leftHand, trim);
    hand.morphTargetInfluences = [0];
    const arm = mesh(group, sleeve, trim);
    return { holder, lever, rest: lever.quaternion.clone(), twist, hand, arm, sign: i ? -1 : 1, elbow: elbow.clone().multiply(new THREE.Vector3(i ? -1 : 1, 1, 1)) };
  });

  const glass = [1, -1].map((side) => {
    const m = mesh(fixed, once(`glass:${kind}`, () => mirrorGlass(rig)), trim);
    const place = mirrorPlace(rig, eyeOf(kind));
    m.applyMatrix4(side > 0 ? place : mirrorFrame(place));
    m.castShadow = false;
    return m;
  });

  // Clock faces and their needles; screens are added by the caller, who owns their pictures.
  const { dials, screen } = make.instruments;
  const needles = dials.map(({ frame, r, max, value }, i) => {
    const face = new THREE.CircleGeometry(r * 1.02, 48);
    const { uv } = face.attributes;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (uv.getX(k) + i) / 2);
    const holder = new THREE.Group();
    holder.applyMatrix4(frame);
    fixed.add(holder);
    mesh(holder, face, once('dials', () => screenMaterial(dialFaces(), 0.12))).castShadow = false;
    const needle = mesh(holder, once(`needle:${r}`, () => single(true, (b) => {
      b.add('trim', b.box([0.0021, r * 0.84, 0.0012], [0, r * 0.36, 0.0042], [0, 0, 0], 0.0005), { color: 0xe8481c, rough: 0.5, metal: 0, glow: 0.35 });
      b.add('trim', b.drum(0.0056, 0.003, [0, 0, 0.0048], 'z', 20, 0.9), LOOK.gloss);
    })), trim);
    needle.castShadow = false;
    return { needle, set: (bike) => { needle.rotation.z = -needleAngle(value(bike), max); } };
  });
  const screenHolder = new THREE.Group();
  screenHolder.applyMatrix4(screen.frame);
  fixed.add(screenHolder);

  const rider = mesh(group, riderOf(kind, true), trim);
  const head = mesh(group, headOf(kind, true), trim); // left out of the rider's own view
  return { kind, rig, group, steer, wheels, sides, glass, needles, screen: { holder: screenHolder, size: screen.size }, rider, head, axis: new THREE.Vector3(0, Math.cos(rig.steer.rake), -Math.sin(rig.steer.rake)) };
}

const COLOURS = { scooter: [0x8d1f1c, 0xd9d4c4, 0x2f6f76], underbone: [0x15428f, 0xa81c18, 0x1c1d20], big: [0x1f4a37, 0x6e1a16, 0x23262b] };

// A whole bike as few meshes, origin on the ground, facing +Z. Geometry and materials are shared: never dispose them.
// options: { rider: false, colour: 0..2, full: false }. Without `full` it is the cheap version for parked bikes.
export function buildBike(kind, { rider = false, colour = 0, full = false } = {}) {
  const rig = RIGS[kind];
  if (!rig) throw new Error(`Unknown bike: ${kind}`);
  const layers = once(`whole:${kind}:${full}`, () => {
    const kit = kitOf(kind, full);
    const frame = gripFrame(rig);
    const moved = (geometry, matrix) => geometry.clone().applyMatrix4(matrix);
    const pivot = leverPivot(frame);
    const leverAt = frame.clone().setPosition(pivot);
    const by = { trim: [moved(kit.front, new THREE.Matrix4().setPosition(0, rig.wheels.radius, rig.wheels.front)), moved(kit.rear, new THREE.Matrix4().setPosition(0, rig.wheels.radius, rig.wheels.rear)), moved(kit.clutch, leverAt), moved(kit.brake, mirrorFrame(leverAt)), moved(kit.throttle, mirrorFrame(frame))] };
    for (const { layer, geometry } of [...kit.body, ...kit.steer]) (by[layer] ??= []).push(geometry);
    return Object.entries(by).map(([layer, pieces]) => ({ layer, geometry: mergeGeometries(pieces) }));
  });
  const group = new THREE.Group();
  const color = COLOURS[kind][colour % COLOURS[kind].length];
  for (const { layer, geometry } of layers) mesh(group, geometry, once(`parked:${layer}:${layer === 'paint' ? color : ''}`, () => simple(layer, color)));
  if (rider) for (const g of [riderOf(kind, full, wristOf(rig)), headOf(kind, full)]) mesh(group, g, once('parked:trim:', () => simple('trim')));
  return group;
}
// Same look without the close-up grain and self-shadows.
function simple(layer, color) {
  if (layer === 'paint') return new THREE.MeshStandardMaterial({ color, metalness: 0.25, roughness: 0.22, side: THREE.DoubleSide });
  if (layer === 'glass' || layer === 'decal') return materialFor(layer, color);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 surface; varying vec3 vSurface;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurface = surface;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSurface;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vSurface.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vSurface.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * max(vSurface.z, 0.0);');
  };
  m.customProgramCacheKey = () => 'parked-trim';
  return m;
}
