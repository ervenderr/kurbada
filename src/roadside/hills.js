// The forest on the hills past the planted roadside: flat pictures of trees, placed once for the whole map.
import { HILLS } from './config.js';
import { patches, random } from './random.js';

const KINDS = ['narra', 'mango', 'ipil', 'lauan', 'narra', 'mango', 'bamboo', 'coconut'];

// Returns tiles, each a list of { name, x, y, z, width, height, tint }.
export function hillForest(route) {
  const { grid } = route;
  const rnd = random(4242);
  const [width, depth] = [(grid.cols - 1) * grid.dx, (grid.rows - 1) * grid.dz];
  // Squares of land near enough to the road to be worth planting, found by walking along it.
  const size = 50;
  const across = Math.ceil(width / size);
  const down = Math.ceil(depth / size);
  const away = new Float32Array(across * down).fill(Infinity);
  const p = {};
  const reach = Math.ceil(HILLS.to / size);
  for (let s = 0; s < route.length; s += size) {
    route.at(s, p);
    const [ci, cj] = [Math.floor((p.x - grid.x) / size), Math.floor((p.z - grid.z) / size)];
    for (let j = Math.max(0, cj - reach); j < Math.min(down, cj + reach); j++) {
      for (let i = Math.max(0, ci - reach); i < Math.min(across, ci + reach); i++) {
        const d = Math.hypot(grid.x + (i + 0.5) * size - p.x, grid.z + (j + 0.5) * size - p.z);
        if (d < away[j * across + i]) away[j * across + i] = d;
      }
    }
  }
  const tiles = new Map();
  for (let j = 0; j < down; j++) {
    for (let i = 0; i < across; i++) {
      const far = away[j * across + i];
      if (far > HILLS.to) continue;
      const gap = far < HILLS.dense ? HILLS.denseGap : HILLS.farGap;
      const n = Math.round(size / gap);
      for (let k = 0; k < n * n; k++) {
        const x = grid.x + (i + ((k % n) + rnd()) / n) * size;
        const z = grid.z + (j + (Math.floor(k / n) + rnd()) / n) * size;
        const wood = patches(x, z, 95) * 0.65 + patches(x, z, 33) * 0.35;
        const roll = rnd();
        if (wood < (gap === HILLS.farGap ? 0.27 : 0.3) || (far < HILLS.from + size && route.project(x, z, undefined, HILLS.from))) continue;
        const group = gap === HILLS.farGap;
        const name = group ? 'grove' : KINDS[Math.floor(roll * KINDS.length)];
        const scale = (group ? 1.25 : 1.3) * rnd.range(0.75, 1.2);
        const y = route.groundHeight(x, z) - 3.2 * scale; // trunks are hidden by the canopy in front
        const key = `${Math.floor(x / HILLS.tile)},${Math.floor(z / HILLS.tile)}`;
        if (!tiles.has(key)) tiles.set(key, []);
        tiles.get(key).push({ name, x, y, z, width: scale * rnd.range(1, 1.4), height: scale * rnd.range(0.85, 1.25) * (name === 'lauan' ? 0.75 : 1), tint: patches(x, z, 60) * 0.6 + rnd() * 0.4 });
      }
    }
  }
  return [...tiles.values()];
}
