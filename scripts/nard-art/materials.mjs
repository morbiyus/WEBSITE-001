// The materials: each takes a place on the piece (u runs along the grain, v
// across it, in board units: about a millimetre) and fills in the surface `o`
// for light.mjs. Colours are written as sRGB hex and worked out in linear light.
import { n2, fbm, worley, rnd, clamp, mix, smooth } from './noise.mjs';

const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const rgb = (hex) => [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));

const paint = (o, c, k = 1) => { o.r = c[0] * k; o.g = c[1] * k; o.b = c[2] * k; };
const tint = (o, c, t) => { o.r = mix(o.r, c[0], t); o.g = mix(o.g, c[1], t); o.b = mix(o.b, c[2], t); };
const ramp = (o, a, b, c, t, k) => {
  const s = t < 0.5 ? t * 2 : (t - 0.5) * 2;
  const p = t < 0.5 ? a : b; const q = t < 0.5 ? b : c;
  for (let i = 0; i < 3; i++) { const v = mix(p[i], q[i], s) * k; if (i === 0) o.r = v; else if (i === 1) o.g = v; else o.b = v; }
};

// ---------- wood ----------
const W = (light, mid, dark, rest) => ({ light: rgb(light), mid: rgb(mid), dark: rgb(dark), ...rest });
export const WOODS = {
  walnut: W('#94704f', '#6d4d35', '#37241a', { ring: 4.2, cath: 46, late: 0.55, fibre: 0.36, pore: 0.3, poreLen: 8, poreDark: 0.5, wave: 7, ro: 0.5, co: 0.32 }),
  walnutDark: W('#6f4d35', '#4d3222', '#25160f', { ring: 5.2, cath: 60, late: 0.45, fibre: 0.32, pore: 0.3, poreLen: 10, poreDark: 0.6, wave: 5, ro: 0.44, co: 0.5 }),
  oak: W('#e6c8a2', '#d2ab80', '#a77d52', { ring: 3.4, cath: 70, late: 0.4, fibre: 0.3, pore: 0.42, poreLen: 11, poreDark: 0.34, wave: 3, ro: 0.5, co: 0.3 }),
  ebony: W('#3b322b', '#241d19', '#120e0c', { ring: 6, cath: 90, late: 0.3, fibre: 0.5, pore: 0.22, poreLen: 9, poreDark: 0.4, wave: 3, ro: 0.5, co: 0.3 }),
  blackAsh: W('#231f1c', '#171412', '#0a0908', { ring: 5.4, cath: 52, late: 0.5, fibre: 0.3, pore: 0.34, poreLen: 10, poreDark: 0.5, wave: 8, ro: 0.46, co: 0.5, deep: 1.3 }),
  macassar: W('#7a5233', '#2c1a10', '#120a07', { ring: 5.6, cath: 120, late: 0.95, fibre: 0.4, pore: 0.22, poreLen: 10, poreDark: 0.4, wave: 4, ro: 0.36, co: 0.85 }),
  mahogany: W('#8a3f20', '#642713', '#33100a', { ring: 11, cath: 80, late: 0.22, fibre: 0.4, pore: 0.36, poreLen: 7, poreDark: 0.55, wave: 7, ro: 0.36, co: 0.85, curl: 0.2 }),
  sycamore: W('#efdfc0', '#dfc9a2', '#bd9f74', { ring: 7, cath: 100, late: 0.14, fibre: 0.18, pore: 0.06, poreLen: 5, poreDark: 0.16, wave: 4, ro: 0.4, co: 0.6, curl: 0.34 }),
  beech: W('#e9bd8a', '#d39c63', '#a56c3a', { ring: 5, cath: 34, late: 0.36, fibre: 0.26, pore: 0.4, poreLen: 3.4, poreDark: 0.26, wave: 3, ro: 0.42, co: 0.5 }),
  stained: W('#4e3f35', '#2c231d', '#120d0a', { ring: 5, cath: 34, late: 0.55, fibre: 0.4, pore: 0.4, poreLen: 4, poreDark: 0.5, wave: 3, ro: 0.4, co: 0.5 }),
};

