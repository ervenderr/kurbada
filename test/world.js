// The real route without a browser, plus a ctx for headless module tests.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createEvents } from '../src/core/events.js';
import { createRoute } from '../src/road/route.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url));
export function realRoute() {
  const bin = read('public/route/heights.bin');
  return createRoute(JSON.parse(read('public/route/route.json')), new Int16Array(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length)));
}
export const sourceLine = () => JSON.parse(read('tools/data/source-line.json'));

export function headless(route = realRoute()) {
  const input = { throttle: 0, brake: 0, steer: 0, lookX: 0, lookY: 0, take: () => false };
  return { headless: true, route, input, events: createEvents(), scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), bike: null, traffic: null, streamer: null, settings: { bike: 'underbone' } };
}
