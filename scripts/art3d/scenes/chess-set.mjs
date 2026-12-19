// The chess set: a Staunton set after the 1849 pattern, turned and carved in
// boxwood and ebony. Shared by the piece pictures (chess.mjs), the board
// (chess-board.mjs) and the cover (chess-cover.mjs).
// Outlines are in millimetres, y up, half of the turned shape; the scenes are in centimetres.

/** "M0 0L1 2" with y up: the same path with y down, and its mirror image. */
function turned(d) {
  const flip = (sx) => {
    let i = 0;
    return d.replace(/-?\d*\.?\d+/g, (n) => { const v = Number(n) * (i++ % 2 ? -1 : sx); return ` ${v}`; });
  };
  return [flip(1), flip(-1)];
}
const up = (d) => turned(d)[0];
const half = (r, h, d) => ({ box: [-4, -h - 2, h + 6, h + 4], d: turned(d), r });

const HORSE = 'M-12 12 C-14.4 18 -14.6 26 -13.4 33 C-12.2 40.4 -8.6 46.6 -2.6 50.4 C-1.6 53 -.6 55.4 1.4 57.6 C2.8 55.6 3.8 53.2 4.2 50.6 C5.6 50.1 6.8 49.3 8 48 C10.6 45.2 13.2 41.6 16 38.8 C17.4 37.4 18.1 35.6 17.6 34.2 C17.3 33.3 16.6 32.8 15.8 32.6 C15.6 31.4 14.4 30.7 13 30.9 C11.2 31.3 9.6 32.4 7.6 32.7 C6 32.9 4.6 32.3 4 31.2 C3.6 29.6 5 27.4 7 25 C9.8 21.6 12 17 12.2 12 Z';
/** The mane: locks that start on the crest and end in a point on the neck. [on the crest, next on the crest, tip] */
const LOCKS = [
  [[3, 56], [-2, 53.4], [1.2, 43]], [[-2, 53.4], [-7.2, 50], [0.6, 37.6]], [[-7.2, 50], [-12, 44.4], [-0.6, 33.4]],
  [[-12, 44.4], [-14.2, 39.6], [-2.6, 28.2]], [[-14.2, 39.6], [-16.2, 32.6], [-3.2, 24.6]], [[-16.2, 32.6], [-16.8, 27.6], [-4.8, 19.2]],
  [[-16.8, 27.6], [-16.8, 20.6], [-4.6, 15.6]], [[-16.8, 20.6], [-16, 15], [-6, 11.6]], [[-16, 15], [-14, 10], [-8, 10]],
].map(([a, b, t]) => up(`M${a}C${a[0] + 5} ${a[1] - 2.4} ${t[0] + 1.2} ${t[1] + 6} ${t}C${t[0] - 2.4} ${t[1] + 2.4} ${b[0] + 5.4} ${b[1] - 0.8} ${b}L${b[0] - 3} ${b[1] + 1}L${a[0] - 3} ${a[1] + 1}Z`));

