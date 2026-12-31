import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FALL, TOUCH } from '../src/bike/config.js';
import { overlaps, touchedBarrier } from '../src/bike/contact.js';
import { carPark, headingOff, madeRoad, mount } from './bike-helpers.js';
import { realRoute } from './world.js';

const flat = madeRoad({ length: 3000 });
const car = (s, offset, more = {}) => {
  const p = flat.place(s, offset);
  return { id: 1, kind: 'sedan', s, offset, dir: 1, speed: 0, position: { x: p.x, y: p.y, z: p.z }, yaw: p.yaw, half: { x: 0.88, z: 2.15 }, ...more };
};
// Riding at `speed` m/s, pointing `angle` to the right of the road.
function riding(speed, angle = 0, route = flat, kind = 'underbone') {
  const rig = mount(kind, route);
  rig.bike.reset(500);
  rig.run(20, { throttle: 1 }, () => rig.bike.speed >= speed);
  Object.assign(rig.input, { throttle: 0 });
  rig.bike.yaw -= angle;
  return rig;
}

test('riding into a car is one fall, then the bike stands in its lane clear of traffic', () => {
  const rig = riding(12);
  const { ctx, bike, falls, run } = rig;
  ctx.traffic = { list: [car(bike.s + 25, 1.75)] };
  run(4, {}, () => falls.length > 0);
  assert.equal(bike.state, 'fallen');
  assert.equal(falls[0].reason, 'vehicle');
  assert.ok(falls[0].speed > 8);
  run(FALL.seconds - 0.1, { throttle: 1, steer: 1 });
  assert.equal(bike.state, 'fallen');
  assert.ok(Math.abs(bike.lean) > 1.1, 'lies on its side');
  run(0.2, { throttle: 0, steer: 0 });
  assert.equal(bike.state, 'riding');
  assert.equal(falls.length, 1);
  assert.ok(Math.abs(bike.offset - 1.75) < 0.01 && bike.speed === 0 && bike.lean === 0);
  assert.ok(Math.abs(bike.s - ctx.traffic.list[0].s) > 2.15 + FALL.standSafe);
});

// Rolls gently until something is touched, then keeps pushing against it.
function nudge(rig, kmh, seconds = 6) {
  rig.run(seconds, () => ({ throttle: rig.bike.speed < kmh / 3.6 ? 0.35 : 0, brake: rig.bike.speed > (kmh + 0.5) / 3.6 ? 0.3 : 0 }));
}

test('touching a standing car at walking pace stops the bike, it does not throw it down', () => {
  for (const kmh of [0.5, 1, 2, 5]) {
    const rig = mount('underbone', flat);
    rig.bike.reset(500);
    const sedan = car(500 + 2.15 + TOUCH.half.z + 0.3, 1.75);
    rig.ctx.traffic = { list: [sedan] };
    nudge(rig, kmh);
    assert.deepEqual(rig.falls, [], `${kmh} km/h`);
    const gap = sedan.s - rig.bike.s - 2.15 - TOUCH.half.z;
    assert.ok(Math.abs(gap - TOUCH.room) < 0.05, `${kmh} km/h: ${gap.toFixed(2)} m from the bumper`);
    assert.ok(rig.bike.speed < 0.3 && Math.abs(rig.bike.offset - 1.75) < 0.1);
  }
});

test('a bike held back by a standing car can be steered round it', () => {
  for (const kind of ['scooter', 'underbone', 'big']) {
    const { ctx, bike, falls, run } = mount(kind, flat);
    bike.reset(500);
    const sedan = car(503.3, 1.75);
    ctx.traffic = { list: [sedan] };
    run(2, { throttle: 0.4, steer: 0 });
    assert.ok(bike.s < 500.4);
    run(15, () => ({ throttle: bike.speed < 1.5 ? 0.4 : 0, steer: bike.offset > 0.1 && bike.yaw < 1.1 ? -1 : bike.yaw > 0.05 ? 1 : 0 }), () => bike.s > 507);
    assert.ok(bike.s > 507, `${kind} is still at ${bike.s.toFixed(1)}, offset ${bike.offset.toFixed(1)}`);
    assert.deepEqual(falls, []);
  }
});

