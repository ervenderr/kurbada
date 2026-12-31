// The audio graph. Works on a live AudioContext or an OfflineAudioContext, which is how it is checked without ears.
// Everything that plays on is made once; only one-shots come and go, and their number is limited.
import { MIX, SOUNDS } from './config.js';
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
  const volume = gain(0, context.destination);
  const clip = context.createWaveShaper();
  clip.curve = Float32Array.from({ length: 2049 }, (_, i) => 0.96 * Math.tanh(((i - 1024) / 1024) * 2) / Math.tanh(2));
  clip.connect(volume);
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = MIX.threshold;
  compressor.ratio.value = MIX.ratio;
  compressor.attack.value = 0.002;
  compressor.release.value = 0.16;
  compressor.connect(gain(0.5, clip));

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

  // Moves a parameter smoothly, and only when it really changed.
  function glider() {
    const last = new Map();
    return (param, value) => {
      if (Math.abs(value - (last.get(param) ?? Infinity)) <= Math.abs(value) * 0.005) return;
      last.set(param, value);
      param.setTargetAtTime(value, context.currentTime, MIX.smooth);
    };
  }

  return {
    context,
    ears,
    voices,
    setVolume: (value, time = MIX.fade) => volume.gain.setTargetAtTime(value, context.currentTime, time),

    // A one-shot. Without `at` it plays at the listener.
    play(name, { at = ears, gain: level = 1, rate = 1 } = {}) {
      const { gain: base, near, priority } = SOUNDS[name];
      const spot = place(ears, at, near);
      if (spot.distance > MIX.range || base * level * spot.gain < 0.002) return;
      const buffer = buffers.get(name);
      const start = context.currentTime + spot.delay;
      const source = context.createBufferSource();
      const { filter, out, panner } = chain(base * level * spot.gain, spot.pan, spot.cutoff);
      const stop = () => {
        out.gain.setTargetAtTime(0, context.currentTime, 0.008);
        source.stop(context.currentTime + 0.05);
      };
      source.buffer = buffer;
      source.playbackRate.value = rate;
      source.connect(filter);
      source.onended = () => [source, filter, out, panner].forEach((node) => node.disconnect());
      source.start(start);
      if (!voices.add({ priority, until: start + buffer.duration / rate, stop }, context.currentTime)) source.stop();
    },

    // A continuous sound that starts silent. Switch sample with `use` only while it is silent.
    loop(name) {
      const { filter, out, panner } = chain(0, 0, 20000);
      const glide = glider();
      let source = null;
      const use = (sample) => {
        source?.stop();
        source?.disconnect();
        source = context.createBufferSource();
        source.buffer = buffers.get(sample);
        source.loop = true;
        source.connect(filter);
        source.start(0, Math.random() * source.buffer.duration);
      };
      use(name);
      return {
        use,
        set(level, rate = 1, pan = 0, cutoff = 20000) {
          glide(out.gain, level < 0.0005 ? 0 : level);
          glide(source.playbackRate, rate);
          glide(panner.pan, pan);
          glide(filter.frequency, cutoff);
        },
      };
    },

    // The rider's engine. `choose` swaps the bike.
    async engine(spec) {
      await context.audioWorklet.addModule(new URL('./engine-voice.js', import.meta.url));
      const node = new AudioWorkletNode(context, 'engine-voice', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: spec });
      node.connect(compressor);
      const rpm = node.parameters.get('rpm');
      const load = node.parameters.get('load');
      const road = node.parameters.get('speed');
      const glide = glider();
      return {
        choose: (next) => node.port.postMessage(next),
        set(turns, pull, speed) {
          glide(rpm, turns);
          glide(load, pull);
          glide(road, speed);
        },
      };
    },
  };
}
