// The owner's signature cast in gold, for the site's entrance (js/ui/intro.js).
// The outline is the one traced from the photographed ink; 100 of its units = 1 here.
import { SIGNATURE } from '../../../js/ui/signature.js';

const [W, H] = SIGNATURE.box;

export default {
  shapes: { ink: { box: [0, 0, W, W], d: [{ d: SIGNATURE.outline, rule: 'evenodd' }] } },
  shapeSize: 2048,
  glsl: `
float ink(vec2 q) { return sh(SH_ink, q * 100. + vec2(${(W / 2).toFixed(1)}, ${(H / 2).toFixed(1)})) / 100.; }
// A poured line: round across, highest in the middle of the stroke.
vec2 map(vec3 p) { float d = ink(p.xz), t = clamp(-d / .15, 0., 1.), h = .115 * sqrt(t * (2. - t)); return vec2(max(d * .9, (abs(p.y) - h) * .55), 1.); }
float relief(int id, vec3 p) { return .011 * fbm(p * 1.6, 2) + .0022 * fbm(p * 8., 3); }
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  m = gold(p); m.col = vec3(.93, .64, .23); m.rough = clamp(.17 + .08 * fbm(p * 2.3, 3), .1, 1.);
}`,
  defaults: {
    bounds: { min: [-W / 200 - 0.05, -0.12, -H / 200 - 0.05], max: [W / 200 + 0.05, 0.14, H / 200 + 0.05] }, bake: 0, safe: 0.7, eps: 0.009, bounces: 5, spp: 160,
    camera: { eye: [0, 20, 0.01], at: [0, 0, 0], up: [0, 0, -1], ortho: H / 100 },
    lights: [
      { at: [-5, 10, -5], look: [-2, 0, 0], size: [9, 3.4], color: [1, 0.93, 0.82], power: 13 },
      { at: [6, 11, 1.5], look: [5, 0, 1], size: [2.2, 5], color: [1, 0.95, 0.88], power: 9 },
      { at: [13, 4, 7], look: [0, 0, 0], size: [3, 9], color: [0.8, 0.87, 1], power: 4 },
    ],
    env: [[0.36, 0.3, 0.23], [0.26, 0.21, 0.155], [0.03, 0.025, 0.02]],
  },
  images: [{ name: 'signature', file: 'img/signature.webp', w: 1520, h: Math.round(1520 * H / W), quality: 0.8 }],
};
