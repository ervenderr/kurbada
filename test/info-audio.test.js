import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BIKES } from '../src/bike/config.js';
import { RIDE_SOUND, RIDER_ENGINES } from '../src/audio/config.js';
import { engineFor, rideSound, startRide } from '../src/audio/engine.js';
import { createEngineVoice } from '../src/audio/engine-voice.js';
import { bakeSamples } from '../src/audio/samples.js';
import { doppler, place } from '../src/audio/space.js';
import { assign } from '../src/audio/traffic.js';

const RATE = 44100;
const DT = 1 / 60;
const bike = (over) => ({ kind: 'underbone', state: 'riding', speed: 0, throttle: 0, ...over });
const now = (over, state = startRide()) => rideSound(state, bike(over), DT)[1];

function play(kind, rpm, load, seconds = 1.5) {
  const out = new Float32Array(seconds * RATE);
  createEngineVoice(RIDER_ENGINES[kind], RATE)(out, rpm, load);
  return out.subarray(RATE / 2); // settled
}
const loudness = (data) => Math.sqrt(data.reduce((s, v) => s + v * v, 0) / data.length);
function toneAt(data, hz) {
  let a = 0;
  let b = 0;
  data.forEach((v, i) => {
    a += v * Math.cos((2 * Math.PI * hz * i) / RATE);
    b += v * Math.sin((2 * Math.PI * hz * i) / RATE);
  });
  return Math.hypot(a, b) / data.length;
}
const biggestStep = (data) => data.reduce((m, v, i) => (i ? Math.max(m, Math.abs(v - data[i - 1])) : 0), 0);

test('every bike has an engine whose pitch follows rpm', () => {
  for (const kind of Object.keys(BIKES)) {
    for (const rpm of [3000, 7200]) {
      const data = play(kind, rpm, 1);
      const cycle = rpm / 120;
      const harmonics = [1, 2, 3, 4, 5, 6].map((n) => toneAt(data, cycle * n));
      const between = [1.5, 2.5, 3.5, 4.5, 5.5].map((n) => toneAt(data, cycle * n));
      assert.ok(Math.max(...harmonics) > 6 * Math.max(...between), `${kind} at ${rpm}`);
    }
  }
});

test('the engine is bounded, louder on the throttle than off it, and never clicks', () => {
  for (const kind of Object.keys(BIKES)) {
    const idle = play(kind, RIDER_ENGINES[kind].idle, 0);
    const pulling = play(kind, 8000, 1);
    const coasting = play(kind, 8000, 0);
    for (const data of [idle, pulling, coasting]) assert.ok(data.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.6));
    assert.ok(loudness(idle) > 0.004, `${kind} idles at ${loudness(idle)}`);
    assert.ok(loudness(pulling) > 1.4 * loudness(coasting), `${kind}: ${loudness(pulling)} against ${loudness(coasting)}`);
    // rpm and load jump as hard as they ever could, mid-sound
    const fill = createEngineVoice(RIDER_ENGINES[kind], RATE);
    const out = new Float32Array(RATE);
    for (let i = 0; i < out.length; i += 128) fill(out.subarray(i, i + 128), i % 8192 < 4096 ? 9000 : 2500, i % 6144 < 3072 ? 1 : 0);
    assert.ok(biggestStep(out) < 0.25, `${kind} steps ${biggestStep(out)}`);
  }
});

function above(data, hz) {
  const k = 1 - Math.exp((-2 * Math.PI * hz) / RATE);
  let low = 0;
  let rest = 0;
  return data.map((v) => {
    const high = v - (low += k * (v - low));
    return high - (rest += k * (high - rest));
  });
}
// Share of the loudness above a frequency: how sharp it sounds.
const sharpness = (data, hz = 1500) => loudness(above(data, hz)) / loudness(data);
const onLaptop = (data) => loudness(above(data, 250)); // small speakers lose the lowest notes
// Separate thumps in a slow engine: times the smoothed loudness climbs through its average.
function thumps(data) {
  const k = 1 - Math.exp((-2 * Math.PI * 25) / RATE);
  let a = 0;
  let b = 0;
  const swell = data.map((v) => (b += k * ((a += k * (Math.abs(v) - a)) - b))).subarray(RATE / 10);
  const middle = swell.reduce((sum, v) => sum + v, 0) / swell.length;
  let up = false;
  let count = 0;
  for (const v of swell) {
    if (!up && v > middle * 1.05) count += 1;
    up = up ? v > middle * 0.8 : v > middle * 1.05;
  }
  return count / (swell.length / RATE);
}

