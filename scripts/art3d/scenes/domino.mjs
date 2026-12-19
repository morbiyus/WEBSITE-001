// The domino board (js/games/table/domino-board.js): every tile standing and
// lying, the back, the shadows, the brass frame that marks a place.
// Seen from above, a little from the player's side, so a tile shows its thickness.
import { EAGLE_PATH, EAGLE_VIEWBOX } from '../../../js/lib/dom.js';
import { TILE } from './domino-tile.mjs';

const TILT = 13 * Math.PI / 180;
const from = (y) => ({ eye: [0, y + 20 * Math.cos(TILT), 20 * Math.sin(TILT)], at: [0, y, 0], up: [0, 0, -1] });
const PER_CM = 40; // pixels: a tile in the hand is 48 x 96 on the page, twice that on a sharp screen
const [, , EW, EH] = EAGLE_VIEWBOX.split(' ').map(Number);

// P: 0 what (0 tile, 1 back), 1 a, 2 b, 3 lying, 4 grain, 5 lift
const sheet = (file, lying, w, h) => ({
  file, w, h, frames: 49, cols: 7, spp: 300, quality: 0.84,
  camera: { ...from(0.94), ortho: h / PER_CM },
  bounds: lying ? { min: [-2.55, -0.02, -1.3], max: [2.55, 1.1, 1.3] } : { min: [-1.3, -0.02, -2.55], max: [1.3, 1.1, 2.55] },
  frame: (i) => { const a = Math.floor(i / 7); const b = i % 7; return { P: [0, a, b, lying, Math.min(a, b) * 7 + Math.max(a, b)] }; },
});
const shadow = (file, lying, lift) => ({
  file, w: lying ? 180 : 110, h: lying ? 110 : 180, P: [0, 0, 0, lying, 0, lift], spp: 500, quality: 0.8,
  camera: { eye: [0, lift * 0.5, 0], at: [0, -1, 0], up: [0, 0, -1], ortho: (lying ? 110 : 180) / 20 },
  bounds: { min: [-2.6, 0, -2.6], max: [2.6, lift + 1.1, 2.6] }, film: { shadow: 1 },
});

export default {
  shapes: { eagle: { box: [-40, -40, EW + 80, EH + 80], d: { d: EAGLE_PATH, rule: 'evenodd' } } },
  steps: 120,
  glsl: `${TILE}
vec3 toTile(vec3 p) { p.y -= P[5]; return P[3] > .5 ? p : vec3(p.z, p.y, -p.x); }
float eagleAt(vec3 p) { vec2 q = P[3] > .5 ? p.xz : vec2(-p.z, p.x); return sh(SH_eagle, q * 690. + vec2(${(EW / 2).toFixed(1)}, ${(EH / 2).toFixed(1)})) / 690.; }
/** The cut and gilded drawing on the back: the eagle and a fine line round the edge. */
float gilt(vec3 p) { return min(eagleAt(p), abs(sdRound2(p.xz, TILE_HALF.xz - .19, .13)) - .02); }
vec2 map(vec3 p) {
  vec3 q = toTile(p);
  if (P[0] < .5) return tileFace(q, int(P[1]), int(P[2]));
  float d = extrude(sdRound2(q.xz, TILE_HALF.xz, .27), q.y - .5, .5, .13); if (d > .2 || q.y < .6) return vec2(d, 1.);
  return vec2(smax(d, -max(gilt(q), .94 - q.y), .02), 1.);
}
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  vec3 q = toTile(p);
  if (P[0] < .5) { tileSurface(q, id, int(P[1]), int(P[2]), P[4], m); return; }
  m = lacquer(q); if (q.y > .8 && gilt(q) < .006) { m = gold(q * 2.); m.col *= vec3(1., .9, .72); m.rough += .1; }
}`,
  defaults: {
    lights: [
      { at: [-13, 21, -11], size: [13, 13], color: [1, 0.92, 0.82], power: 14 },
      { at: [16, 12, 5], size: [6, 12], color: [0.72, 0.84, 1], power: 3 },
    ],
    env: [[0.3, 0.3, 0.32], [0.62, 0.54, 0.45], [0.05, 0.06, 0.05]],
    ground: { mode: 'shadow', y: 0, color: [0.09, 0.08, 0.05] },
    bounces: 6, clean: 2, cleanPower: 0.35, film: { shadow: 0, exposure: 1.36, saturation: 1.12 },
  },
  images: [
    sheet('img/domino/dik.webp', 0, 108, 216),
    sheet('img/domino/yatiq.webp', 1, 208, 118),
    { ...sheet('img/domino/arxa.webp', 0, 108, 216), frames: 1, cols: 1, frame: undefined, P: [1], quality: 0.9 },
    shadow('img/domino/kolge-dik.webp', 0, 0.03), shadow('img/domino/kolge-yatiq.webp', 1, 0.03),
    // For looking closely while shaping: not used by the site.
    { file: 'look-tile.png', w: 900, h: 520, P: [0, 5, 6, 1, 2], spp: 160, camera: { ...from(0.9), ortho: 3.1 }, bounds: { min: [-2.55, -0.02, -1.3], max: [2.55, 1.1, 1.3] }, film: { shadow: 1 } },
    { file: 'look-back.png', w: 440, h: 820, P: [1], spp: 160, camera: { ...from(0.9), ortho: 5.8 }, bounds: { min: [-1.3, -0.02, -2.55], max: [1.3, 1.1, 2.55] }, film: { shadow: 1 } },
  ],
};
