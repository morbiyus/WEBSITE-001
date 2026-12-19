// Chess pieces as the game shows them: one picture per piece and colour, all
// from the same camera, standing on the same spot of the same sized picture,
// with their shadows on their own (so a lifted piece leaves its shadow behind).
// Also the brass and lacquer marks that lie on the squares.
import { shapes, glsl, lampsAt, env, film, gameCamera, ELEVATION, SQ } from './chess-set.mjs';

const KINDS = { k: 1, q: 2, b: 3, n: 4, r: 5, p: 6 };
const YAW = { k: 0.12, q: 0.2, b: -0.5, n: 2.75, r: 0, p: 0 };
const TWINS = ['b', 'n', 'r', 'p']; // two looks: another cut of wood, turned a little
const TILT = Math.sin((ELEVATION * Math.PI) / 180);

const looks = Object.entries(KINDS).flatMap(([id, kind]) => (TWINS.includes(id) ? [1, 2] : [1]).map((look) => ({ id, kind, look })));
const mark = (name, kind) => ({
  name, file: `img/chess/${name}.webp`, P: [kind], w: 400, h: Math.round(400 * TILT), spp: 300,
  camera: gameCamera(SQ * TILT, (SQ * TILT) / 2), film: { shadow: 0.9, shadowCol: [0.05, 0.03, 0.01] },
});

export default {
  shapes,
  steps: 220,
  glsl: `${glsl}
vec2 marks(int kind, vec3 p) {
  float r = length(p.xz);
  if (kind == 7) return vec2(smax(sdSphere(p + vec3(0., 1.72, 0.), 1.98), r - .82, .06), 3.);                                           // a brass stud: you may go here
  if (kind == 8) return vec2(length(max(abs(vec2(r - 2.4, p.y)) - vec2(.16, .04), 0.)) - .05, 3.);                                     // a brass ring: you may take this
  if (kind == 9) return vec2(extrude(abs(sdBox2(p.xz, vec2(2.5))) - .13, p.y, .07, .04), 3.);                                          // a brass fillet: the chosen square
  return U(vec2(length(max(abs(vec2(r - 2.5, p.y)) - vec2(.07, .03), 0.)) - .05, 3.), vec2(sdCyl(p, .04, 2.46, .02), 4.));             // a red lacquer disc: check
}
vec2 map(vec3 p) { int kind = int(P[0] + .5); if (kind > 6) return marks(kind, p); p.y -= P[4]; p.xz *= rot(P[2]); return piece(kind, p); }
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  if (id == 3) { m = brass(p + 4.); m.rough += .06; return; }
  if (id == 4) { m = plain(hex(0x6E1410) * (1. + .12 * fbm(p * 1.3, 3)), .5); m.coat = .6; m.coatRough = .2; return; }
  n = smoothed(p, .012); vec3 q = p; q.xz *= rot(P[2]);
  if (id == 2) m = baize(q); else { m = pieceWood(q, P[1], P[3]); m.col *= grooves(p, n); }
}`,
  defaults: {
    bounds: { min: [-2.7, -0.02, -2.7], max: [2.7, 8.9, 2.7] }, bake: 176, eps: 0.0006, safe: 0.8, spp: 240, bounces: 6,
    camera: gameCamera(7.6, 1.9), lights: lampsAt(3), env, film: { ...film, shadow: 0 }, ground: { mode: 'shadow', y: 0, color: [0.3, 0.2, 0.12] },
    w: 320, h: 486, shrink: 0.5,
  },
  images: [
    ...looks.flatMap(({ id, kind, look }) => ['w', 'b'].map((color, dark) => ({
      name: `${color}${id}${look}`, file: `img/chess/${color}${id}${look}.webp`, P: [kind, dark, YAW[id] - (look - 1) * 0.28, kind + dark * 9 + look * 4],
    }))),
    // The shadow alone, flat as it lies on the board: a camera slid in between the board and the
    // raised piece, looking straight down. The page presses it to the angle of the board.
    // 19 x 17 cm, so that nothing is left of it at the edges; the piece stands 7 cm from the left and 6 cm from the top.
    ...Object.entries(KINDS).map(([id, kind]) => ({
      name: `s${id}`, file: `img/chess/s${id}.webp`, P: [kind, 0, YAW[id], 0, 0.012], w: 152, h: 136, shrink: 1, spp: 600, quality: 0.8,
      camera: { ortho: 17, up: [0, 0, -1], eye: [2.5, 0.004, 2.5], at: [2.5, -1, 2.5] }, film: { shadow: 0.72, shadowCol: [0.06, 0.035, 0.015] },
      lights: lampsAt(3).slice(0, 1), // the weak lamps only throw long faint shadows over other squares
    })),
    mark('get', 7), mark('vur', 8), mark('sec', 9), mark('sah', 10),
  ],
};
