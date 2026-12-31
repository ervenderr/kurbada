// Houses, stores, huts, cafes and sheds. Each stands in its own space: the floor is y = 0, +Z looks at the road,
// `f` is the feature from plan.js. `m` takes solid shapes, `signs` takes pictures from the sign sheet.
import { PICTURE } from './signs.js';

const PAINT = [0xe9e2cf, 0xbfd8c2, 0xe7c9a0, 0x9fc3cf, 0xe3b6a6, 0xd9d6cc, 0xf0dd9a, 0xa8c98f, 0xcfa9b8];
const ROOFS = [['iron', 0xffffff], ['iron', 0xffffff], ['rust', 0xffffff], ['iron', 0x86b08a], ['iron', 0xc77a62], ['rust', 0xd8b8a4], ['iron', 0x7f9fc4]];
const DARK = { tint: 0x0d0c0a, rough: 0.9 };
const WOOD = { layer: 'wood', tint: 0xb99d7c };
const POLE = { layer: 'bamboo', tint: 0xe0c090 };

// Solid ground under a building, down past the lowest corner.
function plinth(m, f, layer = 'concrete') {
  m.box(f.w, f.floor - f.low + 0.6, f.d, { y: f.low - f.floor - 0.6, layer, skip: 'Y' });
}
const apronLength = (f) => f.front - (f.ditch ? 5.02 : 5.65);
// Height of the driveway's road end at `x`: just above the shoulder, which may slope along the building.
const roadEnd = (m, f, x) => Math.max(...[0, 0.3].map((over) => m.ground(x, f.d / 2 + apronLength(f) + over))) + 0.03;
const onApron = (m, f, x, out) => (roadEnd(m, f, x) * out) / apronLength(f); // its height `out` metres from the front
// A concrete strip from the shoulder to the door, solid to the ground.
function apron(m, f, width) {
  const long = apronLength(f);
  if (long < 0.5) return;
  const [door, road] = [f.d / 2, f.d / 2 + long];
  const deep = f.ditch ? 0.3 : Math.max(0.3, f.floor - f.low + 0.3); // only a slab over the drain
  const n = Math.ceil(width / 2.5);
  const style = { layer: 'concrete', shade: 0.85 };
  const edge = Array.from({ length: n + 1 }, (_, i) => -width / 2 + (width * i) / n).map((x) => [x, roadEnd(m, f, x)]);
  for (let i = 0; i < n; i++) {
    const [[a, ya], [b, yb]] = [edge[i], edge[i + 1]];
    m.quad([[a, ya, road], [b, yb, road], [b, 0.02, door], [a, 0.02, door]], style);
    m.quad([[a, ya - 0.3, road], [b, yb - 0.3, road], [b, yb, road], [a, ya, road]], style);
  }
  const [[l, yl], [r, yr]] = [edge[0], edge[n]];
  m.quad([[l, -deep, door], [l, yl - deep, road], [l, yl, road], [l, 0.02, door]], style);
  m.quad([[r, yr - deep, road], [r, -deep, door], [r, 0.02, door], [r, yr, road]], style);
}
function legs(m, f, xs, zs, thick, style) {
  for (const x of xs) for (const z of zs) m.box(thick, f.floor - f.low + 0.7, thick, { x, z, y: f.low - f.floor - 0.7, skip: 'yY', ...style });
}
// A sheet roof sloping towards +Z or -Z, `rise` higher at the back.
function lean(m, w, d, { y, z = 0, rise, layer = 'iron', tint, x = 0 }) {
  const [front, back] = [[y, z + d / 2], [y + rise, z - d / 2]];
  m.quad([[x - w / 2, front[0], front[1]], [x + w / 2, front[0], front[1]], [x + w / 2, back[0], back[1]], [x - w / 2, back[0], back[1]]], { layer, tint });
  m.quad([[x + w / 2, front[0] - 0.04, front[1]], [x - w / 2, front[0] - 0.04, front[1]], [x - w / 2, back[0] - 0.04, back[1]], [x + w / 2, back[0] - 0.04, back[1]]], { layer, tint, shade: 0.5 });
  m.box(w, 0.1, 0.04, { x, y: front[0] - 0.09, z: front[1], ...WOOD, shade: 0.7 });
}
// A roof with its ridge along x.
function gable(m, w, d, { y, rise, layer, tint, wall }) {
  const eave = 0.55;
  const slope = (rise / (d / 2)) * eave;
  for (const side of [1, -1]) {
    const low = [y - slope, side * (d / 2 + eave)];
    const [a, b] = [(-w / 2 - eave) * side, (w / 2 + eave) * side];
    m.quad([[a, low[0], low[1]], [b, low[0], low[1]], [b, y + rise, 0], [a, y + rise, 0]], { layer, tint });
    m.quad([[b, low[0] - 0.05, low[1]], [a, low[0] - 0.05, low[1]], [a, y + rise - 0.05, 0], [b, y + rise - 0.05, 0]], { layer, tint, shade: 0.45 });
    if (!wall) continue;
    // the triangle under the ridge, as a flattened four-corner face
    m.quad([[side * w / 2, y, side * d / 2], [side * w / 2, y, -side * d / 2], [side * w / 2, y + rise - 0.04, -side * 0.01], [side * w / 2, y + rise - 0.04, side * 0.01]], wall);
  }
  m.box(w + eave * 2, 0.07, 0.3, { y: y + rise - 0.02, layer, tint, shade: 0.9 });
}
function opening(m, x, y, w, h, z, { grill = true, frame = 0xd8d2c4 } = {}) {
  m.box(w, h, 0.05, { x, y, z, ...DARK, skip: 'ZY' });
  for (const [bx, by, bw, bh] of [[x, y + h, w + 0.16, 0.08], [x, y - 0.08, w + 0.2, 0.08], [x - w / 2 - 0.04, y, 0.08, h], [x + w / 2 + 0.04, y, 0.08, h]]) m.box(bw, bh, 0.12, { x: bx, y: by, z: z + 0.02, tint: frame, skip: 'Z' });
  if (!grill) return;
  for (let i = 1; i < 6; i++) m.box(w, h / 9, 0.02, { x, y: y + (h * i) / 6 - h / 12, z: z + 0.035, rx: -0.5, tint: 0x9fb4b4, rough: 0.25, skip: 'Z' }); // glass slats
  for (let i = 1; i < 5; i++) m.box(0.018, h, 0.018, { x: x - w / 2 + (w * i) / 5, y, z: z + 0.09, tint: 0x2b2b2b, metal: 0.6, rough: 0.5, skip: 'YyZ' });
}
const board = (signs, picture, x, y, z, w, h) => signs.quad([[x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z]], { rect: picture });

