// ===== the path tracer. Follows light through the scene; one path per pixel per pass. =====
layout(location = 0) out vec4 oLight;  // radiance * coverage, coverage
layout(location = 1) out vec4 oShade;  // light on the bare floor: with the object, without it
layout(location = 2) out vec4 oAlbedo; // first hit: colour, 1
layout(location = 3) out vec4 oNormal; // first hit: normal, distance

uniform int uFrame, uLights, uBounces, uSeed;
uniform vec2 uRes;
uniform vec3 uEye, uRight, uUp, uFwd;
uniform vec4 uLens;                     // half height (or tangent), 1 = orthographic, aperture, focus distance
uniform vec4 uLightC[6], uLightU[6], uLightV[6], uLightE[6];
uniform vec4 uGround;                   // height, mode (0 none, 1 shadow only, 2 real surface), opaque background
uniform vec3 uGroundCol;
uniform vec3 uBoxMin, uBoxMax;
uniform highp sampler3D uBake;
uniform float uBakeCut, uSafe, uEps, uClamp;

#ifndef SCENE_ENV
/** Light from the room around: a soft studio. */
vec3 env(vec3 d) { float t = d.y * .5 + .5; return mix(mix(uEnv[2], uEnv[1], smoothstep(0., .5, t)), uEnv[0], smoothstep(.45, 1., t)); }
#endif
#ifndef SCENE_BACKDROP
vec3 backdrop(vec3 ro, vec3 rd, vec2 uv) { return env(rd); }
#endif

// ---------- random numbers: Owen-scrambled Sobol, so light settles quickly ----------
uint gPix; int gDim;
uint rev(uint x) { x = (x << 16) | (x >> 16); x = ((x & 0x00ff00ffu) << 8) | ((x & 0xff00ff00u) >> 8); x = ((x & 0x0f0f0f0fu) << 4) | ((x & 0xf0f0f0f0u) >> 4); x = ((x & 0x33333333u) << 2) | ((x & 0xccccccccu) >> 2); return ((x & 0x55555555u) << 1) | ((x & 0xaaaaaaaau) >> 1); }
uint lk(uint x, uint s) { x ^= x * 0x3d20adeau; x += s; x *= (s >> 16) | 1u; x ^= x * 0x05526c56u; x ^= x * 0x53a22864u; return x; }
uint owen(uint x, uint s) { return rev(lk(rev(x), s)); }
vec2 rnd2() {
  uint s = hashu(gPix ^ hashu(uint(gDim++) * 0x9e3779b9u)); uint i = owen(uint(uFrame), s); uint x = rev(i), y = 0u;
  for (uint v = 1u << 31; i != 0u; i >>= 1, v ^= v >> 1) if ((i & 1u) != 0u) y ^= v;
  return vec2(owen(x, hashu(s ^ 0xa511e9b3u)) >> 8, owen(y, hashu(s ^ 0x63d83595u)) >> 8) / 16777216.;
}

// ---------- walking to the surface ----------
vec2 boxHit(vec3 ro, vec3 rd) { vec3 a = (uBoxMin - ro) / rd, b = (uBoxMax - ro) / rd; vec3 lo = min(a, b), hi = max(a, b); return vec2(max3(lo), min(hi.x, min(hi.y, hi.z))); }
vec2 mapQuick(vec3 p) { // the baked distance while far away, the exact one near the surface
  if (uBakeCut > 0.) { float b = textureLod(uBake, (p - uBoxMin) / (uBoxMax - uBoxMin), 0.).r; if (b > uBakeCut) return vec2(b - uBakeCut * .6, -1.); }
  return map(p);
}
float march(vec3 ro, vec3 rd, float far, float side, out int id) {
  id = -1; vec2 span = boxHit(ro, rd); float t = max(span.x, 0.); far = min(far, span.y); if (t >= far) return -1.;
  for (int i = 0; i < STEPS; i++) {
    vec2 h = mapQuick(ro + rd * t); float d = h.x * side;
    if (d < uEps * (1. + t * .004)) { if (h.y < 0.) h = map(ro + rd * t); id = int(h.y + .5); return t; }
    t += d * uSafe; if (t > far) return -1.;
  }
  return -1.;
}
vec3 gradient(vec3 p, float e) {
  vec3 n = vec3(0.);
  for (int i = 0; i < 4; i++) { vec3 k = .5773 * (2. * vec3(((i + 3) >> 1) & 1, (i >> 1) & 1, i & 1) - 1.); n += k * map(p + k * e).x; }
  return normalize(n);
}
bool blocked(vec3 ro, vec3 rd, float far) { int id; return march(ro, rd, far, 1., id) >= 0.; }

