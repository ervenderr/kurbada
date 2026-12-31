// Decides once, for the whole road, where the built things stand. Pure numbers: no drawing, same result every time.
import { BARRIER, CLEAR, DITCH, KM_START, POLE, SIGHT, VILLAGES } from './config.js';
import { random } from './random.js';

const STEP = 5; // metres between looks at the ground
const SIDES = [1, -1];

const drained = (route, s, side) => route.place(s, side * 5.05).y - route.place(s, side * 5.6).y > 0.06;

// How a side of the road lies every STEP metres: `fall` is how far the ground drops 25 m out (negative when it rises).
function survey(route) {
  const p = {};
  const q = {};
  const rows = [];
  for (let s = 0; s <= route.length; s += STEP) {
    route.at(s, p);
    const row = { s, curvature: p.curvature, sides: {} };
    for (const side of SIDES) {
      const height = (d) => {
        route.place(s, side * d, q);
        return route.groundHeight(q.x, q.z) - p.y;
      };
      // Positive when this side is the outside of the bend: a road curving left has its outside on the right.
      row.sides[side] = { near: -height(11), fall: -height(25), far: -height(45), outside: p.curvature * side, ditch: drained(route, s, side) };
    }
    rows.push(row);
  }
  return rows;
}

// Merges marked rows into stretches, closing short gaps and dropping short pieces.
function stretches(rows, marked, { join, shortest }) {
  const found = [];
  for (const row of rows) {
    if (!marked(row)) continue;
    const last = found.at(-1);
    if (last && row.s - last.to <= join) last.to = row.s;
    else found.push({ from: row.s, to: row.s });
  }
  return found.filter(({ from, to }) => to - from >= shortest);
}

const subtract = (pieces, holes, shortest) => holes.reduce((list, [from, to]) => list.flatMap((b) => {
  if (to <= b.from || from >= b.to) return [b];
  return [{ ...b, to: from }, { ...b, from: to }].filter((piece) => piece.to - piece.from >= shortest);
}), pieces);

// Metres to keep tall things back on the inside of a bend so the rider can see through it.
export function sightSetback(curvature, side) {
  const inside = -curvature * side;
  return inside > 0 ? Math.min(7, (SIGHT * SIGHT * inside) / 8) : 0;
}