export const shapes = {
  king: half(19.5, 80, 'M-3 0L18.7 0Q19.5 0 19.5 .8L19.5 3.5Q19.5 4.7 18.3 4.8L17.6 4.9Q17.1 5 17.1 5.5C17.5 6.2 17.4 7.2 17 8.2C16.2 10.2 13.4 11.6 11.4 14.2C8.6 17.8 7 24 6.3 33C5.9 38 5.9 42 6.6 46L7.4 46.3C8.7 46.4 8.7 48.4 7.4 48.5L7.4 48.9C9 49.1 11.4 49.8 11.7 50.7C11.5 51.6 9 52.2 7.6 52.5L7.6 52.9C8.6 53 9.8 53.4 10 54.1C9.9 54.8 8.4 55.3 7.3 55.5L7 56.2C7.2 60 8.6 66 11 70.6Q11.6 71.8 10.8 72.3L9.8 72.7C8.4 74.7 5.6 75.8 3.3 76.2Q2.9 76.3 2.9 76.8C2.9 77.8 2.5 78.4 0 78.4L-3 78.4Z'),
  queen: half(18.5, 70, 'M-3 0L17.7 0Q18.5 0 18.5 .8L18.5 3.3Q18.5 4.4 17.4 4.5L16.7 4.6Q16.2 4.7 16.2 5.2C16.6 5.9 16.5 6.8 16.1 7.8C15.4 9.6 12.7 10.9 10.8 13.4C8.1 16.8 6.6 22 5.9 29C5.5 33.5 5.5 37 6.1 40.2L6.9 40.5C8.1 40.6 8.1 42.4 6.9 42.5L6.9 42.9C8.4 43.1 10.6 43.8 10.9 44.6C10.7 45.5 8.4 46 7 46.3L7 46.6C8 46.7 9.1 47.1 9.3 47.8C9.1 48.5 7.8 48.9 6.6 49.1L6.3 49.7C6.4 53.5 7.7 59.4 11.5 64.6Q11.9 65.5 11.1 65.5L9.9 65.3Q8.6 63.9 8.2 63C7.4 65.2 4.6 66.6 2.2 67.1Q1.6 67.3 1.6 68L1.6 69L-3 69Z'),
  bishop: half(16.3, 58, 'M-3 0L15.5 0Q16.3 0 16.3 .8L16.3 3Q16.3 4 15.3 4.1L14.7 4.2Q14.2 4.3 14.2 4.8C14.6 5.4 14.5 6.2 14.1 7.1C13.4 8.8 11 10 9.3 12.2C7 15.2 5.6 19.5 5 25C4.7 28 4.7 30.6 5.2 32.6L5.9 32.8C6.9 32.9 6.9 34.5 5.9 34.6L5.9 34.9C7.2 35 9.2 35.6 9.4 36.4C9.2 37.1 7.2 37.6 6 37.8L6 38.1C6.8 38.2 7.6 38.5 7.7 39.1C7.6 39.7 6.4 40 5.2 40.2L4.9 40.6C6.9 42 8 44.4 8 46.6C8 50.6 4.9 53.8 2 56Q1.3 56.5 1.3 57L1.3 58L-3 58Z'),
  rook: half(17, 50, 'M-3 0L16.2 0Q17 0 17 .8L17 3.2Q17 4.2 16 4.3L15.4 4.4Q14.9 4.5 14.9 5C15.3 5.6 15.2 6.5 14.8 7.4C14.1 9 12.2 10.2 11 12.4C9.4 15.2 8.6 20 8.3 26C8.2 28 8.2 30 8.4 31.4L9.2 31.6C10.3 31.7 10.3 33.3 9.2 33.4L9.2 33.7C10.5 33.8 12.2 34.3 12.4 35C12.2 35.7 10.4 36 9.5 36.2L9.4 36.8C9.5 38.6 10.4 40 11.7 41Q12.3 41.5 12.3 42.2L12.3 48.2Q12.3 48.9 11.6 48.9L9.3 48.9Q8.7 48.9 8.7 48.3L8.7 44.3Q8.6 43.7 8 43.7L-3 43.7Z'),
  pawn: half(14.6, 42, 'M-3 0L13.9 0Q14.6 0 14.6 .7L14.6 2.8Q14.6 3.7 13.6 3.8L13.1 3.9Q12.6 4 12.6 4.4C13 5 12.9 5.8 12.5 6.6C11.8 8 9.8 9 8.3 10.8C6.2 13.4 5 17 4.5 21C4.3 23 4.3 24.6 4.6 25.6L5.4 25.8C6.6 25.9 8.4 26.5 8.6 27.2C8.4 27.9 6.6 28.3 5.5 28.5L5 28.9L4.4 30L4 34L-3 34Z'),
  stand: half(16.8, 16, 'M-3 0L16 0Q16.8 0 16.8 .8L16.8 3.2Q16.8 4.2 15.8 4.3L15.2 4.4Q14.7 4.5 14.7 5C15.1 5.6 15 6.4 14.7 7.2C14.2 8.5 13.2 9.4 12.7 10.6L13.3 10.8C14.6 10.9 14.6 12.9 13.3 13L-3 13Z'),
  cross: { box: [-5, -5, 10, 10], d: 'M-2.1-4.3Q0-3.9 2.1-4.3Q1-2.3.95-.95Q2.3-1 4.3-2.1Q3.9 0 4.3 2.1Q2.3 1 .95.95Q1 2.3 2.1 4.8L-2.1 4.8Q-1 2.3-.95.95Q-2.3 1-4.3 2.1Q-3.9 0-4.3-2.1Q-2.3-1-.95-.95Q-1-2.3-2.1-4.3Z' },
  horse: { box: [-18, -60, 50, 50], d: up(HORSE) },
  mane: { box: [-22, -60, 50, 50], d: LOCKS },
  lines: { box: [-18, -60, 50, 50], d: ['M19 33.7C16.8 33.6 14.4 33.6 12.2 34.8', 'M8.2 33.6C5 33.9 1.6 35.4 .4 38.6C-.4 41 .2 43.8 1.8 46'].map((d) => ({ d: up(d), stroke: 0.1 })) },
  eye: { box: [1, -50, 12, 12], d: up('M4.2 43C5.2 44.8 7 45.2 8.8 43.7C7.9 42.3 5.8 41.9 4.2 43Z') },
  nostril: { box: [10, -42, 12, 12], d: up('M13.6 36.2C14.2 37.4 15.6 37.2 16 36C16 35.2 14.5 34.9 13.6 36.2Z') },
};

