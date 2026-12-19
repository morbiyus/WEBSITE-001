// The room of Human Anatomy AZE, photographed piece by piece for the game to
// lay out at any width: stone wall tiles, a cast concrete swatch (floor, stairs,
// tower), brushed steel (the lab table), dark oak boards (the player's
// platforms), the black lacquer of the height ruler, the leather medicine ball
// ("Top", in three layers so it can roll under a fixed light), the steel ball
// ("Kürə") and the wooden crate ("Qutu"). cm; every piece faces the camera.

const K = 3.2; // pixels per cm (320 per metre)
const flat = { lights: [{ at: [-120, 160, 420], look: [0, 0, 0], size: [500, 500], color: [1, 0.93, 0.84], power: 2.2 }], film: { tone: 'neutral', contrast: 0.06, exposure: 1.5 }, clean: 1, cleanPower: 0.25, spp: 256, quality: 0.9 };
const ortho = (h) => ({ eye: [0, 0, 300], at: [0, 0, 0], up: [0, 1, 0], ortho: h });
const view = (name, w, h, P, extra = {}) => ({
  name, file: `img/anatomy/${name}.webp`, w: Math.round(w * K), h: Math.round(h * K), P,
  bounds: { min: [-w / 2 - 1, -h / 2 - 1, -30], max: [w / 2 + 1, h / 2 + 1, 30] },
  camera: ortho(h), ...flat, ...extra,
});
const key = [
  { at: [-160, 190, 260], look: [0, 0, 0], size: [120, 120], color: [1, 0.9, 0.78], power: 7 },
  { at: [220, -40, 160], look: [0, 0, 0], size: [60, 120], color: [0.74, 0.84, 1], power: 1.4 },
];
const BALL = 26.25; // cm across the ball pictures

