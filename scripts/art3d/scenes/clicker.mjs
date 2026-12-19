// Klikləyici (js/games/clicker.js): the gold medal as it lies in the tray, its
// shadow on the leather, and the turning medal that flies off when it is hit.
// Seen from above, a little from the player's side, so its edge shows.
import { MEDAL, medalShapes } from './clicker-medal.mjs';

const TILT = 13 * Math.PI / 180;
const camera = { eye: [0, 20 * Math.cos(TILT), 20 * Math.sin(TILT)], at: [0, 0, 0], up: [0, 0, -1] };
const TURNS = 12;
const WIDE = 6.14; // cm across a picture: the medal and a hair of room

// P[0]: how far it has turned round the x axis
export default {
  shapes: medalShapes, shapeSize: 2048,
  steps: 150,
  glsl: `${MEDAL}
vec3 turned(vec3 p) { p.yz *= rot(P[0]); return p; }
vec2 map(vec3 p) { return vec2(medal(turned(p)), 1.); }
float relief(int id, vec3 p) { return medalRelief(turned(p)); }
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) { m = medalGold(turned(p), cavity(p, n, .05), 1.); }`,
  defaults: {
    bounds: { min: [-3.05, -3.05, -3.05], max: [3.05, 3.05, 3.05] }, camera, eps: 0.0008,
    lights: [
      { at: [-9, 20, -9], size: [13, 13], color: [1, 0.92, 0.8], power: 9 },
      { at: [-7, 22, -8], size: [24, 20], color: [1, 0.93, 0.82], power: 2.1 }, // close to the lens: the polished flats mirror it
      { at: [16, 9, 6], size: [5, 11], color: [0.75, 0.86, 1], power: 3 },
    ],
    env: [[0.42, 0.37, 0.31], [0.2, 0.165, 0.13], [0.03, 0.022, 0.016]],
    bounces: 5, spp: 400, clean: 2, cleanPower: 0.35, film: { contrast: 0.2 },
  },
  images: [
    { name: 'medal', file: 'img/clicker/medal.webp', w: 512, h: 512, shrink: 0.5, quality: 0.92, camera: { ...camera, ortho: WIDE } },
    // One turn away from the player, top first. Frame 0 is the medal as it lay.
    { name: 'turn', file: 'img/clicker/donme.webp', w: 264, h: 264, shrink: 2 / 3, frames: TURNS, cols: TURNS, spp: 160, quality: 0.84, camera: { ...camera, ortho: WIDE }, frame: (i) => ({ P: [(i / TURNS) * 2 * Math.PI] }) },
    // The shadow on the leather, seen from just under the medal so that the medal is not in the picture.
    { name: 'shadow', file: 'img/clicker/kolge.webp', w: 200, h: 200, spp: 500, quality: 0.8, ground: { mode: 'shadow', y: -0.26 }, bounds: { min: [-3.05, -0.23, -3.05], max: [3.05, 0.36, 3.05] }, camera: { eye: [0, -0.25, 0], at: [0, -1, 0], up: [0, 0, -1], ortho: WIDE * 1.5 } },
  ],
};
