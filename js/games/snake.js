// VAZEDGAME — Snake. Grid with obstacles, wall collisions, best score per browser.
// A real snake in a terrarium, seen from above. Every picture is rendered from
// a model (scripts/art3d/scenes/snake-skin.mjs, snake-ground.mjs): the sand in
// its walnut frame, the stones, the apple, and per species a long strip of skin
// and the head. The body is laid out of thin slices of the strip along a path
// that rounds its corners behind the head, so the snake glides between cells.
import { h } from '../lib/dom.js';
import { readBest, writeBest } from './storage.js';

const SIZE = 20;
const TICK_MS = 150;
const BEST_KEY = 'snakeHighScore';
// Albino Burmese python, white-lipped island pit viper (blue form), corn snake, green tree python.
const COLORS = [['yellow', 'Sarı'], ['blue', 'Mavi'], ['red', 'Qırmızı'], ['green', 'Yaşıl']];
const DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

// The pictures and their measurements (see the scenes). A cell is 4 cm, the body 2.8 cm wide.
const ART = '/img/snake/';
const CM = 4;                                // cm in a cell
const BODY = 1.4;                            // half the body's width, cm
const FLOOR_RIM = 40 / 1160;                 // the frame's share of the floor picture, on each side
const STRIP = { w: 1200, h: 80, cells: 12 }; // one repeat of the skin: 12 cells long, 0.8 of a cell across
const HEAD = { w: 204, h: 129, px: 30, back: 4.8 }; // the heads: 30 px per cm, the head's middle 4.8 cm from the left
/**
 * Per species, in cm from the head's middle: the snout tip, the angle of the jaws, the head's half width there,
 * the neck's, and how long the jaws take to narrow into it (the scene's HS, HJ, HW, HN, LN); the tongue.
 */
const SPECIES = [
  { snout: 1.85, jaw: -2.25, head: 1.55, neck: 1, taper: 1.3, tongue: '#B4505E' },    // albino Burmese python
  { snout: 1.9, jaw: -1.7, head: 1.8, neck: 0.78, taper: 1, tongue: '#1C1A22' },      // white-lipped island pit viper
  { snout: 1.8, jaw: -1.8, head: 1.45, neck: 1.02, taper: 1, tongue: '#2A0E12' },     // corn snake
  { snout: 1.85, jaw: -1.8, head: 1.7, neck: 0.85, taper: 1.05, tongue: '#3A1018' }, // green tree python
];
const FALLBACK = ['#E3CF8E', '#2D7FB0', '#C46A3A', '#2E8C3C']; // drawn until the skin has loaded
const STONE = 1.4;                           // the stones are pictured 1.4 cells wide, the apple 2.2: its shadow reaches further
const APPLE = { size: 2.2, px: 264 };
const STONES = 6;

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const load = (name) => Object.assign(new Image(), { src: `${ART}${name}.webp`, decoding: 'async' });
const ready = (img) => img.complete && img.naturalWidth > 0;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The body's width d cm behind the head's middle, as a share of its full width: narrow behind the jaws, then filling out. */
function girth(sp, d) {
  const neckEnd = -sp.jaw + sp.taper;
  if (d < neckEnd) return (sp.head + (sp.neck - sp.head) * smooth(-sp.jaw, neckEnd, d)) / BODY;
  return (sp.neck + (BODY - sp.neck) * smooth(neckEnd, neckEnd + 4, d)) / BODY;
}

/** An offscreen canvas of w x h device pixels with the picture drawn into it. */
function scaled(w, hgt, paint) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(hgt));
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  paint(g, c.width, c.height);
  return c;
}

/**
 * The path the body follows, in cells, from the head (u = 0 at the head's cell) back
 * along the chain of cells. A corner is rounded only once the head has left it, so
 * nothing jumps when a turn is made: its rounding grows while the head moves on.
 */
