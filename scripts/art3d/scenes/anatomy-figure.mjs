// The mannequin of Human Anatomy AZE: an ivory polymer teaching mannequin with
// brass ball joints, modelled standing in the pose of js/games/anatomy/body.js
// (cm, x forward, y up, z = its left side, towards the camera). Each body part is
// photographed on its own, the camera turned along the part's axis, so the game
// can lay the pictures on the ragdoll's capsules: the anchor is the part's first
// point (pa), the axis runs down the picture, the front is to the right.
// Every part comes in four lights (the key from 45, 135, 225 and 315 degrees of
// the picture); the game mixes the two nearest to the room's light.

import { insideGlsl, insideShapes, ORGANS, ORGAN_CELL } from './anatomy-inside.mjs';

const v3 = (a) => `vec3(${a.map((n) => Number(n).toFixed(3)).join(',')})`;
export const K = 4; // pixels per cm in the pictures (400 per metre)

// The standing pose of body.js (LAYOUT × 100); left limbs stand towards the camera.
const ARM_Z = 18;
const LEG_Z = 9.5;
export const PT = {
  head: [2, 162, 0], neck: [0, 144, 0], chest: [0, 117, 0], pelvis: [0, 92, 0],
  shoulder: [0, 144, ARM_Z], elbow: [3.5, 115, ARM_Z], hand: [9, 88.5, ARM_Z],
  hip: [0, 92, LEG_Z], knee: [5, 49, LEG_Z], ankle: [2, 6.2, LEG_Z], toe: [19, 4.1, LEG_Z],
};

/** The parts: their two points, and the picture's box in the part's frame (cm: x to the front, y up from pa). */
export const PARTS = [
  { id: 'head', a: 'head', b: 'neck', box: [-12.5, 15, -15, 15], z: 9 },
  { id: 'neck', a: 'head', b: 'neck', box: [-7.5, 10, -25, -2.5], z: 7 },
  { id: 'chest', a: 'neck', b: 'chest', box: [-15, 17.5, -42.5, 7.5], z: 19 },
  { id: 'abdomen', a: 'chest', b: 'pelvis', box: [-15, 15, -40, 12.5], z: 18 },
  { id: 'upperArm', a: 'shoulder', b: 'elbow', box: [-7.5, 7.5, -35, 7.5], z: 7 },
  { id: 'forearm', a: 'elbow', b: 'hand', box: [-7.5, 10, -47.5, 5], z: 6 },
  { id: 'thigh', a: 'hip', b: 'knee', box: [-10, 10, -50, 10], z: 10 },
  { id: 'shin', a: 'knee', b: 'ankle', box: [-10, 7.5, -47.5, 5], z: 8 },
  { id: 'foot', a: 'ankle', b: 'toe', box: [-7.5, 7.5, -25, 7.5], z: 7 },
];

const sub = (a, b) => a.map((x, i) => x - b[i]);
const unit = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
/** The part's frame: origin pa, up (from pb to pa), front. */
export function frameOf(part) {
  const pa = PT[part.a];
  const up = unit(sub(pa, PT[part.b]));
  return { pa, up, front: [up[1], -up[0], 0] };
}
export const local = (f, x, y) => f.pa.map((p, i) => p + f.front[i] * x + f.up[i] * y);

const f2 = (n) => Number(n).toFixed(2);
/**
 * A body made of slices: rows [y, front, back, half width] from the top down, in the part's frame
 * (x to the front, y up the axis, z out). Between rows the slice is an ellipse eased along a Catmull-Rom curve.
 */
