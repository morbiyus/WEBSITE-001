// VAZEDGAME — renders the site's pictures with light, the way a camera would
// see real objects. Every object is modelled in code (scripts/art3d/scenes);
// nothing is downloaded or photographed. The site itself only uses the files
// this writes to img/.
//
//   node scripts/art3d/render.mjs <scene> [picture ...] [--draft] [--spp 64] [--scale 0.5] [--out folder]
//
// --draft is quick and grainy, for shaping things; leave it out for the real files.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openBrowser } from './browser.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const site = resolve(here, '../..');
const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const times = (a, k) => a.map((v) => v * k);

/** Softbox: at, look (what it points to), size [w, h], color [r, g, b], power. */
function lamp({ at, look = [0, 0, 0], size, color = [1, 1, 1], power = 10 }) {
  const f = unit(sub(look, at));
  const u = unit(cross(Math.abs(f[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0], f));
  const v = cross(f, u);
  return { c: at, u: times(u, size[0] / 2), v: times(v, size[1] / 2), e: times(color, power) };
}

/** One picture's settings (see README.md beside this file) as the page wants them. */
export function viewOf(scene, spec, opt = {}) {
  const s = { ...scene.defaults, ...spec };
  const cam = { up: [0, 1, 0], at: [0, 0, 0], fov: 30, ...scene.defaults?.camera, ...spec.camera };
  const k = opt.scale || 1;
  const fwd = unit(sub(cam.at, cam.eye));
  const right = unit(cross(fwd, cam.up));
  const { bounds } = s;
  const span = Math.max(...sub(bounds.max, bounds.min));
  const g = { mode: 'none', y: 0, color: [0.3, 0.3, 0.3], ...s.ground };
  const spp = s.spp || 256;
  return {
    w: Math.max(8, Math.round(s.w * k)), h: Math.max(8, Math.round(s.h * k)), P: s.P || [],
    spp: opt.spp || (opt.draft ? Math.max(12, Math.round(spp / 10)) : spp),
    min: bounds.min, max: bounds.max, bake: s.bake ?? 128,
    eye: cam.eye, right, up: cross(right, fwd), fwd,
    lens: [cam.ortho ? cam.ortho / 2 : Math.tan(cam.fov * Math.PI / 360), cam.ortho ? 1 : 0, cam.aperture || 0, cam.focus || Math.hypot(...sub(cam.at, cam.eye))],
    lights: (s.lights || []).map(lamp), env: s.env || [[0.9, 0.95, 1], [0.35, 0.35, 0.36], [0.12, 0.1, 0.09]],
    ground: [g.y, { none: 0, shadow: 1, solid: 2 }[g.mode], s.opaque ? 1 : 0, 0], groundCol: g.color, flat: Boolean(s.opaque),
    bounces: s.bounces || 6, safe: s.safe || 0.9, eps: s.eps || span * 2e-5, clamp: s.clamp || 12, seed: s.seed || 0,
    clean: opt.clean ?? s.clean ?? 3, cleanPower: s.cleanPower || 0.5,
    film: { tone: 'film', exposure: 1, shadow: 1, saturation: 1, contrast: 0.12, vignette: 0, grain: 0, shadowCol: [0, 0, 0], ...scene.defaults?.film, ...spec.film },
  };
}

export async function renderScene(scene, { only = [], out = site, log = console.log, ...opt } = {}) {
  const list = scene.images.filter((im) => !only.length || only.some((n) => im.file === n || im.name === n || im.file.includes(`/${n}.`)));
  if (!list.length) throw new Error(`No such picture. There are: ${scene.images.map((im) => im.name || im.file).join(', ')}`);
  const page = await openBrowser();
  const written = [];
  try {
    await page.run(readFileSync(join(here, 'page.js'), 'utf8'));
    log(await page.run('gpu()'));
    const has = (name) => new RegExp(`\\b${name}\\s*\\(`).test(scene.glsl);
    const defs = [has('vec3 env') && '#define SCENE_ENV', has('vec3 backdrop') && '#define SCENE_BACKDROP', has('float relief') && '#define SCENE_RELIEF'].filter(Boolean).join('\n');
    const ms = await page.run(`setScene(${JSON.stringify({
      shapes: scene.shapes && Object.keys(scene.shapes).length ? scene.shapes : undefined, shapeSize: scene.shapeSize, steps: scene.steps,
      lib: readFileSync(join(here, 'lib.glsl'), 'utf8'), glsl: scene.glsl, core: `${defs}\n${readFileSync(join(here, 'core.glsl'), 'utf8')}`,
    })})`);
    log(`shader ready in ${ms} ms`);
    for (const im of list) {
      const started = Date.now();
      const frames = im.frames || 1;
      const views = Array.from({ length: frames }, (_, i) => viewOf(scene, { ...im, ...(im.frame ? im.frame(i, frames) : null) }, opt));
      const type = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png' }[extname(im.file)];
      const data = await page.run(`shoot(${JSON.stringify({ views, cols: im.cols || Math.min(frames, 8), type, quality: im.quality ?? 0.86, scale: im.shrink })})`);
      const file = resolve(out, im.file);
      mkdirSync(dirname(file), { recursive: true });
      const body = Buffer.from(data, 'base64');
      writeFileSync(file, body);
      written.push(file);
      log(`${im.file}  ${views[0].w}x${views[0].h}${frames > 1 ? ` x${frames}` : ''}  ${(body.length / 1024).toFixed(0)} KB  ${((Date.now() - started) / 1000).toFixed(1)} s`);
    }
  } finally {
    await page.close();
  }
  return written;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const args = process.argv.slice(2);
  const opt = { only: [] };
  let name = null;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--draft') { opt.draft = true; opt.scale ||= 0.5; } else if (a === '--spp') opt.spp = Number(args[++i]);
    else if (a === '--scale') opt.scale = Number(args[++i]);
    else if (a === '--out') opt.out = resolve(args[++i]);
    else if (!name) name = a;
    else opt.only.push(a);
  }
  if (!name) { console.error('node scripts/art3d/render.mjs <scene> [picture ...] [--draft] [--spp n] [--scale k] [--out folder]'); process.exit(2); }
  const file = /\.mjs$/.test(name) ? resolve(name) : join(here, 'scenes', `${name}.mjs`);
  await renderScene((await import(pathToFileURL(file).href)).default, opt);
  process.exit(0);
}