export default {
  steps: 160,
  glsl: `
float tile(vec3 p) { return min(sdRound(p - vec3(0., 0., -2.), vec3(24.82, 24.82, 2.), .3), p.z + 1.2); } // a slab, grout behind
float crate(vec3 p) {
  float d = sdBox(p - vec3(0., 0., -12.), vec3(24.5, 24.5, 11.));                                   // the body, its face 1 cm back
  d = min(d, max(sdRound(p - vec3(0., 0., -.5), vec3(24.5, 24.5, 1.1), .3), -sdBox(p, vec3(18.2, 18.2, 5.)))); // boards round the edge
  vec2 b = vec2(p.x + p.y, p.y - p.x) * .7071;                                                       // and one corner to corner
  return min(d, max(sdRound(vec3(b, p.z + .7), vec3(23.5, 3.4, .9), .25), sdBox(p, vec3(18.4, 18.4, 5.))));
}
float leather(vec3 n) { // the seams of an 18-panel ball: cube faces, each cut in three strips across
  vec3 a = abs(n); float m = max(a.x, max(a.y, a.z));
  vec2 f = a.x == m ? n.yz / a.x : a.y == m ? n.zx / a.y : n.xy / a.z;
  float face = a.x == m ? 0. : a.y == m ? 1. : 2.;
  float edge = 1. - max(abs(f.x), abs(f.y));
  float strip = abs(abs(mod(face, 2.) < .5 ? f.x : f.y) - .333);
  return min(edge * 1.2, strip);
}
vec2 map(vec3 p) {
  int k = int(P[0] + .5);
  if (k == 0) return vec2(tile(p), 1.);
  if (k <= 4) return vec2(p.z + (k == 4 ? .02 * (1. - smoothstep(3.2, 3.75, abs(p.x))) : 0.), float(k + 1));
  if (k == 5) return vec2(length(p) - 11., 6.);
  if (k == 6) return vec2(length(p) - 12., 7.);
  return vec2(crate(p), 8.);
}
float relief(int id, vec3 p) {
  if (id == 1) return .02 * fbm(p * .35 + P[1] * 9., 3) - .08 * smoothstep(.72, .86, cells(p * .9).x) * step(-.1, p.z);
  if (id == 2) { float big = cells(p * .16).x; return .1 * fbm(p * .25, 3) + .03 * noise(p * 5.) - .3 * smoothstep(.07, .03, cells(p * .42).x) - .2 * smoothstep(.05, .02, big); } // pores in the concrete
  if (id == 3) return .006 * noise(vec3(p.x * .4, p.y * 60., 1.));                                     // brushing
  if (id == 4) return .03 * noise(vec3(p.x * .9, p.y * 30., 2.)) - .1 * smoothstep(.06, 0., abs(abs(p.y) - 6.2)); // two boards
  if (id == 5) return .006 * noise(p * 2.);
  if (id == 6) { vec3 n = normalize(p); float s = leather(n); return .02 * leatherHeight(p, 1.6) - .35 * smoothstep(.035, .0, s) + .06 * smoothstep(.0, .5, sin(atan(n.y, n.x) * 90.)) * smoothstep(.06, .03, s); }
  if (id == 8) { bool inner = abs(p.x) < 18.2 && abs(p.y) < 18.2 && p.z < -.6; return .03 * noise(vec3(p.x * .5, p.y * 18., p.z)) - (inner ? .3 * smoothstep(.25, 0., abs(mod(p.x + 18.2, 9.1) - 4.55) - 4.3) : 0.); }
  return 0.;
}
vec3 env(vec3 d) {
  if (P[2] > 1.5) return mix(vec3(.05, .045, .04), vec3(.32, .29, .26), smoothstep(-.4, .5, d.y)) + vec3(4., 3.6, 3.1) * smoothstep(.95, .975, dot(d, normalize(vec3(-.55, .6, .58)))); // the steel sees a lit room
  if (P[2] > .5) return vec3(.62);                                                                     // even light: the colour alone
  vec3 c = mix(vec3(.025, .022, .02), vec3(.07, .062, .055), smoothstep(-.3, .6, d.y));
  return c + vec3(2.4, 2.15, 1.85) * smoothstep(.93, .97, dot(d, normalize(vec3(-.55, .6, .58))));       // a softbox up on the left
}
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  float s = P[1];
  if (id == 1) {
    if (p.z < -.5) { m = plain(hex(0x2E2A26), .9); return; }                                          // grout
    float mott = fbm(p * .07 + s * 7.1, 4), fleck = smoothstep(.55, .8, noise(p * 2.3 + s * 5.)) - smoothstep(.6, .85, noise(p * 3.1 - s * 2.));
    m = plain(hex(0x8B847B) * (.93 + .12 * mott + .05 * fleck) * (1. + .025 * (s - 1.5)), .5 + .1 * mott); m.coat = .12; m.coatRough = .3; return;
  }
  if (id == 2) {
    float a = fbm(p * .035, 4), b = fbm(p * vec3(.05, .4, 1.) + 5., 3), c = noise(p * 4.3) + .6 * noise(p * 9.1);
    m = plain(hex(0x928A81) * (.93 + .05 * a + .06 * b + .05 * c - .3 * smoothstep(.09, .03, cells(p * .42).x)), .8); return;
  }
  if (id == 3) { float b = noise(vec3(p.x * .08, p.y * 9., 0.)); m = metalOf(vec3(.5, .5, .49) * (.9 + .12 * b), .42 + .08 * b); return; }
  if (id == 4) { m = wood(p + vec3(0., step(0., p.y) * 13., 0.), hex(0x86603E), hex(0x4A311A), 1.2, .8, .25); return; }
  if (id == 5) { m = plain(vec3(.012, .011, .01) * (1. + .3 * fbm(p * .6, 3)), .4); m.coat = .8; m.coatRough = .16 + .05 * fbm(p * .3, 3); return; }
  if (id == 6) {
    vec3 q = normalize(p); float seam = leather(q), a = abs(q.x) + 2. * abs(q.y);
    vec3 c = hex(0x946645) * (.92 + .1 * fbm(p * .4, 3) + .07 * noise(p * 2.2));
    if (s < .5) { m = plain(c * (1. - .45 * smoothstep(.04, .0, seam)), 1.); m.spec = 0.; return; }  // the leather's colour, evenly lit
    if (s < 1.5) { m = plain(vec3(.75), 1.); m.spec = 0.; return; }                                   // its shading
    m = plain(vec3(0.), .55); m.coat = .7; m.coatRough = .28; return;                                  // its sheen
  }
  if (id == 7) { m = worn(p * 2., vec3(.62, .62, .61), .1); return; }
  float stain = fbm(p * .08 + 3., 3);
  vec2 b = vec2(p.x + p.y, p.y - p.x) * .7071;
  bool inner = abs(p.x) < 18.2 && abs(p.y) < 18.2, brace = inner && p.z > -.9;
  vec3 g = brace ? vec3(b, p.z) : (inner || abs(p.x) > abs(p.y) ? p.yxz : p) + vec3(0., floor(p.x / 9.1) * 17., 0.); // the grain runs along each board
  m = wood(g, hex(0x7C5636), hex(0x46301C), 1.1, .35, .1);
  if (inner && !brace) m.col *= .6;                                                                  // the inner boards sit in shade
  m.col *= .92 + .1 * stain;
  vec2 nail = abs(abs(p.xy) - vec2(21.4, 21.4)); if (length(nail) < .55 && p.z > 0.) m = worn(p, vec3(.3, .29, .28), .5);
}`,
  defaults: {
    env: [[0.06, 0.06, 0.06], [0.05, 0.05, 0.05], [0.04, 0.04, 0.04]], ground: { mode: 'none' }, bounces: 3, spp: 160,
    quality: 0.86, eps: 0.004,
  },
  images: [
    view('wall', 50, 50, [0, 0], { frames: 4, cols: 4, frame: (i) => ({ P: [0, i] }) }),
    view('concrete', 100, 100, [1, 0], { w: 512, h: 512 }),
    view('steel', 100, 25, [2, 0]),
    view('wood', 100, 25, [3, 0]),
    view('ruler', 7.5, 100, [4, 0]),
    {
      name: 'balls', file: 'img/anatomy/balls.webp', w: Math.round(BALL * K), h: Math.round(BALL * K), frames: 4, cols: 4,
      bounds: { min: [-13, -13, -13], max: [13, 13, 13] }, camera: { eye: [0, 0, 300], at: [0, 0, 0], up: [0, 1, 0], ortho: BALL },
      film: { tone: 'neutral', contrast: 0.04, exposure: 1 },
      frame: (i) => [
        { P: [5, 0, 1], lights: [], film: { tone: 'neutral', contrast: 0, exposure: 1.9 } }, // the leather's colour
        { P: [5, 1, 0], lights: key },                                                // its shading, multiplied over it
        { P: [5, 2, 0], lights: key },                                                // its sheen, screened over that
        { P: [6, 0, 2], lights: key, film: { tone: 'film', exposure: 1, contrast: 0.1 } }, // the steel ball, whole
      ][i],
    },
    view('crate', 49, 49, [7, 0], { lights: [{ at: [-60, 90, 380], look: [0, 0, 0], size: [300, 300], color: [1, 0.93, 0.84], power: 3.4 }] }),
  ],
};
