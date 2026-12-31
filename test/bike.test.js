import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GRAVITY, STEP } from '../src/config.js';
import { BIKES, DRIVE } from '../src/bike/config.js';
import { torqueAt } from '../src/bike/drivetrain.js';
import { createAutopilot } from '../src/core/autopilot.js';
import { createLoop } from '../src/core/loop.js';
import { carPark, keyboardRider, madeRoad, mount } from './bike-helpers.js';
import { realRoute } from './world.js';

const KINDS = Object.keys(BIKES);
const KMH = 1 / 3.6;
const DEG = Math.PI / 180;
const close = (value, want, share, what) => assert.ok(Math.abs(value / want - 1) <= share, `${what}: ${value.toFixed(2)}, wanted ${want.toFixed(2)}`);
const flat = madeRoad({ length: 8000 });

// Gets to a speed on a huge flat car park and holds it there while `steer` is applied.
function cruise(kind, speed, route = carPark()) {
  const rig = mount(kind, route);
  rig.hold = (steer) => ({ steer, throttle: Math.max(0, Math.min(1, (speed - rig.bike.speed) * 2 + 0.15)), brake: 0 });
  rig.run(40, { throttle: 1 }, () => rig.bike.speed >= speed);
  rig.run(3, () => rig.hold(0));
  return rig;
}

// What the real bikes are measured against: seconds from 0 to 60 km/h. A spec may not drift towards what the model does.
const REAL_TO60 = { big: 3.1 };

// The makers' figures for the Philippine models. The Dominar's power is the lead's choice between two published ones.
const PUBLISHED = {
  scooter: { name: 'Tikling 125', cc: 124.9, mass: 111, wheelbase: 1.28, seatHeight: 0.769, watts: [11.5 * 745.7, 8500], torque: [10.8, 5000] },
  underbone: { name: 'Siklab 150', cc: 147.3, mass: 109, wheelbase: 1.28, seatHeight: 0.765, gears: 6, watts: [18.2 * 745.7, 10000], torque: [13.8, 8500] },
  big: { name: 'Kalakian 400', cc: 373, gears: 6, watts: [40 * 735.5, 8800], torque: [35] },
};

