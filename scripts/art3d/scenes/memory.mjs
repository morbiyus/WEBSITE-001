// The pictures of Yaddaş (js/games/memory.js): the back and the face of a card
// (memory-card.mjs) seen from straight above, its shadow lying flat and lifted,
// the wax seal that closes a found pair, and the walnut board the cards lie on.
// All share one light: a large warm softbox high on the upper left, a weak cool
// one on the right, and a dim room. The objects printed on the faces are in
// memory-items.mjs.
import { CARD, cardShapes } from './memory-card.mjs';
import { veneerGlsl } from './chess-set.mjs';

const PX = 100 / 6.6;      // CSS pixels per cm: a card is 100 px wide on a laptop
const BOARD = [31.7, 40.6]; // the board under the 4 x 4 cards, cm (480 x 615 px)
const top = (h, at = [0, 0]) => ({ eye: [at[0], 6, at[1]], at: [at[0], 0, at[1]], up: [0, 0, -1], ortho: h });
// Seen from just under the card: only its shadow on the table is in the picture.
const under = (h) => ({ eye: [0, 0.002, 0], at: [0, -1, 0], up: [0, 0, -1], ortho: h });
const SHADOW = [10.6, 12.8]; // card and 2 cm round it

// P: 0 what (0 back, 1 face, 2 shadow, 3 seal, 4 board), 1 lift (cm)
const shadow = (file, lift) => ({
  file, w: Math.round(SHADOW[0] * PX * 1.5), h: Math.round(SHADOW[1] * PX * 1.5), P: [2, lift], spp: 400, quality: 0.8,
  camera: under(SHADOW[1]), bounds: { min: [-3.4, 0, -4.5], max: [3.4, lift + 0.05, 4.5] },
  ground: { mode: 'shadow', y: 0 }, film: { shadow: 0.85 },
});

export default {
  shapes: cardShapes,
  shapeSize: 2048,
  steps: 140,
  glsl: `${CARD}
${veneerGlsl}
/** The seal: 18 mm stamp pressed into a 23 mm puddle of wax. */
float sealTop(vec2 q, float rim) {
  float r = length(q), e = eagleAt(q * vec2(1., 1.) - vec2(0., .02), 1.12);
  float floor_ = .14 + .028 * smoothstep(.01, -.01, e) + .02 * smoothstep(.012, -.004, abs(r - .74) - .012);
  float ridge = .19 + .045 * smoothstep(.98, .83, r) * smoothstep(.8, .86, r);
  float h = mix(floor_, ridge, smoothstep(.79, .83, r));
  return h * sqrt(clamp(-rim / .16, 0., 1.)) + .01 * noise(vec3(q * 6., 2.));
}
float sealRim(vec2 q) { vec2 c = normalize(q + 1e-5); return length(q) - 1.1 - .07 * noise(vec3(c * 1.7, 4.)) - .03 * noise(vec3(c * 5., 9.)); }
float seal(vec3 p) { float rim = sealRim(p.xz); return max(max(p.y - sealTop(p.xz, rim), rim) * .55, -p.y); }

const vec2 BOARD = vec2(${(BOARD[0] / 2).toFixed(3)}, ${(BOARD[1] / 2).toFixed(3)});
float board(vec3 p) { return extrude(sdRound2(p.xz, BOARD, .9), p.y + 1., 1., .55); }

vec2 map(vec3 p) {
  int what = int(P[0] + .5);
  if (what == 3) return vec2(seal(p), 3.);
  if (what == 4) return vec2(board(p), 4.);
  return vec2(card(p - vec3(0., P[1], 0.)), 1.);
}
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  if (id == 1) { if (p.y > P[1] + THICK * .5 && n.y > .2) m = cardTop(p.xz, P[0], 3.); else m = cardEdge(p); return; }
  if (id == 3) {
    float sheen = fbm(p * 7., 3);
    m = plain(vec3(.19, .018, .016) * (1. + .12 * sheen), .3 + .08 * sheen); m.coat = .6; m.coatRough = .16; m.sss = .015; return;
  }
  // board: three planks of flat-sawn walnut under satin oil, the grain along the board; the rings arch where the cut runs out of them
  float w = BOARD.x * 2. / 3., k = floor((p.x + BOARD.x) / w), across = p.x + BOARD.x - (k + .5) * w, h = hash1(k + 4.), side = mod(k, 2.) * 2. - 1.;
  m = veneer(vec3(p.z + k * 41., p.y - 3.6 + .055 * side * p.z, across + 3.1 + 1.6 * (h - .5)), hex(0x6A452C), hex(0x2E1B10), 2.6, .8, 1.);
  m.col *= .88 + .2 * h; m.coat = .35; m.coatRough = .24 + .05 * abs(fbm(p * .7, 3));
  m.col *= 1. - .45 * smoothstep(.05, 0., w * .5 - abs(across)) * step(abs(p.x), BOARD.x - 1.); // the glue lines
}
float relief(int id, vec3 p) {
  if (id == 1 && p.y > P[1] + THICK * .5) return cardRelief(p.xz, P[0]);
  if (id == 4) return .004 * noise(vec3(p.x * 30., p.z * 1.5, 0.));
  return 0.;
}`,
  defaults: {
    lights: [
      { at: [-16, 20, -14], size: [18, 18], color: [1, 0.88, 0.72], power: 9 },
      { at: [-3, 26, -5], size: [22, 22], color: [1, 0.93, 0.84], power: 1 }, // high above: what the foil and the wax reflect
      { at: [18, 9, 3], size: [6, 14], color: [0.76, 0.86, 1], power: 2.5 },
    ],
    env: [[0.12, 0.11, 0.1], [0.06, 0.05, 0.045], [0.02, 0.018, 0.015]],
    ground: { mode: 'shadow', y: 0 }, bake: 0, bounces: 5, clean: 2, cleanPower: 0.35,
    film: { shadow: 0, exposure: 1, contrast: 0.12 },
  },
  images: [
    { file: 'img/memory/arxa.webp', w: 480, h: 640, shrink: 0.5, P: [0, 0], spp: 256, quality: 0.86, camera: top(8.8), bounds: { min: [-3.35, 0, -4.45], max: [3.35, 0.05, 4.45] } },
    { file: 'img/memory/uz.webp', w: 480, h: 640, shrink: 0.5, P: [1, 0], spp: 256, quality: 0.86, camera: top(8.8), bounds: { min: [-3.35, 0, -4.45], max: [3.35, 0.05, 4.45] } },
    shadow('img/memory/kolge.webp', 0.1), shadow('img/memory/kolge-qalxiq.webp', 0.5),
    { file: 'img/memory/mohur.webp', w: 192, h: 192, shrink: 0.5, P: [3, 0], spp: 400, quality: 0.86, camera: top(2.6), bounds: { min: [-1.25, 0, -1.25], max: [1.25, 0.26, 1.25] }, film: { shadow: 0.7 } },
    { file: 'img/memory/stol.webp', w: Math.round(BOARD[0] * PX * 2), h: Math.round(BOARD[1] * PX * 2), P: [4, 0], spp: 160, quality: 0.8, camera: top(BOARD[1]), bounds: { min: [-16, -2.1, -20.4], max: [16, 0.02, 20.4] }, bake: 96 },
  ],
};
