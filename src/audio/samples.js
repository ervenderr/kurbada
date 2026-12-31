// Every sound in the game, computed once as plain arrays. Baking keeps each playing sound down to a few audio nodes.
import { ENGINE } from './config.js';

export const RATE = 44100;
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
// A falling tone, the body of thuds.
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

const modes = (t, list, seconds) => list.reduce((s, hz, i) => s + Math.sin(TAU * hz * t + i) * decay(t, seconds / (1 + i * 0.35)), 0) / list.length;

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

// Air pushed aside by something passing close.
function whoosh() {
  const air = lowpass(900);
  const edge = bandpass(700, 0.7);
  return shot(0.7, 51, (t, noise) => {
    const x = noise();
    return (air(x) + edge(x)) * Math.sin(Math.PI * Math.min(1, t / 0.68) ** 0.6) ** 2;
  });
}

// Pink-like noise with slow swells: wind when filtered, tyre roar when not.
function air(seed, seconds, swell) {
  const parts = [[90, 3.2], [420, 1.6], [2400, 0.8]].map(([hz, level]) => [lowpass(hz), level]);
  return loop(seconds, seed, (t, x) => {
    const gust = 1 + swell * (0.6 * Math.sin((TAU * 2 * t) / seconds) + 0.4 * Math.sin((TAU * 5 * t) / seconds + 1));
    return parts.reduce((s, [filter, level]) => s + filter(x) * level, 0) * gust;
  });
}

// Many small stones: a dense crackle over a low crunch.
function gravel() {
  const stones = [1100, 2300, 3900].map((hz) => bandpass(hz, 2.5));
  const crunch = lowpass(260);
  return loop(2.3, 57, (t, x) => {
    const hit = Math.abs(x) > 0.985 ? x * 9 : 0;
    return stones.reduce((s, f) => s + f(hit), 0) + crunch(x) * 1.4;
  });
}

// Metal and plastic dragged over asphalt.
function scrape() {
  const metal = [640, 1530, 2710, 4100].map((hz, i) => bandpass(hz, 9 - i));
  const rough = bandpass(1500, 0.6);
  const judder = lowpass(28);
  return loop(1.9, 59, (t, x) => {
    const grab = Math.min(2.2, Math.abs(judder(x)) * 26);
    return (metal.reduce((s, f) => s + f(x), 0) * 1.6 + rough(x)) * (0.35 + grab);
  });
}

// Cicadas and crickets: a few thin tones, each pulsing at its own whole number of beats per loop.
function insects() {
  const seconds = 4;
  const callers = [[4180, 172, 1, 0.8], [5230, 236, 3, 0.55], [6470, 68, 2, 0.35]];
  const band = callers.map(([hz]) => bandpass(hz, 14));
  return loop(seconds, 87, (t, x) => callers.reduce((sum, [, beats, swells, level], i) => {
    const pulse = Math.max(0, Math.sin((TAU * beats * t) / seconds)) ** 2;
    const swell = 0.55 + 0.45 * Math.sin((TAU * swells * t) / seconds + i * 2);
    return sum + band[i](x) * pulse * swell * level;
  }, 0));
}

// The coucal: a run of low hoots that speeds up and falls.
function coucal() {
  const hoots = Array.from({ length: 9 }, (_, i) => ({ at: 0.34 * i - 0.014 * i * i, hz: 520 - i * 17 }));
  return shot(2.4, 89, (t) => hoots.reduce((s, { at, hz }, i) => {
    const u = (t - at) / 0.13;
    return u < 0 || u > 1 ? s : s + Math.sin(Math.PI * u) ** 2 * Math.sin(TAU * hz * (t - at)) * (1 - i * 0.06);
  }, 0));
}

function clunk() {
  return shot(0.12, 61, (t, noise) => drop(t, 240, 110, 0.012) * decay(t, 0.02) + 0.35 * modes(t, [1450, 2350], 0.012) + 0.2 * noise() * decay(t, 0.004));
}

// { name: { channels, rate, loop } }
export function bakeSamples() {
  return {
    crash: crash(),
    clunk: clunk(),
    whoosh: whoosh(),
    horn: horn(0.55, [{ hz: 415, from: 0, to: 0.5 }, { hz: 523, from: 0, to: 0.5 }], 2600),
    hornJeepney: horn(1.05, [{ hz: 349, from: 0, to: 0.16 }, { hz: 440, from: 0.17, to: 0.33 }, { hz: 523, from: 0.34, to: 0.5 }, { hz: 440, from: 0.52, to: 1 }, { hz: 349, from: 0.52, to: 1 }], 3400),
    bird: bird(81, 3600, 4),
    bird2: bird(83, 4700, 7),
    coucal: coucal(),
    engineSedan: engine({ cylinders: 4, seed: 21, uneven: 0.12, clatter: 0.15, bite: 0.25, resonances: [[88, 3, 1.4], [205, 3, 0.9], [430, 2, 0.4]] }),
    engineDiesel: engine({ cylinders: 4, seed: 23, uneven: 0.3, clatter: 1.1, bite: 0.7, resonances: [[70, 3, 1.6], [150, 2.5, 1], [620, 2, 0.6]] }),
    engineSingle: engine({ cylinders: 1, seed: 25, uneven: 0.2, clatter: 0.4, bite: 0.6, resonances: [[120, 2, 1.2], [310, 3, 1.3], [840, 3, 0.8]] }),
    wind: air(53, 5, 0.25),
    roll: air(55, 2.7, 0),
    gravel: gravel(),
    skid: screech(),
    scrape: scrape(),
    insects: insects(),
  };
}
