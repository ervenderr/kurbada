// The near version of every plant, built from leaf cards and thin tubes that all use one leaf atlas.
// Attributes: position, normal, uv and `aux` = (how far the wind moves it in metres, how shaded it is 0..1).
import * as THREE from 'three';
import { ATLAS, CELLS } from './atlas.js';
import { BUSH, GRASS, TREE } from './config.js';
import { random } from './random.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = v(0, 1, 0);

function sheet() {
  const data = { position: [], normal: [], uv: [], aux: [], index: [] };
  const vertex = (p, n, [u, w], sway, shade) => {
    data.position.push(p.x, p.y, p.z);
    data.normal.push(n.x, n.y, n.z);
    data.uv.push(u, w);
    data.aux.push(sway, shade);
    return data.position.length / 3 - 1;
  };
  const at = (cell, u, w) => {
    const [x, y, width, height] = CELLS[cell];
    const inset = 2; // keeps neighbouring cells out of the smaller mip levels
    return [(x + inset + u * (width - inset * 2)) / ATLAS, 1 - (y + height - inset - w * (height - inset * 2)) / ATLAS];
  };

  // A leaf card growing from `root` along `out`, `across` being its width direction. It bends down by `droop` metres at
  // the tip and `fold` metres along its middle. `dome` is the centre light seems to fall around, `face` how much of the
  // card's own direction is left in that.
  function leaf(cell, root, out, across, { length, width, droop = 0, fold = 0, steps = 1, dome = null, face: facing = 0.6, sway = [0, 0.1], shade = [0.7, 1], flip = false }) {
    const half = across.clone().normalize().multiplyScalar(width / 2);
    const along = out.clone().normalize();
    const face = half.clone().cross(along).normalize();
    const columns = fold ? [-1, 0, 1] : [-1, 1];
    let before = null;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const spine = root.clone().addScaledVector(along, length * f);
      spine.y -= droop * f * f;
      const row = columns.map((c) => {
        const p = spine.clone().addScaledVector(half, c);
        if (fold) p.y -= Math.abs(c) * fold * Math.sin(Math.PI * Math.min(1, 0.15 + f * 0.8));
        const n = face.clone();
        if (n.y < 0) n.negate();
        if (dome) n.multiplyScalar(facing).add(p.clone().sub(dome).normalize()).normalize();
        else n.lerp(UP, 0.5).addScaledVector(half, (c * 0.5) / width).normalize();
        return vertex(p, n, at(cell, flip ? (1 - c) / 2 : (c + 1) / 2, f), sway[0] + (sway[1] - sway[0]) * f, shade[0] + (shade[1] - shade[0]) * f);
      });
      if (before) for (let c = 0; c < columns.length - 1; c++) data.index.push(before[c], before[c + 1], row[c], before[c + 1], row[c + 1], row[c]);
      before = row;
    }
  }

  // A round stem through `points` with a radius for each.
  function stem(cell, points, radii, sides, { sway = 0, shade = [0.6, 0.9], repeat = 1 } = {}) {
    let before = null;
    points.forEach((p, i) => {
      const next = points[Math.min(points.length - 1, i + 1)];
      const last = points[Math.max(0, i - 1)];
      const dir = next.clone().sub(last).normalize();
      const a = Math.abs(dir.x) > 0.9 ? v(0, 0, 1) : v(1, 0, 0);
      const x = a.cross(dir).normalize();
      const y = dir.clone().cross(x);
      const f = i / (points.length - 1);
      const w = f * repeat;
      const fold = Math.abs(((w + 1) % 2) - 1); // mirrored, since a cell cannot repeat
      const row = [];
      for (let k = 0; k <= sides; k++) {
        const t = (k / sides) * Math.PI * 2;
        const n = x.clone().multiplyScalar(Math.cos(t)).addScaledVector(y, Math.sin(t));
        row.push(vertex(p.clone().addScaledVector(n, radii[i]), n, at(cell, Math.abs(((k / sides) * 2) - 1), fold), sway * f * f, shade[0] + (shade[1] - shade[0]) * f));
      }
      if (before) for (let k = 0; k < sides; k++) data.index.push(before[k], before[k + 1], row[k], before[k + 1], row[k + 1], row[k]);
      before = row;
    });
  }

  // A mat lying on the ground, `rise` high in the middle and tucked under at its edges.
  function mat(cell, { width, length, rise, shade = [0.6, 1] }) {
    const [across, along] = [4, 6];
    const dome = v(0, -1.2, 0);
    for (let j = 0; j <= along; j++) {
      for (let i = 0; i <= across; i++) {
        const [a, b] = [i / across - 0.5, j / along - 0.5];
        const high = Math.max(0, 1 - 4 * a * a) * Math.max(0, 1 - 4 * b * b);
        const p = v(a * width, -0.12 + rise * Math.sqrt(high) * (0.8 + 0.2 * Math.sin(i * 2.3 + j * 1.7)), b * length);
        const n = vertex(p, p.clone().sub(dome).normalize(), at(cell, a + 0.5, b + 0.5), 0.02 * high, shade[0] + (shade[1] - shade[0]) * high);
        if (i && j) data.index.push(n - across - 2, n - across - 1, n - 1, n - across - 1, n, n - 1);
      }
    }
  }

  function done() {
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['aux', 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(data[name], size));
    g.setIndex(data.index);
    g.computeBoundingBox();
    return g;
  }
  return { leaf, stem, mat, done };
}

