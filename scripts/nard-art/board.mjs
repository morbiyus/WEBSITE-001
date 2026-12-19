// The five boards. The measurements are the ones js/games/table/nard-board.js
// draws on (a 756 × 520 picture), so the checkers land in the rendered notches.
import { rnd, smooth, clamp, n2 } from './noise.mjs';
import { WOODS, wood, brass, felt, embroidery, leather, stone, stitch, rgb, paint } from './materials.mjs';

export const SIZE = { w: 756, h: 520 };
const LEFT = 16; const BAR_X = 316; const RIGHT_X = 356; const EDGE = 656; const SEAM = 336;
const TRAY_X = 672; const TRAY_R = 740; const TOP = 16; const BOTTOM = 504; const MID = 260;
const NOTCH = 24; const TRI = 181; const FRAME = 12; const RIM = 6.5;
const SLANT = TRI / Math.hypot(TRI, NOTCH);
const OPENINGS = [[LEFT, TOP, BAR_X, BOTTOM], [RIGHT_X, TOP, EDGE, BOTTOM], [TRAY_X, TOP, TRAY_R, BOTTOM]];
const EAGLE_W = 88; const EAGLE_H = EAGLE_W * 1059 / 1216;

/** How far a rounded edge of radius r has dropped, d inside the edge. */
const round = (d, r) => (d >= r ? 0 : d <= 0 ? r : r - Math.sqrt(r * r - (r - d) * (r - d)));
const outside = (x, y, [a, b, c, d]) => Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - y, 0, y - d));
const THREAD = rgb('#e8d9b4'); const BLACK = rgb('#0b0806');

const woodFrame = (kind) => (o, u, v, seed, tone) => wood(o, WOODS[kind], u, v, seed, tone);
const line = (o, dl, half, fill) => {
  if (dl < half) fill(); else if (dl < half + 0.35) { o.r *= 0.45; o.g *= 0.45; o.b *= 0.45; }
};

const THEMES = {
  // Black ash and brushed brass in a macassar ebony case.
  qizil: {
    frame: woodFrame('macassar'), rim: woodFrame('macassar'), rimTone: 0.8,
    field: (o, x, y, half) => wood(o, WOODS.blackAsh, y, x, 41 + half),
    point: (o, d, u, v) => (d % 2 ? wood(o, WOODS.sycamore, u, v, 400 + d, 0.86 + rnd(d, 3) * 0.1) : brass(o, u, v, 300 + d)),
    fillet: 0,
    eagle: (o, x, y) => brass(o, x, y, 77), eagleLift: 0.1,
    inlay: (o, dl, s) => line(o, dl, 0.9, () => brass(o, s, dl, 9)),
    tray: (o, x, y) => felt(o, rgb('#16110d'), x, y, 5),
  },
  // American walnut, ebony and oak, with a rope of marquetry round the case.
  qoz: {
    frame: woodFrame('walnutDark'), rim: woodFrame('walnutDark'), rimTone: 0.82,
    field: (o, x, y, half) => wood(o, WOODS.walnut, y, x, 23 + half * 4),
    point: (o, d, u, v) => wood(o, d % 2 ? WOODS.oak : WOODS.ebony, u, v, 500 + d, (d % 2 ? 0.9 : 0.85) + rnd(d, 4) * 0.16),
    fillet: 0,
    eagle: (o, x, y) => wood(o, WOODS.ebony, x * 0.5, y, 61), eagleLift: 0,
    inlay: (o, dl, s, side) => line(o, dl, 2.3, () => {
      if (dl > 1.65) { wood(o, WOODS.ebony, s, dl, 12); return; }
      const t = (s + side * 1.1) / 2.7; const k = Math.floor(t); const dark = k % 2 === 0;
      wood(o, dark ? WOODS.walnutDark : WOODS.oak, s * 0.6, side * 3 + k * 7, 30 + (k % 9), dark ? 0.75 : 1);
      const j = Math.abs(t - k - 0.5); if (j > 0.43) { o.r *= 0.5; o.g *= 0.5; o.b *= 0.5; }
    }),
    tray: (o, x, y) => felt(o, rgb('#3a2012'), x, y, 5),
  },
  // Green baize in a polished mahogany case.
  mahud: {
    frame: woodFrame('mahogany'), rim: woodFrame('mahogany'), rimTone: 0.72,
    field: (o, x, y) => felt(o, rgb('#1e4c38'), x, y, 3),
    point: (o, d, u, v, x, y) => { felt(o, rgb(d % 2 ? '#c9b892' : '#74282d'), x, y, 600 + d); o.hm += 0.35; },
    fillet: 0, soft: true,
    eagle: (o, x, y) => { embroidery(o, rgb('#c9a25e'), x, y, 8); o.hm += 0.45; }, eagleLift: 0,
    inlay: (o, dl, s) => line(o, dl, 0.75, () => wood(o, WOODS.sycamore, s, dl, 14)),
    tray: (o, x, y) => felt(o, rgb('#183c2c'), x, y, 5),
  },
  // Navy saddle leather, hand stitched.
  laciverd: {
    frame: (o, u, v, seed, tone, x, y) => leather(o, rgb('#1c2436'), x, y, 71, 1, 0.3), seamless: true,
    rim: (o, u, v, seed, tone, x, y) => leather(o, rgb('#171d2c'), x, y, 72, 0.9, 0.25), rimTone: 1,
    field: (o, x, y) => leather(o, rgb('#28344c'), x, y, 73, 0.8, 0.14),
    point: (o, d, u, v, x, y) => leather(o, rgb(d % 2 ? '#cdbf9f' : '#7c5138'), x, y, 700 + d, 0.75, 0.16),
    fillet: 0, raise: 0.55, stitch: THREAD,
    eagle: (o, x, y) => { brass(o, x, y, 78, 0.5); o.ro = 0.42; o.hd += n2(x * 0.9, y * 0.9, 5) * 0.06; }, eagleLift: -0.3,
    inlay: (o, dl, s, side) => stitch(o, THREAD, s, dl * side, 1),
    tray: (o, x, y) => leather(o, rgb('#1c2436'), x, y, 74, 0.8, 0.1),
  },
  // Carrara marble, rosso levanto and slate, let in with brass.
  mermer: {
    frame: (o, u, v, seed, tone, x, y) => stone(o, 'marquina', x + seed * 37, y, 81), rimTone: 0.82,
    rim: (o, u, v, seed, tone, x, y) => stone(o, 'carrara', x, y, 83), lip: 1.5,
    field: (o, x, y, half) => stone(o, 'carrara', x, y, 91 + half),
    point: (o, d, u, v, x, y) => stone(o, d % 2 ? 'savoie' : 'levanto', x + d * 61, y, 800 + d),
    fillet: 1,
    eagle: (o, x, y) => brass(o, x, y, 79), eagleLift: 0.08,
    inlay: (o, dl, s) => line(o, dl, 0.8, () => brass(o, s, dl, 9)),
    tray: (o, x, y) => leather(o, rgb('#1c1c20'), x, y, 75, 0.8, 0.12),
  },
};
export const THEME_IDS = Object.keys(THEMES);

