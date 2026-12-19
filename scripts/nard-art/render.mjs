// Draws the nərd art into img/nard/: the five boards with their small samples
// for the picker, the checkers, the dice and the cup. Nothing is photographed or
// downloaded: every picture is worked out here from shapes, materials and light.
//
//   node scripts/nard-art/render.mjs            everything (a few minutes)
//   node scripts/nard-art/render.mjs qoz das    only these (boards, sets, "zer", "qab")
//
// Needs Edge or Chrome for the WebP files (BROWSER_PATH points to another one).
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { EAGLE_PATH, EAGLE_VIEWBOX } from '../../js/lib/dom.js';
import { SIZE, THEME_IDS, boardSurface } from './board.mjs';
import { emblem, webp } from './encode.mjs';
import { render } from './light.mjs';
import { clamp, smooth } from './noise.mjs';
import { SETS, checkerSurface, cupSurface, dieSurface, edgeSurface } from './pieces.mjs';

const OUT = fileURLToPath(new URL('../../img/nard/', import.meta.url));
const LOOKS = 4; // different pieces of each colour in a set; nard-board.js deals them out

/** Lays soft black under a picture: `dark(x, y)` is the shadow's strength at a place on the piece. */
function shadowed({ w, h, data }, k, dark) {
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      const a = data[i + 3] / 255; const s = clamp(dark((x + 0.5 - w / 2) / k, (y + 0.5 - h / 2) / k));
      const all = a + (1 - a) * s;
      if (all > 0) for (let c = 0; c < 3; c++) data[i + c] = Math.round(data[i + c] * a / all);
      data[i + 3] = Math.round(all * 255);
    }
  }
  return { w, h, data };
}
const blob = (d, blur) => 1 - smooth(-blur, blur, d);
const under = (...parts) => 1 - parts.reduce((left, p) => left * (1 - p), 1);

const disc = (x, y) => under(
  blob(Math.hypot(x - 1, y - 1.5) - 20.6, 2.4) * 0.5,
  blob(Math.hypot(x - 3, y - 4.2) - 20, 5.4) * 0.45);
const slab = (x, y) => blob(Math.max(Math.abs(x - 0.8) - 24.6, Math.abs(y - 1.8) - 5), 2.6) * 0.6;
const stand = (x, y) => under(
  blob((Math.hypot((x - 2) / 21, (y - 29) / 5.6) - 1) * 8, 4) * 0.55,
  blob((Math.hypot((x - 7) / 27, (y - 30) / 7.5) - 1) * 10, 8) * 0.4);

/** A loose piece on its own, w × h board units around its centre. */
const piece = (sample, w, h, k = 3, exposure = 1) => render({ w: w * k, h: h * k, k, ss: 4, ox: -w / 2, oy: -h / 2, at: [330, 260], exposure, sample });

async function draw(job) {
  const files = [];
  const save = async (names, images, quality) => {
    (await webp(images, quality)).forEach((data, i) => { writeFileSync(OUT + names[i] + '.webp', data); files.push(`${names[i]}.webp ${(data.length / 1024).toFixed(0)} KB`); });
  };
  if (THEME_IDS.includes(job)) {
    const sample = boardSurface(job, await emblem(EAGLE_PATH, EAGLE_VIEWBOX));
    await save([job], [render({ w: SIZE.w * 2, h: SIZE.h * 2, k: 2, ss: 2, sample })], 0.8);
    await save([`${job}-numune`], [render({ w: 132, h: 96, k: 1.15, ss: 4, sample })], 0.85);
  } else if (SETS[job]) {
    const names = []; const images = [];
    for (const [dark, color] of [[false, 'ag'], [true, 'qara']]) {
      for (let i = 1; i <= LOOKS; i++) {
        names.push(`${job}-${color}-${i}`);
        images.push(shadowed(piece(checkerSurface(job, dark, i + (dark ? 10 : 0)), 60, 60), 3, disc));
      }
      names.push(`${job}-${color}-yan`);
      images.push(shadowed(piece(edgeSurface(job, dark, 1), 58, 19), 3, slab));
    }
    await save(names, images, 0.86);
  } else if (job === 'zer') {
    const faces = [1, 2, 3, 4, 5, 6];
    await save(faces.map((v) => `zer-${v}`), faces.map((v) => piece(dieSurface(v), 40, 40)), 0.88);
  } else if (job === 'qab') {
    await save(['qab'], [shadowed(piece(cupSurface(await emblem(EAGLE_PATH, EAGLE_VIEWBOX)), 84, 84, 4, 1.5), 4, stand)], 0.88);
  } else throw new Error(`Unknown job: ${job}`);
  return files;
}

if (isMainThread) {
  mkdirSync(OUT, { recursive: true });
  const queue = process.argv.length > 2 ? process.argv.slice(2) : [...THEME_IDS, ...Object.keys(SETS), 'zer', 'qab'];
  const next = () => {
    const job = queue.shift();
    if (!job) return;
    new Worker(fileURLToPath(import.meta.url), { workerData: job })
      .on('message', (files) => console.log(files.join('\n')))
      .on('error', (err) => { console.error(job, err); process.exitCode = 1; })
      .on('exit', next);
  };
  for (let i = 0; i < Math.min(3, availableParallelism()); i++) next();
} else {
  parentPort.postMessage(await draw(workerData));
}