function bench(m, x, z, w, y = 0) {
  m.box(w, 0.05, 0.3, { x, z, y: y + 0.42, ...WOOD });
  for (const side of [-1, 1]) m.box(0.06, 0.42, 0.26, { x: x + side * (w / 2 - 0.12), z, y, ...WOOD, skip: 'yY' });
}
function laundry(m, x, z, w, rnd) {
  for (const side of [-1, 1]) m.tube([[x + (side * w) / 2, -0.4, z], [x + (side * w) / 2, 1.75, z]], 0.03, 4, POLE);
  for (let at = -w / 2 + 0.3; at < w / 2 - 0.4; at += rnd.range(0.5, 0.75)) {
    const [cw, ch] = [rnd.range(0.35, 0.55), rnd.range(0.5, 0.95)];
    m.quad([[x + at, 1.66 - ch, z + 0.03], [x + at + cw, 1.66 - ch, z - 0.03], [x + at + cw, 1.68, z], [x + at, 1.68, z]], { both: true, tint: rnd.pick([0xd9483b, 0xf1efe6, 0x3c6fb5, 0xe8b23a, 0x39424e, 0x7fb77e, 0xe28fb0]) });
  }
}

// A parked motorcycle, only ever seen from a few metres away. `yaw` turns it about its own spot.
export function motorcycle(m, x, y, z, yaw, tint) {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const lean = 0.12; // on its side stand
  const at = (px, py, pz) => { const lx = px + py * lean; return [x + lx * c + pz * s, y + py, z - lx * s + pz * c]; };
  const RUBBER = { tint: 0x101011, rough: 0.9 };
  const STEEL = { tint: 0xa8adb0, rough: 0.35, metal: 0.9 };
  for (const wheel of [-0.62, 0.64]) {
    m.tube(Array.from({ length: 13 }, (_, i) => at(0, 0.29 + Math.cos((i / 12) * Math.PI * 2) * 0.25, wheel + Math.sin((i / 12) * Math.PI * 2) * 0.25)), 0.045, 5, RUBBER);
    for (let i = 0; i < 3; i++) m.tube([at(0, 0.29 + Math.cos(i * 1.05) * 0.23, wheel + Math.sin(i * 1.05) * 0.23), at(0, 0.29 - Math.cos(i * 1.05) * 0.23, wheel - Math.sin(i * 1.05) * 0.23)], 0.016, 4, STEEL);
  }
  m.tube([at(0, 0.29, 0.64), at(0, 0.7, 0.5), at(0, 0.98, 0.4)], 0.035, 5, STEEL);
  m.tube([at(0, 0.52, 0.52), at(0, 0.78, 0.34), at(0, 0.62, 0.1), at(0, 0.6, -0.3), at(0, 0.78, -0.8)], [0.07, 0.14, 0.13, 0.13, 0.05], 7, { tint, rough: 0.25 });
  m.tube([at(0, 0.62, 0.72), at(0, 0.6, 0.5)], [0.05, 0.08], 5, { tint, rough: 0.25 });
  m.tube([at(0, 0.78, 0.12), at(0, 0.8, -0.2), at(0, 0.84, -0.66)], [0.07, 0.12, 0.08], 6, { tint: 0x17171a, rough: 0.7 });
  m.tube([at(0, 0.4, 0.2), at(0, 0.36, -0.12)], 0.14, 6, { tint: 0x55585a, metal: 0.7, rough: 0.5 });
  m.tube([at(0.12, 0.3, 0), at(0.14, 0.32, -0.75)], [0.03, 0.05], 5, STEEL);
  m.tube([at(-0.34, 1.02, 0.28), at(0, 0.98, 0.4), at(0.34, 1.02, 0.28)], 0.018, 4, RUBBER);
  m.tube([at(0, 0.86, 0.46), at(0, 0.86, 0.58)], [0.09, 0.07], 6, { tint: 0xe8e8e0, rough: 0.15 });
  for (const side of [-1, 1]) m.tube([at(side * 0.24, 1, 0.34), at(side * 0.3, 1.2, 0.36)], [0.008, 0.045], 4, RUBBER);
}
const BIKE_PAINT = [0xb3131b, 0x1b1d22, 0x1c4fa1, 0xd9dcdf, 0xe06c1a, 0x2f6f3a];