function loft(name, rows) {
  const n = rows.length;
  return `const vec4 ${name}R[${n}] = vec4[](${rows.map((r) => `vec4(${r.map(f2).join(',')})`).join(',')});
vec3 ${name}Slice(vec4 r) { return vec3(r.y + r.z, r.y - r.z, 2. * r.w) * .5; }
float ${name}(vec3 q) {
  float y = clamp(q.y, ${name}R[${n - 1}].x, ${name}R[0].x); int i = 0;
  for (int k = 0; k < ${n - 2}; k++) if (y < ${name}R[k + 1].x) i = k + 1;
  vec3 A = ${name}Slice(${name}R[max(i - 1, 0)]), B = ${name}Slice(${name}R[i]), C = ${name}Slice(${name}R[i + 1]), D = ${name}Slice(${name}R[min(i + 2, ${n - 1})]);
  float t = clamp((${name}R[i].x - y) / (${name}R[i].x - ${name}R[i + 1].x), 0., 1.);
  vec3 r = .5 * (2. * B + (C - A) * t + (2. * A - 5. * B + 4. * C - D) * t * t + (3. * B - A - 3. * C + D) * t * t * t);
  vec2 e = vec2(q.x - r.x, q.z), h = r.yz; float k0 = length(e / h), k1 = length(e / (h * h));
  vec2 w = vec2(k0 * (k0 - 1.) / max(k1, 1e-4), abs(q.y - ${f2((rows[0][0] + rows[n - 1][0]) / 2)}) - ${f2((rows[0][0] - rows[n - 1][0]) / 2)});
  return (min(max(w.x, w.y), 0.) + length(max(w, 0.))) * .7;
}`;
}

// The trunk in profile and width, cm above the floor: [height, front, back, half width].
const TRUNK = [[149.5, 1.5, -3.5, 7], [147, 4.5, -7.5, 13], [142, 7.6, -10, 17.2], [136, 10.6, -12.2, 17], [129, 12.8, -12.6, 15.8],
  [123, 11.2, -12, 15], [116, 10.6, -10.8, 14.2], [108, 9.9, -8.7, 13.6], [100, 10.3, -10, 14.4], [93, 9.4, -12, 16],
  [87, 7.4, -13, 16.4], [82, 3.5, -11.6, 15], [78.5, -.5, -8, 12]];
// The lower half of the head from its middle (HEAD): the face without its features, down to the chin.
const FACE = [[5, 7.6, -5, 6.2], [2.5, 8.1, -6, 6.8], [0, 7.7, -6.5, 6.8], [-2.5, 7.5, -6, 6.5], [-5, 7.7, -5, 6.1], [-7.2, 7.7, -4, 5.6],
  [-9, 7.5, -3, 5], [-10.6, 7.1, -1.4, 4.2], [-12, 6, .6, 3]];
// The limbs along their axes (cm from the upper joint, down is negative).
const UPPER_ARM = [[3, 3, -3, 3], [0, 5.1, -5.1, 5.1], [-5, 5.3, -5.5, 5.3], [-11, 4.4, -4.8, 4.6], [-17, 4.4, -4.6, 4.2],
  [-23, 4, -4.2, 3.9], [-27, 3.7, -3.9, 3.9], [-29.2, 3.6, -3.7, 3.8], [-31, 3, -3, 3.1]];
const FOREARM = [[1, 3.2, -3.2, 3.2], [0, 3.7, -3.7, 3.6], [-4, 4.4, -3.8, 3.7], [-9, 4.1, -3.6, 3.4], [-15, 3.4, -3.2, 2.8],
  [-21, 2.9, -2.8, 2.2], [-26, 2.8, -2.7, 1.9], [-27.5, 2.6, -2.5, 1.8]];
const THIGH = [[2, 6, -6, 7], [-2, 8.2, -7.6, 8.2], [-9, 8.4, -8, 8.2], [-17, 7.8, -7, 7.4], [-25, 7, -6.2, 6.6],
  [-32, 6, -5.4, 5.6], [-38, 5.4, -5, 5.2], [-41.9, 5.2, -4.9, 5.1], [-44, 4, -4, 4]];
const SHIN = [[1, 4.6, -4.8, 4.8], [-3, 4.7, -5.2, 5], [-9, 4.4, -6.3, 5], [-15, 4.1, -6.4, 4.8], [-22, 3.7, -5.2, 4.2],
  [-30, 3.2, -3.8, 3.4], [-37, 2.9, -3, 3], [-41.7, 2.9, -2.9, 3], [-43, 2.5, -2.5, 2.6]];

