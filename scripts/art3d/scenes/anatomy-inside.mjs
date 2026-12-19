// What the anatomy view of Human Anatomy AZE shows inside the mannequin: a
// teaching skeleton and painted museum organs. Same units and pose as
// anatomy-figure.mjs (cm, x forward, y up, z towards the camera); this GLSL
// follows figureGlsl in a shader and uses its joint constants.

export const ORGANS = ['brain', 'lungs', 'heart', 'liver', 'stomach', 'kidneys', 'intestines'];
export const ORGAN_CELL = 26; // cm across each organ's picture, the organ in its middle

// Flat bones are drawn in outline, seen from the side (cm, y down): the left hip bone from the hip joint, the lower jaw from HEAD.
export const insideShapes = {
  hip: { box: [-11, -16, 20, 27], d: [
    'M6.6-8.8C6.2-11.6 3-14.2-1-14C-4.8-13.8-8-11.5-9-8C-9.2-6.8-8.6-6.2-7.8-5.6C-8.2-4.8-7.4-4.2-6.4-4.2C-4.4-4.4-3.4-2.6-3.6-.6L-4.6 1C-3.8 1.6-3.6 2.4-4.2 4C-5.2 6-5 8.6-3.4 9.2C-1.6 9.6 .6 8.6 2.6 7.2C4.4 6.2 6.2 6 6.6 4.4C6.8 2.8 5.6 1.6 4 .6C3.6-.8 3.8-2.2 4.4-3.4C5.4-4 4.8-5.6 5.4-6.6C6-7.4 6.6-8 6.6-8.8Z',
    { cut: true, d: 'M.4 3.4C1.6 2.6 3.6 3 3.8 4.1C3.6 5.4 1.6 6.6-.2 6.9C-1.8 6.8-1.2 4.4 .4 3.4Z' }] },
  jaw: { box: [-3, -2, 14, 16], d: 'M-.9 .8C-.9 .2 .3 .1 .5 .8C.8 1.8 1.5 1.9 1.9 1C2.2 .4 3 .6 3 1.4C3.1 3.5 3.2 5.4 3.8 6.6L8.1 7C8.4 8 8 8.8 8.3 9.8C8.5 11 7.6 11.6 6.6 11.3C4.6 10.6 2.6 9.7 .9 9.1C-.3 8.6-.7 7.6-.6 6.4C-.5 4.4-.9 2.4-.9 .8Z' },
};

