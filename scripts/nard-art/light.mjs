// The studio: turns a height field with materials into a lit picture. One big
// softbox hangs up and to the left, a weak strip stands on the right, and the
// viewer looks down from just in front of the board. Shadows and ambient
// occlusion come from the height field itself.
import { clamp, smooth } from './noise.mjs';

// Positions in board units (the board is 756 × 520).
const EYE = [378, 620, 1500];
const KEY = [40, -230, 900];
const BOX = { x: 40, y: -230, hx: 280, hy: 170 };
const STRIP = { x: 1010, y: 250, hx: 45, hy: 420 };
const KEY_COLOR = [1.0, 0.955, 0.88];
const SKY_COLOR = [0.86, 0.93, 1.0];

const edge = (d, half, b) => smooth(-1, 1, (half - Math.abs(d)) / b) * (half / (half + b * 0.45));

/** What a reflection that leaves `p` along `r` sees; a rough surface blurs it. */
function room(p0, p1, p2, r0, r1, r2, rough, out) {
  let box = 0; let strip = 0;
  if (r2 > 0.05) {
    const t = (KEY[2] - p2) / r2;
    const b = 190 + rough * rough * 2100;
    const x = p0 + r0 * t; const y = p1 + r1 * t;
    box = edge(x - BOX.x, BOX.hx, b) * edge(y - BOX.y, BOX.hy, b);
    strip = edge(x - STRIP.x, STRIP.hx, b) * edge(y - STRIP.y, STRIP.hy, b);
  }
  const dome = 0.1 + 0.16 * clamp(r2) + 0.1 * clamp(-r1);
  out[0] = KEY_COLOR[0] * box * 2.7 + SKY_COLOR[0] * (strip * 1.5 + dome);
  out[1] = KEY_COLOR[1] * box * 2.7 + SKY_COLOR[1] * (strip * 1.5 + dome);
  out[2] = KEY_COLOR[2] * box * 2.7 + SKY_COLOR[2] * (strip * 1.5 + dome);
}

const film = (x) => { const v = Math.max(0, x); return clamp((v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14)); };
const encode = (x) => (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);

/** Soft shadow and occlusion of the big shapes, at one value per output pixel. */
function occlusion(macro, w, h, k) {
  const shadow = new Float32Array(w * h); const ao = new Float32Array(w * h);
  let top = 0;
  for (let i = 0; i < macro.length; i++) if (macro[i] > top) top = macro[i];
  const lights = [];
  for (let i = 0; i < 18; i++) {
    const az = Math.atan2(-0.80, -0.60) + ((i % 6) / 5 - 0.5) * 0.62;
    const el = (42 + Math.floor(i / 6) * 9) * Math.PI / 180;
    lights.push([Math.cos(az), Math.sin(az), Math.tan(el) / k]);
  }
  const dirs = Array.from({ length: 14 }, (_, i) => [Math.cos(i * Math.PI / 7), Math.sin(i * Math.PI / 7)]);
  const steps = [1, 2, 3.5, 6, 9, 13, 19, 27, 38].map((s) => s * k / 2);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x; const z = macro[i];
      if (z === -1) { shadow[i] = 1; ao[i] = 1; continue; }
      let lit = 0;
      for (const [lx, ly, slope] of lights) {
        let free = 1;
        const far = (top - z) / slope;
        for (let t = 1.2; t <= far; t += 1.2) {
          const X = Math.round(x + lx * t); const Y = Math.round(y + ly * t);
          if (X < 0 || Y < 0 || X >= w || Y >= h) break;
          if (macro[Y * w + X] > z + t * slope + 0.15) { free = 0; break; }
        }
        lit += free;
      }
      shadow[i] = lit / lights.length;
      let occ = 0;
      for (const [dx, dy] of dirs) {
        let best = 0;
        for (const s of steps) {
          const X = Math.round(x + dx * s); const Y = Math.round(y + dy * s);
          if (X < 0 || Y < 0 || X >= w || Y >= h) break;
          const rise = (macro[Y * w + X] - z) * k / s;
          if (rise > best) best = rise;
        }
        occ += best / Math.sqrt(1 + best * best);
      }
      ao[i] = 1 - (occ / dirs.length) * 0.9;
    }
  }
  return { shadow, ao };
}

const bilinear = (a, w, h, x, y) => {
  x = clamp(x, 0, w - 1.001); y = clamp(y, 0, h - 1.001);
  const X = Math.floor(x); const Y = Math.floor(y); const u = x - X; const v = y - Y; const i = Y * w + X;
  return (a[i] * (1 - u) + a[i + 1] * u) * (1 - v) + (a[i + w] * (1 - u) + a[i + w + 1] * u) * v;
};

/**
 * Renders `sample(x, y, o)` over a w × h pixel picture. `o` is the surface at
 * (x, y): albedo r, g, b; the shape's height hm and the texture's height hd;
 * ro(ughness), me(tal), co(at of lacquer), gl(ow: light through the edge), a(lpha).
 */
