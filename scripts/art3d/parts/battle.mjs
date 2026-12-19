// Gear for the PUBG Mobile pages: original models built from the sizes of real
// things (an AKM-pattern rifle, a steel visor helmet, a cast-iron pan), in
// centimetres. No game artwork and no logos are used.
// Each part gives `shapes` and `glsl` to put into a scene.

const join = (...parts) => ({ shapes: Object.assign({}, ...parts.map((p) => p.shapes)), glsl: parts.map((p) => p.glsl).join('\n') });
export { join };

// ---------- the rifle: 88 cm, butt at x = 0, muzzle at x = 88, bore on y = 0; the right side faces +z ----------
// Ids: 10 blued steel, 11 laminated wood, 12 bare steel, 13 grip.
export const rifle = {
  shapes: {
    R_STOCK: { box: [-2, -8, 30, 30], d: 'M22.6-1.5C17-1.9 8-.5 1.1.5C.2.6-.1 1-.1 1.8L.2 13.2C.3 14 .9 14.3 1.8 14C8 11.4 13.6 8 17.8 5.6C19.3 4.8 21 4.7 22.6 4.7Z' },
    R_RECEIVER: { box: [18, -14, 34, 34], d: 'M21.2-1.9H46.8V2.2L45.4 4.5H36.4L35.8 4.9H22L21.2 4.2Z' },
    R_MAG: { box: [30, 1, 28, 28], d: 'M35.5 3.4H43.1C43.5 9.4 46 15.6 51.2 20.6L51.6 21.5L46.2 26.2L45.2 26C39.3 20.2 36.1 12.4 35.5 3.4Z' },
    R_MAGRIB: { box: [30, 1, 28, 28], d: [{ d: 'M37.7 8.2C38.9 14 41.5 19.4 45.8 23.8M39.4 7.6C40.5 13.2 43.1 18.4 47.5 22.8M41.2 7C42.2 12.2 44.6 17.2 49 21.6', stroke: 0.62 }] },
    R_GRIP: { box: [18, 2, 16, 16], d: 'M25.6 3.6H30.4C30.3 5.8 29.2 6.8 28.9 8.4C28.5 10.6 27.5 12.8 26.7 14.8C26.1 15.7 22.4 15 21.5 13.9C21.7 12.2 23.1 9.4 23.9 7.4C24.5 6 25.2 4.9 25.6 3.6Z' },
    R_GUARD: { box: [26, 2, 14, 14], d: [{ d: 'M30.4 4.4C30 7.4 30.9 8.1 32.3 8.1H35.4', stroke: 0.34 }, { d: 'M32.3 4.4C32 5.6 32.9 6.4 33.5 7.2', stroke: 0.6 }] },
    R_FORE: { box: [42, -10, 22, 22], d: 'M46.7-1H60.8V1.7C59 2.1 57.8 3.3 54.9 3.4C52.4 3.4 51.2 2.5 49.7 2.5L46.7 3.7Z' },
    R_FRONT: { box: [74, -9, 12, 12], d: 'M78.6 1.1H82.8V-.9L81.9-2.4L82.3-6L81.1-6.3L80.3-3.4L79-1.5Z' },
    R_REAR: { box: [40, -9, 14, 14], d: 'M42.9-1.4V-4.3L44.4-4.9L50.6-3.9L51.2-2.2V1H48.6L47-1.4Z' },
    R_GAS: { box: [56, -8, 14, 14], d: 'M60.9 1H66.2V-1L64.9-1.7L64.3-3.8H60.9Z' },
    R_LEVER: { box: [20, -12, 26, 26], d: 'M24.2-.9L26.3-1.6L41-1.5L41.6-.8L41.2-.3L27.6.5L26 1.5L24.4.9Z' },
  },
  glsl: `
vec2 rifle(vec3 p) {
  float bb = sdBox(p - vec3(44., -8., 0.), vec3(45., 19., 4.6)); if (bb > 3.) return vec2(bb, 10.);
  vec2 q = vec2(p.x, -p.y); vec3 a = vec3(p.xy, abs(p.z)); vec2 r;
  // steel: receiver, ribbed cover, trunnion
  float rec = extrude(sh(SH_R_RECEIVER, q), p.z, 1.62, .14);
  rec = min(rec, length(a - vec3(44.6, 1.1, 1.62)) - .24); rec = min(rec, length(a - vec3(44.6, -2.7, 1.62)) - .24); rec = min(rec, length(a - vec3(23.4, -2.9, 1.62)) - .24); rec = min(rec, length(a - vec3(29.4, -3.7, 1.62)) - .2);
  rec = max(rec, -sdRound(p - vec3(39.4, -2.5, 1.9), vec3(1.5, 1.1, .5), .4));                                   // dimple over the magazine
  float rib = smoothstep(.45, .2, abs(abs(abs(p.x - 32.6) - 5.2) - 2.6) ) * .09;
  float cover = max(sdRound2(vec2(p.z, p.y - 1.7), vec2(1.58 + rib, 2.35 + rib), 1.5), abs(p.x - 32.4) - 10.9); cover = smax(cover, abs(p.x - 32.4) - 10.9, .3);
  cover = max(cover, -sdRound(p - vec3(37.5, 1.95, 1.9), vec3(3.9, .78, .55), .3));                                // ejection port
  float steel = min(rec, cover);
  // barrel, gas tube, muzzle, rod, sights
  float bar = sdCyl((p - vec3(64., 0., 0.)).yxz, 19.5, .78, .05); bar = min(bar, sdCyl((p - vec3(85., 0., 0.)).yxz, 2.6, 1.12, .12));
  bar = max(bar, dot(p - vec3(86.9, 0., 0.), normalize(vec3(1., .85, 0.))));                                       // slanted muzzle
  bar = max(bar, -sdCyl((p - vec3(88., 0., 0.)).yxz, 3., .46, .02));
  bar = min(bar, sdCyl((p - vec3(56., 2.55, 0.)).yxz, 8.2, .86, .05)); bar = min(bar, sdCyl((p - vec3(71., -1.55, 0.)).yxz, 13., .24, .05));
  steel = min(steel, bar);
  steel = min(steel, max(extrude(sh(SH_R_FRONT, q), p.z, 1.05, .12), -max(2.6 - p.y, abs(p.z) - .72))); steel = min(steel, sdCapsule(p, vec3(81., 2., 0.), vec3(81.2, 5.1, 0.), .17));
  steel = min(steel, extrude(sh(SH_R_REAR, q), p.z, 1.12, .16)); steel = min(steel, sdRound(vec3(rot(-.07) * (p.xy - vec2(47., 4.75)), p.z), vec3(3.4, .16, .62), .06));
  steel = min(steel, extrude(sh(SH_R_GAS, q), p.z, .98, .16)); steel = min(steel, sdCyl((p - vec3(60.9, -.1, 0.)).yxz, .55, 2.05, .15));
  steel = min(steel, sdCyl((p - vec3(47., -.2, 0.)).yxz, .5, 2.25, .15));
  // magazine with pressed ribs
  float mag = extrude(sh(SH_R_MAG, q), p.z, 1.24, .28) ; mag -= .13 * smoothstep(.16, -.12, sh(SH_R_MAGRIB, q)) * step(.8, a.z); mag = min(mag * .9, extrude(abs(sh(SH_R_MAG, q) + .1) - .16, p.z, 1.36, .1) + step(q.y, 24.4) * 1e3);
  steel = min(steel, mag);
  steel = min(steel, extrude(sh(SH_R_GUARD, q), p.z, .62, .12));
  steel = min(steel, extrude(sh(SH_R_LEVER, q), p.z - 1.86, .13, .06)); steel = min(steel, sdCyl((p - vec3(25.4, 0., 1.9)).xzy, .28, .85, .1));
  steel = min(steel, max(extrude(sh(SH_R_STOCK, q) - .02, p.z, 1.95, .5), p.x - .55));                              // butt plate
  steel = min(steel, sdTorus((p - vec3(4.4, -11.9, 0.)).xzy, 1.05, .16));                                           // sling loop
  r = vec2(steel * .92, 10.);
  // bolt and its handle, bare
  float bolt = sdCyl((p - vec3(37.2, 1.9, 0.)).yxz, 4.6, 1.3, .1); bolt = min(bolt, sdCapsule(p, vec3(40.4, 1.7, 1.2), vec3(40.1, 1.8, 3.5), .36)); bolt = min(bolt, sdSphere(p - vec3(40.1, 1.8, 3.6), .46));
  r = U(r, vec2(bolt, 12.));
  // wood: stock swells to the butt, fore-end is oval, upper guard wraps the tube
  float w = mix(2.02, 1.5, smoothstep(2., 21., p.x));
  float st = max(extrude(sh(SH_R_STOCK, q), p.z, w, 1.1), .6 - p.x);
  float fo = extrude(sh(SH_R_FORE, q), p.z, 2.28 + .22 * smoothstep(4., 0., abs(p.x - 55.)), .95); fo = max(fo, -sdRound(vec3(p.x - 54.5, p.y - .2, a.z - 2.6), vec3(4.6, .42, .45), .3));
  float up = max(sdCyl((p - vec3(54.6, 2.45, 0.)).yxz, 5.2, 1.82, .4), 1.05 - p.y);
  r = U(r, vec2(min(st, min(fo, up)), 11.));
  float gr = extrude(sh(SH_R_GRIP, q), p.z, 1.42, .8); r = U(r, vec2(gr, 13.));
  return r;
}
float rifleRelief(int id, vec3 q) {
  if (id == 11) return .010 * noise(vec3(q.x * 1.4, q.y * 16., q.z * 16.)) + .02 * smoothstep(.55, .9, noise(q * vec3(.9, 3., 3.) + 4.));
  if (id == 13) { vec2 c = rot(.35) * q.xy * 2.6; return .05 * max(abs(fract(c.x) - .5), abs(fract(c.y) - .5)) * step(abs(sh(SH_R_GRIP, vec2(q.x, -q.y)) + 1.4), .95); }
  return .004 * fbm(q * 3.5, 3) + .0016 * noise(vec3(q.x * 5., q.y * 60., q.z * 60.));
}
void rifleSurface(int id, vec3 q, vec3 p, vec3 n, inout Mat m) {
  if (id == 11) { // laminated birch under old varnish
    float lam = smoothstep(.36, .5, abs(fract(q.z * 4.2 + .05 * fbm(q * .6, 3)) - .5)); m = wood(q.xzy * vec3(.8, 1., 1.), hex(0x945228), hex(0x6E3919), 2.3, .4, .7);
    m.col *= mix(1., .72, lam); float w = edgeWear(p, n, .9) * smoothstep(-.1, .5, fbm(q * .9, 4)); m.col = mix(m.col, hex(0xC78B55), .55 * w); m.coat *= 1. - .7 * w; m.rough += .15 * w;
    m.col *= 1. - .6 * cavity(p, n, .5);
  } else if (id == 13) { m = plain(hex(0x2A1410) * (1. + .3 * fbm(q * 1.7, 3)), .38); m.coat = .4; m.coatRough = .2; }
  else if (id == 12) m = steel(q);
  else { // blued steel: nearly black, bare on the corners that touch hands and slings
    float e = edgeWear(p, n, .22), f = fbm(q * 2.1, 4), w = smoothstep(.42, .8, e + .35 * f), s = smoothstep(.62, .75, noise(q * vec3(1.3, 22., 9.)) + .25 * f);
    m = metalOf(mix(vec3(.105, .108, .118), vec3(.50, .49, .47), clamp(w + .22 * s, 0., 1.)), clamp(.36 + .14 * f - .08 * w, .12, .7)); m.col *= 1. - .5 * cavity(p, n, .3);
  }
}`,
};

