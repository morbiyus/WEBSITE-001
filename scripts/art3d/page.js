// Runs inside the headless browser: sets a scene up on the graphics card,
// collects light pass by pass, cleans the last noise, develops the picture.
(() => {
  const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler3D;\n';
  const FULL = `${HEAD}void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { powerPreference: 'high-performance', antialias: false, alpha: false });
  if (!gl || !gl.getExtension('EXT_color_buffer_float') || !gl.getExtension('EXT_float_blend')) throw new Error('This browser cannot add up float pictures.');
  gl.bindVertexArray(gl.createVertexArray());
  let scene = null;

  function program(body) {
    const make = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); return sh; };
    const p = gl.createProgram();
    const fs = make(gl.FRAGMENT_SHADER, HEAD + body);
    gl.attachShader(p, make(gl.VERTEX_SHADER, FULL));
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(p) || 'unknown';
      const lines = (HEAD + body).split('\n');
      throw new Error(`The shader did not compile:\n${log.split('\n').slice(0, 12).map((l) => { const m = /ERROR: \d+:(\d+)/.exec(l); return m ? `${l}\n    > ${(lines[m[1] - 1] || '').trim().slice(0, 220)}` : l; }).join('\n')}`);
    }
    const cache = new Map();
    return { p, at: (n) => { if (!cache.has(n)) cache.set(n, gl.getUniformLocation(p, n)); return cache.get(n); } };
  }

  function texture(target, internal, w, h, d, format, type, data, filter) {
    const t = gl.createTexture();
    gl.bindTexture(target, t);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(target, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filter);
    if (target === gl.TEXTURE_2D) gl.texImage2D(target, 0, internal, w, h, 0, format, type, data);
    else gl.texImage3D(target, 0, internal, w, h, d, 0, format, type, data);
    return t;
  }

  // ---------- drawn outlines become distance pictures ----------
  function edt(grid, w, h) { // squared distance to the nearest zero (Felzenszwalb)
    const n = Math.max(w, h);
    const f = new Float64Array(n);
    const v = new Int32Array(n);
    const z = new Float64Array(n + 1);
    const pass = (off, step, len) => {
      let k = 0;
      v[0] = 0; z[0] = -1e20; z[1] = 1e20;
      for (let q = 0; q < len; q++) f[q] = grid[off + q * step];
      for (let q = 1; q < len; q++) {
        let s;
        do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
        k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
      }
      k = 0;
      for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const r = v[k]; grid[off + q * step] = f[r] + (q - r) * (q - r); }
    };
    for (let x = 0; x < w; x++) pass(x, w, h);
    for (let y = 0; y < h; y++) pass(y * w, 1, w);
  }

  function shapes(list, size) {
    const all = new Float32Array(size * size * list.length);
    list.forEach((sh, layer) => {
      const c = new OffscreenCanvas(size, size);
      const g = c.getContext('2d', { willReadFrequently: true });
      const [x, y, bw, bh] = sh.box;
      const k = size / Math.max(bw, bh);
      g.setTransform(k, 0, 0, k, -x * k, -y * k);
      g.fillStyle = '#fff'; g.strokeStyle = '#fff';
      for (const part of [].concat(sh.d || [])) {
        const d = typeof part === 'string' ? { d: part } : part;
        const path = new Path2D(d.d);
        g.globalCompositeOperation = d.cut ? 'destination-out' : 'source-over';
        if (d.stroke) { g.lineWidth = d.stroke; g.lineCap = d.cap || 'round'; g.lineJoin = 'round'; g.stroke(path); } else g.fill(path, d.rule || 'nonzero');
      }
      if (sh.text) { g.font = sh.font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sh.text, x + bw / 2, y + bh / 2); }
      const a = g.getImageData(0, 0, size, size).data;
      const n = size * size;
      const outer = new Float64Array(n);
      const inner = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const v = a[i * 4 + 3] / 255;
        if (v >= 1) { outer[i] = 0; inner[i] = 1e20; } else if (v <= 0) { outer[i] = 1e20; inner[i] = 0; } else { const d = 0.5 - v; outer[i] = d > 0 ? d * d : 0; inner[i] = d < 0 ? d * d : 0; }
      }
      edt(outer, size, size); edt(inner, size, size);
      const at = layer * n;
      for (let i = 0; i < n; i++) all[at + i] = (Math.sqrt(outer[i]) - Math.sqrt(inner[i])) / k;
    });
    return texture(gl.TEXTURE_2D_ARRAY, gl.R16F, size, size, list.length, gl.RED, gl.FLOAT, all, gl.LINEAR);
  }

  // ---------- a scene ----------
  window.setScene = (def) => {
    if (scene) { gl.deleteProgram(scene.main.p); gl.deleteProgram(scene.baker.p); if (scene.shapes) gl.deleteTexture(scene.shapes); if (scene.bake) gl.deleteTexture(scene.bake); }
    const names = Object.keys(def.shapes || {});
    const list = names.map((n) => def.shapes[n]);
    const size = def.shapeSize || 1024;
    const outline = names.length ? `uniform sampler2DArray uShapes;
const vec4 SHBOX[${names.length}] = vec4[](${list.map((s) => `vec4(${s.box.map((v) => v.toFixed(5)).join(',')})`).join(',')});
${names.map((n, i) => `const int SH_${n} = ${i};`).join(' ')}
/** Signed distance to a drawn outline, in its own units (y down, as drawn). */
float sh(int i, vec2 p) { vec4 b = SHBOX[i]; float s = max(b.z, b.w), e = s / ${size}.; vec2 q = clamp(p, b.xy + e, b.xy + s - e); return textureLod(uShapes, vec3((q - b.xy) / s, float(i)), 0.).r + length(p - q); }
` : '';
    const common = `#define STEPS ${def.steps || 160}
uniform float P[24]; uniform vec3 uEnv[3];
${def.lib}
${outline}
void surface(int id, vec3 p, vec3 rd, inout vec3 n, inout Mat m);
${def.glsl}
`;
    const started = performance.now();
    scene = {
      def,
      main: program(common + def.core),
      baker: program(`${common}\nuniform vec3 uBoxMin, uBoxMax; uniform float uSlice; uniform vec2 uGrid; out vec4 o; void main() { o = vec4(map(mix(uBoxMin, uBoxMax, vec3(gl_FragCoord.xy / uGrid, uSlice))).x); }`),
      shapes: names.length ? shapes(list, size) : null, bake: null, key: '', voxel: 0,
    };
    gl.finish();
    return Math.round(performance.now() - started);
  };

  function common(pr, view) {
    gl.uniform1fv(pr.at('P[0]'), Float32Array.from({ length: 24 }, (_, i) => (view.P || [])[i] || 0));
    gl.uniform3fv(pr.at('uBoxMin'), view.min);
    gl.uniform3fv(pr.at('uBoxMax'), view.max);
    gl.uniform3fv(pr.at('uEnv[0]'), view.env.flat());
    if (scene.shapes) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, scene.shapes); gl.uniform1i(pr.at('uShapes'), 1); }
  }

  /** The distance field on a grid, to cross empty space quickly. */
  function bake(view) {
    const key = JSON.stringify([view.P, view.min, view.max, view.bake]);
    if (scene.key === key) return;
    scene.key = key;
    if (scene.bake) gl.deleteTexture(scene.bake);
    scene.bake = null;
    if (!view.bake) return;
    const ext = view.max.map((v, i) => v - view.min[i]);
    const k = view.bake / Math.max(...ext);
    const [w, h, d] = ext.map((e) => Math.max(8, Math.ceil(e * k)));
    scene.voxel = Math.hypot(ext[0] / w, ext[1] / h, ext[2] / d);
    scene.bake = texture(gl.TEXTURE_3D, gl.R16F, w, h, d, gl.RED, gl.HALF_FLOAT, null, gl.LINEAR);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, w, h);
    const pr = scene.baker;
    gl.useProgram(pr.p);
    common(pr, view);
    gl.uniform2f(pr.at('uGrid'), w, h);
    for (let z = 0; z < d; z++) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, scene.bake, 0, z);
      gl.uniform1f(pr.at('uSlice'), (z + 0.5) / d);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (z % 8 === 7) gl.finish();
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb);
  }

  const picture = (w, h) => texture(gl.TEXTURE_2D, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, null, gl.NEAREST);
  function target(list) {
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    list.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    gl.drawBuffers(list.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return fb;
  }

  // ---------- light ----------
  async function collect(view) {
    const { w, h } = view;
    bake(view);
    const tex = [0, 1, 2, 3].map(() => picture(w, h));
    const fb = target(tex);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.enable(gl.SCISSOR_TEST);
    const pr = scene.main;
    gl.useProgram(pr.p);
    common(pr, view);
    const f3 = (n, v) => gl.uniform3fv(pr.at(n), v);
    gl.uniform2f(pr.at('uRes'), w, h);
    f3('uEye', view.eye); f3('uRight', view.right); f3('uUp', view.up); f3('uFwd', view.fwd);
    gl.uniform4fv(pr.at('uLens'), view.lens);
    gl.uniform1i(pr.at('uLights'), view.lights.length);
    if (view.lights.length) for (const [n, k] of [['uLightC', 'c'], ['uLightU', 'u'], ['uLightV', 'v'], ['uLightE', 'e']]) gl.uniform4fv(pr.at(`${n}[0]`), view.lights.flatMap((l) => [...l[k], 0]));
    gl.uniform4fv(pr.at('uGround'), view.ground); f3('uGroundCol', view.groundCol);
    gl.uniform1i(pr.at('uBounces'), view.bounces); gl.uniform1i(pr.at('uSeed'), view.seed);
    gl.uniform1f(pr.at('uSafe'), view.safe); gl.uniform1f(pr.at('uEps'), view.eps); gl.uniform1f(pr.at('uClamp'), view.clamp);
    gl.uniform1f(pr.at('uBakeCut'), scene.bake ? scene.voxel * 1.5 : 0);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, scene.bake); gl.uniform1i(pr.at('uBake'), 2);
    // Small tiles at first; they grow while the card answers quickly (Windows kills a draw that takes too long).
    const one = new Float32Array(4);
    const settle = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, one);
    let tile = 96;
    let order = [];
    const plan = () => { order = []; for (let y = 0; y < h; y += tile) for (let x = 0; x < w; x += tile) order.push([x, y]); };
    plan();
    for (let s = 0; s < view.spp; s++) {
      gl.uniform1i(pr.at('uFrame'), s);
      let t0 = performance.now();
      let n = 0;
      let worst = 0;
      for (const [x, y] of order) {
        gl.scissor(x, y, tile, tile);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (++n >= (s ? 6 : 1)) { settle(); worst = Math.max(worst, (performance.now() - t0) / n); n = 0; t0 = performance.now(); }
      }
      if (n) { settle(); worst = Math.max(worst, (performance.now() - t0) / n); }
      if (worst < 30 && tile < Math.max(w, h)) { tile *= 2; plan(); } else if (worst > 260 && tile > 32) { tile >>= 1; plan(); }
      if (s % 16 === 15) await new Promise((ok) => { setTimeout(ok); });
    }
    gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb);
    return tex;
  }

  // ---------- the last noise, then film ----------
  const CLEAN = `uniform sampler2D uL, uS, uA, uN; uniform float uCount, uStep, uPower; uniform int uFirst; layout(location = 0) out vec4 o; layout(location = 1) out vec4 oS;
vec3 alb(ivec2 p) { return max(texelFetch(uA, p, 0).rgb / uCount, .02); }
vec4 L(ivec2 p) { vec4 l = texelFetch(uL, p, 0); if (uFirst == 1) { l /= uCount; l.rgb /= alb(p); } return l; }
float S(ivec2 p) { vec4 s = texelFetch(uS, p, 0); return uFirst == 1 ? (s.y > 0. ? s.x / s.y : 1.) : s.x; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), lim = textureSize(uL, 0) - 1; vec4 c = L(p); float s0 = S(p); vec4 n0 = texelFetch(uN, p, 0) / uCount; vec3 a0 = alb(p); vec4 sum = vec4(0.); float ss = 0., w = 0., ws = 0.; const float K[3] = float[](.375, .25, .0625);
  float l0 = dot(c.rgb, vec3(.3333));
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    ivec2 q = clamp(p + ivec2(x, y) * int(uStep), ivec2(0), lim); vec4 l = L(q), n1 = texelFetch(uN, q, 0) / uCount; float k = K[abs(x)] * K[abs(y)];
    float d = length(n1.xyz - n0.xyz), e = length(alb(q) - a0), f = abs(dot(l.rgb, vec3(.3333)) - l0) / (l0 + .05), g = abs(l.a - c.a);
    float ww = k * exp(-d * d * 60. - e * e * 160. - f * f / (uPower * uPower) - g * g * 90.); sum += l * ww; w += ww;
    float s1 = S(q), ks = k * exp(-abs(s1 - s0) * 6. - g * g * 90.); ss += s1 * ks; ws += ks;
  }
  o = sum / w; oS = vec4(ss / ws, 1., 0., 1.);
}`;
  const FILM = `uniform sampler2D uL, uS, uA; uniform float uCount, uExposure, uShadow, uSat, uContrast, uVignette, uGrain; uniform vec3 uShadowCol; uniform int uTone, uFlat; out vec4 o;