export function wood(o, w, u, v, seed, tone = 1) {
  const bend = n2(u * 0.006, v * 0.011, seed) * w.wave + n2(u * 0.022, v * 0.05, seed + 1) * w.wave * 0.2;
  const x = v + bend;
  // Growth rings cut by a plank: the pith lies `depth` under the face and
  // wanders along the board, so the rings open into long arches.
  const pith = (rnd(seed, 5) - 0.5) * 90;
  const depth = w.cath * (0.55 + 0.45 * n2(u * 0.0042, 7.7, seed + 2)) + u * (rnd(seed, 6) - 0.5) * 0.35;
  const r = Math.hypot(x - pith, depth) + n2(x * 0.11, u * 0.004, seed + 3) * w.ring * 0.55;
  const t = r / w.ring; const id = Math.floor(t); const f = t - id;
  const late = smooth(0.25, 0.93, f) * (1 - smooth(0.95, 1, f)) * (0.45 + 0.55 * rnd(id, 1, seed));
  const year = mix(rnd(id, 2, seed), rnd(id + 1, 2, seed), smooth(0.7, 1, f)) - 0.5;
  // Fibres: long fine streaks at two sizes.
  const fibre = n2(u * 0.022, x * 1.15, seed + 4) * 0.55 + n2(u * 0.05, x * 3.6, seed + 5) * 0.45;
  // Open pores: short dark dashes, denser in the early wood.
  let pore = 0;
  for (let k = 0; k < 2; k++) {
    const wid = k ? 0.3 : 0.44; const row = Math.floor(x / wid + k * 0.37);
    const run = u / w.poreLen + rnd(row, k, seed + 7) * 9; const c = Math.floor(run);
    if (rnd(row, c, seed + 8 + k) < w.pore * (1.25 - late)) {
      const len = 0.18 + 0.3 * rnd(row, c, seed + 10);
      const a = 1 - smooth(len * 0.55, len, Math.abs(run - c - 0.5));
      const b = 1 - smooth(0.16, 0.5, Math.abs(x / wid + k * 0.37 - row - 0.5));
      pore = Math.max(pore, a * b * (0.5 + 0.5 * rnd(row, c, seed + 11)));
    }
  }
  const cloud = n2(u * 0.009, v * 0.02, seed + 12);
  const shade = clamp(0.4 + late * w.late + year * 0.26 + fibre * w.fibre + cloud * 0.12);
  ramp(o, w.light, w.mid, w.dark, shade, tone);
  const k = 1 - pore * w.poreDark; o.r *= k; o.g *= k; o.b *= k;
  if (w.curl) {
    // Curly figure: the fibres weave up and down, so bands catch the light.
    const c = n2(u * 0.13 + n2(u * 0.02, v * 0.03, seed + 13) * 2.4, v * 0.018, seed + 14);
    const g = 1 + c * w.curl * 0.6; o.r *= g; o.g *= g; o.b *= g;
  }
  o.hd = -(pore * 0.1 + late * 0.012) * (w.deep || 1) + fibre * 0.012;
  o.ro = w.ro + pore * 0.25; o.me = 0; o.co = w.co * (1 - pore * 0.5);
}

// ---------- metal ----------
const BRASS = rgb('#e2b777'); const BRASS_DARK = rgb('#8a6238');
export function brass(o, u, v, seed, brush = 1) {
  const line = n2(u * 0.05, v * 5.5, seed) * 0.6 + n2(u * 0.14, v * 13, seed + 1) * 0.4;
  const age = clamp(fbm(u * 0.05, v * 0.05, seed + 2, 4) * 0.5 + 0.16);
  paint(o, BRASS, 1 + line * 0.2 * brush); tint(o, BRASS_DARK, age * 0.5);
  o.hd = line * 0.03 * brush; o.ro = 0.3 + age * 0.2; o.me = 1; o.co = 0;
}

