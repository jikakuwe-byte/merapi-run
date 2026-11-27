// Merapi Run — deterministic randomness: one seeded generator, so the same seed always
// grows the same island details (clouds, smoke, forest patches) and every screenshot is
// reproducible. Nothing here reads the clock or the network.
/** Mulberry32: a small, fast seeded PRNG. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A smooth 0..1 noise value from integer lattice points, for forest patches and colour variation. */
export function hashNoise(ix, iz, seed = 7) {
  let h = (ix * 374761393 + iz * 668265263 + seed * 974634) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) % 10000) / 10000;
}

/** A random number in [lo, hi) from a seeded generator. */
export function range(rnd, lo, hi) {
  return lo + rnd() * (hi - lo);
}

/** Pick one element of an array with a seeded generator. */
export function pick(rnd, arr) {
  return arr[Math.floor(rnd() * arr.length) % arr.length];
}

/** Bilinear-smoothed value noise at continuous coordinates. */
export function valueNoise(x, z, seed = 7) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hashNoise(ix, iz, seed);
  const b = hashNoise(ix + 1, iz, seed);
  const c = hashNoise(ix, iz + 1, seed);
  const d = hashNoise(ix + 1, iz + 1, seed);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