/** Brass butt hinges let into the two halves of the case. */
function hinge(x, y, o) {
  for (const [n, cy] of [[0, 88], [1, 432]]) {
    const dx = Math.abs(x - SEAM); const dy = Math.abs(y - cy);
    const d = Math.min(14.5 - dx, 24 - dy);
    if (d < -0.4) continue;
    if (d < 0) { paint(o, BLACK); return true; }
    brass(o, y, x, 120 + n, 0.7);
    o.hm = FRAME + 0.25 - round(d, 0.6);
    if (dx < 2.9) {
      const k = (y - cy + 24) / 9.6; const gap = Math.abs(k - Math.round(k)) * 9.6;
      o.hm = FRAME + 0.2 + Math.sqrt(2.9 * 2.9 - dx * dx) * 0.95 - (gap < 0.45 && Math.round(k) % 5 ? 1.6 : 0);
      if (gap < 0.4) { o.r *= 0.2; o.g *= 0.2; o.b *= 0.2; }
    } else if (dx < 3.4) { o.r *= 0.35; o.g *= 0.35; o.b *= 0.35; }
    for (const sy of [-16, 0, 16]) {
      const ax = dx - 9; const ay = y - cy - sy; const r = Math.hypot(ax, ay);
      if (r > 2.7) continue;
      if (r > 2.35) { o.r *= 0.3; o.g *= 0.3; o.b *= 0.3; } else {
        o.hm = FRAME + 0.3 - r * r * 0.05;
        const a = rnd(n * 7 + sy + 40, x > SEAM ? 1 : 0, 3) * 3.14;
        if (Math.abs(ax * Math.cos(a) + ay * Math.sin(a)) < 0.42) { o.hm -= 0.8; o.r *= 0.15; o.g *= 0.15; o.b *= 0.15; }
      }
    }
    return true;
  }
  return false;
}

