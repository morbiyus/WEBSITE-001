// What the medal of Klikləyici lies in: a walnut tray with a thin brass line,
// lined with dark padded leather, stitched along the edge. One photograph from
// straight above; the page lays the playing field over the leather, so INNER
// and FRAME must match .clicker-tray in css/style.css.
// The second picture is the mark a miss leaves: a dent pressed into grey, which
// the page blends over the leather (flat grey changes nothing).
// P[0]: 0 the tray, 1 the dent.
const INNER = [52, 32.5]; // cm of leather, 16 : 10
const FRAME = 1.7;
const OUTER = INNER.map((v) => v + 2 * FRAME);
const above = { eye: [0, 60, 0], at: [0, 0, 0], up: [0, 0, -1] };
const SKEW = ((OUTER[0] - OUTER[1]) / 2).toFixed(3);

export default {
  steps: 150,
  glsl: `
const float LEATHER = .42;
float edgeOf(vec2 q) { return -sdRound2(q, vec2(${OUTER.map((v) => (v / 2).toFixed(3))}), .4) - ${FRAME.toFixed(3)}; } // distance in from the frame
bool side(vec3 p) { return abs(p.x) - abs(p.z) > ${SKEW}; }
float leatherAt(vec3 p, float e) {
  float seam = e - 1.05;
  return e > 1.6 ? LEATHER : LEATHER - .34 * exp(-max(e, 0.) / .22) - .06 * exp(-seam * seam / .006);
}
vec2 map(vec3 p) {
  if (P[0] > .5) { // a fingertip's dent: a hollow with a low swelling round it
    float r = length(p.xz * vec2(1., 1.1)) + .05 * noise(vec3(p.xz * 2.3, 4.));
    return vec2((p.y + .3 * exp(-r * r * 3.6) - .05 * exp(-(r - 1.) * (r - 1.) * 14.)) * .7, 4.);
  }
  float e = edgeOf(p.xz), w = e + ${(FRAME / 2).toFixed(3)}; // w: across the strip of the frame, 0 in its middle
  float q = sdRound2(vec2(w, p.y - .8), vec2(${(FRAME / 2).toFixed(3)}, .8), .16);
  q = smax(q, .018 - 1.4 * max(abs(abs(abs(p.x) - abs(p.z) - ${SKEW}) - 0.) - .003, -.1), .02); // the mitre
  vec2 best = U(vec2(q, 1.), vec2(max(abs(w - .2) - .065, abs(p.y - 1.3) - .306), 2.));
  if (e < -.2) return best;
  best = U(best, vec2((p.y - leatherAt(p, e)) * (e > 1.6 ? 1. : .75), 4.));
  if (abs(e - 1.05) > .25) return best;
  float s = side(p) ? p.z : p.x, t = (fract(s / .5) - .5) * .5; // stitches, 5 mm apart
  float thread = length(vec3(max(abs(t) - .15, 0.), p.y - leatherAt(p, e) - .035 + 1.1 * t * t, e - 1.05)) - .042;
  return U(best, vec2(thread * .8, 3.));
}
float relief(int id, vec3 p) {
  if (P[0] > .5) return 0.;
  if (id == 4) return .05 * fbm(vec3(p.xz * .16, 1.), 2) + .005 * leatherHeight(vec3(p.xz, 0.), 6.) + .0012 * noise(vec3(p.xz * 19., 3.));
  if (id == 1) { vec2 g = side(p) ? p.zx : p.xz; return .003 * noise(vec3(g.x * 1.6, g.y * 30., 2.)); }
  return .0006 * noise(p * 40.);
}
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  if (P[0] > .5) { m = plain(vec3(.5), .6); m.spec = .25; return; }
  if (id == 1) {
    bool s = side(p); vec3 q = s ? vec3(p.z, p.y, p.x) : p; q += vec3(0., 0., s ? sign(p.x) * 31. : sign(p.z) * 13.);
    m = walnut(q * vec3(.8, 1.5, 1.5), .35); m.col *= .58 * (1. - .6 * cavity(p, n, .12)); m.coatRough = .22; return; // oiled, satin
  }
  if (id == 2) { m = brass(p); m.rough = .4; return; }
  if (id == 3) { m = plain(hex(0x9A7745) * (.75 + .25 * noise(p * 23.)), .7); m.spec = .3; return; }
  float grain = leatherHeight(vec3(p.xz, 0.), 6.), wear = fbm(vec3(p.xz * .13, 5.), 4);
  m = plain(hex(0x36200F) * (.8 + .2 * grain) * (1. + .22 * wear), clamp(.5 + .1 * wear + .1 * (1. - grain), .2, 1.));
}`,
  defaults: {
    bounds: { min: [-OUTER[0] / 2 - 0.05, -0.02, -OUTER[1] / 2 - 0.05], max: [OUTER[0] / 2 + 0.05, 1.64, OUTER[1] / 2 + 0.05] },
    camera: { ...above, ortho: OUTER[1] }, bake: 0, eps: 0.0012,
    lights: [
      { at: [-62, 82, -58], size: [46, 46], color: [1, 0.9, 0.77], power: 15 },
      { at: [-20, 90, -24], size: [64, 48], color: [1, 0.92, 0.82], power: 3 }, // the soft sheen on the far left of the leather
      { at: [90, 44, 24], size: [26, 60], color: [0.74, 0.85, 1], power: 3 },
    ],
    env: [[0.26, 0.24, 0.22], [0.2, 0.17, 0.14], [0.03, 0.02, 0.015]],
    bounces: 4, spp: 120, clean: 1, cleanPower: 0.2, film: { exposure: 1.25, contrast: 0.1 },
  },
  images: [
    { name: 'tray', file: 'img/clicker/tepsi.webp', w: 1520, h: Math.round((1520 * OUTER[1]) / OUTER[0]), quality: 0.8 },
    { name: 'dent', file: 'img/clicker/iz.webp', w: 128, h: 128, P: [1], opaque: true, bounds: { min: [-1.8, -0.35, -1.8], max: [1.8, 0.1, 1.8] }, camera: { ...above, ortho: 3.4 }, film: { exposure: 0.93, contrast: 0 }, spp: 400,
      lights: [{ at: [-70, 46, -62], size: [40, 40], color: [1, 1, 1], power: 16 }], env: [[0.2, 0.2, 0.2], [0.2, 0.2, 0.2], [0, 0, 0]] },
  ],
};
