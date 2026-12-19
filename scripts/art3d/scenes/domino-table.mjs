// What the domino tiles lie on: a seamless piece of green baize, the walnut
// frame round it (cut in nine by the stylesheet, so it fits any board size) and
// the brass frame that marks a chosen tile, the house and a free place.
// All from straight above. P[0]: 0 baize, 1 walnut frame, 2 brass frame.
const above = { eye: [0, 30, 0], at: [0, 0, 0], up: [0, 0, -1] };
const CLOTH = 26;           // cm, one repeat of the cloth
const FRAME = [48, 38];     // cm, outer size of the walnut frame
const NICHE = [1.28, 2.53]; // half size of a tile and a hair of room

export default {
  steps: 140,
  glsl: `
// Noise that repeats: the lattice wraps after \`per\` cells.
float wrap(vec2 p, vec2 per, float seed) {
  vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); ivec3 a = ivec3(mod(i, per), int(seed)), b = ivec3(mod(i + 1., per), int(seed));
  return 2. * mix(mix(hash1(a), hash1(ivec3(b.x, a.y, a.z)), f.x), mix(hash1(ivec3(a.x, b.y, a.z)), hash1(b), f.x), f.y) - 1.;
}
// Short fibres lying along (a, b); whole numbers keep the cloth seamless.
float fibre(vec2 u, vec2 d, float along, float over, float seed) { return wrap(vec2(dot(u, d) * along, dot(u, vec2(-d.y, d.x)) * over), vec2(along, over), seed); }
float nap(vec2 u) {
  float s = 0.;
  s += max(0., fibre(u, vec2(1., 0.), 80., 300., 1.)) + max(0., fibre(u, vec2(2., 1.), 41., 140., 2.)) + max(0., fibre(u, vec2(1., 2.), 43., 130., 3.));
  s += max(0., fibre(u, vec2(1., -1.), 61., 210., 4.)) + max(0., fibre(u, vec2(-1., 3.), 29., 96., 5.)) + max(0., fibre(u, vec2(3., -1.), 31., 92., 6.));
  return s * .4;
}
float soft(vec2 u) { return .5 * wrap(u * 9., vec2(9.), 11.) + .3 * wrap(u * 21., vec2(21.), 12.) + .2 * wrap(u * 47., vec2(47.), 13.); }
float ring(vec2 p, vec2 b, float r) { return sdRound2(p, b, r); }
vec2 map(vec3 p) {
  if (P[0] < .5) return vec2(p.y + 5., 9.);
  if (P[0] > 1.5) { float d = ring(p.xz, vec2(${NICHE}) + .07, .33); return vec2(length(vec2(d, (p.y - .07) * .9)) - .07, 3.); }
  float d = ring(p.xz, vec2(${FRAME.map((v) => v / 2)}), .25), w = -d - .8;                    // w: across the strip, 0 in its middle
  float q = sdRound2(vec2(w, p.y - .7), vec2(.8, .7), .2); q = smax(q, -(length(vec2(w + .86, p.y - 1.52)) - .28), .05); // a small cove on the outside
  float gap = max(abs(abs(p.x) - abs(p.z) - ${(FRAME[0] - FRAME[1]) / 2}.) - .004, -.1);
  q = smax(q, .02 - gap * 1.4, .02) ;                                                         // the mitre
  return U(vec2(q, 1.), vec2(max(abs(w - .12) - .045, abs(p.y - 1.25) - .155), 2.));
}
float relief(int id, vec3 p) {
  if (id == 0) { vec2 u = p.xz / ${CLOTH}.; return .03 * nap(u) + .010 * soft(u); }
  if (id == 1) { bool side = abs(p.x) - abs(p.z) > ${(FRAME[0] - FRAME[1]) / 2}.; vec2 g = side ? p.zx : p.xz; return .0035 * noise(vec3(g.x * 1.6, g.y * 30., 2.)); }
  return .0006 * noise(p * 40.);
}
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  if (id == 0) {
    vec2 u = p.xz / ${CLOTH}.; float f = nap(u), s = soft(u);
    m = plain(hex(0x234B35) * (.72 + .5 * f + .07 * s), 1.); m.col = mix(m.col, m.col * vec3(1.25, 1.06, .8), clamp(.5 + s, 0., 1.) * .35); m.spec = .12; return;
  }
  if (id == 1) {
    bool side = abs(p.x) - abs(p.z) > ${(FRAME[0] - FRAME[1]) / 2}.; vec3 q = side ? vec3(p.z, p.y, p.x) : p; q += vec3(0., 0., side ? sign(p.x) * 31. : sign(p.z) * 13.);
    m = walnut(q * vec3(.8, 1.5, 1.5), .45); m.col *= .8; m.col *= 1. - .6 * cavity(p, n, .12); return;
  }
  m = brass(p * (id == 2 ? 1. : 3.)); m.rough = id == 2 ? .34 : .36; if (id == 3) m.col = vec3(.95, .64, .27);
}`,
  defaults: {
    camera: above, opaque: false,
    lights: [
      { at: [-26, 42, -22], size: [26, 26], color: [1, 0.92, 0.82], power: 14 },
      { at: [32, 24, 10], size: [12, 24], color: [0.72, 0.84, 1], power: 3 },
    ],
    env: [[0.3, 0.3, 0.32], [0.42, 0.38, 0.33], [0.05, 0.06, 0.05]],
    ground: { mode: 'shadow', y: 0, color: [0.02, 0.07, 0.035] },
    bounces: 5, spp: 300, clean: 2, cleanPower: 0.35, film: { exposure: 1.3, shadow: 0.9 },
  },
  images: [
    { file: 'img/domino/mahud.webp', w: 720, h: 720, P: [0], opaque: true, ground: { mode: 'solid', y: 0 }, bounds: { min: [-14, -5.2, -14], max: [14, -4.9, 14] }, camera: { ...above, ortho: CLOTH }, bake: 0, spp: 160, clean: 0, quality: 0.8,
      lights: [{ at: [-2600, 4200, -2200], size: [2600, 2600], color: [1, 0.92, 0.82], power: 14 }, { at: [3200, 2400, 1000], size: [1200, 2400], color: [0.72, 0.84, 1], power: 3 }] },
    { file: 'img/domino/cerceve.webp', w: 1200, h: 950, P: [1], bounds: { min: [-24.1, -0.01, -19.1], max: [24.1, 1.5, 19.1] }, camera: { ...above, ortho: FRAME[1] }, bake: 0, quality: 0.84 },
    { file: 'img/domino/halqa.webp', w: 136, h: 236, P: [2], bounds: { min: [-1.5, -0.01, -2.8], max: [1.5, 0.16, 2.8] }, camera: { ...above, ortho: 5.9 }, quality: 0.9 },
  ],
};
