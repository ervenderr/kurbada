// What drivers know about the road: how fast each kind can take it, how far they can see along it, and what is in view.
import { KINDS } from './config.js';

const STEP = 4; // metres between stored values
const LOOK = { step: 10, max: 420, off: 8, rise: 1.1 }; // sight ends where the road strays this far from a straight line
const SIGHT_STEP = 3; // metres between looks at the ground along a line of sight
const SMOOTH = 5; // stored values either side for the slope

export function createGuide(road) {
  const { from, to } = road;
  const n = Math.ceil((to - from) / STEP) + 1;
  const p = {};
  const bend = new Float32Array(n);
  const height = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    road.at(from + i * STEP, p);
    bend[i] = Math.abs(p.curvature);
    height[i] = p.y;
  }
  const slope = Float32Array.from(height, (_, i) => {
    const [a, b] = [Math.max(0, i - SMOOTH), Math.min(n - 1, i + SMOOTH)];
    return (height[b] - height[a]) / ((b - a) * STEP);
  });

  // Speed through bends, slowed early enough to brake comfortably. One list for each direction.
  const speeds = {};
  for (const [kind, { side, brake }] of Object.entries(KINDS)) {
    const forwards = Float32Array.from(bend, (k) => Math.min(40, Math.sqrt(side / Math.max(k, 1e-4))));
    const back = forwards.slice();
    for (let i = n - 2; i >= 0; i--) forwards[i] = Math.min(forwards[i], Math.sqrt(forwards[i + 1] ** 2 + 2 * brake * 0.7 * STEP));
    for (let i = 1; i < n; i++) back[i] = Math.min(back[i], Math.sqrt(back[i - 1] ** 2 + 2 * brake * 0.7 * STEP));
    speeds[kind] = { 1: forwards, [-1]: back };
  }
  const index = (s) => Math.max(0, Math.min(n - 1, Math.round((s - from) / STEP)));

  const m = Math.ceil((to - from) / LOOK.step) + 1;
  const points = Array.from({ length: m }, (_, i) => { const q = road.at(from + i * LOOK.step); return [q.x, q.y, q.z]; });
  function seen(i, d) {
    let far = 1;
    for (let j = 2; j <= LOOK.max / LOOK.step; j++) {
      const end = points[i + d * j];
      if (!end) return LOOK.max; // the road ends: nothing comes from there
      const [ax, ay, az] = points[i];
      const [dx, dy, dz] = [end[0] - ax, end[1] - ay, end[2] - az];
      const flat = dx * dx + dz * dz;
      for (let k = 1; k < j; k++) {
        const [x, y, z] = points[i + d * k];
        const t = ((x - ax) * dx + (z - az) * dz) / flat;
        const off = Math.abs((x - ax) * dz - (z - az) * dx) / Math.sqrt(flat);
        if (off > LOOK.off || y - (ay + dy * t) > LOOK.rise) return far * LOOK.step;
      }
      far = j;
    }
    return LOOK.max;
  }
  const sights = { 1: points.map((_, i) => seen(i, 1)), [-1]: points.map((_, i) => seen(i, -1)) };

  return {
    // Metres of road in clear view from `s`, looking the way `dir` goes.
    sight: (s, dir) => sights[dir][Math.max(0, Math.min(m - 1, Math.round((s - from) / LOOK.step)))],
    bendSpeed: (kind, s, dir) => speeds[kind][dir][index(s)],
    // 1 on the flat, less on slopes.
    slopeFactor(kind, s, dir) {
      const g = slope[index(s)] * dir;
      return 1 / (1 + (g > 0 ? KINDS[kind].climb * g : -KINDS[kind].descend * g));
    },
    bend: (s) => bend[index(s)],
    slope: (s) => slope[index(s)],
    // Whether bare ground leaves a clear line between two points { x, y, z } in the air.
    inView(a, b) {
      const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
      const steps = Math.ceil(Math.hypot(dx, dz) / SIGHT_STEP);
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        if (road.groundHeight(a.x + dx * t, a.z + dz * t) > a.y + dy * t) return false;
      }
      return true;
    },
  };
}
