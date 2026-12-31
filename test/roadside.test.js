import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { create as createBike } from '../src/bike/index.js';
import { CHUNK } from '../src/config.js';
import { raise } from '../src/roadside/buildings.js';
import { BARRIER, CLEAR, POLE } from '../src/roadside/config.js';
import { barrier, pole } from '../src/roadside/furniture.js';
import { construct, create, viewer } from '../src/roadside/index.js';
import { leadIn } from '../src/roadside/lead.js';
import { createMesher } from '../src/roadside/mesher.js';
import { createPlan, sightSetback } from '../src/roadside/plan.js';
import { PLANTS } from '../src/roadside/plants.js';
import { random } from '../src/roadside/random.js';
import { scatter } from '../src/roadside/scatter.js';
import { headless, realRoute } from './world.js';

const route = realRoute();
const plan = createPlan(route);
const count = Math.ceil(route.length / CHUNK.length);
const chunk = (index) => ({ index, from: index * CHUNK.length, to: Math.min(route.length, (index + 1) * CHUNK.length) });
function run(steps) {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}
const gardens = Array.from({ length: count }, (_, i) => run(scatter(route, plan, chunk(i))));
const distance = (x, z) => Math.abs(route.project(x, z, undefined, 90)?.offset ?? 90);

test('barriers are published at once: sorted, valid, and where the rails are drawn', async () => {
  const ctx = headless();
  await create(ctx);
  const { barriers } = ctx.roadside;
  assert.ok(barriers.length > 3 && barriers.length < 300, `${barriers.length} barriers`);
  assert.deepEqual(barriers.map((b) => b.from), barriers.map((b) => b.from).sort((a, b) => a - b));
  const p = {};
  for (const side of [1, -1]) {
    let last = 0;
    for (const b of barriers.filter((o) => o.side === side)) {
      assert.deepEqual(Object.keys(b).sort(), ['from', 'offset', 'side', 'to']);
      assert.ok(b.from >= last && b.to > b.from && b.to <= route.length, JSON.stringify(b));
      assert.ok(b.offset * side > route.halfWidth + 1 && b.offset * side < BARRIER.offset, JSON.stringify(b));
      last = b.to;
      for (let s = b.from; s < b.to; s += 2) {
        route.place(s, b.offset, p);
        assert.ok(distance(p.x, p.z) > 4.9, `a rail at ${s} is on another part of the road`);
        assert.ok(route.place(s, side * 5.05, p).y - route.place(s, side * 5.6, {}).y < 0.1, `a rail at ${s} stands in the ditch`);
      }
    }
  }
  // the drawn shapes reach the published face and go no further
  for (const b of plan.barriers) {
    const from = Math.max(b.from, b.to - 30);
    const solid = createMesher();
    run(barrier(solid, route, { ...b, from, first: false, last: false }));
    const { position } = run(solid.done()).attributes;
    let face = Infinity;
    for (let k = 0; k < position.count; k++) face = Math.min(face, b.side * route.project(position.getX(k), position.getZ(k), (from + b.to) / 2).offset);
    assert.ok(Math.abs(face - Math.abs(b.offset)) < 0.08, `${b.kind} at ${b.from}: ${face.toFixed(3)} for ${b.offset}`);
  }
});

// How far each plant spreads below knee height, measured from its model.
const spread = Object.fromEntries(Object.entries(PLANTS).map(([name, { make }]) => {
  const { position } = make().attributes;
  let far = 0;
  for (let i = 0; i < position.count; i++) if (position.getY(i) < 1.2) far = Math.max(far, Math.hypot(position.getX(i), position.getZ(i)));
  return [name, far];
}));

test('no plant stands on any part of the road or its shoulder, and all stand on the ground', () => {
  for (const { list } of gardens) {
    for (const o of list) {
      assert.ok(distance(o.x, o.z) > CLEAR + spread[o.name] * o.scale - 0.02, `${o.name} at ${o.x.toFixed()}, ${o.z.toFixed()}`);
      assert.ok(Math.abs(o.y - route.groundHeight(o.x, o.z)) < 0.2);
    }
  }
});

test('plants are drawn around the bike before its first update, as behind the menu', async () => {
  const ctx = headless();
  await create(ctx);
  createBike(ctx);
  const eye = viewer(ctx);
  assert.ok(distance(eye.x, eye.z) < 5, `${eye.x}, ${eye.z}`);
});

