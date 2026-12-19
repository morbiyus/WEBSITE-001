// ===== the shared library: distances, noise, materials =====
// Units are centimetres unless a scene says otherwise; y is up.
const float PI = 3.14159265359;

struct Mat {
  vec3 col;        // base colour (linear)
  float rough;     // 0 mirror .. 1 chalk
  float metal;     // 0 or 1
  float spec;      // 0.5 = ordinary plastic / wood / paint
  float coat;      // 0..1 clear lacquer on top
  float coatRough;
  vec3 emit;
  float sss;       // mean free path in units; 0 = opaque (ivory 0.1, wax 0.3)
  float trans;     // 0..1 solid glass; col tints it
  float ior;
};

// ---------- 2D / 3D distances ----------
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float max2(vec2 v) { return max(v.x, v.y); }
float max3(vec3 v) { return max(v.x, max(v.y, v.z)); }
float sdBox2(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max2(q), 0.); }
float sdRound2(vec2 p, vec2 b, float r) { return sdBox2(p, b - r) - r; }
float sdSeg2(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
float sdSphere(vec3 p, float r) { return length(p) - r; }
float sdEllipsoid(vec3 p, vec3 r) { float a = length(p / r), b = length(p / (r * r)); return a * (a - 1.) / max(b, 1e-6); }
float sdBox(vec3 p, vec3 b) { vec3 q = abs(p) - b; return length(max(q, 0.)) + min(max3(q), 0.); }
float sdRound(vec3 p, vec3 b, float r) { return sdBox(p, b - r) - r; }        // rounded box; b is the outer half size
float sdCapsule(vec3 p, vec3 a, vec3 b, float r) { vec3 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)) - r; }
// Capsule whose radius goes from ra to rb.
float sdCone2(vec3 p, vec3 a, vec3 b, float ra, float rb) {
  vec3 q = p - a, d = b - a; float h = clamp(dot(q, d) / dot(d, d), 0., 1.); return length(q - d * h) - mix(ra, rb, h);
}
float sdTorus(vec3 p, float R, float r) { return length(vec2(length(p.xz) - R, p.y)) - r; } // around y
// Cylinders: half length h, radius r, rounded edge e. Y is the plain one; use p.yxz (X) or p.xzy (Z) for the others.
float sdCyl(vec3 p, float h, float r, float e) { vec2 q = vec2(length(p.xz) - r, abs(p.y) - h) + e; return min(max2(q), 0.) + length(max(q, 0.)) - e; }
float extrude(float d, float z, float h, float e) { vec2 q = vec2(d, abs(z) - h) + e; return min(max2(q), 0.) + length(max(q, 0.)) - e; } // bevelled by a radius e
float chamfer(float d, float z, float h, float e) { float q = abs(z) - h; return max(max(d, q), (d + q + e) * .7071); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
vec2 U(vec2 a, vec2 b) { return a.x < b.x ? a : b; }                          // union that keeps the material id

// ---------- noise ----------
uint hashu(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return x; }
float hash1(ivec3 p) { return float(hashu(uint(p.x) * 73856093u ^ hashu(uint(p.y) * 19349663u ^ hashu(uint(p.z) + 83492791u))) >> 8) / 16777216.; }
float hash1(float n) { return float(hashu(floatBitsToUint(n + 1.5)) >> 8) / 16777216.; }
vec3 hash3(ivec3 p) { uint h = hashu(uint(p.x) * 73856093u ^ hashu(uint(p.y) * 19349663u ^ hashu(uint(p.z) + 83492791u))); return vec3(h & 1023u, (h >> 10) & 1023u, (h >> 20) & 1023u) / 1023.; }
float noise(vec3 p) { // value noise, -1..1
  vec3 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6. - 15.) + 10.); ivec3 k = ivec3(i);
  return 2. * mix(mix(mix(hash1(k), hash1(k + ivec3(1, 0, 0)), f.x), mix(hash1(k + ivec3(0, 1, 0)), hash1(k + ivec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash1(k + ivec3(0, 0, 1)), hash1(k + ivec3(1, 0, 1)), f.x), mix(hash1(k + ivec3(0, 1, 1)), hash1(k + ivec3(1, 1, 1)), f.x), f.y), f.z) - 1.;
}
float fbm(vec3 p, int oct) { float a = .5, s = 0.; for (int i = 0; i < oct; i++) { s += a * noise(p); p = p * 2.03 + vec3(17.3, 9.1, 5.7); a *= .5; } return s; }
// Cells: x = distance to the nearest point, y = to the second, z = a random number of the cell.
vec3 cells(vec3 p) {
  ivec3 k = ivec3(floor(p)); vec3 f = fract(p); vec3 r = vec3(9., 9., 0.);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    ivec3 o = ivec3(x, y, z); vec3 h = hash3(k + o); float d = length(vec3(o) + h - f);
    if (d < r.x) r = vec3(d, r.x, h.x); else if (d < r.y) r.y = d;
  }
  return r;
}

// ---------- colour ----------
vec3 hex(int c) { vec3 v = vec3((c >> 16) & 255, (c >> 8) & 255, c & 255) / 255.; return mix(v / 12.92, pow((v + .055) / 1.055, vec3(2.4)), step(.04045, v)); } // 0xD4AF37, sRGB to linear
float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }

vec2 map(vec3 p);
/** 0 on a flat face, towards 1 on an outer edge: where paint rubs off. r = how wide. */
float edgeWear(vec3 p, vec3 n, float r) { return clamp(1. + map(p - n * r).x / r, 0., 1.); }
/** 0 in the open, towards 1 in a corner or groove: where dirt gathers. */
float cavity(vec3 p, vec3 n, float r) { return clamp(1. - map(p + n * r).x / r, 0., 1.); }

