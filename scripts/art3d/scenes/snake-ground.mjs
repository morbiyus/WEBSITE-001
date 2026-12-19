// The terrarium of the Snake game (js/games/snake.js), seen from straight above:
// dark fine sand with small pebbles in a polished walnut frame with a brass
// angle along its inner edge; the stones that block the way; the apple, whole
// and bitten. Units are cm; a cell is 4 cm, the floor 20 x 20 cells. Lit from the upper left.
const CELL = 4;
const PX = 13.5;               // pixels per cm in the floor picture: a cell is 54 px
const RIM = 40 / PX;           // the frame: 40 px on each side
const HALF = 10 * CELL + RIM;  // half the picture
const STONE = 1.4 * CELL;      // the stones are pictured 1.4 cells wide, with their shadow
const APPLE = 2.2 * CELL;      // the apple 2.2 cells: it stands taller, its shadow reaches further

/** The terrarium's lamps; the cover uses them too. */
export const LAMPS = [
  { at: [-50, 70, -44], look: [0, 0, 0], size: [44, 44], color: [1, 0.88, 0.74], power: 9 },
  { at: [80, 36, 14], look: [0, 0, 0], size: [20, 44], color: [0.74, 0.84, 1], power: 1.6 },
];

/** Stones and the apple, for the floor and for the cover. */
export const THINGS = `
// ---------- the stones that block the way: a cell across, sunk a little into the sand ----------
vec3 lumpy(vec3 p, float s, float a) { return p + a * vec3(noise(p * s), noise(p * s + 5.3), noise(p * s + 11.7)); }
float stone(vec3 p, int k) {
  if (k == 0) { vec3 q = lumpy(p, .7, .12); q.xz *= rot(.5); return sdEllipsoid(q - vec3(0., .42, 0.), vec3(1.75, .92, 1.25)); }          // a river pebble of granite
  if (k == 1) { vec3 q = p; q.xz *= rot(-.3); vec2 e = q.xz * vec2(.82, 1.); float o = -1e5;                                    // a slab of slate, broken off on seven sides
    for (int i = 0; i < 7; i++) { float a = float(i) * .8976 + .5 * hash1(ivec3(i, 1, 9)); o = max(o, dot(e, vec2(cos(a), sin(a))) - 1.25 - .3 * hash1(ivec3(i, 2, 9))); }
    return extrude(o + .05 * noise(q * 2.5), q.y - .3 - .03 * noise(q * .9), .3, .08); }
  if (k == 2) { vec3 q = lumpy(p, .7, .1); q.xz *= rot(1.2); q.y -= .62; float d = -1e5;                                    // a chunk of sandstone, its corners worn round
    for (int i = 0; i < 7; i++) { vec3 h = hash3(ivec3(i, 4, 11)) * 2. - 1.; vec3 n = normalize(vec3(h.x, i < 2 ? 1. : .35 * h.y, h.z)); d = max(d, dot(q, n) - .95 - .2 * abs(h.y)); }
    return smax(d, sdEllipsoid(q, vec3(1.7, .85, 1.3)), .45) - .1; }
  if (k == 3) { vec3 q = lumpy(p, .9, .06); q.y -= .5; float d = -1e5;                                                        // a broken chunk of basalt
    for (int i = 0; i < 8; i++) { vec3 h = hash3(ivec3(i, 7, 3)) * 2. - 1.; vec3 n = normalize(vec3(h.x, i < 3 ? .9 : .25 * h.y, h.z)); d = max(d, dot(q, n) - .95 - .25 * abs(h.x)); }
    return smax(d, sdEllipsoid(q, vec3(1.7, 1.05, 1.45)), .3) - .08; }
  if (k == 4) { vec3 q = lumpy(p, .6, .1); q.xz *= rot(2.1); return sdEllipsoid(q - vec3(0., .4, 0.), vec3(1.42, .78, 1.12)); }           // quartz, worn smooth
  vec3 q = lumpy(p, .8, .07); q.xz *= rot(.8);                                                                                   // two pebbles together
  return min(sdEllipsoid(q - vec3(-.62, .42, .1), vec3(1.12, .72, .92)), sdEllipsoid(q - vec3(.98, .34, -.3), vec3(.82, .58, .72)));
}
Mat stoneMat(vec3 p, vec3 n, int k) {
  float f = fbm(p * 1.3, 4), g = noise(p * 9.), c = cavity(p, n, .2); vec3 cs = cells(p * (k == 0 ? 11. : 5.));
  float fleck = smoothstep(.3, .15, cs.x); vec3 col; float r = .62;
  if (k == 0) { col = mix(hex(0x9A948A), hex(0x7A746B), .5 + .5 * f); col = mix(col, hex(0x3E3A36), step(.88, cs.z) * fleck); col = mix(col, hex(0xD8D0C2), step(.74, cs.z) * step(cs.z, .82) * fleck); r = .55; }
  else if (k == 1) { col = mix(hex(0x737A80), hex(0x5C6167), .5 + .5 * f) * (1. + .12 * noise(vec3(p.xz * .7, p.y * 16.))); col = mix(col, hex(0x8C8E8A), .4 * smoothstep(.3, .8, fbm(p * 1.1 + 2., 3))); r = .5; }
  else if (k == 2) { float band = noise(vec3(p.x * .4, p.y * 7. + p.z * 1.4, 2.)); // its beds show as bands
    col = mix(hex(0x8E765E), hex(0x74604C), .5 + .5 * f) * (1. + .16 * band); col = mix(col, hex(0x52402F), .3 * smoothstep(.4, .8, fbm(p * 2.2 + 7., 3))); r = .85; }
  else if (k == 3) { col = mix(hex(0x726C64), hex(0x5A5550), .5 + .5 * f); r = .7; }
  else if (k == 4) { col = mix(hex(0xD2CCBE), hex(0xB9AF9D), .5 + .5 * f); col = mix(col, hex(0xC8A272), .35 * smoothstep(.2, .7, fbm(p * .7 + 3., 3))); r = .4; }
  else { col = mix(hex(0x968A7A), hex(0x766C60), .5 + .5 * f); r = .6; }
  col *= mix(.7, 1., smoothstep(0., .45, p.y)) * (1. - .3 * c);                         // damp where it sits in the sand
  col = mix(col, hex(0x5C4C3C), .4 * smoothstep(.3, 0., p.y) * smoothstep(-.2, .5, noise(p * 4.)));
  return plain(col * (1. + .07 * g), r + .1 * g + .1 * smoothstep(.3, 0., p.y));
}
float stoneRelief(vec3 p) { return .01 * noise(p * 12.) + .005 * noise(p * 35.); }

// ---------- the apple: 3.4 cm, a small red one; stalk, a leaf, speckled skin ----------
const float AR = 1.7;
float BITE = 0.;
vec3 leafAt(vec3 p) { vec3 q = p - vec3(.12, 2.86, .04); q.xz *= rot(-.75); q.xy *= rot(.18); return q; }
float leaf(vec3 q) { // 2 cm long, its edges curled up, its tip down onto the apple
  float l = q.x - .04; q.y -= -.2 * l * l + .5 * q.z * q.z;
  return max(sdEllipsoid(vec3(l - 1., q.y, q.z), vec3(1., .022, .42 * (1. - .35 * smoothstep(0., 1.8, l)))), -l);
}
float stalk(vec3 p) { vec3 a = vec3(0., 2.2, 0.), b = vec3(.05, 2.7, .03), c = vec3(.22, 3.02, .1); return min(sdCone2(p, a, b, .08, .06), sdCone2(p, b, c, .06, .05)); }
vec3 biteAt() { return vec3(-AR * .86, AR * .95, -AR * .5); }
vec2 apple(vec3 p) {
  vec3 q = p - vec3(0., AR * .92, 0.);
  float lobes = 1. + .03 * sin(atan(q.z, q.x) * 5.) * smoothstep(.1, -.9, q.y / AR);          // five lobes round the bottom
  float d = sdEllipsoid(q, vec3(AR, AR * .92, AR) * lobes);
  d = smax(d, -(length(q - vec3(0., AR * 1.12, 0.)) - AR * .44), .4);                          // the hollow of the stalk
  d = smax(d, -(length(q + vec3(0., AR * 1.05, 0.)) - AR * .3), .25);
  if (BITE > .5) { vec3 b = p - biteAt(); float bite = 1e5;                                     // a bite: two rows of teeth leave ridges
    for (int i = -2; i <= 2; i++) bite = min(bite, length((b - vec3(0., float(i) * .3, -float(i * i) * .03)) * vec3(1., 1.2, 1.)) - .62);
    d = smax(d, -bite, .05); }
  vec2 o = vec2(d, 20.);
  o = U(o, vec2(stalk(p), 21.));
  return U(o, vec2(leaf(leafAt(p)), 22.));
}
Mat appleMat(vec3 p, vec3 n, int id) {
  if (id == 21) return plain(mix(hex(0x5E4426), hex(0x2E2014), smoothstep(2.5, 3.05, p.y)), .7);
  if (id == 22) { vec3 q = leafAt(p); float l = q.x - .04, vein = min(abs(q.z), abs(abs(q.z) - abs(fract(l * 2.6) - .5) * .5) + .02);
    Mat m = plain(mix(hex(0x47802A), hex(0x2E5C1A), .5 + .5 * fbm(q * 3., 3)) * (1. + .45 * smoothstep(.025, 0., vein)) * (1. - .3 * smoothstep(1.4, 2., l)), .5); m.coat = .35; m.coatRough = .22; return m; }
  vec3 q = p - vec3(0., AR * .92, 0.); float a = atan(q.z, q.x), up = q.y / AR;
  if (BITE > .5 && length(p - biteAt()) < 1.02) { // the white flesh where it was bitten, browning at the edge
    Mat m = plain(mix(hex(0xF2E6C0), hex(0xE2C894), .4 * noise(p * 9.)) * (1. - .05 * noise(p * 30.)), .5); return m; }
  float streak = fbm(vec3(a * 3.4, up * .7, 1.), 4), blush = smoothstep(-.7, .6, fbm(q * .55 + 4., 3) + .45);
  vec3 col = mix(hex(0xC9B54E), hex(0xB4201A), clamp(blush * (.8 + .35 * streak) + .25, 0., 1.));
  col = mix(col, hex(0x6E0C10), .4 * smoothstep(.05, .45, streak) * blush);
  col = mix(col, hex(0xA99A3E), smoothstep(.72, .96, up) * .55);                             // greener in the hollow of the stalk
  vec3 c = cells(q * 8.); col = mix(col, hex(0xE6D49A), (1. - smoothstep(.06, .11, c.x)) * step(.7, c.z) * .7); // lenticels
  Mat m = plain(col, .5); m.coat = .75; m.coatRough = .14 + .1 * fbm(q * 2., 3); return m;
}
float appleRelief(vec3 p, int id) { return id == 20 ? .004 * noise(p * 20.) : 0.; }
`;