vec3 aces(vec3 c) { c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.); }
vec3 neutral(vec3 c) { float x = min(c.r, min(c.g, c.b)), off = x < .08 ? x - 6.25 * x * x : .04; c -= off; float p = max(c.r, max(c.g, c.b)); if (p < .76) return c; float d = 1. - .76, q = 1. - d * d / (p + d - .76); c *= q / p; float g = 1. - 1. / (.15 * (p - q) + 1.); return mix(c, vec3(q), g); }
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); vec4 l = texelFetch(uL, p, 0); vec3 a = max(texelFetch(uA, p, 0).rgb / uCount, .02); float cov = clamp(l.a, 0., 1.); vec3 c = cov > 0. ? l.rgb * a / cov : vec3(0.);
  vec2 uv = gl_FragCoord.xy / vec2(textureSize(uL, 0)) - .5; c *= uExposure * (1. - uVignette * smoothstep(.15, .85, length(uv * vec2(1.1, 1.)))); c = uTone == 1 ? neutral(c) : aces(c * 1.6);
  c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, uSat); c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)); c = clamp(mix(c, c * c * (3. - 2. * c), uContrast), 0., 1.); c = clamp(c + (h(gl_FragCoord.xy) + h(gl_FragCoord.yx + 7.) - 1.) * uGrain, 0., 1.);
  float sh = clamp(1. - texelFetch(uS, p, 0).x, 0., 1.) * uShadow, al = cov + (1. - cov) * sh; if (uFlat == 1) { o = vec4(c, 1.); return; }
  o = vec4(al > 0. ? (c * cov + uShadowCol * (1. - cov) * sh) / al : vec3(0.), al);
}`;
  let clean = null;
  let film = null;
  function develop(view, tex) {
    clean ||= program(CLEAN);
    film ||= program(FILM);
    const { w, h } = view;
    const [L, S, A, N] = tex;
    const made = [];
    let src = L;
    let srcS = S;
    gl.viewport(0, 0, w, h);
    const bind = (pr, names) => names.forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE3 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(pr.at(n), 3 + i); });
    for (let i = 0; i < Math.max(1, view.clean); i++) {
      const out = [picture(w, h), picture(w, h)];
      const fb = target(out);
      gl.useProgram(clean.p);
      bind(clean, [['uL', src], ['uS', srcS], ['uA', A], ['uN', N]]);
      gl.uniform1f(clean.at('uCount'), view.spp);
      gl.uniform1i(clean.at('uFirst'), i ? 0 : 1);
      gl.uniform1f(clean.at('uStep'), view.clean ? 2 ** i : 0);
      gl.uniform1f(clean.at('uPower'), view.cleanPower * 0.6 ** i);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.deleteFramebuffer(fb);
      made.push(...out);
      [src, srcS] = out;
    }
    const out = texture(gl.TEXTURE_2D, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.NEAREST);
    const fb = target([out]);
    const f = view.film;
    gl.useProgram(film.p);
    bind(film, [['uL', src], ['uS', srcS], ['uA', A]]);
    gl.uniform1i(film.at('uFlat'), view.flat ? 1 : 0);
    gl.uniform1i(film.at('uTone'), f.tone === 'neutral' ? 1 : 0);
    gl.uniform3fv(film.at('uShadowCol'), f.shadowCol);
    for (const [n, v] of [['uCount', view.spp], ['uExposure', f.exposure], ['uShadow', f.shadow], ['uSat', f.saturation], ['uContrast', f.contrast], ['uVignette', f.vignette], ['uGrain', f.grain]]) gl.uniform1f(film.at(n), v);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const px = new Uint8ClampedArray(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb);
    [...made, ...tex, out].forEach((t) => gl.deleteTexture(t));
    const image = new ImageData(w, h);
    for (let y = 0; y < h; y++) image.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    return image;
  }

  const base64 = (blob) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(blob); });
  /** Renders the views into one picture (several views = a sheet, cols wide) and returns it encoded. */
  window.shoot = async ({ views, cols, type, quality, scale }) => {
    const { w, h } = views[0];
    const sheet = new OffscreenCanvas(w * cols, h * Math.ceil(views.length / cols));
    const g = sheet.getContext('2d');
    for (let i = 0; i < views.length; i++) {
      g.putImageData(develop(views[i], await collect(views[i])), (i % cols) * w, Math.floor(i / cols) * h);
      if (gl.isContextLost()) throw new Error('The graphics card gave up; lower the size or the steps.');
    }
    let out = sheet;
    if (scale && scale !== 1) {
      out = new OffscreenCanvas(Math.round(sheet.width * scale), Math.round(sheet.height * scale));
      const c = out.getContext('2d');
      c.imageSmoothingQuality = 'high';
      c.drawImage(sheet, 0, 0, out.width, out.height);
    }
    return base64(await out.convertToBlob({ type, quality }));
  };
  window.gpu = () => gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
})();