export const figureGlsl = `
${loft('trunk', TRUNK)}
${loft('face', FACE)}
${loft('upperArmLoft', UPPER_ARM)}
${loft('forearmLoft', FOREARM)}
${loft('thighLoft', THIGH)}
${loft('shinLoft', SHIN)}
const vec3 HEAD = ${v3(PT.head)}, NECK = ${v3(PT.neck)}, CHEST = ${v3(PT.chest)}, PELVIS = ${v3(PT.pelvis)};
const vec3 SHOULDER = ${v3(PT.shoulder)}, ELBOW = ${v3(PT.elbow)}, WRIST = ${v3(PT.hand)};
const vec3 HIP = ${v3(PT.hip)}, KNEE = ${v3(PT.knee)}, ANKLE = ${v3(PT.ankle)}, TOE = ${v3(PT.toe)};

/** Along a segment: x across (front), y along from a (up is +), z out. */
vec3 segFrame(vec3 p, vec3 a, vec3 b) { vec3 u = normalize(a - b), f = vec3(u.y, -u.x, 0.); vec3 q = p - a; return vec3(dot(q, f), dot(q, u), q.z); }
/** Shells end short of a ball joint: keep only what lies below (or above) y = c. */
float below(float d, float y, float c) { return smax(d, y - c, .5); }
float above(float d, float y, float c) { return smax(d, c - y, .5); }

// ---------- the head: a calm sculpted face in profile ----------
const vec3 EYE = vec3(6.75, .45, 3.15);       // from HEAD; the left eye, the right one mirrored
const vec3 GAZE = vec3(.9, -.04, .43);          // where the iris looks: ahead, a little towards the camera
float ear(vec3 e) { // from its middle, z outwards
  float k = length(e.xy / vec2(1.6, 2.75));
  float d = sdEllipsoid(e - vec3(0., 0., -.1), vec3(1.7, 2.9, .6));
  d = smax(d, -sdEllipsoid(e - vec3(.25, -.1, .75), vec3(1.15, 1.75, .75)), .3);                // the bowl
  float rim = length(vec2((k - .93) * 1.9, e.z - .42)) - .3; d = smin(d, rim, .3);               // the rolled rim
  d = smin(d, sdEllipsoid(e - vec3(.95, -.5, .35), vec3(.4, .6, .45)), .35);                    // the flap before the canal
  return d;
}
float headShape(vec3 q) { // q: from HEAD, x forward; the ear canal lies at (-1, -.5)
  vec3 s = vec3(q.xy, abs(q.z));
  float d = smin(sdEllipsoid(q - vec3(-.9, 3.1, 0.), vec3(9.5, 8.9, 7.6)), face(q), 1.6);
  d = smin(d, sdCapsule(s, vec3(7.6, 2., .6), vec3(6.1, 2.3, 4.6), 1.), 2.2);                  // brow
  d = smin(d, sdEllipsoid(s - vec3(4.9, -2., 4.4), vec3(2.6, 1.9, 1.8)), 3.2);                  // cheek bones
  d = smin(d, sdEllipsoid(q - vec3(7.2, -10.1, 0.), vec3(1.75, 1.7, 2.6)), 2.4);                    // chin
  d = smax(d, dot(q - vec3(.4, -8.4, 0.), normalize(vec3(-.43, -1., 0.))), 1.6);                    // the jaw line, from the corner to the chin
  d = smax(d, -smax(q.y + 4.2 - .12 * q.x, q.x + 1.2 + .25 * (q.y + 4.), .8), 1.);                // open behind the jaw, for the neck
  d = smin(d, sdEllipsoid(s - vec3(7.1, -6.5, 1.9), vec3(1.9, 2.1, 2.3)), 1.6);                    // round the mouth
  d = smin(d, sdCone2(q, vec3(8., 1., 0.), vec3(9.6, -2.9, 0.), .6, .8), 1.2);                // nose
  d = smin(d, length(q - vec3(9.75, -3.05, 0.)) - .85, .6);
  d = smin(d, sdEllipsoid(s - vec3(8.7, -3.5, 1.), vec3(1., .66, .66)), .5);                // nostril wings
  d = smax(d, -sdEllipsoid(s - vec3(9.1, -4.2, .6), vec3(.55, .36, .3)), .15);
  d = smin(d, sdEllipsoid(q - vec3(8.95, -6.25, 0.), vec3(.75, .58, 2.15)), .6);                  // lips
  d = smin(d, sdEllipsoid(q - vec3(8.75, -7.4, 0.), vec3(.78, .66, 1.9)), .6);
  d = smax(d, -sdEllipsoid(q - vec3(9.6, -6.84, 0.), vec3(1., .1, 2.7)), .18); // mouth line
  d = smax(d, -sdEllipsoid(q - vec3(9.5, -8.7, 0.), vec3(.9, .45, 2.2)), .9);                     // the hollow over the chin
  d = smax(d, -sdEllipsoid(s - EYE - vec3(.75, -.05, .15), vec3(1.5, 1.2, 1.75)), .8);             // eye sockets
  vec3 e = s - vec3(-1.5, -.7, 7.15); e.xy = rot(-.16) * e.xy; e.xz = rot(.22) * e.xz;
  return smin(d, ear(e), .45);
}
/** Eyelids round the eye, open down to y = upper and up to y = lower (from the eye's middle). */
float lids(vec3 e, float upper, float lower) {
  float shell = length(e - vec3(-.12, 0., 0.)) - 1.42;
  return min(smax(shell, upper - e.y + .06 * e.x, .15), smax(shell, e.y - lower, .15));
}
vec2 head(vec3 p) {
  vec3 q = p - HEAD; float b = length(q - vec3(1., -1., 0.)) - 15.; if (b > 1.) return vec2(b, 1.);
  vec3 s = vec3(q.xy, abs(q.z)), e = s - EYE;
  float look = P[1]; // 0 open, 1 closed, 2 lost: lids low over a dull eye
  float upper = look < .5 ? .42 : look < 1.5 ? -.3 : .05, lower = look < .5 ? -.62 : -.3;
  vec2 r = vec2(smin(headShape(q), lids(e, upper, lower), .25), 1.);
  return U(r, vec2(length(e) - 1.22, 4.));
}

// ---------- the neck, on a ball under the skull ----------
vec2 neck(vec3 p) {
  vec3 q = p - NECK; float b = length(q - vec3(0., 9., 0.)) - 13.; if (b > 1.) return vec2(b, 1.);
  vec3 a = segFrame(p, vec3(1.6, 153.5, 0.), NECK);
  float d = sdCone2(p, vec3(1.4, 152., 0.), NECK, 5., 5.6); d = smin(d, length(q) - 5.6, 1.);
  vec2 r = vec2(below(d, q.y, 8.8), 1.);
  return U(r, vec2(length(p - vec3(.3, 154.6, 0.)) - 3.5, 2.));
}

// ---------- the trunk: chest and abdomen meet round the waist joint ----------
vec2 chest(vec3 p) {
  vec3 q = p - CHEST; float b = sdBox(q - vec3(0., 10.5, 0.), vec3(16., 24., 20.)); if (b > 1.) return vec2(b, 1.);
  vec3 s = vec3(q.xy, abs(q.z));
  float d = smin(trunk(p), sdEllipsoid(s - vec3(7.2, 13.5, 6.8), vec3(4.1, 5.6, 6.8)), 5.);        // pectorals, flat
  d = smin(d, sdEllipsoid(s - vec3(-9.2, 15., 9.), vec3(2.6, 7.4, 6.)), 5.);                         // shoulder blades
  return vec2(smax(d, min(-q.y, length(q.xy) - 12.), .3), 1.); // the waist joint turns in the picture plane
}
vec2 abdomen(vec3 p) {
  vec3 q = p - PELVIS; float b = sdBox(q - vec3(0., 11., 0.), vec3(16., 26., 19.)); if (b > 1.) return vec2(b, 1.);
  vec3 c = p - CHEST, s = vec3(q.xy, abs(q.z));
  float d = smin(trunk(p), sdEllipsoid(s - vec3(-7.8, -4.6, 7.4), vec3(5.4, 7., 6.8)), 3.5);           // buttocks
  return vec2(smax(d, min(c.y, length(c.xy) - 11.4), .3), 1.);
}

// ---------- arms ----------
vec2 upperArm(vec3 p) {
  vec3 a = segFrame(p, SHOULDER, ELBOW); float b = sdBox(a - vec3(0., -14., 0.), vec3(7., 21., 7.)); if (b > 1.) return vec2(b, 1.);
  float d = above(upperArmLoft(a), a.y, -29.2 + 1.3);
  return U(vec2(below(d, a.y, 1.3), 1.), vec2(length(a) - 4.2, 2.));
}
float hand(vec3 w) { // w: from the wrist, y down the hand is negative, x to the thumb side
  float d = sdRound(w - vec3(.1, -5.9, -.2), vec3(3.6, 3.6, 1.35), 1.3);                          // palm
  d = smin(d, sdEllipsoid(w - vec3(.1, -2.6, -.1), vec3(2.75, 4.2, 1.75)), 2.2);                   // wrist
  d = smin(d, sdEllipsoid(w - vec3(2.4, -4.2, -.7), vec3(1.4, 2.4, 1.2)), 1.2);                    // the ball of the thumb
  for (int i = 0; i < 4; i++) {
    float t = float(i), x = 2.55 - t * 1.7, l = 7.1 + .9 * (1. - abs(t - 1.2) * .9) - (i == 3 ? 1.1 : 0.);
    vec3 k = vec3(x, -9.2, -.1); vec3 m = k + vec3(.05 * (x), -l * .55, -.6); vec3 tip = k + vec3(.08 * x, -l, -1.9);
    d = smin(d, min(sdCapsule(w, k, m, .82), sdCapsule(w, m, tip, .74)), .35);
  }
  d = smin(d, min(sdCapsule(w, vec3(3., -2.5, -.6), vec3(4.4, -6.4, -1.3), 1.15), sdCapsule(w, vec3(4.4, -6.4, -1.3), vec3(4.6, -9.6, -2.3), .9)), .6); // thumb
  return d;
}
vec2 forearm(vec3 p) {
  vec3 a = segFrame(p, ELBOW, WRIST); float b = sdBox(a - vec3(1., -20., -1.), vec3(7., 28., 6.)); if (b > 1.) return vec2(b, 1.);
  float d = below(forearmLoft(a), a.y, -1.3);
  d = smin(d, hand(a - vec3(0., -27.1, 0.)), 1.2);
  return U(vec2(d, 1.), vec2(length(a) - 3.45, 2.));
}

// ---------- legs ----------
vec2 thigh(vec3 p) {
  vec3 a = segFrame(p, HIP, KNEE); float b = sdBox(a - vec3(0., -20., 0.), vec3(10., 30., 10.)); if (b > 1.) return vec2(b, 1.);
  float d = smin(thighLoft(a), sdEllipsoid(a - vec3(3.6, -40.3, 0.), vec3(2.4, 3., 3.)), 1.8);   // with the knee cap
  d = above(d, a.y, -43.3 + 1.4);
  return U(vec2(below(d, a.y, 1.), 1.), vec2(length(a) - 5.6, 2.));
}
vec2 shin(vec3 p) {
  vec3 a = segFrame(p, KNEE, ANKLE); float b = sdBox(a - vec3(-1., -21., 0.), vec3(9., 27., 8.)); if (b > 1.) return vec2(b, 1.);
  float d = above(below(shinLoft(a), a.y, -1.4), a.y, -42.9 + 1.2);
  return U(vec2(d, 1.), vec2(length(a) - 4.7, 2.));
}
vec2 foot(vec3 p) {
  vec3 q = p - vec3(ANKLE.x, 0., ANKLE.z); float b = sdBox(q - vec3(8., 5., 0.), vec3(15., 9., 7.)); if (b > 1.) return vec2(b, 1.);
  vec3 s = q;
  float d = sdEllipsoid(q - vec3(-.8, 3.7, 0.), vec3(4., 3.7, 3.3));                               // heel
  d = smin(d, sdEllipsoid(q - vec3(5.8, 4.4, .2), vec3(8.2, 4.6, 4.1)), 3.);                       // arch and instep
  d = smin(d, sdEllipsoid(q - vec3(13.5, 2.6, .3), vec3(5.5, 2.6, 4.6)), 2.5);                     // ball of the foot
  d = smin(d, sdEllipsoid(q - vec3(18.4, 1.9, .2), vec3(3.3, 2., 4.4)), 1.5);                     // toes
  d = smin(d, sdCone2(q, vec3(0., 6.2, 0.), vec3(0., 10., 0.), 3.1, 3.2), 2.);                     // ankle
  d = max(d, .25 - q.y);                                                                           // the sole is flat
  for (int i = 0; i < 4; i++) { float z = -2.6 + float(i) * 1.75; d = smax(d, -sdCapsule(q, vec3(17.5, 3.4, z), vec3(23., 2.2, z), .12), .25); }
  vec3 k = p - ANKLE; d = smax(d, -(length(k) - 3.4), .6); d = below(d, k.y, 1.);
  vec2 r = vec2(d, 1.);
  return U(r, vec2(length(k) - 3.2, 2.));
}

/** One part, or the whole figure (part < 0). Ids: 1 shell, 2 brass, 4 eyeball. */
vec2 figure(vec3 p, int part) {
  if (part == 0) return head(p);
  if (part == 1) return neck(p);
  if (part == 2) return chest(p);
  if (part == 3) return abdomen(p);
  if (part == 4) return upperArm(p);
  if (part == 5) return forearm(p);
  if (part == 6) return thigh(p);
  if (part == 7) return shin(p);
  if (part == 8) return foot(p);
  vec3 m = vec3(p.xy, abs(p.z)); // both sides alike
  vec2 r = head(p); r = U(r, neck(p)); r = U(r, chest(p)); r = U(r, abdomen(p));
  r = U(r, upperArm(m)); r = U(r, forearm(m)); r = U(r, thigh(m)); r = U(r, shin(m)); r = U(r, foot(m));
  return r;
}

#ifndef SHOWN
#define SHOWN 9 // a scene that shows only the first parts says how many
#endif
/** Which part a point of the whole figure belongs to. */
int partAt(vec3 p) {
  if (P[0] > -.5) return int(P[0] + .5);
  vec3 m = vec3(p.xy, abs(p.z)); int k = 0; float best = 1e3;
  for (int i = 0; i < SHOWN; i++) { float d = abs(figure(i > 3 ? m : p, i).x); if (d < best) { best = d; k = i; } }
  return k;
}
/** A point of a part seen from its side: x to the front, y up from the part's first joint. */
vec2 onPart(vec3 p, int i) {
  if (i == 0) return p.xy - HEAD.xy;
  if (i == 1 || i == 2) return p.xy - NECK.xy;
  if (i == 3) return p.xy - CHEST.xy;
  if (i == 8) return p.xy - ANKLE.xy;
  return i == 4 ? segFrame(p, SHOULDER, ELBOW).xy : i == 5 ? segFrame(p, ELBOW, WRIST).xy : i == 6 ? segFrame(p, HIP, KNEE).xy : segFrame(p, KNEE, ANKLE).xy;
}
/** How far from the seam where a shell's two halves meet. */
float seam(vec2 q, int i) {
  if (i == 0) return q.y > 1.8 ? abs(q.x + 2.2 + .012 * q.y * q.y) : 9.;
  if (i == 5) return q.y > -23. ? abs(q.x + .9) : 9.;
  if (i == 8) return abs(q.y + 3.3 - .02 * q.x);
  return abs(q.x + (i == 1 ? .4 : i < 4 ? 1.6 : 1.2));
}
/** The screws that hold the halves together: from the middle of the nearest one. */
vec2 screw(vec2 q, int i) {
  vec2 a = vec2(99.), b = a;
  if (i == 2) { a = vec2(-7.6, -21.5); b = vec2(6.6, -23.); } else if (i == 3) { a = vec2(-6.6, -6.5); b = vec2(5.6, -15.); }
  else if (i == 4) { a = vec2(-2.4, -26.2); b = vec2(2.2, -4.4); } else if (i == 5) { a = vec2(1.6, -4.); b = vec2(-.3, -22.6); }
  else if (i == 6) { a = vec2(2.2, -36.4); b = vec2(-4.2, -8.); } else if (i == 7) { a = vec2(1.9, -5.2); b = vec2(1., -38.6); }
  else if (i == 0) a = vec2(-5.8, -1.6);
  return length(q - a) < length(q - b) ? q - a : q - b;
}
/** The quartered test marks the cameras follow: from the middle in xy, the radius in z. */
vec3 target(vec2 q, int i) {
  if (i == 0) return vec3(q - vec2(-6.2, 5.2), 2.1);
  if (i == 4) return vec3(q - vec2(.9, -13.5), 2.1);
  if (i == 6) return vec3(q - vec2(1.4, -20.), 2.6);
  if (i == 3) return vec3(q - vec2(4., -7.), 2.3);
  return vec3(99., 99., 1.);
}
float shellRelief(vec3 p) {
  int i = partAt(p); vec2 q = onPart(p, i);
  return -.16 * smoothstep(.2, .04, seam(q, i)) - .1 * smoothstep(.62, .46, length(screw(q, i)));
}
Mat shellMat(vec3 p) {
  float n = fbm(p * .35, 3), fine = noise(p * 3.1);
  Mat m = plain(hex(0xF0DFC0) * (1. + .03 * n + .012 * fine), .42 + .05 * n); m.coat = .32; m.coatRough = .22;
  int i = partAt(p); vec2 q = onPart(p, i);
  m.col *= 1. - .55 * smoothstep(.2, .05, seam(q, i));
  vec2 w = screw(q, i); float r = length(w);
  if (r < .46) { m = worn(p * 3., vec3(.5, .49, .47), .36); if (abs(dot(w, vec2(.8, .6))) < .09) m.col *= .12; return m; }
  m.col *= 1. - .5 * smoothstep(.66, .46, r);
  vec3 t = target(q, i); r = length(t.xy);
  if (p.z > 0. && r < t.z) { bool gold = t.x * t.y > 0. && r < t.z - .22; m.col = (gold ? hex(0xC99A2C) : hex(0x15120F)) * (1. + .06 * fine); m.rough = .5; }
  return m;
}
`;

