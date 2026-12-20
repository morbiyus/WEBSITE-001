// A ripe table apple, 76 mm across: shoulders round a hollow with a woody stalk,
// five faint lobes towards the eye underneath, a red flush in fine broken
// streaks over yellow, pale pores (lenticels) and russet in the hollow.
// Shared by the cover of Snake and the prints of Yaddaş.
// It stands on y = 0 with its middle at (0, 3.3, 0); appleMap gives 1 skin, 2 stalk.
export const APPLE = `
const float AR = 3.8, AY = 3.3; // half its width; how high its middle is
vec3 stalkLine(float t) { return vec3(.62 * t * t, 1.75 + 2.35 * t, -.18 * t); } // from the bottom of the hollow, bending away
float stalkShape(vec3 q) {
  float t = clamp((q.y - 1.75) / 2.35, 0., 1.), r = mix(.125, .1, t) + .075 * smoothstep(.86, 1., t) + .05 * smoothstep(.14, 0., t); // a knob where it left the tree
  vec3 e = q - stalkLine(t); e.xz += .02 * vec2(noise(q * 2.4), noise(q * 2.4 + 9.)); return length(e) * .92 - r;
}
vec2 appleMap(vec3 p) {
  vec3 q = p - vec3(0., AY, 0.);
  vec3 u = q / AR; u.x += .035 * u.y + .02 * u.y * u.y; u.z -= .02 * u.y;                        // none grows quite straight
  u += .016 * vec3(noise(q * .42), noise(q * .42 + 5.), noise(q * .42 + 11.));                 // low bumps and flats
  float a = atan(u.z, u.x), lobes = .03 * cos(5. * a + .7) * smoothstep(.25, -.85, u.y) + .012 * cos(5. * a + .7) * smoothstep(.3, .8, u.y);
  float r = length(u.xz) / (1. + lobes + .075 * u.y), y = u.y / 1.4;                            // widest a little above the middle
  float d = length(vec2(r - .4, y)) - .6;                                                       // a fat ring with no hole: it has the hollows of its own
  d = smax(d, -(length(vec2(r, (u.y - .93) * .48)) - .17), .2);                                 // the one at the top goes deep
  return U(vec2(d * AR * .9, 1.), vec2(stalkShape(q), 2.));
}
Mat appleSkin(vec3 p, vec3 n, float part) {
  vec3 q = p - vec3(0., AY, 0.), u = q / AR; float a = atan(u.z, u.x), up = u.y; vec2 c = vec2(cos(a), sin(a));
  if (part > 1.5) {
    float t = (q.y - 1.75) / 2.35, fibre = noise(vec3(q.x * 14., q.y * 1.6, q.z * 14.)); vec3 col = mix(hex(0x7A5E38), hex(0x4A3220), smoothstep(.1, .8, t + .25 * fibre));
    return plain(mix(col, hex(0x2A1C12), smoothstep(.93, 1., t)) * (1. + .22 * fibre), .72);
  }
  float hollow = smoothstep(.5, .16, length(u.xz)) * step(.3, up);
  // streaks run from stalk to eye: noise drawn out along the meridians, broken up on the way
  float wide = noise(vec3(c * 3.2, up * .5)), fine = noise(vec3(c * 11., up * 1.1 + 4.)), hair = noise(vec3(c * 27., up * 2.3 + 8.));
  float dust = fbm(u * 24., 3);
  float sun = .5 + .5 * dot(normalize(u + 1e-4), normalize(vec3(-.35, .5, .8))), flush = sun * .95 + .22 * fbm(u * 1.5 + 3., 3) + .07 * wide;
  float red = smoothstep(.2, .66, flush + .13 * fine + .1 * hair + .14 * dust - .16 * hollow);
  vec3 ground = mix(hex(0xD2AE4C), hex(0xB7AE4E), smoothstep(-.2, .7, hollow + .4 * wide));
  vec3 skin = mix(hex(0xB5321F), hex(0x8E1418), smoothstep(.35, .95, flush + .22 * fine + .16 * hair));
  vec3 col = mix(ground, skin, red); col = mix(col, hex(0x74101A), .42 * smoothstep(.12, .6, fine * .6 + hair * .5 + .1 * wide) * smoothstep(.45, .85, flush));
  col *= 1. + .07 * dust;
  float rus = hollow * smoothstep(.05, .75, 1.15 - length(u.xz) * 2.1 + .5 * noise(vec3(c * 8., length(u.xz) * 3.)) + .25 * dust); // russet, reaching out in rays
  col = mix(col, hex(0x8C6A38) * (1. + .2 * dust), .8 * rus);
  vec3 s = cells(u * 15. + .2), s2 = cells(u * 23. + 5.);                                     // pores: a few large, many tiny
  float pore = max((1. - smoothstep(.07, .15, s.x)) * step(.45, s.z), .6 * (1. - smoothstep(.05, .13, s2.x)) * step(.5, s2.z)) * (1. - hollow);
  col = mix(col, hex(0xDDB489), .55 * pore);
  float wax = fbm(u * 2.6 + 9., 3);
  Mat m = plain(col, .5 + .25 * rus); m.coat = .62 * (1. - .9 * rus) * (1. - .4 * pore); m.coatRough = .33 + .08 * wax; return m;
}
float appleGrain(vec3 p, float part) {
  if (part > 1.5) return .012 * noise(vec3(p.x * 18., p.y * 2., p.z * 18.)) + .006 * noise(p * 22.);
  vec3 s = cells((p - vec3(0., AY, 0.)) / AR * 15. + .2); return .006 * (1. - smoothstep(.05, .2, s.x)) * step(.45, s.z) + .0035 * noise(p * 5.) + .0015 * noise(p * 17.);
}
`;
