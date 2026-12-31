// Repeatable randomness: a chunk must look the same each time it is built.
export function random(seed) {
  let a = Math.imul(seed + 1, 0x9e3779b1) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(next, {
    range: (low, high) => low + (high - low) * next(),
    pick: (list) => list[Math.floor(next() * list.length)],
    chance: (p) => next() < p,
  });
}

const hash = (x, z) => {
  const h = Math.imul(Math.imul(x, 374761393) + Math.imul(z, 668265263), 1274126177);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

// Smooth 0..1 patches about `size` metres across.
export function patches(x, z, size) {
  const [u, v] = [x / size, z / size];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const ease = (t) => t * t * (3 - 2 * t);
  const [a, b] = [ease(u - i), ease(v - j)];
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
}