// ---------- cloth ----------
export function felt(o, color, x, y, seed) {
  // Pressed wool: short fibres lying every way over each other.
  let top = -1;
  for (let k = 0; k < 6; k++) {
    const a = k * 0.5236 + 0.2; const c = Math.cos(a); const s = Math.sin(a);
    const f = n2((x * c + y * s) * 0.32 + k * 31, (y * c - x * s) * 2.3, seed + k) + n2(x * 0.5, y * 0.5, seed + 20 + k) * 0.5;
    if (f > top) top = f;
  }
  const nap = fbm(x * 0.014, y * 0.014, seed + 30, 3); const tuft = fbm(x * 0.16, y * 0.16, seed + 34, 3);
  const k = 0.8 + top * 0.32 + nap * 0.2 + tuft * 0.16 + (rnd(Math.floor(x * 4), Math.floor(y * 4), seed) - 0.5) * 0.09;
  paint(o, color, k);
  o.hd = top * 0.2; o.ro = 1; o.me = 0; o.co = 0;
}

/** Satin stitch: rows of silk thread lying side by side, slightly uneven. */
export function embroidery(o, color, x, y, seed) {
  const row = (y * 0.82 + x * 0.57) / 0.95 + n2(x * 0.05, y * 0.05, seed) * 0.8; const c = Math.floor(row); const f = row - c - 0.5;
  const along = x * 0.82 - y * 0.57;
  const ply = 0.5 + 0.5 * Math.sin((along * 1.6 + f * 3 + rnd(c, 1, seed) * 6) * 2.2);
  paint(o, color, (0.5 + 0.5 * Math.cos(f * 2.7)) * (0.86 + rnd(c, 2, seed) * 0.22) * (0.9 + ply * 0.14));
  o.hd = Math.sqrt(Math.max(0, 0.25 - f * f)) * 0.9 + ply * 0.05; o.ro = 0.42; o.me = 0.15; o.co = 0.1;
}

// ---------- leather ----------
export function leather(o, color, x, y, seed, grain = 1, co = 0.16) {
  const wx = x + n2(x * 0.16, y * 0.16, seed) * 1.6; const wy = y + n2(x * 0.16 + 40, y * 0.16, seed + 1) * 1.6;
  const big = worley(wx * 0.62 / grain, wy * 0.62 / grain, seed + 2);
  const crease = smooth(0.02, 0.3, big[1] - big[0]); const dome = 1 - big[0]; const own = big[2];
  const fine = worley(wx * 1.5 / grain, wy * 1.5 / grain, seed + 3);
  const small = smooth(0.0, 0.35, fine[1] - fine[0]);
  const wear = fbm(x * 0.018, y * 0.018, seed + 4, 3);
  const k = (0.7 + 0.3 * crease) * (0.9 + 0.1 * small) * (0.97 + own * 0.08) * (1 + wear * 0.12);
  paint(o, color, k);
  o.hd = (crease * 0.26 + dome * 0.1 + small * 0.05) * grain; o.ro = 0.44 + (1 - crease) * 0.2; o.me = 0; o.co = co * (0.5 + crease * 0.5);
}

