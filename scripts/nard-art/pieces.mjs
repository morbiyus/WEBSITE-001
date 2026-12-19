// The loose pieces: checkers (three sets), dice and the leather cup, lit by the
// same studio as the boards. Every checker of a set has its own grain.
import { n2, fbm, rnd, clamp, smooth, mix } from './noise.mjs';
import { WOODS, wood, brass, stone, resin, leather, stitch, rgb, paint, tint } from './materials.mjs';

const R = 21; const THICK = 9;
const drop = (d, r) => (d >= r ? 0 : d <= 0 ? r : r - Math.sqrt(r * r - (r - d) * (r - d)));
const dent = (r, at, wide, deep) => { const t = (r - at) / wide; return Math.abs(t) < 1 ? deep * (1 - t * t) ** 2 : 0; };

/** Light pieces first (player 0), dark second. */
export const SETS = {
  // Turned on a lathe: beech and black-stained beech, oiled.
  taxta: {
    skin: (o, dark, x, y, seed) => {
      const a = rnd(seed, 1) * 6.28; const c = Math.cos(a); const s = Math.sin(a);
      wood(o, dark ? WOODS.stained : WOODS.beech, x * c + y * s, y * c - x * s + seed * 3.1, 900 + seed, 0.92 + rnd(seed, 2) * 0.2);
    },
    shape: (r) => THICK - drop(R - r, 2.6) - dent(r, 15.4, 0.75, 0.75) - 0.95 * (1 - smooth(3, 14.4, r)),
    rings: [15.4],
  },
  // Cast resin, the way old bakelite sets were: swirled, dished and polished.
  bakelit: {
    skin: (o, dark, x, y, seed) => resin(o, dark ? 'black' : 'cream', x + seed * 41, y, 950 + seed),
    shape: (r) => THICK - drop(R - r, 3.2) - dent(r, 16.1, 0.6, 0.55) - dent(r, 14.1, 0.6, 0.55) - 1.5 * (1 - smooth(1, 13.4, r)),
    rings: [16.1, 14.1],
  },
  // Polished stone let into a brass rim.
  das: {
    skin: (o, dark, x, y, seed) => {
      if (Math.hypot(x, y) > 17.4) { const a = Math.atan2(y, x); brass(o, a * 19, Math.hypot(x, y), 990 + seed, 0.6); return; }
      stone(o, dark ? 'marquina' : 'carrara', x * 1.2 + seed * 53, y * 1.2, 970 + seed * 3, 0.34);
    },
    shape: (r) => (r > 17.4 ? THICK + 0.1 - drop(R - r, 1.9) - drop(r - 17.4, 1.1) : THICK - 0.75 - drop(17.4 - r, 1.4)),
    rings: [17.4],
  },
};

/** One checker from above, centred on (0, 0). */
export function checkerSurface(set, dark, seed) {
  const S = SETS[set];
  return (x, y, o) => {
    const r = Math.hypot(x, y);
    if (r > R) { o.a = 0; return; }
    S.skin(o, dark, x, y, seed);
    o.hm = S.shape(r);
    // Dust and old polish settle in the turned grooves.
    for (const at of S.rings) { const k = 1 - 0.45 * (1 - smooth(0.1, 0.8, Math.abs(r - at))); o.r *= k; o.g *= k; o.b *= k; }
    const wear = smooth(R - 2.6, R - 0.6, r) * (set === 'taxta' ? (dark ? 0.55 : 0.1) : 0); o.r *= 1 + wear; o.g *= 1 + wear; o.b *= 1 + wear;
  };
}

/** A borne-off checker standing on its edge in the tray: 50 × 11, centred on (0, 0). */
export function edgeSurface(set, dark, seed) {
  const S = SETS[set]; const HALF = 25; const T = 5.3;
  return (x, y, o) => {
    const d = Math.min(HALF - Math.abs(x), T - Math.abs(y));
    if (d < 0) { o.a = 0; return; }
    const core = set === 'das' && Math.abs(y) < 2.7; // the stone shows between the two brass rims
    if (core) stone(o, dark ? 'marquina' : 'carrara', x * 1.3 + seed * 31, y * 1.3, 960 + seed, 0.34); else if (set === 'das') brass(o, x, y, 980 + seed, 1); else S.skin(o, dark, x * 0.8, y + 4, seed + 20);
    const c = x / (HALF + 0.6);
    o.hm = 12 * Math.sqrt(1 - c * c) - drop(T - Math.abs(y), 1.7) - (set === 'das' ? (core ? 0.5 : 0) : dent(Math.abs(y), 0, 0.7, 0.5));
  };
}

