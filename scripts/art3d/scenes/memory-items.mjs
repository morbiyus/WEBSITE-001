// The eight things printed on the faces of Yaddaş's cards, each photographed
// on its own (transparent, with its real shadow) and laid over the ivory face
// in css/style.css. Real sizes, in centimetres; one sheet of 4 x 2 pictures.
// The rook is the one of the chess set (chess-set.mjs).
import { shapes as chessShapes, glsl as chessGlsl } from './chess-set.mjs';

/** The compass dial, in millimetres round its middle: ticks every 5 degrees, longer every 45, and an eight-point rose. */
const ticks = Array.from({ length: 72 }, (_, i) => {
  const a = (i * 5 * Math.PI) / 180;
  const r0 = i % 9 === 0 ? 15.2 : i % 3 === 0 ? 16.4 : 17.2;
  const p = (r) => `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`;
  return `M${p(r0)}L${p(18.4)}`;
}).join('');
const rose = Array.from({ length: 16 }, (_, i) => {
  const a = (i * 22.5 * Math.PI) / 180;
  const r = i % 4 === 0 ? 12 : i % 2 === 0 ? 7 : 2.2;
  return `${i ? 'L' : 'M'}${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`;
}).join('') + 'Z';
const letter = (text) => ({ box: [-4, -4, 8, 8], text, font: '600 6.4px Georgia, serif' });

/** The grapes: a bunch lying on its side, stalk to the left. x, y, z, radius. */
const GRAPES = (() => {
  const out = [];
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // berries packed into a cone that narrows to the tip; none may sink into another by more than 0.6 mm
  for (let tries = 0; tries < 40000 && out.length < 30; tries++) {
    const t = rnd();
    const R = 2.5 * (1 - t) ** 0.7 + 0.25;
    const a = rnd() * Math.PI * 2;
    const s = (0.3 + 0.7 * Math.sqrt(rnd())) * R;
    const r = 0.74 + rnd() * 0.1;
    const g = [-2.3 + t * 5.4, Math.cos(a) * s, Math.sin(a) * s, r];
    if (out.every(([x, y, z, q]) => Math.hypot(x - g[0], y - g[1], z - g[2]) > q + r - 0.14)) out.push(g);
  }
  const low = Math.min(...out.map(([, y, , r]) => y * 0.82 - r));
  return { axis: -low, berries: out.map(([x, y, z, r]) => [x, y * 0.82 - low, z, r]) }; // a bunch lying down settles a little flatter
})();

/** The key: 70 mm of cast brass lying flat, in its own axes (memory-cover.mjs lays it on a card). */
export const KEY = `
float keyShape(vec3 q) { // q: along the key (bow at -x), y up through its middle
  vec2 b = q.xz - vec2(-2.85, 0.); float lobes = 1e5;                                          // the bow: three round lobes, a clover
  for (int i = 0; i < 3; i++) { float a = PI + float(i) * 2.094; lobes = min(lobes, length(b - .52 * vec2(cos(a), sin(a))) - .6); }
  float bow = extrude(abs(lobes) - .15, q.y, .15, .08);
  bow = min(bow, sdCyl((q - vec3(-2.05, 0., 0.)).yxz, .25, .17, .06));                         // its neck
  float collar = sdCyl((q - vec3(-1.62, 0., 0.)).yxz, .13, .3, .08);
  float bead = sdCyl((q - vec3(-1.22, 0., 0.)).yxz, .07, .26, .06);
  float shaft = sdCyl((q - vec3(.65, 0., 0.)).yxz, 2.2, .19, .1);
  vec3 w = q - vec3(2.3, 0., -.55); float bit = sdRound(w, vec3(.42, .12, .5), .05);            // the bit, with its wards cut
  bit = smax(bit, -sdBox(w - vec3(-.12, 0., -.18), vec3(.06, .3, .38)), .02);
  bit = smax(bit, -sdBox(w - vec3(.18, 0., -.38), vec3(.07, .3, .2)), .02);
  bit = smax(bit, -sdBox(w - vec3(.42, 0., .08), vec3(.08, .3, .14)), .02);
  float d = min(min(bow, shaft), min(collar, bead)); return smin(d, bit, .04);
}
`;
/** Per thing, in the order of NAMES in js/games/memory.js (die, rook, apple, key, emerald, hourglass, compass, grapes): what the camera looks at, how far, how high (degrees), bounds. */
const VIEW = [
  { at: [0.5, 0.8, 0], far: 10.6, up: 24, min: [-1.3, 0, -1.3], max: [1.3, 1.7, 1.3] },
  { at: [1.5, 2.45, 0], far: 18.5, up: 14, min: [-1.8, 0, -1.8], max: [1.8, 5.1, 1.8] },
  { at: [2.1, 3.6, 0], far: 35, up: 18, min: [-4.1, 0, -4.1], max: [4.4, 8, 4.1] },
  { at: [-0.25, 0.2, 0.1], far: 22.5, up: 46, min: [-4.4, 0, -3.6], max: [4.4, 0.5, 3.6] },
  { at: [0.1, 0.4, 0], far: 6.4, up: 38, min: [-1, 0, -1], max: [1, 1.2, 1], env: [[0.5, 0.5, 0.48], [0.2, 0.2, 0.19], [0.06, 0.055, 0.05]] }, // a light tent: glass shows its room
  { at: [2.4, 4, 0], far: 28.5, up: 12, min: [-2.5, 0, -2.5], max: [2.5, 8.05, 2.5] },
  { at: [0.2, 0.3, -0.4], far: 18, up: 40, min: [-2.4, 0, -3.5], max: [2.4, 0.7, 2.4] },
  { at: [1.2, 2.3, 0], far: 30.5, up: 28, min: [-4.4, 0, -3.3], max: [3.6, 5.7, 3.3] },
];
const f = (v) => v.toFixed(4);

