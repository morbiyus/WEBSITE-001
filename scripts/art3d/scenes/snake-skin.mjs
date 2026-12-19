// The snakes of the Snake game (js/games/snake.js): four real species. Their
// skin as a long strip seen from straight above (the game lays the body out of
// thin slices of it, so it can bend any way), their heads, and the colour swatches.
// Lit only by a round lamp straight overhead, as in a terrarium, so the shading
// is the same whichever way a slice or the head is turned.
//   sarı    albino Burmese python: cream, butter-yellow blotches, red eyes
//   mavi    white-lipped island pit viper, the blue form of Komodo: keeled, 21 rows
//   qırmızı corn snake: orange, red saddles edged in black, 27 rows
//   yaşıl   green tree python: a broken line of white scales along the spine
// Units are cm; a cell of the game is 4 cm, the body 2.8 cm wide.

/** Skin, body and head; species in SP. d = cm behind the head's middle, phi = angle round the body from the spine. */
export const SKIN = `
const float LS = 48.;                       // one repeat of the skin along the body
const float BA = 1.4, BB = .85, BR = 1.12;  // half width, half height and mean radius of the body
int SP = 0;
float sp(vec4 v) { return SP == 0 ? v.x : SP == 1 ? v.y : SP == 2 ? v.z : v.w; }
const vec4 ROWS = vec4(45., 23., 29., 41.); // scale rows round the body (the pythons have more; fewer here so they still read)
const vec4 ELONG = vec4(1.1, 1.45, 1.3, 1.05), KEEL = vec4(0., 1., .3, 0.), GLOSS = vec4(.7, .5, .6, .7);

/** Noise that repeats every LS along the body; s across in cm, f features per cm. */
float pnoise(float d, float s, float f) { float a = d * 2. * PI / LS, r = LS * f / (2. * PI); return noise(vec3(r * cos(a), r * sin(a), s * f)); }
float pfbm(float d, float s, float f) { return .5 * pnoise(d, s, f) + .25 * pnoise(d, s + 3.1, f * 2.03) + .125 * pnoise(d, s + 7.7, f * 4.1); }
/** 2D cells repeating every n along x: nearest, second nearest, a random number. */
vec3 pcells(vec2 p, float n) {
  vec2 k = floor(p), f = p - k; vec3 r = vec3(9., 9., 0.);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    vec2 o = vec2(x, y); vec3 h = hash3(ivec3(int(mod(k.x + o.x, n)), int(k.y + o.y), 5)); float e = length(o + h.xy - f);
    if (e < r.x) r = vec3(e, r.x, h.z); else if (e < r.y) r.y = e;
  }
  return r;
}

float ellipse2(vec2 q, vec2 r) { float k0 = length(q / r), k1 = length(q / (r * r)); return k0 * (k0 - 1.) / k1; }
/** The body lying along x on the ground (y = 0), k times its full size. */
float body(vec3 p, float k) { return ellipse2(vec2(p.z, p.y - BB * k), vec2(BA, BB) * k); }
float around(vec3 p, float k) { return atan(p.z / (BA * k), (p.y - BB * k) / (BB * k)); }

struct Scale { vec2 at; float edge, along, across, len, h; }; // middle (d, phi), cm to its border, cm from its middle, its length, a random number
Scale scaleOf(float d, float phi) {
  float dphi = 4. * PI / sp(ROWS), n = floor(LS * sp(ELONG) / (dphi * BR) + .5), dx = LS / (2. * n); // staggered columns: the diamonds of a snake
  vec2 m = vec2(dx, dphi * BR), g = vec2(d / dx, phi / dphi), c = vec2(0.); float i0 = floor(g.x), b1 = 1e9, b2 = 1e9;
  for (int a = -1; a <= 1; a++) {
    float i = i0 + float(a), off = .5 * mod(i, 2.), j0 = floor(g.y - off);
    for (int b = -1; b <= 1; b++) { vec2 k = vec2(i + .5, j0 + float(b) + off + .5); float e = length((g - k) * m); if (e < b1) { b2 = b1; b1 = e; c = k; } else if (e < b2) b2 = e; }
  }
  vec2 l = (g - c) * m;
  return Scale(c * vec2(dx, dphi), .5 * (b2 - b1), l.x, l.y, dx, hash1(ivec3(int(mod(c.x - .5, 2. * n)), int(floor(c.y * 2.)) + 999, SP)));
}
/** Each scale is a low dome whose free back edge lies over the next, tipped a little its own way; vipers have a keel. */
float scaleHeight(Scale c) {
  float dome = smoothstep(0., .04, c.edge), shingle = clamp(c.along / c.len + .5, 0., 1.);
  float keel = sp(KEEL) * (1. - smoothstep(0., .045, abs(c.across))) * smoothstep(.03, .12, c.edge) * smoothstep(-.5, .2, c.along / c.len);
  return .01 * dome + .016 * shingle * dome + .018 * keel + .008 * (c.h - .5) * c.across / c.len * dome;
}

vec3 python(float d, float s, float h) {
  vec2 q = vec2(d / 1.7, s / 1.25) + .3 * vec2(pfbm(d, s, .6), pfbm(d + 9., s, .6));
  vec3 c = pcells(q, 28.);
  float net = c.y - c.x, blotch = smoothstep(.07, .15, net), eye = smoothstep(1.1, 1.55, abs(s)) * (1. - smoothstep(.14, .28, c.x));
  vec3 yellow = mix(hex(0xE9C85A), hex(0xE2A848), .15 + .5 * c.z * smoothstep(.12, .4, c.x)); // deeper towards the middle of a blotch
  yellow = mix(yellow, hex(0xD99A3E), .35 * (1. - smoothstep(.07, .2, net)));                 // a darker rim round each
  vec3 cream = hex(0xEDE6D3) * (1. - .05 * smoothstep(.0, .07, net));
  return mix(cream, yellow, blotch * (1. - eye)) * (.95 + .08 * h) * (1. + .05 * pfbm(d, s, 1.5));
}
vec3 viper(float d, float s, float h) {
  vec3 c = mix(hex(0x2D7FB0), hex(0x4AA3C8), smoothstep(.4, 1.7, abs(s)));
  c = mix(c, hex(0x2F8F9E), .25 * smoothstep(-.2, .6, pfbm(d, s, .3)));                   // a touch of green in places
  return c * (.9 + .18 * h) * (1. + .1 * pfbm(d, s, .45));
}
/** Distance in cm to a corn snake's saddles and flank blotches (inside < 0). */
float cornMark(float d, float s) {
  const float PER = 3.; float k = floor(d / PER), x = (fract(d / PER) - .5) * PER, j = hash1(ivec3(int(mod(k, 16.)), 3, 3));
  vec2 w = .28 * vec2(pfbm(d, s, .8), pfbm(d + 5., s, .8));
  float saddle = sdRound2(vec2(x + (j - .5) * .35 - .1 * s * s, s * (.92 + .16 * j)) + w, vec2(.6 + .16 * j, .82 + .12 * j), .4); // a saddle: its ends reach forward
  float x2 = (fract(d / PER + .5) - .5) * PER, flank = sdRound2(vec2(x2 + .2 * (j - .5), abs(s) - 1.55) + w, vec2(.32, .26), .2);
  return min(saddle, flank);
}
vec3 corn(float d, float s, float h) {
  float m = cornMark(d, s);
  vec3 ground = mix(hex(0xC9693A), hex(0xD9945E), .5 * smoothstep(.1, .7, m) * (.5 + .5 * pnoise(d, s, 1.1)));
  vec3 c = m < 0. ? mix(hex(0xA83020), hex(0xBE4426), .5 + .5 * pfbm(d, s, 1.4)) : m < .3 ? hex(0x24120B) : ground;
  return c * (.93 + .12 * h);
}
vec3 treePython(float d, float s, Scale c) {
  float dphi = 4. * PI / sp(ROWS), row = abs(c.at.y) / dphi;
  vec3 g = mix(hex(0x23843A), hex(0x3A9A3C), .5 + .6 * pfbm(d, s, .35)); g = mix(g, hex(0x5AA83E), .45 * smoothstep(1., 1.8, abs(s)));
  float run = pnoise(c.at.x, 0., .45), blot = pnoise(c.at.x + 7., c.at.y * BR, .9); // a broken line along the spine, and white patches by it
  float white = max(row < .6 ? step(.22, run) * step(.15, c.h) : 0., step(.62, blot) * step(abs(c.at.y * BR), .55) * step(.3, c.h)) + step(.997, c.h);
  return mix(g * (.92 + .16 * c.h), mix(hex(0xE4E6CC), hex(0xEFEDDA), c.h), min(white, 1.) * smoothstep(.0, .05, c.edge));
}

/** Skin at d, phi. */
Mat skin(float d, float phi) {
  Scale c = scaleOf(d, phi);
  float pd = mix(d, c.at.x, .75), ps = mix(phi, c.at.y, .75) * BR; // a scale is mostly of one colour
  vec3 col = SP == 0 ? python(pd, ps, c.h) : SP == 1 ? viper(pd, ps, c.h) : SP == 2 ? corn(pd, ps, c.h) : treePython(pd, ps, c);
  float gap = 1. - smoothstep(.004, .02, c.edge);
  Mat m = plain(col * (1. - .22 * gap), .45 + .2 * gap); m.coat = sp(GLOSS) * (1. - gap); m.coatRough = .13 + .1 * c.h; return m;
}
float skinRelief(float d, float phi) { return scaleHeight(scaleOf(d, phi)); }

// ---------- the head, seen from above: x forward, the head's middle (the game's cell) at 0 ----------
const vec4 HS = vec4(1.85, 1.9, 1.8, 1.85);       // the snout tip
const vec4 HJ = vec4(-2.25, -1.7, -1.8, -1.8);     // the angle of the jaws, where the head is widest
const vec4 HW = vec4(1.55, 1.8, 1.45, 1.7);       // half width there: wider than the body (1.4), so the head reads at a glance
const vec4 HN = vec4(1., .78, 1.02, .85);         // half width of the neck
const vec4 LN = vec4(1.3, 1., 1., 1.05);          // how quickly the head narrows into the neck
const vec4 HA = vec4(2.6, 1.25, 2.2, 2.1);        // the snout: high = long straight sides and a round end, low = a triangle
const vec4 HH = vec4(1.3, 1.35, 1.2, 1.4);        // height of the crown
const vec4 EYE = vec4(.62, .6, .6, .57), ER = vec4(.27, .3, .3, .29); // where along the head the eyes are, and how big
const vec4 SQ = vec4(2.4, 2.7, 2.4, 2.6);           // how square the head is in section

/** How much the neck is narrowed, d cm behind the head's middle (the game narrows its body the same way). */
float neckK(float d) { float d0 = -sp(HJ) + sp(LN); return mix(sp(HN) / BA, 1., smoothstep(d0, d0 + 4., d)); }
float headW(float x) {
  float t = (x - sp(HJ)) / (sp(HS) - sp(HJ));
  if (t >= 0.) return sp(HW) * sqrt(max(0., 1. - pow(min(t, 1.), sp(HA))));
  float s = clamp(-t * (sp(HS) - sp(HJ)) / sp(LN), 0., 1.); return mix(sp(HW), sp(HN), s * s * (3. - 2. * s));
}
float headH(float x) { return mix(sp(HH) * (1. - .4 * smoothstep(sp(HJ) + .3 * (sp(HS) - sp(HJ)), sp(HS) + .3, x)), 2. * BB * sp(HN) / BA, smoothstep(sp(HJ), sp(HJ) - sp(LN), x)); }
vec3 eyeAt() { float x = mix(sp(HJ), sp(HS), sp(EYE)), r = sp(ER); return vec3(x, headH(x) * .6, headW(x) - r * .68); }
/** x = distance, y = 1 skin, 2 eye. */
vec2 head(vec3 p) {
  float w = max(headW(p.x), 1e-3), h = headH(p.x) * .5, N = mix(sp(SQ), 2., smoothstep(sp(HJ), sp(HJ) - sp(LN), p.x)); // round about its middle, as the neck is
  float t = clamp((p.x - sp(HJ)) / (sp(HS) - sp(HJ)), 0., 1.), hh = max(h * sqrt(max(0., 1. - pow(t, 5.))), 1e-3); // the snout rounds down to a nose, not a flat face
  float f = pow(pow(abs(p.z) / w, N) + pow(abs(p.y - h) / hh, N), 1. / N);
  float d = max((f - 1.) * min(w, hh) * .65, max(abs(p.y - h) - hh, abs(p.z) - w)); // the box: where w is tiny, f alone smears the distance
  d = max(max(d, p.x - sp(HS)), sp(HJ) - sp(LN) - .2 - p.x);
  float k = neckK(-p.x); d = min(d, smax(body(p, k), p.x - sp(HJ) - .2, .3)); // the same shape where they meet: no seam
  vec3 q = vec3(p.x, p.y, abs(p.z)), e = eyeAt(); float r = sp(ER);
  d = smin(d, sdEllipsoid(q - e - vec3(-.05, r * .62, -.28), vec3(r * 1.5, r * .4, r * .7)), .14); // the scale over the eye
  d = smax(d, .045 - length(q - vec3(sp(HS) - .38, headH(sp(HS)) * .82, headW(sp(HS) - .38) * .55)), .025); // nostrils
  float eye = length(q - e) - r;
  return eye < d + .002 ? vec2(eye, 2.) : vec2(smin(d, eye, .04), 1.);
}
/** Seams between the big plates on a colubrid's crown; q = (cm back from the snout tip, cm out from the middle) for a head 3.2 long. */
float plateSeams(vec2 q) {
  float d = min(sdSeg2(q, vec2(.2, 0.), vec2(1.05, 0.)), sdSeg2(q, vec2(1.98, 0.), vec2(2.95, 0.))); // the pairs meet in the middle
  d = min(d, sdSeg2(q, vec2(.2, 0.), vec2(.05, .5)));                                              // the rostral
  d = min(d, sdSeg2(q, vec2(.56, 0.), vec2(.6, .62)));                                             // internasals | prefrontals
  d = min(d, min(sdSeg2(q, vec2(1.05, 0.), vec2(1.05, .34)), sdSeg2(q, vec2(1.05, .34), vec2(.98, .9))));
  d = min(d, min(sdSeg2(q, vec2(1.05, .34), vec2(1.9, .13)), sdSeg2(q, vec2(1.9, .13), vec2(1.98, 0.)))); // the frontal, a shield
  d = min(d, min(sdSeg2(q, vec2(1.9, .13), vec2(2.08, .56)), sdSeg2(q, vec2(2.08, .56), vec2(1.78, .92)))); // the scale over the eye
  d = min(d, min(sdSeg2(q, vec2(2.08, .56), vec2(2.45, .98)), sdSeg2(q, vec2(2.95, 0.), vec2(2.78, .78)))); // the parietals
  return min(d, sdSeg2(q, vec2(2.78, .78), vec2(2.45, .98)));
}
/** The scales of the head: x = cm to the nearest seam, y = a random number for the scale. */
vec2 headGrain(vec3 p) {
  float L = sp(HS) - eyeAt().x, s = L / 1.48; vec2 q = vec2(sp(HS) - p.x, abs(p.z)) / s; // the plates are laid out from the eyes
  float w = headW(p.x); bool top = p.y > .6 * headH(p.x) && abs(p.z) < w - .16 && w > .45; // plates on the crown, not down the blunt end
  if (top && ((SP == 2 && q.x < 2.95) || (SP == 0 && q.x < 1.05))) return vec2(plateSeams(q) * s, hash1(floor(q.x * 2.) + floor(q.y * 3.) * 7.));
  float k = SP == 1 ? 7.5 : SP == 3 ? 8. : SP == 0 ? 6. : 5.; // small scales are not laid out the same on both sides
  vec3 c = cells(vec3(p.x * k * .85, (SP == 2 ? abs(p.z) : p.z) * k + .3, p.y * k * .5 + 4.)); return vec2((c.y - c.x) * .5 / k, c.z);
}
vec3 headColour(vec3 p, vec2 g) {
  vec3 e = eyeAt(); vec2 q = vec2(p.x, abs(p.z)) + (SP == 2 ? .1 : .05) * vec2(noise(p * 3.), noise(p * 3. + 7.)); float side = smoothstep(.72, .3, p.y / headH(p.x));
  if (SP == 0) { // a yellow arrowhead on the crown and a stripe through each eye
    float arrow = max(abs(q.y) - (sp(HS) - .75 - q.x) * .3, sp(HJ) - .6 - q.x);
    float stripe = sdSeg2(q, vec2(sp(HS) - .5, e.z * .6), vec2(sp(HJ) - .2, headW(sp(HJ)) * .92)) - .16;
    return mix(hex(0xEDE6D3), mix(hex(0xE6C25A), hex(0xDDA448), .3), smoothstep(.05, -.05, min(arrow, stripe)) * (1. - .3 * side)) * (.97 + .05 * g.y);
  }
  if (SP == 1) return mix(hex(0x2D7FB0) * (.95 + .1 * g.y), hex(0x8FCAD8), smoothstep(.5, .95, side));
  if (SP == 3) return mix(mix(hex(0x23843A), hex(0x7DB244), smoothstep(.45, .95, side)), hex(0xE6E8D2), step(.997, g.y) * (1. - side)) * (.95 + .1 * g.y);
  // corn snake: a band between the eyes, a spearpoint back onto the neck, a stripe behind each eye
  float band = abs(q.x - e.x - .22) - .16, spear = max(q.y - (e.x - .3 - q.x) * .42, max(q.x - e.x + .3, sp(HJ) - .9 - q.x)); // the spearpoint, filled
  float post = sdSeg2(q, e.xz + vec2(-.22, .05), vec2(sp(HJ) + .1, headW(sp(HJ)) * .98)) - .12, m = min(min(band, spear), post);
  return (m < 0. ? hex(0xAE3622) : m < .045 ? hex(0x2A140C) : hex(0xC9703E)) * (.95 + .08 * g.y);
}
Mat eyeMat(vec3 p) {
  vec3 e = eyeAt(), q = vec3(p.x, p.y, abs(p.z)), v = normalize(q - e), a = normalize(vec3(.15, .35, 1.));
  float c = dot(v, a); vec3 x = normalize(vec3(1., 0., 0.) - a * a.x), y = cross(a, x);
  vec2 u = vec2(dot(v, x), dot(v, y));
  vec3 iris = SP == 0 ? hex(0x9E3C48) : SP == 1 ? hex(0xB08632) : SP == 2 ? hex(0x9E4626) : hex(0x8E8C74);
  float pupil = SP == 2 ? length(u) - .3 : length(u / vec2(.08, .5)) - 1.;
  vec3 col = c < .3 ? iris * .3 : pupil < 0. ? vec3(.01) : iris * (.6 + .4 * smoothstep(.0, .55, length(u))) * (1. + .25 * noise(vec3(u * 30., 1.)));
  Mat m = plain(col, .4); m.coat = 1.; m.coatRough = .04; return m;
}
Mat headSkin(vec3 p, vec3 n) {
  float k = smoothstep(sp(HJ) - .5, sp(HJ) + .2, p.x), nk = neckK(-p.x); Mat m = skin(-p.x, around(p, nk));
  if (k <= 0.) return m;
  vec2 g = headGrain(p); float gap = 1. - smoothstep(.004, .016, g.x);
  Mat h = plain(headColour(p, g) * (1. - (SP == 2 ? .1 : .25) * gap) * (1. - .3 * cavity(p, n, .2)), .42 + .2 * gap); h.coat = sp(GLOSS) * (1. - gap); h.coatRough = .13 + .08 * g.y;
  m.col = mix(m.col, h.col, k); m.rough = mix(m.rough, h.rough, k); m.coat = mix(m.coat, h.coat, k); m.coatRough = mix(m.coatRough, h.coatRough, k); return m;
}
float headRelief(vec3 p) {
  float k = smoothstep(sp(HJ) - .5, sp(HJ) + .2, p.x), r = skinRelief(-p.x, around(p, neckK(-p.x))) * (1. - k);
  if (k > 0.) { vec2 g = headGrain(p); r += k * .012 * smoothstep(0., .04, g.x) + k * .004 * (g.y - .5); }
  return r;
}`;

