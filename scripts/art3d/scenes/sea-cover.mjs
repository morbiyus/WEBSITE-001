// The cover of Dəniz döyüşü (img/covers/deniz-doyusu.jpg): the battleship on the
// brass-gridded sea with two red pegs where it was hit, a white peg beside it
// and a cruiser out of focus behind.
import { SHIPS, WATER } from './sea-ships.mjs';

export default {
  steps: 190,
  glsl: `${SHIPS}${WATER}
vec3 toFirst(vec3 p) { vec3 q = p; q.xz *= rot(1.09); return q; }
vec3 toSecond(vec3 p) { vec3 q = p - vec3(-2.6, 0., -8.4); q.xz *= rot(1.09); return q; }
float peg(vec3 p) { float d = sdCapsule(p, vec3(0., -.3, 0.), vec3(0., .5, 0.), .13); d = min(d, sdEllipsoid(p - vec3(0., .72, 0.), vec3(.3, .32, .3))); return min(d, max(length(p.xz) - .24, abs(p.y - .42) - .05) - .02); }
vec2 map(vec3 p) {
  vec3 a = toFirst(p), b = toSecond(p); vec2 d = ship(a, 4);
  float far = sdBox(b - vec3(0., .8, 0.), vec3(2.9, 1.2, .8)); vec2 e = far > .5 ? vec2(far, 21.) : ship(b, 3); if (far <= .5) e.y += 20.;
  d = U(d, e);
  d = U(d, vec2(min(peg(a - vec3(2.84, .44, 0.)), peg(a - vec3(-1.5, .42, .3))), 11.));
  return U(d, vec2(peg(p - vec3(2.5, .05, 1.8)), 12.));
}
float grid(vec2 q) { q = toFirst(vec3(q.x, 0., q.y)).xz; vec2 g = abs(fract(q / 2. + .5) - .5) * 2.; return 1. - smoothstep(.016, .034, min(g.x, g.y)); }
float relief(int id, vec3 p) { return id == 0 ? swell(p.xz) * (1. - grid(p.xz)) * .55 : 0.; }
const vec3 ROOM = vec3(.0052, .0046, .0044);
vec3 env(vec3 d) { return mix(vec3(.010, .010, .012), vec3(.075, .068, .06), smoothstep(-.1, .9, d.y)); }
vec3 backdrop(vec3 ro, vec3 rd, vec2 uv) { return ROOM * (.35 + 1.5 * exp(-dot(uv - vec2(.1, .1), uv - vec2(.1, .1)) * 1.1)); }
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  if (id == 0) {
    float far = smoothstep(12., 30., length(p.xz - vec2(0., 2.)));
    m = water(p); if (grid(p.xz) > .5) { m = brass(p); m.rough = .3; m.col *= .8; }
    m.col *= 1. - far; m.coat *= 1. - far; m.emit = ROOM * far; return;
  }
  if (id == 11) { m = plain(hex(0xB3201A), .3); m.coat = .9; m.coatRough = .08; return; }
  if (id == 12) { m = ivory(p); m.sss = 0.; return; }
  if (id > 20) shipSurface(toSecond(p), id - 20, 3, n, m); else shipSurface(toFirst(p), id, 4, n, m);
}`,
  defaults: {
    bounds: { min: [-6, -0.31, -12], max: [4, 2.6, 4.2] }, safe: 0.7,
    camera: { eye: [2.4, 6.2, 16.5], at: [-0.1, 0.75, -0.6], fov: 25, aperture: 0.16, focus: 14.6 },
    lights: [
      { at: [-15, 17, 9], look: [0, 0, -1], size: [12, 12], color: [1, 0.88, 0.72], power: 25 },
      { at: [18, 9, -1], look: [0, 0, -2], size: [6, 13], color: [0.7, 0.84, 1], power: 7 },
      { at: [-13, 9, -20], look: [0, 0, -4], size: [5, 5], color: [1, 0.9, 0.78], power: 6 },
    ],
    ground: { mode: 'solid', y: 0 }, opaque: true,
    bake: 160, bounces: 5, spp: 240, clamp: 3, clean: 3, cleanPower: 0.4, film: { exposure: 1.35, contrast: 0.2, vignette: 0.35 },
  },
  images: [{ name: 'cover', file: 'img/covers/deniz-doyusu.jpg', w: 720, h: 960, quality: 0.86 }],
};
