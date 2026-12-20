// The cover of Snake (img/covers/snake.jpg): an albino Burmese python, thick
// and heavy, comes out of the dark over a polished table towards an apple.
// The game sees its snakes from straight above (snake-skin.mjs); this one is
// looked in the face, so its head is modelled on its own: skull, lips, pits,
// nostrils, the eye under its brow, the tongue. Units are centimetres.
import { APPLE } from './apple.mjs';
import { room, film, env } from './chess-cover.mjs';

const f = (v) => Number(v).toFixed(4);
const DEG = Math.PI / 180;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- how it lies: from the back of the head to where it leaves the picture ----------
const HEAD = { at: [-5.4, 3.05, 8.2], turn: 34, lift: 5, roll: -15 }; // where the jaws meet the neck; degrees: towards the camera, nose up, tilted to show its lips
const PATH = [[3, 4], [15.6, 146], [5, -14], [17.6, -196], [34, 24]]; // [cm, degrees turned], each an arc
const APPLE_AT = [6.5, 7.6];
const arcs = [];
let [x, z, a, s] = [HEAD.at[0], HEAD.at[2], HEAD.turn + 180, 0];
for (const [len, deg] of PATH) {
  const R = len / (deg * DEG); // signed: positive turns to its left hand
  const c = [x - R * Math.sin(a * DEG), z + R * Math.cos(a * DEG)];
  arcs.push({ c, R: Math.abs(R), mid: (a + deg / 2 - (deg > 0 ? 90 : -90)) * DEG, half: Math.abs(deg / 2) * DEG, s, len, sign: Math.sign(deg) });
  a += deg; s += len;
  [x, z] = [c[0] + R * Math.sin(a * DEG), c[1] - R * Math.cos(a * DEG)];
}
const TOTAL = s;
// Along the body, every STEP cm: half its width, how high its belly is off the table, scales passed so far.
const STEP = 1.5;
const half = (d) => 1.72 + 0.5 * smooth(2, 13, d) + 0.95 * smooth(8, 34, d);
const lift = (d) => 1.95 * (1 - smooth(0, 11, d));
const body = [];
for (let i = -1, passed = 0; i * STEP < TOTAL + 3 * STEP; i++) {
  body.push([half(i * STEP), lift(i * STEP), passed - STEP / half(0)]);
  passed += STEP / half((i + 0.5) * STEP);
}
// The head, every 0.9 cm from 4 cm behind the jaws: half its width, its top and its bottom, from the line of the mouth.
const HEAD_STEP = 0.9;
const head = [[1.7, 1.36, -1.22], [1.71, 1.36, -1.22], [1.76, 1.38, -1.21], [1.95, 1.44, -1.2], [2.26, 1.54, -1.17], [2.42, 1.6, -1.12], [2.36, 1.59, -1.05],
  [2.12, 1.53, -0.97], [1.83, 1.42, -0.89], [1.58, 1.26, -0.81], [1.4, 1.06, -0.74], [1.28, 0.87, -0.68], [1.2, 0.74, -0.63], [1.14, 0.66, -0.6], [1.1, 0.6, -0.58], [1.1, 0.6, -0.58]];
const vec = (list) => list.map((v) => `vec3(${v.map(f).join(',')})`).join(',');
const [cs, sn] = [Math.cos(HEAD.turn * DEG), Math.sin(HEAD.turn * DEG)];

/** The tongue in the head's axes: a stem that sags a little, two tips that curl up and out. [x, y, z, radius] */
const bend = (p, n, r0, r1) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n;
  return [0, 1, 2].map((k) => (1 - t) ** 2 * p[0][k] + 2 * t * (1 - t) * p[1][k] + t * t * p[2][k]).concat(r0 + (r1 - r0) * t);
});
const stem = bend([[7, -0.16, 0], [8.5, 0.1, 0.02], [9.45, -0.42, 0.1]], 5, 0.085, 0.06);
const fork = (side) => bend([[9.45, -0.42, 0.1], [10.05, -0.74 - side * 0.06, 0.1 + side * 0.14], [10.8, -0.36 - side * 0.34, 0.12 + side * 0.5]], 5, 0.052, 0.012);
const tongue = [stem, fork(1), fork(-1)].flatMap((line) => line.slice(1).map((p, i) => [line[i], p]));
const v4 = (p) => `vec4(${p.map(f).join(',')})`;

