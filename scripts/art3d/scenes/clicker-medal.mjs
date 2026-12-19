// The struck gold medal of Klikləyici, shared by the pictures of the game
// (clicker.mjs) and the cover (clicker-cover.mjs): 60 mm across, 4 mm thick.
// On a matte field stands the eagle's head with its plumage, on the head the
// polished lines of the site's drawing; round them beads, a polished rim and a
// reeded edge. Both sides carry the eagle, so a turning medal never shows it
// mirrored or upside down.
// Local axes: it lies flat, y up through its middle, the top of the head to -z.
import { EAGLE_PATH, EAGLE_VIEWBOX } from '../../../js/lib/dom.js';

const [, , W, H] = EAGLE_VIEWBOX.split(' ').map(Number);
const SCALE = 296; // units of the drawing in 1 cm
// The outline of the whole head; its edge runs under the lines of EAGLE_PATH.
const HEAD = 'M14 494C96 300 250 40 690 22C850 26 950 70 1040 138C1150 165 1206 262 1204 340L1180 386L1162 350C1100 330 1040 330 980 332C880 350 800 420 752 500C722 560 735 640 766 740C792 830 755 925 660 995L592 1040L630 940C640 850 520 760 488 640C478 590 480 540 490 484C400 560 346 660 342 800L354 955C290 900 232 800 200 700L156 850C118 780 116 680 134 580L60 668C58 580 76 500 106 448Z';
const box = [-40, -40, W + 80, H + 80];
const at = (x, y) => `vec2(${((x - W / 2 - 22) / SCALE).toFixed(4)}, ${((y - H / 2 + 4) / SCALE).toFixed(4)})`;

export const medalShapes = { eagle: { box, d: { d: EAGLE_PATH, rule: 'evenodd' } }, head: { box, d: HEAD } };

export const MEDAL = `
const float MEDAL_R = 3., FIELD_Y = .15;
/** The same drawing on both sides, upright after the medal turns over its x axis. */
vec2 medalUV(vec3 p) { return vec2(p.x, p.y < 0. ? -p.z : p.z); }
float drawn(int shape, vec2 q) { return -sh(shape, q * ${SCALE}. + vec2(${(W / 2 + 22).toFixed(1)}, ${(H / 2 - 4).toFixed(1)})) / ${SCALE}.; }
float dome(float t) { t = clamp(t, 0., 1.); return t * (2. - t); }
/** Plumage: rounded feathers in rows, pointing away from the beak, each lying over the next. */
float feathers(vec2 q) {
  vec2 c = q - ${at(930, 215)}; float ro = length(c) / .2, a = atan(c.y, -c.x) / (2. * PI), row = floor(ro);
  for (int i = 1; i >= 0; i--) {
    float k = row - float(i), n = max(6., floor(k * .2 * 2. * PI / .19)), g = fract(a * n + .5 * mod(k, 2.) + .37 * hash1(k)) - .5, t = ro - k, tip = 1.55 - 2.6 * g * g;
    if (i == 0 || t < tip) return (.011 + .009 * t - .045 * g * g - .006 * smoothstep(.07, .0, abs(g))) * smoothstep(0., .12, i == 0 ? 1. : tip - t);
  }
  return 0.;
}
/** How far the design stands above the field at q: x all of it, y only the polished parts. */
vec2 struck(vec2 q) {
  float r = length(q), up = 0., high = smoothstep(.185, .10, abs(r - 2.85));
  if (r < 2.5) {
    float d = drawn(SH_head, q), e = drawn(SH_eagle, q), line = dome(e / .07);
    if (d > 0.) up = .055 * dome(d / .13) + .07 * exp(-dot(q - vec2(.1, -.35), q - vec2(.1, -.35)) * .42) * dome(d / .5) + feathers(q) * smoothstep(.1, .25, d) * (1. - line);
    up += .06 * line; return vec2(up, line);
  }
  if (r < 2.67) { float k = 84. / (2. * PI), a = (fract(atan(q.y, q.x) * k) - .5) / k * 2.585; up = .9 * sqrt(max(0., .0036 - a * a - (r - 2.585) * (r - 2.585))); }
  return vec2(max(up, .075 * high), max(high, up * 16.));
}
float medal(vec3 p) {
  float r = length(p.xz), y = abs(p.y), far = max(r - MEDAL_R, y - .36); if (far > .25) return far;
  float reed = .5 + .5 * cos(atan(p.z, p.x) * 132.);
  float side = r - MEDAL_R + .028 * reed * smoothstep(.215, .15, y), top = (y - FIELD_Y - struck(medalUV(p)).x) * .62;
  return smax(top, side, .05);
}
float medalRelief(vec3 p) { // the sand-blasted field, and the fine scratches of handling on what stands above it
  float up = smoothstep(.02, .06, abs(p.y) - FIELD_Y);
  return mix(.0005 * noise(p * 64.) + .0006 * noise(p * 37.), .0006 * noise(vec3(p.x * 3. + p.z * 2., p.y, p.z * 34. - p.x * 31.)) + .006 * fbm(p * .8, 2), up);
}
/** p in the medal's own axes; hollow: cavity() at the point, taken in the scene's axes. */
Mat medalGold(vec3 p, float hollow, float seed) {
  vec2 q = medalUV(p); float r = length(q), y = abs(p.y), rub = fbm(vec3(q * 1.3, seed), 4), head = r < 2.5 ? smoothstep(0., .06, drawn(SH_head, q)) : 0.;
  float high = clamp(struck(q).y, 0., 1.), side = smoothstep(MEDAL_R - .05, MEDAL_R - .01, r) * smoothstep(.23, .19, y);
  Mat m = metalOf(mix(vec3(.26, .155, .048), vec3(.50, .31, .095), head), mix(.5, .36, head) + .05 * rub);
  m.col = mix(m.col, vec3(.97, .66, .225), high); m.rough = mix(m.rough, .17 + .05 * rub, high);
  m.col *= 1. - .75 * clamp(hollow * 1.6 - .6, 0., 1.) * (1. - side); // dark finish left in the hollows
  if (side > 0.) { float reed = .5 + .5 * cos(atan(p.z, p.x) * 132.); m.col = mix(m.col, vec3(.9, .6, .22) * (1. - .7 * reed), side); m.rough = mix(m.rough, .28, side); }
  m.rough = clamp(m.rough, .1, 1.); return m;
}`;