// ---------- lamps ----------
float lampShape(vec2 uv) { vec2 a = smoothstep(vec2(1.), vec2(.55), abs(uv)); return .12 + .88 * a.x * a.y; } // a softbox is brighter in the middle
float lampHit(vec3 ro, vec3 rd, float far, out int k, out vec2 uv) {
  k = -1; float best = far;
  for (int i = 0; i < uLights; i++) {
    vec3 n = cross(uLightU[i].xyz, uLightV[i].xyz); float dn = dot(rd, n); if (dn >= 0.) continue;
    float t = dot(uLightC[i].xyz - ro, n) / dn; if (t <= 0. || t >= best) continue;
    vec3 q = ro + rd * t - uLightC[i].xyz; vec2 c = vec2(dot(q, uLightU[i].xyz) / dot(uLightU[i].xyz, uLightU[i].xyz), dot(q, uLightV[i].xyz) / dot(uLightV[i].xyz, uLightV[i].xyz));
    if (max2(abs(c)) < 1.) { best = t; k = i; uv = c; }
  }
  return best;
}
float lampPdf(int i, vec3 d, float t) { vec3 n = cross(uLightU[i].xyz, uLightV[i].xyz); float area = 4. * length(n); return t * t / max(1e-6, area * abs(dot(d, normalize(n)))) / float(uLights); }
// A point on one lamp: direction, distance, light divided by its probability.
vec3 lampPick(vec3 p, out vec3 d, out float t, out float pdf) {
  pdf = 0.; d = vec3(0., 1., 0.); t = 1.; if (uLights == 0) return vec3(0.);
  int i = min(int(rnd2().x * float(uLights)), uLights - 1);
  vec2 uv = 2. * rnd2() - 1.; vec3 q = uLightC[i].xyz + uLightU[i].xyz * uv.x + uLightV[i].xyz * uv.y - p; t = length(q); d = q / t;
  if (dot(d, cross(uLightU[i].xyz, uLightV[i].xyz)) >= 0.) return vec3(0.);
  pdf = lampPdf(i, d, t); return uLightE[i].xyz * lampShape(uv) / pdf;
}

// ---------- surfaces ----------
void basis(vec3 n, out vec3 a, out vec3 b) { float s = n.z >= 0. ? 1. : -1.; float k = -1. / (s + n.z); float m = n.x * n.y * k; a = vec3(1. + s * n.x * n.x * k, s * m, -s * n.x); b = vec3(m, s + n.y * n.y * k, -n.y); }
vec3 cosineDir(vec3 n) { vec2 u = rnd2(); vec3 a, b; basis(n, a, b); float r = sqrt(u.x), f = 2. * PI * u.y; return normalize(a * (r * cos(f)) + b * (r * sin(f)) + n * sqrt(max(0., 1. - u.x))); }
float ggxD(float nh, float a) { float q = nh * nh * (a * a - 1.) + 1.; return a * a / (PI * q * q); }
float ggxG1(float c, float a) { return 2. * c / (c + sqrt(a * a + (1. - a * a) * c * c)); }
vec3 ggxHalf(vec3 v, vec3 n, float a) { // visible normals (Heitz 2018)
  vec2 u = rnd2(); vec3 x, y; basis(n, x, y); vec3 l = normalize(vec3(a * dot(v, x), a * dot(v, y), dot(v, n)));
  float q = l.x * l.x + l.y * l.y; vec3 s = q > 0. ? vec3(-l.y, l.x, 0.) / sqrt(q) : vec3(1., 0., 0.), t = cross(l, s);
  float r = sqrt(u.x), f = 2. * PI * u.y, t1 = r * cos(f), t2 = r * sin(f), m = .5 * (1. + l.z); t2 = mix(sqrt(1. - t1 * t1), t2, m);
  vec3 h = t1 * s + t2 * t + sqrt(max(0., 1. - t1 * t1 - t2 * t2)) * l; h = normalize(vec3(a * h.x, a * h.y, max(0., h.z)));
  return normalize(x * h.x + y * h.y + n * h.z);
}
float schlick(float c) { float m = clamp(1. - c, 0., 1.); float q = m * m; return q * q * m; }
struct Lobes { float coat, spec, diff; }; // chances of following each
Lobes chances(Mat m, float nv) {
  float f = schlick(nv), c = m.coat * mix(.04, 1., f), s = lum(mix(mix(vec3(.08 * m.spec), m.col, m.metal), vec3(1.), f)), d = (1. - m.metal) * max(.15, lum(m.col));
  s = max(s, .08) * (1. - c); d *= 1. - c; float k = 1. / max(1e-5, c + s + d); return Lobes(c * k, s * k, d * k);
}
/** Light scattered from l to v (times the cosine), and how likely the next step is to pick l. */
vec3 scattered(vec3 v, vec3 l, vec3 n, Mat m, Lobes w, out float pdf) {
  float nl = dot(n, l), nv = max(dot(n, v), 1e-3); pdf = 0.; if (nl <= 0.) return vec3(0.);
  vec3 h = normalize(v + l); float nh = max(dot(n, h), 0.), vh = max(dot(v, h), 0.), f = schlick(vh); vec3 sum = vec3(0.); float keep = 1.;
  if (m.coat > 0.) { float a = max(m.coatRough * m.coatRough, .0016), F = m.coat * mix(.04, 1., f), D = ggxD(nh, a), G1 = ggxG1(nv, a); sum += vec3(F * D * G1 * ggxG1(nl, a) / (4. * nv)); pdf += w.coat * D * G1 / (4. * nv); keep = 1. - m.coat * mix(.04, 1., schlick(nv)); }
  float a = max(m.rough * m.rough, .0016); vec3 F0 = mix(vec3(.08 * m.spec), m.col, m.metal), F = mix(F0, vec3(1.), f * (1. - .6 * m.rough)); float D = ggxD(nh, a), G1 = ggxG1(nv, a);
  sum += keep * F * D * G1 * ggxG1(nl, a) / (4. * nv); pdf += w.spec * D * G1 / (4. * nv);
  if (m.sss <= 0.) { sum += keep * (1. - F) * (1. - m.metal) * m.col * nl / PI; pdf += w.diff * nl / PI; }
  return sum;
}