for (const kind of KINDS) {
  const spec = BIKES[kind];

  test(`${kind}: its spec and its engine are the real bike's`, () => {
    const { gears, watts: [watts, atRpm], torque: [torque, torqueRpm], ...same } = PUBLISHED[kind];
    for (const [key, value] of Object.entries(same)) assert.equal(spec[key], value, key);
    const { engine } = spec;
    if (gears) assert.equal(engine.reach.length, gears);
    const revs = Array.from({ length: engine.redline / 100 }, (_, i) => (i + 1) * 100);
    const power = (rpm) => (torqueAt(engine, rpm) * rpm * Math.PI) / 30;
    const best = (of) => revs.reduce((a, b) => (of(b) > of(a) ? b : a));
    const [strongest, fastest] = [best((rpm) => torqueAt(engine, rpm)), best(power)];
    close(torqueAt(engine, strongest), torque, 0.01, 'peak torque');
    if (torqueRpm) close(strongest, torqueRpm, 0.03, 'its rpm');
    close(power(fastest), watts, 0.01, 'peak power');
    close(fastest, atRpm, 0.03, 'its rpm');
  });

  test(`${kind}: 0 to 60 km/h and top speed are what its spec says`, () => {
    const { bike, run, falls } = mount(kind, flat);
    const to60 = run(30, { throttle: 1 }, () => bike.speed >= 60 * KMH);
    if (REAL_TO60[kind]) assert.equal(spec.to60, REAL_TO60[kind]);
    close(to60, spec.to60, 0.03, '0 to 60');
    run(90, { throttle: 1 });
    close(bike.speed, spec.topSpeed, 0.03, 'top speed');
    assert.equal(falls.length, 0);
  });

  test(`${kind}: brakes from 60 km/h at 0.6 to 0.95 g without falling`, () => {
    const { bike, run, falls } = mount(kind, flat);
    run(30, { throttle: 1 }, () => bike.speed >= 60 * KMH);
    const { s, speed } = bike;
    run(10, { throttle: 0, brake: 1 }, () => bike.speed === 0);
    const g = speed ** 2 / (2 * (bike.s - s)) / GRAVITY;
    assert.ok(g >= 0.6 && g <= 0.95, `${g.toFixed(2)} g`);
    assert.ok(bike.footDown && Math.abs(bike.lean) < 1 * DEG);
    assert.equal(falls.length, 0);
  });

  test(`${kind}: in a steady turn the lean matches speed and radius`, () => {
    for (const [kmh, steer] of [[25, 0.4], [40, -0.5], [50, 0.7], [50, 1], [80, 0.6]]) {
      const { bike, run, hold } = cruise(kind, kmh * KMH);
      run(4, () => hold(steer));
      const [yaw, seconds] = [bike.yaw, 2];
      run(seconds, () => hold(steer));
      const rate = (yaw - bike.yaw) / seconds;
      const radius = bike.speed / rate; // positive to the right, like lean
      const want = Math.atan(bike.speed ** 2 / (GRAVITY * radius));
      assert.ok(Math.abs(bike.lean - want) < 2 * DEG, `${kmh} km/h: lean ${(bike.lean / DEG).toFixed(1)}, wanted ${(want / DEG).toFixed(1)}`);
      assert.ok(Math.abs(bike.lean - steer * spec.maxLean) < 3 * DEG);
    }
  });

  test(`${kind}: turning in starts with the bar the other way`, () => {
    for (const steer of [1, -1]) {
      const { bike, run, hold } = cruise(kind, 50 * KMH);
      run(0.1, () => hold(steer));
      assert.ok(bike.steerAngle * steer < -0.5 * DEG, `bar at ${(bike.steerAngle / DEG).toFixed(2)}`);
      assert.ok(bike.lean * steer > 0);
      run(2, () => hold(steer));
      assert.ok(bike.steerAngle * steer > 0);
    }
  });

  test(`${kind}: a tap is a gentle correction, holding gets a confident lean, letting go stands it up`, () => {
    const { bike, run, hold } = cruise(kind, 60 * KMH);
    let most = 0;
    const watch = (steer) => () => { most = Math.max(most, bike.lean); return hold(steer); };
    run(0.12, watch(1));
    run(1.5, watch(0));
    assert.ok(most > 1 * DEG && most < 7 * DEG, `a tap leaned ${(most / DEG).toFixed(1)}`);
    run(1.2, () => hold(1));
    assert.ok(bike.lean > 0.85 * spec.maxLean, `held: ${(bike.lean / DEG).toFixed(1)}`);
    run(1.4, () => hold(0));
    assert.ok(Math.abs(bike.lean) < 2 * DEG, `let go: ${(bike.lean / DEG).toFixed(1)}`);
  });

  test(`${kind}: a keyboard rider with slow reactions keeps his lane at 45 to 55 km/h over the whole road`, () => {
    const route = realRoute();
    const { ctx, bike, falls, run } = mount(kind, route);
    const press = keyboardRider(route);
    let [worst, outside, steps, moving] = [0, 0, 0, 0];
    run(900, () => {
      const off = Math.abs(bike.offset - route.laneWidth / 2);
      worst = Math.max(worst, off);
      steps++;
      if (off > 1.4) outside++; // a tyre's width from a line
      if (bike.speed > 44 * KMH && bike.speed < 57 * KMH) moving++;
      const keys = press(bike);
      assert.ok(Object.values(keys).every((k) => k === 0 || Math.abs(k) === 1));
      return keys;
    }, () => bike.s > ctx.route.length - 60);
    assert.deepEqual(falls, []);
    assert.ok(bike.s > ctx.route.length - 60, `only got to ${bike.s.toFixed(0)} m`);
    assert.ok(worst < route.laneWidth / 2 - 0.25, `wheels came near a line, ${worst.toFixed(2)} m from the lane centre`);
    assert.ok(outside / steps < 0.01, `over a line ${((100 * outside) / steps).toFixed(1)}% of the time`);
    assert.ok(moving / steps > 0.85, `at 45 to 55 km/h only ${((100 * moving) / steps).toFixed(0)}% of the time`);
  });

  test(`${kind}: a keyboard rider with even slower reactions does not fall`, () => {
    const route = realRoute();
    for (const delay of [0.3, 0.35]) {
      const { bike, falls, run } = mount(kind, route);
      const press = keyboardRider(route, { delay });
      run(900, () => press(bike), () => bike.s > route.length - 60);
      assert.deepEqual(falls, [], `${delay} s`);
      assert.ok(bike.s > route.length - 60, `${delay} s: only got to ${bike.s.toFixed(0)} m`);
    }
  });

  test(`${kind}: holding a key leans no further than the ground allows, and gas does not break that`, () => {
    for (const offset of [1.75, 4.2]) {
      const road = { ...carPark(), project: () => ({ s: 5000, offset }) };
      const { bike, falls, run } = mount(kind, road);
      run(20, { throttle: 1 }, () => bike.speed >= 50 * KMH);
      run(4, { throttle: 1, steer: 1 });
      assert.deepEqual(falls, [], bike.surface);
    }
  });

  test(`${kind}: with no key pressed it holds the bend it is in, but does not steer back to its lane`, () => {
    const road = madeRoad({ length: 1200, curvatureAt: (s) => (s > 300 ? -1 / 80 : 0) }); // to the right
    const { bike, run } = mount(kind, road);
    const hold = () => ({ steer: 0, throttle: Math.max(0, Math.min(1, (45 * KMH - bike.speed) * 2 + 0.15)) });
    bike.reset(200, 1.2);
    run(40, hold, () => bike.s > 290);
    assert.ok(Math.abs(bike.offset - 1.2) < 0.05, 'a straight is not corrected');
    run(4, hold);
    const want = Math.atan(bike.speed ** 2 / (GRAVITY * 80));
    assert.ok(Math.abs(bike.lean - want) < 2 * DEG, `lean ${(bike.lean / DEG).toFixed(1)}, wanted ${(want / DEG).toFixed(1)}`);
  });
}

