// Builds the world in 250 m chunks ahead of the bike and removes them behind it, a little per frame.
import * as THREE from 'three';
import { CHUNK } from '../config.js';

// A layer is { name, *build(chunk) } and its generator returns { object, setNear?(on), dispose?() }.
// `yield` often inside build: work stops there when the frame's time is used up.
// chunk is { index, from, to } in metres along the road.
export function createStreamer({ scene, route }) {
  const layers = [];
  const chunks = new Map(); // index -> { chunk, parts: Map(name -> part) }
  const count = Math.ceil(route.length / CHUNK.length);
  let job = null;
  let current = -1;

  function remove(index) {
    for (const part of chunks.get(index).parts.values()) {
      scene.remove(part.object);
      part.dispose?.();
    }
    chunks.delete(index);
    if (job?.entry.chunk.index === index) job = null;
  }

  // Nearest missing piece first.
  function nextJob() {
    for (let d = 0; d <= CHUNK.ahead; d++) {
      for (const index of d && d <= CHUNK.behind ? [current + d, current - d] : [current + d]) {
        if (index < 0 || index >= count) continue;
        if (!chunks.has(index)) chunks.set(index, { chunk: { index, from: index * CHUNK.length, to: Math.min(route.length, (index + 1) * CHUNK.length) }, parts: new Map() });
        const entry = chunks.get(index);
        const layer = layers.find((l) => !entry.parts.has(l.name));
        if (layer) return { entry, layer, steps: layer.build(entry.chunk) };
      }
    }
    return null;
  }

  const setNear = (index, part) => part.setNear?.(Math.abs(index - current) <= CHUNK.near);

  function work(until) {
    do {
      job ??= nextJob();
      if (!job) return true;
      const { done, value } = job.steps.next();
      if (!done) continue;
      if (!value?.object) throw new Error(`Layer ${job.layer.name} built nothing`);
      job.entry.parts.set(job.layer.name, value);
      value.object.traverse?.((o) => { if (o !== value.object) o.updateMatrixWorld(); });
      scene.add(value.object);
      setNear(job.entry.chunk.index, value);
      job = null;
    } while (performance.now() < until);
    return false;
  }

  return {
    chunks,
    add: (layer) => layers.push(layer),
    // Call every frame with the bike's distance along the road.
    update(s) {
      const index = Math.max(0, Math.min(count - 1, Math.floor(s / CHUNK.length)));
      if (index !== current) {
        current = index;
        for (const i of [...chunks.keys()]) if (i < current - CHUNK.behind || i > current + CHUNK.ahead) remove(i);
        for (const [i, { parts }] of chunks) for (const part of parts.values()) setNear(i, part);
      }
      work(performance.now() + CHUNK.budgetMs);
    },
    // Builds everything around `s` at once: loading screens and restarts.
    fill(s) {
      this.update(s);
      while (!work(Infinity));
    },
  };
}