// ---------- the helmet: painted steel dome, hinged visor with a thick glass slit; looks to +z, brow on y = 0 ----------
// Ids: 20 painted steel, 21 glass, 22 rubber, 23 bare steel, 24 webbing.
export const helmet = {
  shapes: {},
  glsl: `
vec2 helmet(vec3 p) {
  float bb = length(p - vec3(0., -1., 0.)) - 21.; if (bb > 3.) return vec2(bb, 20.);
  vec3 a = vec3(abs(p.x), p.yz);
  // dome with a brow line and a longer back
  float o = sdEllipsoid(p - vec3(0., -.6, -.6), vec3(12.7, 13.6, 14.6)), dome = abs(o) - .42;
  float low = -8.6 - 1.4 * smoothstep(2., -10., p.z) + 1.2 * smoothstep(9., 13., a.x) - p.y; dome = smax(dome, low, .5);
  float face = max(sdRound2(vec2(a.x, p.y + 8.), vec2(9.6, 9.4), 3.5), 3. - p.z); dome = smax(dome, -face, .5);
  vec2 r = vec2(dome, 20.);
  r = U(r, vec2(max(abs(o + .75) - .5, low + .5), 22.)); // liner
  // rolled rim
  float edge = length(vec2(o, low + .1)) - .52; edge = max(edge, -face - .4); r = U(r, vec2(edge, 22.));
  // visor: a second shell in front
  float v = sdEllipsoid(p - vec3(0., -1.6, .9), vec3(13.9, 13.2, 15.4)); vec2 uv = vec2(atan(p.x, p.z) * 14.6, p.y);
  float plate = sdRound2(uv - vec2(0., -2.5 - .012 * uv.x * uv.x * .25), vec2(19.4, 7.4), 3.2), slit = sdRound2(uv - vec2(0., -.4), vec2(9.6, 1.95), .7);
  float vis = smax(abs(v) - .5, plate, .35); vis = smax(vis, -slit, .25);
  vis = smin(vis, smax(abs(v - .45) - .5, abs(slit - .75) - .62, .35), .25);                                        // frame around the slit
  vis = smin(vis, smax(abs(v - .2) - .42, abs(plate + .7) - .42, .3), .3);                                          // pressed border
  r = U(r, vec2(vis, 20.));
  r = U(r, vec2(max(abs(v + .1) - .28, slit - .2), 21.));
  // hinge discs, bolts, latch
  vec3 h = a - vec3(13.5, 2.1, 1.); r = U(r, vec2(sdCyl(h.yxz, 1., 2.5, .35), 20.)); r = U(r, vec2(sdCyl((h - vec3(1., 0., 0.)).yxz, .42, 1.1, .2), 23.)); r = U(r, vec2(max(sdCyl((h - vec3(1.4, 0., 0.)).yxz, .2, .75, .06), .16 - abs(h.y + .4 * h.z)), 23.));
  vec3 e = a - vec3(12.4, -5.6, -2.4); r = U(r, vec2(sdCyl(e.yxz, 1.7, 3.9, .9), 20.));               // ear cups
  r = U(r, vec2(sdTorus((e - vec3(1.45, 0., 0.)).yxz, 2.5, .22), 22.));
  for (int i = 0; i < 5; i++) { float t = float(i) * .46 - .92; r = U(r, vec2(length(p - vec3(sin(t) * 11.2, 6.3, cos(t) * 12.85 - .6)) - .46, 23.)); }
  for (int i = 0; i < 3; i++) { float t = 2.05 + float(i) * .36; r = U(r, vec2(length(a - vec3(sin(t) * 11.35, -7.2, cos(t) * 13.05 - .6)) - .42, 23.)); }
  vec3 k = p - vec3(12.4, -6.6, 8.6); k.xz = rot(-.95) * k.xz; r = U(r, vec2(sdRound(k, vec3(1.5, .62, .5), .2), 23.));
  // chin strap
  float str, d2 = abs(length((p.xy - vec2(0., -8.)) * vec2(1., 1.18)) - 9.4) - .14; str = max(max(d2, abs(p.z - 1.6 - .12 * (p.y + 8.)) - 1.05), p.y + 8.2); r = U(r, vec2(str, 24.));
  return vec2(r.x * .86, r.y);
}
float helmetRelief(int id, vec3 q) {
  if (id == 24) return .05 * weaveHeight(q.xz, 4.);
  if (id == 22) return .01 * noise(q * 18.);
  return .012 * fbm(q * 1.1, 3) + .006 * fbm(q * 9., 2);
}
void helmetSurface(int id, vec3 q, vec3 p, vec3 n, inout Mat m) {
  if (id == 21) { m = plain(vec3(.012, .016, .015), .06); m.coat = 1.; m.coatRough = .03; }
  else if (id == 22) m = rubber(q, vec3(.018));
  else if (id == 23) m = worn(q, vec3(.3, .29, .27), .34);
  else if (id == 24) { m = plain(hex(0x3D3B2C) * (.8 + .4 * weaveHeight(q.xz, 4.)), .85); m.spec = .3; }
  else { // field paint over steel, scraped along the corners, a few long scars
    float e = edgeWear(p, n, .5), dirt = cavity(p, n, 1.1), sc = smoothstep(.88, .95, noise(vec3(dot(q, vec3(.7, .5, .2)) * .35, dot(q, vec3(-.5, .8, .3)) * 5., q.z * 1.2 + q.x)));
    m = painted(q, hex(0x5A5F49), .50, vec3(.36, .35, .33), max(e, .45 * sc), dirt, .55); m.col *= 1. - .25 * smoothstep(.1, .6, fbm(q * .45 + 3., 4));
  }
}`,
};