export const insideGlsl = `
// ---------- the skeleton ----------
// The spine's middle line, top down: [height, x of the vertebral bodies].
const vec2 SPINE[9] = vec2[](vec2(160., -.4), vec2(155., -1.), vec2(145., -2.6), vec2(136., -6.), vec2(124., -7.6),
  vec2(111., -5.9), vec2(100., -4.6), vec2(92., -6.3), vec2(80., -9.8));
float spineX(float y) {
  float x = SPINE[0].y;
  for (int i = 0; i < 8; i++) if (y <= SPINE[i].x && y > SPINE[i + 1].x) x = mix(SPINE[i].y, SPINE[i + 1].y, smoothstep(0., 1., (SPINE[i].x - y) / (SPINE[i].x - SPINE[i + 1].x)));
  return y <= SPINE[8].x ? SPINE[8].y : x;
}
/** One vertebra, q from the middle of its body: w its half width, h its half height, k how far its spine reaches back. */
float vertebra(vec3 q, float w, float h, float k) {
  vec3 s = vec3(q.xy, abs(q.z));
  float d = sdCyl(q, h, w, .3 * h) + .12 * w * clamp(1. - q.y * q.y / (h * h), 0., 1.);                   // the body, waisted
  d = smin(d, sdCapsule(s, vec3(-w * .8, h * .1, w * .55), vec3(-w * 1.45, h * .1, w * .6), h * .34), h * .3); // the arch
  d = smin(d, sdCapsule(q, vec3(-w * 1.45, h * .1, 0.), vec3(-w * (1.5 + k), -h * (.3 + .9 * k), 0.), h * .3), h * .3); // the spine
  d = smin(d, sdCapsule(s, vec3(-w * 1.3, h * .2, w * .7), vec3(-w * 1.4, h * .3, w * (1.25 + .3 * k)), h * .26), h * .25); // the wings
  return d;
}
/** n vertebrae evenly from y0 down to y1. */
float spine(vec3 p, float y0, float y1, float n, float w, float h, float k) {
  float step = (y0 - y1) / n, i = clamp(floor((y0 - p.y) / step), 0., n - 1.), d = 1e3;
  for (int j = -1; j <= 1; j++) {
    float t = clamp(i + float(j), 0., n - 1.), y = y0 - (t + .5) * step;
    float x = spineX(y), lean = atan(spineX(y + 1.) - spineX(y - 1.), 2.);
    vec3 q = p - vec3(x, y, 0.); q.xy = rot(-lean) * q.xy;
    float g = 1. + .35 * t / max(n - 1., 1.);                                                  // they grow downwards
    d = min(d, vertebra(q, w * g, h * g, k));
  }
  return d;
}

float skull(vec3 p) {
  vec3 q = p - HEAD, s = vec3(q.xy, abs(q.z));
  float cran = sdEllipsoid(q - vec3(-1.2, 2.7, 0.), vec3(9.1, 8.4, 7.)), d = abs(cran + .35) - .35;  // the brain case, hollow
  d = smax(d, -sdEllipsoid(q - vec3(-1.5, 3.4, 9.), vec3(7.8, 7., 9.6)), .4);                   // its near side cut away, for the brain
  d = smin(d, sdEllipsoid(q - vec3(5.3, -2.5, 0.), vec3(3.4, 4., 3.9)), 1.8);                   // the face
  d = smin(d, sdCapsule(s, vec3(5.2, -2., 3.9), vec3(-1., -1., 5.8), .6), 1.2);               // cheek bone arches
  d = smin(d, sdEllipsoid(q - vec3(7.6, -6.6, 0.), vec3(2.1, 1.5, 3.1)), .8);                    // the jaw with the teeth
  float arch = q.x > 1.5 ? (length(vec2((q.x - 1.5) / 6.6, q.z / 4.9)) - 1.) * 4.9 : abs(q.z) - 4.9;
  float jaw = extrude(sh(SH_jaw, vec2(q.x, -q.y)) + .12, arch, .6, .5) * .8;                           // the lower jaw, bent round to the chin
  d = smax(d, -sdEllipsoid(s - vec3(7.2, .7, 3.3), vec3(1.9, 1.8, 2.4)), .35);                  // the eye sockets
  d = smax(d, -sdEllipsoid(q - vec3(9.3, -2.2, 0.), vec3(1.6, 1.9, 1.15)), .3);                  // the nose opening
  d = smax(d, -sdEllipsoid(q - vec3(9.6, -7.1, 0.), vec3(1.4, .17, 3.)), .1);                   // between the teeth
  d = min(d, jaw);
  float teeth = abs(sin(atan(q.z, q.x - 4.6) * 15.)) * smoothstep(-5.8, -6.6, q.y) * smoothstep(-8.6, -7.6, q.y);
  d += .1 * teeth * smoothstep(5., 8., q.x);
  d = smax(d, -sdEllipsoid(s - vec3(-1.2, -.8, 6.1), vec3(.7, .8, 1.2)), .3);                   // the ear holes
  return d;
}

/** A rib hoop: from the spine at s round to the breastbone at f, half width b, sagging at the sides. */
float rib(vec3 p, vec3 s, vec3 f, float b, float sag, float th) {
  vec3 m = (s + f) * .5, u = normalize(f - s); float a = length(f - s) * .5;
  vec3 q = p - m; q.y += sag * clamp(q.z * q.z / (b * b), 0., 1.);
  vec3 w = cross(u, vec3(0., 0., 1.)); vec2 e = vec2(dot(q, u), q.z);
  float k = length(e / vec2(a, b)), g = length(e / vec2(a * a, b * b));
  float de = (k - 1.) * k / max(g, 1e-4);
  return length(vec2(de, dot(q, w) * .5)) - th;
}

float chestBones(vec3 p) {
  float d = spine(p, 144., 112., 12., 1.65, .85, .8);
  vec3 s = vec3(p.xy, abs(p.z));
  for (int i = 0; i < 10; i++) {
    float t = float(i), y = 141.5 - t * 2.75, front = 133.5 - t * 3.2 - t * t * .12;
    float fx = 8.6 - .15 * t + (i > 6 ? -1.2 * (t - 6.) : 0.);
    float wide = 9. + 6.5 * sin(min(t + 1.5, 6.) / 6. * 1.5708);
    d = min(d, rib(p, vec3(spineX(y) - 1.2, y, 0.), vec3(fx, front, 0.), wide, 2.6 + .25 * t, .42));
  }
  d = smax(d, -sdEllipsoid(p - vec3(-.6, 130.6, 13.), vec3(8.6, 11.6, 13.)), .35);               // the near ribs cut short, to see the lungs and the heart
  vec3 b = p - vec3(8.7, 131.5, 0.); b.xy = rot(-.1) * b.xy;
  d = smin(d, sdRound(b - vec3(0., -.6, 0.), vec3(.62, 7., 1.5 + .25 * sin(b.y * 2.1)), .5), .5);   // the breastbone
  d = smin(d, sdRound(b - vec3(0., 8.2, 0.), vec3(.75, 2.2, 2.7), .6), .7);
  d = smin(d, sdCone2(b, vec3(.1, -7.4, 0.), vec3(.3, -9.8, 0.), .6, .35), .5);
  float c = smin(sdCone2(s, vec3(7.4, 141.4, 2.), vec3(5.6, 143.4, 7.5), .95, .55), sdCone2(s, vec3(5.6, 143.4, 7.5), vec3(.4, 144.2, 14.2), .55, .7), 1.2);
  c = smin(c, sdEllipsoid(s - vec3(-.9, 144.2, 15.), vec3(1.5, .7, 1.4)), .6);                   // collarbones, to the point of the shoulder
  return min(d, c);
}

float pelvis(vec3 p) {
  vec3 s = vec3(p.xy, abs(p.z));
  vec3 w = s - vec3(0., 92., 0.);
  float z = 8.4 + .3 * max(w.y - 1., 0.) + .012 * w.x * w.x * smoothstep(2., 8., w.y) - 7. * smoothstep(-.5, 6.8, w.x) * smoothstep(3., -4., w.y); // flared above, closing in front
  float o = sh(SH_hip, vec2(w.x, -w.y)), thick = .42 + .55 * smoothstep(-1.6, -.2, o) + 1.1 * exp(-dot(w.xy, w.xy) * .06);
  float d = extrude(o, w.z - z, thick, .4) * .6;
  vec3 k = w - vec3(0., 0., 8.4);
  d = smin(d, sdTorus(k.xzy - vec3(0., 1.2, 0.), 2.9, .6), .5);                                  // the rim of the socket
  d = smax(d, -(length(k - vec3(0., 0., 1.9)) - 2.6), .3);
  d = smin(d, sdCapsule(vec3(p.xy, p.z), vec3(5.8, 89.2, -1.4), vec3(5.8, 89.2, 1.4), 1.3), 1.);   // where they meet in front
  float sac = sdCone2(p, vec3(-6.2, 91.5, 0.), vec3(-9.4, 79.5, 0.), 4.4, 1.2);                   // the sacrum and the tail bone
  sac = smax(sac, abs(p.x - spineX(p.y)) - 2.2, .6);
  d = smin(d, sac, 1.2);
  return min(d, spine(p, 112., 92., 5., 2.3, 1.3, .55));
}
float humerus(vec3 a) {
  float d = length(a - vec3(-.7, -1.3, -1.2)) - 2.4;                                              // the head in its socket
  d = smin(d, length(a - vec3(.7, -2.4, 1.3)) - 1.35, .9);
  d = smin(d, sdCone2(a, vec3(0., -3.5, 0.), vec3(.4, -25., 0.), 1.25, .95), 1.5);
  d = smin(d, sdEllipsoid(a - vec3(.5, -27.4, 0.), vec3(1.45, 1.45, 2.8)), 1.2);                // the elbow end
  return d;
}
float handBones(vec3 w) {
  float d = sdEllipsoid(w - vec3(.2, -1.3, -.2), vec3(2.5, 1.35, 1.1));                           // the wrist bones
  d = smin(d, sdEllipsoid(w - vec3(1.2, -1.6, -.3), vec3(1., 1.1, 1.)), .5);
  for (int i = 0; i < 4; i++) {
    float t = float(i), x = 2.55 - t * 1.7, l = 7.1 + .9 * (1. - abs(t - 1.2) * .9) - (i == 3 ? 1.1 : 0.);
    vec3 k = vec3(x, -9.2, -.1), m = k + vec3(.05 * x, -l * .55, -.6), tip = k + vec3(.08 * x, -l, -1.9);
    d = smin(d, sdCone2(w, vec3(x * .55, -2.4, -.2), k + vec3(0., .4, 0.), .42, .55), .3);        // the hand bones
    d = min(d, sdCone2(w, k - vec3(0., .2, 0.), mix(k, m, .92), .45, .32));                        // and the finger bones
    d = min(d, sdCone2(w, mix(k, m, 1.05), mix(m, tip, .55), .36, .28));
    d = min(d, sdCone2(w, mix(m, tip, .62), tip, .28, .22));
  }
  d = smin(d, sdCone2(w, vec3(2.3, -2.2, -.4), vec3(3.9, -5.6, -1.1), .5, .42), .3);              // the thumb
  d = min(d, sdCone2(w, vec3(4.2, -6.1, -1.2), vec3(4.6, -9.4, -2.2), .4, .26));
  return d;
}
float forearmBones(vec3 a) {
  float d = sdEllipsoid(a - vec3(-1.6, .2, -.5), vec3(1.4, 1.9, 1.2));                            // the elbow tip
  d = smin(d, sdCone2(a, vec3(-1.3, -1.2, -.6), vec3(-.7, -25.4, -.8), .85, .5), 1.);             // the ulna
  d = smin(d, length(a - vec3(-.7, -25.6, -.8)) - .75, .5);
  float r = sdCyl(a - vec3(.4, -1.4, .8), .55, 1.05, .2);                                         // the radius
  r = smin(r, sdCone2(a, vec3(.5, -2.2, .8), vec3(1.1, -24.6, .5), .6, .95), .8);
  r = smin(r, sdEllipsoid(a - vec3(1., -25.9, .3), vec3(1.25, 1., 1.6)), .8);
  return min(min(d, r), handBones(a - vec3(0., -27.1, 0.)));
}
float femur(vec3 a) {
  float d = length(a - vec3(.4, -.2, -1.6)) - 2.35;                                               // the head in its socket
  d = smin(d, sdCapsule(a, vec3(.2, -.6, -1.2), vec3(-.6, -3.4, 1.8), 1.45), .8);                 // the neck
  d = smin(d, sdEllipsoid(a - vec3(-1.3, -2.6, 2.4), vec3(1.9, 2.6, 1.7)), 1.);                  // the great trochanter
  d = smin(d, sdCone2(a, vec3(-.4, -4., 1.3), vec3(.6, -21., .4), 1.55, 1.3), 1.2);
  d = smin(d, sdCone2(a, vec3(.6, -21., .4), vec3(.2, -38.5, 0.), 1.3, 1.6), 1.);               // bowed a little forward
  d = smin(d, sdEllipsoid(a - vec3(-.1, -41.4, 0.), vec3(2.9, 2.3, 4.1)), 2.4);                 // the knee end
  d = smax(d, -sdEllipsoid(a - vec3(-1.5, -42.9, 0.), vec3(2., 1.3, .9)), .5);
  return min(d, sdEllipsoid(a - vec3(3.6, -40.3, 0.), vec3(1.05, 2.1, 1.9)));                   // the knee cap
}
float shinBones(vec3 a) {
  float d = sdEllipsoid(a - vec3(.2, -2.7, 0.), vec3(3.4, 1.5, 4.));                               // the top of the tibia
  d = smin(d, sdEllipsoid(a - vec3(2.3, -5.6, 0.), vec3(1.1, 1.6, 1.3)), 1.2);
  d = smin(d, sdCone2(a, vec3(.8, -4.5, 0.), vec3(.7, -37.5, -.6), 1.75, 1.15), 2.);
  d = smin(d, sdEllipsoid(a - vec3(.4, -40.6, -.8), vec3(1.6, 1.9, 1.9)), 1.4);                  // the ankle end and its knob
  float f = sdCone2(a, vec3(-2.6, -3.6, 2.2), vec3(-1.6, -40., 2.6), .75, .55);                   // the fibula
  f = smin(f, sdEllipsoid(a - vec3(-2.6, -3.4, 2.3), vec3(.9, 1., .9)), .5);
  f = smin(f, sdEllipsoid(a - vec3(-1.4, -41.4, 2.7), vec3(.9, 1.6, .9)), .5);
  return min(d, f);
}
float footBones(vec3 q) { // q from under the ankle, on the floor
  float d = sdEllipsoid(q - vec3(.9, 5.1, 0.), vec3(2.3, 1.5, 1.8));                              // the ankle bone
  d = smin(d, sdEllipsoid(q - vec3(-1.4, 3.1, .2), vec3(3.2, 2., 1.6)), 1.2);                    // the heel bone
  d = smin(d, sdEllipsoid(q - vec3(-3.8, 2.4, .2), vec3(1.2, 1.6, 1.4)), .8);
  d = smin(d, sdEllipsoid(q - vec3(4.6, 4.5, 0.), vec3(1.7, 1.3, 2.5)), .8);                     // the bones of the arch
  d = smin(d, sdEllipsoid(q - vec3(6.8, 4.2, 0.), vec3(1.4, 1.1, 2.6)), .6);
  for (int i = 0; i < 5; i++) {
    float t = float(i), z = -2.6 + t * 1.3, big = i == 4 ? 1.35 : 1.;
    vec3 a = vec3(7.8, 4.1 - .1 * t, z * .7), b = vec3(14. - .5 * abs(t - 3.), 2.1, z), c = vec3(17.4 - .7 * abs(t - 3.5), 1.7, z * 1.05);
    vec3 e = c + vec3(2.3 - .3 * abs(t - 3.5), -.2, 0.);
    d = smin(d, sdCone2(q, a, b, .5 * big, .58 * big), .4);                                       // the foot bones
    d = min(d, sdCone2(q, b + vec3(.5, 0., 0.), c, .42 * big, .34 * big));                         // and the toe bones
    d = min(d, sdCone2(q, c + vec3(.3, 0., 0.), e, .32 * big, .26 * big));
  }
  return d;
}

/** The bones of one part, in the pose (left limbs). */
float bones(vec3 p, int part) {
  if (part == 0) return skull(p);
  if (part == 1) return spine(p, 156.5, 143.5, 7., 1.35, .52, .6);
  if (part == 2) return chestBones(p);
  if (part == 3) return pelvis(p);
  if (part == 4) return humerus(segFrame(p, SHOULDER, ELBOW));
  if (part == 5) return forearmBones(segFrame(p, ELBOW, WRIST));
  if (part == 6) return femur(segFrame(p, HIP, KNEE));
  if (part == 7) return shinBones(segFrame(p, KNEE, ANKLE));
  return footBones(p - vec3(ANKLE.x, 0., ANKLE.z));
}
Mat boneMat(vec3 p) {
  float n = fbm(p * .5, 3), f = noise(p * 3.7);
  Mat m = plain(hex(0xE6D8B4) * (.93 + .08 * n + .03 * f), .6 + .08 * n);
  m.col = mix(m.col, hex(0xEFEBDD), .7 * smoothstep(5.6, 7., p.x) * step(116., p.y) * step(p.y, 141.)); // the gristle of the ribs, paler
  m.coat = .1; m.coatRough = .36; return m;
}

// ---------- the organs, each round its own middle (x forward, y up) ----------
float brain(vec3 q) {
  q = (q - vec3(-.9, .9, 0.)) / .9; vec3 s = vec3(q.xy, abs(q.z));
  float d = sdEllipsoid(q - vec3(.4, .8, 0.), vec3(8.1, 5.9, 6.6));
  d = smin(d, sdEllipsoid(s - vec3(1.8, -2.2, 3.6), vec3(4.6, 2.8, 2.6)), 2.);                    // the temporal lobes
  d = smax(d, -(abs(q.z) - .18), .3);                                                              // the two halves
  float g = abs(noise(q * .4 + vec3(3.1, 1.7, .4)));
  d += .45 * (1. - smoothstep(.0, .13, g)) - .12 * smoothstep(.2, .6, g);                           // the folds
  d = smax(d, -sdCapsule(s, vec3(5.5, -1., 6.), vec3(-1.5, 1.2, 7.), .35), .3);                   // the side fissure
  float c = sdEllipsoid(q - vec3(-5.4, -3.9, 0.), vec3(3.1, 2.1, 4.4));                           // the cerebellum, finely ridged
  c += .12 * abs(sin(q.y * 6.5 + q.x * 1.8));
  d = smin(d, c, .6);
  return smin(d, sdCone2(q, vec3(-1.4, -2.8, 0.), vec3(-2.4, -7.4, 0.), 1.5, 1.), .8) * .66;     // the brain stem
}
float lungs(vec3 q) {
  vec3 s = vec3(q.xy, abs(q.z) - 5.2);
  float narrow = 1. + .45 * smoothstep(-3., 9., q.y);
  float d = sdEllipsoid(vec3(s.x * narrow, s.y, s.z * narrow) - vec3(-.6, -.5, 0.), vec3(6.6, 10.3, 4.6)) / narrow;
  d = smax(d, -(length(q - vec3(6.2, -4.5, 6.)) - 4.), 1.5);                                         // the notch for the heart
  d = smax(d, -sdEllipsoid(q - vec3(1., -15.5, 0.), vec3(9., 6.5, 12.)), 1.2);                    // the dome under them
  d = smax(d, -(abs(dot(s - vec3(-1., -1., 0.), normalize(vec3(.75, .62, 0.)))) - .16), .25);     // the fissure between the lobes
  d += .08 * fbm(q * .8, 2);
  float t = sdCapsule(q, vec3(.6, 12.4, 0.), vec3(.6, 6.6, 0.), .95) - .12 * smoothstep(.3, .9, sin(q.y * 4.2)); // the windpipe
  t = smin(t, min(sdCapsule(q, vec3(.6, 6.6, 0.), vec3(.2, 3.2, 3.6), .7), sdCapsule(q, vec3(.6, 6.6, 0.), vec3(.2, 3.2, -3.6), .7)), .5);
  return min(d, t);
}
float heart(vec3 q) {
  vec3 h = q - vec3(.6, -1.2, 0.); h.xy = rot(.62) * h.xy;
  float d = sdEllipsoid(h, vec3(3.9, 5.2, 3.9));
  d = smin(d, sdEllipsoid(h - vec3(0., -2.6, .3), vec3(2.6, 3.4, 2.7)), 1.5);                     // the point
  d = smin(d, sdEllipsoid(q - vec3(-2., 2.3, 0.), vec3(3., 2.4, 3.5)), 1.4);                     // the atria
  d = smax(d, -sdCapsule(h, vec3(-4., 1.4, 3.6), vec3(4., 1., 3.6), .2), .3);                     // the groove of the coronary vessels
  float v = sdCapsule(q, vec3(.6, 2.5, 0.), vec3(.9, 6.4, 0.), 1.35);                              // the aorta: up, over, and down behind
  v = smin(v, sdCapsule(q, vec3(.9, 6.4, 0.), vec3(-2.2, 7.1, 0.), 1.25), .8);
  v = smin(v, sdCapsule(q, vec3(-2.2, 7.1, 0.), vec3(-3., 1., 0.), 1.15), .8);
  v = min(v, sdCapsule(q, vec3(2., 2.6, .9), vec3(.2, 5.5, 1.9), 1.05));                           // the pulmonary trunk
  return smin(d, v, .6);
}
float liver(vec3 q) {
  q = (q - vec3(-.8, 0., 0.)) / .86;
  float d = sdEllipsoid(q - vec3(-.5, 0., -2.), vec3(7.6, 4.8, 8.6));
  d = smax(d, dot(q - vec3(0., -1.2, 0.), normalize(vec3(.42, -.9, .1))), 1.6);                  // the wedge: thin at the front
  return (d + .05 * fbm(q * .9, 2)) * .86;
}
float stomach(vec3 q) {
  q = (q - vec3(-1.6, 0., 0.)) / .88;
  float d = length(q - vec3(-1., 2.4, 0.)) - 3.3;                                                  // the top, under the diaphragm
  d = smin(d, sdCone2(q, vec3(-.6, 1., 0.), vec3(1.6, -3., .4), 3., 2.4), 2.);
  d = smin(d, sdCone2(q, vec3(1.6, -3., .4), vec3(4.4, -2.2, -.6), 2.3, 1.3), 1.4);                // the bend to the gut
  d = smin(d, sdCapsule(q, vec3(-2.2, 5., -.3), vec3(-2.4, 7.2, -.6), .9), .6);                   // the gullet
  return (d + .04 * fbm(q * 1.3, 2)) * .88;
}
float kidneys(vec3 q) {
  vec3 s = vec3(q.xy, abs(q.z) - 1.2);
  float d = sdEllipsoid(s, vec3(2.4, 5.2, 2.));
  d = smax(d, -sdEllipsoid(s - vec3(2.1, -.2, 0.), vec3(1.1, 1.6, 2.4)), .7);                     // the dent where the vessels go in
  d = smin(d, sdEllipsoid(s - vec3(-.2, 5., 0.), vec3(1.8, 1.1, 1.4)), .6);                       // the adrenal cap
  return min(d, sdCapsule(s, vec3(1.6, -.8, 0.), vec3(1.2, -9., -.4), .3));                        // the ureter
}
float intestines(vec3 q) {
  q = (q - vec3(-.4, 0., 0.)) / .84;
  float d = 1e3;
  for (int i = 0; i < 9; i++) { // the small gut: loops packed in a bowl
    float t = float(i);
    vec3 c = vec3(sin(t * 2.4) * 3.4, 2.8 - t * .75, cos(t * 2.4) * 3.6);
    vec3 k = q - c; k.xy = rot(t * 1.7) * k.xy; k.yz = rot(t * 1.1) * k.yz;
    d = smin(d, sdTorus(k, 2.1, .95), .5);
  }
  float a = atan(q.y + 1., q.x - .5); // the large gut round them, in pouches
  vec3 r = q - vec3(.5, -1., 0.);
  float ring = length(vec2(length(r.xy * vec2(.86, 1.)) - 6.2, r.z - 1.6)) - (1.5 + .25 * sin(a * 18.));
  ring = smax(ring, -q.y - 4.8 - 2. * q.x / 6., .8);
  return smin(d, ring, .8) * .84;
}
float organ(vec3 q, int i) {
  if (i == 0) return brain(q);
  if (i == 1) return lungs(q);
  if (i == 2) return heart(q);
  if (i == 3) return liver(q);
  if (i == 4) return stomach(q);
  if (i == 5) return kidneys(q);
  return intestines(q);
}
Mat organMat(vec3 p) { // painted plaster: light and neutral, the game tints it
  float n = fbm(p * .7, 3);
  Mat m = plain(hex(0xF4EFE4) * (.95 + .05 * n), .5); m.coat = .3; m.coatRough = .26; return m;
}
`;
