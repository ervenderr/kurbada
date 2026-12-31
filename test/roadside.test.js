import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHUNK } from '../src/config.js';
import { BARRIER, CLEAR } from '../src/roadside/config.js';
import { construct, create } from '../src/roadside/index.js';
import { createPlan, sightSetback } from '../src/roadside/plan.js';
import { PLANTS } from '../src/roadside/plants.js';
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

test('barriers are published for collisions, inside the road and never overlapping on a side', async () => {
  const ctx = headless();
  await create(ctx);
  const { barriers } = ctx.roadside;
  assert.ok(barriers.length > 3);
  for (const side of [1, -1]) {
    let last = -1;
    for (const b of barriers.filter((o) => o.side === side)) {
      assert.ok(b.from >= last && b.to > b.from && b.to <= route.length, JSON.stringify(b));
      last = b.to;
    }
  }
});

test('no plant stands on any part of the road or its shoulder, and all stand on the ground', () => {
  for (const { list } of gardens) {
    for (const o of list) {
      assert.ok(distance(o.x, o.z) > CLEAR, `${o.name} at ${o.x.toFixed()}, ${o.z.toFixed()}`);
      assert.ok(Math.abs(o.y - route.groundHeight(o.x, o.z)) < 0.2);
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

test('posts and poles stand off the lanes', () => {
  for (const o of [...plan.posts, ...plan.poles]) assert.ok(distance(o.x, o.z) >= BARRIER.offset - 0.5, `${o.kind ?? 'pole'} at ${o.s}`);
});

test('nothing solid that is built reaches over the lanes below 4.5 m', () => {
  for (let i = 0; i < count; i++) {
    const { solid } = run(construct(route, plan, chunk(i)));
    if (solid.empty) continue;
    const { position } = solid.done().attributes;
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
  assert.deepEqual(again.list, gardens[7].list);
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

test('building a chunk hands back control often', () => {
  let worst = [];
  const steps = scatter(route, plan, chunk(12));
  for (let done = false; !done;) {
    const began = performance.now();
    done = steps.next().done;
    worst.push(performance.now() - began);
  }
  worst.sort((a, b) => b - a);
  assert.ok(worst[2] < 2, `${worst[2].toFixed(2)} ms`); // a stray pause of the machine may spoil one or two
});