// ---------- the pan: cast iron, 28 cm, bottom on y = 0, handle along +x ----------
// Ids: 30 iron.
export const pan = {
  shapes: { P_HANDLE: { box: [10, -18, 36, 36], d: [{ d: 'M12-3C16-2.6 18-1.5 22-1.3L34-2.1C38.4-2.5 41.6-2 41.6 0C41.6 2 38.4 2.5 34 2.1L22 1.3C18 1.5 16 2.6 12 3Z' }, { d: 'M35.2-.8H38.4C39.6-.8 39.6.8 38.4.8H35.2C34 .8 34-.8 35.2-.8Z', cut: true }] } },
  glsl: `
vec2 pan(vec3 p) {
  float bb = sdBox(p - vec3(14., 3., 0.), vec3(30., 5., 16.5)); if (bb > 2.) return vec2(bb, 30.);
  float an = atan(p.z, p.x), R = length(p.xz); R -= .95 * smoothstep(.16, 0., abs(abs(an) - 1.57)) * smoothstep(2., 4.6, p.y); // two spouts
  vec2 q = vec2(R, p.y); float wall = sdSeg2(q, vec2(11.2, .5), vec2(13.7, 4.7)) - .24; wall = min(wall, sdRound2(q - vec2(0., .42), vec2(11.5, .4), .2)); wall = smin(wall, length(q - vec2(13.75, 4.72)) - .42, .3);
  wall = smin(wall, sdSeg2(q, vec2(11., .55), vec2(11.5, 1.1)) - .28, .5);
  vec3 hq = p - vec3(0., 3.9, 0.); hq.xy = rot(-.13) * (hq.xy - vec2(13., 0.)) + vec2(13., 0.);
  float h = extrude(sh(SH_P_HANDLE, hq.xz), hq.y + .012 * (hq.x - 13.) * (hq.x - 13.) * .06, .48, .4); h = max(h, 13.2 - R);
  float g = sdRound2(vec2(hq.z, hq.y - .55), vec2(.42, .34), .18); h = max(h, -max(g, max(17.5 - hq.x, hq.x - 33.)));
  return vec2(smin(wall, h, .9) * .85, 30.);
}
float panRelief(int id, vec3 q) { float R = length(q.xz); return .028 * fbm(q * 4.5, 4) + .010 * noise(q * 16.) + .006 * sin(R * 9.) * step(R, 11.) * step(q.y, 1.2); }
void panSurface(int id, vec3 q, vec3 p, vec3 n, inout Mat m) { // seasoned iron: black and a little greasy, grey where it has hit something
  float e = edgeWear(p, n, .3), f = fbm(q * .7, 4), w = smoothstep(.5, .85, e + .4 * f), s = smoothstep(.74, .86, noise(vec3(q.x * .8 + q.z * .5, q.y * 3., (q.z - q.x * .4) * 7.)));
  m = metalOf(mix(vec3(.075, .070, .067), vec3(.36, .35, .34), clamp(w * .8 + .35 * s, 0., 1.)), clamp(.42 + .16 * f, .2, .75)); m.coat = .35; m.coatRough = .32;
  m.col = mix(m.col, vec3(.10, .045, .02), .35 * smoothstep(.25, .6, fbm(q * 1.3 + 20., 4)));
}`,
};

