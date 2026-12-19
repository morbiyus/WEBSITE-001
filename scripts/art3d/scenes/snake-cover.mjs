// The cover of Snake (img/covers/snake.jpg): the albino Burmese python of the
// game (its skin and head from snake-skin.mjs) lies in an S on the dark polished
// table, its head raised towards the apple (snake-ground.mjs), tongue out.
import { SKIN } from './snake-skin.mjs';
import { THINGS } from './snake-ground.mjs';
import { room, film, env } from './chess-cover.mjs';

const f = (v) => Number(v).toFixed(4);
// The body's middle line, tail to head (cm: x right, lift off the table, z towards the camera).
const KNOTS = [[-6, 0, -30], [1, 0, -27.5], [5, 0, -21], [3.5, 0, -13], [-3, 0, -9.5], [-7.5, 0, -4], [-7, 0, 3], [-5, 0.3, 8], [-3.6, 1.6, 10.2], [-2.4, 2.4, 11.2]];
const HEAD_DIR = [1, 0.02, 0.45];  // where the head looks
const APPLE = [5.4, 15.6];         // where the apple stands
const APPLE_K = 1.25;              // the apple is a little bigger than in the game
// Half the body's width s cm from the tail (the shader's girth(), for the python): a pointed tail, a heavy middle, a thin neck.
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const girth = (s, total) => {
  const d = total - s + 3;
  return 1.4 * Math.max(0.05, Math.min(1, s / (0.24 * total)) ** 0.7) * (1 + 0.3 * smooth(4, 16, d) * smooth(0, 0.5 * total, s)) * (1 / 1.4 + (1 - 1 / 1.4) * smooth(3.55, 7.55, d));
};
const N = 64;                      // straight pieces the body is made of

const sub = (a, b) => a.map((v, i) => v - b[i]);
const add = (a, b) => a.map((v, i) => v + b[i]);
const mul = (a, k) => a.map((v) => v * k);
const len = (a) => Math.hypot(...a);
const unit = (a) => mul(a, 1 / len(a));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Catmull-Rom through the knots, ending along HEAD_DIR; points spaced evenly along the curve. */
function centreLine() {
  const k = [sub(mul(KNOTS[0], 2), KNOTS[1]), ...KNOTS, add(KNOTS.at(-1), mul(unit(HEAD_DIR), 3))];
  const fine = [];
  for (let i = 1; i < k.length - 2; i++) {
    for (let j = 0; j < 40; j++) {
      const t = j / 40, [p0, p1, p2, p3] = [k[i - 1], k[i], k[i + 1], k[i + 2]];
      fine.push(p1.map((_, c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t * t * t)));
    }
  }
  fine.push(KNOTS.at(-1));
  const at = [0];
  for (let i = 1; i < fine.length; i++) at.push(at[i - 1] + len(sub(fine[i], fine[i - 1])));
  const total = at.at(-1);
  const pts = [];
  for (let n = 0, i = 0; n <= N; n++) {
    const s = (total * n) / N;
    while (i < fine.length - 2 && at[i + 1] < s) i++;
    const u = (s - at[i]) / (at[i + 1] - at[i] || 1);
    pts.push([...add(fine[i], mul(sub(fine[i + 1], fine[i]), u)), s]);
  }
  for (const p of pts) p[1] += (girth(p[3], total) * 0.85) / 1.4; // lift is over the body resting on the table
  return { pts, total };
}
const { pts, total } = centreLine();
const F = unit(HEAD_DIR);
const UP = unit(sub([0, 1, 0], mul(F, F[1])));
const Z = cross(F, UP);
const end = pts.at(-1);
const GROUP = 8;
const groups = Array.from({ length: N / GROUP }, (_, g) => {
  const list = pts.slice(g * GROUP, g * GROUP + GROUP + 1);
  const c = mul(list.reduce((a, p) => add(a, p.slice(0, 3)), [0, 0, 0]), 1 / list.length);
  return [...c, Math.max(...list.map((p) => len(sub(p.slice(0, 3), c)))) + 2.4];
});
const v3 = (a) => `vec3(${a.slice(0, 3).map(f).join(',')})`;

const eye = [0, 25, 52];
const look = [0.6, 2, 0];