const MAKERS = {
  *house(m, signs, f, rnd) {
    const high = rnd.range(2.6, 3);
    const [layer, tint] = rnd.pick(ROOFS);
    const raw = rnd.chance(0.42); // many houses are never painted
    const wall = raw ? { layer: 'block' } : { layer: 'plaster', tint: rnd.pick(PAINT) };
    plinth(m, f, 'block');
    const depth = f.d - 1.3;
    m.origin2(0, 0, -0.65);
    m.box(f.w, high, depth, { ...wall, skip: 'yY' });
    if (!raw) m.box(f.w + 0.02, 0.7, depth + 0.02, { layer: 'plaster', tint: 0x7a6a58, skip: 'yY' });
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(0.22, high, 0.22, { x: x * (f.w / 2 - 0.1), z: z * (depth / 2 - 0.1), layer: 'concrete', skip: 'yY' });
    const door = rnd.pick([-1, 0, 1]) * f.w * 0.27;
    opening(m, door, 0, 0.9, 2.05, depth / 2, { grill: false });
    m.box(0.86, 2, 0.04, { x: door, z: depth / 2 + 0.04, layer: 'wood', tint: rnd.pick([0xa8764c, 0x7a9a86, 0xd8d0bc]) });
    for (const x of [-0.27, 0, 0.27].map((k) => k * f.w)) if (Math.abs(x - door) > 1) opening(m, x, 0.95, Math.min(1.3, f.w * 0.18), 1.1, depth / 2);
    m.box(0.05, 1, 1.1, { x: f.w / 2, z: 0, y: 1, ...DARK });
    m.box(0.05, 1, 1.1, { x: -f.w / 2, z: 0, y: 1, ...DARK });
    if (rnd.chance(0.7)) gable(m, f.w, depth, { y: high, rise: rnd.range(1, 1.5), layer, tint, wall });
    else lean(m, f.w + 0.9, depth + 1, { y: high + 0.02, rise: 0.9, layer, tint });
    yield;
    // the porch
    lean(m, f.w * 0.8, 1.7, { y: high - 0.55, z: depth / 2 + 0.8, rise: 0.4, layer: 'iron', tint: 0xffffff });
    for (const x of [-1, 1]) m.box(0.12, high - 0.6, 0.12, { x: x * f.w * 0.37, z: depth / 2 + 1.5, layer: 'concrete', skip: 'yY' });
    m.origin2(0, 0, 0);
    bench(m, -door || 1.4, f.d / 2 - 0.8, 1.3);
    if (f.front < 11) {
      apron(m, f, 1.6);
      if (rnd.chance(0.55)) laundry(m, f.w * 0.3, f.d / 2 + 0.7, 2.8, rnd);
      yield;
      if (rnd.chance(0.5)) motorcycle(m, -f.w * 0.3, f.road - f.floor > -0.5 ? 0.02 : 0, f.d / 2 - 0.7, 1.2, rnd.pick(BIKE_PAINT));
    }
    m.tube([[f.w / 2 - 0.3, high, 0.4], [f.w / 2 - 0.3, high + 2.4, 0.4]], 0.025, 4, { tint: 0x999a98, metal: 0.8, rough: 0.5 }); // aerial
    for (let i = 0; i < 4; i++) m.box(0.9 - i * 0.16, 0.02, 0.02, { x: f.w / 2 - 0.3, z: 0.4, y: high + 1.8 + i * 0.16, tint: 0xa5a6a4, metal: 0.8, rough: 0.5 });
  },

  *store(m, signs, f, rnd) {
    const high = 2.7;
    const wall = rnd.chance(0.25) ? { layer: 'sawali' } : { layer: 'plaster', tint: rnd.pick(PAINT) };
    plinth(m, f);
    apron(m, f, f.w);
    const z = f.d / 2 - 0.9; // the shop front, behind the awning
    const [w, depth] = [f.w, f.d - 0.9];
    m.box(w, high, 0.12, { z: z - depth, ...wall });
    for (const side of [-1, 1]) m.box(0.12, high, depth, { x: side * (w / 2 - 0.06), z: z - depth / 2, ...wall });
    m.box(w, 1, 0.12, { z, ...wall });
    m.box(w, 0.5, 0.12, { z, y: high - 0.5, ...wall });
    m.box(w * 0.98, 0.06, 0.5, { z: z + 0.15, y: 1, ...WOOD });
    board(signs, PICTURE.goods, 0, 1.05, z - 0.45, w * 0.95, 1.15);
    m.box(w * 0.95, 0.02, 0.5, { z: z - 0.25, y: 2.2, ...DARK });
    for (let x = -w / 2 + 0.3; x < w / 2 - 0.1; x += 0.3) m.box(0.02, 1.2, 0.02, { x, z: z + 0.02, y: 1.02, tint: 0xd9d9d2, rough: 0.5, skip: 'yYZ' });
    for (let y = 1.3; y < 2.2; y += 0.3) m.box(w, 0.02, 0.02, { z: z + 0.02, y, tint: 0xd9d9d2, rough: 0.5, skip: 'Z' });
    board(signs, PICTURE.posters, 0, 0.12, z + 0.075, w * 0.86, 0.78);
    yield;
    const [layer, tint] = rnd.pick(ROOFS);
    lean(m, w + 0.7, f.d + 1.3, { y: high - 0.28, z: 0.15, rise: 0.85, layer, tint });
    for (const x of [-1, 1]) m.box(0.09, high - 0.25, 0.09, { x: x * (w / 2 + 0.1), z: f.d / 2 + 0.55, ...WOOD, skip: 'yY' });
    // the tarpaulin over the awning's edge
    const [ty, tz] = [high - 0.32, f.d / 2 + 0.86];
    m.box(3.1, 1.6, 0.05, { y: ty, z: tz - 0.04, ...WOOD, shade: 0.6 });
    board(signs, PICTURE.shop(f.sign), 0, ty + 0.03, tz, 3, 1.5);
    bench(m, -w * 0.25, f.d / 2 + 0.1, 1.5);
    m.box(0.9, 0.75, 0.55, { x: w * 0.3, z: f.d / 2 - 0.3, tint: rnd.pick([0xc8102e, 0x2a62c9, 0xeceae2]), rough: 0.35 }); // ice chest
    yield;
    if (rnd.chance(0.6)) motorcycle(m, w / 2 + 1, m.ground(w / 2 + 1, f.d / 2 - 0.25), f.d / 2 - 0.25, 0.3, rnd.pick(BIKE_PAINT));
  },

  cottage(m, signs, f, rnd) {
    const up = 0.55;
    const [w, d] = [f.w - 0.4, f.d - 0.8];
    for (const x of [-1, 0, 1]) for (const z of [-1, 1]) m.tube([[(x * w) / 2, f.low - f.floor - 0.6, (z * d) / 2], [(x * w) / 2, up + 2.3, (z * d) / 2]], 0.07, 5, POLE);
    m.box(w + 0.3, 0.12, d + 0.7, { y: up - 0.1, z: 0.2, layer: 'bamboo' });
    m.box(w, 2, d, { y: up, layer: 'sawali', skip: 'yY' });
    opening(m, -w * 0.22, up + 0.75, 0.95, 0.85, d / 2, { grill: false, frame: 0xa8875a });
    m.box(0.95, 0.03, 0.8, { x: -w * 0.22, y: up + 1.72, z: d / 2 + 0.36, rx: 0.55, layer: 'sawali' }); // propped shutter
    opening(m, w * 0.22, up, 0.8, 1.75, d / 2, { grill: false, frame: 0xa8875a });
    m.box(0.05, 0.8, 1, { x: w / 2, y: up + 0.8, ...DARK });
    m.box(0.05, 0.8, 1, { x: -w / 2, y: up + 0.8, ...DARK });
    const nipa = { layer: 'nipa', tint: 0xc9a87c };
    gable(m, w, d + 0.5, { y: up + 2.05, rise: 1.7, ...nipa, wall: { layer: 'sawali' } });
    for (let i = 0; i < 3; i++) m.box(0.9, 0.05, 0.22, { x: w * 0.22, y: up - 0.2 - i * 0.2, z: d / 2 + 0.7 + i * 0.22, layer: 'bamboo' });
    bench(m, -w * 0.25, d / 2 + 0.95, 1.4);
  },

  // Open bamboo-and-thatch deck built out over the drop, with a row of motorcycles in front.
  *cafe(m, signs, f, rnd) {
    const [w, d] = [f.w, f.d];
    const xs = [-0.5, -0.17, 0.17, 0.5].map((k) => k * (w - 0.4));
    legs(m, f, xs, [-d / 2 + 0.2, 0, d / 2 - 0.2], 0.28, { layer: 'concrete' });
    m.box(w, 0.18, d, { y: -0.18, layer: 'wood', tint: 0xc9a27a });
    m.box(w, 0.3, 0.12, { y: -0.45, z: -d / 2 + 0.1, ...WOOD, shade: 0.7 });
    for (const x of xs) for (const z of [-d / 2 + 0.2, d / 2 - 0.2]) m.tube([[x, 0, z], [x, z < 0 ? 2.75 : 2.6, z]], 0.075, 6, POLE);
    gable(m, w, d - 0.4, { y: 2.7, rise: 1.9, layer: 'nipa', tint: 0xc9a87c });
    yield;
    // rail at the back and sides
    const rail = (a, b) => {
      for (const y of [0.45, 0.95]) m.tube([[a[0], y, a[1]], [b[0], y, b[1]]], 0.04, 5, POLE);
      const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.55);
      for (let i = 0; i <= n; i++) m.tube([[a[0] + ((b[0] - a[0]) * i) / n, 0, a[1] + ((b[1] - a[1]) * i) / n], [a[0] + ((b[0] - a[0]) * i) / n, 0.95, a[1] + ((b[1] - a[1]) * i) / n]], 0.022, 4, POLE);
    };
    const [hx, hz] = [w / 2 - 0.1, d / 2 - 0.1];
    rail([-hx, -hz], [hx, -hz]);
    rail([-hx, -hz], [-hx, hz * 0.6]);
    rail([hx, -hz], [hx, hz * 0.6]);
    yield;
    // kitchen counter at one end, tables along the view
    m.box(2.4, 1.05, 0.5, { x: -w / 2 + 1.7, z: 0.6, layer: 'sawali' });
    m.box(2.6, 0.06, 0.65, { x: -w / 2 + 1.7, z: 0.6, y: 1.05, ...WOOD });
    m.box(2.6, 2.3, 0.08, { x: -w / 2 + 1.7, z: -1.5, layer: 'sawali' });
    board(signs, PICTURE.menu, -w / 2 + 1.7, 1.15, -1.45, 1.1, 1.1);
    for (let i = 0; i < 3; i++) {
      for (const z of [-d / 2 + 1.3, 0.9]) {
        const x = -w / 2 + 5 + i * 3;
        m.box(1.4, 0.06, 0.8, { x, z, y: 0.72, ...WOOD });
        m.box(0.12, 0.72, 0.5, { x, z, ...WOOD, skip: 'yY' });
        for (const side of [-1, 1]) bench(m, x, z + side * 0.75, 1.3);
      }
    }
    yield;
    // sign board on posts, facing the road
    for (const x of [-1.75, 1.75]) m.tube([[x, -0.4, d / 2 + 0.25], [x, 4.3, d / 2 + 0.25]], 0.06, 5, POLE);
    m.box(3.9, 1.95, 0.06, { y: 2.62, z: d / 2 + 0.3, ...WOOD, shade: 0.6 });
    board(signs, PICTURE.cafe(f.sign), 0, 2.66, d / 2 + 0.34, 3.8, 1.87);
    apron(m, f, w);
    const count = 4 + Math.floor(rnd() * 3);
    for (let i = 0; i < count; i++) {
      yield;
      motorcycle(m, -w / 2 + 1.3 + i * 1.15, onApron(m, f, -w / 2 + 1.3 + i * 1.15, 1.45) + 0.02, d / 2 + 1.45, 0.35 + rnd.range(-0.08, 0.08), rnd.pick(BIKE_PAINT));
    }
    // bunting under the eaves
    bunting(m, [-w / 2, 2.35, d / 2 + 0.2], [w / 2, 2.35, d / 2 + 0.2], 0.25, rnd);
  },

  // Fruit and buko stand: a sloping counter under a scrap roof.
  *stall(m, signs, f, rnd) {
    const [w, d] = [f.w, f.d];
    apron(m, f, w);
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.tube([[(x * w) / 2, f.low - f.floor - 0.5, (z * d) / 2], [(x * w) / 2, z > 0 ? 2.2 : 2.55, (z * d) / 2]], 0.055, 5, POLE);
    lean(m, w + 0.8, d + 1, { y: 2.15, rise: 0.45, ...(rnd.chance(0.5) ? { layer: 'nipa', tint: 0xc9a87c } : { layer: 'rust' }) });
    m.box(w, 0.06, 1, { y: 0.8, z: d / 2 - 0.5, rx: 0.22, layer: 'bamboo' });
    m.box(w, 0.7, 0.05, { y: 0.05, z: d / 2 - 0.1, layer: 'sawali' });
    for (let i = 0; i < 22; i++) { // young coconuts and bananas
      const [x, z] = [-w / 2 + 0.3 + (i % 11) * ((w - 0.6) / 10), d / 2 - 0.75 + Math.floor(i / 11) * 0.3];
      const y = 1.08 - Math.floor(i / 11) * 0.07;
      m.tube([[x, y - 0.12, z], [x, y - 0.02, z], [x, y + 0.13, z]], [0.05, 0.12, 0.03], 6, { tint: i % 3 ? 0x7f9b3a : 0xd9b52c, rough: 0.5 });
    }
    yield;
    m.box(3.1, 1.6, 0.04, { y: 2.12, z: d / 2 + 0.5, ...WOOD, shade: 0.6 });
    board(signs, PICTURE.stall, 0, 2.17, d / 2 + 0.53, 3, 1.5);
    bench(m, w * 0.2, -d * 0.2, 1.6);
  },

  // Tyre repair, the shop every mountain road has.
  *shop(m, signs, f, rnd) {
    const [w, d] = [f.w, f.d];
    plinth(m, f);
    apron(m, f, w);
    m.box(w, 2.5, 0.06, { z: -d / 2 + 0.1, layer: 'rust' });
    for (const x of [-1, 1]) m.box(0.06, 2.5, d - 1, { x: x * (w / 2 - 0.1), z: -0.5, layer: rnd.chance(0.5) ? 'rust' : 'iron' });
    for (const x of [-1, 1]) m.box(0.12, 2.4, 0.12, { x: x * (w / 2 - 0.1), z: d / 2 - 0.1, ...WOOD, skip: 'yY' });
    lean(m, w + 0.6, d + 0.9, { y: 2.4, rise: 0.5, layer: 'iron' });
    m.box(3.1, 1.6, 0.04, { y: 2.3, z: d / 2 + 0.44, ...WOOD, shade: 0.6 });
    board(signs, PICTURE.vulcanizing, 0, 2.35, d / 2 + 0.47, 3, 1.5);
    m.box(1.6, 0.8, 0.6, { x: -w / 2 + 1.1, z: -d / 2 + 0.6, ...WOOD });
    yield;
    for (let i = 0; i < 7; i++) {
      const [x, y, z, r] = [w / 2 - 0.55 - Math.floor(i / 4) * 0.75, 0.1 + (i % 4) * 0.19, d / 2 - 0.5, 0.29];
      m.tube(Array.from({ length: 13 }, (_, k) => [x + Math.cos((k / 12) * 6.283) * r, y, z + Math.sin((k / 12) * 6.283) * r]), 0.09, 5, { tint: 0x151516, rough: 0.9 });
    }
    yield;
    motorcycle(m, -0.4, 0, d / 2 - 1, 1.3, rnd.pick(BIKE_PAINT));
  },

  shed(m, signs, f) {
    const [w, d] = [f.w, f.d];
    plinth(m, f);
    apron(m, f, w);
    const green = { layer: 'plaster', tint: 0x6fae7c };
    m.box(w, 1.1, 0.14, { z: -d / 2 + 0.1, ...green });
    for (const x of [-1, 1]) {
      m.box(0.14, 1.1, d - 0.3, { x: x * (w / 2 - 0.1), ...green });
      for (const z of [-1, 1]) m.box(0.22, 2.5, 0.22, { x: x * (w / 2 - 0.12), z: z * (d / 2 - 0.12), layer: 'plaster', tint: 0xf1ecd8, skip: 'yY' });
    }
    m.box(w - 0.4, 0.45, 0.45, { z: -d / 2 + 0.45, layer: 'concrete' });
    m.box(w + 0.7, 0.14, d + 0.8, { y: 2.5, layer: 'concrete' });
    m.box(w + 0.7, 0.4, 0.06, { y: 2.45, z: d / 2 + 0.42, tint: 0xf4f1e4 });
    board(signs, PICTURE.shed, 0, 2.46, d / 2 + 0.455, w * 0.98, 0.38);
  },
};