test('the bikes feel different: the big one leans in slowest and pulls hardest', () => {
  const lag = {};
  const pull = {};
  for (const kind of KINDS) {
    const { bike, run, hold } = cruise(kind, 50 * KMH);
    lag[kind] = run(3, () => hold(1), () => bike.lean > 0.8 * bike.spec.maxLean);
    const other = cruise(kind, 50 * KMH, flat);
    other.run(1, { throttle: 1, steer: 0 });
    pull[kind] = other.bike.speed - 50 * KMH;
  }
  assert.ok(lag.scooter < lag.underbone && lag.underbone < lag.big, JSON.stringify(lag));
  assert.ok(pull.scooter < pull.underbone && pull.underbone < pull.big, JSON.stringify(pull));
});

test('at a held 50 km/h the road takes real time: 12:00 per 10 km', () => {
  const route = realRoute();
  const { bike, input, falls, run, step } = mount('underbone', route);
  const steer = createAutopilot({ route });
  const speed = 50 * KMH;
  const drive = () => {
    steer(bike, input);
    const push = (speed - bike.speed) * 1.5 + 0.2;
    return { throttle: Math.max(0, Math.min(1, push)), brake: Math.max(0, Math.min(1, -push)) };
  };
  run(20, drive, () => bike.speed > speed - 0.1);
  const from = bike.s;
  const seconds = run(1000, drive, () => bike.s > route.length - 60);
  close(seconds * (10000 / (bike.s - from)), 720, 0.02, 'seconds for 10 km');
  assert.equal(falls.length, 0);
  step();
});

test('nothing breaks when every control changes at random for 10 minutes', () => {
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const kind of KINDS) {
    const { bike, run, falls } = mount(kind, realRoute());
    const keys = { throttle: 0, brake: 0, steer: 0 };
    run(600, () => {
      if (random() < 0.05) keys.throttle = random() < 0.6 ? 1 : random();
      if (random() < 0.05) keys.brake = random() < 0.8 ? 0 : random();
      if (random() < 0.08) keys.steer = random() < 0.5 ? 0 : random() * 2 - 1;
      for (const v of [bike.s, bike.offset, bike.yaw, bike.lean, bike.pitch, bike.speed, bike.steerAngle, bike.rpm, bike.slip, ...Object.values(bike.position)]) assert.ok(Number.isFinite(v));
      assert.ok(bike.speed >= 0 && bike.speed < 60 && Math.abs(bike.lean) < 1.5 && Math.abs(bike.pitch) < 0.8);
      assert.ok(bike.slip >= 0 && bike.slip <= 1);
      return keys;
    });
    assert.ok(falls.length > 0, 'random riding should fall now and then');
  }
});

test('the ride is the same at any frame rate', () => {
  const ride = (fps) => {
    const { bike, input, module } = mount('big', realRoute());
    const frame = createLoop({ step: STEP.dt, maxSteps: STEP.maxPerFrame, fixedUpdate: module.fixedUpdate, update: module.update });
    for (let i = 0; i < 8 * fps; i++) {
      const t = i / fps;
      input.throttle = t < 4 ? 1 : 0.2;
      input.steer = t >= 2 && t < 2.5 ? -1 : 0;
      frame(1 / fps);
    }
    return [bike.s, bike.offset, bike.lean, bike.speed, bike.rpm];
  };
  const at60 = ride(60);
  for (const fps of [30, 120, 240]) ride(fps).forEach((v, i) => assert.ok(Math.abs(v - at60[i]) < 0.02 * Math.max(1, Math.abs(at60[i])), `${fps} fps: ${v} against ${at60[i]}`));
});