function makePath(chain, headU) {
  const n = chain.length;
  const dir = (a, b) => ({ x: chain[b].x - chain[a].x, y: chain[b].y - chain[a].y });
  const round = chain.map((c, k) => {
    if (k === 0 || k === n - 1) return 0;
    const a = dir(k - 1, k);
    const b = dir(k, k + 1);
    return a.x === b.x && a.y === b.y ? 0 : 0.5 * Math.min(1, Math.max(0, k - headU));
  });
  const bezier = (k, t) => {
    const c = chain[k];
    const r = round[k];
    const ax = c.x + (chain[k - 1].x - c.x) * r;
    const ay = c.y + (chain[k - 1].y - c.y) * r;
    const bx = c.x + (chain[k + 1].x - c.x) * r;
    const by = c.y + (chain[k + 1].y - c.y) * r;
    const s = 1 - t;
    return {
      x: s * s * ax + 2 * s * t * c.x + t * t * bx, y: s * s * ay + 2 * s * t * c.y + t * t * by,
      tx: s * (c.x - ax) + t * (bx - c.x), ty: s * (c.y - ay) + t * (by - c.y),
    };
  };
  /** Point and direction (towards the tail) at u. */
  return (u) => {
    const k = Math.max(0, Math.min(n - 2, Math.floor(u)));
    const f = u - k;
    if (round[k] && f < round[k]) return bezier(k, (f + round[k]) / (2 * round[k]));
    if (round[k + 1] && f > 1 - round[k + 1]) return bezier(k + 1, (f - 1 + round[k + 1]) / (2 * round[k + 1]));
    const a = chain[k];
    const b = chain[k + 1];
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, tx: b.x - a.x, ty: b.y - a.y };
  };
}

