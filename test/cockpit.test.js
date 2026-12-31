import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { STEP } from '../src/config.js';
import { BIKES } from '../src/bike/config.js';
import { create as createBike } from '../src/bike/index.js';
import { createAutopilot } from '../src/core/autopilot.js';
import { CAMERA, RIGS } from '../src/cockpit/config.js';
import { needleAngle, onChange, readout } from '../src/cockpit/gauges.js';
import { create as createCockpit } from '../src/cockpit/index.js';
import { gripFrame, mirrorFrame } from '../src/cockpit/parts.js';
import { limb, skin } from '../src/cockpit/shapes.js';
import { headless, realRoute } from './world.js';

const route = realRoute();
const { dt } = STEP;

function setup(kind = 'underbone') {
  const ctx = headless(route);
  Object.assign(ctx.settings, { bike: kind, horizonLock: 0.35 });
  const taken = new Set();
  ctx.input.take = (action) => taken.delete(action);
  const bike = createBike(ctx);
  const cockpit = createCockpit(ctx);
  const frame = () => {
    bike.fixedUpdate(dt);
    cockpit.fixedUpdate(dt);
    bike.update(dt, 1);
    cockpit.update(dt);
  };
  cockpit.update(0);
  return { ctx, cockpit, frame, press: (action) => taken.add(action), bike: ctx.bike, camera: ctx.camera };
}
const forward = (camera) => new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
const tilt = (camera) => { // roll of the picture: positive when the head leans right
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  return -Math.asin(right.y);
};
const yawOf = (camera) => { const f = forward(camera); return Math.atan2(f.x, f.z); };
const between = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

for (const kind of Object.keys(BIKES)) {
  test(`the ${kind} rider's eyes are at seat height, facing the way the bike goes`, () => {
    const { bike, camera } = setup(kind);
    const height = camera.position.y - bike.view.position.y;
    assert.ok(Math.abs(height - bike.spec.seat) < 0.03, `eyes at ${height.toFixed(2)} m`);
    assert.ok(between(yawOf(camera), bike.view.yaw) < 0.02);
  });
}

test('riding never jerks the view', () => {
  const { ctx, bike, camera, frame } = setup('big');
  bike.reset(2600);
  const drive = createAutopilot({ route, cruise: 80 / 3.6 });
  frame();
  let lastTurn = null;
  const q = camera.quaternion.clone();
  let [worst, jerk] = [0, 0];
  for (let i = 0; i < 60 * 60; i++) {
    drive(bike, ctx.input);
    frame();
    const turn = q.angleTo(camera.quaternion);
    q.copy(camera.quaternion);
    worst = Math.max(worst, turn);
    if (lastTurn !== null) jerk = Math.max(jerk, Math.abs(turn - lastTurn));
    lastTurn = turn;
  }
  assert.ok(worst < 0.03, `turned ${worst.toFixed(4)} rad in one frame`);
  assert.ok(jerk < 0.004, `turn speed jumped by ${jerk.toFixed(4)} rad between frames`);
});

test('the horizon lock decides how much of the lean the rider sees', () => {
  for (const [lock, share] of [[0, 1], [0.35, 0.65], [1, 0]]) {
    const { ctx, bike, camera, frame } = setup();
    ctx.settings.horizonLock = lock;
    for (let i = 0; i < 60; i++) {
      Object.assign(bike, { lean: 0.5, speed: 0, pitch: 0, yaw: 0 });
      ctx.input.steer = 0.5 / bike.spec.maxLean;
      frame();
    }
    assert.ok(Math.abs(tilt(camera) - 0.5 * share) < 0.03, `lock ${lock}: tilted ${tilt(camera).toFixed(3)}`);
  }
});

test('the horizon and camera keys work once per press', () => {
  const { ctx, cockpit, frame, press } = setup();
  const seen = [];
  for (let i = 0; i < 3; i++) {
    press('horizon');
    frame();
    frame();
    seen.push(ctx.settings.horizonLock);
  }
  assert.deepEqual(seen, [1, 0, 0.35]);
  press('camera');
  frame();
  frame();
  assert.equal(cockpit.mode, 'chase');
  const back = ctx.camera.position.distanceTo(ctx.bike.view.position);
  assert.ok(back > 3 && back < 5, `chase view ${back.toFixed(1)} m away`);
});