test('a vehicle counts by how fast it meets the bike, not by how fast the bike rides', () => {
  const meet = (kmh, theirs, more = {}) => {
    const rig = mount('underbone', flat);
    rig.bike.reset(500);
    rig.run(20, { throttle: 1 }, () => rig.bike.speed >= kmh / 3.6);
    const other = car(rig.bike.s + 6, 1.75, { speed: theirs / 3.6, ...more });
    rig.ctx.traffic = { list: [other] };
    const along = other.yaw === flat.at(500).yaw ? 1 : -1;
    rig.run(5, () => {
      other.s += along * other.speed / 60;
      other.position.z += along * other.speed / 60;
      return { throttle: rig.bike.speed < kmh / 3.6 ? 0.5 : 0.1 };
    }, () => rig.falls.length > 0);
    return rig;
  };
  const behind = meet(32, 29);
  assert.deepEqual(behind.falls, [], 'catching it at 3 km/h');
  assert.ok(Math.abs(behind.bike.speed * 3.6 - 29) < 1.5, 'rolls on at its speed');
  assert.equal(meet(32, 10).falls[0]?.reason, 'vehicle');
  assert.equal(meet(4, 30, { yaw: flat.at(500).yaw + Math.PI, dir: -1 }).falls[0]?.reason, 'vehicle', 'head-on');
});

test('a post beyond the shoulder stops a slow bike and throws a fast one', () => {
  const at = flat.place(520, -6.6);
  const roadside = { barriers: [], posts: [{ s: 520, x: at.x, z: at.z, r: 0.17 }] };
  const into = (speed, offset = -6.6) => {
    const rig = mount('underbone', flat);
    rig.ctx.roadside = roadside;
    rig.bike.reset(514, offset);
    rig.bike.speed = speed;
    rig.run(12, () => ({ throttle: rig.bike.speed < speed ? 0.5 : 0 }), () => rig.falls.length > 0 || rig.bike.s > 524);
    return rig;
  };
  assert.equal(into(6).falls[0]?.reason, 'barrier');
  const slow = into(1);
  assert.deepEqual(slow.falls, []);
  assert.ok(slow.bike.s < 519 && slow.bike.speed < 0.3);
  const past = into(6, -6);
  assert.deepEqual(past.falls, []);
  assert.ok(past.bike.s > 524, 'room beside it is room');
});

test('crossing the drain takes the bike down and up again, not from one height to another in a frame', () => {
  const real = realRoute();
  for (const speed of [4, 9, 14, 20]) {
    for (const state of ['riding', 'fallen']) {
      const { ctx, bike, step } = mount('underbone', real);
      bike.reset(2690, -4.9);
      Object.assign(bike, { speed, yaw: bike.yaw + 0.7 });
      if (state === 'fallen') {
        ctx.traffic = { list: [{ position: { ...bike.position }, yaw: bike.yaw, speed: 0, half: { x: 0.5, z: 0.5 } }] };
        step();
        ctx.traffic.list = [];
      }
      assert.equal(bike.state, state);
      let deepest = 0;
      for (let i = 0; i < 90 && Math.abs(bike.offset) < 7.5; i++) {
        const { y } = bike.position;
        const going = bike.speed;
        step({ throttle: 0, brake: 0, steer: 0 });
        const change = Math.abs(bike.position.y - y);
        deepest = Math.max(deepest, change);
        assert.ok(change < going / 60 + 0.05, `${state} at ${speed} m/s: ${change.toFixed(2)} m in one frame, offset ${bike.offset.toFixed(2)}`);
      }
      assert.ok(Math.abs(bike.offset) > 5.2, 'reached the drain');
      assert.ok(deepest > 0.02, 'and went into it');
    }
  }
});