test('held speed does not make the gearbox hunt, and it shifts through the gears with a power cut', () => {
  for (const kind of ['underbone', 'big']) {
    const { bike, run, hold } = cruise(kind, 50 * KMH, flat);
    let shifts = 0;
    let gear = bike.gear;
    run(30, () => { if (bike.gear !== gear) { shifts++; gear = bike.gear; } return hold(0); });
    assert.ok(shifts <= 2, `${kind} shifted ${shifts} times`);
    const seen = new Set();
    run(60, () => { seen.add(bike.gear); return { throttle: 1 }; });
    assert.ok(seen.size >= 3 && Math.max(...seen) > gear);
    run(20, { throttle: 0, brake: 1 }, () => bike.speed === 0);
    run(2, { throttle: 0, brake: 1 });
    assert.equal(bike.gear, 1);
  }
});

for (const kind of ['underbone', 'big']) {
  const { engine } = BIKES[kind];

  test(`${kind}: a full-throttle launch uses the revs in every gear, first included`, () => {
    const { bike, run } = mount(kind, flat);
    const peaks = [];
    let gear = 1;
    let peak = 0;
    run(20, () => {
      if (bike.gear !== gear) peaks.push(peak);
      peak = bike.gear === gear ? Math.max(peak, bike.rpm) : 0;
      gear = bike.gear;
      return { throttle: 1 };
    });
    assert.ok(peaks.length >= 3);
    for (const [i, rpm] of peaks.entries()) assert.ok(rpm > 0.9 * engine.redline, `left gear ${i + 1} at ${rpm.toFixed(0)} rpm`);
  });

  test(`${kind}: closing the throttle keeps the gear, so the revs fall with the speed`, () => {
    for (const kmh of [50, 80, 100, 120]) {
      for (const brake of [0, 0.3]) {
        const { bike, run } = mount(kind, flat);
        run(40, { throttle: 1 }, () => bike.speed >= kmh * KMH);
        run(DRIVE.shiftGap, { throttle: 0, brake }); // a shift may have just begun
        const { gear } = bike;
        let rpm = Infinity;
        run(4, () => {
          assert.ok(bike.gear <= gear, `${kmh} km/h, brake ${brake}: went up to ${bike.gear}`);
          if (bike.gear === gear) assert.ok(bike.rpm <= rpm + 1);
          rpm = bike.gear === gear ? bike.rpm : Infinity;
          return { throttle: 0, brake };
        });
      }
    }
  });

  test(`${kind}: opening the throttle after a bend pulls in the gear it is in`, () => {
    for (const kmh of [50, 80, 100, 120]) {
      for (const off of [1, 2, 3]) {
        const { bike, run } = mount(kind, flat);
        run(40, { throttle: 1 }, () => bike.speed >= kmh * KMH);
        run(off, { throttle: 0 });
        const { gear } = bike;
        run(1, { throttle: 1 }, () => bike.gear > gear);
        assert.ok(bike.gear <= gear || bike.rpm > 0.8 * engine.redline, `${kmh} km/h, ${off} s off the gas: went up at ${bike.rpm.toFixed(0)} rpm`);
      }
    }
  });

  test(`${kind}: tapping the gas to hold a speed settles in a gear`, () => {
    for (const [low, high] of [[45, 55], [58, 62], [75, 85]]) {
      const { bike, run } = mount(kind, flat);
      let throttle = 1;
      const tap = () => {
        if (bike.speed > high * KMH) throttle = 0;
        if (bike.speed < low * KMH) throttle = 1;
        return { throttle };
      };
      run(20, tap);
      let shifts = 0;
      let { gear } = bike;
      run(40, () => { if (bike.gear !== gear) { shifts++; gear = bike.gear; } return tap(); });
      assert.ok(shifts <= 2, `${low} to ${high} km/h: ${shifts} shifts`);
    }
  });
}

test('slopes and engine braking change the speed, and a stopped bike stays put on a slope', () => {
  const coast = (grade) => {
    const { bike, run } = mount('underbone', madeRoad({ length: 4000, grade }));
    run(20, { throttle: 1 }, () => bike.speed >= 14);
    run(3, { throttle: 0 });
    return bike.speed;
  };
  assert.ok(coast(0.08) < coast(0) - 1 && coast(0) < coast(-0.08) - 1);
  assert.ok(coast(0) < 14 - 3 * DRIVE.rolling * GRAVITY - 0.5);
  const { bike, run } = mount('scooter', madeRoad({ grade: -0.1 }));
  const { s } = bike;
  run(5, { throttle: 0 });
  assert.equal(bike.s, s);
  assert.ok(bike.footDown && bike.speed === 0);
  assert.ok(bike.pitch < -0.08);
});

test('braking dives the front and gas lifts it', () => {
  const { bike, run } = mount('scooter', flat);
  run(1, { throttle: 1 });
  assert.ok(bike.pitch > 0.5 * DEG);
  run(6, { throttle: 1 });
  run(0.6, { throttle: 0, brake: 1 });
  assert.ok(bike.pitch < -2 * DEG);
});
