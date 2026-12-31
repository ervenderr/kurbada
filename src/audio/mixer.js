// The audio graph. Works on a live AudioContext or an OfflineAudioContext, which is how it is checked without ears.
import { AMBIENCE, MIX, SOUNDS } from './config.js';
import { impulse } from './samples.js';
import { place } from './space.js';
import { createVoices } from './voices.js';

export function createMixer(context, samples) {
  const buffers = new Map(Object.entries(samples).map(([name, { channels, rate }]) => {
    const buffer = context.createBuffer(channels.length, channels[0].length, rate);
    channels.forEach((data, i) => buffer.copyToChannel(data, i));
    return [name, buffer];
  }));
  const gain = (value, to) => {
    const node = context.createGain();
    node.gain.value = value;
    node.connect(to);
    return node;
  };

  // Everything → compressor → soft clip → volume. The soft clip cannot output more than ±0.96, whatever goes in.
  const volume = gain(MIX.volume, context.destination);
  const clip = context.createWaveShaper();
  clip.curve = Float32Array.from({ length: 2049 }, (_, i) => 0.96 * Math.tanh(((i - 1024) / 1024) * 2) / Math.tanh(2));
  clip.connect(volume);
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = MIX.threshold;
  compressor.ratio.value = MIX.ratio;
  compressor.attack.value = 0.002;
  compressor.release.value = 0.16;
  compressor.connect(gain(0.5, clip));
  const echo = context.createConvolver();
  const [left, right] = impulse(context.sampleRate);
  echo.buffer = context.createBuffer(2, left.length, context.sampleRate);
  echo.buffer.copyToChannel(left, 0);
  echo.buffer.copyToChannel(right, 1);
  echo.connect(gain(MIX.echo, compressor));

  const voices = createVoices(MIX.voices);
  const ears = { x: 0, y: 0, z: 0, rightX: 1, rightZ: 0 };

  function chain(level, pan, cutoff) {
    const filter = context.createBiquadFilter();
    filter.frequency.value = cutoff;
    const out = context.createGain();
    out.gain.value = level;
    const panner = context.createStereoPanner();
    panner.pan.value = pan;
    filter.connect(out).connect(panner).connect(compressor);
    return { filter, out, panner };
  }

  return {
    context,
    ears,
    voices,
    setVolume: (value) => volume.gain.setTargetAtTime(value, context.currentTime, 0.02),

    // A one-shot. Without `at` it plays at the listener.
    play(name, { at = ears, gain: level = 1, rate = 1, sample = name, delay = 0 } = {}) {
      const { gain: base, near, priority } = SOUNDS[name];
      const spot = place(ears, at, near);
      if (spot.distance > MIX.range || base * level * spot.gain < 0.002) return;
      const buffer = buffers.get(sample);
      const start = context.currentTime + spot.delay + delay;
      const source = context.createBufferSource();
      const { filter, out, panner } = chain(base * level * spot.gain, spot.pan, spot.cutoff);
      const until = start + buffer.duration / rate;
      const stop = () => {
        out.gain.setTargetAtTime(0, context.currentTime, 0.008);
        source.stop(context.currentTime + 0.05);
      };
      source.buffer = buffer;
      source.playbackRate.value = rate;
      source.connect(filter);
      const send = context.createGain();
      send.gain.value = spot.wet;
      out.connect(send).connect(echo);
      source.onended = () => [source, filter, out, panner, send].forEach((node) => node.disconnect());
      source.start(start);
      if (!voices.add({ priority, until, stop }, context.currentTime)) source.stop();
    },

    // A continuous sound that starts silent. `set` skips values that barely changed.
    loop(name) {
      const { filter, out, panner } = chain(0, 0, 20000);
      let source = null;
      const last = {};
      const glide = (key, param, value) => {
        if (Math.abs(value - (last[key] ?? 0)) <= Math.abs(value) * 0.005) return;
        last[key] = value;
        param.setTargetAtTime(value, context.currentTime, MIX.smooth);
      };
      const use = (sample) => {
        source?.stop();
        source?.disconnect();
        source = context.createBufferSource();
        source.buffer = buffers.get(sample);
        source.loop = true;
        source.connect(filter);
        source.start(0, Math.random() * source.buffer.duration);
        last.rate = undefined;
      };
      use(name);
      return {
        use,
        set({ gain: level, rate = 1, pan = 0, cutoff = 20000 }) {
          glide('gain', out.gain, level < 0.0005 ? 0 : level);
          glide('rate', source.playbackRate, rate);
          glide('pan', panner.pan, pan);
          glide('cutoff', filter.frequency, cutoff);
        },
      };
    },

    startAmbience() {
      const source = context.createBufferSource();
      source.buffer = buffers.get('ambience');
      source.loop = true;
      source.connect(gain(AMBIENCE.gain, compressor));
      source.start();
    },
  };
}