export default {
  shapes: {
    ...chessShapes,
    ticks: { box: [-20, -20, 40, 40], d: { d: ticks, stroke: 0.42, cap: 'butt' } },
    rose: { box: [-20, -20, 40, 40], d: rose },
    N: letter('N'), E: letter('E'), S: letter('S'), W: letter('W'),
  },
  shapeSize: 1024,
  steps: 200,
  glsl: `${chessGlsl}
${KEY}
const int GRAPES = ${GRAPES.berries.length};
const vec4 GRAPE[GRAPES] = vec4[](${GRAPES.berries.map((g) => `vec4(${g.map(f).join(',')})`).join(',')});
const float AXIS = ${f(GRAPES.axis)}; // the hidden stalk of the bunch

// ---------- 0 the die: 16 mm of bone, drilled pips ----------
const float SIDE = .8;
float pips(vec2 u, int v) {
  const float S = .38; float one = length(u), four = length(abs(u) - S), two = min(length(u - S), length(u + S));
  if (v == 1) return one; if (v == 2) return two; if (v == 3) return min(one, two); if (v == 4) return four;
  return v == 5 ? min(one, four) : min(four, length(vec2(abs(u.x) - S, u.y)));
}
vec3 face(vec3 q, out int v) {
  vec3 a = abs(q);
  if (a.y >= a.x && a.y >= a.z) { v = q.y > 0. ? 5 : 2; return vec3(q.zx, a.y); }
  if (a.z >= a.x) { v = q.z > 0. ? 3 : 4; return vec3(q.xy, a.z); }
  v = q.x > 0. ? 1 : 6; return vec3(q.zy, a.x);
}
vec3 ofDie(vec3 p) { vec3 q = p - vec3(0., SIDE, 0.); q.xz *= rot(.62); return q; }
float die(vec3 p) {
  vec3 q = ofDie(p); float d = smax(sdRound(q, vec3(SIDE), .11), length(q) - 1.24, .08); int v; vec3 u = face(q, v);
  return smax(d, .17 - length(vec2(pips(u.xy, v), u.z - SIDE - .115)), .03);
}

// ---------- 2 the apple: 76 mm, a short stalk ----------
float apple(vec3 p, out float part) {
  vec3 q = p - vec3(0., 3.4, 0.); float a = atan(q.z, q.x), y = q.y;
  float r = length(q.xz), lobes = 1. + .025 * cos(5. * a + .4) * smoothstep(.5, -3., y);
  float d = sdEllipsoid(vec3(q.x / lobes, y, q.z / lobes) * vec3(1. - .05 * y / 3.4, 1., 1. - .05 * y / 3.4), vec3(3.8, 3.4, 3.75)) * .9;
  d = smax(d, -(length(q - vec3(0., 3.75, 0.)) - 1.05), .9);   // the hollow round the stalk
  d = smax(d, -(length(q - vec3(.05, -3.75, 0.)) - .65), .6); // the eye underneath
  vec3 s = q - vec3(0., 2.5, 0.); float t = clamp(s.y / 1.7, 0., 1.); s.x -= .32 * t * t;
  float stalk = length(vec2(length(s.xz), 0.)) - mix(.11, .085, t); stalk = max(stalk, max(-s.y, s.y - 1.7));
  part = stalk < d ? 1. : 0.; return min(d, stalk);
}

// ---------- 3 the key (KEY, shared with the cover) ----------
vec3 ofKey(vec3 p) { vec3 q = p - vec3(.2, .21, 0.); q.xz *= rot(-.62); return q; }
float key(vec3 p) { return keyShape(ofKey(p)); }

// ---------- 4 the emerald: step cut, 14 x 10 mm ----------
vec3 ofGem(vec3 p) { vec3 q = p - vec3(0., .36, 0.); q.yz *= rot(.32); q.xz *= rot(-.35); return q; }
/** A row of step facets: the outline o drawn in by k per unit of height above h. */
float steps(float o, float y, float k, float h) { return (o + k * (y - h)) / sqrt(1. + k * k); }
float gem(vec3 p) {
  vec3 q = ofGem(p); vec2 a = abs(q.xz);
  float o = max(max(a.x - .7, a.y - .5), (a.x + a.y - 1.03) * .7071);                     // the girdle: an oblong, its corners cut
  float d = max(o, max(steps(o, q.y, 1.1, .015), steps(o, q.y, 2.2, .06)));                 // crown: two rows of steps
  d = max(d, q.y - .16);                                                                     // the table
  return max(d, max(steps(o, -q.y, .9, .015), max(steps(o, -q.y, 1.3, .06), steps(o, -q.y, 2., .15)))); // pavilion: three rows
}

// ---------- 5 the hourglass: 80 mm, walnut ends, three spindles ----------
float bulbs(vec3 p) { // outside of the glass
  float u = sdEllipsoid(p - vec3(0., 2.45, 0.), vec3(1.42, 1.78, 1.42)), v = sdEllipsoid(p - vec3(0., 5.55, 0.), vec3(1.42, 1.78, 1.42));
  return smin(smin(u, v, .35), sdCyl(p - vec3(0., 4., 0.), .9, .2, 0.), .25);
}
float glassAt(vec3 p) { return max(abs(bulbs(p)) - .045, max(.62 - p.y, p.y - 7.38)); }
float sand(vec3 p) {
  float inside = bulbs(p) + .05, r = length(p.xz);
  float low = max(inside, p.y - (1.55 + .55 * (1. - smoothstep(0., 1.3, r))));
  float high = max(inside, max(p.y - (5.05 - .5 * (1. - smoothstep(0., 1.1, r))), 4.15 - p.y));
  float fall = max(length(p.xz) - .03, max(p.y - 4.1, 2.05 - p.y));
  return min(min(low, high), fall);
}
float frame(vec3 p) {
  vec3 q = vec3(p.x, p.y < 4. ? p.y : 8. - p.y, p.z); float r = length(q.xz);
  float disc = sdCyl(q - vec3(0., .32, 0.), .3, 2.3, .14);
  disc = smax(disc, -sdTorus(q - vec3(0., .32, 0.), 2.34, .07), .03);                   // a bead turned round the edge
  float a = mod(atan(q.z, q.x) + PI / 6., 2. * PI / 3.) - PI / 3.; vec2 c = vec2(cos(a), sin(a)) * r - vec2(1.92, 0.);
  float y = q.y - .6, spindle = length(c) - (.17 + .05 * smoothstep(.5, 0., y) + .035 * sin(y * 4.2) * smoothstep(.3, 1.2, y));
  spindle = max(spindle, -y);
  return min(disc, spindle);
}

// ---------- 6 the compass: 45 mm, nickel silver case, a ring at the top ----------
vec3 ofCompass(vec3 p) { vec3 q = p; q.xz *= rot(.18); return q; }
float compassCase(vec3 q) {
  float r = length(q.xz);
  float d = sdCyl(q - vec3(0., .27, 0.), .27, 2.25, .16);
  d = min(d, sdTorus(q - vec3(0., .5, 0.), 2.08, .1));                                   // the bezel
  d = smax(d, -sdCyl(q - vec3(0., .6, 0.), .24, 1.98, .02), .03);                        // the well of the dial
  vec3 k = q - vec3(0., .27, -2.42); d = smin(d, sdCyl(k, .18, .3, .08), .08);           // the stem
  d = min(d, sdTorus(q - vec3(0., .22, -3.05), .52, .1));                                // the ring
  return d;
}
float needle(vec3 q) {
  vec2 u = q.xz * rot(-.35); vec2 a = abs(u);
  float rh = (a.x / .16 + a.y / 1.62 - 1.) * .15;
  return max(rh, abs(q.y - .43) - .015);
}
float crystal(vec3 q) { return sdCyl(q - vec3(0., .52, 0.), .03, 1.99, .02); }

// ---------- 7 grapes ----------
float grapes(vec3 p, out float part) {
  float d = 1e5;
  for (int i = 0; i < GRAPES; i++) {
    vec4 g = GRAPE[i]; vec3 q = p - g.xyz; float h = hash1(float(i) * 3.1);
    q.xy *= rot(h * 2.); d = min(d, sdEllipsoid(q, vec3(g.w * 1.08, g.w, g.w * .98)));
  }
  float stalk = sdCone2(p, vec3(-1.8, AXIS, 0.), vec3(-3.5, AXIS + .5, -.3), .17, .12);
  stalk = min(stalk, sdCone2(p, vec3(-3.5, AXIS + .5, -.3), vec3(-4.1, AXIS + .9, -.1), .12, .09));
  stalk = min(stalk, sdCone2(p, vec3(-3.1, AXIS + .35, -.2), vec3(-2.6, AXIS + 1.6, .4), .07, .05));
  part = stalk < d ? 1. : 0.; return min(d, stalk);
}

vec2 map(vec3 p) {
  int what = int(P[0] + .5); float part;
  if (what == 0) return vec2(die(p), 1.);
  if (what == 1) { vec2 r = piece(ROOK, p); return vec2(r.x, r.y + 14.); }
  if (what == 2) { float d = apple(p, part); return vec2(d, 3. + part); }
  if (what == 3) return vec2(key(p), 5.);
  if (what == 4) return vec2(gem(p), 6.);
  if (what == 5) { vec2 o = vec2(frame(p), 7.); o = U(o, vec2(glassAt(p), 8.)); return U(o, vec2(sand(p), 9.)); }
  if (what == 6) { vec3 q = ofCompass(p); vec2 o = vec2(compassCase(q), 10.); o = U(o, vec2(needle(q), 11.)); o = U(o, vec2(sdSphere(q - vec3(0., .43, 0.), .09), 10.)); return U(o, vec2(crystal(q), 12.)); }
  float d = grapes(p, part); return vec2(d, 13. + part);
}

float ink(vec2 mm) { // the printing on the dial, mm from its middle, y down as drawn
  float d = min(sh(SH_ticks, mm), sh(SH_rose, mm) + .05);
  d = min(d, min(sh(SH_N, mm - vec2(0., -11.6)), sh(SH_S, mm - vec2(0., 11.6))));
  return min(d, min(sh(SH_E, mm - vec2(11.6, 0.)), sh(SH_W, mm - vec2(-11.6, 0.))));
}

void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  if (id == 1) { // bone, inked pips
    vec3 q = ofDie(p); int v; vec3 u = face(q, v); m = ivory(q * 1.3 + 4.); m.sss = 0.; m.col *= vec3(1.02, .97, .88); m.coat = .6; m.coatRough = .12;
    if (pips(u.xy, v) < .145 && u.z > SIDE - .1) { m = plain(hex(0x120D0A), .4); m.sss = 0.; m.coat = .4; }
    m.col *= 1. - .3 * cavity(p, n, .05); return;
  }
  if (id == 15) { n = smoothed(p, .02); m = pieceWood(p, 1., 3.); m.col *= grooves(p, n); return; }
  if (id == 16) { m = baize(p); return; }
  if (id == 3) { // apple skin: red streaks down from the stalk, a little yellow in the hollow, pale dots
    vec3 q = p - vec3(0., 3.4, 0.); float a = atan(q.z, q.x), y = q.y / 3.4;
    float streak = fbm(vec3(a * 9., y * 1.2, 0.), 4), blush = fbm(q * .45 + 3., 3), dots = smoothstep(.82, .9, noise(q * 9.));
    vec3 red = mix(vec3(.30, .018, .02), vec3(.16, .01, .016), smoothstep(-.3, .5, streak + .4 * blush));
    vec3 c = mix(red, vec3(.55, .32, .05), smoothstep(.86, .99, y) * .6 + smoothstep(-.6, -.98, y) * .3);
    c = mix(c, vec3(.62, .45, .2), dots * .55);
    m = plain(c, .42 + .1 * blush); m.coat = .55; m.coatRough = .2 + .06 * blush; m.spec = .5; return;
  }
  if (id == 4) { m = plain(vec3(.12, .075, .035) * (1. + .3 * noise(p * 30.)), .7); return; }
  if (id == 5) { vec3 q = ofKey(p); m = brass(q * 2.); m.col *= vec3(.95, .85, .7) * (1. - .55 * cavity(p, n, .08)); m.rough += .1 * fbm(q * 3., 3) + .25 * cavity(p, n, .08); return; }
  if (id == 6) { m = plain(vec3(.07, .62, .27), 0.); m.trans = 1.; m.ior = 1.58; return; }
  if (id == 7) { vec3 q = p; m = wood(vec3(q.y < 4. ? q.x + 3. : q.z + 7., q.y * .3, q.z * .3 + q.x * .2), hex(0x6A452C), hex(0x3B2416), 2.4, .8, .6); m.col *= grooves(p, n); return; }
  if (id == 8) { m = plain(vec3(.96, .98, .97), 0.); m.trans = 1.; m.ior = 1.5; return; }
  if (id == 9) { m = plain(vec3(.74, .55, .30) * (1. + .2 * noise(p * 80.)), .92); return; }
  if (id == 10) { vec3 q = ofCompass(p); m = worn(q * 2., vec3(.80, .78, .74), .2);
    if (length(q.xz) < 1.99 && q.y < .45 && n.y > .7) { m = plain(vec3(.80, .74, .60), .5); m.coat = .3; m.coatRough = .2; if (ink(vec2(q.x, q.z) * 10.) < 0.) m = plain(vec3(.02), .5); }
    return; }
  if (id == 11) { vec3 q = ofCompass(p); vec2 u = q.xz * rot(-.35); if (u.y < 0.) { m = plain(vec3(.42, .02, .015), .35); m.coat = .5; } else { m = metalOf(vec3(.08, .1, .2), .25); } return; }
  if (id == 12) { m = plain(vec3(1.), 0.); m.trans = 1.; m.ior = 1.5; return; }
  if (id == 13) { // bloom on dark purple skins, rubbed off here and there
    float bloom = smoothstep(-.1, .6, fbm(p * 2.3, 4)) * .6;
    m = plain(mix(vec3(.15, .03, .12), vec3(.46, .42, .58), bloom * .55), mix(.3, .7, bloom)); m.coat = .4 * (1. - bloom); m.coatRough = .14; return;
  }
  if (id == 14) { m = plain(vec3(.16, .11, .06) * (1. + .3 * noise(p * 20.)), .75); return; }
}
float relief(int id, vec3 p) {
  if (id == 9) return .006 * noise(p * 60.);
  if (id == 3) return .002 * noise(p * 14.);
  return 0.;
}`,
  defaults: {
    w: 352, h: 384,
    lights: [
      { at: [-30, 50, 20], look: [0, 1, 0], size: [26, 26], color: [1, 0.88, 0.72], power: 7 },
      { at: [-6, 60, 4], look: [0, 0, 0], size: [36, 36], color: [1, 0.93, 0.84], power: 0.9 }, // above: what the brass, glass and gem reflect
      { at: [36, 14, 14], look: [0, 1, 0], size: [10, 22], color: [0.76, 0.86, 1], power: 2 },
    ],
    env: [[0.16, 0.15, 0.14], [0.08, 0.075, 0.07], [0.03, 0.026, 0.022]],
    ground: { mode: 'shadow', y: 0 }, bounces: 10, clean: 2, cleanPower: 0.35, spp: 300, bake: 0,
    film: { shadow: 0.6, exposure: 1.1, contrast: 0.1 },
  },
  images: [{
    file: 'img/memory/esyalar.webp', shrink: 0.5, quality: 0.88, frames: 8, cols: 4,
    frame: (i) => {
      const v = VIEW[i];
      const a = (v.up * Math.PI) / 180;
      return { P: [i], bounds: { min: v.min, max: v.max }, ...(v.env && { env: v.env }), camera: { eye: [v.at[0], v.at[1] + v.far * Math.sin(a), v.at[2] + v.far * Math.cos(a)], at: v.at, fov: 24 } };
    },
  }],
};