export function createPlan(route) {
  const rows = survey(route);
  const at = (s) => rows[Math.max(0, Math.min(rows.length - 1, Math.round(s / STEP)))];
  const solids = []; // circles nothing else may enter: { x, z, r }
  const features = [];
  const free = (x, z, r) => solids.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + r);
  const p = {};

  // Puts a building with its front `front` metres from the centre line, if the ground, the road and the neighbours allow.
  function build(kind, s, side, { w, d, front, drop = 1.6, rise = 0.9, seed = 0, ...more }) {
    if (s < 20 || s > route.length - 20) return null;
    route.place(s, side * (front + d / 2), p);
    const { x, z } = p;
    const yaw = p.yaw + (side * Math.PI) / 2; // facing the road
    const road = route.place(s, side * 5).y; // the shoulder, where a driveway starts
    const r = Math.hypot(w, d) / 2;
    if (!free(x, z, r * 0.85)) return null;
    let low = Infinity;
    let high = -Infinity;
    for (const u of [-0.5, 0, 0.5]) {
      for (const t of [-0.5, 0, 0.5]) {
        const px = x + Math.cos(yaw) * u * w + Math.sin(yaw) * t * d;
        const pz = z - Math.sin(yaw) * u * w + Math.cos(yaw) * t * d;
        const nearest = route.project(px, pz, undefined, 60);
        if (!nearest || Math.abs(nearest.offset) < CLEAR + 0.4 || Math.abs(nearest.s - s) > w + 20) return null;
        const y = route.groundHeight(px, pz);
        low = Math.min(low, y);
        high = Math.max(high, y);
      }
    }
    const floor = Math.max(high, road - 0.6) + 0.12;
    if (floor - road > rise || floor - low > drop) return null;
    const feature = { kind, s, side, x, z, yaw, floor, low, road, ditch: at(s).sides[side].ditch, w, d, front, seed: seed + Math.round(s), ...more };
    features.push(feature);
    solids.push({ x, z, r: r * 0.9 });
    // the yard between the building and the road
    if (front < 14) for (const u of [-0.33, 0, 0.33]) solids.push({ x: x + Math.cos(yaw) * u * w + Math.sin(yaw) * (d / 2 + 1), z: z - Math.sin(yaw) * u * w + Math.cos(yaw) * (d / 2 + 1), r: Math.max(1.2, w / 5) });
    return feature;
  }

  // Villages: the flattest, straightest stretches, kept well apart.
  const cost = (from) => {
    let sum = 0;
    let n = 0;
    for (let s = from; s < from + VILLAGES.length; s += STEP * 2, n++) {
      const row = at(s);
      sum += Math.abs(row.curvature) * 60 + SIDES.reduce((t, side) => t + Math.min(3, Math.abs(row.sides[side].near)) + Math.min(6, Math.abs(row.sides[side].fall)) * 0.4, 0);
    }
    return sum / n;
  };
  const candidates = [];
  for (let s = VILLAGES.firstAfter; s < route.length - VILLAGES.length - 150; s += 30) candidates.push({ from: s, cost: cost(s) });
  candidates.sort((a, b) => a.cost - b.cost);
  const villages = [];
  for (const { from } of candidates) {
    if (villages.length < VILLAGES.count && villages.every((v) => Math.abs(v.from - from) > VILLAGES.apart)) villages.push({ from, to: from + VILLAGES.length });
  }
  villages.sort((a, b) => a.from - b.from);

  villages.forEach((village, v) => {
    const rnd = random(900 + v);
    let shops = v * 3;
    build('shed', village.from + 12, 1, { w: 4.2, d: 2, front: 6.4, drop: 2.4, sign: v });
    for (const side of SIDES) {
      let s = village.from + (side > 0 ? 26 : 8);
      while (s < village.to) {
        const roll = rnd();
        const spot = { front: rnd.range(6.6, 9.5), seed: v * 100 };
        let made;
        if (roll < 0.36) made = build('store', s, side, { ...spot, front: rnd.range(6.5, 7.2), w: rnd.range(4, 5.5), d: 3.4, drop: 3.2, sign: shops });
        else if (roll < 0.84) made = build('house', s, side, { ...spot, w: rnd.range(6, 9), d: rnd.range(5, 6.5), drop: 4 });
        else made = build('cottage', s, side, { ...spot, w: 4.4, d: 3.8, drop: 4 });
        if (made?.kind === 'store') shops++;
        s += made ? made.w / 2 + rnd.range(8, 22) : 7;
        if (made && rnd.chance(0.4)) build('house', made.s + rnd.range(-3, 3), side, { w: rnd.range(6, 8), d: 5, front: made.front + made.d + rnd.range(3, 7), drop: 4.5, rise: 2.4, seed: 7 });
      }
    }
  });

  // Out on the ridge: cafes and view decks where the land falls away, and lone stores and huts between villages.
  const rnd = random(77);
  const quiet = (s) => villages.every((v) => s < v.from - 90 || s > v.to + 90);
  let lastCafe = -Infinity;
  let cafes = 0;
  let huts = 0;
  for (const row of rows) {
    if (!quiet(row.s) || Math.abs(row.curvature) > 1 / 70) continue;
    const side = SIDES.find((one) => row.sides[one].far > 5 && row.sides[one].near < 1.2);
    if (side && row.s - lastCafe > 900 && row.s > 420 && build('cafe', row.s, side, { w: 13, d: 7.5, front: 8.6, drop: 6.5, rise: 0.4, sign: cafes })) {
      lastCafe = row.s;
      cafes++;
    } else if (rnd.chance(0.014)) {
      const one = rnd.pick(SIDES);
      const kind = rnd.pick(['stall', 'store', 'cottage', 'stall', 'shop']);
      if (features.every((f) => Math.abs(f.s - row.s) > 45) && build(kind, row.s, one, { w: kind === 'cottage' ? 4.4 : 4, d: kind === 'stall' ? 2.4 : 3.6, front: 6.8, drop: 4, sign: 20 + huts })) huts++;
    }
  }
  features.sort((a, b) => a.s - b.s);

  // Rails on the outside of drops, open in front of buildings.
  const barriers = SIDES.flatMap((side) => {
    const needs = ({ sides: { [side]: here } }) => here.fall > BARRIER.sheer || (here.fall > BARRIER.fall && here.outside > BARRIER.bend);
    const holes = features.filter((f) => f.side === side && f.front < 14).map((f) => [f.s - f.w / 2 - 3, f.s + f.w / 2 + 3]);
    return subtract(stretches(rows, needs, BARRIER), holes, BARRIER.shortest).flatMap(({ from, to }) => {
      // concrete round the tight bends, steel in between
      const bends = stretches(rows.filter(({ s }) => s >= from && s <= to), (row) => row.sides[side].outside > BARRIER.tight, { join: 45, shortest: 0 })
        .map((b) => ({ from: b.from - BARRIER.lead, to: b.to + BARRIER.lead, kind: 'concrete' }))
        .map((b) => ({ ...b, from: b.from - from < 12 ? from : b.from, to: to - b.to < 12 ? to : b.to })); // no stubs of steel
      const steel = subtract([{ from, to, kind: 'rail' }], bends.map((b) => [b.from, b.to]), 0);
      return [...bends, ...steel].filter((b) => b.to - b.from > 1).map((b) => ({ ...b, to: Math.min(route.length, b.to), side, offset: side * (BARRIER.offset - BARRIER.face[b.kind]) }));
    });
  }).sort((a, b) => a.from - b.from);

  // Posts and signs: { kind, s, side, offset, x, z, yaw }. `yaw` is where the face looks.
  const posts = [];
  function post(kind, s, side, offset, looks, more = {}) {
    if (s < 2 || s > route.length - 2) return;
    if (drained(route, s, side)) offset = Math.max(offset, DITCH + 0.35);
    route.place(s, side * offset, p);
    const { x, z } = p;
    const nearest = route.project(x, z, undefined, 60);
    if (!nearest || Math.abs(nearest.offset) < BARRIER.offset - 0.4) return;
    if (!free(x, z, 0.3)) return;
    const behind = barriers.some((b) => b.side === side && s > b.from - 6 && s < b.to + 6); // looks over the rail in front of it
    posts.push({ kind, s, side, offset, x, z, yaw: p.yaw + looks, lift: behind ? 0.6 : 0, ...more });
  }
  // Banners span two poles, so they need nearly level ground: tried a little further out of the village each time.
  function tarp(s, side, looks, sign) {
    for (let k = 0; k < 8; k++) {
      const t = s - side * k * 6;
      const y = [6.4, 8.3, 10.2].map((d) => route.groundHeight(route.place(t, side * d, p).x, p.z));
      if (Math.max(...y) - Math.min(...y) > 1.1) continue;
      const before = posts.length;
      post('tarp', t, side, 8.3, looks, { sign });
      if (posts.length > before) return;
    }
  }
  const BACK = Math.PI; // facing riders going towards the finish
  const bends = [];
  for (const row of rows) {
    const k = Math.abs(row.curvature);
    if (k < 1 / 75) continue;
    const last = bends.at(-1);
    const left = row.curvature > 0;
    if (last && last.left === left && row.s - last.to <= 12) Object.assign(last, { to: row.s, k: Math.max(last.k, k) });
    else bends.push({ from: row.s, to: row.s, k, left });
  }
  for (const { from, to, k, left } of bends) {
    if (k < 1 / 62) continue;
    const side = left ? 1 : -1; // the outside
    for (let s = from - 4; s <= to + 4; s += k > 1 / 35 ? 7 : 10) post('chevron', s, side, 5.95, side > 0 ? BACK * 0.93 : BACK * 1.07, { left });
    if (k < 1 / 48) continue;
    post('warning', from - 55, 1, 6.1, BACK, { sign: left ? 'bendLeft' : 'bendRight' });
    post('warning', to + 55, -1, 6.1, 0, { sign: left ? 'bendRight' : 'bendLeft' });
  }
  for (let s = 700; s < route.length - 300; s += 1700) {
    const down = route.at(s + 60).grade < 0;
    post('warning', s, 1, 6.1, BACK, { sign: down ? 'steepDown' : 'winding' });
    post('limit', s + 380, 1, 6.1, BACK);
  }
  for (const v of villages) {
    post('warning', v.from - 45, 1, 6.1, BACK, { sign: 'children' });
    tarp(v.from - 22, 1, BACK, villages.indexOf(v));
    tarp(v.to + 16, -1, 0, villages.indexOf(v) + 5);
  }
  for (let km = 1; km * 1000 < route.length; km++) post('km', km * 1000, 1, 5.75, BACK / 2 + BACK / 4, { number: KM_START + km - 1, index: km - 1 });
  for (const o of posts) solids.push({ x: o.x, z: o.z, r: 0.4 });

  // Power poles down one side, changing side now and then as real lines do.
  const poles = [];
  for (let s = 18; s < route.length; s += POLE.gap) {
    const side = Math.floor(s / 1400) % 2 ? 1 : -1;
    for (const nudge of [0, 5, -5, 10, -10, 15]) {
      route.place(s + nudge, side * POLE.offset, p);
      const { x, z, yaw } = p;
      const nearest = route.project(x, z, undefined, 60);
      if (s + nudge > route.length || Math.abs(nearest.offset) < POLE.offset - 0.4 || !free(x, z, 0.35)) continue;
      poles.push({ s: s + nudge, side, x, z, y: route.groundHeight(x, z), yaw });
      solids.push({ x, z, r: 0.5 });
      break;
    }
  }

  // Where plants may stand, looked up often, so kept in squares.
  const squares = new Map();
  for (const o of solids) {
    for (let a = Math.floor((o.x - o.r - 4) / 20); a <= Math.floor((o.x + o.r + 4) / 20); a++) {
      for (let b = Math.floor((o.z - o.r - 4) / 20); b <= Math.floor((o.z + o.r + 4) / 20); b++) {
        const key = a * 100003 + b;
        if (!squares.has(key)) squares.set(key, []);
        squares.get(key).push(o);
      }
    }
  }
  const clear = (x, z, r) => (squares.get(Math.floor(x / 20) * 100003 + Math.floor(z / 20)) ?? []).every((o) => Math.hypot(o.x - x, o.z - z) > o.r + Math.min(r, 4));

  return { rows, at, features, villages, barriers, posts, poles, clear };
}
