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
import { gripFrame, mirrorFrame, mirrorGlass, mirrorPlace } from '../src/cockpit/parts.js';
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
  // `pose` overrides what the riding model shows, to test the camera alone.
  const frame = (pose = {}) => {
    bike.fixedUpdate(dt);
    cockpit.fixedUpdate(dt);
    bike.update(dt, 1);
    Object.assign(ctx.bike.view, pose);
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

// Largest change between frames: `worst` of the angle, `jerk` of the turn speed, `step` in metres relative to the ground covered.
function steadiness(camera) {
  const q = camera.quaternion.clone();
  const at = camera.position.clone();
  let last = null;
  const seen = { worst: 0, jerk: 0, step: 0 };
  seen.look = () => {
    const turn = q.angleTo(camera.quaternion);
    seen.worst = Math.max(seen.worst, turn);
    seen.step = Math.max(seen.step, at.distanceTo(camera.position));
    if (last !== null) seen.jerk = Math.max(seen.jerk, Math.abs(turn - last));
    last = turn;
    q.copy(camera.quaternion);
    at.copy(camera.position);
  };
  return seen;
}

for (const kind of Object.keys(BIKES)) {
  test(`${kind}: riding the bends and braking to a stop never jerks the view`, (t) => {
    const { ctx, bike, camera, frame } = setup(kind);
    bike.reset(2600);
    const drive = createAutopilot({ route, cruise: 80 / 3.6 });
    frame();
    const seen = steadiness(camera);
    for (let i = 0; i < 60 * 60; i++) {
      drive(bike, ctx.input);
      frame();
      seen.look();
    }
    Object.assign(ctx.input, { throttle: 0, brake: 1, steer: 0 });
    for (let i = 0; i < 60 * 5; i++) {
      frame();
      seen.look();
    }
    assert.equal(bike.speed, 0);
    t.diagnostic(`angle ${seen.worst.toFixed(4)}, jerk ${seen.jerk.toFixed(4)} rad per frame`);
    assert.ok(seen.worst < 0.03, `turned ${seen.worst.toFixed(4)} rad in one frame`);
    assert.ok(seen.jerk < 0.004, `turn speed jumped by ${seen.jerk.toFixed(4)} rad between frames`);
  });

  test(`${kind}: a real fall, standing up and the reset key never jerk the view`, (t) => {
    for (const steer of [-1, 1]) for (const lock of [0, 1]) {
      const { ctx, bike, camera, frame, press } = setup(kind);
      ctx.settings.horizonLock = lock;
      bike.reset(2600);
      Object.assign(ctx.input, { throttle: 1 });
      for (let i = 0; i < 60 * 6; i++) frame();
      const seen = steadiness(camera);
      let falls = 0;
      let stood = 0;
      ctx.events.on('fall', () => falls++);
      // Lean right over first, then grab a full brake: the front lets go. Steering alone never does that.
      Object.assign(ctx.input, { steer, brake: 0, throttle: 0 });
      for (let i = 0; i < 60 * 3 && Math.abs(bike.lean) < bike.spec.maxLean * 0.8 && !falls; i++) {
        frame();
        seen.look();
      }
      ctx.input.brake = 1;
      for (let i = 0; i < 60 * 8 && stood < 60 * 2; i++) {
        frame();
        seen.look();
        if (falls && bike.state === 'riding') {
          stood++;
          Object.assign(ctx.input, { steer: 0, brake: 0 });
        }
      }
      assert.ok(falls === 1 && stood === 60 * 2, `${falls} falls, up for ${stood} frames`);
      assert.ok(Math.abs(tilt(camera)) < 0.06 && Math.abs(camera.position.y - bike.view.position.y - bike.spec.seat) < 0.05, 'not upright again');
      ctx.input.throttle = 1;
      for (let i = 0; i < 150; i++) {
        if (i === 90) press('reset');
        frame();
        seen.look();
      }
      t.diagnostic(`steer ${steer}, lock ${lock}: angle ${seen.worst.toFixed(4)}, jerk ${seen.jerk.toFixed(4)} rad, ${seen.step.toFixed(2)} m per frame`);
      assert.ok(seen.worst < 0.08, `turned ${seen.worst.toFixed(4)} rad in one frame`);
      assert.ok(seen.jerk < 0.02, `turn speed jumped by ${seen.jerk.toFixed(4)} rad between frames`);
    }
  });
}

test('a sudden change in turn rate is softened, and a steady turn has no lag', () => {
  const { bike, camera, frame } = setup();
  frame();
  let yaw = bike.view.yaw;
  frame({ yaw });
  const seen = steadiness(camera);
  seen.look();
  for (let i = 0; i < 60; i++) {
    yaw += 0.5 * dt;
    frame({ yaw });
    seen.look();
  }
  assert.ok(seen.jerk < 0.004, `turn speed jumped by ${seen.jerk.toFixed(4)} rad between frames`);
  assert.ok(between(yawOf(camera), yaw) < 0.002, `${between(yawOf(camera), yaw).toFixed(4)} rad behind the bike`);
});

test('a restart elsewhere cuts to the new place at once', () => {
  const { bike, camera, frame } = setup();
  frame();
  bike.reset(5000);
  frame();
  assert.ok(Math.abs(camera.position.y - bike.view.position.y - bike.spec.seat) < 0.05);
  assert.ok(between(yawOf(camera), bike.view.yaw) < 0.02);
});

test('the reset key moves the eyes to the bike at once, on the road and in the view from behind', () => {
  for (const mode of ['rider', 'chase']) for (const [offset, turned] of [[-2.4, 0], [4.2, 0], [1.4, 0], [1.75, 2]]) {
    const { bike, cockpit, camera, frame, press } = setup();
    bike.reset(4100, offset);
    if (mode === 'chase') press('camera');
    for (let i = 0; i < 120; i++) frame();
    bike.yaw += turned;
    bike.speed = 11;
    for (let i = 0; i < 10; i++) frame();
    press('reset');
    frame();
    assert.equal(bike.speed, 0);
    assert.equal(cockpit.mode, mode);
    const at = camera.position.clone();
    if (turned) assert.ok(between(yawOf(camera), bike.view.yaw) < 0.1, 'still looks the old way');
    for (let i = 0; i < 180; i++) frame();
    const off = at.distanceTo(camera.position);
    assert.ok(off < 0.1, `${mode}, from offset ${offset}: ${off.toFixed(2)} m from where it settles`);
  }
});

test('the trip meter counts metres ridden, not the place on the road, and starts again after the finish', () => {
  const { ctx, bike, cockpit, frame } = setup();
  bike.reset(5000);
  frame();
  assert.equal(cockpit.ridden, 0);
  ctx.input.throttle = 1;
  for (let i = 0; i < 60 * 5; i++) frame();
  const metres = bike.s - 5000;
  assert.ok(metres > 20 && Math.abs(cockpit.ridden - metres) < 1.5, `${cockpit.ridden.toFixed(1)} m for ${metres.toFixed(1)} m`);
  bike.reset(8000);
  frame();
  assert.ok(cockpit.ridden < metres + 1.5);
  for (const state of ['menu', 'riding']) ctx.events.emit('state', { state });
  assert.ok(cockpit.ridden > 20, 'a pause must keep it');
  for (const state of ['finished', 'riding']) ctx.events.emit('state', { state });
  assert.equal(cockpit.ridden, 0);
});

test('choosing a bike moves the eyes without an update, as behind the menu', () => {
  const { bike, camera } = setup('scooter');
  bike.choose('big');
  assert.ok(Math.abs(camera.position.y - bike.view.position.y - BIKES.big.seat) < 0.03);
});

test('the horizon lock decides how much of the lean the rider sees', () => {
  for (const [lock, share] of [[0, 1], [0.35, 0.65], [0.7, 0.3], [1, 0]]) {
    const { ctx, camera, frame } = setup();
    ctx.settings.horizonLock = lock;
    for (let i = 0; i < 60; i++) frame({ lean: 0.5, pitch: 0, yaw: 0 });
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
  let turned = 0;
  for (let i = 0; i < 120; i++) {
    bike.speed = 9;
    drive(bike, ctx.input);
    frame();
    const now = Math.atan2(Math.sin(yawOf(camera) - bike.view.yaw), Math.cos(yawOf(camera) - bike.view.yaw));
    if (Math.abs(now) > Math.abs(turned)) turned = now;
  }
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

test('a fall lowers and tips the view without spinning it, however far the bike lies over', () => {
  const { bike, camera, frame } = setup();
  frame();
  const yaw = yawOf(camera);
  bike.state = 'fallen';
  for (let i = 0; i < 120; i++) frame({ lean: 1.32, yaw: yaw + i * 0.1 }); // the bike may slide round
  assert.equal(bike.state, 'fallen');
  assert.ok(camera.position.y - bike.view.position.y < 0.6);
  assert.ok(Math.abs(tilt(camera)) > 0.6 && Math.abs(tilt(camera)) < 1.2);
  assert.ok(between(yawOf(camera), yaw) < 0.4, 'the view spun');
});

// The makers' figures for the Philippine models; idle and redline are the lead's estimates.
const REAL = {
  scooter: { idle: 1700, red: 9500, wheelbase: 1.28, tyre: 0.255, width: 0.679, height: 1.062 },
  underbone: { idle: 1500, red: 11500, wheelbase: 1.28, tyre: 0.284, width: 0.675, height: 0.98 },
  big: { idle: 1500, red: 9500, wheelbase: 1.453, tyre: 0.3, width: 0.836, height: 1.112 },
};
for (const [kind, real] of Object.entries(REAL)) {
  test(`${kind}: the rig has the real bike's revs and size`, () => {
    const { rpm, wheels, grip } = RIGS[kind];
    assert.deepEqual([rpm.idle, rpm.red], [real.idle, real.red]);
    assert.ok(rpm.max > rpm.red);
    assert.ok(Math.abs(wheels.front - wheels.rear - real.wheelbase) < 1e-6);
    assert.ok(Math.abs(wheels.radius - real.tyre) < 0.01);
    const end = new THREE.Vector3(0.0888, 0, 0).applyMatrix4(gripFrame(RIGS[kind]));
    assert.ok(Math.abs(end.x * 2 - real.width) < 0.05, `${(end.x * 2).toFixed(3)} m wide`);
    assert.ok(grip.y < real.height, 'grips above the top of the bike');
  });
}

test('gauges read the bike and are redrawn only when a shown value changes', () => {
  const bike = { kind: 'big', speed: 25, rpm: 5500, gear: 4, s: 1000 };
  assert.deepEqual(readout(bike, 1000), { speed: 90, rpm: 20, gear: 4, fuel: 7, trip: 10 });
  assert.equal(readout({ ...bike, s: 5000 }, 0).trip, 0); // nothing ridden yet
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

test('both mirror glasses fill their own swept-up head', () => {
  for (const rig of Object.values(RIGS)) {
    const place = mirrorPlace(rig, new THREE.Vector3(0, 1.36, -0.1));
    const boxes = [1, -1].map((side) => new THREE.Box3().setFromBufferAttribute(mirrorGlass(rig, side).applyMatrix4(side > 0 ? place : mirrorFrame(place)).attributes.position));
    const outer = [1, -1].map((side) => { // height of the outermost point
      const { position } = mirrorGlass(rig, side).applyMatrix4(side > 0 ? place : mirrorFrame(place)).attributes;
      let best = 0;
      for (let i = 0; i < position.count; i++) if (Math.abs(position.getX(i)) > Math.abs(position.getX(best))) best = i;
      return position.getY(best);
    });
    assert.ok(Math.abs(boxes[0].max.x + boxes[1].min.x) < 1e-6 && Math.abs(outer[0] - outer[1]) < 0.01, `${outer}`);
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
