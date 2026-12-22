// The pieces of Dəniz döyüşü from straight above (js/games/table/sea-board.js):
// the sea with its engraved brass grid in a walnut frame, the four ships lying
// and standing (both, because the light must not turn with the ship), and the
// two pegs. Units are cm; a square is 2 cm. P[0]: 0 the sea, 1 a ship, 2 a peg.
import { SHIPS, WATER } from './sea-ships.mjs';

const CELL = 2;
const HALF = 5 * CELL;           // half the sea
const RIM = 0.9 * CELL;          // the frame; css/style.css has the same shares
const PX = 48;                   // pixels per cm of a ship: 96 to a square
const PAD = 0.5;                 // a quarter of a square of room for the shadow on each side
const above = { eye: [0, 40, 0], at: [0, 0, 0], up: [0, 0, -1] };
const FAR = 1000;                // the sea is lit by the same lamps, moved far away: even light

const ships = [1, 2, 3, 4].flatMap((len) => [false, true].map((v) => {
  const long = len + 0.3;
  const [x, z] = v ? [0.9, long] : [long, 0.9];
  const [w, h] = v ? [CELL + 2 * PAD, len * CELL + 2 * PAD] : [len * CELL + 2 * PAD, CELL + 2 * PAD];
  return {
    name: `gemi-${len}${v ? '-dik' : ''}`, file: `img/deniz/gemi-${len}${v ? '-dik' : ''}.webp`, w: w * PX, h: h * PX, P: [1, len, v ? 1 : 0],
    bounds: { min: [-x, -0.31, -z], max: [x, 2.4, z] }, camera: { ...above, ortho: h }, quality: 0.88,
  };
}));

export default {
  steps: 170,
  glsl: `${SHIPS}${WATER}
vec3 toShip(vec3 p) { return P[2] > .5 ? vec3(-p.z, p.y, p.x) : p; }
vec2 map(vec3 p) {
  if (P[0] > 1.5) { // a peg: a turned head on a collar
    float d = sdEllipsoid(p - vec3(0., .42, 0.), vec3(.4, .3, .4)); d = smin(d, max(length(p.xz) - .47, abs(p.y - .16) - .07) - .02, .06); return vec2(d, 11.);
  }
  if (P[0] > .5) return ship(toShip(p), int(P[1] + .5));
  float d = sdRound2(p.xz, vec2(${(HALF + RIM).toFixed(2)}), .3), w = -d - ${(RIM / 2).toFixed(3)};   // w: across the strip, 0 in its middle
  float q = sdRound2(vec2(w, p.y - .45), vec2(${(RIM / 2).toFixed(3)}, .55), .16);
  float gap = abs(abs(p.x) - abs(p.z)) - .004; q = smax(q, .02 - gap * 1.4, .02);                // the mitre
  return U(vec2(q, 8.), vec2(max(abs(w - ${(RIM / 2 - 0.16).toFixed(3)}) - .05, abs(p.y - .92) - .11), 4.));
}
/** 1 on a line of the grid. */
float grid(vec2 q) { vec2 g = abs(fract(q / 2. + .5) - .5) * 2.; return 1. - smoothstep(.014, .03, min(g.x, g.y)); }
float relief(int id, vec3 p) {
  if (id == 0) return swell(p.xz) * (1. - grid(p.xz)) * .8;
  if (id == 8) { bool side = abs(p.x) > abs(p.z); vec2 g = side ? p.zx : p.xz; return .003 * noise(vec3(g.x * 1.6, g.y * 30., 2.)); }
  return 0.;
}
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  if (id == 0) { m = water(p); if (grid(p.xz) > .5) { m = brass(p); m.col *= vec3(.62, .6, .56); m.rough = .42; } return; }
  if (id == 8) {
    bool side = abs(p.x) > abs(p.z); vec3 q = side ? vec3(p.z, p.y, p.x) : p; q += vec3(0., 0., side ? sign(p.x) * 31. : sign(p.z) * 13.);
    m = walnut(q * vec3(.8, 1.5, 1.5), .5); m.col *= .72; m.col *= 1. - .6 * cavity(p, n, .12); return;
  }
  if (id == 11) { if (P[1] < .5) { m = ivory(p); return; } m = plain(hex(0xB3201A), .3); m.coat = .9; m.coatRough = .1; return; }
  if (P[0] < .5) { m = brass(p); m.rough = .34; return; }
  shipSurface(toShip(p), id, int(P[1] + .5), n, m);
}`,
  defaults: {
    camera: above, opaque: false, safe: 0.7,
    lights: [
      { at: [-26, 42, -22], size: [22, 22], color: [1, 0.92, 0.82], power: 17 },
      { at: [32, 24, 10], size: [12, 24], color: [0.72, 0.84, 1], power: 4 },
    ],
    env: [[0.34, 0.35, 0.38], [0.4, 0.38, 0.35], [0.05, 0.06, 0.08]],
    ground: { mode: 'shadow', y: 0, color: [0.01, 0.05, 0.08] },
    bounces: 4, spp: 150, clean: 2, cleanPower: 0.35, film: { exposure: 1.3, shadow: 0.85, shadowCol: [0, 0.02, 0.04] },
  },
  images: [
    { name: 'lovhe', file: 'img/deniz/lovhe.webp', w: 1000, h: 1000, P: [0], opaque: true, ground: { mode: 'solid', y: 0 }, bake: 0, spp: 90, quality: 0.82,
      bounds: { min: [-HALF - RIM - 0.01, -0.12, -HALF - RIM - 0.01], max: [HALF + RIM + 0.01, 1.05, HALF + RIM + 0.01] }, camera: { ...above, eye: [0, FAR, 0], ortho: 2 * (HALF + RIM) },
      lights: [{ at: [-26 * 14, 42 * 14, -22 * 14], size: [22 * 14, 22 * 14], color: [1, 0.92, 0.82], power: 17 }, { at: [32 * 14, 24 * 14, 10 * 14], size: [12 * 14, 24 * 14], color: [0.72, 0.84, 1], power: 4 }] },
    ...ships,
    ...[['bos', 0], ['vurdu', 1]].map(([name, red]) => ({
      name, file: `img/deniz/${name}.webp`, w: 96, h: 96, P: [2, red], bounds: { min: [-0.5, -0.01, -0.5], max: [0.5, 0.75, 0.5] }, camera: { ...above, ortho: 2 }, spp: 260, quality: 0.9,
    })),
  ],
};
