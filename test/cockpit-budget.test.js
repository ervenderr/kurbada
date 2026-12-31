import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RIGS } from '../src/cockpit/config.js';
import { buildCockpit } from '../src/cockpit/model.js';
import { SHADOW_ONLY } from '../src/core/renderer.js';

const LIMIT = { calls: 40, triangles: 150e3 }; // CONTRACT.md, with the shadow passes and without the mirrors' pictures
const SHADOW_PASSES = 2; // on the road and on the cockpit itself

// Dials and labels are painted on a canvas, which Node lacks and this test does not look at.
const pen = new Proxy({}, { get: (_, key) => (key === 'measureText' ? () => ({ width: 1 }) : () => pen), set: () => true });
globalThis.document ??= { createElement: () => ({ getContext: () => pen, style: {} }) };

for (const kind of Object.keys(RIGS)) {
  test(`${kind}: the cockpit keeps to its share of draw calls and triangles`, (t) => {
    const { group, head, screens } = buildCockpit(kind);
    const sum = { calls: screens.length, triangles: screens.length * 2 }; // the instrument screens, which index.js adds
    group.traverse((o) => {
      if (!o.isMesh || o === head) return;
      const times = o.layers.isEnabled(SHADOW_ONLY) ? SHADOW_PASSES : 1;
      sum.calls += times;
      sum.triangles += times * (o.geometry.index.count / 3);
    });
    t.diagnostic(`${sum.calls} calls, ${sum.triangles} triangles`);
    assert.ok(sum.calls <= LIMIT.calls && sum.triangles <= LIMIT.triangles, `${sum.calls} calls, ${sum.triangles} triangles`);
  });
}
