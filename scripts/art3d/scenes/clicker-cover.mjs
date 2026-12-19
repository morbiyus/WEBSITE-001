// The cover of Klikləyici (img/covers/klikleyici.jpg): the struck gold medal of
// the game stands in the slot of a small walnut stand, leaning back a little,
// on the dark polished table of the cover series (chess-cover.mjs).
import { MEDAL, medalShapes } from './clicker-medal.mjs';
import { room, film, env } from './chess-cover.mjs';

const LEAN = 8 * Math.PI / 180;
const BLOCK = [4.3, 0.8, 1.35]; // half sizes of the stand, cm
const SLOT = 0.55;              // how deep the medal sits in it
const eye = [-5.5, 11.5, 29];
const LYING = [3.9, 4.6, 0.7]; // the second medal, flat on the table: x, z, turn
const f = (v) => v.toFixed(4);

export default {
  shapes: medalShapes, shapeSize: 2048,
  steps: 200,
  glsl: `${MEDAL}
${room}
const vec3 UP = vec3(0., ${f(Math.cos(LEAN))}, ${f(-Math.sin(LEAN))}), FACE = vec3(0., ${f(Math.sin(LEAN))}, ${f(Math.cos(LEAN))});
const vec3 FOOT = vec3(0., ${f(2 * BLOCK[1] - SLOT)}, 0.); // where the medal touches the floor of the slot
/** Into the medal's own axes: it lies in x, z with the obverse to +y and the top of the head to -z. */
vec3 ofMedal(vec3 p) { vec3 q = p - FOOT - UP * MEDAL_R; return vec3(q.x, dot(q, FACE), -dot(q, UP)); }
float stand(vec3 p) {
  float d = sdRound(p - vec3(0., ${f(BLOCK[1])}, 0.), vec3(${BLOCK.map(f).join(', ')}), .22);
  vec3 s = vec3(p.x, dot(p - FOOT, FACE), dot(p - FOOT, UP)); // across the slot, out of it
  return smax(d, -sdRound(s - vec3(0., 0., 1.), vec3(2.45, .25, 1.), .08), .03);
}
vec3 ofLying(vec3 p) { vec3 q = p - vec3(${f(LYING[0])}, .226, ${f(LYING[1])}); q.xz *= rot(${f(LYING[2])}); return q; }
vec2 map(vec3 p) { return U(U(vec2(stand(p), 1.), vec2(medal(ofMedal(p)), 2.)), vec2(medal(ofLying(p)), 3.)); }
float relief(int id, vec3 p) { return id == 3 ? medalRelief(ofLying(p)) : id == 2 ? medalRelief(ofMedal(p)) : id == 1 ? .0015 * noise(vec3(p.x * 2., p.y * 40., p.z * 40.)) : 0.; }
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  if (id == 0) { m = table(p); return; }
  if (id == 1) { m = walnut(vec3(p.x * .9 + 6., p.y * 1.3, p.z * 1.3), .6); m.col *= .62 * (1. - .5 * cavity(p, n, .1)); return; }
  float hollow = cavity(p, n, .05);
  if (id == 2) m = medalGold(ofMedal(p), hollow, 2.); else m = medalGold(ofLying(p), hollow, 5.);
}`,
  defaults: {
    bounds: { min: [-4.4, -0.01, -1.5], max: [7, 7.7, 7.7] }, bake: 320, eps: 0.0006,
    camera: { eye, at: [0.6, 3.1, 0.6], fov: 25, aperture: 0.22, focus: Math.hypot(eye[0], eye[1] - 4, eye[2] - 0.6) },
    lights: [
      { at: [-30, 34, 22], look: [0, 3, 0], size: [26, 26], color: [1, 0.88, 0.72], power: 16 },
      { at: [32, 16, 2], look: [0, 3, 0], size: [10, 24], color: [0.76, 0.86, 1], power: 5 },
      { at: [6, 26, 52], look: [0, 4, 0], size: [46, 18], color: [1, 0.92, 0.8], power: 2.2 }, // in front, high: what the polished gold mirrors
    ],
    env, film,
    ground: { mode: 'solid', y: 0 }, opaque: true, bounces: 6, spp: 300, clean: 2, cleanPower: 0.35,
  },
  images: [{ name: 'cover', file: 'img/covers/klikleyici.jpg', w: 960, h: 1280, shrink: 0.75, quality: 0.86 }],
};