test('the road drawn before the start and past the finish is planted too, clear of its lanes', () => {
  const outside = leadIn(route);
  const { X, Z, first, end, count: rows } = route.line;
  const ends = [chunk(0), chunk(count - 1)].map((c) => outside.pieces(c));
  assert.deepEqual(outside.pieces(chunk(5)), []);
  for (const [k, [from, to]] of [[0, first], [end, rows - 1]].entries()) {
    const middle = Math.round((from + to) / 2);
    const list = ends[k].flatMap((piece) => run(scatter(outside.route, plan, piece)).list);
    for (let i = from; i < to; i += 10) assert.ok(list.filter((o) => Math.hypot(o.x - X[i], o.z - Z[i]) < 25).length > 60, `bare at row ${i}`);
    for (const o of list) {
      const away = Math.abs(route.line.nearestFrom(middle, o.x, o.z, 260).offset);
      assert.ok(away > CLEAR + spread[o.name] * o.scale - 0.02, `${o.name} ${away.toFixed(2)} m from the line`);
    }
  }
});

test('the folds of a rail throw no shadow on each other', () => {
  const solid = createMesher();
  const rail = plan.barriers.find((b) => b.kind !== 'concrete');
  const from = Math.ceil(rail.from / 4) * 4 + 0.5;
  run(barrier(solid, route, { ...rail, from, to: from + 3, first: false, last: false })); // between two posts
  const { index, attributes: { position }, userData } = run(solid.done());
  assert.equal(index.count, solid.triangles * 3);
  const face = (from, to) => {
    let near = Infinity;
    for (let i = from; i < to; i++) near = Math.min(near, distance(position.getX(index.getX(i)), position.getZ(index.getX(i))));
    return near;
  };
  assert.ok(face(userData.casting, index.count) < BARRIER.offset - 0.07);
  assert.ok(face(0, userData.casting) > BARRIER.offset);
});

test('rails and walls show their outer face, not their inside', () => {
  const [a, b, c, n] = Array.from({ length: 4 }, () => new THREE.Vector3());
  for (const kind of ['concrete', 'steel']) for (const side of [1, -1]) {
    const rail = plan.barriers.find((o) => o.side === side && (o.kind === 'concrete') === (kind === 'concrete'));
    assert.ok(rail, `no ${kind} rail on side ${side}`);
    const solid = createMesher();
    run(barrier(solid, route, { ...rail, to: rail.from + 3 }));
    const { index, attributes: { position, normal } } = run(solid.done());
    for (let i = 0; i < index.count; i += 3) {
      [a, b, c].forEach((v, k) => v.fromBufferAttribute(position, index.getX(i + k)));
      n.fromBufferAttribute(normal, index.getX(i));
      const face = b.sub(a).cross(c.sub(a));
      if (face.length() < 1e-6) continue; // the crease between two folds has no area
      assert.ok(face.dot(n) > 0, `${kind} rail, side ${side}, face ${i / 3}`);
    }
  }
});

test('every corner of every building is clear of the road', () => {
  assert.ok(plan.features.length > 30, `${plan.features.length} buildings`);
  for (const f of plan.features) {
    for (const u of [-0.5, 0.5]) {
      for (const t of [-0.5, 0.5]) {
        const x = f.x + Math.cos(f.yaw) * u * f.w + Math.sin(f.yaw) * t * f.d;
        const z = f.z - Math.sin(f.yaw) * u * f.w + Math.cos(f.yaw) * t * f.d;
        assert.ok(distance(x, z) > CLEAR, `${f.kind} at ${f.s}`);
      }
    }
  }
});

test('no part of a building, awning or parked bike comes within reach of the road, only level driveways do', () => {
  const p = {};
  const worst = {};
  for (const f of plan.features) {
    const [solid, signs] = [createMesher(), createMesher()];
    run(raise(solid, signs, f, random(f.seed * 31 + 5), route.groundHeight));
    for (const m of [solid, signs]) {
      const { position } = run(m.done()).attributes;
      for (let k = 0; k < position.count; k++) {
        const near = route.project(position.getX(k), position.getZ(k), undefined, 60);
        if (!near || Math.abs(near.offset) >= CLEAR) continue;
        const above = position.getY(k) - route.place(near.s, Math.sign(near.offset) * 5, p).y;
        if (above > 0.12) worst[f.kind] = Math.min(worst[f.kind] ?? CLEAR, Math.abs(near.offset));
        assert.ok(Math.abs(near.offset) > 4.9, `${f.kind} at ${f.s} covers the shoulder`);
      }
    }
  }
  assert.deepEqual(worst, {});
});

test('posts and poles stand off the lanes', () => {
  for (const o of [...plan.posts, ...plan.poles]) {
    assert.ok(distance(o.x, o.z) >= BARRIER.offset - 0.5, `${o.kind ?? 'pole'} at ${o.s}`);
    const ditch = route.place(o.s, o.side * 5.05).y - route.place(o.s, o.side * 5.6).y > 0.1;
    if (ditch) assert.ok(distance(o.x, o.z) > 6.2, `${o.kind ?? 'pole'} at ${o.s} stands in the ditch`);
  }
});

