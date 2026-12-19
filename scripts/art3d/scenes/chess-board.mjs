// The empty chessboard as the game shows it, from the same camera as the pieces.
import { glsl, shapes, boardGlsl, lampsAt, env, film, gameCamera, ELEVATION, HALF, THICK } from './chess-set.mjs';

const e = (ELEVATION * Math.PI) / 180;
const front = HALF * Math.sin(e) + THICK * Math.cos(e); // from the middle of the board down to its lower front edge
const tall = HALF * Math.sin(e) + front;

export default {
  shapes: { cross: shapes.cross },
  glsl: `${boardGlsl}
vec2 map(vec3 p) { return vec2(board(p), 1.); }
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) { m = boardWood(p); }`,
  defaults: {
    bounds: { min: [-HALF - 0.1, -THICK - 0.1, -HALF - 0.1], max: [HALF + 0.1, 0.1, HALF + 0.1] },
    camera: gameCamera(tall, front), env, film, spp: 200, bounces: 4,
    // The fourth lamp is only seen as a soft sheen on the lacquer, over the far left of the board.
    lights: [...lampsAt(3), { at: [-16, 120, -112], look: [-16, 0, -22], size: [44, 36], color: [1, 0.94, 0.86], power: 2.6 }],
  },
  images: [
    { name: 'board', file: 'img/chess/board.webp', w: 1520, h: Math.round((1520 * tall) / (2 * HALF)), quality: 0.86 },
  ],
};
