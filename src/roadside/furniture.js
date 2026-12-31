// The road's own furniture: rails, concrete barriers, posts, signs, poles and wires. World space throughout.
import { BARRIER, POLE } from './config.js';
import { PICTURE } from './signs.js';

const ZINC = { tint: 0xa6a59c, rough: 0.7, metal: 0.2 };
// The W of the beam, seen from its end: [out from the post towards the road, height].
const BEAM = [[0.02, 0.44], [0.085, 0.49], [0.085, 0.545], [0.02, 0.6], [0.085, 0.655], [0.085, 0.71], [0.02, 0.76]];
const BACK = [[-0.03, 0.44], [-0.03, 0.7]];
const WALL = [[0.28, -0.4], [0.28, 0.08], [0.13, 0.3], [0.09, 0.8], [-0.09, 0.8], [-0.13, 0.3], [-0.28, 0.08], [-0.28, -0.4]];
const YELLOW = 0xe0a818;
const BLACK = 0x1a1a1a;

// Skins a cross-section along the road. `shape` is [towards the road, height] pairs.
function sweep(m, route, { from, to, side }, shape, style, { step = 2 } = {}) {
  const p = {};
  const q = {};
  const rows = [];
  const count = Math.max(1, Math.round((to - from) / step));
  const order = side > 0 ? shape : [...shape].reverse(); // keeps the faces turned outwards on both sides
  for (let i = 0; i <= count; i++) {
    const s = from + ((to - from) * i) / count;
    route.at(s, p);
    const [rx, rz] = [-Math.cos(p.yaw), Math.sin(p.yaw)]; // right
    const ground = route.place(s, side * BARRIER.offset, q).y;
    let across = 0;
    const row = [];
    for (let k = 0; k < order.length - 1; k++) { // two points an edge, for hard creases
      const [a, b] = [order[k], order[k + 1]];
      const [du, dv] = [b[0] - a[0], b[1] - a[1]];
      const long = Math.hypot(du, dv);
      const turn = side > 0 ? 1 : -1;
      const [nu, nv] = [(dv / long) * turn, (-du / long) * turn];
      for (const [u, v, at] of [[a[0], a[1], across], [b[0], b[1], across + long]]) {
        const d = side * (BARRIER.offset - u);
        row.push([p.x + rx * d, ground + v, p.z + rz * d, -rx * side * nu, nv, -rz * side * nu, at]);
      }
      across += long;
    }
    rows.push(row);
  }
  m.ribbon(rows, style);
}

export function* barrier(m, route, piece) {
  const { from, to, side, kind, first, last } = piece;
  const p = {};
  const stand = (s, offset) => {
    route.place(s, side * offset, p);
    m.origin(p.x, p.y, p.z, p.yaw - (side * Math.PI) / 2); // +Z looks away from the road
  };
  if (kind === 'concrete') {
    // Painted in 2 m blocks, yellow and black, as on mountain bends.
    for (let s = from; s < to - 0.01; s += 2) {
      const block = Math.round(s / 2);
      sweep(m, route, { from: s, to: Math.min(to, s + 2), side }, WALL, { ...(block % 2 ? { layer: 'plaster', tint: 0xf0b820 } : { layer: 'concrete', tint: 0x6a6358 }), rough: 0.9 }, { step: 1 });
      if (block % 10 === 0) yield;
    }
    for (const [s, there] of [[from, first], [to, last]]) {
      if (!there) continue;
      stand(s, BARRIER.offset);
      m.box(0.5, 0.95, 0.62, { y: -0.12, layer: 'concrete', tint: YELLOW });
    }
    return;
  }
  // The folds are finer than the shadow map can show and would throw square steps on each other, so a flat strip behind
  // them throws the beam's shadow. It is also the back of the beam.
  sweep(m, route, piece, BEAM, { ...ZINC, casts: false });
  sweep(m, route, piece, BACK, ZINC);
  sweep(m, route, piece, [...BACK].reverse(), { ...ZINC, shade: 0.7 });
  yield;
  for (let s = Math.ceil(from / 4) * 4; s < to; s += 4) {
    stand(s, BARRIER.offset);
    m.box(0.13, 1.3, 0.16, { y: -0.6, z: 0.09, ...ZINC, shade: 0.8, skip: 'Y' });
    if (s % 8 === 0) m.box(0.05, 0.1, 0.012, { y: 0.55, z: -0.09, tint: s % 16 ? 0xd01818 : 0xf2f2f2, rough: 0.2 }); // reflector
  }
  // Rounded ends.
  for (const [s, there] of [[from, first], [to, last]]) {
    if (!there) continue;
    stand(s, BARRIER.offset);
    m.box(0.55, 0.36, 0.07, { y: 0.42, z: -0.03, tint: YELLOW, rough: 0.5 });
  }
}