test('all three are singles: one thump every two turns at idle', () => {
  for (const kind of Object.keys(BIKES)) {
    const { idle } = RIDER_ENGINES[kind];
    const perSecond = thumps(play(kind, idle, 0, 6));
    assert.ok(Math.abs(perSecond / (idle / 120) - 1) < 0.12, `${kind}: ${perSecond} a second at ${idle} rpm`);
  }
});

test('the Click is soft, the Raider screams at the top and the Dominar is the deepest and loudest', () => {
  const at = (kind, share) => play(kind, RIDER_ENGINES[kind].redline * share, 1);
  const [click, raider, dominar] = ['scooter', 'underbone', 'big'].map((kind) => ({ mid: at(kind, 0.5), top: at(kind, 0.95) }));
  const edge = [raider.mid, raider.top].map((data) => loudness(above(data, 1500)));
  assert.ok(edge[1] > 1.6 * edge[0], `Raider edge ${edge}`);
  assert.ok(sharpness(raider.top) > 1.6 * sharpness(click.top), `Raider ${sharpness(raider.top)}, Click ${sharpness(click.top)}`);
  assert.ok(sharpness(dominar.mid) < 0.75 * sharpness(raider.mid), `Dominar ${sharpness(dominar.mid)}, Raider ${sharpness(raider.mid)}`);
  assert.ok(onLaptop(dominar.mid) > 1.1 * onLaptop(raider.mid) && onLaptop(raider.mid) > 1.1 * onLaptop(click.mid), `loud: ${[click, raider, dominar].map((b) => onLaptop(b.mid))}`);
});

test('the Dominar gets buzzier all the way to the redline', () => {
  const [low, mid, top] = [4000, 5225, 9025].map((rpm) => sharpness(play('big', rpm, 1), 1000));
  assert.ok(mid > low * 1.05 && top > 1.4 * mid, `${low}, ${mid}, ${top}`);
});

test('the Dominar barks when the throttle opens, then settles', () => {
  const fill = createEngineVoice(RIDER_ENGINES.big, RATE);
  const shut = new Float32Array(RATE);
  const open = new Float32Array(RATE * 2);
  fill(shut, 3500, 0);
  fill(open, 3500, 1);
  const first = sharpness(open.subarray(RATE * 0.03, RATE * 0.2));
  const later = sharpness(open.subarray(RATE));
  assert.ok(first > 1.15 * later, `${first} then ${later}`);
});

test('the Click belt whirrs higher and louder with road speed at the same revs', () => {
  const whirr = (speed) => {
    const out = new Float32Array(RATE * 2);
    createEngineVoice(RIDER_ENGINES.scooter, RATE)(out, 6500, 0.6, speed);
    return toneAt(out.subarray(RATE / 2), RIDER_ENGINES.scooter.whirr[0] * 20);
  };
  assert.ok(whirr(20) > 5 * whirr(0), `${whirr(20)} against ${whirr(0)}`);
});

test('ride sound uses the bike rpm, and makes its own when the bike has none', () => {
  assert.equal(now({ rpm: 5200, throttle: 0.7 }).rpm, 5200);
  assert.equal(now({ rpm: 5200, throttle: 0.7 }).load, 0.7);
  let state = startRide();
  const rpms = [];
  for (let i = 0; i < 900; i++) {
    const [next, sound] = rideSound(state, bike({ speed: i / 30, throttle: 1 }), DT);
    state = next;
    rpms.push(sound.rpm);
    assert.ok(sound.rpm >= 1400 && sound.rpm <= 11000);
  }
  const drops = rpms.filter((rpm, i) => i > 30 && rpm < rpms[i - 5] - 800).length;
  assert.ok(drops > 3, 'it changes gear');
});

