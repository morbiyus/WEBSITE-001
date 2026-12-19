// Noise for the nərd board renderer: hashed gradient noise (no visible period),
// fractal sums and cell noise. Everything is seeded, so a render is repeatable.

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export function hash(x, y, seed = 0) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return (h ^ (h >>> 15)) >>> 0;
}
/** A repeatable random number in [0, 1) for a cell. */
export const rnd = (x, y = 0, seed = 0) => hash(x, y, seed) / 4294967296;

const GX = [1, -1, 1, -1, 1.35, -1.35, 0, 0];
const GY = [1, 1, -1, -1, 0, 0, 1.35, -1.35];
const grad = (x, y, seed, dx, dy) => { const h = hash(x, y, seed) & 7; return GX[h] * dx + GY[h] * dy; };

/** Gradient noise, about -1..1. */
export function n2(x, y, seed = 0) {
  const X = Math.floor(x); const Y = Math.floor(y);
  const dx = x - X; const dy = y - Y;
  const u = dx * dx * dx * (dx * (dx * 6 - 15) + 10);
  const v = dy * dy * dy * (dy * (dy * 6 - 15) + 10);
  const a = grad(X, Y, seed, dx, dy); const b = grad(X + 1, Y, seed, dx - 1, dy);
  const c = grad(X, Y + 1, seed, dx, dy - 1); const d = grad(X + 1, Y + 1, seed, dx - 1, dy - 1);
  return mix(mix(a, b, u), mix(c, d, u), v) * 1.25;
}

export function fbm(x, y, seed = 0, octaves = 4, gain = 0.5) {
  let sum = 0; let amp = 1; let total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += n2(x, y, seed + i) * amp;
    total += amp; amp *= gain; x = x * 2.03 + 17.1; y = y * 2.03 - 9.7;
  }
  return sum / total;
}

/** Cell noise: [distance to the nearest point, to the second nearest, the nearest cell's random]. */
export const cell = [0, 0, 0];
export function worley(x, y, seed = 0) {
  const X = Math.floor(x); const Y = Math.floor(y);
  let f1 = 9; let f2 = 9; let id = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const h = hash(X + i, Y + j, seed);
      const dx = X + i + (h & 1023) / 1023 - x;
      const dy = Y + j + ((h >>> 10) & 1023) / 1023 - y;
      const d = dx * dx + dy * dy;
      if (d < f1) { f2 = f1; f1 = d; id = (h >>> 20) / 4096; } else if (d < f2) f2 = d;
    }
  }
  cell[0] = Math.sqrt(f1); cell[1] = Math.sqrt(f2); cell[2] = id;
  return cell;
}