function lightsFor(c, right, up, angle) {
  const D = 160;
  const at = (x, y, z) => c.map((v, i) => v + right[i] * x + up[i] * y + [0, 0, 1][i] * z);
  const [cx, cy] = [Math.cos(angle), Math.sin(angle)];
  return [
    { at: at(cx * D * 0.95, cy * D * 0.95, D * 0.55), look: c, size: [90, 90], color: [1, 0.9, 0.78], power: 11 },
    { at: at(-cx * D * 0.85, -cy * D * 0.85, D * 0.45), look: c, size: [40, 90], color: [0.74, 0.84, 1], power: 2 },
    { at: at(0, 0, D * 1.2), look: c, size: [140, 140], color: [1, 0.97, 0.93], power: 1 },
  ];
}

/** Clear acrylic is photographed black and shiny: the game screens its reflections over what is inside. */
const GLASS_ENV = [[0.5, 0.49, 0.46], [0.22, 0.22, 0.22], [0.1, 0.1, 0.1]];
/** What each row of a part's picture shows: the shell in four lights, the bones in four, (the head's other eyes,) the shell as clear acrylic. */
export const ROWS = { head: ['shell', 'bones', 'closed', 'lost', 'glass'], other: ['shell', 'bones', 'glass'] };

/** A part's picture: each row four lights side by side, the key from 45, 135, 225 and 315 degrees. */
function sheet(part, i) {
  const f = frameOf(part);
  const [x0, x1, y0, y1] = part.box;
  const c = local(f, (x0 + x1) / 2, (y0 + y1) / 2);
  const pts = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => local(f, x, y));
  const bounds = {
    min: [Math.min(...pts.map((q) => q[0])) - 1, Math.min(...pts.map((q) => q[1])) - 1, c[2] - part.z],
    max: [Math.max(...pts.map((q) => q[0])) + 1, Math.max(...pts.map((q) => q[1])) + 1, c[2] + part.z],
  };
  const camera = { eye: [c[0], c[1], c[2] + 300], at: c, up: f.up, ortho: y1 - y0 };
  const rows = ROWS[part.id] || ROWS.other;
  return {
    name: part.id, file: `img/anatomy/${part.id}.webp`, w: Math.round((x1 - x0) * K), h: Math.round((y1 - y0) * K),
    bounds, camera, frames: rows.length * 4, cols: 4,
    frame: (k) => {
      const row = rows[Math.floor(k / 4)];
      const lights = lightsFor(c, f.front, f.up, Math.PI / 4 + ((k % 4) * Math.PI) / 2);
      if (row === 'glass') return { P: [i, 0, 1], lights: lights.slice(0, 2), env: GLASS_ENV, spp: 96 };
      return { P: [i, row === 'closed' ? 1 : row === 'lost' ? 2 : 0, row === 'bones' ? 2 : 0], lights };
    },
  };
}

