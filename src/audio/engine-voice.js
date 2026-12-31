// The rider's engine, computed sample by sample on the audio thread: each firing kicks an exhaust pipe that echoes back
// on itself and a silencer that rings. Must stay free of imports, because the browser loads this file on its own.
const TAU = Math.PI * 2;

function bandpass(hz, q, rate) {
  const w = (TAU * hz) / rate;
  const alpha = Math.sin(w) / (2 * q);
  const a1 = -2 * Math.cos(w);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => {
    const y = (alpha * (x - x2) - a1 * y1 - (1 - alpha) * y2) / (1 + alpha);
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
}

// Returns fill(out, rpm, load), where load runs from 0 (throttle shut) to 1.
export function createEngineVoice({ firings, pipe, muffle, body, bite, rattle, whine, pops, level, redline }, rate, seed = 7) {
  let random = seed;
  const noise = () => {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    return random / 2 ** 31 - 1;
  };
  const rings = body.map(([hz, q, gain]) => [bandpass(hz, q, rate), gain]);
  const airbox = bandpass(430, 0.8, rate);
  const tick = bandpass(3400, 1.6, rate);
  const echo = new Float32Array(Math.round((2 * pipe * rate) / 480)); // hot exhaust gas carries sound at about 480 m/s
  const dull = 1 - Math.exp((-TAU * 2600) / rate);
  const soft = 1 - Math.exp((-TAU * muffle) / rate);
  const block = 1 - Math.exp((-TAU * 22) / rate);
  const glide = 1 - Math.exp(-1 / (0.012 * rate));
  const puff = Math.exp(-1 / (0.001 * rate));
  const rise = 1 - Math.exp(-1 / (0.00012 * rate));
  const click = Math.exp(-1 / (0.0009 * rate));
  let phase = 0, next = 0, valve = 0;
  let speed = 0, pull = 0;
  let pressure = 0, push = 0, tap = 0, back = 0, out = 0, rumble = 0, at = 0;

  return function fill(target, rpm, load) {
    for (let i = 0; i < target.length; i++) {
      speed += (rpm - speed) * glide;
      pull += (load - pull) * glide;
      const share = Math.min(1.1, speed / redline);
      phase += speed / 120 / rate;
      if (phase >= 1) {
        phase -= 1;
        next = valve = 0;
      }
      const shut = Math.max(0, 1 - pull * 4); // overrun: weak, uneven burning
      if (next < firings.length && phase >= firings[next]) {
        next += 1;
        const rough = 0.1 + shut * (0.25 + 0.5 * share);
        const pop = shut > 0.6 && share > 0.4 && noise() > 1 - pops * 2 ? 2.2 : 0;
        pressure += (0.42 + 0.58 * pull) * (1 + noise() * rough) + pop;
      }
      if (valve < 4 && phase >= valve * 0.25 + 0.09) {
        valve += 1;
        tap = 0.6 + 0.4 * Math.abs(noise());
      }
      pressure *= puff;
      tap *= click;
      push += (pressure - push) * rise;
      const hiss = noise();
      const kick = push * (1 + hiss * bite);
      // the pipe: what left comes back upside down and duller
      back += (echo[at] - back) * dull;
      const inPipe = kick - back * 0.62;
      echo[at] = inPipe;
      at = (at + 1) % echo.length;
      let sound = inPipe * 0.55;
      for (const [ring, gain] of rings) sound += ring(inPipe) * gain;
      const gulp = Math.max(0, Math.sin(TAU * phase * firings.length));
      sound += airbox(hiss * gulp) * pull * (0.25 + share) * 0.9;
      out += (Math.tanh(sound * (1 + 0.5 * pull)) - out) * soft;
      rumble += (out - rumble) * block;
      const machine = tick(hiss * tap) * rattle * (0.5 + share) + Math.sin(TAU * phase * whine[0]) * whine[1] * share;
      target[i] = Math.tanh(((out - rumble) * (0.75 + 0.25 * pull) + machine) * 1.3) * level * (1.25 - 0.25 * share);
    }
  };
}

if (globalThis.registerProcessor) {
  registerProcessor('engine-voice', class extends AudioWorkletProcessor {
    static get parameterDescriptors() {
      return [{ name: 'rpm', defaultValue: 0, automationRate: 'k-rate' }, { name: 'load', defaultValue: 0, automationRate: 'k-rate' }];
    }

    constructor({ processorOptions }) {
      super();
      this.fill = createEngineVoice(processorOptions, sampleRate);
      this.port.onmessage = ({ data }) => { this.fill = createEngineVoice(data, sampleRate); };
    }

    process(inputs, [[channel]], { rpm, load }) {
      this.fill(channel, rpm[0], load[0]);
      return true;
    }
  });
}