// ---------- materials ----------
Mat plain(vec3 col, float rough) { return Mat(col, rough, 0., .5, 0., .1, vec3(0.), 0., 0., 1.5); }
Mat metalOf(vec3 col, float rough) { return Mat(col, rough, 1., .5, 0., .1, vec3(0.), 0., 0., 1.5); }

/** Wood. The grain runs along x. late = the dark rings, early = the pale ones; rings per cm; pores 0 (box, maple) .. 1 (oak, walnut). */
Mat wood(vec3 p, vec3 early, vec3 late, float rings, float pores, float gloss) {
  vec3 q = vec3(p.x * .09, p.y, p.z);
  q.yz += .9 * vec2(fbm(vec3(p.x * .11, p.yz * .22), 3), fbm(vec3(p.x * .11 + 31., p.yz * .22), 3));
  float r = length(q.yz - vec2(-9.3, 4.1)) * rings + .5 * fbm(q * 1.7, 3);
  float f = fract(r), id = floor(r);
  float ring = smoothstep(.25, .93, f) * (1. - smoothstep(.95, 1., f)) * (.55 + .45 * hash1(id));
  float fibre = fbm(vec3(p.x * 1.1, p.yz * 26.), 3);
  float pore = smoothstep(.42, .8, noise(vec3(p.x * 1.9, p.yz * 34.))) * smoothstep(.1, .6, f + .25) * pores;
  float figure = fbm(vec3(p.x * .55, p.yz * .5) + 7., 3);
  vec3 c = mix(early, late, clamp(ring + .22 * fibre + .16 * figure, 0., 1.));
  c *= (1. + .16 * fibre) * (1. - .62 * pore);
  Mat m = plain(c, mix(.62, .34, gloss) + .12 * pore); m.coat = gloss; m.coatRough = .09 + .05 * abs(fibre); return m;
}
Mat boxwood(vec3 p, float gloss) { return wood(p, hex(0xE3B876), hex(0xC08A48), 2.1, .12, gloss); }
Mat maple(vec3 p, float gloss) { return wood(p, hex(0xE0BC88), hex(0xC59A62), 1.5, .1, gloss); }
Mat walnut(vec3 p, float gloss) { return wood(p, hex(0x7A4E2E), hex(0x3C2213), 1.3, .85, gloss); }
Mat ebony(vec3 p, float gloss) { return wood(p, hex(0x2C211B), hex(0x110C0A), 1.8, .5, gloss); }
Mat rosewood(vec3 p, float gloss) { return wood(p, hex(0x6E3420), hex(0x2A110B), 1.7, .7, gloss); }
Mat mahogany(vec3 p, float gloss) { return wood(p, hex(0x8A4426), hex(0x55240F), 1.1, .7, gloss); }

/** Handled metal: fine scratches and smudges change its gloss, never its colour much. */
Mat worn(vec3 p, vec3 col, float rough) {
  float smudge = fbm(p * .9, 4), grain = noise(p * vec3(6., 70., 70.)) * .5 + noise(p.yzx * vec3(9., 90., 90.)) * .5;
  Mat m = metalOf(col * (1. + .06 * smudge), clamp(rough + .16 * smudge + .07 * grain, .04, 1.)); return m;
}
Mat brass(vec3 p) { return worn(p, vec3(.80, .52, .21), .24); }
Mat gold(vec3 p) { return worn(p, vec3(.95, .66, .24), .18); }
Mat steel(vec3 p) { return worn(p, vec3(.52, .52, .51), .3); }
Mat gunmetal(vec3 p) { Mat m = worn(p, vec3(.10, .10, .105), .4); return m; }

/** Paint over metal: chipped on outer edges, dusty in corners. edge, dirt: edgeWear() and cavity(). */
Mat painted(vec3 p, vec3 paint, float rough, vec3 bare, float edge, float dirt, float amount) {
  float n = fbm(p * 3.1, 4), chip = smoothstep(.5 - .12 * amount, .62, edge * (.55 + amount * .6) + .5 * n * edge + .12 * fbm(p * 13., 3));
  Mat a = plain(paint * (1. + .1 * fbm(p * .7, 3)) * (1. - .55 * dirt), clamp(rough + .12 * n, .1, 1.));
  Mat b = worn(p, bare, .34);
  a.col = mix(a.col, b.col, chip); a.rough = mix(a.rough, b.rough, chip); a.metal = chip; return a;
}
Mat ivory(vec3 p) { // old bone: warm, with faint lines and a little light inside
  float line = noise(vec3(p.x * 1.2, p.y * 14., p.z * 14.)); float stain = fbm(p * .8, 3);
  Mat m = plain(vec3(.80, .70, .52) * (1. + .05 * line + .09 * stain), .34); m.sss = .07; m.coat = .5; m.coatRough = .14; return m;
}
Mat rubber(vec3 p, vec3 col) { Mat m = plain(col * (1. + .2 * fbm(p * 5., 3)), .78 + .1 * noise(p * 22.)); m.spec = .35; return m; }
float leatherHeight(vec3 p, float s) { vec3 c = cells(p * s + .35 * vec3(noise(p * s), noise(p.yzx * s), noise(p.zxy * s))); return smoothstep(0., .32, c.y - c.x); }
float weaveHeight(vec2 p, float s) { // plain cloth weave, s threads per unit
  vec2 q = p * s, f = fract(q) - .5; float odd = mod(floor(q.x) + floor(q.y), 2.);
  return odd > .5 ? sqrt(max(0., 1. - 4. * f.x * f.x)) * (.65 + .35 * cos(f.y * PI)) : sqrt(max(0., 1. - 4. * f.y * f.y)) * (.65 + .35 * cos(f.x * PI));
}