const around = (a, y = 0) => v(Math.cos(a), y, Math.sin(a));
const sideways = (a) => v(-Math.sin(a), 0, Math.cos(a));

// Tall grass: crossed cards leaning outwards.
function grass(cell, { height, width, cards = 3, lean = 0.16 }) {
  const s = sheet();
  for (let i = 0; i < cards; i++) {
    const a = (i / cards) * Math.PI + 0.3;
    const out = around(a + Math.PI / 2, 0).multiplyScalar(i % 2 ? lean : -lean).add(UP);
    s.leaf(cell, v(0, -0.12, 0).addScaledVector(around(a + Math.PI / 2), i % 2 ? 0.12 : -0.12), out, around(a), { length: height, width, steps: 2, droop: 0.04, sway: [0, 0.16], shade: [0.65, 1.08], flip: i % 2 === 1 });
  }
  return s.done();
}

function fern() {
  const s = sheet();
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const r = 0.75 + (i % 3) * 0.16;
    s.leaf(i % 2 ? 'fernA' : 'fernB', v(0, 0, 0), around(a, 0.75 + (i % 4) * 0.22), sideways(a), { length: r * 1.25, width: 0.34, droop: 0.5, steps: 3, sway: [0, 0.05], shade: [0.5, 1.05] });
  }
  return s.done();
}

function gabi() {
  const s = sheet();
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + 0.4;
    const top = around(a, 0).multiplyScalar(0.32 + (i % 3) * 0.13).setY(0.62 + ((i * 5) % 7) * 0.1);
    s.stem('bananaStem', [v(0, 0, 0), top.clone().multiplyScalar(0.6).setY(top.y * 0.72), top], [0.022, 0.018, 0.014], 3, { sway: 0.05 });
    s.leaf('gabi', top.clone().addScaledVector(around(a), -0.12), around(a, -0.35), sideways(a), { length: 0.66, width: 0.52, fold: 0.05, droop: 0.12, steps: 2, sway: [0.05, 0.09], shade: [0.8, 1.05] });
  }
  return s.done();
}

// Cards over a dome, for anything bushy.
function bush(cell, { radius, height, cards, size, base = 0.1, seed = 1 }) {
  const rnd = random(seed);
  const s = sheet();
  const centre = v(0, height * 0.25, 0);
  for (let i = 0; i < cards; i++) {
    const a = i * 2.39996;
    const lift = 0.12 + 0.88 * ((i + 0.5) / cards);
    const out = around(a, 0).multiplyScalar(Math.sqrt(1 - lift * lift * 0.85)).setY(lift * 1.1 + 0.1);
    const root = out.clone().multiply(v(radius, height, radius)).multiplyScalar(rnd.range(0.12, 0.42)).setY(base + out.y * height * 0.25);
    s.leaf(cell, root, out, sideways(a).applyAxisAngle(out.clone().normalize(), rnd.range(-0.7, 0.7)), { length: size * rnd.range(0.85, 1.15), width: size * rnd.range(0.9, 1.15), dome: centre, droop: size * 0.1, sway: [0.01, 0.07], shade: [0.42, 1], flip: rnd.chance(0.5) });
  }
  return s.done();
}