export function render({ w, h, k, ss = 2, ox = 0, oy = 0, at = [0, 0], exposure = 1, sample }) {
  const W = w * ss; const H = h * ss; const n = W * H; const q = k * ss;
  const buf = Object.fromEntries(['r', 'g', 'b', 'hm', 'hd', 'ro', 'me', 'co', 'a'].map((c) => [c, new Float32Array(n)]));
  const keys = Object.keys(buf);
  const o = {};
  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++, i++) {
      o.r = 0; o.g = 0; o.b = 0; o.hm = 0; o.hd = 0; o.ro = 0.5; o.me = 0; o.co = 0; o.a = 1;
      sample(ox + (x + 0.5) / q, oy + (y + 0.5) / q, o);
      for (const c of keys) buf[c][i] = o[c];
    }
  }
  const macro = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * ss + (ss >> 1)) * W + x * ss + (ss >> 1);
    macro[y * w + x] = buf.a[i] ? buf.hm[i] : -1;
  }
  const { shadow, ao } = occlusion(macro, w, h, k);
  const sum = new Float32Array(w * h * 4);
  const refl = [0, 0, 0];
  const { hm, hd } = buf;
  for (let y = 0, i = 0; y < H; y++) {
    const up = y > 0 ? -W : 0; const down = y < H - 1 ? W : 0;
    for (let x = 0; x < W; x++, i++) {
      if (!buf.a[i]) continue;
      const l = x > 0 ? -1 : 0; const r = x < W - 1 ? 1 : 0;
      const sx = q / (r - l || 1); const sy = q / ((down - up) / W || 1);
      const L = buf.a[i + l] ? i + l : i; const Rr = buf.a[i + r] ? i + r : i;
      const U = buf.a[i + up] ? i + up : i; const D = buf.a[i + down] ? i + down : i;
      const mx = (hm[Rr] - hm[L]) * sx; const my = (hm[D] - hm[U]) * sy;
      const dx = (hd[Rr] - hd[L]) * sx; const dy = (hd[D] - hd[U]) * sy;
      const px = at[0] + ox + (x + 0.5) / q; const py = at[1] + oy + (y + 0.5) / q; const pz = hm[i];
      const sh = bilinear(shadow, w, h, (x + 0.5) / ss - 0.5, (y + 0.5) / ss - 0.5);
      const oc = bilinear(ao, w, h, (x + 0.5) / ss - 0.5, (y + 0.5) / ss - 0.5);
      let vx = EYE[0] - px; let vy = EYE[1] - py; let vz = EYE[2] - pz;
      const vl = Math.hypot(vx, vy, vz); vx /= vl; vy /= vl; vz /= vl;
      let kx = KEY[0] - px; let ky = KEY[1] - py; let kz = KEY[2] - pz;
      const kl = Math.hypot(kx, ky, kz); kx /= kl; ky /= kl; kz /= kl;
      const fall = (950 / kl) ** 1.5;

      // The material itself.
      let nx = -(mx + dx); let ny = -(my + dy); let nz = 1;
      let nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      const ndl = Math.max(0, nx * kx + ny * ky + nz * kz);
      const key = ndl * sh * 1.75 * fall;
      const sky = (0.2 + 0.14 * nz - 0.08 * ny) * oc * oc;
      const me = buf.me[i]; const ro = buf.ro[i];
      let ndv = Math.max(0.05, nx * vx + ny * vy + nz * vz);
      room(px, py, pz, 2 * ndv * nx - vx, 2 * ndv * ny - vy, 2 * ndv * nz - vz, ro, refl);
      const fr = (1 - ndv) ** 5 * (1 - ro * 0.7);
      const block = oc * (0.35 + 0.65 * sh);
      let cr = 0; let cg = 0; let cb = 0;
      for (let c = 0; c < 3; c++) {
        const al = c === 0 ? buf.r[i] : c === 1 ? buf.g[i] : buf.b[i];
        const f0 = 0.04 + (al - 0.04) * me;
        const v = al * (1 - me) * (key * KEY_COLOR[c] + sky * SKY_COLOR[c]) * 0.62 + (f0 + (1 - f0) * fr) * refl[c] * block;
        if (c === 0) cr = v; else if (c === 1) cg = v; else cb = v;
      }
      // Lacquer, wax or polish over it: a smoother skin with its own reflection.
      const co = buf.co[i];
      if (co > 0) {
        nx = -(mx + dx * 0.16); ny = -(my + dy * 0.16); nl = Math.hypot(nx, ny, 1);
        nx /= nl; ny /= nl; nz = 1 / nl;
        ndv = Math.max(0.05, nx * vx + ny * vy + nz * vz);
        room(px, py, pz, 2 * ndv * nx - vx, 2 * ndv * ny - vy, 2 * ndv * nz - vz, 0.05 + 0.22 * (1 - co), refl);
        const f = (0.04 + 0.96 * (1 - ndv) ** 5) * co;
        cr = cr * (1 - f) + refl[0] * f * block; cg = cg * (1 - f) + refl[1] * f * block; cb = cb * (1 - f) + refl[2] * f * block;
      }
      const j = ((y / ss) | 0) * w + ((x / ss) | 0);
      sum[j * 4] += film(cr * exposure); sum[j * 4 + 1] += film(cg * exposure); sum[j * 4 + 2] += film(cb * exposure); sum[j * 4 + 3] += 1;
    }
  }
  const out = Buffer.alloc(w * h * 4);
  let seed = 1;
  for (let i = 0; i < w * h; i++) {
    const a = sum[i * 4 + 3];
    if (!a) continue;
    seed = (Math.imul(seed, 1103515245) + 12345) | 0;
    const dither = ((seed >>> 16) & 255) / 255 - 0.5;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = clamp(Math.round(encode(sum[i * 4 + c] / a) * 255 + dither), 0, 255);
    out[i * 4 + 3] = Math.round((a / (ss * ss)) * 255);
  }
  return { w, h, data: out };
}