/** The organs, a row each in four lights, all in cells of the same size. */
const organSheet = {
  name: 'organs', file: 'img/anatomy/organs.webp', w: Math.round(ORGAN_CELL * K), h: Math.round(ORGAN_CELL * K),
  bounds: { min: [-ORGAN_CELL / 2, -ORGAN_CELL / 2, -12], max: [ORGAN_CELL / 2, ORGAN_CELL / 2, 12] },
  camera: { eye: [0, 0, 300], at: [0, 0, 0], up: [0, 1, 0], ortho: ORGAN_CELL }, frames: ORGANS.length * 4, cols: 4,
  frame: (k) => ({ P: [Math.floor(k / 4), 0, 3], lights: lightsFor([0, 0, 0], [1, 0, 0], [0, 1, 0], Math.PI / 4 + ((k % 4) * Math.PI) / 2) }),
};

export default {
  steps: 220, shapes: insideShapes,
  glsl: `${figureGlsl}
${insideGlsl}
vec2 map(vec3 p) {
  int part = int(floor(P[0] + .5));
  if (P[2] > 2.5) return vec2(organ(p, part), 5.);
  if (P[2] > 1.5) return vec2(bones(p, part), 3.);
  return figure(p, part);
}
float relief(int id, vec3 p) { return id == 1 && (P[2] < .5) ? shellRelief(p) : 0.; }
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  if (P[2] > .5 && P[2] < 1.5) { m = plain(vec3(.004), .1); m.coat = 1.; m.coatRough = .04; return; } // acrylic
  if (id == 3) { m = boneMat(p); return; }
  if (id == 5) { m = organMat(p); return; }
  if (id == 2) { m = brass(p * 2.); m.rough = .34; m.col = mix(m.col, vec3(lum(m.col)), .18) * .85; return; }
  if (id == 4) { // the eyeball: ivory, with a dark glass iris (dull once lost)
    vec3 e = vec3(p.xy - HEAD.xy, abs(p.z)) - EYE; m = shellMat(p); m.rough = .3;
    if (dot(normalize(e), GAZE) > .83) { m = plain(P[1] > 1.5 ? vec3(.09, .085, .08) : vec3(.014, .012, .011), P[1] > 1.5 ? .5 : .06); m.coat = P[1] > 1.5 ? 0. : 1.; m.coatRough = .03; }
    return;
  }
  m = shellMat(p);
}`,
  defaults: {
    env: [[0.05, 0.05, 0.05], [0.05, 0.05, 0.05], [0.05, 0.05, 0.05]], ground: { mode: 'none' }, bounces: 4, spp: 160, quality: 0.86,
    film: { exposure: 1, contrast: 0.1 }, eps: 0.004,
  },
  images: [
    ...PARTS.map(sheet),
    organSheet,
  ],
};
