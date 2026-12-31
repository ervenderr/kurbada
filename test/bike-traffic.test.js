import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STEP } from '../src/config.js';
import { BIKES, FALL, TOUCH } from '../src/bike/config.js';
import { touchedVehicle } from '../src/bike/contact.js';
import { createAutopilot } from '../src/core/autopilot.js';
import { create as createTraffic } from '../src/traffic/index.js';
import { mount } from './bike-helpers.js';
import { realRoute } from './world.js';

const route = realRoute();

// The bike among the real traffic, stepped in the game's order.
function ridingOut(kind, seed) {
  const rig = mount(kind, route);
  rig.ctx.trafficSeed = seed;
  const traffic = createTraffic(rig.ctx);
  const drive = createAutopilot({ route, traffic: rig.ctx.traffic });
  const step = (inputs) => {
    if (inputs) Object.assign(rig.input, inputs);
    else drive(rig.bike, rig.input);
    rig.step();
    traffic.fixedUpdate(STEP.dt);
  };
  return { ...rig, step, list: rig.ctx.traffic.list };
}

for (const kind of Object.keys(BIKES)) {
  test(`${kind}: riding into real traffic is one fall, then it stands clear in its lane`, () => {
    const { ctx, bike, falls, step, list } = ridingOut(kind, 3);
    const blind = createAutopilot({ route, cruise: 65 / 3.6 }); // does not see the others
    for (let i = 0; i < 600 / STEP.dt && !falls.length; i++) {
      blind(bike, ctx.input);
      step({});
    }
    assert.equal(falls[0]?.reason, 'vehicle');
    for (let i = 0; i < 60 / STEP.dt && bike.state === 'fallen'; i++) step({ throttle: 1, brake: 0, steer: 0 });
    assert.equal(bike.state, 'riding', 'gets up again');
    assert.equal(falls.length, 1);
    assert.ok(Math.abs(bike.offset - 1.75) < 0.01);
    for (const v of list) {
      const inLane = Math.abs(v.offset - bike.offset) < v.half.x + TOUCH.half.x;
      assert.ok(!inLane || Math.abs(v.s - bike.s) - v.half.z - TOUCH.half.z > FALL.standSafe - 1, `${v.kind} ${(v.s - bike.s).toFixed(1)} m away`);
    }
    for (let i = 0; i < 20 / STEP.dt; i++) step();
    assert.equal(falls.length, 1, 'and rides on');
    assert.equal(touchedVehicle(bike, list), null);
  });

  test(`${kind}: ten minutes among real traffic without a fall`, () => {
    const { bike, falls, step } = ridingOut(kind, 1);
    const { s } = bike;
    for (let i = 0; i < 600 / STEP.dt; i++) step();
    assert.deepEqual(falls, []);
    assert.ok(bike.s - s > 2500, `only rode ${(bike.s - s).toFixed(0)} m`);
  });
}

// The traffic stops a vehicle dead when it finds the bike right against it, so leaning on one must never look like that.
test('rolling up to a moving truck at walking pace is no fall and does not stop the truck', () => {
  for (const kind of Object.keys(BIKES)) {
    const { ctx, bike, falls, run, input } = mount(kind, route);
    ctx.trafficSeed = 1;
    const traffic = createTraffic(ctx);
    const { sim, clear } = ctx.traffic;
    bike.reset(1500);
    traffic.fixedUpdate(STEP.dt); // a jump fills the road again, so the truck comes after it
    clear(bike.s, 1e5);
    const truck = sim.add({ kind: 'truck', s: 1506, dir: 1, speed: 6, want: 6, lane: 1.75, force: true });
    bike.speed = 7;
    let slowest = Infinity;
    let nearest = Infinity;
    const drive = createAutopilot({ route });
    run(20, () => {
      drive(bike, input); // steers, but does not see the truck
      traffic.fixedUpdate(STEP.dt);
      nearest = Math.min(nearest, truck.s - bike.s - truck.half.z - TOUCH.half.z);
      slowest = Math.min(slowest, truck.speed);
      return { throttle: bike.speed < truck.speed + 0.8 ? 0.6 : 0, brake: 0 };
    });
    assert.ok(ctx.traffic.list.includes(truck));
    assert.deepEqual(falls, [], kind);
    assert.ok(nearest < 0.25, `${kind} only came within ${nearest.toFixed(2)} m`);
    assert.ok(slowest > 2, `${kind}: the truck slowed to ${slowest.toFixed(1)} m/s`);
  }
});
