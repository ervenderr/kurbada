// Chooses the plants for one chunk of road. Pure numbers, repeatable, and never on any road or in a building.
import { CLEAR, SLOT } from './config.js';
import { PLANTS } from './plants.js';
import { sightSetback } from './plan.js';
import { patches, random } from './random.js';

const EYE = 1.3; // metres above the road a rider looks from

// Tall plants per zone. Each pick is weighted.
const FOREST = [['narra', 4], ['mango', 4], ['ipil', 3], ['lauan', 2], ['bamboo', 1.2], ['coconut', 1.2], ['banana', 2.5]];
const SETTLED = [['coconut', 4], ['banana', 5], ['mango', 3], ['bougainvillea', 1.5], ['cassava', 3], ['ipil', 1]];
const EDGE = [['banana', 4], ['shrub', 5], ['cassava', 2.5], ['bamboo', 1], ['ipil', 2], ['coconut', 0.8], ['vines', 4]];
const total = (list) => list.reduce((sum, [, w]) => sum + w, 0);
function weighted(rnd, list) {
  let roll = rnd() * total(list);
  for (const [name, w] of list) if ((roll -= w) <= 0) return name;
  return list[0][0];
}
const TALL = { narra: 11, mango: 8.5, ipil: 8, lauan: 17, bamboo: 10, coconut: 12, banana: 4, shrub: 2, cassava: 2.4, thicket: 1.1, bougainvillea: 2.4, vines: 1 };

