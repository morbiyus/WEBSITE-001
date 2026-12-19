// The cover of Domino (img/covers/domino.jpg): the double six stands at the
// front of a curved row, on a polished walnut table in a dark room.
import { TILE } from './domino-tile.mjs';

// Where each tile stands: x, z (cm), turn (degrees, + shows its left side), top, bottom.
const ROW = [
  [-1.15, 0, 17, 6, 6], [0.95, -1.75, 9, 5, 4], [2.6, -3.75, -4, 6, 3], [3.75, -6.1, -19, 2, 5],
  [4.25, -8.65, -36, 4, 4], [3.95, -11.2, -55, 1, 6], [2.75, -13.45, -74, 3, 2], [0.75, -14.95, -92, 5, 5],
];
const g = (v) => v.toFixed(4);

export default {
  steps: 150,
  glsl: `${TILE}
const int N = ${ROW.length};
const vec4 ROW[${ROW.length}] = vec4[](${ROW.map(([x, z, turn]) => `vec4(${g(x)}, ${g(z)}, ${g(Math.cos(turn * Math.PI / 180))}, ${g(Math.sin(turn * Math.PI / 180))})`).join(', ')});
const ivec2 PIPS[${ROW.length}] = ivec2[](${ROW.map((t) => `ivec2(${t[3]}, ${t[4]})`).join(', ')});
/** Into the axes of tile i, which stands on its short side with its face to +z. */
vec3 toTile(vec3 p, int i) { vec4 t = ROW[i]; vec2 q = vec2(p.x - t.x, p.z - t.y); q = vec2(q.x * t.z - q.y * t.w, q.x * t.w + q.y * t.z); return vec3(2.5 - p.y, q.y + .5, -q.x); }
vec2 map(vec3 p) {
  vec2 best = vec2(1e5, 0.);
  for (int i = 0; i < N; i++) {
    vec3 q = toTile(p, i); float far = sdBox(q - vec3(0., .5, 0.), TILE_HALF); if (far > best.x) continue;
    vec2 d = far > .3 ? vec2(far, 1.) : tileFace(q, PIPS[i].x, PIPS[i].y); if (d.x < best.x) best = vec2(d.x, d.y + float(i) * 4.);
  }
  return best;
}
const vec3 ROOM = vec3(.0052, .0034, .0021);
vec3 env(vec3 d) { return mix(vec3(.012, .009, .007), vec3(.075, .06, .046), smoothstep(-.1, .9, d.y)); }
vec3 backdrop(vec3 ro, vec3 rd, vec2 uv) { return ROOM * (.35 + 1.5 * exp(-dot(uv - vec2(.1, .1), uv - vec2(.1, .1)) * 1.1)); }
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  if (id == 0) {
    float far = smoothstep(13., 34., length(p.xz - vec2(0., 3.)));
    m = walnut(vec3(p.x * .55 + p.z * .12, 1.7, p.z * .55 - p.x * .12), .8); m.col *= .62 * (1. - far); m.coat = .8 * (1. - far); m.coatRough = .1 + .06 * abs(fbm(p * 1.7, 3)); m.emit = ROOM * far; return;
  }
  int i = (id - 1) / 4; tileSurface(toTile(p, i), id - i * 4, PIPS[i].x, PIPS[i].y, float(i) + 3., m);
  if (i > 2 && m.sss > 0.) { m.sss = 0.; m.col *= vec3(.82, .93, 1.04); } else if (m.sss > 0.) m.col *= vec3(1., .965, .9); // out of focus: the light inside is not worth its noise
}`,
  defaults: {
    bounds: { min: [-3, -0.01, -17.5], max: [6.2, 5.1, 1.6] },
    camera: { eye: [-0.6, 7.4, 20], at: [0.55, 3.05, 0], fov: 26, aperture: 0.2, focus: 20.2 },
    lights: [
      { at: [-15, 19, 13], look: [0, 2, -3], size: [13, 13], color: [1, 0.88, 0.72], power: 24 },
      { at: [19, 8, 2], look: [0, 2, -4], size: [5, 13], color: [0.72, 0.84, 1], power: 4 },
      { at: [-6, 13, -24], look: [1, 2, -6], size: [12, 5], color: [1, 0.9, 0.78], power: 5 },
      { at: [5, 12, 27], look: [0, 3, 0], size: [13, 9], color: [1, 0.93, 0.84], power: 1.6 }, // behind the camera: gives the brass pins something to reflect
    ],
    ground: { mode: 'solid', y: 0 }, opaque: true,
    bake: 256, // a coarser grid of distances lets rays overshoot into the 0.8 mm brass pins: their reflections then hit themselves and turn black
    bounces: 6, spp: 400, clean: 2, cleanPower: 0.35,
    film: { exposure: 1, contrast: 0.2, vignette: 0.35 },
  },
  images: [{ name: 'cover', file: 'img/covers/domino.jpg', w: 960, h: 1280, shrink: 0.75, spp: 360, quality: 0.86 }],
};
