// The road's cross section: crossfall, shoulder, ditch and verge, plus which stretches are concrete and how bumpy it is.
// One row per stored road point; heights are straight lines between rows and between columns, exactly as drawn.
import { LAND, PROFILE, SURFACE } from './config.js';
import { clamp, hash, lerp, noise, smoothstep } from './noise.js';

const { half, ditch } = PROFILE;
export const PAVED = 3.5;
const SHOULDER = 5;
const VERGE = ditch.to + ditch.lip;
// Columns from the centre out. The mesh, the heights and the tests all use these.
export const COLUMNS = [0, 1.75, PAVED, SHOULDER, ditch.from, ditch.from + ditch.wall, ditch.to - ditch.wall, ditch.to, VERGE, 7, half];
const IN_DITCH = COLUMNS.map((c) => (c > ditch.from && c < ditch.to ? 1 : 0));

export function createProfile(line, naturalHeight) {
  const { count, X, Y, Z, YAW, BEND } = line;
  const bank = new Float32Array(count);
  const above = [new Float32Array(count), new Float32Array(count)]; // how far the hillside is above the road: left, right
  const raw = [new Float32Array(count), new Float32Array(count)];
  for (let i = 0; i < count; i++) {
    for (const side of [0, 1]) {
      const o = side ? 14 : -14;
      raw[side][i] = naturalHeight(X[i] - Math.cos(YAW[i]) * o, Z[i] + Math.sin(YAW[i]) * o) - Y[i];
    }
  }
  const average = (values, i, reach) => {
    let sum = 0;
    for (let k = -reach; k <= reach; k++) sum += values[clamp(i + k, 0, count - 1)];
    return sum / (2 * reach + 1);
  };
  for (let i = 0; i < count; i++) {
    bank[i] = clamp(average(BEND, i, 8) * PROFILE.bankPerBend, -PROFILE.maxBank, PROFILE.maxBank);
    for (const side of [0, 1]) above[side][i] = average(raw[side], i, 6);
  }
  const ditchAt = (i, side) => smoothstep(0.6, 2, above[side][i]);

  // Height of a column above the centre line's height. `side` is -1 left, 1 right.
  function columnHeight(i, c, side) {
    const o = COLUMNS[c];
    const crown = PROFILE.crown * (1 - Math.abs(bank[i]) / PROFILE.maxBank);
    const paved = (at) => bank[i] * at * side - crown * at;
    if (o <= PAVED) return paved(o);
    const lip = paved(PAVED) - PROFILE.shoulderFall * (o - PAVED);
    if (o <= SHOULDER) return lip;
    const s = side < 0 ? 0 : 1;
    const k = ditchAt(i, s);
    const out = clamp((o - VERGE) / (half - VERGE), 0, 1);
    const cut = smoothstep(0.8, 4, above[s][i]) * PROFILE.cutRise * out * (0.55 + 0.45 * out);
    const fallen = (o - SHOULDER) / (half - SHOULDER);
    const drop = smoothstep(0.3, 3, -above[s][i]) * PROFILE.fillDrop * fallen * fallen;
    return lip + cut - drop - (IN_DITCH[c] ? ditch.depth * k : 0);
  }

  // Height above the centre line at any offset inside the strip, `t` of the way from row i to the next.
  function heightAt(i, t, offset) {
    const side = offset < 0 ? -1 : 1;
    const o = Math.min(Math.abs(offset), half);
    let c = 1;
    while (c < COLUMNS.length - 1 && COLUMNS[c] < o) c++;
    const u = (o - COLUMNS[c - 1]) / (COLUMNS[c] - COLUMNS[c - 1]);
    const j = Math.min(i + 1, count - 1);
    return lerp(lerp(columnHeight(i, c - 1, side), columnHeight(i, c, side), u), lerp(columnHeight(j, c - 1, side), columnHeight(j, c, side), u), t);
  }

  return { columnHeight, heightAt, ditchAt, bank };
}

// Concrete stretches as [from, to] pairs, in metres from the start and in whole slabs.
const slabs = ([lo, hi], n) => Math.round(lerp(lo, hi, hash(n, 77)) / SURFACE.slab) * SURFACE.slab;
export const CONCRETE = [];
for (let s = -600 + slabs(SURFACE.sections, 0), n = 1; s < 10600; n++) {
  const end = s + slabs(SURFACE.concrete, n);
  CONCRETE.push([s, end]);
  s = end + slabs(SURFACE.sections, n + 1000);
}
export const isConcrete = (s) => CONCRETE.some(([a, b]) => s >= a && s < b);

// How far the surface is above or below its drawn height, in metres: at most 2 cm, and smooth. For suspension only.
export function bump(s, offset) {
  const fadeOut = 1 - smoothstep(PAVED - 0.3, PAVED + 1.5, Math.abs(offset));
  if (!Number.isFinite(s) || !(fadeOut > 0)) return 0;
  const waves = noise(s / 7.3, offset / 2.5) * 0.008 + noise(s / 2.1 + 40, offset / 1.2) * 0.003;
  const toJoint = Math.abs(s / SURFACE.slab - Math.round(s / SURFACE.slab)) * SURFACE.slab;
  const joint = isConcrete(s - 0.5) || isConcrete(s + 0.5) ? -0.006 * (1 - smoothstep(0, 0.45, toJoint)) : 0;
  return (waves + joint) * fadeOut;
}