export const glsl = `
#ifndef MANE
#define MANE 1.5 // how far the locks stand out, mm: deep, so that a small picture shows them
#endif
const int KING = 1, QUEEN = 2, BISHOP = 3, KNIGHT = 4, ROOK = 5, PAWN = 6;
float lathe(int i, vec3 p) { return sh(i, vec2(length(p.xz), -p.y)); } // millimetres
/** A soft V cut, w wide and deep, along a drawn line or inside a drawn shape. */
float cut(float d, float w, float deep) { return deep * smoothstep(w, 0., d); }

/** The carved part of the knight, looking along +x; millimetres. */
float horse(vec3 p) {
  vec2 q = vec2(p.x, -p.y); float z = abs(p.z);
  vec3 a = vec3(p.x, p.y, p.z);
  // Volumes: neck (thick at the foot), head from the cheek to the muzzle, round jaw.
  vec3 k = vec3(1., 1., 1.18);
  float neck = sdCone2(a * k, vec3(-.6, 12., 0.), vec3(-3.6, 26., 0.), 12.8, 10.6);
  neck = smin(neck, sdCone2(a * k, vec3(-3.6, 26., 0.), vec3(-3., 41., 0.), 10.4, 8.1), 3.);
  neck = smin(neck, sdCone2(a * k, vec3(-3., 41., 0.), vec3(2., 47., 0.), 8., 5.6), 3.) / 1.1;
  float head = sdCone2(a, vec3(5.4, 42.6, 0.), vec3(14.2, 36.2, 0.), 5.9, 3.9);
  head = smin(head, sdEllipsoid(a - vec3(3.6, 39.8, 0.), vec3(5.9, 6.6, 6.6)), 2.4);
  head = smin(head, sdEllipsoid(a - vec3(15., 35.6, 0.), vec3(3.6, 3.4, 4.3)), 2.);          // lips and nostrils are wider than the nose
  float brow = sdEllipsoid(vec3(a.x, a.y, z) - vec3(6.8, 45.5, 3.9), vec3(2.7, 1.3, 1.5)); // the bone over the eye
  head = smin(head, brow, 1.6);
  float d = smin(neck, head, 1.1);
  // The sawn outline, its edges rounded by the knife.
  d = smax(d, sh(SH_horse, q), 3.2);
  // Mane: raised locks that follow the neck, with a groove between each two.
  d -= MANE * smoothstep(0., 1.9, -sh(SH_mane, q)) * smoothstep(3., 0., q.x);
  // Ears: two leaves, hollowed to the front.
  vec3 e = (vec3(p.x, p.y, z) - vec3(.6, 49.4, 2.9)) * vec3(1., 1., 1.25); e.yz *= rot(.12); e.xy *= rot(-.12);
  float ear = sdCone2(e, vec3(0.), vec3(.5, 7., 0.), 2.45, .7) / 1.25;
  ear = smax(ear, -sdCone2(e - vec3(2., 1.6, .5), vec3(0.), vec3(-.6, 4., 0.), 1.4, .5), .4);
  d = smax(d, p.y - 50.6 - .35 * (p.x - 1.), 1.); // the poll between the ears
  d = smin(d, ear, .9);
  d += cut(sh(SH_lines, q), 1., .75);
  // Eye: a hollow with the ball in it, and a nostril.
  d += cut(sh(SH_eye, q), 1.3, .8);
  d = smin(d, sdEllipsoid(vec3(p.x, p.y, z) - vec3(6.6, 43.6, 4.6), vec3(1.5, 1.1, 1.2)), .15);
  d += cut(sh(SH_nostril, q) + .5, .9, 1.1);
  return d;
}

/** One piece standing at the origin, in centimetres. x: distance, y: 1 wood, 2 felt. */
vec2 piece(int kind, vec3 c) {
  vec3 p = c * 10.; float d, r = length(p.xz), foot;
  if (kind == KING) {
    d = lathe(SH_king, p); d = smin(d, extrude(sh(SH_cross, vec2(p.x, 83. - p.y) / 1.15) * 1.15, p.z, 1.4, .4), .5); foot = 18.9;
  } else if (kind == QUEEN) {
    d = lathe(SH_queen, p); foot = 17.9;
    float a = atan(p.z, p.x), s = PI / 4.; a = mod(a + s * .5, s) - s * .5; vec2 q = vec2(sin(a) * r, p.y - 66.7);
    if (r > 6.) d = smax(d, -max(length(q) - 2.75, 7.6 - r), .5);
    d = smin(d, sdSphere(p - vec3(0., 70.3, 0.), 2.7), .4);
  } else if (kind == BISHOP) {
    d = lathe(SH_bishop, p); foot = 15.7; d = smin(d, sdSphere(p - vec3(0., 58.7, 0.), 1.95), .35);
    vec3 q = p - vec3(1., 47.6, 0.); q.xy *= rot(.85); // the mitre's cut
    d = smax(d, -max(abs(q.y) - .62, -q.x - 1.), .3);
  } else if (kind == KNIGHT) {
    d = lathe(SH_stand, p); foot = 16.2; d = min(d, max(horse(p) * .62, 12.4 - p.y)); // the cuts make it steeper than a true distance
  } else if (kind == ROOK) {
    d = lathe(SH_rook, p); foot = 16.4;
    for (int i = 0; i < 3; i++) { vec2 q = p.xz * rot(PI / 3. * float(i) + .3); d = smax(d, -max(abs(q.y) - 1.75, 45. - p.y), .45); }
  } else { d = lathe(SH_pawn, p); foot = 14.; d = smin(d, sdSphere(p - vec3(0., 35.2, 0.), 7.1), .5); }
  vec2 o = vec2(max(d, .7 - p.y), 1.);              // the wood ends .7 mm above the board:
  o = U(o, vec2(sdCyl(p - vec3(0., .4, 0.), .4, foot, .2), 2.)); // green baize
  return vec2(o.x * .1, o.y);
}

/** Boxwood (dark = 0) or ebony, French polished; the grain runs up the piece. seed: no two alike. */
Mat pieceWood(vec3 p, float dark, float seed) {
  vec3 q = vec3(p.y, p.x, p.z) + vec3(seed * 7.3, seed * 3.1, seed * 5.7);
  Mat m; if (dark > .5) m = wood(q, hex(0x2C211B), hex(0x18110E), 3.4, .5, .7); else {
    m = wood(q, hex(0xDDB57C), hex(0xD5A96D), 8., .03, .5); // box is dense and even: hardly any rings
    m.col *= 1. + .1 * fbm(vec3(q.x * .35, q.yz * 1.6), 3);
  }
  m.coatRough = mix(.17, .15, dark) + .05 * fbm(p * 2.3 + seed, 3);
  return m;
}
/** The drawn outlines are pictures: measure the slope over a few of their dots, or polished wood shows them. */
vec3 smoothed(vec3 p, float e) {
  vec3 n = vec3(0.);
  for (int i = 0; i < 4; i++) { vec3 k = .5773 * (2. * vec3(((i + 3) >> 1) & 1, (i >> 1) & 1, i & 1) - 1.); n += k * map(p + k * e).x; }
  return normalize(n);
}
/** Old polish stays in the grooves. p, n: in the scene. */
float grooves(vec3 p, vec3 n) { return 1. - .5 * smoothstep(.25, .9, cavity(p, n, .09)); }
Mat baize(vec3 p) { Mat m = plain(hex(0x1E3A26) * (1. + .3 * noise(p * 60.)), .95); m.spec = .1; return m; }
`;

