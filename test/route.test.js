import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROUTE } from '../src/config.js';
import { joinHighway, limitGrade } from '../tools/build-route.mjs';
import { realRoute, sourceLine } from './world.js';

const route = realRoute();

test('the road stays within 3 m of the mapped line and keeps its length', () => {
  const line = sourceLine();
  let worst = 0;
  for (let i = 0; i < line.length; i += 2) worst = Math.max(worst, Math.abs(route.project(line[i], line[i + 1]).offset));
  assert.ok(worst < 3, `worst ${worst.toFixed(2)} m`);
  assert.ok(Math.abs(route.length / route.sourceLength - 1) < 0.01, `${route.length} m`);
});

test('no slope over the limit and no step in the surface', () => {
  for (let s = 0; s < route.length - 2; s += 1) {
    assert.ok(Math.abs(route.at(s).grade) <= 0.15, `slope at ${s}`);
    assert.ok(Math.abs(route.at(s + 2).grade - route.at(s).grade) < 0.02, `kink at ${s}`);
  }
});

test('place and project are inverses, right is positive', () => {
  for (let s = 50; s < route.length - 50; s += 173) {
    const p = route.place(s, 2.5);
    const back = route.project(p.x, p.z, s);
    assert.ok(Math.abs(back.offset - 2.5) < 0.1 && Math.abs(back.s - s) < 1.5, `at ${s}: ${back.s} ${back.offset}`);
  }
});

test('the ground meets the road', () => {
  for (let s = 0; s < route.length; s += 97) {
    const p = route.place(s, ROUTE.laneWidth);
    assert.ok(Math.abs(route.groundHeight(p.x, p.z) - p.y) < 0.35, `at ${s}`);
  }
});

test('slope limiting and bad input', () => {
  const out = limitGrade([0, 0, 50, 0, 0], 10, 0.1);
  for (let i = 1; i < out.length; i++) assert.ok(Math.abs(out[i] - out[i - 1]) <= 1 + 1e-9);
  assert.throws(() => joinHighway({}), /elements/);
  assert.throws(() => joinHighway({ elements: [] }), /No ways/);
});