vec3 capped(vec3 c, int bounce) { if (any(isnan(c)) || any(isinf(c))) return vec3(0.); float m = max3(c); return bounce > 0 && m > uClamp ? c * (uClamp / m) : c; }

void main() {
  uvec2 px = uvec2(gl_FragCoord.xy); gPix = hashu(px.x + hashu(px.y + uint(uSeed) * 7919u)); gDim = 0;
  vec2 u = rnd2(); vec2 blur = sqrt(-2. * log(max(1e-6, 1. - u.x))) * .46 * vec2(cos(2. * PI * u.y), sin(2. * PI * u.y));
  vec2 uv = (gl_FragCoord.xy + blur - .5 * uRes) / (.5 * uRes.y);
  vec3 ro = uEye, rd = uFwd;
  if (uLens.y > .5) ro += (uRight * uv.x + uUp * uv.y) * uLens.x; else rd = normalize(uFwd + (uRight * uv.x + uUp * uv.y) * uLens.x);
  if (uLens.z > 0.) { vec2 q = rnd2(); vec3 at = ro + rd * (uLens.w / dot(rd, uFwd)); float r = sqrt(q.x) * uLens.z; ro += uRight * (r * cos(2. * PI * q.y)) + uUp * (r * sin(2. * PI * q.y)); rd = normalize(at - ro); }
  vec3 light = vec3(0.), through = vec3(1.), albedo = vec3(0.), nrm = vec3(0.); float cover = 0., depth = 0., pdfWas = -1., side = 1.; vec2 shade = vec2(0.); bool first = true;

  for (int b = 0; b < uBounces; b++) {
    int id; float t = march(ro, rd, 1e5, side, id); bool floorHit = false;
    if (uGround.y > 0. && rd.y < -1e-5 && side > 0.) { float g = (uGround.x - ro.y) / rd.y; if (g > 0. && (t < 0. || g < t)) { t = g; floorHit = true; id = 0; } }
    if (b > 0) { int k; vec2 c; float far = lampHit(ro, rd, t < 0. ? 1e6 : t, k, c); if (k >= 0) { float pl = lampPdf(k, rd, far), w = pdfWas < 0. ? 1. : pdfWas * pdfWas / (pdfWas * pdfWas + pl * pl); light += capped(through * uLightE[k].xyz * lampShape(c) * w, b); break; } }
    if (t < 0.) { if (b > 0) light += capped(through * env(rd), b); else if (uGround.z > .5) { light = backdrop(ro, rd, uv); cover = 1.; albedo = vec3(1.); } break; }
    vec3 p = ro + rd * t;

    if (floorHit && uGround.y < 1.5 && first) { // the floor is not drawn, only the shadow on it
      vec3 d; float far, pdf; vec3 up = vec3(0., 1., 0.), o = p + up * uEps * 4.;
      vec3 e = lampPick(p, d, far, pdf); if (pdf > 0. && d.y > 0.) { float q = lum(e) * d.y; shade.y += q; if (!blocked(o, d, far)) shade.x += q; }
      d = cosineDir(up); float q = lum(env(d)) * PI; shade.y += q; if (!blocked(o, d, 1e5)) shade.x += q; break;
    }
    Mat m; vec3 n;
    if (floorHit) { n = vec3(0., 1., 0.); m = plain(uGroundCol, .8); if (uGround.y > 1.5) surface(0, p, rd, n, m); }
    else { n = gradient(p, max(uEps * 2., uEps * t * .01)); m = plain(vec3(.5), .5); surface(id, p, rd, n, m); }
#ifdef SCENE_RELIEF
    if (!floorHit || uGround.y > 1.5) { // fine grain, scratches, weave: they tilt the surface without moving it
      float e = max(uEps * 3., uLens.x * (uLens.y > .5 ? 1. : t) / uRes.y); vec3 g = vec3(0.);
      for (int i = 0; i < 4; i++) { vec3 k = .5773 * (2. * vec3(((i + 3) >> 1) & 1, (i >> 1) & 1, i & 1) - 1.); g += k * relief(id, p + k * e); }
      g *= .75 / e; g -= n * dot(g, n); n = normalize(n - g);
    }
#endif
    if (first) { first = false; cover = 1.; albedo = m.col; nrm = n; depth = t; }
    light += capped(through * m.emit, b);

    if (m.trans > 0. && rnd2().x < m.trans) { // solid glass
      vec3 f = n * side; float eta = side > 0. ? 1. / m.ior : m.ior; vec3 h = m.rough > .03 ? ggxHalf(-rd, f, m.rough * m.rough) : f;
      float c = abs(dot(rd, h)), F0 = pow((m.ior - 1.) / (m.ior + 1.), 2.), F = mix(F0, 1., schlick(side > 0. ? c : sqrt(max(0., 1. - m.ior * m.ior * (1. - c * c))))); vec3 go = refract(rd, h, eta);
      if (dot(go, go) < .5 || rnd2().x < F) rd = reflect(rd, h); else { rd = go; if (side > 0.) through *= m.col; side = -side; }
      ro = p + rd * uEps * 6.; pdfWas = -1.; continue;
    }
    if (dot(n, -rd) < .02) n = normalize(n - rd * (.02 + abs(dot(n, rd)))); // bumps never face away
    vec3 v = -rd; Lobes w = chances(m, max(dot(n, v), 1e-3)); vec3 o = p + n * uEps * 4.;
    { vec3 d; float far, pdf, pb; vec3 e = lampPick(o, d, far, pdf);
      if (pdf > 0.) { vec3 f = scattered(v, d, n, m, w, pb); if (max3(f) > 0. && !blocked(o, d, far)) light += capped(through * f * e * (pdf * pdf / (pdf * pdf + pb * pb)), b); } }
    float r = rnd2().x; vec3 l;
    if (r < w.coat) l = reflect(-v, ggxHalf(v, n, max(m.coatRough * m.coatRough, .0016)));
    else if (r < w.coat + w.spec) l = reflect(-v, ggxHalf(v, n, max(m.rough * m.rough, .0016)));
    else if (m.sss <= 0.) l = cosineDir(n);
    else { // light wanders inside before it leaves (ivory, wax, skin)
      vec3 a = clamp(m.col, .02, .98), alb = 1. - exp(-5.09406 * a + 2.61188 * a * a - 4.31805 * a * a * a); vec3 q = p - n * uEps * 4., d = -cosineDir(n); bool gone = false;
      through *= (1. - m.metal) * (1. - m.coat * mix(.04, 1., schlick(max(dot(n, v), 0.)))) / max(w.diff, 1e-3);
      for (int i = 0; i < 20 && !gone; i++) {
        float far = -log(max(1e-6, 1. - rnd2().x)) * m.sss, s = 0.;
        for (int j = 0; j < 24; j++) { float e = -map(q + d * s).x; if (e < uEps) { gone = true; break; } s += max(e, uEps) * uSafe; if (s > far) break; }
        q += d * min(s, far); if (!gone) { vec2 z = rnd2(); float c = 1. - 2. * z.x, k = sqrt(max(0., 1. - c * c)); d = vec3(k * cos(2. * PI * z.y), k * sin(2. * PI * z.y), c); through *= alb; }
      }
      if (!gone) break;
      n = gradient(q, uEps * 3.); o = q + n * uEps * 5.; vec3 d2; float far, pdf; vec3 e = lampPick(o, d2, far, pdf); float nl = dot(n, d2);
      if (pdf > 0. && nl > 0. && !blocked(o, d2, far)) { float pb = nl / PI; light += capped(through * e * (nl / PI) * (pdf * pdf / (pdf * pdf + pb * pb)), b + 1); }
      l = cosineDir(n); pdfWas = max(dot(n, l), 1e-4) / PI; ro = o; rd = l; continue;
    }
    float pdf; vec3 f = scattered(v, l, n, m, w, pdf); if (pdf <= 1e-7) break;
    through *= f / pdf; pdfWas = pdf; ro = o; rd = l;
    if (b > 2) { float keep = clamp(max3(through), .05, .95); if (rnd2().x > keep) break; through /= keep; }
  }
  oLight = vec4(any(isnan(light)) ? vec3(0.) : light, cover); oShade = vec4(shade, 0., 1.); oAlbedo = vec4(albedo, 1.); oNormal = vec4(nrm, depth);
}