// Yields now and then. Returns { slots, plants, list }, where list holds { name, x, y, z, scale, high, yaw, tint, tilt }.
export function* scatter(route, plan, { index, from, to }) {
  const rnd = random(index * 7919 + 13);
  const p = {};
  const list = [];
  const kinds = {};
  const settled = (s) => plan.villages.some((v) => s > v.from - 25 && s < v.to + 25);

  function put(name, s, offset, { scale = 1, high = scale, tilt = 0, yaw = rnd.range(0, 6.283), radius = PLANTS[name].radius * scale, sink = 0 } = {}) {
    route.place(s, offset, p);
    const { x, z } = p;
    const nearest = route.project(x, z, undefined, 80);
    if (!nearest || Math.abs(nearest.offset) < CLEAR + Math.min(radius, 2.2)) return false;
    if (Math.abs(nearest.offset) < Math.abs(offset) - 3 && nearest.s < s) return false; // the other leg of a bend plants its own side
    if (!plan.clear(x, z, radius)) return false;
    const plant = { name, slot: Math.max(0, Math.min(Math.ceil((to - from) / SLOT) - 1, Math.floor((s - from) / SLOT))), x, y: route.groundHeight(x, z) - sink, z, scale, high, yaw, tint: Math.min(1, Math.max(0, patches(x + 900, z, 37) * 0.7 + rnd() * 0.3)), tilt };
    list.push(plant);
    (kinds[name] ??= []).push(plant);
    return true;
  }

  // Creepers lie on the slope: tilted by it, facing down it.
  function slope(s, offset) {
    const height = (d) => route.groundHeight(route.place(s, d, p).x, p.z);
    const rise = (height(offset + 1) - height(offset - 1)) / 2; // to the right
    return { tilt: Math.min(1.2, Math.atan(Math.abs(rise))), yaw: route.at(s, p).yaw + (Math.sign(rise) * Math.PI) / 2 };
  }

  let work = 0;
  for (const side of [1, -1]) {
    // The verge and the grass bank behind it.
    for (let s = from; s < to; s += 0.5) {
      const row = plan.at(s);
      const lie = row.sides[side];
      const back = sightSetback(row.curvature, side);
      const village = settled(s);
      for (const [low, high, chance] of village ? [[5.9, 8, 0.3], [8, 13, 0.45], [13, 21, 0.5]] : [[5.9, 7.2, 0.95], [7, 10, 1], [10, 15, 0.95], [15, 25, 0.9]]) {
        if (!rnd.chance(chance)) continue;
        const d = rnd.range(low, high);
        route.place(s, side * d, p);
        const wild = patches(p.x, p.z, 16);
        const verge = d < 7.4;
        const size = (verge ? rnd.range(0.32, 0.62) : rnd.range(0.7, 1.12)) * (d < 6.6 + back ? 0.6 : 1);
        const roll = rnd();
        const shady = lie.fall < -2 || wild > 0.68;
        let name = 'cogonA';
        if (verge && roll < 0.42) name = 'weeds';
        else if (shady && roll < 0.42) name = 'fern';
        else if (shady && roll < 0.52) name = 'gabi';
        else if (wild < 0.36 && roll < 0.35) name = 'plumes';
        else if (roll > 0.62) name = 'cogonB';
        put(name, s + rnd.range(-0.5, 0.5), side * d, { scale: size * (name === 'fern' ? 1.5 : 1.12), high: size * (name === 'fern' ? 1.3 : 1), radius: 0.12 });
      }
      if (++work % 8 === 0) yield;
    }
    // Bushes along the edge, then trees thinning outwards. Where the land falls away some stretches stay open for the view.
    for (let s = from; s < to; s += 2.4) {
      const row = plan.at(s);
      const lie = row.sides[side];
      const back = sightSetback(row.curvature, side);
      const village = settled(s);
      const road = route.at(s, p).y;
      const open = lie.far > 4 && patches(s, side * 500, 110) > 0.42;
      for (const [low, high, chance, only] of [[7.6 + back, 13 + back, village ? 0.16 : 0.42, EDGE], [12 + back, 26, 0.62, null], [22, 44, 0.95, null], [40, 72, 1, null], [40, 72, 0.8, null]]) {
        if (!rnd.chance(chance)) continue;
        const d = rnd.range(low, high);
        const name = weighted(rnd, village && d < 40 ? SETTLED : only ?? FOREST);
        const scale = rnd.range(0.75, 1.25);
        route.place(s, side * d, p);
        if (!village && !only && patches(p.x, p.z, 48) < 0.3) continue; // grassy clearings
        if (open && route.groundHeight(p.x, p.z) + TALL[name] * scale > road + EYE - 0.4) continue;
        const lay = name === 'vines' ? slope(s, side * d) : {};
        put(name, s + rnd.range(-1.2, 1.2), side * d, { scale, high: scale * rnd.range(0.9, 1.15), ...lay, sink: 0.1 });
      }
      // Creepers hang over banks that rise beside the road.
      if (!village && lie.near < -1.1) {
        for (const d of [rnd.range(6.6, 8.5), rnd.range(8.5, 11.5), rnd.range(11, 15)]) if (rnd.chance(0.5)) put('vines', s + rnd.range(-1, 1), side * d, { scale: rnd.range(0.8, 1.3), ...slope(s, side * d), radius: 0.9, sink: 0.15 });
      }
      // Undergrowth on everything not built on.
      for (const [low, high, chance] of [[9 + back, 24, 1], [15, 30, 1], [22, 42, 1], [30, 50, 1], [34, 68, 1], [45, 70, 1], [50, 72, 1]]) {
        if (rnd.chance(village ? chance * 0.25 : chance)) put('thicket', s + rnd.range(-1.2, 1.2), side * rnd.range(low, high), { scale: rnd.range(0.9, 1.6), high: rnd.range(0.7, 1.35), sink: 0.05 });
      }
      yield;
    }
  }

  // Bundled by stretch of road, so the near plants can be gathered a bundle at a time.
  const slots = Array.from({ length: Math.ceil((to - from) / SLOT) }, (_, i) => {
    route.at(from + (i + 0.5) * SLOT, p);
    return { x: p.x, z: p.z, radius: 0, spans: {} };
  });
  yield;
  const plants = {};
  for (const [name, mine] of Object.entries(kinds)) {
    mine.sort((a, b) => a.slot - b.slot);
    yield;
    const place = new Float32Array(mine.length * 4);
    const shape = new Float32Array(mine.length * 4);
    mine.forEach((o, i) => {
      place.set([o.x, o.y, o.z, o.yaw], i * 4);
      shape.set([o.scale, o.high, o.tint, o.tilt], i * 4);
      const slot = slots[o.slot];
      slot.radius = Math.max(slot.radius, Math.hypot(o.x - slot.x, o.z - slot.z));
      const span = (slot.spans[name] ??= [i, i]);
      span[1] = i + 1;
    });
    plants[name] = { place, shape };
    yield;
  }
  return { slots, plants, list };
}
