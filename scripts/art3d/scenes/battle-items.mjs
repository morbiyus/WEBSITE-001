// Turntables for the PUBG Mobile pages: each sheet holds one full turn of an object,
// the page shows one frame and changes it while the visitor drags.
import { readFileSync } from 'node:fs';
import { crate, helmet, join, pan, rifle } from '../parts/battle.mjs';
import { soldier } from '../parts/soldier.mjs';

const eagle = readFileSync(new URL('../../../js/lib/dom.js', import.meta.url), 'utf8').match(/EAGLE_PATH = '([^']+)'/)[1];
const parts = join(rifle, helmet, pan, crate(eagle, [0, 0, 1216, 1059]), soldier);

/** The camera and the lamps walk round together, so the object seems to turn under still lamps. */
function turntable({ name, kind, w, h, frames, cols, centre, distance, lift, fov, start, reach, power = 1, quality = 0.7, ...rest }) {
  const spin = (p, a) => [centre[0] + p[0] * Math.cos(a) + p[2] * Math.sin(a), centre[1] + p[1], centre[2] - p[0] * Math.sin(a) + p[2] * Math.cos(a)];
  const d = distance; const lamps = [
    { at: [-0.55 * d, 0.95 * d, 0.75 * d], size: [0.62 * d, 0.46 * d], color: [1, 0.94, 0.86], power: 9.5 * power },
    { at: [0.85 * d, 0.42 * d, -0.55 * d], size: [0.2 * d, 0.8 * d], color: [1, 0.78, 0.5], power: 15 * power },
    { at: [0.5 * d, 0.1 * d, 0.95 * d], size: [0.7 * d, 0.3 * d], color: [0.85, 0.9, 1], power: 1.9 * power },
  ];
  return {
    name, file: `img/pubg/${name}.webp`, w, h, frames, cols, quality, P: [kind], bounds: reach, camera: { eye: spin([0, lift, d], start), at: centre, fov },
    frame: (i, n) => { const a = start + (i / n) * Math.PI * 2; return { camera: { eye: spin([0, lift, d], a), at: centre, fov }, lights: lamps.map((l) => ({ ...l, at: spin(l.at, a), look: centre })) }; },
    ...rest,
  };
}

export default {
  ...parts, shapeSize: 1024, steps: 200,
  glsl: `${parts.glsl}
vec3 helmP(vec3 p) { return p - vec3(0., 9.9, 0.); }
vec2 map(vec3 p) {
  if (P[0] < .5) return rifle(p); if (P[0] < 1.5) return helmet(helmP(p)); if (P[0] < 2.5) return pan(p); if (P[0] < 3.5) return crateShell(p, 0.);
  vec2 r = soldier(p); r = U(r, rifle(toRifle(p))); return U(r, helmet(toHelmet(p)));
}
float relief(int id, vec3 p) { bool man = P[0] > 3.5; return id >= 60 ? crateRelief(id, p) : id >= 40 ? soldierRelief(id, p) : id >= 30 ? panRelief(id, p) : id >= 20 ? helmetRelief(id, man ? toHelmet(p) : helmP(p)) : rifleRelief(id, man ? toRifle(p) : p); }
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  bool man = P[0] > 3.5;
  if (id >= 60) crateSurface(id, p, p, n, m); else if (id >= 40) soldierSurface(id, p, p, n, m); else if (id >= 30) panSurface(id, p, p, n, m);
  else if (id >= 20) helmetSurface(id, man ? toHelmet(p) : helmP(p), p, n, m); else rifleSurface(id, man ? toRifle(p) : p, p, n, m);
}`,
  defaults: { spp: 64, bounces: 4, quality: 0.8, clamp: 6, env: [[0.26, 0.25, 0.25], [0.13, 0.12, 0.12], [0.05, 0.045, 0.04]], ground: { mode: 'shadow', y: 0 } },
  images: [
    turntable({ name: 'avtomat', kind: 0, w: 560, h: 270, frames: 24, cols: 6, centre: [44, -8.6, 0], distance: 190, lift: 34, fov: 14.8, start: 0.36, power: 2, reach: { min: [-1, -27, -5], max: [89.5, 8, 5] }, ground: { mode: 'none' } }),
    turntable({ name: 'debilqe', kind: 1, w: 340, h: 340, frames: 24, cols: 6, centre: [0, 10.2, 0], distance: 96, lift: 26, fov: 22.5, start: 0.5, power: 1.5, reach: { min: [-19, -0.1, -18], max: [19, 24, 18] } }),
    turntable({ name: 'tava', kind: 2, w: 520, h: 270, frames: 24, cols: 6, centre: [13, 1.5, 0], distance: 130, lift: 66, fov: 13.6, start: 0.5, power: 1.8, reach: { min: [-16.5, -0.1, -16.5], max: [44, 9, 16.5] } }),
    turntable({ name: 'yuk-qutusu', kind: 3, w: 440, h: 340, frames: 24, cols: 6, centre: [0, 36, 0], distance: 330, lift: 150, fov: 20.5, start: 0.5, power: 1.5, reach: { min: [-62, -0.1, -43], max: [62, 84, 43] } }),
    turntable({ name: 'doyuscu', kind: 4, w: 250, h: 470, frames: 24, cols: 8, centre: [2, 92, -3], distance: 620, lift: 60, fov: 18.2, start: 0.3, power: 1.6, spp: 34, bounces: 3, reach: { min: [-48, -0.1, -37], max: [48, 190, 37] } }),
  ],
};
