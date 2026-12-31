import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHUNK } from '../src/config.js';
import { LAND, PROFILE } from '../src/road/config.js';
import { buildFar, buildGround, buildStrip, buildStuds, divide, run } from '../src/road/mesh.js';
import { CONCRETE, bump, isConcrete } from '../src/road/profile.js';
import { realRoute } from './world.js';

const route = realRoute();
const chunks = divide(route, CHUNK.length);
const HAIRPIN = Math.floor(6300 / CHUNK.length);

function* triangles({ x, z, position, index }) {
  const v = (i) => [position[i * 3] + x, position[i * 3 + 1], position[i * 3 + 2] + z];
  for (let i = 0; i < index.length; i += 3) yield [v(index[i]), v(index[i + 1]), v(index[i + 2])];
}
const facing = ([a, b, c]) => (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); // y of the normal
const flat = (t) => Math.abs(facing(t)) < 1e-3; // vertical flaps

test('the ground agrees with the strip where they meet, on both sides, all the way', () => {
  let worst = 0;
  let sum = 0;
  let n = 0;
  for (let s = 1; s < route.length; s += 3) {
    for (const side of [-1, 1]) {
      const p = route.place(s, side * PROFILE.half);
      const off = Math.abs(route.land.height(p.x, p.z) - p.y);
      worst = Math.max(worst, off);
      sum += off;
      n++;
    }
  }
  assert.ok(worst < 0.15 && sum / n < 0.02, `worst ${worst.toFixed(3)} m, mean ${(sum / n).toFixed(3)} m`);
});

test('groundHeight is the height of the drawn mesh, hairpin included', () => {
  for (const k of [2, HAIRPIN, 31]) {
    const { from, to, squares } = chunks[k];
    let worst = 0;
    const strip = run(buildStrip(route, from, to));
    for (const mesh of [run(buildGround(route, squares, 1)), strip]) {
      for (const t of triangles(mesh)) {
        if (flat(t)) continue;
        const [x, y, z] = [0, 1, 2].map((a) => (t[0][a] + t[1][a] + t[2][a]) / 3);
        const near = route.project(x, z);
        if (near && Math.abs(near.offset) > PROFILE.half - 0.02 && Math.abs(near.offset) < PROFILE.half + 0.3) continue; // the seam, tested above
        if (mesh === strip && near && Math.abs(near.offset) > PROFILE.half) {
          assert.ok(route.groundHeight(x, z) > y - 0.03, 'the hidden edge of the strip shows'); // it only fills gaps
          continue;
        }
        worst = Math.max(worst, Math.abs(route.groundHeight(x, z) - y));
      }
    }
    assert.ok(worst < 0.1, `chunk ${k}: ${worst.toFixed(3)} m`);
  }
});

test('no ground covers the road strip and every triangle faces up', () => {
  for (const [k, { from, to, squares }] of chunks.entries()) {
    for (const every of [1, 2]) {
      for (const t of triangles(run(buildGround(route, squares, every)))) {
        if (flat(t)) continue;
        assert.ok(facing(t) > 0, `chunk ${k} has a triangle facing down`);
        const near = route.project((t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3);
        assert.ok(!near || Math.abs(near.offset) > PROFILE.half - 0.3, `chunk ${k}: ground at offset ${near?.offset}`);
      }
    }
    for (const t of triangles(run(buildStrip(route, from, to)))) assert.ok(facing(t) > 0, `chunk ${k}: road facing down`);
    for (const t of triangles(buildStuds(route, from, to))) assert.ok(facing(t) > 0, `chunk ${k}: stud facing down`);
  }
});

test('squares belong to one chunk each and the far ground fills the rest', () => {
  const owned = chunks.reduce((n, c) => n + c.squares.length, 0);
  assert.equal(owned, route.land.corridor.size);
  let area = 0;
  for (const mesh of buildFar(route)) if (mesh) for (const t of triangles(mesh)) if (!flat(t)) area += facing(t) / 2;
  assert.ok(Math.abs(area + owned * LAND.cell ** 2 - 20480 * 15360) < 1, `${area}`);
});

test('the far ground knows how far the road is, so it can look like forest where no trees are drawn', () => {
  let seen = 0;
  for (const mesh of buildFar(route)) {
    if (!mesh) continue;
    for (let i = 0; i < mesh.position.length / 3; i += 97) {
      const [x, z] = [mesh.position[i * 3] + mesh.x, mesh.position[i * 3 + 2] + mesh.z];
      let real = Infinity;
      for (let k = 0; k < route.line.count; k++) real = Math.min(real, Math.hypot(route.line.X[k] - x, route.line.Z[k] - z));
      if (real < 200) continue;
      assert.ok(Math.abs(mesh.extra.ground[i * 2] - real) < 50, `${mesh.extra.ground[i * 2]} for ${real}`);
      seen++;
    }
  }
  assert.ok(seen > 100);
});

test('the ground is never much steeper than its banks, so there are no cliffs or spikes', () => {
  for (let s = 5; s < route.length; s += 11) {
    for (const offset of [-60, -30, -20, -14, -10, 10, 14, 20, 30, 60]) {
      const a = route.place(s, offset);
      const step = Math.abs(route.groundHeight(a.x + 1, a.z) - route.groundHeight(a.x, a.z));
      assert.ok(step < 3.2, `${step.toFixed(2)} m step at ${s}, ${offset}`);
    }
  }
});

test('bumps are small, smooth and zero off the road', () => {
  for (const [a, b] of CONCRETE) assert.ok(b > a);
  assert.ok(isConcrete(CONCRETE[2][0]) && !isConcrete(CONCRETE[2][0] - 1));
  for (let s = 0; s < 3000; s += 0.05) {
    const h = bump(s, 1.75);
    assert.ok(Math.abs(h) < 0.02 && Math.abs(bump(s + 0.05, 1.75) - h) < 0.0025, `at ${s}`);
  }
  assert.equal(bump(100, 9), 0);
  assert.equal(bump(NaN, 0), 0);
});