test('a gear change unloads the engine for a moment', () => {
  let [state] = rideSound(startRide(), bike({ rpm: 9000, gear: 2, speed: 15, throttle: 1 }), DT);
  let sound;
  [state, sound] = rideSound(state, bike({ rpm: 7000, gear: 3, speed: 15, throttle: 1 }), DT);
  assert.ok(sound.shifted && sound.load === 0);
  let steps = 0;
  do {
    [state, sound] = rideSound(state, bike({ rpm: 7000, gear: 3, speed: 15, throttle: 1 }), DT);
    assert.equal(sound.shifted, false);
    steps++;
  } while (sound.load === 0 && steps < 60);
  assert.ok(steps * DT <= RIDE_SOUND.shift + 0.05);
});

test('wind, tyres, falls and nature', () => {
  assert.ok(now({ speed: 25 }).wind > 2 * now({ speed: 12 }).wind);
  assert.equal(now({ speed: 0 }).wind, 0);
  assert.equal(now({ speed: 10 }).gravel, 0, 'no surface given means asphalt');
  assert.ok(now({ speed: 10, surface: 'shoulder' }).gravel > 0);
  assert.equal(now({ speed: 10, slip: 0 }).skid, 0);
  assert.ok(now({ speed: 10, slip: 0.9 }).skid > 0);
  const fallen = now({ speed: 8, state: 'fallen', rpm: 1500, throttle: 1, surface: 'shoulder' });
  assert.ok(fallen.scrape > 0 && fallen.load === 0 && fallen.gravel === 0);
  assert.equal(now({ speed: 0, state: 'fallen' }).scrape, 0);
  assert.ok(now({ speed: 0 }).nature === 1 && now({ speed: 14 }).nature === 0);
});

test('passing vehicles: pitch drops, side is right, and slots stay put', () => {
  assert.ok(doppler(-28) > 1.05 && doppler(28) < 0.95 && doppler(0) === 1);
  const ears = { x: 0, y: 0, z: 0, rightX: 1, rightZ: 0 };
  assert.ok(place(ears, { x: 9, y: 0, z: 0 }, 5).pan > 0.5 && place(ears, { x: -9, y: 0, z: 0 }, 5).pan < -0.5);
  assert.equal(engineFor('jeepney').sample, 'engineDiesel');
  assert.equal(engineFor('tricycle').sample, 'engineSingle');
  assert.equal(engineFor('something new').sample, 'engineSedan');
  const slots = [{ id: null }, { id: null }];
  const list = [10, 20, 30].map((x, id) => ({ id, position: { x, z: 0 } }));
  assign(slots, list, ears);
  assert.deepEqual(slots.map((s) => s.id), [0, 1]);
  list[2].position.x = 17; // slightly nearer is not enough
  assign(slots, list, ears);
  assert.deepEqual(slots.map((s) => s.id), [0, 1]);
  list[2].position.x = 5;
  assign(slots, list, ears);
  assert.deepEqual(slots.map((s) => s.id), [0, 2]);
  assign(slots, [], ears);
  assert.deepEqual(slots.map((s) => s.id), [null, null]);
});

test('loops join up without a click and samples stay in range', () => {
  for (const [name, { channels: [data], loop }] of Object.entries(bakeSamples())) {
    assert.ok(data.every((v) => Number.isFinite(v) && Math.abs(v) <= 1), name);
    if (loop) assert.ok(Math.abs(data[0] - data.at(-1)) <= biggestStep(data) * 1.5 + 0.01, `${name} jumps ${Math.abs(data[0] - data.at(-1))}`);
    else assert.ok(Math.abs(data.at(-1)) < 0.01, `${name} is cut off`);
  }
});