const PX = 25;                                  // pixels per cm in the strip (the game scales it to its cell)
const HPX = 30;                                 // pixels per cm in the heads
const strip = { w: 48 * PX, h: 3.2 * PX };      // one repeat of the skin, 0.8 of a cell across
export const HEAD_BOX = { x: [-4.8, 2], z: 2.15 }; // the head sprite: neck to snout, and half its width

export default {
  steps: 220,
  glsl: `${SKIN}
// The overhead lamp of a terrarium: a bright round field straight up, a dim room.
vec3 env(vec3 d) { return vec3(1., .95, .88) * 3. * smoothstep(.8, .86, d.y) + mix(vec3(.02, .018, .016), vec3(.1, .095, .09), smoothstep(-.2, .8, d.y)); }
vec2 map(vec3 p) { SP = int(P[0] + .5); return P[1] > .5 ? head(p) : vec2(body(p, 1.), 1.); }
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  SP = int(P[0] + .5);
  if (id == 2) { m = eyeMat(p); return; }
  if (P[1] > .5) m = headSkin(p, n); else m = skin(p.x, around(p, 1.));
}
float relief(int id, vec3 p) { SP = int(P[0] + .5); return id == 2 ? 0. : P[1] > .5 ? headRelief(p) : skinRelief(p.x, around(p, 1.)); }`,
  defaults: {
    lights: [], ground: { mode: 'none' }, bounces: 5, spp: 200, clean: 2, cleanPower: 0.3, safe: 0.75,
    film: { tone: 'neutral', exposure: 1, contrast: 0.08 },
  },
  images: [
    { // the skins, one strip per species, top to bottom: python, viper, corn snake, tree python
      file: 'img/snake/deri.webp', ...strip, frames: 4, cols: 1, quality: 0.9,
      camera: { eye: [24, 10, 0], at: [24, 0, 0], up: [0, 0, -1], ortho: 3.2 },
      bounds: { min: [0, -0.01, -1.6], max: [48, 2.1, 1.6] },
      frame: (i) => ({ P: [i, 0] }),
    },
    { // the heads, facing right, left to right in the same order
      file: 'img/snake/bas.webp', w: (HEAD_BOX.x[1] - HEAD_BOX.x[0]) * HPX, h: HEAD_BOX.z * 2 * HPX, frames: 4, cols: 4, quality: 0.9,
      camera: { eye: [(HEAD_BOX.x[0] + HEAD_BOX.x[1]) / 2, 10, 0], at: [(HEAD_BOX.x[0] + HEAD_BOX.x[1]) / 2, 0, 0], up: [0, 0, -1], ortho: HEAD_BOX.z * 2 },
      bounds: { min: [HEAD_BOX.x[0], -0.01, -HEAD_BOX.z], max: [HEAD_BOX.x[1], 2.1, HEAD_BOX.z] },
      frame: (i) => ({ P: [i, 1] }),
    },
    { // swatches: a close look at the back of each
      file: 'img/snake/numune.webp', w: 80, h: 80, frames: 4, cols: 4, quality: 0.9,
      camera: { eye: [10.4, 10, 0], at: [10.4, 0, 0], up: [0, 0, -1], ortho: 2.3 },
      bounds: { min: [9, -0.01, -1.6], max: [11.8, 2.1, 1.6] },
      frame: (i) => ({ P: [i, 0] }),
    },
  ],
};