export function mountSnake(root) {
  let snake = [];
  let prev = [];
  let obstacles = new Set();
  let food = null;
  let dir = DIRS.right;
  let nextDir = DIRS.right;
  let timer = null;
  let running = false;
  let started = false;
  let score = 0;
  let best = readBest(BEST_KEY);
  let color = 'yellow';
  let stepAt = 0;
  let deadAt = 0;
  let crumbs = [];
  let bite = null;
  let dust = [];
  let size = 0;
  let dpr = 1;
  let layer = null;
  let kit = null;
  let frame = 0;
  let round = 0;

  const pics = { floor: load('zemin'), skin: load('deri'), heads: load('bas'), stones: load('das'), apple: load('alma') };
  Object.values(pics).forEach((img) => img.addEventListener('load', () => { layer = null; kit = null; }));

  const key = (x, y) => y * SIZE + x;
  const canvas = h('canvas', { class: 'snake-canvas' });
  const ctx = canvas.getContext('2d');
  const board = h('div', { class: 'snake-board', role: 'img', 'aria-label': 'Snake oyun sahəsi' }, canvas);
  const overlay = h('div', { class: 'game-overlay', hidden: true });
  const scoreEl = h('output', { class: 'stat-value' }, '0');
  const bestEl = h('output', { class: 'stat-value' }, String(best));
  const startBtn = h('button', { type: 'button', class: 'btn btn-primary', onClick: () => toggle() }, 'Başla');
  const restartBtn = h('button', { type: 'button', class: 'btn btn-ghost', onClick: () => reset() }, 'Yenidən');
  const swatches = COLORS.map(([value, label]) => h('button', {
    type: 'button', class: ['swatch', `swatch-${value}`], 'aria-label': label, 'aria-pressed': String(value === color),
    onClick: () => { color = value; kit = null; swatches.forEach((b) => b.setAttribute('aria-pressed', String(b === swatchFor(value)))); },
  }));
  const swatchFor = (value) => swatches[COLORS.findIndex(([v]) => v === value)];
  const pad = h('div', { class: 'dpad', 'aria-label': 'İstiqamət düymələri' },
    ['up', 'left', 'right', 'down'].map((d) => h('button', {
      type: 'button', class: ['dpad-btn', `dpad-${d}`], 'aria-label': { up: 'Yuxarı', down: 'Aşağı', left: 'Sola', right: 'Sağa' }[d],
      onClick: () => turn(DIRS[d]),
    }, { up: '▲', down: '▼', left: '◀', right: '▶' }[d])));

  root.append(
    h('div', { class: 'game-bar' },
      h('div', { class: 'stat' }, h('span', { class: 'stat-label' }, 'Xal'), scoreEl),
      h('div', { class: 'stat' }, h('span', { class: 'stat-label' }, 'Rekord'), bestEl),
      h('div', { class: 'swatches', role: 'group', 'aria-label': 'İlanın rəngi' }, swatches),
      h('div', { class: 'game-buttons' }, startBtn, restartBtn)),
    h('div', { class: 'game-stage' }, board, overlay),
    pad);

  // ---------- canvas size ----------

  function fit() {
    const w = board.clientWidth;
    const d = Math.min(2, window.devicePixelRatio || 1);
    if (!w || (w === size && d === dpr)) return;
    size = w;
    dpr = d;
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(w * d);
    layer = null;
    kit = null;
  }
  const resize = new ResizeObserver(fit);
  resize.observe(board);

  // Device pixels: the grid starts inside the frame of the floor picture.
  const geometry = () => {
    const full = canvas.width;
    const rim = full * FLOOR_RIM;
    return { rim, cell: (full - 2 * rim) / SIZE };
  };

  // The floor and the stones change only on a new round or a new size.
  function buildLayer() {
    const { rim, cell } = geometry();
    layer = scaled(canvas.width, canvas.height, (g, w, hgt) => {
      if (ready(pics.floor)) g.drawImage(pics.floor, 0, 0, w, hgt);
      else { g.fillStyle = '#2B231B'; g.fillRect(0, 0, w, hgt); }
      const s = cell * STONE;
      obstacles.forEach((k) => {
        const x = rim + ((k % SIZE) + 0.5) * cell;
        const y = rim + (Math.floor(k / SIZE) + 0.5) * cell;
        if (!ready(pics.stones)) { g.fillStyle = '#6E6860'; g.beginPath(); g.arc(x, y, cell * 0.42, 0, Math.PI * 2); g.fill(); return; }
        const v = (k * 7 + round) % STONES;
        g.drawImage(pics.stones, v * 168, 0, 168, 168, x - s / 2, y - s / 2, s, s);
      });
    });
  }

  // The pictures of the chosen snake and the apple, scaled once to the cell.
  function buildKit() {
    const { cell } = geometry();
    const sp = COLORS.findIndex(([v]) => v === color);
    const k = cell / 100; // the strip has 100 pixels per cell
    const strip = ready(pics.skin) && scaled(STRIP.w * k * 2, STRIP.h * k, (g, w, hgt) => {
      g.drawImage(pics.skin, 0, sp * STRIP.h, STRIP.w, STRIP.h, 0, 0, w / 2, hgt); // twice, so a slice never runs off the end
      g.drawImage(pics.skin, 0, sp * STRIP.h, STRIP.w, STRIP.h, w / 2, 0, w / 2, hgt);
    });
    const hk = cell / CM / HEAD.px; // head picture pixels to device pixels
    const head = ready(pics.heads) && scaled(HEAD.w * hk, HEAD.h * hk, (g, w, hgt) => {
      g.drawImage(pics.heads, sp * HEAD.w, 0, HEAD.w, HEAD.h, 0, 0, w, hgt);
      const x = (cm) => (cm + HEAD.back) * HEAD.px * hk;
      const fade = g.createLinearGradient(x(SPECIES[sp].jaw - 1), 0, x(SPECIES[sp].jaw - 0.15), 0); // behind the jaws the body takes over
      fade.addColorStop(0, 'rgba(0, 0, 0, 0)');
      fade.addColorStop(1, '#000');
      g.globalCompositeOperation = 'destination-in';
      g.fillStyle = fade;
      g.fillRect(0, 0, w, hgt);
    });
    const s = cell * APPLE.size;
    const apples = ready(pics.apple) && [0, 1].map((i) => scaled(s, s, (g, w, hgt) => g.drawImage(pics.apple, i * APPLE.px, 0, APPLE.px, APPLE.px, 0, 0, w, hgt)));
    // The snake's shadow is drawn small and scaled up, which softens it; so is the light on its back.
    const shade = [5, 12, 2].map((down) => scaled(canvas.width / down, canvas.height / down, () => {}));
    kit = { sp, cell, strip, head, headK: hk, apples, shade };
  }

  // ---------- drawing ----------

  function render(now) {
    frame = requestAnimationFrame(render);
    if (!size) return;
    if (!layer) buildLayer();
    if (!kit) buildKit();
    const { rim, cell } = geometry();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(layer, 0, 0);
    const at = (x, y) => ({ x: rim + (x + 0.5) * cell, y: rim + (y + 0.5) * cell });
    if (bite) drawBite(at(bite.x, bite.y), cell, now);
    if (food) drawApple(at(food.x, food.y), cell, 0, 1);
    drawCrumbs(cell, now);
    drawSnake(rim, cell, running ? Math.min(1, (now - stepAt) / TICK_MS) : 1, now, !calm());
    drawDust(cell, now);
  }

  function drawApple(p, cell, which, k) {
    const s = cell * APPLE.size * k;
    if (kit.apples) { ctx.drawImage(kit.apples[which], p.x - s / 2, p.y - s / 2, s, s); return; }
    ctx.fillStyle = '#A3201A';
    ctx.beginPath();
    ctx.arc(p.x, p.y, cell * 0.4 * k, 0, Math.PI * 2);
    ctx.fill();
  }

  /** What is left of the apple for a moment after the bite, sinking under the head. */
  function drawBite(p, cell, now) {
    const age = (now - bite.born) / 260;
    if (age >= 1) { bite = null; return; }
    ctx.globalAlpha = 1 - age * age;
    drawApple(p, cell, 1, 1 - 0.35 * age);
    ctx.globalAlpha = 1;
  }

  function drawSnake(rim, cell, t, now, motion) {
    if (!snake.length) return;
    const sp = SPECIES[kit.sp];
    const n = snake.length;
    const tail = prev[n - 1] || prev[prev.length - 1] || snake[n - 1];
    const chain = [...snake, tail].filter((c, i, all) => !i || c.x !== all[i - 1].x || c.y !== all[i - 1].y);
    const headU = 1 - t;
    const tailU = Math.max(headU + 0.6, Math.min(chain.length - 1, n - t));
    const path = makePath(chain.length > 1 ? chain : [chain[0], { x: chain[0].x - dir.x, y: chain[0].y - dir.y }], headU);
    const px = (p) => ({ x: rim + (p.x + 0.5) * cell, y: rim + (p.y + 0.5) * cell });
    const length = tailU - headU;
    const taperLen = Math.min(3, Math.max(1.2, 0.22 * length));
    // Half the body's width in cells, u along the path: the neck, then the tail thinning to a point.
    const half = (u) => (BODY / CM) * girth(sp, (u - headU) * CM) * (0.06 + 0.94 * Math.min(1, (tailU - u) / taperLen) ** 0.8);
    const head = px(path(headU));
    const behind = px(path(Math.min(tailU, headU + 0.35)));
    const fa = Math.atan2(head.y - behind.y, head.x - behind.x);
    const start = headU + (-sp.jaw - 0.6) / CM; // the body starts under the jaws
    // Points along the body and its width there; a stroke along them is one path per run of the same width.
    const spine = [];
    for (let u = start; ; u = Math.min(tailU, u + 0.15)) {
      spine.push({ ...px(path(u)), w: Math.round(cell * 2 * half(u) * 4) / 4 });
      if (u >= tailU) break;
    }
    const trace = (g, k, ox, oy, from = 0) => {
      for (let i = from + 1; i < spine.length;) {
        const w = spine[i].w;
        g.lineWidth = w * k;
        g.beginPath();
        g.moveTo(spine[i - 1].x + ox, spine[i - 1].y + oy);
        for (; i < spine.length && spine[i].w === w; i++) g.lineTo(spine[i].x + ox, spine[i].y + oy);
        g.stroke();
      }
    };
    const pad = (c) => {
      const k = c.width / canvas.width;
      const g = c.getContext('2d');
      g.globalCompositeOperation = 'source-over';
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      g.setTransform(k, 0, 0, k, 0, 0);
      g.lineCap = 'round';
      g.lineJoin = 'round';
      return g;
    };

    // The head as an ellipse, for its shadow and its light.
    const mid = (sp.snout + sp.jaw) / 2 / CM * cell;
    const oval = (g, k, ox, oy) => {
      g.beginPath();
      g.ellipse(head.x + Math.cos(fa) * mid + ox, head.y + Math.sin(fa) * mid + oy, cell * (sp.snout - sp.jaw) / 2 / CM * k, cell * sp.head / CM * k, fa, 0, Math.PI * 2);
      g.fill();
    };

    // The shadow, soft and away from the lamp (upper left): a wide faint one and a close darker one.
    for (const [i, off, alpha] of [[1, 0.16, 0.34], [0, 0.06, 0.4]]) {
      const c = kit.shade[i];
      const g = pad(c);
      g.fillStyle = '#000';
      g.strokeStyle = '#000';
      trace(g, 1 + i * 0.25, 0, 0);
      oval(g, 1 + i * 0.25, 0, 0);
      ctx.globalAlpha = alpha;
      ctx.drawImage(c, cell * off, cell * off * 1.25, canvas.width, canvas.height);
    }
    ctx.globalAlpha = 1;

    // The skin was lit from straight above; the lamp of the room is up to the left: a sheen along the near
    // side of the back and the head, the far side a little darker. Mid grey leaves the skin as it is
    // (soft light); source-atop keeps every later stroke inside the snake.
    const sheen = () => {
      const c = kit.shade[2];
      const k = c.width / canvas.width;
      const g = pad(c);
      g.setTransform(k * Math.cos(fa), k * Math.sin(fa), -k * Math.sin(fa), k * Math.cos(fa), k * head.x, k * head.y);
      g.drawImage(kit.head, -HEAD.back * HEAD.px * kit.headK, -kit.head.height / 2);
      g.setTransform(k, 0, 0, k, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = '#808080';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.globalCompositeOperation = 'source-over';
      const o = cell * BODY / CM;
      const oh = cell * sp.head / CM;
      g.strokeStyle = '#808080';
      trace(g, 0.96, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      for (const [colour, w, off] of [['#000', 1, 0], ['#808080', 1, -0.28]]) {
        g.strokeStyle = colour;
        g.fillStyle = colour;
        trace(g, w, off * o, off * o);
        oval(g, w, off * oh, off * oh);
      }
      g.strokeStyle = '#FFF';
      trace(g, 0.28, -0.3 * o, -0.3 * o, 1); // the sheen starts behind the jaws
      ctx.globalCompositeOperation = 'soft-light';
      ctx.globalAlpha = 0.65;
      ctx.drawImage(c, 0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    };

    // The body: thin slices of the skin strip, each turned to the path and narrowed to the body's width there.
    if (kit.strip) {
      const perCell = kit.strip.width / 2 / STRIP.cells;
      const sh = kit.strip.height;
      const step = Math.max(1.2, cell / 30) / cell;
      const sw = step * cell * 2.4;
      for (let u = start; u < tailU; u += step) {
        const p = path(u);
        const l = Math.hypot(p.tx, p.ty) || 1;
        const bx = p.tx / l;
        const by = p.ty / l;
        const w = (half(u) * CM) / BODY; // the strip's body is the full width at scale 1
        const s = px(p);
        let sx = (((u - headU) % STRIP.cells) + STRIP.cells) % STRIP.cells; // the skin keeps its place on the body
        if (sx < STRIP.cells / 2) sx += STRIP.cells;
        ctx.setTransform(bx, by, by * w, -bx * w, s.x, s.y);
        ctx.drawImage(kit.strip, sx * perCell - sw / 2, 0, sw, sh, -sw / 2, -sh / 2, sw, sh);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    } else {
      ctx.strokeStyle = FALLBACK[kit.sp];
      ctx.lineCap = 'round';
      ctx.lineWidth = cell * 0.68;
      ctx.beginPath();
      for (let u = headU; u <= tailU; u += 0.25) { const s = px(path(u)); ctx.lineTo(s.x, s.y); }
      ctx.stroke();
    }

    // The tongue flicks out now and then, from under the snout.
    ctx.setTransform(Math.cos(fa), Math.sin(fa), -Math.sin(fa), Math.cos(fa), head.x, head.y);
    const flick = (now % 1700) / 380;
    if (motion && running && !deadAt && flick < 1) {
      const out = Math.sin(flick * Math.PI);
      const base = (sp.snout / CM) * cell - cell * 0.06;
      const tip = base + cell * 0.4 * out;
      const fork = cell * 0.1 * out;
      const wag = Math.sin(now / 28) * cell * 0.025 * out;
      const lick = (dx, dy, colour) => {
        ctx.strokeStyle = colour;
        ctx.beginPath();
        ctx.moveTo(base + dx, dy);
        ctx.quadraticCurveTo((base + tip) / 2 + dx, wag + dy, tip + dx, wag * 0.5 + dy);
        ctx.lineTo(tip + fork + dx, wag * 0.5 - fork * 0.7 + dy);
        ctx.moveTo(tip + dx, wag * 0.5 + dy);
        ctx.lineTo(tip + fork + dx, wag * 0.5 + fork * 0.7 + dy);
        ctx.stroke();
      };
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(1, cell * 0.035);
      ctx.globalAlpha = 0.35;
      lick(cell * 0.03, cell * 0.04, '#000'); // its shadow on the sand
      ctx.globalAlpha = 1;
      lick(0, 0, sp.tongue);
    }
    // The head, turned the way the snake is going.
    if (kit.head) {
      ctx.drawImage(kit.head, -HEAD.back * HEAD.px * kit.headK, -kit.head.height / 2);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (kit.strip) sheen();
    } else {
      ctx.fillStyle = FALLBACK[kit.sp];
      ctx.beginPath();
      ctx.ellipse(cell * 0.05, 0, cell * 0.5, cell * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ---------- eating and crashing ----------

  /** The bite: a few crumbs of white flesh and red peel fall round the apple. */
  function bitten(cellX, cellY) {
    if (calm()) return;
    const born = performance.now();
    bite = { x: cellX, y: cellY, born };
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2;
      const far = 0.3 + Math.random() * 0.45;
      crumbs.push({ x: cellX + 0.5, y: cellY + 0.5, dx: Math.cos(a) * far, dy: Math.sin(a) * far, r: 0.025 + Math.random() * 0.035, peel: Math.random() < 0.35, turn: Math.random() * 3, born });
    }
  }

  function drawCrumbs(cell, now) {
    if (!crumbs.length) return;
    const { rim } = geometry();
    crumbs = crumbs.filter((c) => now - c.born < 1400);
    for (const c of crumbs) {
      const age = (now - c.born) / 1400;
      const fly = Math.min(1, (now - c.born) / 220);
      const ease = 1 - (1 - fly) ** 3;
      const x = rim + (c.x + c.dx * ease) * cell;
      const y = rim + (c.y + c.dy * ease) * cell;
      ctx.globalAlpha = Math.min(1, (1 - age) * 3);
      ctx.fillStyle = 'rgba(10, 6, 4, 0.45)';
      ctx.beginPath();
      ctx.ellipse(x + cell * 0.02, y + cell * 0.03, c.r * cell, c.r * cell * 0.7, c.turn, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c.peel ? '#8E1A14' : '#E6D6A8';
      ctx.beginPath();
      ctx.ellipse(x, y, c.r * cell, c.r * cell * 0.7, c.turn, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** The crash throws up a little sand where the head hit. */
  function raiseDust() {
    if (calm() || !snake.length) return;
    const born = performance.now();
    const x = snake[0].x + 0.5 + nextDir.x * 0.45;
    const y = snake[0].y + 0.5 + nextDir.y * 0.45;
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const far = 0.2 + Math.random() * 0.7;
      dust.push({ x, y, dx: Math.cos(a) * far - nextDir.x * 0.3, dy: Math.sin(a) * far - nextDir.y * 0.3, r: 0.2 + Math.random() * 0.25, born, life: 600 + Math.random() * 500 });
    }
  }

  function drawDust(cell, now) {
    if (!dust.length) return;
    const { rim } = geometry();
    dust = dust.filter((d) => now - d.born < d.life);
    for (const d of dust) {
      const age = (now - d.born) / d.life;
      const ease = 1 - (1 - age) ** 2;
      const x = rim + (d.x + d.dx * ease) * cell;
      const y = rim + (d.y + d.dy * ease) * cell;
      const r = d.r * cell * (0.6 + ease);
      const puff = ctx.createRadialGradient(x, y, 0, x, y, r);
      puff.addColorStop(0, `rgba(120, 100, 78, ${0.34 * (1 - age)})`);
      puff.addColorStop(1, 'rgba(120, 100, 78, 0)');
      ctx.fillStyle = puff;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  // ---------- rules ----------

  function randomFree() {
    for (;;) {
      const x = Math.floor(Math.random() * SIZE);
      const y = Math.floor(Math.random() * SIZE);
      const k = key(x, y);
      if (!obstacles.has(k) && !snake.some((p) => key(p.x, p.y) === k) && (!food || key(food.x, food.y) !== k)) return { x, y };
    }
  }

  function reset() {
    stop();
    started = false;
    score = 0;
    deadAt = 0;
    crumbs = [];
    dust = [];
    bite = null;
    round += 1;
    scoreEl.textContent = '0';
    const mid = SIZE / 2;
    snake = [{ x: mid, y: mid }, { x: mid - 1, y: mid }, { x: mid - 2, y: mid }];
    prev = snake.map((p) => ({ ...p }));
    dir = DIRS.right;
    nextDir = DIRS.right;
    obstacles = new Set();
    const safeRow = mid; // keep the starting row clear
    while (obstacles.size < Math.floor(SIZE * SIZE * 0.06)) {
      const x = Math.floor(Math.random() * SIZE);
      const y = Math.floor(Math.random() * SIZE);
      if (y === safeRow) continue;
      obstacles.add(key(x, y));
    }
    layer = null;
    food = null;
    food = randomFree();
    overlay.hidden = true;
    startBtn.textContent = 'Başla';
  }

  function step() {
    dir = nextDir;
    prev = snake.map((p) => ({ ...p }));
    stepAt = performance.now();
    const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
    const hitWall = head.x < 0 || head.y < 0 || head.x >= SIZE || head.y >= SIZE;
    if (hitWall || obstacles.has(key(head.x, head.y)) || snake.some((p) => p.x === head.x && p.y === head.y)) {
      return gameOver();
    }
    snake.unshift(head);
    if (head.x === food.x && head.y === food.y) {
      score += 1;
      scoreEl.textContent = String(score);
      if (score > best) {
        best = score;
        bestEl.textContent = String(best);
        writeBest(BEST_KEY, best);
      }
      bitten(food.x, food.y);
      food = randomFree();
    } else {
      snake.pop();
    }
  }

  function turn(d) {
    if (d.x === -dir.x && d.y === -dir.y) return; // no reversing into yourself
    nextDir = d;
    if (!started) toggle();
  }

  function stop() {
    clearInterval(timer);
    timer = null;
    running = false;
  }

  function toggle() {
    if (!overlay.hidden) reset();
    if (running) {
      stop();
      startBtn.textContent = 'Davam et';
      return;
    }
    started = true;
    running = true;
    prev = snake.map((p) => ({ ...p }));
    stepAt = performance.now();
    startBtn.textContent = 'Dayandır';
    // The whole board (on phones with the arrow buttons) has to be on the screen.
    (pad.offsetHeight ? pad : board).scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
    timer = setInterval(step, TICK_MS);
  }

  function gameOver() {
    stop();
    deadAt = performance.now();
    raiseDust();
    if (!calm()) {
      board.classList.remove('is-hit');
      void board.offsetWidth; // restart the shake
      board.classList.add('is-hit');
    }
    overlay.replaceChildren(
      h('p', { class: 'game-overlay-title' }, 'Oyun bitdi'),
      h('p', null, `Xal: ${score}${score > 0 && score === best ? '. Yeni rekord!' : ''}`),
      h('button', { type: 'button', class: 'btn btn-primary', onClick: () => { reset(); toggle(); } }, 'Yenidən oyna'));
    overlay.hidden = false;
    startBtn.textContent = 'Başla';
    overlay.querySelector('button').focus();
  }

  const onKey = (e) => {
    if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
    const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
    if (map[e.key]) {
      e.preventDefault();
      turn(DIRS[map[e.key]]);
    } else if (e.key === 'p' || e.key === 'P' || e.key === ' ') {
      e.preventDefault();
      toggle();
    } else if (e.key === 'r' || e.key === 'R') {
      reset();
    }
  };

  // Swipe: the snake goes the way the finger moves.
  let touch = null;
  const onTouchStart = (e) => { touch = { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY }; };
  const onTouchEnd = (e) => {
    if (!touch) return;
    const dx = e.changedTouches[0].clientX - touch.x;
    const dy = e.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) turn(dx > 0 ? DIRS.right : DIRS.left);
    else turn(dy > 0 ? DIRS.down : DIRS.up);
  };
  const onTouchMove = (e) => { if (running) e.preventDefault(); };

  document.addEventListener('keydown', onKey);
  board.addEventListener('touchstart', onTouchStart, { passive: true });
  board.addEventListener('touchend', onTouchEnd, { passive: true });
  board.addEventListener('touchmove', onTouchMove, { passive: false });
  board.addEventListener('animationend', () => board.classList.remove('is-hit'));
  reset();
  fit();
  frame = requestAnimationFrame(render);

  return () => {
    stop();
    cancelAnimationFrame(frame);
    resize.disconnect();
    document.removeEventListener('keydown', onKey);
  };
}