const eye = [-1, 29, 66];
const look = [0.1, 3, 0.6];

export default {
  steps: 260,
  glsl: `${APPLE}
${room}
const int ARCS = ${arcs.length}, NB = ${body.length}, NH = ${head.length}, NT = ${tongue.length};
const vec4 ARC[ARCS] = vec4[](${arcs.map((r) => `vec4(${[...r.c, r.R, r.mid].map(f).join(',')})`).join(',')});     // middle (x, z), radius, the angle of its middle
const vec4 ARD[ARCS] = vec4[](${arcs.map((r) => `vec4(${[r.half, r.s, r.len, r.sign].map(f).join(',')})`).join(',')}); // half its angle, cm from the head, length, which hand
const vec3 BODY[NB] = vec3[](${vec(body)});
const vec3 HEAD[NH] = vec3[](${vec(head)});
const vec4 TA[NT] = vec4[](${tongue.map(([p]) => v4(p)).join(',')}), TB[NT] = vec4[](${tongue.map(([, p]) => v4(p)).join(',')});
const vec3 HO = vec3(${HEAD.at.map(f).join(',')});
const vec2 APL = vec2(${APPLE_AT.map(f).join(',')});

// ---------- the body ----------
vec3 bodyAt(float s) { // half width, lift, scales passed: a smooth curve through the table
  float g = clamp(s / ${f(STEP)} + 1., 1., float(NB) - 2.), i = floor(g + .5), u = g - i; int k = int(i);
  return BODY[k - 1] * .5 * (.5 - u) * (.5 - u) + BODY[k] * (.75 - u * u) + BODY[k + 1] * .5 * (.5 + u) * (.5 + u);
}
/** Nearest point of the middle line, from above: x = cm from the head, y = cm to its left, z = cm past its end. */
vec3 along(vec2 q) {
  vec3 best = vec3(0., 1e4, 0.); float near = 1e8;
  vec2 b = q - HO.xz; float back = -dot(b, vec2(${f(cs)}, ${f(sn)}));
  if (back < 0.) { best = vec3(0., dot(b, vec2(${f(sn)}, ${f(-cs)})) * -1., -back); near = length(b); }
  for (int i = 0; i < ARCS; i++) {
    vec2 v = q - ARC[i].xy; float a = atan(v.y, v.x) - ARC[i].w; a -= 2. * PI * floor(a / (2. * PI) + .5);
    if (abs(a) > ARD[i].x + 1e-3) continue;
    float e = length(v) - ARC[i].z; if (abs(e) < near) { near = abs(e); best = vec3(ARD[i].y + ARD[i].z * (.5 + .5 * ARD[i].w * a / ARD[i].x), -ARD[i].w * e, 0.); }
  }
  return best;
}
const float ROUND = .8; // its height against its width: it spreads under its own weight
vec2 across(vec3 at, vec3 t, float y) { return vec2(at.y, y - t.y - .66 * t.x) / vec2(t.x, t.x * ROUND); } // 1 = on the skin
float bodyShape(vec3 p) {
  vec3 at = along(p.xz), t = bodyAt(at.x); vec2 e = across(at, t, p.y);
  float k0 = length(e), k1 = length(e / vec2(t.x, t.x * ROUND)), d = k0 * (k0 - 1.) / max(k1, 1e-4);
  d -= .05 * noise(vec3(at.x * .3, e * 1.3)) * t.x * .4 + .02 * noise(vec3(at.x * .9, e * 2.2));              // muscle under the skin
  d = smax(d, t.y - .05 * t.x - p.y, .34 * t.x);                                                           // the belly lies flat on the table
  return length(vec2(max(d, 0.), at.z)) + min(d, 0.);
}

// Scales: staggered rows of long diamonds, each a low dome whose back edge lies over the next.
const float ROWS = 58., LONG = 1.5;
struct Scale { vec2 at; float edge, along, across, len, h; }; // middle (scales passed, angle), cm to its border, cm from its middle, its length, a random number
Scale scaleOf(vec3 at, vec3 t, float y) {
  vec2 e = across(at, t, y); float phi = atan(e.x, e.y), dphi = 2. * PI / ROWS, dx = dphi * LONG * .5, w = t.x * .92;
  vec2 m = vec2(dx, dphi) * w, g = vec2(t.z / dx, phi / dphi), c = vec2(0.); float i0 = floor(g.x), b1 = 1e9, b2 = 1e9;
  for (int a = -1; a <= 1; a++) {
    float i = i0 + float(a), off = .5 * mod(i, 2.), j0 = floor(g.y - off);
    for (int b = -1; b <= 1; b++) { vec2 k = vec2(i + .5, j0 + float(b) + off + .5); float r = length((g - k) * m); if (r < b1) { b2 = b1; b1 = r; c = k; } else if (r < b2) b2 = r; }
  }
  vec2 l = (g - c) * m; return Scale(c * vec2(dx, dphi), .5 * (b2 - b1), l.x, l.y, m.x, hash1(ivec3(int(c.x * 2.) + 999, int(floor(c.y * 2.)) + 999, 7)));
}
float scaleHeight(Scale c) {
  float dome = smoothstep(0., .25 * c.len, c.edge), lap = clamp(c.along / c.len + .5, 0., 1.);
  return c.len * (.09 * dome + .1 * lap * dome + .07 * (c.h - .5) * c.across / c.len * dome);
}
// Its colours, with the black gone: saddles of deep yellow on cream, pale-hearted blotches on the flanks.
const vec3 CREAM = vec3(.835, .755, .61), FLESH = vec3(.72, .40, .31);
vec3 yellow(float k) { return mix(hex(0xD2933C), hex(0xE5C06A), k); }
vec3 bodyColour(vec2 q, float h) { // q: half widths from the head, angle from the spine
  vec2 w = .24 * vec2(fbm(vec3(q * 1.1, 1.), 3), fbm(vec3(q * 1.1, 8.), 3)) + .05 * vec2(noise(vec3(q * 6., 3.)), noise(vec3(q * 6., 5.)));
  const float PER = 2.15; float k = floor(q.x / PER), r = hash1(ivec3(int(k) + 60, 2, 9)), u = (fract(q.x / PER) - .5) * PER;
  float saddle = sdRound2(vec2(u + .18 * (r - .5) + .2 * q.y * (r - .4), q.y - .12 * (hash1(ivec3(int(k) + 60, 5, 9)) - .5)) + w, vec2(.74 + .16 * r, .72 + .2 * hash1(ivec3(int(k) + 60, 4, 9))), .34);
  float u2 = (fract(q.x / PER + .5) - .5) * PER, k2 = floor(q.x / PER + .5), r2 = hash1(ivec3(int(k2) + 60, 3, q.y > 0. ? 4 : 6));
  float flank = sdRound2(vec2(u2 + .3 * (r2 - .5), abs(q.y) - 1.52 - .1 * r2) + w, vec2(.5 + .22 * r2, .3 + .08 * r2), .22);
  float low = sdRound2(vec2(u + .3 * (r2 - .5), abs(q.y) - 2.22) + w, vec2(.3 + .2 * r, .16), .14);
  float m = min(min(saddle, flank), low), in1 = smoothstep(.03, -.03, m), core = smoothstep(-.04, -.4, m);
  vec3 col = mix(CREAM * mix(vec3(1.), vec3(1., .93, .74), smoothstep(.0, .6, .5 + fbm(vec3(q * .7, 4.), 3)) * .6), yellow(.15 + .75 * core), in1);
  col = mix(col, CREAM * vec3(1., .95, .8), .6 * smoothstep(-.1, -.24, flank)); // the pale heart of a flank blotch
  return col * (.95 + .1 * h) * (1. + .06 * fbm(vec3(q * 3., 2.), 3));
}
Mat bodySkin(vec3 p) {
  vec3 at = along(p.xz), t = bodyAt(at.x); Scale c = scaleOf(at, t, p.y); vec2 e = across(at, t, p.y);
  float gap = 1. - smoothstep(.04, .2, c.edge / c.len);
  vec3 col = bodyColour(mix(vec2(t.z, atan(e.x, e.y)), c.at, .85), c.h);               // a scale is mostly of one colour
  Mat m = plain(mix(col, col * vec3(.82, .66, .55), gap), .46 + .2 * gap); m.coat = .6 * (1. - gap); m.coatRough = .24 + .1 * c.h; return m;
}

// ---------- the head: x forward from the jaws, y up from the line of the mouth, z out ----------
const float TIP = 7.4, BLUNT = 1.35; // the snout tip; how long its rounding is
vec3 headAt(float x) {
  float g = clamp((x + 4.) / ${f(HEAD_STEP)}, 1., float(NH) - 2.), i = floor(g + .5), u = g - i; int k = int(i);
  return HEAD[k - 1] * .5 * (.5 - u) * (.5 - u) + HEAD[k] * (.75 - u * u) + HEAD[k + 1] * .5 * (.5 + u) * (.5 + u);
}
vec3 toHead(vec3 p) { vec3 q = p - HO; q = vec3(dot(q.xz, vec2(${f(cs)}, ${f(sn)})), q.y, dot(q.xz, vec2(${f(-sn)}, ${f(cs)}))); q.xy *= rot(${f(HEAD.lift * DEG)}); q.yz *= rot(${f(HEAD.roll * DEG)}); return q; }
float mouth(float x) { float t = clamp((TIP - x) / 6.6, 0., 1.); return -.2 - .07 * sin(t * 5.2) + .2 * smoothstep(.62, 1., t); } // the line of the lips, up at the corner
/** cm round the snout from its tip, the same on both sides. */
float round1(vec3 q) { float a = abs(q.z), b = max(0., TIP - q.x); return pow(a * a * a + b * b * b + 1e-5, 1. / 3.); }
const vec3 EYE = vec3(4.6, .58, 1.25); const float ER = .37;
const vec3 GAZE = vec3(.2433, .2433, .9389);  // the way the eye looks
float skull(vec3 q) {
  vec3 t = headAt(q.x); float y = q.y + .04, h = y > 0. ? t.y + .04 : -t.z - .04, N = mix(2.15, 2.75, smoothstep(1.5, 6., q.x));
  vec3 s = vec3(BLUNT, h, t.x), a = vec3(max(0., q.x - TIP + BLUNT) / BLUNT, abs(y) / h, abs(q.z) / t.x) + 1e-4;
  float k = pow(pow(a.x, N) + pow(a.y, N) + pow(a.z, N), 1. / N);
  return (k - 1.) / max(length(pow(a, vec3(N - 1.)) / s) * pow(k, 1. - N), .25);
}
const float PITS[3] = float[](.28, .84, 1.36); // the heat pits along the front of the upper lip, cm round from the tip
/** x = distance, y = 2 skin, 3 the eye. */
vec2 headShape(vec3 q) {
  float d = skull(q); vec3 b = vec3(q.xy, abs(q.z)), e = b - EYE; float far = d;
  if (d > .6) return vec2(d - .2, 2.);
  float t = dot(e, GAZE), rho = length(e - GAZE * t);
  d -= .05 * exp(-dot(e.xy - vec2(.1, -.1), e.xy - vec2(.1, -.1)) * 1.1);                                       // the socket stands out a little
  d = smin(d, sdEllipsoid(e - vec3(-.08, .3, -.06), vec3(.8, .13, .34)), .2);                                   // the scale over the eye, a brow
  d = smin(d, length(vec2(rho - .43, t - .21)) - .05, .14);                                                      // the ring of small scales round it
  d = smax(d, -(length(e) - ER - .006), .05);
  float lip = mouth(q.x), u = round1(q);
  d += .05 * smoothstep(lip + .02, lip - .05, q.y) * smoothstep(.2, 1.2, q.x);                                  // the lower jaw sits inside the upper lip
  d = smax(d, -max(abs(q.y - lip) - mix(.016, .03, smoothstep(4., 7., q.x)), -far - .2), .05) ;                 // the mouth, closed
  if (u < 2.4) {
    for (int i = 0; i < 3; i++) { vec2 v = vec2(u - PITS[i], q.y - lip - .25); v.x += .5 * v.y; d = smax(d, -max(length(v * vec2(1.25, .62)) - .075, -far - .1), .08); }
    vec2 v = vec2(u - .92, q.y - lip - .62); float no = length(v * vec2(.8, 1.1));                              // the nostril, with its raised rim
    d -= .03 * exp(-(no - .17) * (no - .17) * 90.); d = smax(d, -max(no - .085, -far - .22), .06);
  }
  d = max(d, -q.x - 4.);
  float ball = length(e) - ER; return ball < d ? vec2(ball, 3.) : vec2(d, 2.);
}
float tongueShape(vec3 q) {
  float d = 1e5; for (int i = 0; i < NT; i++) { vec3 a = TA[i].xyz, n = TB[i].xyz - a, v = q - a; float h = clamp(dot(v, n) / dot(n, n), 0., 1.); v -= n * h; d = min(d, length(v * vec3(1., 1.25, 1.)) * .85 - mix(TA[i].w, TB[i].w, h)); }
  return d;
}
/** Scales of the head: x = cm to the nearest seam, y = a random number, z = how big they are in cm, w = 1 on the lips. */
vec4 headScales(vec3 q) {
  vec3 b = vec3(q.xy, abs(q.z)), e = b - EYE; float t = dot(e, GAZE), rho = length(e - GAZE * t);
  if (rho < .58 && t > -.1 && e.y < .24) { // a ring of small ones round the eye
    float a = atan(e.y, e.x) / (2. * PI) * 15., k = floor(a); return vec4(min(min(fract(a), 1. - fract(a)) * 2. * PI * rho / 15., .58 - rho), hash1(ivec3(int(k), 3, 3)), .2, 0.);
  }
  float lip = mouth(q.x), v = q.y - lip, u = round1(q), topEdge = .54 - .1 * smoothstep(2., 6., u);
  if (q.x > .7 && v > -.02 && v < topEdge) { // the upper lip
    float w = .5, a = max(0., u - .34 + .16 * v) / w; a += .12 * sin(a * 2.3); float k = floor(a); if (u - .34 + .16 * v < 0.) return vec4(min(.34 - u - .16 * v, topEdge - v), .5, .4, 1.);
    float peak = topEdge - .3 * abs(fract(a) - .5);
    if (v < peak) return vec4(min(min(fract(a), 1. - fract(a)) * w, (peak - v) * .86), hash1(ivec3(int(k), 4, 3)), .4, 1.);
  }
  if (q.x > .9 && v <= -.02 && v > -.36) { float w = .4, a = (u + .1 * v) / w + .3, k = floor(a); return vec4(min(min(fract(a), 1. - fract(a)) * w, v + .36), hash1(ivec3(int(k), 5, 3)), .32, 1.); }
  float fine = q.y > .3 * headAt(q.x).y && q.x > 5.1 ? 1.75 : 5.6; // plates on the snout, granules behind
  vec3 c = cells(vec3(q.x * fine * .8, q.y * fine * .7 + 3., b.z * fine + (q.z < 0. ? .0 : 20.))); return vec4((c.y - c.x) * .5 / fine, c.z, 1. / fine, 0.);
}
float headRelief(vec3 q) {
  vec4 g = headScales(q); float dome = smoothstep(0., .34 * g.z, g.x); float tall = min(g.z, .26); return .1 * tall * dome * (1. - .3 * g.w) + .03 * tall * (g.y - .5) * dome + .0012 * noise(q * 30.);
}
float foldK(vec3 q) { return smoothstep(-1.9, .1, q.x + .25 * noise(q * 1.3)); } // where the scales of the neck give way to the head's
Mat headSkin(vec3 p, vec3 q, vec3 n) {
  vec4 g = headScales(q); float gap = 1. - smoothstep(.03, .16, g.x / g.z); vec3 b = vec3(q.xy, abs(q.z)), w = q + .12 * vec3(noise(q * 1.7), noise(q * 1.7 + 4.), noise(q * 1.7 + 8.)) + .07 * (g.y - .5); w.z = abs(w.z);
  // a spearhead on the crown from the nose back onto the neck, a pale line through the eye, a dark wedge from eye to jaw
  float side = smoothstep(.75, .35, q.y / headAt(q.x).y);
  float spear = max(w.z - .12 - (6.5 - w.x) * .235, -4. - q.x), heart = length(vec2(w.x - .6, w.z) * vec2(.45, 1.)) - .2;
  float wedge = sdSeg2(w.xy, vec2(4., .42), vec2(.2, .05)) - .12 - .085 * (4. - w.x), nose = sdSeg2(w.xy, vec2(5.2, .52), vec2(6.5, .4)) - .1, under = length(w.xy - vec2(4.35, -.1)) - .2;
  float m = min(mix(spear, 1., side), mix(1., min(min(wedge, nose), under), side)), in1 = smoothstep(.05, -.05, m);
  vec3 col = mix(CREAM, yellow(.35 + .5 * smoothstep(-.1, -.5, m)), in1 * (1. - .8 * smoothstep(.08, -.08, heart)));
  float lip = mouth(q.x), u = round1(q); col = mix(col, CREAM, .75 * smoothstep(lip + .02, lip - .04, q.y));
  float pit = 1e5; for (int i = 0; i < 3; i++) pit = min(pit, length(vec2(u - PITS[i], q.y - lip - .24)) - .1);
  float blood = max(.8 * smoothstep(.12, -.02, pit), .55 * smoothstep(.12, .0, abs(q.y - lip))); blood = max(blood, .5 * smoothstep(.62, .45, length(b - EYE)));
  blood = max(blood, .28 * smoothstep(5.6, 7.2, q.x));                                                          // an albino shows its blood where the skin is thin
  col = mix(col, FLESH, blood); col *= (1. - .25 * gap) * (.95 + .09 * g.y);
  Mat h = plain(mix(col, col * vec3(1., .8, .72), gap), .45 + .15 * gap); h.coat = .55 * (1. - gap); h.coatRough = .25 + .1 * g.y;
  h.col *= 1. - .55 * cavity(p, n, .16);
  float k = foldK(q); if (k < .999) { Mat m2 = bodySkin(p); h.col = mix(m2.col, h.col, k); h.rough = mix(m2.rough, h.rough, k); h.coat = mix(m2.coat, h.coat, k); h.coatRough = mix(m2.coatRough, h.coatRough, k); }
  return h;
}
/** Under its clear scale: a pale coral iris with fine threads, an upright slit that shows the red behind. */
Mat eyeSkin(vec3 q) {
  vec3 v = normalize(vec3(q.xy, abs(q.z)) - EYE), x = normalize(cross(vec3(0., 1., 0.), GAZE)), y = cross(GAZE, x); vec2 u = vec2(dot(v, x), dot(v, y)); float r = length(u), a = atan(u.y, u.x);
  float thread = .5 * noise(vec3(a * 9., r * 3., 1.)) + .5 * noise(vec3(a * 21., r * 5., 4.)), mot = fbm(vec3(u * 7., 2.), 3);
  vec3 iris = mix(hex(0xC98A62), hex(0x9C4A38), clamp(.35 + .4 * thread + .5 * mot, 0., 1.)); iris = mix(iris, hex(0xDDAE7E), .6 * smoothstep(.3, .0, abs(r - .34)) * (.6 + .4 * thread));
  iris *= 1. - .75 * smoothstep(.62, .95, r);
  float slit = abs(u.x) - .15 * sqrt(max(0., 1. - pow(abs(u.y) / .74, 2.2))), black = abs(u.y) < .74 ? smoothstep(.02, -.015, slit) : 0.;
  Mat m = plain(mix(iris, vec3(.04, .003, .004), black), .5); m.coat = 1.; m.coatRough = .05; return m;
}

// ---------- all of it ----------
vec3 toApple(vec3 p) { vec3 q = p - vec3(APL.x, 0., APL.y); q.xz *= rot(.45); return q; }
vec2 map(vec3 p) {
  vec2 o = vec2(bodyShape(p), 1.);
  vec3 q = toHead(p); float near = length(q - vec3(2.6, 0., 0.)) - 6.4;
  if (near < o.x + .6) {
    vec2 h = headShape(q); float k = max(0., .9 - abs(o.x - h.x)) / .9;
    o = h.y > 2.5 && h.x < o.x ? h : vec2(min(o.x, h.x) - .225 * k * k * smoothstep(1.5, -1., q.x), q.x > -2.6 && h.x < o.x + .3 ? 2. : 1.);
    float tn = length(q - vec3(8.9, -.3, 0.)) - 2.2; o = U(o, tn > .3 ? vec2(tn, 4.) : vec2(tongueShape(q), 4.));
  }
  vec3 r = toApple(p); float ra = length(r - vec3(0., 3.6, 0.)) - 4.6;
  return U(o, ra > .3 ? vec2(ra, 20.) : appleMap(r) + vec2(0., 20.));
}
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  if (id == 0) m = table(p);
  else if (id >= 20) m = appleSkin(toApple(p), n, float(id - 20));
  else if (id == 4) { m = plain(hex(0xA85A5C), .42); m.coat = .7; m.coatRough = .16; } // wet, pink as an albino's is
  else if (id == 3) m = eyeSkin(toHead(p));
  else if (id == 2) m = headSkin(p, toHead(p), n);
  else m = bodySkin(p);
}
float bodyRelief(vec3 p) { vec3 at = along(p.xz), t = bodyAt(at.x); return scaleHeight(scaleOf(at, t, p.y)); }
float relief(int id, vec3 p) {
  if (id >= 20) return appleGrain(toApple(p), float(id - 20));
  if (id == 1) return bodyRelief(p);
  if (id != 2) return 0.;
  vec3 q = toHead(p); float k = foldK(q); return headRelief(q) * k + (k < .999 ? bodyRelief(p) * (1. - k) : 0.);
}`,
  defaults: {
    bounds: { min: [-19, -0.02, -24], max: [12, 8.2, 17.5] }, bake: 200, eps: 0.0012, safe: 0.72,
    camera: { eye, at: look, fov: 25, aperture: 0.75, focus: Math.hypot(eye[0] - 0, eye[1] - 3.2, eye[2] - 11.4) },
    lights: [
      { at: [-34, 40, 26], look: [0, 2, 4], size: [32, 32], color: [1, 0.88, 0.73], power: 15 },
      { at: [40, 22, -4], look: [0, 2, 4], size: [14, 36], color: [0.76, 0.86, 1], power: 4 },
      { at: [-13, 42, 58], look: [0, 3, 10], size: [11, 11], color: [1, 0.93, 0.84], power: 9 }, // small, by the camera: the light in its eye
      { at: [-14, 62, -38], look: [0, 2, 0], size: [40, 18], color: [1, 0.93, 0.84], power: 4 }, // high enough that the table does not mirror it
    ],
    env, film: { ...film, exposure: 1.1 }, ground: { mode: 'solid', y: 0 }, opaque: true, bounces: 5, spp: 160, clean: 3, cleanPower: 0.45, clamp: 4,
  },
  images: [{ name: 'cover', file: 'img/covers/snake.jpg', w: 1080, h: 1440, shrink: 2 / 3, quality: 0.88 }],
};
