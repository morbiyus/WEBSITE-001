// One card of Yaddaş, shared by the game's pictures (memory.mjs) and the cover
// (memory-cover.mjs): 66 x 88 mm of 0.4 mm board with a linen emboss and
// 3.2 mm corners. The back is black stock with a gold-foil lattice, two rules
// and the site's eagle in a ring; the face is ivory with one gold rule.
// Foil is pressed into the board, so it sits a little lower than the stock.
// Local axes: x across, z along the card (top of the picture at -z), y up.
import { EAGLE_PATH, EAGLE_VIEWBOX } from '../../../js/lib/dom.js';

const [, , EW, EH] = EAGLE_VIEWBOX.split(' ').map(Number);
export const cardShapes = { eagle: { box: [-40, -40, EW + 80, EH + 80], d: { d: EAGLE_PATH, rule: 'evenodd' } } };

export const CARD = `
const vec2 CARD = vec2(3.3, 4.4);
const float THICK = .04;
float card(vec3 p) { return extrude(sdRound2(p.xz, CARD, .32), p.y - THICK * .5, THICK * .5, .012); }
/** The eagle, w cm wide, centred on u. */
float eagleAt(vec2 u, float w) { float k = ${EW.toFixed(1)} / w; return sh(SH_eagle, u * k + vec2(${(EW / 2).toFixed(1)}, ${(EH / 2).toFixed(1)})) / k; }
/** Distance to the foil on the back; negative on it. */
float backFoil(vec2 u) {
  float d = abs(sdRound2(u, CARD - .3, .22)) - .03, r = length(u);
  d = min(d, abs(sdRound2(u, CARD - .45, .1)) - .013);
  d = min(d, min(abs(r - 1.34) - .034, abs(r - 1.47) - .012));
  d = min(d, eagleAt(u - vec2(0., .04), 1.84));
  float field = max(sdRound2(u, CARD - .58, .04), 1.6 - r); // the lattice stops short of the rules and the ring
  vec2 g = vec2(u.x + u.y, u.x - u.y) * .7071 / .36, c = abs(fract(g + .5) - .5) * .36, e = (fract(g) - .5) * .36;
  float lattice = min(min(c.x, c.y) - .0065, length(e) - .022);
  return min(d, max(lattice, field));
}
float faceFoil(vec2 u) { return min(abs(sdRound2(u, CARD - .3, .22)) - .024, abs(sdRound2(u, CARD - .42, .12)) - .01); }
/** Linen emboss: fine uneven lines both ways. */
float linen(vec2 u) { return .5 * noise(vec3(u.x * 3., u.y * 30., 1.)) + .5 * noise(vec3(u.x * 30., u.y * 3., 7.)); }
Mat foil(vec3 p) { Mat m = worn(p * 3., vec3(.86, .6, .24), .26); m.rough += .08 * noise(p * 90.); return m; }
/** The top of a card; face = 1 ivory, 0 black. u: on the card. */
Mat cardTop(vec2 u, float face, float seed) {
  float n = fbm(vec3(u * 1.3, seed), 3), fleck = noise(vec3(u * 40., seed));
  if (face > .5) {
    if (faceFoil(u) < 0.) return foil(vec3(u, seed));
    Mat m = plain(vec3(.87, .79, .62) * (1. + .025 * n + .02 * fleck), .62); m.spec = .4; return m;
  }
  if (backFoil(u) < 0.) return foil(vec3(u, seed));
  Mat m = plain(vec3(.009, .008, .0075) * (1. + .15 * n), .48 + .05 * fleck); m.spec = .4; return m;
}
/** Height of the top: linen, and the foil a little lower. */
float cardRelief(vec2 u, float face) {
  float f = face > .5 ? faceFoil(u) : backFoil(u);
  return .0012 * linen(u) - .0025 * smoothstep(.004, -.004, f);
}
Mat cardEdge(vec3 p) { Mat m = plain(vec3(.42, .40, .37), .7); return m; }
`;
