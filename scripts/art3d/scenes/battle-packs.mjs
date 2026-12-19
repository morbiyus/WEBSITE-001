// Pictures for the UC packages, from three loose coins to a full supply crate.
// The bigger the package, the bigger the thing that holds it.
import { readFileSync } from 'node:fs';
import { can, coin, crate, helmet, join, pan } from '../parts/battle.mjs';

const eagle = readFileSync(new URL('../../../js/lib/dom.js', import.meta.url), 'utf8').match(/EAGLE_PATH = '([^']+)'/)[1];
const R = 2.2; const T = 0.38;
const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Drops coins one by one; each settles in the lowest of a few spots. `inside(x, z)` is the container, `floor(x, z)` its bottom. */
function pile(n, seed, half, inside, floor = () => 0, tries = 14) {
  const rnd = random(seed); const step = 0.5; const heap = new Map(); const key = (i, j) => `${i},${j}`;
  const top = (x, z) => heap.get(key(Math.round(x / step), Math.round(z / step))) ?? floor(x, z);
  const out = [];
  while (out.length < n) {
    let best = null;
    for (let t = 0; t < tries; t++) {
      const x = (rnd() * 2 - 1) * half[0]; const z = (rnd() * 2 - 1) * half[1]; if (!inside(x, z)) { t -= 0.9; continue; }
      const spots = []; for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) { const a = i * 0.42; const b = j * 0.42; if (a * a + b * b < R * R) spots.push([a, b, top(x + a, z + b)]); }
      // lean the coin the way the heap under it leans, then rest it on its highest point
      let sx = 0; let sz = 0; let q = 0; let mean = 0; for (const [a, b, y] of spots) { sx += a * y; sz += b * y; q += a * a; mean += y; } mean /= spots.length;
      const lim = (v) => Math.max(-0.42, Math.min(0.42, v)); const gx = lim(sx / q) + (rnd() - 0.5) * 0.06; const gz = lim(sz / q) + (rnd() - 0.5) * 0.06;
      const y = Math.max(...spots.map(([a, b, h]) => h - a * gx - b * gz)) * 0.82 + mean * 0.18 + T / 2;
      if (!best || y < best.y) best = { x, y, z, gx, gz, spots };
    }
    for (const [a, b] of best.spots) { const k = key(Math.round((best.x + a) / step), Math.round((best.z + b) / step)); heap.set(k, Math.max(heap.get(k) ?? -1e9, best.y + a * best.gx + b * best.gz + T / 2)); }
    out.push([best.x, best.y, best.z, best.gx, best.gz, rnd() * 6.283]);
  }
  return out;
}
const round = (r) => (x, z) => x * x + z * z < r * r;
const oblong = (a, b) => (x, z) => Math.abs(x) < a && Math.abs(z) < b;
const stack = (x, z, n, seed) => { const rnd = random(seed); return Array.from({ length: n }, (_, i) => [x + (rnd() - 0.5) * 0.34, T / 2 + i * T, z + (rnd() - 0.5) * 0.34, 0, 0, rnd() * 6.283]); };

// 0 loose coins, 1 stacks, 2 pan, 3 helmet, 4 can, 5 crate
const HEAPS = [
  [[-1.5, T / 2, 0.9, 0, 0, 0.35], [2.3, T / 2 + 0.28, -0.6, -0.17, 0.02, -0.5], [0.2, T * 1.5 + 0.1, -1.5, 0.06, 0.1, 0.2]],
  [...stack(-3.1, -0.6, 8, 3), ...stack(1.6, -2.1, 12, 5), ...stack(3.3, 2.1, 5, 9), [-1.0, T / 2, 3.9, 0, 0, 0.25]],
  pile(52, 11, [10, 10], round(9.4), () => 0.86),
  [...pile(16, 23, [17, 5], (x, z) => (x / 17) ** 2 + (z / 4.6) ** 2 < 1).map(([x, y, z, ...r]) => [x - 1, y, z + 17.5, ...r])],
  pile(74, 31, [12, 5.4], oblong(11.6, 5), () => 11.4),
  pile(104, 47, [18, 11], oblong(17.6, 10.6), () => 25),
];
const list = HEAPS.flat(); let at = 0; const span = HEAPS.map((h) => { const s = [at, at + h.length]; at += h.length; return s; });
const f = (n) => Number(n).toFixed(3);
const parts = join(helmet, pan, can, coin, crate(eagle, [0, 0, 1216, 1059]));

