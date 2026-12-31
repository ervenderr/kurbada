import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bake } from '../src/vehicles/bake.js';
import { VEHICLES } from '../src/vehicles/config.js';
import { RECTS, plateShift } from '../src/vehicles/decals.js';
import { KINDS } from '../src/traffic/config.js';

test('every model stands on the ground, fits its collision box and gets cheaper with distance', () => {
  for (const { models } of Object.values(KINDS)) for (const model of Object.keys(models)) assert.ok(VEHICLES[model], model);
  for (const [model, { half, height }] of Object.entries(VEHICLES)) {
    const sizes = [0, 1, 2].map((level) => {
      const { body } = bake(model, level);
      body.computeBoundingBox();
      const { min, max } = body.boundingBox;
      assert.ok(body.attributes.position.array.every(Number.isFinite) && body.attributes.normal.array.every(Number.isFinite), `${model} has broken vertices`);
      if (level < 2) assert.ok(Math.abs(min.y) < 0.02, `${model} stands at ${min.y}`);
      assert.ok(max.x < half.x + 0.25 && max.z < half.z + 0.2 && -min.z < half.z + 0.2 && Math.abs(max.y - height) < 0.35, `${model} is ${max.x.toFixed(2)} x ${max.y.toFixed(2)} x ${max.z.toFixed(2)}`);
      return body.index.count / 3;
    });
    assert.ok(sizes[0] < 42000 && sizes[1] < 9000 && sizes[2] < 120, `${model}: ${sizes}`);
  }
});

test('number plates differ from vehicle to vehicle and stay inside the sign texture', () => {
  for (const [model, { sign }] of Object.entries(VEHICLES)) {
    const { info, uv } = bake(model, 0).body.attributes;
    const on = [...Array(info.count).keys()].filter((i) => info.getY(i) === -1);
    assert.ok(on.length >= 4, `${model} has no plate`);
    const { plates: [, across, down] } = RECTS[sign];
    const shifts = Array.from({ length: across * down }, (_, n) => plateShift(sign, n));
    assert.equal(new Set(shifts.map(String)).size, shifts.length);
    for (const [du, dv] of shifts) for (const i of on) assert.ok(uv.getX(i) + du <= 1 && uv.getY(i) + dv >= 0, model);
  }
});
