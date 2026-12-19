// The cover of Yaddaş (img/covers/yaddas.jpg): the game's cards (memory-card.mjs)
// on a dark polished table: a small fan of backs, and one card turned face up
// with the old brass key of its picture (memory-items.mjs) lying on it.
import { CARD, cardShapes } from './memory-card.mjs';
import { KEY } from './memory-items.mjs';
import { room, film, env } from './chess-cover.mjs';

const f = (v) => Number(v).toFixed(4);
// Cards: x, z, turn (radians), height of its underside (cm), face up, seed. The fan turns about one corner; each lies on the one before.
const FAN = [-4.3, -3.5];
const fan = [0.95, 0.66, 0.37, 0.08].map((a, i) => [FAN[0] + 3.4 * Math.sin(a), FAN[1] - 3.4 * Math.cos(a), a, i * 0.04, 0, 11 + i * 7]);
const CARDS = [...fan, [0.5, 2.2, -0.24, 0, 1, 5]];
const KEY_AT = [0.35, 0.21, 2.45, -1.06]; // x, y, z, turn: lying across the face-up card, the bow towards the camera

const eye = [2.4, 13.2, 26];

export default {
  shapes: cardShapes,
  shapeSize: 2048,
  steps: 200,
  glsl: `${CARD}
${KEY}
${room}
const int N = ${CARDS.length};
const vec4 AT[N] = vec4[](${CARDS.map(([x, z, a, y]) => `vec4(${f(x)},${f(z)},${f(a)},${f(y)})`).join(',')});
const vec2 LOOK[N] = vec2[](${CARDS.map(([, , , , face, seed]) => `vec2(${f(face)},${f(seed)})`).join(',')});
vec3 toCard(vec3 p, int i) { vec3 q = p - vec3(AT[i].x, AT[i].w, AT[i].y); q.xz *= rot(AT[i].z); return q; }
vec3 toKey(vec3 p) { vec3 q = p - vec3(${KEY_AT.slice(0, 3).map(f).join(',')}); q.xz *= rot(${f(KEY_AT[3])}); return q; }
vec2 map(vec3 p) {
  vec2 o = vec2(keyShape(toKey(p)), 1.);
  for (int i = 0; i < N; i++) o = U(o, vec2(card(toCard(p, i)), float(10 + i)));
  return o;
}
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  if (id == 0) { m = table(p); return; }
  if (id == 1) { vec3 q = toKey(p); m = brass(q * 2.); m.col *= vec3(.95, .85, .7) * (1. - .55 * cavity(p, n, .08)); m.rough += .1 * fbm(q * 3., 3) + .25 * cavity(p, n, .08); return; }
  int i = id - 10; vec3 q = toCard(p, i);
  if (q.y > THICK * .5 && n.y > .2) m = cardTop(q.xz, LOOK[i].x, LOOK[i].y); else m = cardEdge(p);
}
float relief(int id, vec3 p) {
  if (id < 10) return 0.;
  int i = id - 10; vec3 q = toCard(p, i);
  return q.y > THICK * .5 ? cardRelief(q.xz, LOOK[i].x) : 0.;
}`,
  defaults: {
    bounds: { min: [-9, -0.01, -14], max: [11, 0.5, 7.5] }, bake: 0, eps: 0.0008,
    camera: { eye, at: [0.4, 0.2, -0.9], fov: 27, aperture: 0.42, focus: Math.hypot(eye[0] - 0.4, eye[1] - 0.2, eye[2] - 2.4) },
    lights: [
      { at: [-36, 34, 12], look: [0, 0, 0], size: [32, 32], color: [1, 0.88, 0.72], power: 17 },
      { at: [36, 20, -10], look: [0, 0, 0], size: [14, 36], color: [0.76, 0.86, 1], power: 4 },
      { at: [-8, 30, -58], look: [0, 0, 0], size: [36, 12], color: [1, 0.93, 0.84], power: 2.2 }, // the sheen across the cards and their foil
    ],
    env, film, ground: { mode: 'solid', y: 0 }, opaque: true, bounces: 6, spp: 240, clean: 3, cleanPower: 0.5, clamp: 3,
  },
  images: [{ name: 'cover', file: 'img/covers/yaddas.jpg', w: 1080, h: 1440, shrink: 2 / 3, quality: 0.9 }],
};
