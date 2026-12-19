// One domino, shared by the pictures of the board (domino.mjs) and the cover
// (domino-cover.mjs). 50 x 25 x 10 mm of ivory-coloured resin: drilled round
// pips lacquered black, a cut line across the middle, a domed brass pin on it.
// Local axes: x along the tile (end `a` at -x), y up from its underside, z across.
export const TILE = `
const vec3 TILE_HALF = vec3(2.5, .5, 1.25);
/** Distance to the middle of the nearest pip of one end; q.x runs along the tile. */
float pips(vec2 q, int v) {
  float d = 1e5; vec2 c = vec2(v == 6 ? .72 : .66, .64);
  if (v == 1 || v == 3 || v == 5) d = length(q);
  if (v == 2 || v == 3) d = min(d, min(length(q - c), length(q + c)));
  if (v >= 4) d = min(d, length(abs(q) - c));
  if (v == 6) d = min(d, length(vec2(q.x, abs(q.y) - c.y)));
  return d;
}
float pipAt(vec3 p, int a, int b) { return pips(vec2(abs(p.x) - 1.25, p.x < 0. ? -p.z : p.z), p.x < 0. ? a : b); }
/** x = distance, y = 1 the tile, 2 the pin. */
vec2 tileFace(vec3 p, int a, int b) {
  float d = extrude(sdRound2(p.xz, TILE_HALF.xz, .27), p.y - .5, .5, .13);
  if (d > .25 || p.y < .6) return vec2(d, 1.);
  float q = pipAt(p, a, b);
  d = smax(d, -sdCyl(vec3(q, p.y - 1.02, 0.), .14, .25, .12), .03); // a drilled hollow with a round floor
  d = smax(d, .062 - length(vec3(p.x, p.y - 1.02, max(0., abs(p.z) - .9))), .025);
  return U(vec2(d, 1.), vec2(sdEllipsoid(p - vec3(0., .985, 0.), vec3(.2, .095, .2)), 2.));
}
Mat resin(vec3 p, float seed) {
  vec3 q = p + vec3(seed * 7.3, 0., seed * 3.1); float cloud = fbm(q * vec3(.5, .9, .9), 3), rub = fbm(q * vec3(2.1, 3., 2.6), 4);
  Mat m = plain(vec3(.90, .69, .43) * (1. + .05 * cloud + .04 * (hash1(seed) - .5)), clamp(.34 + .1 * rub, .2, .6));
  m.col *= mix(vec3(1.), vec3(1., .975, .93), hash1(seed + 4.)); m.sss = .06; m.coat = .55; m.coatRough = .13 + .05 * abs(rub); return m;
}
Mat lacquer(vec3 p) { Mat m = plain(vec3(.008, .0065, .0055), .42); m.spec = .25; m.coat = .6; m.coatRough = .16 + .06 * abs(fbm(p * 5., 3)); return m; }
void tileSurface(vec3 p, int id, int a, int b, float seed, inout Mat m) {
  if (id == 2) { m = brass(p * 2. + seed); m.col *= 1. - .5 * smoothstep(.13, .2, length(p.xz)); return; }
  m = resin(p, seed);
  float q = pipAt(p, a, b);
  if (p.y > .8 && q < .27) { float in_ = 1. - smoothstep(.224, .234, q + .003 * noise(vec3(p.xz * 9., seed))); Mat k = lacquer(p); m.col = mix(m.col, k.col, in_); if (in_ > .5) m = k; }
  if (p.y > .8) { float line = (1. - smoothstep(.02, .06, abs(p.x))) * (1. - smoothstep(.9, .95, abs(p.z))); m.col *= mix(vec3(1.), vec3(.10, .07, .045), line); if (line > .5) m.sss = 0.; }
}`;