// ---------- a UC coin: 4.4 cm across, axis along y ----------
// Ids: 50 gold.
export const coin = {
  shapes: { C_UC: { box: [-2.4, -2.4, 4.8, 4.8], d: [{ d: 'M-1.22-.78V.2A.46.46 0 0 0-.3.2V-.78M1.2-.42A.5.5 0 0 0 .24-.3V.16A.5.5 0 0 0 1.2.28', stroke: .3 }] } },
  glsl: `
float coin(vec3 p) { // the cheap outline, for piles
  return sdCyl(p, .19, 2.2, .07);
}
float coinFine(vec3 p) { // reeded edge, raised rim, letters on both faces
  float R = length(p.xz), an = atan(p.z, p.x), y = abs(p.y); vec2 f = vec2(p.x * sign(p.y), p.z);
  float d = sdCyl(p, .19, 2.2 - .025 * (.5 + .5 * sin(an * 92.)), .06); d = smax(d, -max(R - 1.86, .125 - y), .05);
  d = smin(d, max(abs(R - 1.66) - .025, y - .15), .03);
  return min(d, extrude(sh(SH_C_UC, f) , y - .07, .11, .05));
}
void coinSurface(vec3 q, float seed, vec3 p, vec3 n, inout Mat m) {
  m = gold(q * 2. + seed * 31.); m.rough = .2 + .1 * fbm(q * 3. + seed, 3); float c = cavity(p, n, .12); m.col *= mix(vec3(1.), vec3(.42, .30, .20), .75 * c); m.rough += .25 * c;
}`,
};