test('power poles stand upright, on slopes too', () => {
  for (const [i, o] of plan.poles.entries()) {
    const solid = createMesher();
    pole(solid, o, i);
    const { position } = run(solid.done()).attributes;
    const middle = (up) => {
      const ring = Array.from({ length: position.count }, (_, k) => k).filter((k) => Math.abs(position.getY(k) - o.y - up) < 0.02 && Math.hypot(position.getX(k) - o.x, position.getZ(k) - o.z) < 0.5);
      const [xs, zs] = [ring.map((k) => position.getX(k)), ring.map((k) => position.getZ(k))];
      return [xs, zs].map((v) => (Math.min(...v) + Math.max(...v)) / 2);
    };
    const [foot, top] = [middle(-0.8), middle(POLE.height)];
    assert.ok(Math.hypot(foot[0] - top[0], foot[1] - top[1]) < 0.05, `the pole at ${o.s} leans`);
  }
});

test('nothing solid that is built reaches over the lanes below 4.5 m', () => {
  for (let i = 0; i < count; i++) {
    const { solid } = run(construct(route, plan, chunk(i)));
    if (solid.empty) continue;
    const { position } = run(solid.done()).attributes;
    for (let k = 0; k < position.count; k++) {
      const near = route.project(position.getX(k), position.getZ(k), undefined, 60);
      if (!near || Math.abs(near.offset) > route.halfWidth + 0.4) continue;
      assert.ok(position.getY(k) - route.at(near.s).y > 4.5, `at ${near.s.toFixed(1)}, ${near.offset.toFixed(1)}`);
    }
  }
});

test('the inside of a tight bend is kept open for looking through', () => {
  assert.equal(sightSetback(1 / 30, 1), 0); // curves left, so the right is the outside
  assert.ok(sightSetback(1 / 30, -1) > 4);
  assert.ok(sightSetback(1 / 300, -1) < 1);
});

test('a chunk is the same each time it is built', () => {
  const again = run(scatter(route, plan, chunk(7)));
  assert.deepEqual(again, gardens[7]);
  const shapes = () => {
    const { solid, signs, lines } = run(construct(route, plan, chunk(12)));
    return [solid, signs].flatMap((m) => Object.values(run(m.done()).attributes).map((a) => a.array)).concat(lines);
  };
  assert.deepEqual(shapes(), shapes());
});

test('the near plants never outgrow the space kept for them', () => {
  const p = {};
  for (let s = 0; s < route.length; s += 60) {
    route.at(s, p);
    const here = Math.floor(s / CHUNK.length);
    const near = {};
    for (const g of gardens.slice(Math.max(0, here - 1), here + 2)) for (const o of g.list) if (Math.hypot(o.x - p.x, o.z - p.z) < PLANTS[o.name].reach + 7) near[o.name] = (near[o.name] ?? 0) + 1;
    for (const [name, n] of Object.entries(near)) assert.ok(n <= PLANTS[name].most, `${n} ${name} at ${s}`);
  }
});

test('near plants stay under 3000 triangles', () => {
  for (const [name, { make }] of Object.entries(PLANTS)) assert.ok(make().index.count / 3 < 3000, name);
});

test('building a chunk hands back control within a millisecond', () => {
  const built = (index) => function* steps() {
    const { solid } = yield* construct(route, plan, chunk(index));
    yield* solid.done();
  };
  const jobs = { plants: () => scatter(route, plan, chunk(12)), 'a cafe': built(24), 'a village': built(36) };
  for (const [name, job] of Object.entries(jobs)) {
    const best = []; // of several runs: the steps are the same each time, the machine's pauses are not
    for (let n = 0; n < 6; n++) {
      const steps = job();
      for (let k = 0, done = false; !done; k++) {
        const began = performance.now();
        done = steps.next().done;
        best[k] = Math.min(best[k] ?? Infinity, performance.now() - began);
      }
    }
    assert.ok(Math.max(...best) < 1, `${name}: ${Math.max(...best).toFixed(2)} ms`);
  }
});

test('signs carry no real brand names', () => {
  const source = readFileSync(new URL('../src/roadside/signs.js', import.meta.url), 'utf8').toLowerCase();
  for (const brand of ['coca', 'pepsi', 'sprite', 'royal tru', 'globe', 'smart', 'tnt', 'gcash', 'palawan', 'cebuana', 'san miguel', 'red horse', 'ginebra', 'tanduay', 'marlboro', 'petron', 'shell', 'caltex', 'seaoil', 'phoenix', 'jollibee', 'mang inasal', 'nescafe', 'milo', 'lucky me', 'honda', 'yamaha', 'suzuki', 'kawasaki', '7-eleven', 'alfamart', 'puregold', 'vulcaseal', 'michelin']) {
    assert.ok(!new RegExp(`\\b${brand}`).test(source), brand);
  }
});
