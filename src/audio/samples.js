// Every sound in the game, computed once as plain arrays. Baking keeps each playing sound down to a few audio nodes.
import { ENGINE } from './config.js';

export const RATE = 44100;
const AMBIENT_RATE = 22050; // it is all low rumble
const TAU = Math.PI * 2;

function noiseSource(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 31 - 1;
  };
}
const lowpass = (hz, rate = RATE) => {
  const k = 1 - Math.exp((-TAU * hz) / rate);
  let y = 0;
  return (x) => (y += k * (x - y));
};
const highpass = (hz, rate) => {
  const low = lowpass(hz, rate);
  return (x) => x - low(x);
};
const bandpass = (hz, q, rate = RATE) => {
  const w = (TAU * hz) / rate;
  const alpha = Math.sin(w) / (2 * q);
  const a1 = -2 * Math.cos(w);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => {
    const y = (alpha * (x - x2) - a1 * y1 - (1 - alpha) * y2) / (1 + alpha);
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
};
const decay = (t, seconds) => (t < 0 ? 0 : Math.exp(-t / seconds));
// A falling tone, the body of thuds and gunshots.
const drop = (t, from, to, seconds) => (t < 0 ? 0 : Math.sin(TAU * (to * t + (from - to) * seconds * (1 - Math.exp(-t / seconds)))));

function finish(data, level) {
  const mean = data.reduce((s, v) => s + v, 0) / data.length;
  const peak = data.reduce((m, v) => Math.max(m, Math.abs(v - mean)), 0);
  return data.map((v) => ((v - mean) / peak) * level);
}
// sample(t, noise) is called once per sample, in order. The last 15 ms fade so nothing is cut off.
function shot(seconds, seed, sample) {
  const noise = noiseSource(seed);
  const n = Math.round(seconds * RATE);
  const block = highpass(18);
  const data = new Float32Array(n);
  for (let i = 0; i < n; i++) data[i] = block(sample(i / RATE, noise));
  const out = finish(data, 0.95);
  const fade = 0.015 * RATE;
  for (let i = 0; i < fade; i++) out[n - 1 - i] *= i / fade;
  return { channels: [out], rate: RATE, loop: false };
}
// Runs the same input through the filters twice and keeps the second pass, so the end flows into the start.
function loopData(seconds, seed, sample, rate, level) {
  const noise = noiseSource(seed);
  const n = Math.round(seconds * rate);
  const input = Float32Array.from({ length: n }, noise);
  const data = new Float32Array(n);
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) data[i] = sample(i / rate, input[i], i);
  return finish(data, level);
}
const loop = (seconds, seed, sample) => ({ channels: [loopData(seconds, seed, sample, RATE, 0.8)], rate: RATE, loop: true });

function gun({ seed, crack, crackHz, second, body, bodyHz, thump, from, tail, tailHz }) {
  const sharp = highpass(crackHz);
  const mid = lowpass(bodyHz);
  const low = lowpass(tailHz);
  return shot(0.9, seed, (t, noise) => {
    const x = noise();
    const snap = sharp(x) * (decay(t, crack) + 0.6 * decay(t - second, crack));
    const slide = sharp(x) * 0.05 * decay(t - 0.07, 0.006); // the action cycling
    return Math.tanh(2.6 * (snap + 1.5 * mid(x) * decay(t, body) + 0.9 * drop(t, from, 48, 0.03) * decay(t, thump) + 1.3 * low(x) * decay(t, tail))) + slide;
  });
}

const modes = (t, list, seconds) => list.reduce((s, hz, i) => s + Math.sin(TAU * hz * t + i) * decay(t, seconds / (1 + i * 0.35)), 0) / list.length;

function click(at, hz, seconds, seed) {
  const ring = bandpass(hz, 6);
  const noise = noiseSource(seed);
  return (t) => ring(noise() * decay(t - at, seconds)) * 3;
}

function clicks(seconds, seed, list) {
  const parts = list.map(([at, hz, length, level], i) => [click(at, hz, length, seed + i), level]);
  return shot(seconds, seed, (t) => parts.reduce((s, [part, level]) => s + part(t) * level, 0));
}

function step(seed, hz, grit, thud) {
  const low = lowpass(hz);
  const high = bandpass(hz * 3, 0.8);
  return shot(0.16, seed, (t, noise) => {
    const x = noise();
    const scrape = decay(t - 0.045, 0.022) * Math.min(1, Math.max(0, t - 0.045) * 200); // the toe after the heel
    return low(x) * decay(t, 0.014) * 2 + thud * drop(t, 130, 60, 0.02) * decay(t, 0.02) + grit * high(x) * (0.5 * decay(t, 0.02) + scrape);
  });
}

function horn(seconds, notes, bright) {
  const soft = lowpass(bright);
  return shot(seconds, 1, (t) => {
    let sum = 0;
    for (const { hz, from, to } of notes) {
      const level = Math.min(1, Math.max(0, t - from) * 70, Math.max(0, to - t) * 40);
      if (!level) continue;
      for (let h = 1; h * hz < 9000 && h < 14; h++) sum += (Math.sin(TAU * hz * h * t) * level) / h ** 0.8;
    }
    return Math.tanh(soft(sum) * 0.8);
  });
}