// ---------- the supply crate: 110 x 76 x 72 cm on y = 0, planks in a steel frame, two straps; front faces +z ----------
// Ids: 60 painted planks, 61 frame, 62 strap, 63 bare metal.
export const crate = (eaglePath, eagleBox) => ({
  shapes: { K_EAGLE: { box: eagleBox, d: eaglePath } },
  glsl: `
const vec3 CR = vec3(55., 38., 36.); const float KS = .043; const vec2 KC = vec2(608., 529.); // the eagle stencil: 52 cm wide
vec2 crateShell(vec3 p, float open) {
  vec3 c = p - vec3(0., CR.y, 0.), a = abs(c); float bb = sdBox(c, CR + 4.); if (bb > 5.) return vec2(bb, 60.);
  float box = sdRound(c, CR - 1.6, .3), gy = abs(fract(p.y / 15.2) - .5) * 15.2, side = a.z / CR.z > a.x / CR.x ? 1. : 0.;
  float gap = a.y < CR.y - 4. ? 7.6 - gy : 4.; float top = abs(fract(c.z / 14.4) - .5) * 14.4; if (a.y > CR.y - 4.) gap = 7.2 - top;
  box += .55 * smoothstep(.55, .05, gap);                                                             // joints between planks
  if (open > .5) box = max(box, -sdRound(c - vec3(0., 12., 0.), vec3(CR.x - 4.2, CR.y + 8., CR.z - 4.2), .4));
  vec2 r = vec2(box * .8, 60.);
  // steel angle on every edge, riveted
  vec3 e = a - CR; float w = 5.4, th = .42;
  float f1 = max(sdBox(c, CR), -sdBox(c, CR - th)), band = min(min(max(-e.x - w, -e.y - w), max(-e.x - w, -e.z - w)), max(-e.y - w, -e.z - w));
  float fr = smax(f1, band, .3); if (open > .5) fr = max(fr, c.y - CR.y + .02);
  if (open > .5) fr = max(fr, -sdBox(c - vec3(0., 12., 0.), vec3(CR.x - 4.2, CR.y + 8., CR.z - 4.2)));
  r = U(r, vec2(fr, 61.));
  vec2 rv = vec2(0.); float rivet = 1e3;
  { vec3 q = c; q.y = (abs(fract(c.y / 12. + .5) - .5)) * 12.; rivet = min(rivet, length(vec3(a.x - CR.x + 2.6, q.y, a.z - CR.z)) - .62); rivet = min(rivet, length(vec3(a.x - CR.x, q.y, a.z - CR.z + 2.6)) - .62); }
  { float qx = abs(fract(c.x / 12. + .5) - .5) * 12.; rivet = min(rivet, length(vec3(qx, a.y - CR.y + 2.6, a.z - CR.z)) - .62); }
  rivet = max(rivet, sdBox(c, CR + .6)); r = U(r, vec2(rivet, 61.));
  // handles of rope-bound bar on the short sides
  vec3 h = vec3(a.x - CR.x - 2.4, c.y - 6., c.z); float ha = sdRound(h, vec3(.8, .8, 9.), .75); ha = min(ha, sdRound(vec3(h.x + 1.4, h.y, abs(h.z) - 8.4), vec3(1.8, .8, .8), .6)); r = U(r, vec2(ha, 63.));
  if (open < .5) { // webbing straps with a ratchet buckle
    float st = max(abs(sdRound(c, CR + .5, 1.2)) - .22, abs(a.x - 31.) - 2.6); r = U(r, vec2(st, 62.));
    vec3 b = vec3(a.x - 31., c.y - 8., c.z - CR.z - 1.5); float bk = max(sdRound(b, vec3(3.5, 4.6, 1.1), .5), -sdBox(b - vec3(0., 0., 1.), vec3(2.3, 1.1, 1.2))); bk = min(bk, sdCyl((b - vec3(0., 0., .6)).yxz, 3.9, .8, .2)); r = U(r, vec2(bk, 63.));
    // lifting eyes on the lid
    vec3 l = vec3(a.x - CR.x + 3., c.y - CR.y - 2., a.z - CR.z + 3.); r = U(r, vec2(sdTorus(l.xzy, 2.1, .5), 63.));
  }
  return r;
}
float crateRelief(int id, vec3 q) {
  if (id == 60) return .05 * noise(vec3(q.x * .5, q.y * 7., q.z * 7.)) + .03 * fbm(q * vec3(.2, 1.6, 1.6), 3);
  if (id == 62) return .05 * weaveHeight(abs(q.z) > 35. ? q.xy : abs(q.y - 38.) > 37. ? q.xz : q.zy, 2.6);
  return .02 * fbm(q * 2., 3);
}
void crateSurface(int id, vec3 q, vec3 p, vec3 n, inout Mat m) {
  if (id == 60) { // old red paint, thin on the raised grain, with the eagle sprayed on in gold
    bool top = abs(n.y) > .6; vec3 u = abs(n.x) > .6 ? q.zyx : q; float pl = top ? 20. + floor(u.z / 14.4) : floor(u.y / 15.2) + (abs(n.x) > .6 ? 9. : 0.), g = fbm(vec3(u.x * .05 + pl * 9., (top ? u.z : u.y) * .8, pl), 4), w = smoothstep(.24, .46, g + .45 * edgeWear(p, n, 1.1) - .06);
    vec3 red = hex(0x7E1F16) * (.82 + .36 * hash1(pl + 3.)), wd = mix(hex(0x8A6A45), hex(0x5B4128), smoothstep(-.2, .3, noise(vec3(u.x * .2, u.y * 5., u.z * 5.))));
    m = plain(mix(red, wd, .85 * w), .56 + .2 * w); m.coat = .12 * (1. - w); m.coatRough = .35;
    if (abs(n.z) > .6 && q.z > 0.) { float e = sh(SH_K_EAGLE, vec2(q.x, 38. - q.y) / KS + KC) * KS, sp = smoothstep(.35, -.25, e + .5 * fbm(q * 1.6, 3)); sp *= 1. - .75 * w; m.col = mix(m.col, hex(0xC89A35), .92 * sp); }
    m.col *= 1. - .55 * cavity(p, n, 1.6); m.col *= .86 + .25 * fbm(q * .12, 3);
  } else if (id == 62) { float t = weaveHeight(abs(q.z) > 35. ? q.xy : q.xz, 2.6); m = plain(hex(0x2E2A20) * (.7 + .6 * t), .82); m.spec = .3; }
  else { float e = edgeWear(p, n, .9), f = fbm(q * .35, 4); m = metalOf(mix(vec3(.085, .085, .09), vec3(.40, .38, .35), smoothstep(.35, .9, e + .5 * f)), .42 + .16 * f); float ru = smoothstep(.22, .5, f + .4 * cavity(p, n, 1.4)); m.col = mix(m.col, hex(0x5A2B12), .75 * ru); m.metal *= 1. - .8 * ru; m.rough += .3 * ru; }
}`,
});

