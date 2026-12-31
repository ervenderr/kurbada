// Repeatable random numbers and smooth noise.
export function hash(i, j = 0) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export function smoothstep(a, b, v) {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

// -1..1, one bump per unit.
export function noise(x, z = 0) {
  const i = Math.floor(x);
  const j = Math.floor(z);
  const u = fade(x - i);
  const v = fade(z - j);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v) * 2 - 1;
}