// One engine note at ENGINE.bakedRpm; playing it faster or slower gives the other speeds.
function engine({ cylinders, seed, uneven, clatter, resonances, bite }) {
  const cycles = 16;
  const seconds = (cycles * 120) / ENGINE.bakedRpm; // four-stroke: one cycle is two turns
  const firings = cycles * cylinders;
  const random = noiseSource(seed);
  const perCylinder = Array.from({ length: cylinders }, () => 1 + random() * uneven);
  const strength = Array.from({ length: firings }, (_, i) => perCylinder[i % cylinders] * (1 + random() * uneven * 0.4));
  const pipes = resonances.map(([hz, q, level]) => [bandpass(hz, q), level]);
  const tick = bandpass(2600, 2);
  const every = seconds / firings;
  return loop(seconds, seed, (t, x) => {
    const i = Math.min(firings - 1, Math.floor(t / every));
    const since = t - i * every;
    const pulse = strength[i] * (decay(since, 0.0022) + x * bite * decay(since, 0.005));
    const pipe = pipes.reduce((s, [filter, level]) => s + filter(pulse) * level, 0);
    return Math.tanh(1.6 * (pulse * 0.35 + pipe)) + tick(x * decay(since, 0.002)) * clatter;
  });
}

function screech() {
  const tones = [[930, 26], [1290, 30], [1840, 22]].map(([hz, q]) => bandpass(hz, q));
  const rough = bandpass(2400, 0.9);
  return loop(1.5, 91, (t, x) => {
    const flutter = 1 + 0.35 * Math.sin(TAU * 18 * t) * Math.sin(TAU * 4 * t);
    return tones.reduce((s, f, i) => s + (f(x) * 3) / (1 + i * 0.5), 0) * flutter + rough(x) * 0.35;
  });
}

function siren() {
  const seconds = 3.6;
  const low = 620;
  const high = 1280;
  // Whole number of cycles in the loop, so the tone joins up.
  const middle = Math.round(((low + high) / 2) * seconds) / seconds;
  const swing = (high - low) / 2;
  const soft = lowpass(2600);
  return loop(seconds, 5, (t) => {
    const phase = TAU * middle * t - (swing * seconds) * Math.sin((TAU * t) / seconds);
    return soft(Math.tanh(1.8 * Math.sin(phase) + 0.5 * Math.sin(phase * 2)));
  });
}

function ambience() {
  const seconds = 9;
  const side = (seed, shift) => {
    const rumble = lowpass(140, AMBIENT_RATE);
    const wash = bandpass(480, 0.6, AMBIENT_RATE);
    const hiss = bandpass(1500, 0.5, AMBIENT_RATE);
    return loopData(seconds, seed, (t, x) => {
      const swell = (cycles) => 0.65 + 0.35 * Math.sin((TAU * cycles * t) / seconds + shift + cycles);
      return rumble(x) * 2.4 * swell(1) + wash(x) * 0.8 * swell(2) + hiss(x) * 0.13 * swell(3);
    }, AMBIENT_RATE, 0.8);
  };
  return { channels: [side(11, 0), side(12, 1.7)], rate: AMBIENT_RATE, loop: true };
}

function bird(seed, base, notes) {
  const random = noiseSource(seed);
  const calls = Array.from({ length: notes }, (_, i) => ({ at: i * 0.13 + random() * 0.02, hz: base * (1 + random() * 0.18), bend: random() * 1400 }));
  return shot(notes * 0.13 + 0.12, seed, (t) => calls.reduce((s, { at, hz, bend }) => {
    const u = (t - at) / 0.09;
    return u < 0 || u > 1 ? s : s + Math.sin(Math.PI * u) ** 2 * Math.sin(TAU * (hz * (t - at) + bend * (t - at) ** 2 * 5));
  }, 0));
}

function crash() {
  const low = lowpass(190);
  const crunch = bandpass(850, 0.7);
  const random = noiseSource(33);
  const glass = Array.from({ length: 22 }, () => ({ at: 0.09 + Math.abs(random()) * 0.55, hz: 4200 + random() * 1700 }));
  return shot(1.3, 31, (t, noise) => {
    const x = noise();
    const tinkle = glass.reduce((s, { at, hz }) => (t < at || t > at + 0.12 ? s : s + Math.sin(TAU * hz * (t - at)) * decay(t - at, 0.018)), 0);
    return Math.tanh(4 * low(x) * decay(t, 0.09) + 1.4 * drop(t, 95, 38, 0.05) * decay(t, 0.12) + 1.8 * crunch(x) * decay(t, 0.13)
      + 0.7 * modes(t, [212, 337, 561, 905, 1460], 0.3)) + tinkle * 0.09;
  });
}

