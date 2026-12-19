// The cover of Nərd: a corner of the walnut board the game is played on (the
// "qoz" board of scripts/nard-art: same measurements, inlay and woods), with
// marble checkers in brass rims, the leather cup and a 6-5 on the dice.
import { EAGLE_PATH } from '../../../js/lib/dom.js';
import { veneerGlsl } from './chess-set.mjs';
import { room, film, env } from './chess-cover.mjs';

const f = (v) => Number(v).toFixed(4);
const TURN = -0.36;          // how far the board is turned from the camera
const FROM = [9.5, 11];       // this place on the board (cm from its near left corner) stands at the origin
const notch = (k) => 4.1 + k * 5; // the middle of point k, counted from the left

/** Checkers: across, in from the near edge, height of the middle, dark. Two lie on others. */
const CHECKERS = [
  [notch(0), 4.02, 0.45, 0], [notch(0) + 0.05, 8.3, 0.45, 0], [notch(0) - 0.1, 4.2, 1.35, 0],
  [notch(2), 4.02, 0.45, 1], [notch(2) - 0.08, 8.28, 0.45, 1], [notch(2) + 0.1, 12.6, 0.45, 1],
  [notch(4), 4.02, 0.45, 0], [notch(4), 8.3, 0.45, 0],
  [notch(1), 47.9, 0.45, 1], [notch(1), 43.7, 0.45, 1], [notch(3), 47.9, 0.45, 0], [notch(5), 47.9, 0.45, 1],
];
const CUP = [10.6, 19.4];
/** Dice: across, in, turn, how it lies (which face is up). */
const DICE = [[8.7, 11.6, 0.5, 6], [10.9, 9.3, -0.25, 5]];

const eye = [0, 17.5, 44];