// Knee-high tangle that covers the ground between trees.
function thicket() {
  const s = sheet();
  const cards = [['cogonB', 0, 0, 1.15, 2.3], ['weeds', 0.7, 0.5, 1.1, 1.5], ['cogonA', -0.5, 0.6, 1, 1.9], ['weeds', -0.7, -0.5, 1, 1.4], ['cassava', 0.4, -0.7, 1.05, 1.3], ['weeds', 0, 0.9, 0.8, 1.5]];
  cards.forEach(([cell, x, z, length, width], i) => {
    const a = i * 1.15;
    s.leaf(cell, v(x, -0.15, z), v(Math.sin(a) * 0.35, 1, -Math.cos(a) * 0.35), around(a), { length, width, dome: v(0, -1.2, 0), sway: [0, 0.1], shade: [0.4, 1], flip: i % 2 === 1 });
  });
  return s.done();
}

// Creepers that have swallowed a bank: a mat with sprigs standing out of it. Its length runs down the slope.
function vines() {
  const s = sheet();
  s.mat('vines', { width: 2.5, length: 4, rise: 0.5 });
  const rnd = random(12);
  const dome = v(0, -1, 0);
  for (let i = 0; i < 15; i++) {
    const a = i * 2.39996;
    const r = Math.sqrt((i + 0.5) / 15);
    const root = v(Math.cos(a) * r * 0.75, 0.4 * (1 - r) - 0.05, Math.sin(a) * r * 1.4);
    const size = rnd.range(0.45, 0.8);
    s.leaf(i % 4 ? 'weeds' : 'broad', root, around(rnd.range(0, 6.3), 1.1), sideways(rnd.range(0, 6.3)), { length: size, width: size * 1.15, dome, droop: 0.1, sway: [0, 0.06], shade: [0.5, 1], flip: rnd.chance(0.5) });
  }
  return s.done();
}

// Short grass that hides the bare soil between tufts.
function turf() {
  const s = sheet();
  s.mat('turf', { width: 4, length: 2.6, rise: 0.24, shade: [0.72, 0.95] });
  return s.done();
}

function banana(seed) {
  const rnd = random(seed);
  const s = sheet();
  const plant = (x, z, tall) => {
    const lean = around(rnd.range(0, 6.3), 0).multiplyScalar(0.25);
    const crown = v(x + lean.x, tall, z + lean.z);
    s.stem('bananaStem', [v(x, -0.2, z), v(x + lean.x * 0.4, tall * 0.5, z + lean.z * 0.4), crown], [0.15, 0.12, 0.07], 6, { shade: [0.55, 0.85] });
    const leaves = 8;
    for (let i = 0; i < leaves; i++) {
      const a = i * 2.4 + rnd.range(-0.2, 0.2);
      const f = i / leaves; // old leaves hang, new ones stand
      const length = tall * rnd.range(0.62, 0.78);
      s.leaf('banana', crown, around(a, 0.35 + f * 1.7), sideways(a), { length, width: length * 0.29, fold: 0.1, droop: length * (0.75 - f * 0.5), steps: 5, sway: [0, 0.16], shade: [0.62, 1.05], flip: rnd.chance(0.5) });
    }
  };
  plant(0, 0, 3.1);
  plant(0.9, 0.5, 2.3);
  plant(-0.6, 0.8, 1.7);
  return s.done();
}

function coconut(seed) {
  const rnd = random(seed);
  const s = sheet();
  const tall = 10;
  const lean = around(rnd.range(0, 6.3), 0);
  const trunk = [0, 0.12, 0.35, 0.6, 0.82, 1].map((f) => lean.clone().multiplyScalar(1.7 * f ** 1.7).setY(tall * f - 0.3));
  s.stem('barkPalm', trunk, [0.24, 0.17, 0.14, 0.13, 0.12, 0.13], 7, { sway: 0.22, repeat: 5, shade: [0.6, 0.85] });
  const crown = trunk.at(-1);
  for (let i = 0; i < 20; i++) {
    const a = i * 2.39996;
    const f = i / 20;
    const length = rnd.range(3.7, 4.5);
    s.leaf('coconut', crown, around(a, -0.25 + f * 1.9), sideways(a), { length, width: 1.5, fold: 0.42, droop: length * (0.62 - f * 0.25), steps: 5, sway: [0.22, 0.55], shade: [0.6, 1.05], flip: i % 2 === 1 });
  }
  for (let i = 0; i < 7; i++) {
    const p = crown.clone().add(around(i * 0.9, 0).multiplyScalar(0.24)).add(v(0, -0.25, 0));
    s.stem('bananaStem', [p.clone().add(v(0, -0.14, 0)), p, p.clone().add(v(0, 0.14, 0))], [0.03, 0.12, 0.03], 5, { shade: [0.7, 0.9] });
  }
  return s.done();
}

