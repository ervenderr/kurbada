// ?bench rides 40 s by itself and reports frame times. ?bench=full rides the whole road and also reports memory.
// Options: &from=<metres>, &speed=<km/h>. Resolution is locked, so it cannot hide a slowdown.
import { BENCH } from './config.js';
import { createAutopilot } from './core/autopilot.js';

export const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)];
const round = (v) => Math.round(v * 100) / 100;

export function summarize(frames, work) {
  if (!frames.length) throw new Error('Benchmark recorded no frames');
  const sorted = [...frames].sort((a, b) => a - b);
  const p95 = round(percentile(sorted, 0.95));
  const missed = frames.filter((ms) => ms > BENCH.missedMs).length;
  return {
    frames: frames.length,
    medianMs: round(percentile(sorted, 0.5)),
    p95Ms: p95,
    worstMs: round(sorted.at(-1)),
    missedFrames: missed,
    hitches: frames.filter((ms) => ms > BENCH.hitchMs).length,
    cpuP95Ms: round(percentile([...work].sort((a, b) => a - b), 0.95)),
    pass: p95 <= BENCH.p95LimitMs && missed / frames.length < BENCH.missedLimit,
  };
}

export function createBenchmark(ctx, renderer, query) {
  const full = query.get('bench') === 'full';
  const drive = createAutopilot({ route: ctx.route, traffic: ctx.traffic, cruise: Number(query.get('speed') ?? 50) / 3.6 });
  const from = Number(query.get('from') ?? (full ? 15 : 3000));
  const frames = [];
  const work = [];
  const slow = []; // where the hitches were
  const memory = []; // once per km
  let elapsed = 0;
  let calls = 0;
  let triangles = 0;
  let falls = 0;
  let result = null;
  ctx.events.on('fall', () => falls++);

  return {
    from,
    applyInput: () => drive(ctx.bike, ctx.input),
    // Returns the summary once, when the run ends.
    record(frameMs, workMs) {
      if (result) return null;
      elapsed += frameMs / 1000;
      if (elapsed < BENCH.warmup) return null;
      frames.push(frameMs);
      work.push(workMs);
      if (frameMs > BENCH.missedMs) slow.push({ s: Math.round(ctx.bike.s), ms: round(frameMs), cpu: round(workMs) });
      calls = Math.max(calls, renderer.info.render.calls);
      triangles = Math.max(triangles, renderer.info.render.triangles);
      if (ctx.bike.s > (memory.length + 1) * 1000 + from) {
        memory.push({ km: Math.round(ctx.bike.s / 100) / 10, heapMb: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6), geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures });
      }
      const over = full ? ctx.bike.s > ctx.route.length - 100 : elapsed > BENCH.warmup + BENCH.seconds;
      if (!over) return null;
      result = { ...summarize(frames, work), seconds: round(elapsed), endedAt: Math.round(ctx.bike.s), falls, maxDrawCalls: calls, maxTriangles: triangles, slow: slow.slice(0, 20), memory, size: `${BENCH.width}x${BENCH.height}` };
      return result;
    },
  };
}