// ---------- an ammunition can: 29 x 19 x 15.5 cm on y = 0, lid swung open to the back ----------
// Ids: 70 painted steel, 71 bare steel, 72 rubber seal.
export const can = {
  shapes: { A_UC: { box: [-9, -6, 18, 12], d: [{ d: 'M-6.2-3.2V1.1A1.9 1.9 0 0 0-2.4 1.1V-3.2M5.4-1.9A2 2 0 0 0 1.5-1.5V1.1A2 2 0 0 0 5.4 1.5', stroke: 1.25 }, { d: 'M-4.8 1.4H-3.8V4H-4.8ZM3 1.4H4V4H3Z', cut: true }] } },
  glsl: `
vec2 can(vec3 p) {
  float bb = sdBox(p - vec3(0., 13., -3.), vec3(17., 17., 18.)); if (bb > 3.) return vec2(bb, 70.);
  vec3 c = p - vec3(0., 8.6, 0.), a = abs(c); float o = sdRound(c, vec3(14.5, 8.6, 7.8), 1.1);
  o -= .22 * smoothstep(.4, -.4, sdRound2(vec2(c.x, c.y + .4), vec2(11.8, 5.6), 1.6)) * step(6.6, a.z);
  float d = max(o, -sdRound(c - vec3(0., 3., 0.), vec3(14.1, 11.4, 7.4), .9)); d = max(d, c.y - 8.);
  d = min(d, max(abs(sdRound2(c.xz, vec2(14.8, 8.1), 1.3)) - .32, abs(c.y - 6.6) - .9));
  vec2 r = vec2(d, 70.);
  // lid, open 100 degrees round the hinge at the back
  vec3 l = p - vec3(0., 16.4, -8.2); l.yz = rot(1.72) * l.yz; vec3 lc = l - vec3(0., .5, 8.2); float lid = max(sdRound(lc, vec3(15.2, 1.5, 8.6), .9), -sdRound(lc + vec3(0., .9, 0.), vec3(14.8, 1.7, 8.2), .7)); lid -= .16 * smoothstep(.3, -.3, sdRound2(lc.xz, vec2(11., 5.), 1.4));
  r = U(r, vec2(lid, 70.)); r = U(r, vec2(max(abs(sdRound2(lc.xz, vec2(14., 7.4), 1.)) - .35, abs(lc.y + .2) - .5), 72.));
  vec3 hd = lc - vec3(0., 2.3, 0.); r = U(r, vec2(max(abs(sdRound2(hd.xz, vec2(5.2, 2.), .8)) - .28, abs(hd.y) - .28), 71.));
  // latch and hinge
  vec3 t = vec3(abs(p.x) - 14.9, p.y - 11.5, p.z); r = U(r, vec2(sdRound(t, vec3(.45, 4.2, 1.7), .3), 71.)); r = U(r, vec2(sdCyl((p - vec3(0., 16.3, -8.6)).yxz, 8., .5, .1), 71.));
  return vec2(r.x * .85, r.y);
}
float canRelief(int id, vec3 q) { return .012 * fbm(q * 1.6, 4) + .004 * noise(q * 9.); }
void canSurface(int id, vec3 q, vec3 p, vec3 n, inout Mat m) {
  if (id == 72) m = rubber(q, vec3(.02));
  else if (id == 71) m = worn(q, vec3(.34, .33, .31), .38);
  else { float sc = smoothstep(.78, .9, noise(vec3(q.x * .5 + q.y * .3, q.y * 4., q.z * 4.))); m = painted(q, hex(0x5A6140), .5, vec3(.48, .47, .44), max(edgeWear(p, n, .24), .6 * sc), cavity(p, n, .9), .5);
    if (n.z > .6 && q.z > 5.) { float s = smoothstep(.12, -.08, sh(SH_A_UC, vec2(q.x, 8.2 - q.y) * 1.02) + .16 * fbm(q * 3., 3)); m.col = mix(m.col, hex(0xD3A63E), .9 * s * (1. - .5 * sc)); } }
}`,
};