export default {
  steps: 200,
  glsl: `${THINGS}
const float PLAY = ${(10 * CELL).toFixed(1)}, RIM = ${RIM.toFixed(4)}, TOP = .9; // half the sand, the frame's width and height over the sand
int WHAT = 0; // 0 the floor, 1 a stone, 2 the apple
/** Where the snake has crawled: a shallow groove with a low ridge each side, wandering across the floor. */
float trail(vec2 q, float a, float c, float f, float ph) {
  vec2 r = vec2(cos(a) * q.x + sin(a) * q.y, -sin(a) * q.x + cos(a) * q.y); float slope = 4.5 * f * cos(r.x * f + ph);
  float d = abs(r.y - c - 4.5 * sin(r.x * f + ph)) / sqrt(1. + slope * slope);
  return -.3 * exp(-d * d / 1.1) + .1 * exp(-(d - 1.7) * (d - 1.7) / .35);
}
float sandHeight(vec2 q) {
  float h = .25 * noise(vec3(q * .07, 3.)) + .06 * noise(vec3(q * .42, 5.)) + .03 * noise(vec3(q * 2.1, 8.)); // drifts, ripples a few cm long, a rough top
  return h + trail(q, .5, -9., .16, 1.) + trail(q, -1.1, 14., .12, 4.);
}

/** Grains of mixed colour, finer than a pixel, and here and there a bit of grit a few mm across. */
vec3 grain(float h) { return h < .45 ? hex(0x4C3D30) : h < .74 ? hex(0x6A5644) : h < .87 ? hex(0x7A5238) : h < .975 ? hex(0x5E5954) : hex(0x857A6A); }
vec3 sandColour(vec3 p) {
  vec3 g = cells(p * 12.), r = cells(p * 2.2 + 3.); vec3 c = grain(g.z);
  float grit = step(.86, r.z) * smoothstep(.3 + .25 * fract(r.z * 37.), .1, r.x);
  return mix(c, grain(fract(r.z * 13.)) * .95, grit);
}
// ---------- pebbles in the sand: one in some of the 2 cm squares ----------
vec2 pebbles(vec3 p) { // a pebble keeps inside its square, so only this square is looked at
  vec2 k = floor(p.xz / 2.), f = p.xz - k * 2.; vec3 h = hash3(ivec3(int(k.x) + 500, int(k.y) + 500, 71)); float wall = min(min(f.x, f.y), 2. - max(f.x, f.y)) + .04;
  if (h.x > .08 + .4 * smoothstep(.05, .5, noise(vec3(k * .2, 9.)))) return vec2(wall, 0.); // they gather in places
  float s = .5 + .9 * h.y * h.y; vec3 r = vec3(.24, .13, .17) * s + vec3(.05, .02, .04) * h.z;
  vec3 q = p - vec3((k.x + .3 + .4 * h.y) * 2., sandHeight(p.xz) - r.y * .35, (k.y + .3 + .4 * h.z) * 2.);
  q.xz *= rot(h.x * 40.); return vec2(min(sdEllipsoid(q, r), wall), 10. + floor(h.x * 1000.));
}

// ---------- the floor ----------
vec2 floorMap(vec3 p) {
  vec2 o = vec2(p.y - sandHeight(p.xz), 1.);
  float hole = sdBox2(p.xz, vec2(PLAY)), frame = extrude(max(sdBox2(p.xz, vec2(PLAY + RIM + .5)), -hole), p.y - (TOP - 2.) * .5, (TOP + 2.) * .5, .2);
  o = U(o, vec2(frame, 2.));
  float lip = min(max(abs(hole + .04) - .04, max(p.y - TOP - .03, -p.y - .5)), max(abs(hole - .2) - .2, abs(p.y - TOP - .015) - .025)); // a brass angle along the inner edge
  o = U(o, vec2(lip - .008, 3.));
  if (hole < -.2 && p.y < .6) { vec2 b = pebbles(p); if (b.y > 0.) o = U(o, b); else o.x = min(o.x, max(b.x, .02)); }
  return o;
}
vec2 map(vec3 p) {
  WHAT = int(P[0] + .5); BITE = P[1];
  if (WHAT == 1) return vec2(stone(p / 1.1, int(P[1] + .5)) * 1.1, 30.); // a little over 3.5 cm: they fill their cell
  if (WHAT == 2) return apple(p);
  return floorMap(p);
}
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  WHAT = int(P[0] + .5); BITE = P[1];
  if (WHAT == 1) { m = stoneMat(p, n, int(P[1] + .5)); return; }
  if (WHAT == 2) { m = appleMat(p, n, id); return; }
  if (id == 2) { // walnut, mitred at the corners
    bool across = abs(p.z) > abs(p.x); vec3 q = across ? vec3(p.x, p.z, p.y) : vec3(p.z, p.x, p.y);
    m = walnut(q + (across ? vec3(0., 0., 7.) : vec3(31., 0., 0.)), .85); m.col *= vec3(.66, .58, .5);
    m.col *= 1. - .7 * smoothstep(.05, .0, abs(abs(p.x) - abs(p.z)) * .7071) * step(PLAY + .1, max(abs(p.x), abs(p.z)));
    m.coatRough = .16 + .04 * fbm(p * .5, 3); return;
  }
  if (id == 3) { m = brass(p * 1.5); m.col *= .72 - .2 * fbm(p * .4, 3); m.rough = .38 + .1 * fbm(p * 2., 3); return; }
  if (id >= 10) { float h = float(id - 10) / 1000.; vec3 c = h < .05 ? hex(0x8C8478) : h < .1 ? hex(0x7A5C46) : h < .17 ? hex(0x45413D) : h < .23 ? hex(0x6A4C3A) : hex(0x5E564C); // mostly dark: light ones read as stars
    m = plain(c * (.85 + .3 * hash1(h * 91.)) * (1. + .12 * noise(p * 8.)) * (1. - .35 * smoothstep(.04, -.03, p.y - sandHeight(p.xz))), .55); return; }
  m = plain(sandColour(p) * (1. + .16 * fbm(vec3(p.xz * .06, 1.), 3)) * (1. + .1 * fbm(vec3(p.xz * .35, 2.), 3)), .9); m.spec = .35;
}
float relief(int id, vec3 p) {
  if (WHAT == 1) return stoneRelief(p);
  if (WHAT == 2) return appleRelief(p, id);
  if (id != 1) return 0.;
  vec3 g = cells(p * 12.), r = cells(p * 2.2 + 3.);
  return .006 * smoothstep(.6, 0., g.x) + .03 * step(.86, r.z) * smoothstep(.3 + .25 * fract(r.z * 37.), .0, r.x) + .006 * noise(p * 3.);
}`,
  defaults: {
    lights: LAMPS,
    env: [[0.05, 0.046, 0.042], [0.03, 0.026, 0.022], [0.012, 0.01, 0.008]],
    bounces: 3, clean: 2, cleanPower: 0.3, safe: 0.8,
    film: { exposure: 1.25, contrast: 0.1, vignette: 0.16 },
  },
  images: [
    {
      file: 'img/snake/zemin.webp', w: Math.round(HALF * 2 * PX), h: Math.round(HALF * 2 * PX), P: [0], spp: 160, quality: 0.8, bake: 200, film: { exposure: 1.4, contrast: 0.1, vignette: 0.14 },
      camera: { eye: [0, 60, 0], at: [0, 0, 0], up: [0, 0, -1], ortho: HALF * 2 },
      bounds: { min: [-HALF, -0.6, -HALF], max: [HALF, 1.1, HALF] }, opaque: true,
    },
    {
      file: 'img/snake/das.webp', w: 168, h: 168, frames: 6, cols: 6, spp: 240, quality: 0.88, safe: 0.7,
      camera: { eye: [0, 30, 0], at: [0, 0, 0], up: [0, 0, -1], ortho: STONE },
      bounds: { min: [-2.4, -0.2, -2.4], max: [2.4, 2.2, 2.4] }, ground: { mode: 'shadow', y: 0 },
      film: { exposure: 1.25, contrast: 0.1, shadow: 0.85 },
      frame: (i) => ({ P: [1, i] }),
    },
    {
      file: 'img/snake/alma.webp', w: 264, h: 264, frames: 2, cols: 2, spp: 240, quality: 0.88,
      camera: { eye: [0, 30, 0], at: [0, 0, 0], up: [0, 0, -1], ortho: APPLE },
      bounds: { min: [-2.4, -0.05, -2.4], max: [2.4, 3.6, 2.4] }, ground: { mode: 'shadow', y: 0 },
      film: { exposure: 1.25, contrast: 0.1, shadow: 0.85 },
      frame: (i) => ({ P: [2, i] }),
    },
  ],
};