test('the head turns into the bend ahead', () => {
  const { ctx, bike, camera, frame } = setup();
  let s = 100;
  while (Math.abs(route.at(s + 15).curvature) < 1 / 40) s += 2;
  bike.reset(s - 4);
  const side = Math.sign(route.at(s + 15).curvature); // positive bends left, and left is positive yaw
  const drive = createAutopilot({ route });
  for (let i = 0; i < 60; i++) {
    bike.speed = 9;
    drive(bike, ctx.input);
    frame();
  }
  const turned = Math.atan2(Math.sin(yawOf(camera) - bike.view.yaw), Math.cos(yawOf(camera) - bike.view.yaw));
  assert.ok(turned * side > 0.03 && Math.abs(turned) <= CAMERA.bendLimit + 0.02, `turned ${turned.toFixed(3)}`);
});

test('looking around is limited and comes back to the centre', () => {
  const { ctx, bike, camera, frame } = setup();
  ctx.input.lookX = 400;
  for (let i = 0; i < 30; i++) frame();
  const off = between(yawOf(camera), bike.view.yaw);
  assert.ok(off > 1.2 && off < CAMERA.look.yaw + 0.05, `looked ${off.toFixed(2)} rad`);
  ctx.input.lookX = 0;
  for (let i = 0; i < 60 * 4; i++) frame();
  assert.ok(between(yawOf(camera), bike.view.yaw) < 0.03);
});

test('a fall lowers and tips the view without spinning it, and a restart stands it up at once', () => {
  const { bike, camera, frame } = setup();
  frame();
  const yaw = yawOf(camera);
  bike.state = 'fallen';
  let last = camera.quaternion.clone();
  for (let i = 0; i < 180; i++) {
    bike.yaw += 0.1; // the bike may slide round
    bike.lean = Math.min(1.5, bike.lean + 0.05);
    frame();
    assert.ok(last.angleTo(camera.quaternion) < 0.09, 'tipped too fast');
    last = camera.quaternion.clone();
  }
  assert.ok(camera.position.y - bike.view.position.y < 0.6);
  assert.ok(Math.abs(tilt(camera)) > 0.6 && Math.abs(tilt(camera)) < 1.2);
  assert.ok(between(yawOf(camera), yaw) < 0.4, 'the view spun');
  bike.reset(bike.s + 40);
  frame();
  assert.ok(Math.abs(tilt(camera)) < 0.05);
  assert.ok(camera.position.y - bike.view.position.y > 1.2);
});

test('gauges read the bike and are redrawn only when a shown value changes', () => {
  const bike = { kind: 'big', speed: 25, rpm: 5500, gear: 4, s: 1000 };
  assert.deepEqual(readout(bike), { speed: 90, rpm: 20, gear: 4, fuel: 7, trip: 10 });
  assert.equal(readout({ ...bike, rpm: 99999 }).rpm, 40);
  let drawn = 0;
  const show = onChange(() => drawn++);
  show(readout(bike));
  show(readout({ ...bike, speed: 25.01, s: 1001 }));
  assert.equal(drawn, 1);
  show(readout({ ...bike, speed: 26 }));
  assert.equal(drawn, 2);
  assert.ok(needleAngle(0, 200) < 0 && Math.abs(needleAngle(100, 200)) < 1e-9 && needleAngle(9999, 200) < 2.5);
});

test('the right grip mirrors the left one', () => {
  for (const rig of Object.values(RIGS)) {
    const left = new THREE.Vector3(0.05, 0.01, 0.03).applyMatrix4(gripFrame(rig));
    const right = new THREE.Vector3(-0.05, 0.01, 0.03).applyMatrix4(mirrorFrame(gripFrame(rig)));
    assert.ok(right.distanceTo(left.multiply(new THREE.Vector3(-1, 1, 1))) < 1e-9);
  }
});

test('a skin round a distance field is closed, smooth and faces outward', () => {
  const g = skin(limb([0, 0, 0], [0, 0, 0.3], 0.1), [[-0.15, -0.15, -0.15], [0.15, 0.15, 0.45]], 0.02);
  const { position, normal } = g.attributes;
  const [a, b, c, n] = [0, 0, 0, 0].map(() => new THREE.Vector3());
  let volume = 0;
  for (let i = 0; i < g.index.count; i += 3) {
    [a, b, c].forEach((v, k) => v.fromBufferAttribute(position, g.index.getX(i + k)));
    volume += a.dot(n.copy(b).cross(c)) / 6;
  }
  const exact = Math.PI * 0.1 ** 2 * 0.3 + (4 / 3) * Math.PI * 0.1 ** 3;
  assert.ok(Math.abs(volume / exact - 1) < 0.04, `volume off by ${((volume / exact - 1) * 100).toFixed(1)}%`);
  a.fromBufferAttribute(position, 0).setZ(0);
  assert.ok(a.dot(n.fromBufferAttribute(normal, 0)) > 0);
});
