// Everything that stands beside the road. plan.js decides where, scatter.js plants, the rest draws.
import * as THREE from 'three';
import { CHUNK } from '../config.js';
import { DETAIL, KM_START } from './config.js';
import { bunting, raise } from './buildings.js';
import { createFoliage, loadLeaves } from './foliage.js';
import { barrier, pole, post, wires } from './furniture.js';
import { hillForest } from './hills.js';
import { leadIn } from './lead.js';
import { createMesher, loadSurfaces } from './mesher.js';
import { createPlan } from './plan.js';
import { PLANTS } from './plants.js';
import { random } from './random.js';
import { scatter } from './scatter.js';
import { drawSigns } from './signs.js';

// Shapes for the built things of one chunk. Yields between them. Also used by the tests.
export function* construct(route, plan, { index, from, to }) {
  const solid = createMesher();
  const signs = createMesher();
  const lines = [];
  const inside = (s) => s >= from && s < to;
  for (const b of plan.barriers) {
    if (b.to <= from || b.from >= to) continue;
    yield* barrier(solid, route, { ...b, from: Math.max(from, b.from), to: Math.min(to, b.to), first: inside(b.from), last: b.to > from && b.to <= to });
    yield;
  }
  for (const o of plan.posts) {
    if (!inside(o.s)) continue;
    post(solid, signs, o, route.groundHeight(o.x, o.z));
    yield;
  }
  for (const [i, o] of plan.poles.entries()) {
    if (!inside(o.s)) continue;
    pole(solid, o, i);
    if (plan.poles[i + 1]) wires(o, plan.poles[i + 1], lines);
    yield;
  }
  for (const f of plan.features) {
    if (!inside(f.s)) continue;
    yield* raise(solid, signs, f, random(f.seed * 31 + 5), route.groundHeight);
    yield;
  }
  // Fiesta flags across the village street, well above any truck.
  for (const v of plan.villages) {
    for (let s = v.from + 40; s < v.to - 20; s += 34) {
      if (!inside(s)) continue;
      const [a, b] = [-6.4, 6.4].map((d) => route.place(s + d, d, {}));
      solid.origin(0, 0, 0);
      bunting(solid, [a.x, a.y + 6.3, a.z], [b.x, b.y + 6.3, b.z], 0.55, random(index + s));
      for (const e of [a, b]) solid.tube([[e.x, e.y - 0.6, e.z], [e.x, e.y + 6.35, e.z]], 0.045, 5, { layer: 'bamboo' });
      yield;
    }
  }
  return { solid, signs, lines };
}

// Where the plants are drawn around. Not the bike's smoothed `view`: that is only set after the roadside's first update,
// and the picture behind the menu never gets a second one.
export const viewer = ({ bike, camera }) => bike?.position ?? camera.position;

export async function create(ctx) {
  const { route, scene, streamer, renderer } = ctx;
  const plan = createPlan(route);
  ctx.roadside = { barriers: plan.barriers.map(({ from, to, side, offset }) => ({ from, to, side, offset })) };
  if (ctx.headless) return {};

  const [textures, solidMaterial] = await Promise.all([loadLeaves(ctx.loading), loadSurfaces(ctx.loading)]);
  const signMaterial = new THREE.MeshStandardMaterial({ map: drawSigns(KM_START), roughness: 0.55, metalness: 0 });
  const wireMaterial = new THREE.LineBasicMaterial({ color: 0x15171a });
  const foliage = createFoliage({ scene, renderer, textures });
  ctx.roadside.flattenTrees = foliage.flattenTrees;
  for (const tile of hillForest(route)) {
    const steps = foliage.flat(tile);
    let step = steps.next();
    while (!step.done) step = steps.next();
    scene.add(Object.assign(step.value, { name: 'hills' }));
  }

  const outside = leadIn(route);
  const details = new Map(); // chunk index -> meshes only drawn near enough to read
  streamer.add({
    name: 'roadside',
    *build(chunk) {
      const object = new THREE.Group();
      const made = [];
      const add = (geometry, material, Kind = THREE.Mesh) => {
        const mesh = new Kind(geometry, material);
        mesh.receiveShadow = true;
        made.push(geometry);
        object.add(mesh);
        return mesh;
      };
      const gardens = [yield* scatter(route, plan, chunk)];
      for (const piece of outside.pieces(chunk)) {
        yield;
        gardens.push(yield* scatter(outside.route, plan, piece));
      }
      yield;
      const seen = new Map();
      const distant = gardens.flatMap(({ list }) => list).filter(({ name }) => {
        const { far = 1 } = PLANTS[name];
        const n = (seen.get(name) ?? -1) + 1;
        seen.set(name, n);
        return far && n % far === 0;
      }).map((o) => {
        const wide = (PLANTS[o.name].far ?? 1) > 1 && o.scale > 0.65 ? 1.7 : 1; // one card for a few tufts, but never over the road
        return { ...o, width: o.scale * wide, height: o.high * (wide > 1 ? 1.1 : 1), near: true };
      });
      yield;
      const cards = yield* foliage.flat(distant);
      made.push(cards.geometry);
      object.add(cards);
      yield;
      const { solid, signs, lines } = yield* construct(route, plan, chunk);
      const built = solid.empty ? null : add(yield* solid.done(), solidMaterial);
      if (built) {
        built.onBeforeShadow = () => built.geometry.setDrawRange(0, built.geometry.userData.casting);
        built.onAfterShadow = () => built.geometry.setDrawRange(0, Infinity);
      }
      yield;
      const small = []; // not worth a draw call from far away
      if (!signs.empty) small.push(add(yield* signs.done(), signMaterial));
      if (lines.length) small.push(add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)), wireMaterial, THREE.LineSegments));
      details.set(chunk.index, small);
      for (const garden of gardens) foliage.plant(garden);
      return {
        object,
        setNear(on) { if (built) built.castShadow = on; },
        dispose() {
          for (const garden of gardens) foliage.remove(garden);
          details.delete(chunk.index);
          for (const geometry of made) geometry.dispose();
        },
      };
    },
  });
  return {
    update(dt) {
      foliage.update(dt, viewer(ctx));
      const here = (ctx.bike?.s ?? 0) / CHUNK.length;
      for (const [index, meshes] of details) for (const mesh of meshes) mesh.visible = index > here - 1 - DETAIL.behind && index < here + DETAIL.ahead;
    },
  };
}
