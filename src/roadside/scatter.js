// Chooses the plants for one chunk of road. Pure numbers, repeatable, and never on any road or in a building.
import { CLEAR, SLOT, TREE } from './config.js';
import { PLANTS } from './plants.js';
import { sightSetback } from './plan.js';
import { patches, random } from './random.js';

// The ground's rise per metre towards +X and +Z in one number, 0..254 each. Low plants are sheared by it.
const SLOPE_MAX = 2;
const step = (g) => Math.round((Math.max(-SLOPE_MAX, Math.min(SLOPE_MAX, g)) / SLOPE_MAX + 1) * 127);
export const packSlope = (gx, gz) => step(gx) * 256 + step(gz);
export const FLAT = packSlope(0, 0);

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

// Yields now and then. Returns { slots, plants, list }, where list holds { name, x, y, z, scale, high, yaw, tint, slope }.
export function* scatter(route, plan, { index, from, to }) {
  const rnd = random(index * 7919 + 13);
  const p = {};
  const list = [];
  const kinds = {};
  const settled = (s) => plan.villages.some((v) => s > v.from - 25 && s < v.to + 25);

  function put(name, s, offset, { scale = 1, high = scale, yaw = rnd.range(0, 6.283), radius = PLANTS[name].radius * scale, sink = 0 } = {}) {
    route.place(s, offset, p);
    const { x, z } = p;
    const nearest = route.project(x, z, undefined, 80);
    if (!nearest || Math.abs(nearest.offset) < CLEAR + PLANTS[name].foot * scale) return false;
    if (Math.abs(nearest.offset) < Math.abs(offset) - 3 && nearest.s < s) return false; // the other leg of a bend plants its own side
    if (!plan.clear(x, z, radius)) return false;
    const y = route.groundHeight(x, z);
    let slope = FLAT;
    if (PLANTS[name].reach !== TREE.reach) {
      const [gx, gz] = [(route.groundHeight(x + 0.6, z) - y) / 0.6, (route.groundHeight(x, z + 0.6) - y) / 0.6];
      const give = name === 'fern' || name === 'gabi' ? 0.45 : 1; // single large leaves would look stretched
      slope = packSlope(gx * give, gz * give);
      if (name === 'vines' || name === 'turf') yaw = Math.atan2(-gx, -gz) + rnd.range(-0.5, 0.5); // they grow down the bank
    }
    const plant = { name, slot: Math.max(0, Math.min(Math.ceil((to - from) / SLOT) - 1, Math.floor((s - from) / SLOT))), x, y: y - sink, z, scale, high, yaw, tint: Math.min(1, Math.max(0, patches(x + 900, z, 37) * 0.7 + rnd() * 0.3)), slope };
    list.push(plant);
    (kinds[name] ??= []).push(plant);
    return true;
  }

  let work = 0;
  for (const side of [1, -1]) {
    // The verge and the grass bank behind it.
    for (let s = from; s < to; s += 0.5) {
      const row = plan.at(s);
      const lie = row.sides[side];
      const back = sightSetback(row.curvature, side);
      const village = settled(s) && lie.near > -1.1; // nobody tends a cut bank
      for (const [low, high, chance] of village ? [[5.9, 7.4, 0.7], [7, 9, 0.45], [8, 13, 0.6], [13, 21, 0.6]] : [[5.9, 6.8, 1], [6.2, 7.6, 1], [6.6, 9, 1], [7, 10, 1], [10, 15, 0.95], [15, 25, 0.9]]) {
        if (!rnd.chance(chance)) continue;
        let d = rnd.range(low, high);
        route.place(s, side * d, p);
        const wild = patches(p.x, p.z, 16);
        const verge = d < 7.4;
        const size = (verge ? rnd.range(0.32, 0.62) : rnd.range(0.7, 1.12)) * (d < 6.6 + back ? 0.7 : 1);
        const roll = rnd();
        const shady = lie.fall < -2 || wild > 0.68;
        let name = 'cogonA';
        if (verge && roll < 0.42) name = 'weeds';
        else if (shady && roll < 0.42) name = 'fern';
        else if (shady && roll < 0.52) name = 'gabi';
        else if (wild < 0.36 && roll < 0.35) name = 'plumes';
        else if (roll > 0.62) name = 'cogonB';
        const scale = size * (name === 'fern' && !verge ? 1.5 : 1.12);
        d = Math.max(d, (lie.ditch ? 6.2 : CLEAR) + PLANTS[name].foot * scale + 0.05);
        put(name, s + rnd.range(-0.5, 0.5), side * d, { scale, high: size * (name === 'fern' ? 1.3 : 1), radius: 0.12, sink: 0.05 });
      }
      if (++work % 3 === 0) yield;
    }
    // Bushes along the edge, then trees thinning outwards. Where the land falls away some stretches stay open for the view.
    for (let s = from; s < to; s += 2.4) {
      const row = plan.at(s);
      const lie = row.sides[side];
      const back = sightSetback(row.curvature, side);
      const village = settled(s) && lie.near > -1.1;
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
        put(name, s + rnd.range(-1.2, 1.2), side * d, { scale, high: scale * rnd.range(0.9, 1.15), sink: 0.1 });
      }
      // Creepers hang over banks that rise beside the road.
      if (!village && lie.near < -1.1) {
        for (const d of [rnd.range(7.8, 9.5), rnd.range(9, 12), rnd.range(11, 16)]) if (rnd.chance(0.6)) put('vines', s + rnd.range(-1, 1), side * d, { scale: rnd.range(0.7, 1.25), radius: 0.9 });
      }
      yield;
      // Undergrowth on everything not built on.
      for (const [low, high, chance] of [[9 + back, 24, 1], [15, 30, 1], [22, 42, 1], [30, 50, 1], [34, 68, 1], [45, 70, 1], [50, 72, 1]]) {
        if (rnd.chance(village ? chance * 0.25 : chance)) put('thicket', s + rnd.range(-1.2, 1.2), side * rnd.range(low, high), { scale: rnd.range(0.9, 1.6), high: rnd.range(0.7, 1.35), sink: 0.05 });
        yield;
      }
    }
  }

  // Short grass over the bare soil of the banks. Last, so it does not change what grows there.
  for (const side of [1, -1]) {
    for (let s = from; s < to; s += 0.65) {
      if (settled(s) && plan.at(s).sides[side].near > -1.1) continue;
      put('turf', s, side * rnd.range(8.2, 25), { scale: rnd.range(0.85, 1.25), high: 1, sink: 0.02 });
      if (++work % 4 === 0) yield;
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
      shape.set([o.scale, o.high, o.tint, o.slope], i * 4);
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