test('standing up waits for vehicles that are arriving, and the reset key works at once', () => {
  const { ctx, bike, falls, run, step } = riding(12);
  ctx.traffic = { list: [car(bike.s + 20, 1.75), car(bike.s - 40, 1.75, { id: 2, speed: 14 })] };
  run(4, {}, () => falls.length > 0);
  ctx.input.take = (action) => action === 'reset';
  step();
  assert.equal(bike.state, 'riding');
  for (const v of ctx.traffic.list) assert.ok(Math.abs(v.s - bike.s) > 14);
  assert.ok(bike.s > ctx.traffic.list[0].s || bike.s < ctx.traffic.list[1].s);
});

test('passing a car with room is not a crash', () => {
  const { ctx, bike, falls, run } = riding(12);
  ctx.traffic = { list: [car(bike.s + 25, 3.2), car(bike.s + 40, -1.75)] };
  run(4, { throttle: 0.4 });
  assert.equal(falls.length, 0);
});

test('turned boxes overlap only when they really touch', () => {
  const a = { x: 0.4, z: 1 };
  const b = { x: 0.9, z: 2 };
  assert.ok(overlaps(0, 0, 0, a, 1.2, 0, 0, b));
  assert.ok(!overlaps(0, 0, 0, a, 1.4, 0, 0, b));
  assert.ok(overlaps(0, 0, 0, a, 2.3, 0, Math.PI / 2, b));
  assert.ok(!overlaps(0, 0, Math.PI / 4, a, 2.3, 2.3, Math.PI / 4, b)); // the corners' own axes separate them
});

const rails = (offset) => ({ barriers: [{ from: 0, to: 3000, offset }] });

for (const [name, rail, angle] of [['right', 5, 1], ['left', -5, -1]]) {
  test(`brushing the ${name} barrier scrapes and slows, a square hit is a fall`, () => {
    const light = riding(14, 0.1 * angle);
    light.ctx.roadside = rails(rail);
    const { speed } = light.bike;
    light.run(angle > 0 ? 4 : 6, { throttle: 0 });
    assert.equal(light.falls.length, 0);
    assert.ok(light.bike.speed < speed - 1.5 && light.bike.speed > 2);
    assert.ok(Math.abs(light.bike.offset) < 5 && Math.abs(headingOff(light.bike, flat)) < 0.1);

    const hard = riding(14, 0.7 * angle);
    hard.ctx.roadside = rails(rail);
    hard.run(2.4, {});
    assert.equal(hard.falls.length, 1);
    assert.equal(hard.falls[0].reason, 'barrier');
    assert.ok(Math.abs(hard.bike.offset) < 5, 'stays on the road side');
  });
}

test('full lean and full brake together lose the front, either one alone does not', () => {
  const at = (inputs) => {
    const { bike, falls, run } = mount('underbone', carPark());
    run(20, { throttle: 1 }, () => bike.speed >= 16);
    run(1.5, { throttle: 0.3, steer: inputs.steer });
    run(1.5, { throttle: 0, ...inputs });
    return falls.map((f) => f.reason);
  };
  assert.deepEqual(at({ steer: 1, brake: 1 }), ['grip']);
  assert.deepEqual(at({ steer: 1, brake: 0 }), []);
  assert.deepEqual(at({ steer: 0, brake: 1 }), []);
});

test('the shoulder is rideable with care, shakes, and slides where asphalt would not', () => {
  const { bike, falls, run } = riding(12);
  bike.reset(500, 4.2);
  let shake = 0;
  run(6, () => { shake = Math.max(shake, Math.abs(bike.lean)); return { throttle: bike.speed < 10 ? 0.6 : 0.2 }; });
  assert.equal(bike.surface, 'shoulder');
  assert.equal(falls.length, 0);
  assert.ok(shake > 0.004);
  const stop = (offset) => {
    bike.reset(500, offset);
    run(20, { throttle: 1, brake: 0 }, () => bike.speed >= 12);
    const { s } = bike;
    run(0.6, { throttle: 0, brake: 1 });
    return { metres: bike.s - s, slip: bike.slip, speed: bike.speed };
  };
  const [good, loose] = [stop(1.75), stop(4.2)];
  assert.ok(loose.slip > good.slip && loose.speed > good.speed);
});