// Broadleaf trees: a trunk, a few limbs, and small sprays of leaves gathered into clumps at the limb ends. Each clump has
// a dark heart, so the sky shows between clumps and at their edges, not as pinholes through them.
function tree({ seed, cell, bark, tall, trunk, spread, clumps, perClump, size, flat = 0.75, thick = 0.22, low = 0.45 }) {
  const rnd = random(seed);
  const s = sheet();
  const bend = around(rnd.range(0, 6.3), 0).multiplyScalar(tall * 0.05);
  const fork = bend.clone().setY(tall * trunk);
  s.stem(bark, [v(0, -0.4, 0), v(bend.x * 0.2, tall * trunk * 0.45, bend.z * 0.2), fork], [thick * 1.5, thick, thick * 0.8], 7, { repeat: 3, shade: [0.55, 0.75], sway: 0.02 });
  const middle = v(bend.x, tall * (trunk + 1) * 0.5, bend.z);
  for (let c = 0; c < clumps; c++) {
    const a = c * 2.39996 + rnd.range(-0.25, 0.25);
    const f = (c + 0.5) / clumps;
    const r = spread * Math.sqrt(1 - (f * 2 - 1) ** 2 * 0.75) * rnd.range(0.55, 0.95) * (c === clumps - 1 ? 0.15 : 1);
    const height = tall * (low + (1 - low) * (f * 0.92)) - r * (1 - flat) * 0.4;
    const centre = v(bend.x + Math.cos(a) * r, height, bend.z + Math.sin(a) * r);
    const knee = fork.clone().lerp(centre, 0.5).add(v(0, -r * 0.12, 0));
    s.stem(bark, [fork, knee, centre], [thick * 0.5, thick * 0.3, thick * 0.12], 4, { sway: 0.08, shade: [0.5, 0.6] });
    const dome = middle.clone().lerp(centre, 0.6);
    for (let i = 0; i < 3; i++) {
      const b = (i * Math.PI) / 3 + c;
      s.leaf(cell, centre.clone().add(v(0, -size * 0.95, 0)), UP, around(b), { length: size * 1.8, width: size * 2, dome, face: 0.1, sway: [0.08, 0.1], shade: [0.3, 0.42 + 0.1 * f], flip: i === 1 });
    }
    for (let i = 0; i < perClump; i++) {
      const b = i * 2.39996 + c;
      const up = 1 - (1.6 * (i + 0.5)) / perClump;
      const out = around(b, 0).multiplyScalar(Math.sqrt(1 - up * up)).setY(up * flat + 0.08);
      const root = centre.clone().addScaledVector(out, size * rnd.range(0.25, 0.7));
      const lie = out.clone().normalize().multiplyScalar(0.75).add(v(rnd.range(-1, 1), rnd.range(-0.7, 0.6), rnd.range(-1, 1)).multiplyScalar(0.7)).normalize();
      const across = lie.clone().cross(v(rnd.range(-1, 1), rnd.range(-1, 1), rnd.range(-1, 1)));
      s.leaf(cell, root, lie, across.lengthSq() > 0.01 ? across : sideways(b), { length: size * rnd.range(0.8, 1.25), width: size * rnd.range(0.85, 1.2), dome, face: 0.2, droop: size * 0.12, sway: [0.08, 0.17], shade: [0.52 + 0.14 * f + up * 0.08, 0.74 + 0.26 * f + up * 0.12], flip: rnd.chance(0.5) });
    }
  }
  return s.done();
}

function bamboo(seed) {
  const rnd = random(seed);
  const s = sheet();
  const centre = v(0, 4, 0);
  for (let i = 0; i < 17; i++) {
    const a = i * 2.39996;
    const tall = rnd.range(7.5, 11.5);
    const reach = rnd.range(1.2, 4.2) * (0.4 + i / 17);
    const root = around(a, 0).multiplyScalar(0.12 + 0.05 * i);
    const path = [0, 0.3, 0.6, 0.85, 1].map((f) => root.clone().addScaledVector(around(a), reach * f ** 2.4).setY(tall * (f - 0.16 * f ** 4 * (reach / 3)) - 0.2));
    s.stem('culm', path, [0.055, 0.05, 0.04, 0.025, 0.01], 3, { sway: 0.5, repeat: 5, shade: [0.5, 0.95] });
    for (let k = 0; k < 6; k++) {
      const f = 0.42 + 0.58 * ((k + rnd()) / 6);
      const at = root.clone().addScaledVector(around(a), reach * f ** 2.4).setY(tall * (f - 0.16 * f ** 4 * (reach / 3)) - 0.2);
      const b = rnd.range(0, 6.3);
      const size = rnd.range(1.5, 2.4);
      s.leaf('bamboo', at, around(b, rnd.range(-0.3, 0.5)), sideways(b).applyAxisAngle(around(b), rnd.range(-0.8, 0.8)), { length: size, width: size, droop: size * 0.32, steps: 2, dome: centre, sway: [0.5 * f * f, 0.5 * f * f + 0.12], shade: [0.55, 1.05], flip: rnd.chance(0.5) });
    }
  }
  return s.done();
}