// ---------- stone ----------
const vein = (x, y, seed, width) => {
  // A crack fills along the contour of a slow noise field; it swells, thins out and stops.
  const wx = x + fbm(x * 0.8, y * 0.8, seed + 50, 3, 0.4) * 0.7 + n2(x * 9, y * 9, seed + 55) * 0.022;
  const wy = y + fbm(x * 0.8 + 9, y * 0.8 - 4, seed + 60, 3, 0.4) * 0.7 + n2(x * 9 + 5, y * 9, seed + 56) * 0.022;
  const d = Math.abs(n2(wx, wy, seed)); const gate = smooth(-0.05, 0.5, n2(x * 0.8 + 3, y * 0.8, seed + 70));
  const body = width * (0.5 + 1.1 * clamp(0.5 + n2(x * 1.7, y * 1.7, seed + 71)));
  return (1 - smooth(body * 0.15, body, d)) * gate;
};
const STONES = {
  carrara: { base: rgb('#cdc8be'), cloud: rgb('#a9acad'), vein: rgb('#666c72'), cloudiness: 0.8, veins: 0.72, width: 0.12, ro: 0.22, co: 0.7 },
  marquina: { base: rgb('#101113'), cloud: rgb('#24262a'), vein: rgb('#e4e0d6'), cloudiness: 0.55, veins: 0.8, width: 0.036, ro: 0.2, co: 0.9 },
  levanto: { base: rgb('#6a2522'), cloud: rgb('#34120f'), vein: rgb('#d2b9a8'), cloudiness: 0.85, veins: 0.6, width: 0.05, ro: 0.22, co: 0.8 },
  savoie: { base: rgb('#4a5963'), cloud: rgb('#2b363f'), vein: rgb('#c5cdd0'), cloudiness: 0.8, veins: 0.6, width: 0.055, ro: 0.22, co: 0.8 },
};
export function stone(o, name, x, y, seed, scale = 1) {
  const m = STONES[name]; const a = rnd(seed, 3) * 1.2 - 0.2; const c = Math.cos(a); const s = Math.sin(a);
  const u = (x * c + y * s) / scale; const v = (y * c - x * s) / scale * 2.1;
  const cloud = clamp(0.36 + fbm(u * 0.016, v * 0.016, seed, 5) * 0.9 + fbm(u * 0.09, v * 0.09, seed + 5, 3) * 0.25);
  paint(o, m.base); tint(o, m.cloud, cloud * m.cloudiness);
  const lines = Math.max(vein(u * 0.012, v * 0.012, seed + 10, m.width), vein(u * 0.034, v * 0.034, seed + 20, m.width * 1.2) * 0.5, vein(u * 0.09, v * 0.09, seed + 30, m.width * 1.5) * 0.14);
  tint(o, m.vein, clamp(lines * m.veins * (0.75 + 0.5 * n2(u * 0.1, v * 0.1, seed + 40))));
  const grit = n2(x * 2.4, y * 2.4, seed + 41) * 0.03 + n2(x * 0.8, y * 0.8, seed + 42) * 0.03;
  o.r *= 1 + grit; o.g *= 1 + grit; o.b *= 1 + grit;
  o.hd = 0; o.ro = m.ro; o.me = 0; o.co = m.co;
}

// ---------- cast resin (the swirls of old bakelite) ----------
const RESINS = {
  cream: { a: rgb('#ecd9ad'), b: rgb('#f8eed2'), c: rgb('#cfa968') },
  black: { a: rgb('#17120f'), b: rgb('#2d241d'), c: rgb('#070606') },
};
export function resin(o, name, x, y, seed) {
  const m = RESINS[name];
  const wx = x + fbm(x * 0.05, y * 0.05, seed, 3) * 24; const wy = y + fbm(x * 0.05 + 8, y * 0.05, seed + 4, 3) * 24;
  const band = fbm(wx * 0.06, wy * 0.16, seed + 8, 4);
  paint(o, m.a); tint(o, m.b, smooth(-0.05, 0.55, band)); tint(o, m.c, smooth(0.08, 0.6, -band) * 0.8);
  o.hd = 0; o.ro = 0.26; o.me = 0; o.co = 0.95;
}

/** Waxed thread along a seam: `s` runs along it, `d` is the distance off it. */
export function stitch(o, color, s, d, size = 1) {
  const pitch = 4.4 * size; const len = 1.45 * size; const rad = 0.62 * size;
  const at = s / pitch; const c = Math.floor(at); const along = (at - c - 0.5) * pitch;
  const lean = d + along * 0.14;
  const q = Math.max(0, Math.abs(along) - len); const e = Math.hypot(q, lean) / rad;
  const groove = 1 - smooth(0.6, 2.2, Math.abs(d) / size);
  o.hd -= groove * 0.35 * size; o.r *= 1 - groove * 0.28; o.g *= 1 - groove * 0.28; o.b *= 1 - groove * 0.28;
  if (e < 1) {
    const twist = 0.85 + 0.15 * Math.sin((along + lean * 1.4) * 5 / size);
    paint(o, color, twist * (0.9 + 0.2 * rnd(c, 1, 99)));
    o.hd += Math.sqrt(1 - e * e) * 0.75 * size; o.ro = 0.7; o.co = 0; o.me = 0;
  } else {
    const hole = Math.hypot(Math.abs(along) - len - rad * 0.9, lean) / (rad * 0.75);
    if (hole < 1) { o.r *= 0.25; o.g *= 0.25; o.b *= 0.25; }
  }
}
export { paint, tint };