/** The surface of board `id` at (x, y). `eagle(u, v)` is the emblem's mask, 0..1 over 0..1. */
export function boardSurface(id, eagle) {
  const T = THEMES[id];

  function frame(x, y, o) {
    let open = 99;
    for (const r of OPENINGS) open = Math.min(open, outside(x, y, r));
    // The outer corners are rounded to 8 (the page clips the picture to the same curve).
    const cx = Math.max(8 - x, 0, x - SIZE.w + 8); const cy = Math.max(8 - y, 0, y - SIZE.h + 8);
    const rim = cx > 0 && cy > 0 ? 8 - Math.hypot(cx, cy) : Math.min(x, y, SIZE.w - x, SIZE.h - y);
    const seam = Math.abs(x - SEAM);
    // Each half of the case is its own frame, mitred at the corners.
    const left = x < SEAM; const ends = y < TOP || y > BOTTOM;
    const dEnd = Math.min(y, SIZE.h - y) / TOP;
    const side = left ? (x < 100 ? x / 16 : (SEAM - x) / 20) : (x > 700 ? (SIZE.w - x) / 16 : (x - SEAM) / 20);
    const across = ends && side > dEnd;
    const member = (left ? 0 : 4) + (across ? (y < MID ? 0 : 1) : (x < 100 || (x > SEAM && x < 400) ? 2 : x > EDGE && x < 700 ? 8 : 3));
    const u = across ? x : y; const v = across ? y : x;
    T.frame(o, u, v, 200 + member * 3, 0.9 + rnd(member, 8) * 0.2, x, y);
    o.hm = FRAME - round(open, 2.2) - round(rim, 3.2) - round(seam - 0.5, 1.8);
    if (!T.seamless && ends && Math.abs(side - dEnd) < 0.03) { o.r *= 0.5; o.g *= 0.5; o.b *= 0.5; o.hd -= 0.1; }
    if (hinge(x, y, o)) return;
    if (seam < 0.55) { paint(o, BLACK); o.hm = 5; return; }
    // The line of inlay (or stitches) that runs round each half.
    const [a, b] = left ? [8, SEAM - 10] : [SEAM + 10, SIZE.w - 8];
    const ix = Math.min(Math.abs(x - a), Math.abs(x - b)); const iy = Math.min(Math.abs(y - 8), Math.abs(y - SIZE.h + 8));
    const inX = x > a - 3 && x < b + 3; const inY = y > 5 && y < SIZE.h - 5;
    const dl = Math.min(inY ? ix : 99, inX ? iy : 99);
    if (dl < 4) {
      const along = ix < iy ? y : x;
      const sign = ix < iy ? Math.sign(Math.abs(x - a) < Math.abs(x - b) ? x - a : b - x) : Math.sign(y < MID ? y - 8 : SIZE.h - 8 - y);
      T.inlay(o, dl, along, sign || 1);
    }
  }

  function floor(x, y, o, half) {
    const x0 = half ? RIGHT_X : LEFT;
    const col = clamp(Math.floor((x - x0) / 50), 0, 5); const cx = x0 + col * 50 + 25;
    const top = y < MID; const deep = top ? y - TOP : BOTTOM - y; // in from the edge
    const r = Math.hypot(x - cx, deep - NOTCH);
    if (deep < NOTCH && r > NOTCH) {
      T.rim(o, x, y, 250 + half * 2 + (top ? 0 : 1), 1, x, y);
      o.r *= T.rimTone; o.g *= T.rimTone; o.b *= T.rimTone;
      o.hm = RIM - round(Math.min(r - NOTCH, NOTCH - deep + 0.6), 1.5);
      if (T.lip && Math.min(r - NOTCH, NOTCH - deep) < T.lip) brass(o, x, y, 140); // a brass lip round the half ring
      return;
    }
    T.field(o, x, y, half);
    const s = deep - NOTCH;
    if (s > 0 && s < TRI + 3 && r > NOTCH) {
      const d = top ? (half ? 18 + col : 12 + col) : (half ? 5 - col : 11 - col);
      const wide = NOTCH * (1 - s / TRI); const in_ = (wide - Math.abs(x - cx)) * SLANT;
      if (in_ > 0) {
        T.point(o, d, s, x - cx, x, y);
        if (T.raise) {
          o.hm += T.raise * smooth(0, 1.4, in_);
          if (wide > 3.4) stitch(o, T.stitch, s * 1.009, in_ - 2.1, 0.82);
        }
        if (T.fillet && in_ < T.fillet) brass(o, s, x, 130 + d);
      }
      if (T.soft) { const e = 1 - smooth(0, 0.9, Math.abs(in_)); o.r *= 1 - e * 0.3; o.g *= 1 - e * 0.3; o.b *= 1 - e * 0.3; } else if (Math.abs(in_) < 0.26 || (T.fillet && Math.abs(in_ - T.fillet) < 0.2)) { o.r *= 0.42; o.g *= 0.42; o.b *= 0.42; o.hd -= 0.05; }
    }
    // The falcon, let into the middle of each half; the two face each other.
    const ex = (x - (x0 + 150)) / EAGLE_W + 0.5; const ey = (y - MID) / EAGLE_H + 0.5;
    if (ex > 0 && ex < 1 && ey > 0 && ey < 1) {
      const m = eagle(half ? 1 - ex : ex, ey);
      if (m > 0.5) { const h = o.hm; T.eagle(o, x, y); o.hm = Math.max(h, o.hm) + T.eagleLift * smooth(0.5, 0.9, m); }
      const e = 1 - smooth(0, 0.34, Math.abs(m - 0.5)); o.r *= 1 - e * 0.5; o.g *= 1 - e * 0.5; o.b *= 1 - e * 0.5;
    }
  }

  return (x, y, o) => {
    if (y > TOP && y < BOTTOM) {
      if (x > LEFT && x < BAR_X) { floor(x, y, o, 0); return; }
      if (x > RIGHT_X && x < EDGE) { floor(x, y, o, 1); return; }
      if (x > TRAY_X && x < TRAY_R) {
        const d = Math.abs(y - MID);
        if (d < 4) { T.frame(o, x, y, 270, 0.95, x, y); o.hm = 9 - round(4 - d, 1.8); return; }
        T.tray(o, x, y); o.hm = -1.5; return;
      }
    }
    frame(x, y, o);
  };
}
