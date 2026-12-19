// The cover of the chess game: the white king and a black knight at the edge of
// the board the game is played on, on a dark polished table. Same models, woods
// and board as the game (chess-set.mjs), seen through a long lens.
import { shapes, glsl, boardGlsl, SQ } from './chess-set.mjs';

const sq = (file, rank) => [(file - 4.5) * SQ, (4.5 - rank) * SQ]; // a square's middle on the board
/** [kind, dark, file, rank, turn, seed]; the first two are the picture, the others stand out of focus behind. */
const PIECES = [
  [1, 0, 7, 1, 0.5, 3], [4, 1, 8, 1, 2.2, 12.4],
  [6, 0, 8, 2, 0, 21], [6, 0, 6, 2, 1, 17], [5, 1, 5, 6, 0.4, 5], [6, 1, 7, 4, 0, 8], [2, 1, 4, 8, 0, 9],
];
const TURN = 0.5;                       // how far the board is turned from the camera
const [cx, cz] = [sq(7.5, 1)[0], sq(7.5, 1)[1]]; // the middle between king and knight stands at the origin
const f = (v) => v.toFixed(4);

const eye = [0, 10.6, 38];

/** The dark room of the covers, and the walnut table under black polish that gets lost in it. */
export const room = `
vec3 dusk(vec2 uv) { return mix(hex(0x0B0806), hex(0x1C140C), exp(-dot(uv * vec2(1., .8), uv * vec2(1., .8)) * 1.6)); }
vec3 backdrop(vec3 ro, vec3 rd, vec2 uv) { return dusk(uv - vec2(0., .25)); }
Mat table(vec3 p) {
  Mat m = walnut(vec3(p.x * .8, p.z, 3.), .8); m.col *= .16; m.coatRough = .12;
  float far = smoothstep(30., 110., length(p.xz)); m.col *= 1. - far; m.spec *= 1. - far; m.coat *= 1. - far; m.emit = far * dusk(vec2(p.x * .012, 0.)); return m;
}`;
export const film = { exposure: 1, contrast: 0.18, vignette: 0.25, grain: 0.008 };
export const env = [[0.1, 0.09, 0.08], [0.05, 0.043, 0.036], [0.02, 0.016, 0.012]];

export default {
  shapes,
  shapeSize: 2048,
  steps: 260,
  glsl: `#define MANE 1.
${glsl}
${boardGlsl}
${room}
const int N = ${PIECES.length};
const vec4 STAND[N] = vec4[](${PIECES.map(([kind, , file, rank, turn]) => `vec4(${sq(file, rank).map(f).join(',')},${f(turn)},${f(kind)})`).join(',')}); // x, z, turn, kind
const vec2 LOOK[N] = vec2[](${PIECES.map(([, dark, , , , seed]) => `vec2(${f(dark)},${f(seed)})`).join(',')});                                      // dark, seed
vec3 onBoard(vec3 p) { p.xz *= rot(${f(TURN)}); return p + vec3(${f(cx)}, 0., ${f(cz)}); }
vec3 ofPiece(vec3 b, int i) { vec3 q = b - vec3(STAND[i].x, 0., STAND[i].y); q.xz *= rot(STAND[i].z); return q; }
vec2 map(vec3 p) {
  vec3 b = onBoard(p); vec2 o = vec2(board(b), 1.);
  for (int i = 0; i < N; i++) {
    vec3 q = ofPiece(b, i); float near = max(length(q.xz) - 2.1, q.y - 9.1);
    if (near > .6) { o.x = min(o.x, near); continue; }
    vec2 d = piece(int(STAND[i].w + .5), q); o = U(o, vec2(d.x, float(2 + i * 2) + d.y - 1.));
  }
  return o;
}
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  if (id == 0) { m = table(p); return; }
  vec3 b = onBoard(p);
  if (id == 1) { m = boardWood(b); return; }
  int i = (id - 2) / 2; vec3 q = ofPiece(b, i); n = smoothed(p, .008);
  if ((id & 1) == 1) m = baize(q); else { m = pieceWood(q, LOOK[i].x, LOOK[i].y); m.col *= grooves(p, n); }
}`,
  defaults: {
    bounds: { min: [-34, -2.3, -46], max: [26, 9.3, 16] }, bake: 224, eps: 0.0012, safe: 0.8,
    camera: { eye, at: [0.1, 3.5, 0], fov: 21.5, aperture: 0.6, focus: Math.hypot(eye[1] - 4, eye[2]) },
    lights: [
      { at: [-38, 34, 16], look: [0, 4, 0], size: [34, 34], color: [1, 0.88, 0.72], power: 17 },
      { at: [34, 26, -26], look: [0, 4, 0], size: [16, 40], color: [0.76, 0.86, 1], power: 9 },
      { at: [16, 34, -52], look: [0, 4, 0], size: [46, 12], color: [1, 0.93, 0.84], power: 6 },
      { at: [10, 30, 46], look: [0, 3, 0], size: [44, 10], color: [1, 0.92, 0.82], power: 4 }, // only a sheen that draws the ebony
    ],
    env, film,
    ground: { mode: 'solid', y: -2.2 }, opaque: true, bounces: 6, spp: 240,
  },
  images: [{ name: 'cover', file: 'img/covers/sahmat.jpg', w: 1080, h: 1440, shrink: 2 / 3, quality: 0.9 }],
};