const SPOTS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
/** A die's face, 40 × 40 and centred: bone-coloured, with drilled and filled pips. */
export function dieSurface(value) {
  const bone = rgb('#e6dabc'); const warm = rgb('#cdb78a'); const ink = rgb('#17110d'); const H = 20; const C = 6.5;
  return (x, y, o) => {
    const qx = Math.max(0, Math.abs(x) - H + C); const qy = Math.max(0, Math.abs(y) - H + C);
    const d = Math.min(C - Math.hypot(qx, qy), H - Math.abs(x), H - Math.abs(y));
    if (d < 0) { o.a = 0; return; }
    paint(o, bone); tint(o, warm, clamp(0.3 + fbm(x * 0.05 + value * 9, y * 0.2, 31, 4) * 0.9) * 0.6);
    const streak = n2(x * 0.08 + value, y * 1.1, 33) * 0.035; o.r *= 1 + streak; o.g *= 1 + streak; o.b *= 1 + streak;
    o.hm = 18 - drop(d, 5.2); o.ro = 0.3; o.co = 0.8;
    for (const [px, py] of SPOTS[value]) {
      const r = Math.hypot(x - px * 9.6, y - py * 9.6);
      if (r < 3.7) { paint(o, ink); o.hm -= 1.5 * (1 - (r / 3.7) ** 2) + 0.1; o.ro = 0.35; o.co = 0.7; } else if (r < 4.1) { o.r *= 0.7; o.g *= 0.7; o.b *= 0.7; }
    }
  };
}

/**
 * The dice cup, 60 × 72 and centred: a tapered leather cup seen a little from
 * above, its mouth lined with felt, the lip and the foot stitched, the falcon
 * stamped on it in gold. It is solved by hand (a cone and two ellipses) and
 * given to the studio as a height field.
 */
export function cupSurface(eagle) {
  const TOP = -25; const FOOT = 27; const RT = 25; const RB = 20; const SQ = 0.27; // mouth's flattening
  const hide = rgb('#5b2f1a'); const dark = rgb('#2a140b'); const lining = rgb('#3c0f13'); const thread = rgb('#d9c08c');
  return (x, y, o) => {
    const mouth = Math.hypot(x / RT, (y - TOP) / (RT * SQ));
    const inner = Math.hypot(x / (RT - 2.6), (y - TOP) / ((RT - 2.6) * SQ));
    if (mouth < 1) {
      if (inner < 1) {
        // Down into the cup: lit on the far right wall, black at the bottom.
        const wall = Math.sqrt(Math.max(0, 1 - (x / (RT - 2.6)) ** 2)); const deep = clamp(((y - TOP) / ((RT - 2.6) * SQ) + wall) / (2 * wall + 0.001));
        paint(o, lining, (0.2 + rnd(Math.floor(x * 5), Math.floor(y * 5), 4) * 0.2 + 0.5 * clamp(x / RT * 0.5 + 0.5)) * mix(1, 0.06, smooth(0, 0.55, deep)));
        o.hm = 14 - deep * 3; o.ro = 1; return;
      }
      leather(o, hide, x * 1.4, y * 2, 85, 0.6, 0.3); o.hm = 24 + Math.sqrt(Math.max(0, 1 - ((mouth - 0.95) / 0.05) ** 2)) * 0.9; o.ro = 0.4; return;
    }
    // The side: at each height the cup is a circle seen almost edge on.
    const t = (y - TOP) / (FOOT - TOP); const rad = mix(RT, RB, clamp(t)); const c = x / rad;
    if (Math.abs(c) >= 1) { o.a = 0; return; }
    const front = Math.sqrt(1 - c * c); const lipY = TOP + RT * SQ * front; const footY = FOOT + RB * SQ * front * 0.9;
    if (y < lipY || y > footY) { o.a = 0; return; }
    const down = (y - lipY) / (footY - lipY); // 0 at the lip, 1 at the foot
    const round = Math.asin(c) * rad; const tall = down * 54;
    leather(o, hide, round * 1.1, tall * 1.1, 86, 0.62, 0.42);
    tint(o, dark, smooth(0.35, 1, Math.abs(c)) * 0.35 + smooth(0.75, 1, down) * 0.3);
    o.hm = 26 * front - drop((1 - down) * 54, 2) - drop(down * 54 + 0.4, 1.2);
    for (const [at, size] of [[5.2, 0.62], [49.6, 0.62]]) stitch(o, thread, round, tall - at, size);
    for (const at of [8, 46.8]) { const g = dent(tall, at, 0.6, 0.5); o.hm -= g; const k = 1 - g * 0.9; o.r *= k; o.g *= k; o.b *= k; }
    const eu = round / 24 + 0.5; const ev = (tall - 27) / 21 + 0.5;
    if (eu > 0 && eu < 1 && ev > 0 && ev < 1) {
      const m = eagle(eu, ev);
      if (m > 0.5) { const hd = o.hd; brass(o, round, tall, 88, 0.4); o.hd = hd * 0.6; o.hm -= 0.25; o.ro = 0.36; }
    }
  };
}