// Little flags on a sagging string.
export function bunting(m, a, b, sag, rnd) {
  const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const n = Math.round(long / 0.42);
  const at = (f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - sag * 4 * f * (1 - f), a[2] + (b[2] - a[2]) * f];
  const inks = [0xd9251c, 0xf5c518, 0x1f6fd1, 0x23a455, 0xf2f2f2, 0xe85fa0];
  const start = Math.floor(rnd() * 6);
  for (let i = 0; i < n; i++) {
    const [p, q] = [at(i / n), at((i + 0.72) / n)];
    const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.36, (p[2] + q[2]) / 2];
    m.quad([mid, mid.map((v, k) => v + (k === 1 ? 0 : 0.004)), q, p], { both: true, tint: inks[(i + start) % 6], rough: 0.7 });
  }
}

export function* raise(m, signs, f, rnd, groundHeight) {
  for (const target of [m, signs]) target.origin(f.x, f.floor, f.z, f.yaw);
  // Lets a maker shift its own origin inside the building.
  m.origin2 = (x, y, z) => m.origin(f.x + Math.cos(f.yaw) * x + Math.sin(f.yaw) * z, f.floor + y, f.z - Math.sin(f.yaw) * x + Math.cos(f.yaw) * z, f.yaw);
  // The ground's height in the building's own space.
  m.ground = (x, z) => groundHeight(f.x + Math.cos(f.yaw) * x + Math.sin(f.yaw) * z, f.z - Math.sin(f.yaw) * x + Math.cos(f.yaw) * z) - f.floor;
  yield* MAKERS[f.kind](m, signs, f, rnd) ?? []; // only the big ones pause
}