/** One warm softbox high on the left, a weak cool one on the right, a dim room. Pieces, board and marks share it;
 *  far = how many times further away (and larger), so that a whole board is lit evenly. */
export const lampsAt = (far) => [
  { at: [-62, 92, -18], look: [0, 0, 0], size: [46, 46], color: [1, 0.9, 0.76], power: 15 },
  { at: [88, 46, 40], look: [0, 2, 0], size: [26, 60], color: [0.72, 0.84, 1], power: 4 },
  { at: [-20, 40, 110], look: [0, 2, 0], size: [90, 24], color: [1, 0.93, 0.84], power: 3.4 },
  { at: [34, 62, -130], look: [0, 2, 0], size: [130, 30], color: [1, 0.95, 0.88], power: 7 }, // draws the upper edges of the dark pieces
].map((l) => ({ ...l, at: l.at.map((v) => v * far), size: l.size.map((v) => v * far) }));
export const env = [[0.34, 0.32, 0.3], [0.16, 0.145, 0.13], [0.05, 0.04, 0.03]];
export const film = { exposure: 1.12, contrast: 0.1 };

/** The game's camera: looks down on the board at this angle, without perspective. */
export const ELEVATION = 53;
const SIN = Math.sin((ELEVATION * Math.PI) / 180);
const COS = Math.cos((ELEVATION * Math.PI) / 180);
/** `at` such that the origin lands `low` cm above the lower edge of a picture `tall` cm high. */
export function gameCamera(tall, low) {
  const k = tall / 2 - low;
  const at = [0, COS * k, -SIN * k];
  return { ortho: tall, at, eye: [at[0], at[1] + SIN * 200, at[2] + COS * 200] };
}

