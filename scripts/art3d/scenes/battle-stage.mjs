// The stage of the PUBG Mobile pages: a geared figure beside a supply crate, at the
// last light. `wide` keeps its left half empty for the headline.
import { readFileSync } from 'node:fs';
import { can, coin, crate, helmet, join, pan, rifle } from '../parts/battle.mjs';
import { soldier } from '../parts/soldier.mjs';

const eagle = readFileSync(new URL('../../../js/lib/dom.js', import.meta.url), 'utf8').match(/EAGLE_PATH = '([^']+)'/)[1];
const parts = join(rifle, helmet, pan, coin, crate(eagle, [0, 0, 1216, 1059]), can, soldier);

export default {
  ...parts, shapeSize: 1024, steps: 220,
  shapes: {
    ...parts.shapes,
    // far away: a supply crate under its parachute, and the plane that dropped it
    S_CHUTE: { box: [-30, -44, 60, 76], d: [{ d: 'M-22-18C-21-34-11-40 0-40S21-34 22-18C18-22 14-22 11-18.6C8-22.5 3-22.5 0-19C-3-22.5-8-22.5-11-18.6C-14-22-18-22-22-18Z' }, { d: 'M-22-18-4.5 12M-11-18.6-2 12M0-19V12M11-18.6 2 12M22-18 4.5 12', stroke: 0.55 }, { d: 'M-6 12H6V21H-6Z' }] },
    S_PLANE: { box: [-40, -14, 80, 28], d: 'M-30 1.5C-27-1.5-20-2.8-12-3L22-3.4L30-12H33.5L31.4-2.6C33 .2 28 2.2 20 2.6L-18 4C-24 4-29 3.4-30 1.5ZM-8-4.6H8L12-6.4H-12ZM-9-2.5H-3L-2.4 2H-9.6ZM3-2.5H9L9.6 2H2.4Z' },
  },
  glsl: `${parts.glsl}
vec3 toMan(vec3 p) { vec3 q = p - vec3(P[0], 0., P[1]); q.xz = rot(P[2]) * q.xz; return q; }
vec3 toCrate(vec3 p) { vec3 q = p - vec3(P[3], -1.4, P[4]); q.xz = rot(P[5]) * q.xz; q.xy = rot(.022) * q.xy; return q; }
vec3 toPan(vec3 p) { vec3 q = p - vec3(P[6], 13.6, P[7]); q.xz = rot(P[8]) * q.xz; q.yz = rot(-1.22) * q.yz; q.xz = rot(2.25) * q.xz; return q; }
vec3 toCan(vec3 p) { vec3 q = toCrate(p) - vec3(-26., 76.2, 2.); q.xz = rot(-.35) * q.xz; return q; }
vec2 map(vec3 p) {
  vec3 m = toMan(p); vec2 r = soldier(m); r = U(r, rifle(toRifle(m))); r = U(r, helmet(toHelmet(m)));
  r = U(r, crateShell(toCrate(p), 0.)); r = U(r, pan(toPan(p))); r = U(r, can(toCan(p)));
  return r;
}
float relief(int id, vec3 p) {
  if (id == 0) { vec3 c = cells(vec3(p.xz * .17, .5)); return 1.5 * fbm(p * .05, 3) + .5 * fbm(p * .45, 4) + .9 * smoothstep(.36, .08, c.x) * step(.5, hash1(floor(c.z * 97.))); }
  return id >= 70 ? canRelief(id, toCan(p)) : id >= 60 ? crateRelief(id, toCrate(p)) : id >= 40 ? soldierRelief(id, toMan(p)) : id >= 30 ? panRelief(id, toPan(p)) : id >= 20 ? helmetRelief(id, toHelmet(toMan(p))) : rifleRelief(id, toRifle(toMan(p)));
}
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  if (id == 0) { float f = fbm(p * .03, 4), g = fbm(p * .6, 4); m = plain(mix(hex(0x6A5338), hex(0x3D3021), smoothstep(-.3, .4, f + .4 * g)), .93); m.col = mix(m.col, hex(0x8D7A5C), .5 * smoothstep(.1, .5, g)); m.spec = .2; }
  else if (id >= 70) canSurface(id, toCan(p), p, n, m);
  else if (id >= 60) { crateSurface(id, toCrate(p), p, n, m); m.col = mix(m.col, hex(0x4A3A28), .55 * smoothstep(16., 1., p.y + 5. * fbm(p * .2, 3))); }
  else if (id >= 40) soldierSurface(id, toMan(p), p, n, m); else if (id >= 30) panSurface(id, toPan(p), p, n, m);
  else if (id >= 20) helmetSurface(id, toHelmet(toMan(p)), p, n, m); else rifleSurface(id, toRifle(toMan(p)), p, n, m);
}
// the sky of the site: night blue over a thin gold horizon, hills in haze
vec3 backdrop(vec3 ro, vec3 rd, vec2 uv) {
  float el = rd.y / max(length(rd.xz), 1e-3), az = atan(rd.x, -rd.z); vec2 k = vec2(az, el - P[9]);
  vec3 c = mix(vec3(.030, .022, .018), vec3(.0070, .0070, .0140), smoothstep(0., .24, k.y));
  float sun = exp(-pow((az - P[10]) / .30, 2.)), cl = fbm(vec3(az * 5., k.y * 26., 3.), 5);
  c += vec3(.95, .58, .20) * .95 * exp(-max(k.y, 0.) * 30.) * (.16 + .84 * sun); c += vec3(.9, .55, .24) * .16 * exp(-max(k.y, 0.) * 5.) * (.3 + .7 * sun);
  c *= 1. - .38 * smoothstep(-.05, .45, cl) * smoothstep(.012, .05, k.y); c += vec3(.8, .42, .15) * .07 * smoothstep(.1, .5, cl) * exp(-abs(k.y - .06) * 18.) * sun;
  vec2 q = (vec2(az, k.y) - vec2(P[11], P[12])) * P[13]; float d = sh(SH_S_CHUTE, vec2(q.x, -q.y)); c = mix(c, vec3(.020, .014, .010), smoothstep(.5, -.3, d));
  q = (vec2(az, k.y) - vec2(P[14], P[15])) * P[16]; q = rot(-.06) * q; d = sh(SH_S_PLANE, vec2(q.x, -q.y)); c = mix(c, vec3(.016, .012, .010), smoothstep(.5, -.3, d));
  for (int i = 0; i < 3; i++) { float t = float(i), h = .030 - .013 * t + (.020 - .003 * t) * fbm(vec3(az * (3.5 + 3. * t) + t * 7., 1., t), 5); c = mix(c, mix(vec3(.15, .075, .028), vec3(.011, .009, .008), .42 + .29 * t) * (.35 + .65 * sun), smoothstep(.0016, -.0016, k.y - h)); }
  return c;
}
vec3 env(vec3 d) { float s = max(dot(d, normalize(vec3(.55, .10, -.83))), 0.); return mix(vec3(.07, .06, .052), vec3(.17, .17, .21), smoothstep(-.1, .9, d.y)) + vec3(1., .62, .28) * 1.8 * pow(s, 7.); }`,
  defaults: {
    spp: 56, bounces: 3, opaque: true, quality: 0.86, ground: { mode: 'solid', y: 0 }, bake: 224,
    bounds: { min: [-100, -2, -86], max: [164, 190, 66] },
    lights: [
      { at: [-210, 300, 330], look: [60, 90, 0], size: [190, 130], color: [1, 0.92, 0.82], power: 46 },
      { at: [1050, 430, -1100], look: [60, 90, 0], size: [430, 620], color: [1, 0.66, 0.34], power: 48 },
    ],
    film: { tone: 'film', exposure: 1.3, contrast: 1.04, vignette: 0.12, grain: 0.012 },
  },
  images: [
    { name: 'wide', file: 'img/pubg/sehne.webp', w: 1680, h: 724, P: [104, 14, -0.30, 12, -34, 0.42, -40, 44, 0.5, -0.022, 0.13, 0.000, 0.100, 1150, -0.200, 0.118, 1500], camera: { eye: [-40, 92, 620], at: [-40, 91, 0], fov: 18.2, aperture: 1.6, focus: 600 } },
    { name: 'tall', file: 'img/pubg/sehne-dik.webp', w: 780, h: 954, P: [48, 16, -0.30, -34, -34, 0.42, -68, 52, 0.5, -0.022, 0.07, -0.085, 0.125, 1000, -0.12, 0.205, 1700], camera: { eye: [0, 96, 620], at: [0, 92, 0], fov: 20.6, aperture: 1.6, focus: 600 } },
  ],
};
