// The fleet of Dəniz döyüşü as model ships, shared by the top views (sea.mjs)
// and the cover (sea-cover.mjs): steel-grey hulls with planked decks and brass
// fittings. Units are cm; a square of the sea is 2 cm. A ship lies along x
// with its bow at +x, its waterline at y = 0.
export const SHIPS = `
// ids: 1 hull and deck, 2 upper works, 3 gun metal, 4 brass, 5 funnel mouth, 6 glass
/** Half length, half width, length of the bow, height of the deck. */
vec4 lines(int len) { return len == 4 ? vec4(3.74, .66, 2., .46) : len == 3 ? vec4(2.75, .57, 1.6, .42) : len == 2 ? vec4(1.76, .47, 1.15, .36) : vec4(.8, .38, .72, .27); }
/** Signed distance (nearly) to the outline of the hull seen from above. */
float plan(vec2 q, vec4 s) {
  float t = clamp((q.x - s.x + s.z) / s.z, 0., 1.2), a = clamp((-q.x - s.x + s.y) / s.y, 0., 1.);
  float w = s.y * (1. - pow(t, 2.1)) * (1. - .42 * a * a);
  return max((abs(q.y) - w) * .8, abs(q.x) - s.x);
}
float deckAt(float x, vec4 s) { float t = clamp((x - s.x + s.z) / s.z, 0., 1.); return s.w + .13 * s.w * t * t; }
float hull(vec3 p, vec4 s) {
  float top = deckAt(p.x, s), low = clamp((top - p.y) / top, 0., 1.);
  float side = plan(p.xz * vec2(1. + .03 * low, 1. + .16 * low), s);
  float d = smax(side, max(p.y - top, -p.y - .3), .03);
  return max(d, -max(side + .045, top - .05 - p.y)); // a low bulwark round the deck
}
/** A gun turret at x on a deck of height y, pointing to dir, with n barrels. */
vec2 turret(vec3 p, float x, float y, float dir, float n, float k) {
  vec3 q = (p - vec3(x, y, 0.)) / k; q.x *= dir;
  float far = length(q - vec3(.3, .1, 0.)) - .95; if (far > .4) return vec2(far * k, 2.);
  float d = sdRound(vec3(q.x + .02, q.y - .13, q.z), vec3(.3, .13, .29 - .1 * smoothstep(-.05, .3, q.x)), .05);
  d = min(d, max(length(q.xz) - .27, abs(q.y - .01) - .05));
  float z = n > 2.5 ? abs(abs(q.z) - .055) - .055 : abs(q.z) - .075; if (n < 1.5) z = q.z;
  float gun = sdCone2(vec3(q.x, q.y, z), vec3(.22, .15, 0.), vec3(.86, .19, 0.), .042, .03);
  return U(vec2(d * k, 2.), vec2(gun * k, 3.));
}
vec2 funnel(vec3 p, float x, float y, float h, float r) {
  vec3 q = p - vec3(x + (p.y - y) * -.16, y, 0.); float a = length(q.xz * vec2(.8, 1.)) - r;
  vec2 d = vec2(max(max(a, -(a + .035)), abs(q.y - h * .5) - h * .5), 2.);
  d = U(d, vec2(max(abs(a) - .03, abs(q.y - h * .8) - .045), 4.));
  return U(d, vec2(max(a + .02, abs(q.y - h * .42) - h * .42), 5.));
}
float block(vec3 p, float x, float y, vec3 b) { return sdRound(p - vec3(x, y + b.y, 0.), b, .05); }
float mast(vec3 p, float x, float y, float h) { vec3 q = p - vec3(x, y, 0.); return min(sdCapsule(q, vec3(0.), vec3(0., h, 0.), .024), sdCapsule(q, vec3(0., h * .75, -.2), vec3(0., h * .75, .2), .018)); }
/** A bridge: a tower with a band of windows. */
vec2 tower(vec3 p, float x, float y, vec3 b) {
  vec2 d = vec2(block(p, x, y, b), 2.);
  d = U(d, vec2(block(p, x + .03, y + b.y * 2., vec3(b.x * .72, .085, b.z * 1.12)), 6.));
  return U(d, vec2(block(p, x + .01, y + b.y * 2. + .16, vec3(b.x * .8, .03, b.z * 1.22)), 2.));
}
vec2 ship(vec3 p, int len) {
  vec4 s = lines(len); vec2 d = vec2(hull(p, s), 1.); float y = s.w - .05; // the deck lies a little inside the bulwark
  float far = p.y - y - 1.9; if (far > .2) return vec2(min(far, d.x), 1.);
  vec3 side = vec3(p.xy, abs(p.z));
  if (len == 4) {
    d = U(d, turret(p, 2.02, y + .02, 1., 3., .86)); d = U(d, vec2(block(p, 1.12, y, vec3(.36, .1, .3)), 2.)); d = U(d, turret(p, 1.12, y + .2, 1., 3., .86));
    d = U(d, vec2(block(p, -.35, y, vec3(1.12, .13, .4)), 2.)); d = U(d, tower(p, .34, y + .24, vec3(.3, .24, .24)));
    d = U(d, funnel(p, -.34, y + .24, .56, .17)); d = U(d, funnel(p, -.92, y + .24, .5, .16)); d = U(d, turret(p, -2.16, y + .02, -1., 3., .86));
    d = U(d, vec2(min(mast(p, .1, y + .8, .75), mast(p, -1.32, y + .2, .8)), 4.));
    vec3 g = side - vec3(clamp(floor((p.x + .35) / .5 + .5), -1., 1.) * .5 - .35, y + .02, .5);
    d = U(d, vec2(min(length(g) - .09, sdCapsule(g, vec3(0., .04, 0.), vec3(.04, .08, .19), .022)), 3.));
  } else if (len == 3) {
    d = U(d, turret(p, 1.36, y + .02, 1., 2., .76)); d = U(d, vec2(block(p, -.2, y, vec3(.86, .11, .33)), 2.)); d = U(d, tower(p, .4, y + .2, vec3(.23, .2, .21)));
    d = U(d, funnel(p, -.2, y + .2, .5, .15)); d = U(d, funnel(p, -.68, y + .2, .46, .14)); d = U(d, turret(p, -1.62, y + .02, -1., 2., .76));
    d = U(d, vec2(mast(p, .2, y + .62, .7), 4.));
    vec3 g = side - vec3(p.x < -.2 ? -.45 : .05, y + .02, .42); d = U(d, vec2(min(length(g) - .08, sdCapsule(g, vec3(0., .04, 0.), vec3(.03, .07, .16), .02)), 3.));
  } else if (len == 2) {
    d = U(d, turret(p, .72, y + .02, 1., 1., .66)); d = U(d, vec2(block(p, -.1, y, vec3(.42, .08, .26)), 2.)); d = U(d, tower(p, .14, y + .14, vec3(.17, .15, .18)));
    d = U(d, funnel(p, -.24, y + .14, .42, .13)); d = U(d, vec2(mast(p, .02, y + .5, .5), 4.));
    vec3 g = p - vec3(-1.02, y + .1, 0.); g.z = abs(g.z) - .075; // torpedo tubes
    d = U(d, vec2(min(sdCapsule(g, vec3(-.3, 0., 0.), vec3(.3, 0., 0.), .06), sdRound(p - vec3(-1.02, y + .04, 0.), vec3(.13, .05, .17), .03)), 3.));
  } else {
    d = U(d, vec2(block(p, -.12, y, vec3(.27, .1, .2)), 2.)); d = U(d, vec2(block(p, -.02, y + .17, vec3(.15, .06, .17)), 6.)); d = U(d, vec2(block(p, -.05, y + .28, vec3(.18, .025, .19)), 2.));
    d = U(d, turret(p, .34, y + .01, 1., 1., .4)); d = U(d, vec2(mast(p, -.32, y + .1, .42), 4.));
  }
  return d;
}
void shipSurface(vec3 p, int id, int len, inout vec3 n, inout Mat m) {
  vec4 s = lines(len); float edge = edgeWear(p, n, .03), dirt = cavity(p, n, .09); vec3 seed = p + float(len) * 13.;
  if (id == 1) {
    if (n.y > .7 && plan(p.xz, s) < -.03) { // planks along the deck, caulked
      float plank = p.z / .115, k = floor(plank), f = abs(fract(plank) - .5), butt = abs(fract(p.x * .42 + hash1(k) * 7.) - .5);
      m = maple(vec3(p.x + k * 3.7, 1.3 + k * .31, p.z * 1.6 + k), .25); m.col *= vec3(.86, .74, .58) * (.82 + .3 * hash1(k + 3.));
      m.col *= 1. - .72 * smoothstep(.41, .47, f) - .5 * smoothstep(.485, .495, butt); m.col *= 1. - .55 * dirt; return;
    }
    vec3 paint = p.y < .1 ? hex(0x5B2420) : hex(0x8F989D); m = painted(seed, paint, .42, vec3(.5, .5, .49), edge, dirt, .25); return;
  }
  if (id == 2) { m = painted(seed, hex(0xA9B0B2), .4, vec3(.5, .5, .49), edge, dirt, .3); return; }
  if (id == 3) { m = worn(seed, vec3(.2, .2, .21), .34); return; }
  if (id == 4) { m = brass(seed); return; }
  if (id == 5) { m = plain(vec3(.012), .9); return; }
  m = plain(vec3(.012, .02, .03), .08); m.coat = 1.; m.coatRough = .04;
}
`;

/** The sea: dark water with a light swell, cast in clear resin. f = height of the surface at q. */
export const WATER = `
float swell(vec2 q) {
  vec2 w = q + .8 * vec2(noise(vec3(q * .33, 1.)), noise(vec3(q * .33, 2.)));
  float a = 1. - abs(noise(vec3(w * vec2(.55, .8), 4.))), b = 1. - abs(noise(vec3(w.yx * 1.5 + 9., 6.)));
  return .05 * a * a + .022 * b * b + .006 * noise(vec3(w * 5., 8.));
}
Mat water(vec3 p) {
  float h = swell(p.xz) / .078, deep = .5 + .5 * fbm(vec3(p.xz * .16, 3.), 3);
  vec3 c = mix(hex(0x06263B), hex(0x0E4A63), clamp(.25 + .55 * deep, 0., 1.)); c = mix(c, hex(0x2F8195), .55 * smoothstep(.62, 1.05, h));
  Mat m = plain(c, .26); m.coat = 1.; m.coatRough = .07; return m;
}
`;