/** The board: 8 x 8 squares of SQ cm, a thin inlaid line, then the frame. js/css place the pieces by these numbers. */
export const SQ = 5.55;
export const FIELD = SQ * 4;         // half the playing field
export const HALF = FIELD + 2.56;    // half the board with its frame
export const THICK = 2.2;
export const veneerGlsl = `
/** Sliced veneer, grain along x. Softer than wood(): thin streaks and short pores instead of hard rings. */
Mat veneer(vec3 p, vec3 pale, vec3 deep, float rings, float ring, float pores) {
  vec2 w = p.yz + .5 * vec2(fbm(vec3(p.x * .14, p.yz * .3), 3), fbm(vec3(p.x * .14 + 31., p.yz * .3), 3));
  float r = length(w - vec2(-5.3, 3.1)) * rings, f = fract(r), id = floor(r);
  float late = smoothstep(.1, .8, f) * smoothstep(1., .86, f) * (.35 + .65 * hash1(id));
  float broad = fbm(vec3(p.x * .2, w * 1.6), 3), streak = fbm(vec3(p.x * .45, w * 9.), 3), fibre = fbm(vec3(p.x * 1.4, w * 40.), 2);
  float pore = smoothstep(.38, .75, noise(vec3(p.x * 2.6, w * 46.))) * smoothstep(-.3, .5, streak + broad) * pores;
  vec3 c = mix(pale, deep, clamp(.28 + ring * late + .55 * broad + .5 * streak, 0., 1.)) * (1. + .12 * fibre) * (1. - .5 * pore);
  Mat m = plain(c, .5 + .1 * pore); m.coat = .5; return m;
}
`;
export const boardGlsl = `${veneerGlsl}
const float SQ = ${SQ.toFixed(3)}, FIELD = ${FIELD.toFixed(3)}, HALF = ${HALF.toFixed(3)}, THICK = ${THICK.toFixed(3)};
float board(vec3 p) { return sdRound(p + vec3(0., THICK * .5, 0.), vec3(HALF, THICK * .5, HALF), .28); }
/** Maple and walnut veneer, a maple line between two black ones, a mitred walnut frame; satin lacquer. */
Mat boardWood(vec3 p) {
  vec2 a = abs(p.xz); float out1 = max(a.x, a.y); Mat m;
  if (out1 < FIELD && p.y > -.05) {
    vec2 k = floor(p.xz / SQ), f = abs(p.xz / SQ - k - .5); bool dark = mod(k.x + k.y, 2.) > .5; float h = hash1(k.x * 7.3 + k.y * 31.7 + 200.), g = hash1(k.x * 3.1 + k.y * 17.9 + 90.);
    vec3 q = vec3(p.z * (g > .5 ? 1. : -1.) + h * 60., p.y + g * 9., p.x + h * 23.); // every square is its own cut of veneer
    if (dark) m = veneer(q, hex(0x8A6546), hex(0x49301E), 3.2, .5, 1.); else m = veneer(q, hex(0xEFDFBD), hex(0xD9BF94), 2.6, .3, .1);
    m.col *= .93 + .14 * g; m.col *= 1. - .5 * smoothstep(.4965, .4995, max2(f)); // the glue line
  } else {
    float s = out1 - FIELD;
    if (s < .34 && p.y > -.05) { if (s > .08 && s < .26) m = wood(p, hex(0xE6CB98), hex(0xD2AE74), 5., .04, .5); else m = plain(hex(0x120C08), .4); }
    else {
      bool side = a.x > a.y; vec3 q = side ? vec3(p.z, p.x, p.y) : vec3(p.x, p.z, p.y); q += side ? vec3(40. * sign(p.x), 3., 1.) : vec3(90. * sign(p.z), 7., 5.);
      m = veneer(q, hex(0x553A27), hex(0x28180E), 3.4, .5, 1.); m.col *= 1. - .6 * smoothstep(.03, .005, abs(a.x - a.y) * .7071); // the mitre
    }
  }
  m.coatRough = .2 + .04 * fbm(p * .8, 3); return m;
}
`;