export function post(m, signs, o, ground) {
  for (const target of [m, signs]) target.origin(o.x, ground + o.lift, o.z, o.yaw);
  const face = (rect, w, h, y, z) => signs.quad([[-w / 2, y, z], [w / 2, y, z], [w / 2, y + h, z], [-w / 2, y + h, z]], { rect });
  if (o.kind === 'chevron') {
    m.box(0.2, 1.75 + o.lift, 0.16, { y: -0.4 - o.lift, layer: 'concrete', tint: 0xf2efe6, skip: 'Y' });
    for (const y of [0.1, 0.42]) m.box(0.205, 0.16, 0.165, { y, tint: BLACK, skip: 'yY' });
    m.box(0.62, 0.72, 0.05, { y: 0.72, z: 0.1, layer: 'concrete' });
    face(o.left ? PICTURE.chevronLeft : PICTURE.chevronRight, 0.6, 0.7, 0.73, 0.128);
  } else if (o.kind === 'km') {
    m.box(0.42, 1.25 + o.lift, 0.24, { y: -0.35 - o.lift, layer: 'concrete', tint: 0xf2efe6, skip: 'Y' });
    m.box(0.44, 0.1, 0.26, { y: 0.88, tint: YELLOW });
    face(PICTURE.km(o.index), 0.4, 0.8, 0.08, 0.123);
  } else if (o.kind === 'tarp') {
    for (const x of [-1.9, 1.9]) m.tube([[x, -1.4, 0], [x, 3.5, 0]], 0.05, 5, { layer: 'bamboo' });
    m.quad([[1.86, 1.55, -0.01], [-1.86, 1.55, -0.01], [-1.86, 3.4, -0.01], [1.86, 3.4, -0.01]], { tint: 0xd8d6cc });
    face(PICTURE.tarp(o.sign), 3.72, 1.86, 1.55, 0);
  } else {
    m.tube([[0, -1.1, 0], [0, 2.75, 0]], 0.032, 6, ZINC);
    const y = 2.25;
    if (o.kind === 'limit') {
      m.box(0.66, 0.66, 0.012, { y: y - 0.33, z: 0.035, ...ZINC });
      face(PICTURE.limit, 0.66, 0.66, y - 0.33, 0.05);
      return;
    }
    const r = 0.53; // half the diagonal of a 75 cm board
    m.box(0.75, 0.75, 0.012, { y, z: 0.035, rz: Math.PI / 4, middle: true, ...ZINC });
    signs.quad([[0, y - r, 0.05], [r, y, 0.05], [0, y + r, 0.05], [-r, y, 0.05]], { rect: PICTURE.diamond[o.sign] });
  }
}

const ARMS = [[-0.85, 8.95], [-0.3, 8.95], [0.55, 8.95], [0.16, 7.2], [-0.16, 6.95], [0.16, 6.6]]; // where wires hang: across, up

export function pole(m, o, index) {
  m.origin(o.x, o.y, o.z, o.yaw);
  m.tube([[0, -0.8, 0], [0, 4, 0], [0, POLE.height, 0]], [0.17, 0.14, 0.1], 8, { layer: 'concrete', tint: 0xe6e2d8 });
  m.box(2, 0.11, 0.1, { y: 8.75, z: 0.12, layer: 'wood', tint: 0xa98a68 });
  for (const [x] of ARMS.slice(0, 3)) m.tube([[x, 8.85, 0.12], [x, 8.98, 0.12]], [0.05, 0.035], 5, { tint: 0x6d3b22, rough: 0.25 });
  if (index % 5 === 2) m.tube([[0.34, 7.35, 0], [0.34, 8.2, 0]], 0.24, 9, { tint: 0x9aa0a0, rough: 0.5, metal: 0.4 }); // transformer
  if (index % 3 === 1) { // street lamp over the road
    m.tube([[0, 7.6, 0], [-o.side * 0.9, 8, 0], [-o.side * 1.6, 7.95, 0]].map(([x, y, z]) => [-x, y, z]), 0.03, 5, ZINC);
    m.box(0.5, 0.09, 0.16, { x: o.side * 1.75, y: 7.88, tint: 0xd9dbd8, rough: 0.4 });
  }
  m.box(0.34, 0.5, 0.2, { y: 6.1, z: 0.16, tint: 0x3b3d3e, rough: 0.6 }); // cable box and its coil
  m.tube(Array.from({ length: 11 }, (_, k) => [Math.cos((k / 10) * 6.283) * 0.17, 5.6 + Math.sin((k / 10) * 6.283) * 0.2, -0.16]), 0.03, 4, { tint: 0x141414 });
}

// Line pieces for the sagging wires from one pole to the next, as pairs of points.
export function wires(a, b, out) {
  const end = ({ x, y, z, yaw }, [across, up]) => [x + Math.cos(yaw) * across, y + up, z - Math.sin(yaw) * across];
  const steps = 9;
  ARMS.forEach((arm, w) => {
    const [p, q] = [end(a, arm), end(b, arm)];
    const sag = POLE.sag * (w < 3 ? 0.7 : 1 + w * 0.12);
    let last = p;
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      const at = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f - sag * 4 * f * (1 - f), p[2] + (q[2] - p[2]) * f];
      out.push(...last, ...at);
      last = at;
    }
  });
}