function thud(seconds, seed, hz, from, length) {
  const low = lowpass(hz);
  return shot(seconds, seed, (t, noise) => 2.4 * low(noise()) * decay(t, length * 0.6) + drop(t, from, from * 0.4, 0.03) * decay(t, length));
}

function impactWorld() {
  const high = highpass(1800);
  const low = lowpass(900);
  return shot(0.35, 41, (t, noise) => {
    const x = noise();
    return high(x) * decay(t, 0.008) + 1.5 * low(x) * decay(t, 0.03) + 0.1 * high(x) * decay(t - 0.05, 0.07); // then falling grit
  });
}

function impactMetal() {
  const high = highpass(2500);
  return shot(0.4, 43, (t, noise) => high(noise()) * decay(t, 0.004) + 1.2 * modes(t, [1370, 2210, 3140, 4630], 0.09));
}

function whoosh() {
  const air = bandpass(1100, 0.9);
  return shot(0.2, 51, (t, noise) => air(noise()) * Math.sin(Math.PI * Math.min(1, t / 0.19)) ** 2);
}

// { name: { channels, rate, loop } }
export function bakeSamples() {
  const heart = (t, at) => drop(t - at, 75, 42, 0.03) * decay(t - at, 0.055) * Math.min(1, Math.max(0, t - at) * 250);
  return {
    pistol: gun({ seed: 1, crack: 0.007, crackHz: 2400, second: 0.012, body: 0.04, bodyHz: 1700, thump: 0.06, from: 210, tail: 0.13, tailHz: 520 }),
    rifle: gun({ seed: 2, crack: 0.011, crackHz: 3400, second: 0.005, body: 0.03, bodyHz: 2900, thump: 0.09, from: 150, tail: 0.2, tailHz: 900 }),
    crash: crash(),
    impactWorld: impactWorld(),
    impactMetal: impactMetal(),
    impactBody: thud(0.25, 45, 520, 150, 0.04),
    punch: thud(0.28, 47, 1100, 140, 0.05),
    hurt: thud(0.35, 49, 300, 95, 0.09),
    whoosh: whoosh(),
    magOut: clicks(0.3, 61, [[0.0, 2300, 0.006, 0.7], [0.06, 1500, 0.02, 0.5]]),
    magIn: clicks(0.4, 65, [[0.0, 1300, 0.012, 1], [0.16, 2700, 0.01, 0.6], [0.23, 1900, 0.009, 1]]),
    empty: clicks(0.12, 69, [[0.0, 3100, 0.004, 1]]),
    stepHard: step(71, 1100, 0.5, 0.8),
    stepRoad: step(73, 750, 0.9, 0.7),
    stepGrass: step(75, 420, 1.3, 0.3),
    heartbeat: shot(0.45, 1, (t) => heart(t, 0) + 0.7 * heart(t, 0.19)),
    horn: horn(0.55, [{ hz: 415, from: 0, to: 0.5 }, { hz: 523, from: 0, to: 0.5 }], 2600),
    hornJeepney: horn(1.05, [{ hz: 349, from: 0, to: 0.16 }, { hz: 440, from: 0.17, to: 0.33 }, { hz: 523, from: 0.34, to: 0.5 }, { hz: 440, from: 0.52, to: 1 }, { hz: 349, from: 0.52, to: 1 }], 3400),
    bird: bird(81, 3600, 4),
    bird2: bird(83, 4700, 7),
    engineSedan: engine({ cylinders: 4, seed: 21, uneven: 0.12, clatter: 0.15, bite: 0.25, resonances: [[88, 3, 1.4], [205, 3, 0.9], [430, 2, 0.4]] }),
    engineDiesel: engine({ cylinders: 4, seed: 23, uneven: 0.3, clatter: 1.1, bite: 0.7, resonances: [[70, 3, 1.6], [150, 2.5, 1], [620, 2, 0.6]] }),
    engineSingle: engine({ cylinders: 1, seed: 25, uneven: 0.2, clatter: 0.4, bite: 0.6, resonances: [[120, 2, 1.2], [310, 3, 1.3], [840, 3, 0.8]] }),
    screech: screech(),
    siren: siren(),
    ambience: ambience(),
  };
}

// City echo: a few slaps off facing buildings, then a darkening tail. Returns left and right.
export function impulse(rate) {
  const seconds = 1.9;
  const slaps = [[0.061, 0.5], [0.093, 0.42], [0.148, 0.36], [0.231, 0.26], [0.352, 0.16]];
  return [7, 8].map((seed, side) => {
    const noise = noiseSource(seed);
    const dull = lowpass(2800, rate);
    const block = highpass(120, rate);
    const n = Math.round(seconds * rate);
    const data = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      const slap = slaps.reduce((s, [at, level]) => s + level * decay(t - at * (1 + side * 0.07), 0.006), 0);
      data[i] = block(dull(noise() * (slap + 0.12 * Math.min(1, t * 20) * decay(t, 0.38))));
    }
    return data;
  });
}