test('leaving the shoulder is a fall and the bike comes back to its lane', () => {
  const { bike, falls, run } = riding(14, 0.5);
  run(3, {}, () => falls.length > 0);
  assert.equal(falls[0].reason, 'offroad');
  assert.equal(bike.surface, 'ground');
  run(FALL.seconds + 0.1, {});
  assert.equal(bike.state, 'riding');
  assert.equal(bike.surface, 'asphalt');
  assert.ok(Math.abs(bike.offset - 1.75) < 0.01);
});

test('bumps in the road move the bike a little', () => {
  const route = { ...flat, bump: (s) => (s > 520 && s < 521 ? 0.04 : 0) };
  const { bike, run } = riding(10, 0, route);
  let most = 0;
  run(4, () => { most = Math.max(most, bike.position.y - route.place(bike.s, bike.offset).y); return { throttle: 0.4 }; });
  assert.ok(most > 0.004 && most < 0.05, `${most}`);
});

test('a rail among hundreds only stops the bike where it stands', () => {
  const both = [];
  for (let s = 0; s < 3000; s += 20) both.push({ from: s, to: s + 6, side: 1, offset: 4.6 }, { from: s + 1, to: s + 7, side: -1, offset: -4.6 });
  assert.equal(touchedBarrier(both, 1203, 4.5, 4), 4.6 - TOUCH.half.x);
  assert.equal(touchedBarrier(both, 1203, -4.5, -4), -4.6 + TOUCH.half.x);
  assert.equal(touchedBarrier(both, 1203, 1.75, 1.75), null);
  assert.equal(touchedBarrier(both, 1210, 4.5, 4), null, 'the gap between two rails');
  assert.equal(touchedBarrier(both, 1203, 4.7, 5.1), 4.6 + TOUCH.half.x, 'from behind it stays behind');
  const long = [{ from: 0, to: 3000, side: 1, offset: 4.6 }, ...both.slice(1)];
  assert.equal(touchedBarrier(long, 1210, 4.5, 4), 4.6 - TOUCH.half.x, 'one that began long before');

  const { ctx, bike, falls, run } = riding(14, 0.6);
  ctx.roadside = { barriers: long };
  run(3, {}, () => falls.length > 0);
  assert.equal(falls[0]?.reason, 'barrier');
  assert.ok(bike.offset <= 4.6 - TOUCH.half.x + 1e-9);
  const start = performance.now();
  for (let i = 0; i < 10000; i++) touchedBarrier(both, 2990, 1.75, 1.75);
  assert.ok((performance.now() - start) / 10000 < 0.05, 'under 0.05 ms a step');
});

test('the wheels stand on the drawn road, crowned and banked, not on the centre line', () => {
  const route = { ...realRoute(), bump: undefined };
  const { bike, step } = mount('scooter', route);
  let apart = 0;
  for (let s = 100; s < route.length - 100; s += 97) {
    for (const offset of [-3, 1.75, 3.2, 4.5]) {
      bike.reset(s, offset);
      step();
      const drawn = route.place(bike.s, bike.offset).y;
      const shake = bike.surface === 'shoulder' ? 0.005 : 0.0005;
      assert.ok(Math.abs(bike.position.y - drawn) < shake, `${(bike.position.y - drawn).toFixed(3)} m off the road at ${s}, ${offset}`);
      apart = Math.max(apart, Math.abs(drawn - route.at(bike.s).y));
    }
  }
  assert.ok(apart > 0.05, 'the road does bank');
});
