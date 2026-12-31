import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bake } from '../src/vehicles/bake.js';
import { VEHICLES } from '../src/vehicles/config.js';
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