export default {
  shapes: { eagle: { box: [0, -78, 1216, 1216], d: { d: EAGLE_PATH, rule: 'evenodd' } } },
  steps: 220,
  glsl: `${veneerGlsl}
${room}
const int CHECKERS = ${CHECKERS.length}, DICE = ${DICE.length};
const vec4 AT[CHECKERS] = vec4[](${CHECKERS.map((c) => `vec4(${c.map(f).join(',')})`).join(',')});
const vec4 DIE[DICE] = vec4[](${DICE.map((d) => `vec4(${d.map(f).join(',')})`).join(',')});
const vec2 CUP = vec2(${CUP.map(f).join(',')});
const float WALL = 1.6, HIGH = 1.25, DEEP = -1.5, STEP = .65, TIP = 18.1; // the frame is WALL wide and stands HIGH over the floor

/** Board axes: x across, y up, z in from the near edge. */
vec3 onBoard(vec3 p) { vec2 q = rot(${f(TURN)}) * vec2(p.x, -p.z); return vec3(q.x + ${f(FROM[0])}, p.y, q.y + ${f(FROM[1])}); }
/** The case is two equal halves: fold the right one over the left. */
vec3 folded(vec3 b) { return vec3(b.x < 33.6 ? b.x : 67.2 - b.x, b.y, b.z); }
float fromEnds(float z) { return min(z, 52. - z) - WALL; }                // how far in from the near or far wall
float column(float x) { return mod(x - WALL, 5.) - 2.5; }                  // across one point

/** 1 frame, 2 floor, 3 the step with its half rings. */
vec2 board(vec3 b) {
  vec3 q = folded(b); vec2 mid = vec2(16.6, 26.);
  float outer = sdRound(q - vec3(16.79, (HIGH + DEEP) * .5, 26.), vec3(16.79, (HIGH - DEEP) * .5, 26.), .3);
  float open = sdBox2(q.xz - mid, vec2(15., 24.4));
  vec2 w = vec2(-open, q.y - HIGH) + .2; float frame = max(outer, min(max2(w), 0.) + length(max(w, 0.)) - .2);
  float deep = fromEnds(q.z), ring = max(deep - 2.4, 2.4 - length(vec2(column(q.x), deep - 2.4)));
  vec2 s = vec2(max(ring, open - .1), q.y - STEP) + .1; float rim = min(max2(s), 0.) + length(max(s, 0.)) - .1;
  return U(U(vec2(frame, 1.), vec2(max(max(open - .3, q.y), DEEP - q.y), 2.)), vec2(max(rim, -q.y - .2), 3.));
}

/** A checker: marble, 4 brass rims. 42 mm across, 9 mm thick. */
vec2 checker(vec3 q) {
  vec2 p = vec2(length(q.xz), abs(q.y));
  return U(vec2(sdRound2(p, vec2(2.05, .375), .07), 4.), vec2(sdRound2(p - vec2(1.92, .33), vec2(.18, .12), .07), 5.));
}

/** The cup: 6 hide, 7 thread, 8 felt lining. 94 mm high. */
const float LIP = 9.4;
float cupRadius(float y) { return mix(3.2, 3.95, y / LIP); }
vec2 cup(vec3 q) {
  float r = length(q.xz), R = cupRadius(q.y);
  vec2 wall = vec2(abs(r - R + .16) - .16, abs(q.y - LIP * .5) - LIP * .5) + .13; float side = min(max2(wall), 0.) + length(max(wall, 0.)) - .13;
  side = min(side, sdCyl(q - vec3(0., .5, 0.), .42, 3.1, .1));
  for (int i = 0; i < 2; i++) side += .05 * smoothstep(.06, 0., abs(q.y - (i == 0 ? 1.25 : LIP - 1.25))) * step(R - .12, r); // tooled lines
  vec2 o = vec2(side * .98, r < R - .24 && q.y < LIP - .06 ? 8. : 6.);
  float n = 46., a = atan(q.z, q.x) / (2. * PI) * n, k = fract(a) - .5, y = q.y < LIP * .5 ? .82 : LIP - .82;
  vec3 t = vec3(k * 2. * PI * R / n, q.y - y, r - R - .015); // saddle stitches, lying a little aslant
  return U(o, vec2(sdCapsule(t, vec3(-.15, -.022, 0.), vec3(.15, .022, 0.), .048), 7.));
}

/** Distance on a face to the nearest of its pips. */
float pips(vec2 u, int v) {
  const float S = .42; float one = length(u), four = length(abs(u) - S), two = min(length(u - S), length(u + S));
  if (v == 1) return one; if (v == 2) return two; if (v == 3) return min(one, two); if (v == 4) return four;
  return v == 5 ? min(one, four) : min(four, length(vec2(abs(u.x) - S, u.y)));
}
const float SIDE = .88;
/** The face a point of a die belongs to (xy on it, z out of it), and its number: 1 and 6, 2 and 5, 3 and 4 lie opposite. */
vec3 face(vec3 q, out int v) {
  vec3 a = abs(q);
  if (a.y >= a.x && a.y >= a.z) { v = q.y > 0. ? 6 : 1; return vec3(q.zx, a.y); }
  if (a.z >= a.x) { v = q.z > 0. ? 5 : 2; return vec3(q.xy, a.z); }
  v = q.x > 0. ? 3 : 4; return vec3(q.zy, a.x);
}
float die(vec3 q) {
  float d = smax(sdRound(q, vec3(SIDE), .12), length(q) - 1.36, .1); int v; vec3 u = face(q, v); // corners tumbled round
  float p = pips(u.xy, v); return smax(d, .19 - length(vec2(p, u.z - SIDE - .125)), .03);
}

vec3 ofChecker(vec3 b, int i) { return b - AT[i].xzy; }
vec3 ofDie(vec3 b, int i) { vec3 q = b - vec3(DIE[i].x, SIDE, DIE[i].y); q.xz *= rot(DIE[i].z); if (DIE[i].w < 5.5) q = vec3(q.x, -q.z, q.y); return q; }
vec3 ofCup(vec3 b) { vec3 q = b - vec3(CUP.x, 0., CUP.y); q.xz *= rot(2.9); return q; }
vec2 map(vec3 p) {
  vec3 b = onBoard(p); vec2 o = board(b);
  for (int i = 0; i < CHECKERS; i++) {
    vec3 q = ofChecker(b, i); float near = max(length(q.xz) - 2.1, abs(q.y) - .45); if (near > .4) { o.x = min(o.x, near); continue; }
    vec2 d = checker(q); o = U(o, vec2(d.x, d.y + 10. * float(i + 1)));
  }
  for (int i = 0; i < DICE; i++) {
    vec3 q = ofDie(b, i); float near = length(q) - 1.4; if (near > .4) { o.x = min(o.x, near); continue; }
    o = U(o, vec2(die(q), 9. + 200. * float(i + 1)));
  }
  vec3 q = ofCup(b); float near = max(length(q.xz) - 4., q.y - LIP); if (near > .5) o.x = min(o.x, near); else o = U(o, cup(q));
  return o;
}

Mat marble(vec3 p, float dark) {
  vec3 q = p + .5 * vec3(fbm(p * 1.1, 3), fbm(p * 1.1 + 9., 3), fbm(p * 1.1 + 21., 3));
  float gate = smoothstep(-.35, .3, noise(p * .9 + 4.)), big = abs(noise(q * .95)), small = abs(noise(q * 2.1 + 7.)), cloud = fbm(q * .7, 4);
  float wide = dark > .5 ? .035 : .09, vein = max((1. - smoothstep(0., wide, big)) * gate, .6 * (1. - smoothstep(0., wide, small)) * gate);
  Mat m = plain(dark > .5 ? mix(vec3(.006, .006, .0065), vec3(.02, .021, .023), .5 + cloud) : mix(vec3(.56, .5, .41), vec3(.34, .32, .29), clamp(.15 + cloud, 0., 1.)), .3);
  m.col = mix(m.col, dark > .5 ? vec3(.62, .58, .5) : vec3(.24, .235, .23), vein * (dark > .5 ? .8 : .7)); m.coat = .85; m.coatRough = .07; return m;
}
Mat darkWalnut(vec3 q) { return veneer(q, hex(0x62432E), hex(0x2B1A10), 3.4, .5, 1.); }

void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  if (id == 0) { m = table(p); return; }
  vec3 b = onBoard(p); int what = id % 10, item = id / 10;
  if (what == 9) { // bone, with drilled and inked pips
    vec3 q = ofDie(b, item / 20 - 1); int v; vec3 u = face(q, v); m = ivory(q + float(item) * 3.); m.sss = 0.; m.col *= vec3(1., .96, .88); m.coat = .7; m.coatRough = .1;
    if (pips(u.xy, v) < .155 && u.z > SIDE - .12) { m = plain(hex(0x17110D), .35); m.coat = .5; } return;
  }
  if (item > 0) {
    vec3 q = ofChecker(b, item - 1); float s = float(item);
    if (what == 5) { float a = atan(q.z, q.x); m = brass(vec3(a * 2.1, length(q.xz), q.y) + s * 5.); m.rough += .05; m.col *= 1. - .45 * cavity(p, n, .06); } else { q.xz *= rot(s * 1.9); m = marble(q + s * 13.7, AT[item - 1].w); }
    return;
  }
  if (what > 5) {
    vec3 q = ofCup(b);
    if (what == 7) { m = plain(hex(0xD9C08C) * (1. + .15 * noise(p * 40.)), .7); return; }
    if (what == 8) { m = plain(hex(0x3C0F13) * (.9 + .3 * noise(p * 50.)), 1.); m.spec = .1; return; }
    float a = atan(q.z, q.x) - 1.57, R = cupRadius(q.y), wear = fbm(q * .8, 3); vec2 e = vec2(a * R, q.y - 4.75) / 4.1;
    m = plain(hex(0x6E3318) * (1. + .22 * wear) * (1. - .45 * cavity(p, n, .1)), .46 + .08 * wear); m.coat = .28; m.coatRough = .3;
    if (max2(abs(e)) < .5 && n.y < .5 && sh(SH_eagle, vec2(e.x + .5, .5 - e.y) * 1216. + vec2(0., -78.)) < 0.) { m = brass(q + 2.); m.rough = .46; m.coat = 0.; } // gold foil
    return;
  }
  vec3 q = folded(b); float side = b.x < 33.6 ? 0. : 1.;
  if (what == 1) {
    float x = min(q.x, 33.58 - q.x), z = min(q.z, 52. - q.z); bool ends = z < x; float d = min(x, z), along = ends ? q.x : q.z;
    float far = ends ? step(26., q.z) : step(16.8, q.x);
    m = darkWalnut(vec3(along + far * 70. + side * 31., ends ? q.z : q.x, q.y * .7 + far * 4. + (ends ? 0. : 9.)));
    if (n.y > .5) {
      m.col *= 1. - .6 * smoothstep(.03, .005, abs(x - z) * .7071); // the mitre
      float l = d - .8; // a rope of marquetry: two rows of dark and light blocks between two black lines
      if (abs(l) < .235) { float t = (along + (l > 0. ? .135 : 0.)) / .27, k = floor(t); bool pale = mod(k, 2.) > .5;
        if (abs(l) > .165) m = plain(hex(0x140E0A), .45); else { if (pale) m = wood(q + k, hex(0xE6C8A2), hex(0xBE9468), 4., .1, .4); else m = wood(q + k, hex(0x3A2417), hex(0x1C110B), 4., .3, .4); m.col *= 1. - .5 * smoothstep(.43, .5, abs(t - k - .5)); } }
    }
    m.coatRough = .16 + .05 * fbm(p * .8, 3); return;
  }
  float deep = fromEnds(q.z);
  if (what == 3) { m = darkWalnut(vec3(q.x + side * 40., q.z + 3., q.y + 2.)); m.col *= .8; m.coatRough = .2; return; }
  m = veneer(vec3(q.z + side * 70., q.x, 2.), hex(0x94704F), hex(0x4A2F1F), 3., .55, 1.);
  float s = deep - 2.4, c = column(q.x), in_ = (2.4 * (1. - s / TIP) - abs(c)) * .991; // a point, let into the floor
  if (s > 0. && s < TIP + .3 && length(vec2(c, s)) > 2.4) {
    float k = floor((q.x - WALL) / 5.) + (q.z > 26. ? 1. : 0.);
    if (in_ > 0.) { vec3 g = vec3(q.z * 1.02 + k * 17., q.x, 4. + k); if (mod(k, 2.) < .5) m = veneer(g, hex(0xE6C8A2), hex(0xB98F62), 2.6, .35, .5); else m = veneer(g, hex(0x2E2722), hex(0x120E0C), 3.4, .4, .6); }
    m.col *= 1. - .6 * smoothstep(.03, .01, abs(in_));
  }
  m.coatRough = .2 + .05 * fbm(p * .8, 3); m.coat = .4;
}
float relief(int id, vec3 p) {
  if (id != 6) return 0.;
  vec3 q = ofCup(onBoard(p)); return .012 * leatherHeight(q, 7.5) + .01 * noise(q * 1.7);
}`,
  defaults: {
    bounds: { min: [-22, -1.55, -50], max: [40, 9.45, 22] }, bake: 224, eps: 0.0012, safe: 0.85,
    camera: { eye, at: [0, 2.6, 0], fov: 29, aperture: 0.42, focus: Math.hypot(eye[1] - 1.5, eye[2] - 1) },
    lights: [
      { at: [-38, 36, 6], look: [0, 2, 0], size: [32, 32], color: [1, 0.88, 0.72], power: 19 },
      { at: [38, 22, -16], look: [0, 2, 0], size: [14, 36], color: [0.76, 0.86, 1], power: 5 },
      { at: [-34, 30, -56], look: [0, 2, 0], size: [30, 12], color: [1, 0.93, 0.84], power: 3 },
      { at: [8, 40, 46], look: [0, 3, 0], size: [44, 10], color: [1, 0.92, 0.82], power: 2.5 },
    ],
    env, film: { ...film, exposure: 1.25 }, ground: { mode: 'solid', y: -1.5 }, opaque: true, bounces: 6, spp: 240, clean: 3, cleanPower: 0.5, clamp: 3,
  },
  images: [{ name: 'cover', file: 'img/covers/nerd.jpg', w: 1080, h: 1440, shrink: 2 / 3, quality: 0.9 }],
};
