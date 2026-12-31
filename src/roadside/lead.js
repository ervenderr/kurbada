// The road drawn before the start and past the finish. It is not part of the ride and `route.at` stops short of it, but it
// is in sight from both ends, so it gets plants as well.
import { CHUNK } from '../config.js';

const NEAR = 60; // rows of the line searched each way for the nearest piece of road

export function leadIn(route) {
  const { line, length } = route;
  const { X, Y, Z, YAW, BEND, first, spacing, count } = line;
  const [start, finish] = [-first * spacing, (count - 1 - first) * spacing];
  const row = (s) => Math.max(0, Math.min(count - 1.001, first + s / spacing));
  let here = 0; // what is asked about is near what was placed last

  function at(s, out = {}) {
    const f = row(s);
    const i = Math.floor(f);
    const t = f - i;
    for (const [name, column] of [['x', X], ['y', Y], ['z', Z], ['yaw', YAW], ['curvature', BEND]]) out[name] = column[i] + (column[i + 1] - column[i]) * t;
    here = Math.round(f);
    return out;
  }
  // As far as plants need it: `y` is the centre line's.
  function place(s, offset, out = {}) {
    at(s, out);
    out.x -= Math.cos(out.yaw) * offset;
    out.z += Math.sin(out.yaw) * offset;
    return out;
  }
  const project = (x, z) => line.nearestFrom(here, x, z, NEAR);

  // The stretches built along with a chunk at either end of the ride.
  function pieces({ index, from, to }) {
    const list = [];
    if (from <= 0) for (let s = 0, k = 1; s > start + 1; s -= CHUNK.length, k++) list.push({ index: -k, from: Math.max(start, s - CHUNK.length), to: s });
    if (to >= length) for (let s = length, k = 1; s < finish - 1; s += CHUNK.length, k++) list.push({ index: index + k, from: s, to: Math.min(finish, s + CHUNK.length) });
    return list;
  }
  return { route: { ...route, at, place, project }, pieces };
}