const COOL = { at: [58, 34, -26], size: [12, 44], color: [1, 0.80, 0.55], power: 11 };
const KEY = { at: [-34, 62, 48], size: [40, 30], color: [1, 0.94, 0.86], power: 8.5 };
const shot = (name, kind, reach, eye, look, fov, { light = 1 } = {}) => ({
  name, file: `img/pubg/${name}.webp`, w: 480, h: 360, P: [kind, span[kind][0], span[kind][1]], bounds: reach, camera: { eye, at: look, fov },
  lights: [{ ...KEY, look, power: KEY.power * light }, { ...COOL, look, power: COOL.power * light }, { at: [look[0], look[1] + 30, look[2] + 70], look, size: [50, 16], color: [1, 0.95, 0.88], power: 1.6 * light }],
});

export default {
  ...parts, shapeSize: 1024, steps: 190,
  glsl: `${parts.glsl}
const vec4 HEAP[${list.length}] = vec4[](${list.map((c) => `vec4(${f(c[0])}, ${f(c[1])}, ${f(c[2])}, ${f(c[5])})`).join(', ')});
const vec2 LEAN[${list.length}] = vec2[](${list.map((c) => `vec2(${f(c[3])}, ${f(c[4])})`).join(', ')});
vec3 inCoin(vec3 p, int i) { // into the coin's own space
  vec3 q = p - HEAP[i].xyz, n = normalize(vec3(-LEAN[i].x, 1., -LEAN[i].y)), u = normalize(vec3(1., LEAN[i].x, 0.)), w = cross(u, n); q = vec3(dot(q, u), dot(q, n), dot(q, w)); q.xz = rot(HEAP[i].w) * q.xz; return q;
}
int nearest; // the coin found by the last call
float heap(vec3 p) {
  float best = 1e3; nearest = -1;
  for (int i = int(P[1]); i < int(P[2]); i++) { float far = length(p - HEAP[i].xyz) - 2.25; if (far > best) continue; float d = coin(inCoin(p, i)); if (d < best) { best = d; nearest = i; } }
  return best < .12 ? coinFine(inCoin(p, nearest)) : best - .02;
}
vec3 crateP(vec3 p) { return p * 2.5; }
vec3 panP(vec3 p) { p.xz = rot(.72) * p.xz; return p; }
vec2 map(vec3 p) {
  int k = int(P[0] + .5); vec2 r = vec2(heap(p), 50.);
  if (k == 2) r = U(r, pan(panP(p))); if (k == 3) r = U(r, helmet(p - vec3(0., 9.9, 0.)));
  if (k == 4) r = U(r, can(p));
  if (k == 5) { vec2 c = crateShell(crateP(p), 1.); c.x /= 2.5; r = U(r, c); }
  return r;
}
float relief(int id, vec3 p) { return id >= 70 ? canRelief(id, p) : id >= 60 ? crateRelief(id, crateP(p)) / 2.5 : id >= 50 ? 0. : id >= 30 ? panRelief(id, panP(p)) : helmetRelief(id, p - vec3(0., 9.9, 0.)); }
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  if (id >= 70) canSurface(id, p, p, n, m); else if (id >= 60) crateSurface(id, crateP(p), p, n, m);
  else if (id >= 50) { heap(p); int i = max(nearest, 0); coinSurface(inCoin(p, i), float(i), p, n, m); }
  else if (id >= 30) panSurface(id, panP(p), p, n, m); else helmetSurface(id, p - vec3(0., 9.9, 0.), p, n, m);
}
vec3 env(vec3 d) { return mix(vec3(.05, .045, .04), vec3(.24, .22, .20), smoothstep(-.3, 1., d.y)) + vec3(.5, .46, .40) * smoothstep(.55, .95, dot(d, normalize(vec3(-.2, .45, .87)))); }`,
  defaults: { spp: 110, bounces: 6, quality: 0.86, eps: 0.004, clamp: 5, ground: { mode: 'shadow', y: 0 }, film: { exposure: 1.05, contrast: 1.03 } },
  images: [
    shot('uc-tek', 0, { min: [-7, -0.1, -7], max: [7, 3, 7] }, [3, 17, 21], [0.4, 0.3, -0.3], 17.5),
    shot('uc-deste', 1, { min: [-8, -0.1, -7], max: [8, 6, 8] }, [5, 18, 29], [0.3, 1.9, 0.6], 20),
    shot('uc-tava', 2, { min: [-17, -0.1, -30], max: [34, 10, 17] }, [0, 58, 62], [6.6, 1.5, -6.2], 24.5, { light: 2.1 }),
    shot('uc-debilqe', 3, { min: [-19.5, -0.1, -18], max: [19.5, 24, 24] }, [26, 35, 74], [0, 8.6, 6], 28.5, { light: 1.25 }),
    shot('uc-qutu', 4, { min: [-18, -0.1, -20], max: [18, 34, 12] }, [24, 52, 60], [0, 14.8, -3.4], 35, { light: 1.2 }),
    shot('uc-yuk', 5, { min: [-26, -0.1, -18], max: [26, 36, 18] }, [34, 76, 82], [0, 14, 0], 28.5, { light: 1.25 }),
  ],
};
