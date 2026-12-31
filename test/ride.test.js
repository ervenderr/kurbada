import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STEP } from '../src/config.js';
import { BIKES } from '../src/bike/config.js';
import { create as createBike } from '../src/bike/index.js';
import { createAutopilot } from '../src/core/autopilot.js';
import { headless } from './world.js';

for (const kind of Object.keys(BIKES)) {
  test(`the autopilot rides the whole road on the ${kind} without leaving its lane`, () => {
    const ctx = headless();
    ctx.settings.bike = kind;
    const module = createBike(ctx);
    const drive = createAutopilot({ route: ctx.route });
    let worst = 0;
    let steps = 0;
    while (ctx.bike.s < ctx.route.length - 60 && steps < 60 * 1500) {
      drive(ctx.bike, ctx.input);
      module.fixedUpdate(STEP.dt);
      if (steps > 300) worst = Math.max(worst, Math.abs(ctx.bike.offset - ctx.route.laneWidth / 2));
      steps++;
    }
    assert.ok(ctx.bike.s >= ctx.route.length - 60, `stuck at ${ctx.bike.s.toFixed(0)} m`);
    assert.ok(worst < 1.4, `drifted ${worst.toFixed(2)} m from the lane centre`);
    assert.equal(ctx.bike.state, 'riding');
  });
}
