// The nearest few vehicles, each on its own pair of loops: engine and tyres. A slot keeps its vehicle until another is
// clearly nearer, and goes silent before it changes, so nothing clicks.
import { TRAFFIC } from './config.js';
import { engineFor, startEngine, stepEngine } from './engine.js';
import { doppler, place } from './space.js';

const KEEP = 0.75; // a newcomer must be this much nearer than the vehicle it replaces

export function assign(slots, list, ears) {
  const gap = (v) => Math.hypot(v.position.x - ears.x, v.position.z - ears.z);
  const heard = list.filter((v) => gap(v) < TRAFFIC.range);
  for (const slot of slots) if (!heard.some((v) => v.id === slot.id)) slot.id = null;
  const waiting = heard.filter((v) => !slots.some((slot) => slot.id === v.id)).sort((a, b) => gap(a) - gap(b));
  for (const v of waiting) {
    const free = slots.find((slot) => slot.id === null);
    if (free) {
      free.id = v.id;
      continue;
    }
    const distance = (slot) => gap(heard.find((h) => h.id === slot.id));
    const far = slots.reduce((a, b) => (distance(b) > distance(a) ? b : a));
    if (gap(v) > distance(far) * KEEP) break;
    far.id = v.id;
  }
}

export function createTrafficSound(mixer) {
  const slots = Array.from({ length: TRAFFIC.slots }, () => ({ id: null, playing: null, quiet: 0, spec: null, engine: null, last: 0, tone: mixer.loop('engineSedan'), roll: mixer.loop('roll') }));

  function take(slot, vehicle) {
    slot.playing = vehicle.id;
    slot.spec = engineFor(vehicle.kind);
    slot.engine = startEngine(slot.spec);
    slot.last = null;
    slot.tone.use(slot.spec.sample);
  }

  function sound(slot, v, dt) {
    const spot = place(mixer.ears, v.position, TRAFFIC.near);
    const opening = slot.last === null ? 0 : (spot.distance - slot.last) / dt;
    slot.last = spot.distance;
    const speed = Math.abs(v.speed);
    const gaining = slot.speed === undefined ? 0 : (speed - slot.speed) / dt;
    slot.speed = speed;
    slot.engine = stepEngine(slot.engine, slot.spec, { speed, throttle: Math.max(0, Math.min(1, 0.35 + gaining * 0.4)) }, dt);
    const { rpm, load } = slot.engine;
    const edge = Math.min(1, (TRAFFIC.range - spot.distance) / 25);
    const level = spot.gain * Math.max(0, edge);
    const pitch = doppler(opening);
    slot.tone.set(slot.spec.gain * level * (0.55 + 0.45 * load), (rpm / 2400) * pitch, spot.pan, spot.cutoff);
    slot.roll.set(TRAFFIC.rollGain * level * Math.min(1, speed / TRAFFIC.rollFull) ** 1.5, pitch, spot.pan, spot.cutoff);
  }

  return function update(list, dt) {
    assign(slots, list, mixer.ears);
    for (const slot of slots) {
      if (slot.playing === slot.id && slot.id !== null) {
        sound(slot, list.find((v) => v.id === slot.id), dt);
        continue;
      }
      slot.tone.set(0);
      slot.roll.set(0);
      slot.quiet = slot.playing === null ? TRAFFIC.silent : slot.quiet + dt;
      if (slot.quiet < TRAFFIC.silent) continue;
      slot.quiet = 0;
      slot.playing = null;
      slot.speed = undefined;
      const next = list.find((v) => v.id === slot.id);
      if (next) take(slot, next);
    }
  };
}