export default {
  steps: 240,
  glsl: `${SKIN}
${THINGS}
${room}
const int NSEG = ${N}, GROUPS = ${N / GROUP};
const vec4 C[${N + 1}] = vec4[](${pts.map((p) => `vec4(${p.map(f).join(',')})`).join(',')}); // the middle line: point, cm from the tail
const vec4 G[GROUPS] = vec4[](${groups.map((g) => `vec4(${g.map(f).join(',')})`).join(',')});    // pieces in groups of ${GROUP}, inside a ball
const float TOTAL = ${f(total)}, NECK = 3.;          // the line ends 3 cm behind the head's middle
const vec3 HF = ${v3(F)}, HU = ${v3(UP)}, HZ = ${v3(Z)};
const vec3 HO = ${v3(end)} + 3. * HF - HU * BB * ${f(1.0 / 1.4)}; // the head's own origin (python: HN / BA)
const vec2 APL = vec2(${f(APPLE[0])}, ${f(APPLE[1])}); const float AK = ${f(APPLE_K)};

/** Half the body's width s cm from the tail: a pointed tail, fullest in the middle, narrowing into the neck. */
float girth(float s) {
  float d = TOTAL - s + NECK;
  return BA * max(.05, pow(min(1., s / (.24 * TOTAL)), .7)) * (1. + .3 * smoothstep(4., 16., d) * smoothstep(0., .5 * TOTAL, s)) * neckK(d);
}
/** Where p is round the body: x = distance, y = cm from the tail, z = angle from the spine. */
vec3 onBody(vec3 p, int i) {
  vec3 a = C[i].xyz, b = C[i + 1].xyz, t = normalize(b - a); float l = length(b - a), h = clamp(dot(p - a, t) / l, 0., 1.);
  vec3 q = p - a - t * l * h, side = normalize(cross(t, vec3(0., 1., 0.))), up = cross(side, t);
  float s = mix(C[i].w, C[i + 1].w, h), w = girth(s); vec2 e = vec2(dot(q, side), dot(q, up)); float ax = dot(q, t);
  float d = ellipse2(e, vec2(w, w * BB / BA)); if (abs(ax) > 1e-4) d = length(vec2(max(d, 0.), ax)) + min(d, 0.);
  return vec3(d, s, atan(e.x / w, e.y / (w * BB / BA)));
}
float bodyLine(vec3 p, out int at) {
  float best = 1e5, near = 1e5; at = 0;
  for (int g = 0; g < GROUPS; g++) near = min(near, length(p - G[g].xyz) - G[g].w);
  if (near > .5) return near; // far from the body: the balls are enough
  for (int g = 0; g < GROUPS; g++) {
    if (length(p - G[g].xyz) - G[g].w > best) continue;
    for (int i = g * ${GROUP}; i < g * ${GROUP} + ${GROUP}; i++) { float d = onBody(p, i).x; if (d < best) { best = d; at = i; } }
  }
  return best;
}
vec3 toHead(vec3 p) { vec3 q = p - HO; return vec3(dot(q, HF), dot(q, HU), dot(q, HZ)); }
vec3 toApple(vec3 p) { return (p - vec3(APL.x, 0., APL.y)) / AK; }
/** The forked tongue, in the head's axes. */
float tongue(vec3 q) {
  vec3 a = vec3(sp(HS) - .25, .42, 0.), b = vec3(sp(HS) + 1.05, .32, 0.); float d = sdCone2(q, a, b, .075, .055);
  for (int k = -1; k <= 1; k += 2) d = min(d, sdCone2(q, b, b + vec3(.6, -.06 + .04 * float(k), .26 * float(k)), .055, .025));
  return d;
}
vec2 map(vec3 p) {
  SP = 0; int at; vec2 o = vec2(bodyLine(p, at), 1.);
  vec3 q = toHead(p); float near = length(q - vec3(-.5, .6, 0.)) - 6.;
  if (near < o.x + .5) { vec2 hd = head(q); hd.x = max(hd.x, -q.x - 4.); o = hd.y > 1.5 && hd.x < o.x ? vec2(hd.x, 3.) : vec2(smin(o.x, hd.x, .3), hd.x < o.x ? 2. : 1.); o = U(o, vec2(tongue(q), 4.)); }
  else o.x = min(o.x, near);
  vec3 r = toApple(p); float ra = length(r.xz) - 2.4;
  if (ra < o.x) { BITE = 0.; vec2 ap = apple(r); ap.x *= AK; o = U(o, ap); } else o.x = min(o.x, ra * AK);
  return o;
}
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m) {
  SP = 0;
  if (id == 0) { m = table(p); return; }
  if (id >= 20) { BITE = 0.; m = appleMat(toApple(p), n, id); return; }
  if (id == 4) { m = plain(hex(0xB07A84), .3); m.coat = .8; m.coatRough = .08; return; } // wet and pink, as an albino's is
  if (id == 3) { m = eyeMat(toHead(p)); return; }
  if (id == 2) { m = headSkin(toHead(p), n); return; }
  int at; bodyLine(p, at); vec3 b = onBody(p, at); m = skin(TOTAL - b.y + NECK, b.z);
}
float relief(int id, vec3 p) {
  SP = 0;
  if (id >= 20) return appleRelief(toApple(p), id) * AK;
  if (id == 2) return headRelief(toHead(p));
  if (id != 1) return 0.;
  int at; bodyLine(p, at); vec3 b = onBody(p, at); return skinRelief(TOTAL - b.y + NECK, b.z);
}`,
  defaults: {
    bounds: { min: [-12, -0.05, -34], max: [10, 7, 19] }, bake: 200, eps: 0.0012, safe: 0.8,
    camera: { eye, at: look, fov: 28, aperture: 0.38, focus: len(sub([0, 3, 12.5], eye)) },
    lights: [
      { at: [-36, 34, 14], look: [0, 2, 4], size: [30, 30], color: [1, 0.88, 0.72], power: 17 },
      { at: [36, 20, -6], look: [0, 2, 4], size: [14, 34], color: [0.76, 0.86, 1], power: 4.5 },
      { at: [-20, 28, -50], look: [0, 2, 0], size: [30, 12], color: [1, 0.93, 0.84], power: 3.5 },
      { at: [6, 40, 50], look: [0, 3, 4], size: [44, 10], color: [1, 0.92, 0.82], power: 2.2 },
    ],
    env, film: { ...film, exposure: 1.2 }, ground: { mode: 'solid', y: 0 }, opaque: true, bounces: 6, spp: 240, clean: 3, cleanPower: 0.5, clamp: 3,
  },
  images: [{ name: 'cover', file: 'img/covers/snake.jpg', w: 1080, h: 1440, shrink: 2 / 3, quality: 0.88 }],
};