// `reach` and `most` say how far and how many are drawn as models. `far` thins and widens the cards used beyond that.
// `radius` keeps plants apart from buildings, `foot` is how far they spread near the ground. `shadow` is only for what throws a shadow worth its cost.
// `crown` drops leaf sprays seen edge-on.
export const PLANTS = {
  cogonA: { ...GRASS, make: () => grass('cogonA', { height: 1.5, width: 1.9 }), far: 3, radius: 0.5, foot: 1 },
  cogonB: { ...GRASS, make: () => grass('cogonB', { height: 1.2, width: 2, lean: 0.24 }), far: 3, radius: 0.5, foot: 1.1 },
  plumes: { ...GRASS, most: 700, make: () => grass('plumes', { height: 1.9, width: 1.8 }), far: 2, radius: 0.5, foot: 0.95 },
  weeds: { ...GRASS, most: 1500, make: () => bush('weeds', { radius: 0.4, height: 0.5, cards: 6, size: 0.62, base: 0, seed: 3 }), far: 0, radius: 0.4, foot: 0.9 },
  fern: { ...GRASS, most: 900, make: fern, far: 0, radius: 0.6, foot: 1.1 },
  gabi: { ...GRASS, most: 300, make: gabi, far: 0, radius: 0.6, foot: 1.15 },
  thicket: { ...BUSH, most: 1600, make: thicket, radius: 0.7, foot: 1.8 },
  shrub: { ...BUSH, make: () => bush('broad', { radius: 1.1, height: 1.7, cards: 20, size: 1.15, seed: 5 }), radius: 1.2, foot: 1.75, shadow: true },
  cassava: { ...BUSH, make: () => bush('cassava', { radius: 0.9, height: 1.8, cards: 14, size: 1.2, base: 0.3, seed: 9 }), radius: 1, foot: 1.8, shadow: true },
  bougainvillea: { ...BUSH, most: 60, make: () => bush('bougainvillea', { radius: 1.2, height: 1.9, cards: 22, size: 1.2, seed: 6 }), radius: 1.2, foot: 1.8, shadow: true },
  vines: { reach: 130, most: 900, far: 0, make: vines, radius: 1.6, foot: 2.4 },
  turf: { reach: 130, most: 1500, far: 0, make: turf, radius: 0.3, foot: 2.4 },
  banana: { ...TREE, make: () => banana(4), radius: 1.6, foot: 1.2, shadow: true },
  coconut: { ...TREE, most: 100, make: () => coconut(8), radius: 1, foot: 0.3, shadow: true },
  bamboo: { ...TREE, most: 100, make: () => bamboo(2), radius: 2, foot: 1, shadow: true },
  mango: { ...TREE, make: () => tree({ seed: 11, cell: 'glossy', bark: 'barkDark', tall: 8.5, trunk: 0.3, spread: 3.5, clumps: 20, perClump: 24, size: 0.95, thick: 0.24, low: 0.36 }), radius: 2.4, foot: 0.4, shadow: true, crown: true },
  narra: { ...TREE, make: () => tree({ seed: 23, cell: 'broad', bark: 'barkDark', tall: 11, trunk: 0.42, spread: 3.7, clumps: 21, perClump: 24, size: 1, thick: 0.22, low: 0.45 }), radius: 2.4, foot: 0.4, shadow: true, crown: true },
  ipil: { ...TREE, make: () => tree({ seed: 31, cell: 'feather', bark: 'barkPale', tall: 8, trunk: 0.38, spread: 3.3, clumps: 18, perClump: 20, size: 1.1, thick: 0.13, flat: 0.55, low: 0.5 }), radius: 1.6, foot: 0.3, shadow: true, crown: true },
  lauan: { ...TREE, most: 100, make: () => tree({ seed: 47, cell: 'broad', bark: 'barkPale', tall: 17, trunk: 0.62, spread: 4.2, clumps: 21, perClump: 24, size: 1.2, thick: 0.3, low: 0.64 }), radius: 2, foot: 0.5, shadow: true, crown: true },
};
