// A fully geared figure, 186 cm, feet on y = 0, facing +z, rifle held low across the
// chest. The face is covered, so it is nobody in particular. Needs rifle and helmet
// from battle.mjs in the same scene.
// Ids: 40 jacket and trousers, 41 vest, 42 boots, 43 gloves, 44 scarf, 45 hard pads, 46 metal, 47 soles, 48 pack.

// Where the rifle lies: its butt in the shoulder, its muzzle down to the figure's left.
const ANGLE = -0.9; const BUTT = [-17, 141, 19.5];
const c = Math.cos(ANGLE); const s = Math.sin(ANGLE);
export const rifleToWorld = ([x, y, z]) => [BUTT[0] + x * c - y * s, BUTT[1] + x * s + y * c, BUTT[2] + z];
const v = (a) => `vec3(${a.map((n) => Number(n).toFixed(2)).join(', ')})`;
const gripWrist = rifleToWorld([21.6, -9.6, 2.2]); const foreWrist = rifleToWorld([51, -11.2, -2.5]);

export const soldier = {
  shapes: {},
  glsl: `
vec3 toRifle(vec3 p) { vec3 q = p - ${v(BUTT)}; return vec3(q.x * ${c.toFixed(5)} + q.y * ${s.toFixed(5)}, -q.x * ${s.toFixed(5)} + q.y * ${c.toFixed(5)}, q.z); }
const vec3 HEAD = vec3(0., 172., 2.);
vec3 toHelmet(vec3 p) { vec3 q = p - HEAD; q.yz = rot(.06) * q.yz; q.xz = rot(-.16) * q.xz; return q; }
float folds(vec3 q, float k) { // creases of heavy cloth: sharp ridges, soft valleys
  vec3 w = q * vec3(.075, .13, .075) * k; w += .55 * vec3(noise(w * 1.7), noise(w * 1.7 + 9.), noise(w * 1.7 + 21.));
  float a = 1. - abs(noise(w * 1.35 + 3.)), b = 1. - abs(noise(w * 2.9 + 11.)); return a * a * .72 + b * b * .20 - .45;
}
float creased(float d, vec3 q, float k, float h) { return d > 3. ? d - .5 * h : d - h * folds(q, k); }
float torsoShape(vec3 p) { float d = sdEllipsoid(p - vec3(0., 133., -1.), vec3(19.5, 22., 12.6)); d = smin(d, sdEllipsoid(p - vec3(0., 108., 0.), vec3(16., 19., 11.)), 9.); return smin(d, sdCapsule(p, vec3(-13., 148., -2.), vec3(13., 148., -2.), 6.6), 7.); }
float legShape(vec3 p, vec3 hip, vec3 knee, vec3 ankle) {
  float d = sdCone2(p, hip, knee, 10.4, 7.9); d = smin(d, sdCone2(p, knee, ankle + vec3(0., 12., 0.), 7.7, 7.5), 4.); return smin(d, sdTorus(p - ankle - vec3(0., 13., -.5), 4.6, 2.9), 3.);
}
vec2 boot(vec3 p, vec3 ankle, float turn) {
  vec3 f = p - vec3(ankle.x, 0., ankle.z); f.xz = rot(turn) * f.xz; if (f.y > 30.) return vec2(f.y - 24., 42.);
  float d = sdCone2(f, vec3(0., 9., -.6), vec3(0., 26., -1.2), 5., 6.1); d = smin(d, sdEllipsoid(f - vec3(0., 5.2, 8.), vec3(5., 4.3, 11.6)), 5.); d = smin(d, sdRound(f - vec3(0., 4.6, -2.2), vec3(4.1, 4.4, 4.6), 2.6), 3.); d = max(d, 2.2 - f.y);
  vec2 r = vec2(d, 42.);
  vec2 sp = f.xz - vec2(0., 5.4); float w = mix(3.9, 5.3, smoothstep(-8., 8., sp.y)); float so = sdRound2(sp, vec2(w, 14.6), 4.4); so += .35 * step(fract(sp.y * .42), .3) * step(f.y, 1.6); r = U(r, vec2(extrude(so, f.y - 1.45, 1.45, .35), 47.));
  float lace = 1e3; for (int i = 0; i < 5; i++) { float t = float(i); vec3 l = f - vec3(0., 10.4 + t * 2.6, 6.2 - t * .42 + .9 * step(t, .5)); lace = min(lace, sdCapsule(vec3(abs(l.x), l.yz), vec3(0., 0., .3), vec3(2.6, 1.1, -1.1), .34)); } r = U(r, vec2(lace, 44.));
  return r;
}
vec2 soldier(vec3 p) {
  // the box must hold every part: the right elbow reaches x = -46, and a ray let in there would stop inside the sleeve
  float bb = sdBox(p - vec3(4., 93., -2.), vec3(54., 96., 36.)); if (bb > 6.) return vec2(bb, 40.);
  vec3 a = vec3(abs(p.x), p.yz); vec2 r = vec2(1e3, 40.); float sdw = p.x < 0. ? -1. : 1.;
  const vec3 hR = vec3(-9.5, 95., 0.), kR = vec3(-14., 51., 1.), aR = vec3(-18., 10., -7.), hL = vec3(9.5, 95., 0.), kL = vec3(15.5, 52., 6.), aL = vec3(18., 10., 4.);
  const vec3 eR = vec3(-38., 120., 1.), wR = ${v(gripWrist)}, eL = vec3(35., 118., 4.), wL = ${v(foreWrist)};
  if (p.y < 106.) {
    float leg = min(legShape(p, hR, kR, aR), legShape(p, hL, kL, aL)); leg = smin(leg, sdEllipsoid(p - vec3(0., 97., -1.), vec3(17.6, 12.5, 12.4)), 5.);
    leg = creased(leg, p + sdw * 40., 1., 1.0 * smoothstep(106., 92., p.y)); r = U(r, vec2(leg * .74, 40.));
    float pk = sdRound(vec3(a.x - 20.6, p.y - 74., p.z - 1.), vec3(2.6, 8., 6.4), 1.6); pk = min(pk, sdRound(vec3(a.x - 20.9, p.y - 81., p.z - 1.), vec3(2.8, 2., 6.9), .9)); r = U(r, vec2(creased(pk, p * 1.6, 1., .35) * .9, 40.)); // cargo pockets
    if (p.y < 34.) { r = U(r, boot(p, aR, .42)); r = U(r, boot(p, aL, -.30)); }
    // knee pads: a ribbed shell with two straps
    for (int i = 0; i < 2; i++) { vec3 k = i == 0 ? kR : kL, q = p - k - vec3(0., 0., 4.6); q.xz = rot(i == 0 ? .22 : -.2) * q.xz; float sh0 = sdEllipsoid(q, vec3(7., 9., 5.4)); float pad = max(abs(sh0) - .55, -q.z + .2); pad -= .22 * smoothstep(.5, .2, abs(abs(q.y) - 3.2)) ; r = U(r, vec2(pad * .9, 45.));
      float l = legShape(p, i == 0 ? hR : hL, k, i == 0 ? aR : aL); r = U(r, vec2(max(abs(l - .9) - .28, abs(abs(p.y - k.y) - 5.6) - 1.15), 41.)); }
    // holster on the right thigh, belt
    vec3 ho = p - vec3(-21.5, 82., 3.); ho.xy = rot(-.09) * ho.xy; r = U(r, vec2(sdRound(ho, vec3(2.5, 9.5, 4.6), 1.6), 45.)); r = U(r, vec2(sdRound(ho - vec3(0., 10.5, -1.), vec3(1.7, 3.2, 2.6), 1.), 45.));
    float l = legShape(p, hR, kR, aR); r = U(r, vec2(max(abs(l - 1.2) - .3, abs(abs(p.y - 79.) - 4.6) - 1.2), 41.));
  }
  if (p.y > 88.) {
    float t0 = torsoShape(p), t = creased(t0, p * 1.1 + 70., 1., .9);
    float arms = smin(sdCone2(p, vec3(-20., 147., -2.), eR, 7.6, 6.2), sdCone2(p, eR, wR, 6.2, 4.7), 3.); arms = min(arms, smin(sdCone2(p, vec3(20., 147., -2.), eL, 7.6, 6.2), sdCone2(p, eL, wL, 6.2, 4.7), 3.));
    arms = creased(arms, p * 1.25 - sdw * 30., 1.1, .95); r = U(r, vec2(smin(t, arms, 5.) * .72, 40.));
    // vest: the body's own shape, thicker, cut out for the arms
    float vs = t0 - 2.1; vs = smax(vs, abs(p.y - 124.) - 20.5, 1.2); vs = smax(vs, -sdEllipsoid(a - vec3(25., 143., 0.), vec3(12., 17., 30.)), 1.5); vs = smax(vs, -sdEllipsoid(p - vec3(0., 152., 9.), vec3(8.5, 9.5, 9.)), 1.5);
    float plate = sdRound(p - vec3(0., 130., 12.6 - .012 * p.x * p.x), vec3(12.6, 14., 2.2), 1.8); vs = smin(vs, plate, 1.4);
    float row = abs(fract(p.y / 3.8) - .5) * 3.8; vs -= .22 * smoothstep(.75, .5, abs(row - .95)) * step(p.y, 141.); r = U(r, vec2(vs * .85, 41.));
    float strap = max(abs(t0 - 2.6) - .8, max(abs(a.x - 10.6) - 3.1, 138. - p.y)); r = U(r, vec2(strap, 41.));
    // three magazine pouches, a radio, a small kit bag
    for (int i = 0; i < 3; i++) { float x = float(i - 1); vec3 q = p - vec3(x * 9.1, 111., 17.4 - abs(x) * 1.7); q.xz = rot(x * .20) * q.xz; float b = sdRound(q, vec3(4.1, 8.2, 2.7), 1.1); b = min(b, sdRound(q - vec3(0., 6.2, .35), vec3(4.35, 3.2, 2.9), .9)); r = U(r, vec2(b, 41.)); r = U(r, vec2(sdRound(q - vec3(0., 4.4, 3.3), vec3(1.2, .8, .35), .25), 46.)); }
    vec3 ra = p - vec3(13.6, 139., 11.4); ra.xz = rot(.35) * ra.xz; r = U(r, vec2(sdRound(ra, vec3(2.9, 5.6, 2.2), .7), 45.)); r = U(r, vec2(sdCapsule(ra, vec3(-1.6, 5., 0.), vec3(-1.9, 19., -1.), .42), 47.)); r = U(r, vec2(sdCyl(ra - vec3(1.3, 6., 0.), .8, .8, .15), 46.));
    // belt with a buckle
    float be = max(abs(t0 - 1.6) - .5, abs(p.y - 98.5) - 2.3); r = U(r, vec2(be, 41.)); vec3 bu = p - vec3(0., 98.5, 13.2); r = U(r, vec2(max(sdRound(bu, vec3(3.4, 2.7, .6), .5), -sdBox(bu, vec3(2.2, 1.5, 2.))), 46.));
    // elbow pads: solid and cut inside the arm
    for (int i = 0; i < 2; i++) { vec3 e = i == 0 ? eR : eL; float sx = i == 0 ? -1. : 1.; vec3 q = p - e - vec3(sx * 1.2, -.8, -.6); float el = max(sdEllipsoid(q, vec3(6.3, 7.4, 6.6)), -q.x * sx - .5); r = U(r, vec2(el * .9, 45.)); }
    // gloves: the right on the grip, the left under the fore-end
    vec3 g = toRifle(p); float h1 = sdEllipsoid(g - vec3(24.6, -8.4, 2.3), vec3(3.5, 4.9, 2.5)); h1 = smin(h1, sdCapsule(g, vec3(23., -9.4, 2.6), toRifle(wR), 3.5), 2.5);
    for (int i = 0; i < 3; i++) { float y = -6.7 - float(i) * 2.05; h1 = smin(h1, sdCapsule(g, vec3(26.4 - float(i) * .7, y, 2.7), vec3(30.2 - float(i) * .8, y - .5, .9), 1.12), .55); } h1 = smin(h1, sdCapsule(g, vec3(26.6, -4.9, 2.9), vec3(31.9, -5.3, 1.8), 1.05), .6);
    float h2 = sdEllipsoid(g - vec3(54.2, -5., -.2), vec3(5.2, 2.5, 3.6)); h2 = smin(h2, sdCapsule(g, vec3(53., -6., -.6), toRifle(wL), 3.5), 2.5);
    for (int i = 0; i < 4; i++) { float x = 51. + float(i) * 2.15; h2 = smin(h2, sdCapsule(g, vec3(x, -4.6, 2.1), vec3(x + .2, -1.4, 3.6), 1.12), .55); h2 = smin(h2, sdCapsule(g, vec3(x + .2, -1.4, 3.6), vec3(x + .3, 1.1, 3.05), 1.02), .4); }
    r = U(r, vec2(creased(min(h1, h2), p * 3.2, 1., .16), 43.));
    // cuffs
    r = U(r, vec2(max(sdCone2(p, eR, wR, 6.7, 5.1), abs(dot(p - mix(eR, wR, .86), normalize(wR - eR))) - 1.6), 41.)); r = U(r, vec2(max(sdCone2(p, eL, wL, 6.7, 5.1), abs(dot(p - mix(eL, wL, .86), normalize(wL - eL))) - 1.6), 41.));
    // scarf, wound twice
    float sc = sdEllipsoid(p - vec3(0., 154., .5), vec3(12.2, 7.6, 11.4)); sc = smin(sc, sdTorus((p - vec3(0., 152., 2.)) * vec3(1., 1., .92), 9.4, 3.3), 2.); sc = smin(sc, sdEllipsoid(p - vec3(-2., 148., 11.5), vec3(6.5, 6., 3.4)), 3.); sc = smin(sc, sdCapsule(p, HEAD + vec3(0., -2., -1.), HEAD + vec3(0., -14., 0.), 9.3), 3.);
    sc = creased(sc, p.yxz * vec3(2.2, .7, .7) + 33., 1.1, 1.5); r = U(r, vec2(sc * .62, 44.));
    // pack with a lid, side pockets, a bed roll
    vec3 k = p - vec3(0., 130., -22.5); if (p.z < -4.) { float b = sdRound(k, vec3(15.5, 22., 8.8), 4.2); b = smin(b, sdRound(k - vec3(0., 19., -.6), vec3(16., 5.6, 9.6), 3.8), 1.4); b = smin(b, sdRound(vec3(abs(k.x) - 17.5, k.y + 6., k.z), vec3(3.6, 10., 6.), 2.4), 1.2); b = smin(b, sdRound(k - vec3(0., -5., -9.6), vec3(10.5, 10., 3.2), 2.2), 1.2);
      b = creased(b, p * 1.3 + 5., 1., .6); r = U(r, vec2(b * .8, 48.)); r = U(r, vec2(creased(sdCyl((k - vec3(0., -25.5, -1.)).yxz, 20., 6.2, 1.2), p * 1.8, 1., .35), 40.));
      r = U(r, vec2(max(abs(b) - .35, min(abs(abs(k.x) - 8.) - 1.2, 1e3)), 41.)); r = U(r, vec2(max(sdCyl((k - vec3(0., -25.5, -1.)).yxz, 20., 6.75, .3), abs(abs(k.x) - 11.) - 1.2), 41.)); }
  }
  return r;
}
float soldierRelief(int id, vec3 q) {
  if (id == 40) return .022 * weaveHeight(vec2(q.x + q.z, q.y), 5.5);
  if (id == 41) return .03 * weaveHeight(vec2(q.x + q.z * .7, q.y), 3.6);
  if (id == 48) return .035 * weaveHeight(vec2(q.x + q.z, q.y), 2.8);
  if (id == 44) return .045 * weaveHeight(vec2(q.x + q.z, q.y + .3 * q.x), 2.2);
  if (id == 42) return .03 * leatherHeight(q, 2.6);
  if (id == 43) return .018 * leatherHeight(q, 4.);
  return .006 * fbm(q * 3., 3);
}
void soldierSurface(int id, vec3 q, vec3 p, vec3 n, inout Mat m) {
  float f = fbm(q * .07, 4), g = fbm(q * .5, 3), cv = cavity(p, n, 1.2), e = edgeWear(p, n, 1.1);
  if (id == 40) { vec3 c0 = q.y > 100. ? hex(0x5E563F) : hex(0x6E6146); m = plain(c0 * (.88 + .45 * f), .88); m.col = mix(m.col, hex(0x3A2E1E), .5 * smoothstep(40., 8., q.y) * (.5 + f)); m.col *= 1. + .22 * e; m.spec = .25; }
  else if (id == 41) { m = plain(hex(0x2B2A26) * (.9 + .5 * f), .8); m.col *= 1. + .5 * e; m.spec = .35; }
  else if (id == 48) { m = plain(hex(0x4A4433) * (.9 + .4 * f), .85); m.col *= 1. + .3 * e; m.spec = .3; }
  else if (id == 42) { m = plain(hex(0x4B3522) * (.8 + .5 * g), .5); m.col = mix(m.col, hex(0x8A6B45), .4 * e); m.col = mix(m.col, hex(0x6F5E45), .45 * smoothstep(9., 1., q.y)); m.coat = .15; }
  else if (id == 43) { m = plain(hex(0x2A2420) * (1. + .5 * g), .58); m.col *= 1. + .6 * e; }
  else if (id == 44) { m = plain(hex(0x9A7429) * (.85 + .5 * g), .9); m.col *= .72 + .5 * weaveHeight(vec2(q.x + q.z, q.y + .3 * q.x), 2.2); m.spec = .2; }
  else if (id == 45) { m = plain(hex(0x23231F) * (1. + .4 * g), .46); m.col = mix(m.col, vec3(.2, .19, .17), .5 * smoothstep(.4, .9, e + .4 * g)); }
  else if (id == 46) m = worn(q, vec3(.34, .31, .25), .34);
  else m = rubber(q, vec3(.022));
  m.col *= 1. - .5 * cv;
}`,
};
