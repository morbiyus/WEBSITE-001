// The cover of Human Anatomy AZE: the mannequin's upper body on a brass stand,
// and beside it the same chest opened, the rib cage with its painted heart. Same
// models as the game (anatomy-figure.mjs, anatomy-inside.mjs), in the dark room
// and on the walnut table of the cover series (chess-cover.mjs).
import { figureGlsl } from './anatomy-figure.mjs';
import { insideGlsl, insideShapes } from './anatomy-inside.mjs';
import { room, film, env } from './chess-cover.mjs';

const f = (v) => v.toFixed(4);
/** How a model stands: its place on the table (cm) and how far it faces the camera (0: to the right, in profile). */
const stand = (name, [x, z], turn) => `vec3 ${name}(vec3 p) { vec2 v = p.xz - vec2(${f(x)},${f(z)}); return vec3(dot(v, vec2(${f(Math.cos(turn))},${f(Math.sin(turn))})), p.y + RISE, dot(v, vec2(${f(-Math.sin(turn))},${f(Math.cos(turn))}))); }`;

const eye = [0, 94, 215]; // high enough to keep the far edge of the table out of the picture

export default {
  shapes: insideShapes,
  steps: 260,
  glsl: `#define SHOWN 3
${figureGlsl}
${insideGlsl}
${room}
const float RISE = 88.; // the table top, in the height of the standing figure
const vec3 HEART = vec3(1.9, 128.6, 1.);
${stand('ofBust', [-13.5, -6], 0.5)}
${stand('ofCage', [17, 12], 0.5)}
vec2 base(vec3 q, float r) { // a round foot of black lacquer with a brass ring
  q.y -= RISE;
  return U(vec2(sdCyl(q - vec3(0., 1.3, 0.), 1.3, r, .35), 6.), vec2(sdCyl(q - vec3(0., 1.1, 0.), .22, r + .12, .1), 2.));
}
/** The chest as a bust: seen from the front as well, so with sloping shoulders and flat muscles, and cut straight at the waist. */
float torso(vec3 q) {
  float b = sdBox(q - vec3(0., 130., 0.), vec3(17., 24., 21.)); if (b > 1.) return b;
  vec3 s = vec3(q.xy, abs(q.z));
  float d = trunk(q * vec3(1.2, 1., 1.02)) / 1.2;
  d = smin(d, sdCone2(s, vec3(-1.6, 150., 3.), vec3(-.8, 145., 14.2), 2.6, 4.), 4.);                  // from the neck to the shoulders
  d = smin(d, sdEllipsoid(s - vec3(6.4, 136.8, 8.), vec3(2.4, 6.4, 8.4)), 3.4);                        // pectorals
  d = smin(d, sdEllipsoid(s - vec3(-7.6, 134., 9.), vec3(2.2, 7., 5.4)), 4.);                          // shoulder blades
  d = smax(d, -sdCapsule(s, vec3(11.9, 129.6, 3.), vec3(8.2, 131.6, 14.), .6), 2.2);                  // the fold under the chest muscles
  d = smax(d, -sdCapsule(q, vec3(12.1, 142., 0.), vec3(11.2, 113., 0.), 1.1), 2.2);                   // the hollow down the middle
  d = smax(d, -sdCapsule(s, vec3(11.2, 124., .8), vec3(8.2, 113.5, 9.6), .7), 2.);                     // the arch of the ribs
  d = smax(d, -(length(s - SHOULDER) - 4.7), .5);
  return smax(d, 111. - q.y, .5);
}
/** Where shellMat should look: on the torso always at the chest, whose seam runs on over the shoulders. */
vec3 onShell(vec3 q) { return torso(q) < min(head(q).x, neck(q).x) ? vec3(q.xy, 30.) : q; }
vec2 bust(vec3 q) {
  vec2 r = head(q); r = U(r, neck(q)); r = U(r, vec2(torso(q), 1.));
  r = U(r, vec2(length(vec3(q.xy, abs(q.z)) - SHOULDER) - 4.2, 2.));
  r = U(r, vec2(sdCapsule(q, vec3(0., RISE + 2., 0.), vec3(0., 113., 0.), 1.05), 2.));
  r = U(r, vec2(sdCyl(q - vec3(0., 110.6, 0.), .7, 3.4, .3), 2.));
  return U(r, base(q, 10.5));
}
vec2 cage(vec3 q) {
  float ribs = smax(chestBones(q), -sdEllipsoid(q - vec3(1.2, 128.6, 13.), vec3(8.8, 10.5, 13.)), .35);
  ribs = smax(ribs, -sdBox(vec3(q.x - 6., q.y - 144., abs(q.z) - 12.9), vec3(9., 3.4, 10.)), .3);       // without the collarbones
  vec2 r = vec2(ribs, 3.);
  vec3 at = vec3(spineX(113.), 113., 0.);
  r = U(r, vec2(min(sdCapsule(q, vec3(at.x, RISE + 2., 0.), at, .75), sdCapsule(q, vec3(-6., 128.6, 0.), HEART, .28)), 2.));
  r = U(r, vec2(heart((q - HEART) / 1.12) * 1.12, 5.));
  return U(r, base(q - vec3(at.x, 0., 0.), 8.5));
}
vec2 map(vec3 p) { return U(bust(ofBust(p)), cage(ofCage(p))); }
float vessel(vec2 h) { // the coronary artery and its branches, on the near side of the heart
  h += .3 * vec2(noise(vec3(h * .9, 1.)), noise(vec3(h * .9, 9.)));
  float d = min(sdSeg2(h, vec2(-.3, 2.3), vec2(1.2, -.6)), sdSeg2(h, vec2(1.2, -.6), vec2(1.5, -4.8))) - .17;
  d = min(d, min(sdSeg2(h, vec2(1.2, -.6), vec2(3.2, -2.2)), sdSeg2(h, vec2(1.4, -2.7), vec2(2.9, -4.2))) - .11);
  d = min(d, min(sdSeg2(h, vec2(.4, .9), vec2(-1.5, -1.)), sdSeg2(h, vec2(-1.5, -1.), vec2(-1.7, -3.6))) - .12);
  return min(d, min(sdSeg2(h, vec2(-1.6, -1.6), vec2(-3., -2.9)), sdSeg2(h, vec2(1.3, -1.8), vec2(-.2, -3.9))) - .09);
}
Mat heartMat(vec3 h) { // plaster, painted by hand and varnished
  vec3 c = hex(0x742219) * (1. + .16 * fbm(h * .9, 3));
  c = mix(c, hex(0x501713), smoothstep(.9, 2.4, h.y));                                              // the atria
  c = mix(c, hex(0x8A3322), smoothstep(3.6, 4.4, h.y));                                             // the aorta
  if (sdCapsule(h, vec3(2., 2.6, .9), vec3(.2, 5.5, 1.9), 1.2) < 0.) c = hex(0x39465A);             // the pulmonary trunk
  else c = mix(c, hex(0xCF9A58), .85 * smoothstep(.05, -.04, vessel(h.xy)));
  Mat m = plain(c, .4); m.coat = .7; m.coatRough = .16; return m;
}
float relief(int id, vec3 p) { return id == 1 ? shellRelief(onShell(ofBust(p))) : 0.; }
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  if (id == 0) {
    m = walnut(vec3(p.x * .8, p.z, 3.), .8); m.col *= .16; m.coatRough = .12;
    float far = smoothstep(120., 420., length(p.xz)); m.col *= 1. - far; m.spec *= 1. - far; m.coat *= 1. - far; m.emit = far * dusk(vec2(p.x * .003, 0.)); return;
  }
  if (id == 6) { m = plain(vec3(.006, .005, .0045), .2); m.coat = 1.; m.coatRough = .05; return; }
  if (id == 2) { m = brass(p * 2.); m.rough = .3; m.col = mix(m.col, vec3(lum(m.col)), .12) * .9; return; }
  if (id == 3) { m = boneMat(ofCage(p)); return; }
  if (id == 5) { m = heartMat((ofCage(p) - HEART) / 1.12); return; }
  m = shellMat(onShell(ofBust(p)));
}`,
  defaults: {
    P: [-1, 1, 0],
    bounds: { min: [-40, -0.1, -30], max: [42, 88, 34] }, bake: 224, eps: 0.004, safe: 0.8,
    camera: { eye, at: [0, 40.5, 0], fov: 25.4, aperture: 2, focus: Math.hypot(eye[1] - 50, eye[2] - 8) },
    lights: [
      { at: [-185, 170, 60], look: [0, 42, 0], size: [130, 130], color: [1, 0.88, 0.72], power: 11 },
      { at: [160, 120, -120], look: [0, 42, 0], size: [74, 184], color: [0.76, 0.86, 1], power: 6 },
      { at: [60, 160, -240], look: [0, 42, 0], size: [210, 55], color: [1, 0.93, 0.84], power: 4 },
      { at: [46, 138, 212], look: [0, 30, 0], size: [200, 46], color: [1, 0.92, 0.82], power: 2 },
    ],
    env, film,
    ground: { mode: 'solid', y: 0 }, opaque: true, bounces: 6, spp: 160,
  },
  images: [{ name: 'cover', file: 'img/covers/human-anatomy-aze.jpg', w: 1080, h: 1440, shrink: 2 / 3, quality: 0.9 }],
};
