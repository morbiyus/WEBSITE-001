// VAZEDGAME — Snake. Grid with obstacles, wall collisions, best score per browser.
// Drawn on a sharp (HiDPI) canvas: the snake glides between cells as a glossy
// tube, the food is a cut ruby and eating it throws gold sparks. Rules unchanged.
import { h } from '../lib/dom.js';
import { readBest, writeBest } from './storage.js';

const SIZE = 20;
const TICK_MS = 150;
const BEST_KEY = 'snakeHighScore';
const COLORS = [['yellow', 'Sarı'], ['blue', 'Mavi'], ['red', 'Qırmızı'], ['green', 'Yaşıl']];
const DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
// Tube shading for each colour: dark rim, body, highlight, glow around the head.
const SKINS = {
  yellow: { rim: '#5E4512', body: '#D4AF37', light: '#FFF4C4', glow: 'rgba(232, 194, 90, 0.45)' },
  blue: { rim: '#123A66', body: '#4F9BE6', light: '#DCEEFF', glow: 'rgba(90, 169, 240, 0.45)' },
  red: { rim: '#6B1610', body: '#E5564A', light: '#FFDAD3', glow: 'rgba(255, 107, 94, 0.45)' },
  green: { rim: '#14502C', body: '#4CC47C', light: '#DAFFE7', glow: 'rgba(95, 208, 138, 0.45)' },
};

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function roundRect(g, x, y, w, hgt, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + hgt, r);
  g.arcTo(x + w, y + hgt, x, y + hgt, r);
  g.arcTo(x, y + hgt, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function dot(g, x, y, r) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

/** An obsidian block with a gold bevel. */
function drawBlock(g, x, y, cell) {
  const pad = cell * 0.07;
  const side = cell - pad * 2;
  const r = cell * 0.16;
  g.save();
  g.shadowColor = 'rgba(0, 0, 0, 0.75)';
  g.shadowBlur = cell * 0.4;
  g.shadowOffsetY = cell * 0.12;
  const fill = g.createLinearGradient(x, y, x, y + cell);
  fill.addColorStop(0, '#3E3428');
  fill.addColorStop(0.5, '#1C1711');
  fill.addColorStop(1, '#080605');
  g.fillStyle = fill;
  roundRect(g, x + pad, y + pad, side, side, r);
  g.fill();
  g.restore();
  g.lineWidth = Math.max(1, cell * 0.05);
  g.strokeStyle = 'rgba(212, 175, 55, 0.5)';
  roundRect(g, x + pad, y + pad, side, side, r);
  g.stroke();
  g.fillStyle = 'rgba(245, 228, 160, 0.13)';
  roundRect(g, x + pad * 2, y + pad * 1.7, side - pad * 2, side * 0.3, r * 0.6);
  g.fill();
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
  let sparks = [];
  let pops = [];
  let size = 0;
  let dpr = 1;
  let layer = null;
  let frame = 0;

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
    onClick: () => { color = value; swatches.forEach((b) => b.setAttribute('aria-pressed', String(b === swatchFor(value)))); },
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
  }
  const resize = new ResizeObserver(fit);
  resize.observe(board);

  // The felt, the cells and the blocks change only on a new round or a new size.
  function buildLayer() {
    const c = document.createElement('canvas');
    c.width = canvas.width;
    c.height = canvas.height;
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cell = size / SIZE;
    const felt = g.createRadialGradient(size / 2, size * 0.4, size * 0.05, size / 2, size / 2, size * 0.78);
    felt.addColorStop(0, '#1C150C');
    felt.addColorStop(0.6, '#0C0906');
    felt.addColorStop(1, '#030202');
    g.fillStyle = felt;
    g.fillRect(0, 0, size, size);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        g.fillStyle = (x + y) % 2 ? 'rgba(212, 175, 55, 0.045)' : 'rgba(212, 175, 55, 0.022)';
        roundRect(g, x * cell + 1, y * cell + 1, cell - 2, cell - 2, cell * 0.18);
        g.fill();
      }
    }
    obstacles.forEach((k) => drawBlock(g, (k % SIZE) * cell, Math.floor(k / SIZE) * cell, cell));
    const vignette = g.createRadialGradient(size / 2, size / 2, size * 0.36, size / 2, size / 2, size * 0.74);
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
    g.fillStyle = vignette;
    g.fillRect(0, 0, size, size);
    layer = c;
  }

  // ---------- drawing ----------

  function render(now) {
    frame = requestAnimationFrame(render);
    if (!size) return;
    if (!layer) buildLayer();
    const cell = size / SIZE;
    const motion = !calm();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(layer, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (food) drawFood(cell, now, motion);
    drawSnake(cell, running ? Math.min(1, (now - stepAt) / TICK_MS) : 1, now);
    drawSparks(cell, now);
    if (deadAt) {
      const k = 1 - (now - deadAt) / 600;
      if (k > 0) {
        ctx.fillStyle = `rgba(255, 70, 50, ${0.32 * k})`;
        ctx.fillRect(0, 0, size, size);
      }
    }
  }

  function drawFood(cell, now, motion) {
    const cx = (food.x + 0.5) * cell;
    const cy = (food.y + 0.5) * cell;
    const r = cell * 0.4 * (motion ? 1 + Math.sin(now / 260) * 0.06 : 1);
    const halo = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 2.6);
    halo.addColorStop(0, 'rgba(255, 96, 80, 0.42)');
    halo.addColorStop(0.5, 'rgba(212, 175, 55, 0.12)');
    halo.addColorStop(1, 'rgba(212, 175, 55, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(cx - r * 2.6, cy - r * 2.6, r * 5.2, r * 5.2);

    // A brilliant-cut ruby seen from the side: table, crown, pavilion.
    const tl = [cx - r * 0.58, cy - r * 0.62];
    const tr = [cx + r * 0.58, cy - r * 0.62];
    const gr = [cx + r, cy - r * 0.12];
    const gl = [cx - r, cy - r * 0.12];
    const tip = [cx, cy + r];
    const gem = () => {
      ctx.beginPath();
      ctx.moveTo(...tl); ctx.lineTo(...tr); ctx.lineTo(...gr); ctx.lineTo(...tip); ctx.lineTo(...gl);
      ctx.closePath();
    };
    ctx.save();
    ctx.shadowColor = 'rgba(255, 70, 50, 0.75)';
    ctx.shadowBlur = cell * 0.5;
    const body = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
    body.addColorStop(0, '#FF9C8E');
    body.addColorStop(0.42, '#E0283A');
    body.addColorStop(1, '#5E0710');
    ctx.fillStyle = body;
    gem();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255, 226, 214, 0.32)';
    ctx.beginPath();
    ctx.moveTo(...tl); ctx.lineTo(...tr); ctx.lineTo(...gr); ctx.lineTo(...gl);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 236, 228, 0.5)';
    ctx.lineWidth = Math.max(0.75, cell * 0.03);
    ctx.beginPath();
    ctx.moveTo(...gl); ctx.lineTo(...gr);
    ctx.moveTo(cx - r * 0.34, gl[1]); ctx.lineTo(...tip);
    ctx.moveTo(cx + r * 0.34, gr[1]); ctx.lineTo(...tip);
    ctx.moveTo(...tl); ctx.lineTo(cx - r * 0.34, gl[1]);
    ctx.moveTo(...tr); ctx.lineTo(cx + r * 0.34, gr[1]);
    ctx.stroke();
    ctx.strokeStyle = '#E8C25A';
    ctx.lineWidth = Math.max(1, cell * 0.05);
    gem();
    ctx.stroke();

    if (motion) {
      const s = r * 0.36 * (0.55 + 0.45 * Math.abs(Math.sin(now / 340)));
      const sx = cx + r * 0.42;
      const sy = cy - r * 0.6;
      ctx.fillStyle = 'rgba(255, 251, 234, 0.95)';
      ctx.beginPath();
      ctx.moveTo(sx, sy - s);
      ctx.quadraticCurveTo(sx, sy, sx + s, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy + s);
      ctx.quadraticCurveTo(sx, sy, sx - s, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy - s);
      ctx.fill();
    }
  }

  function drawSnake(cell, t, now) {
    if (!snake.length) return;
    const skin = SKINS[color];
    const R = cell * 0.43;
    const n = snake.length;
    const pts = snake.map((b, i) => {
      const a = prev[i] || prev[prev.length - 1] || b;
      return { x: (a.x + (b.x - a.x) * t + 0.5) * cell, y: (a.y + (b.y - a.y) * t + 0.5) * cell };
    });
    const radius = (index) => R * (1 - (0.42 * index) / Math.max(1, n - 1));
    // Dense circles from the tail to the head make one smooth, tapering tube.
    const rings = [];
    for (let i = n - 1; i > 0; i--) {
      const a = pts[i];
      const b = pts[i - 1];
      for (let k = 0; k < 4; k++) {
        const f = k / 4;
        rings.push([a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, radius(i - f)]);
      }
    }
    rings.push([pts[0].x, pts[0].y, R]);
    const tube = (scale, ox, oy) => {
      ctx.beginPath();
      for (const [x, y, r] of rings) {
        ctx.moveTo(x + ox * r + r * scale, y + oy * r);
        ctx.arc(x + ox * r, y + oy * r, r * scale, 0, Math.PI * 2);
      }
      ctx.fill();
    };

    const [hx, hy] = [pts[0].x, pts[0].y];
    const glow = ctx.createRadialGradient(hx, hy, R * 0.4, hx, hy, R * 2.8);
    glow.addColorStop(0, skin.glow);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(hx - R * 2.8, hy - R * 2.8, R * 5.6, R * 5.6);

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = cell * 0.45;
    ctx.shadowOffsetY = cell * 0.16;
    ctx.fillStyle = skin.rim;
    tube(1, 0, 0);
    ctx.restore();
    ctx.fillStyle = skin.body;
    tube(0.8, -0.05, -0.08);
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = skin.light;
    tube(0.3, -0.2, -0.32);
    ctx.globalAlpha = 1;
    // Scales: a darker bead on every segment.
    ctx.fillStyle = skin.rim;
    ctx.globalAlpha = 0.28;
    for (let i = 1; i < n; i++) dot(ctx, pts[i].x + R * 0.12, pts[i].y + R * 0.14, radius(i) * 0.22);
    ctx.globalAlpha = 1;

    // Head: eyes look where the snake is going; a forked tongue flicks now and then.
    const fx = dir.x;
    const fy = dir.y;
    const sx = -fy;
    const sy = fx;
    if (running && !deadAt && now % 1500 < 190) {
      ctx.strokeStyle = '#E5384A';
      ctx.lineWidth = Math.max(1, R * 0.12);
      ctx.lineCap = 'round';
      const bx = hx + fx * R * 0.95;
      const by = hy + fy * R * 0.95;
      const ex = bx + fx * R * 0.5;
      const ey = by + fy * R * 0.5;
      ctx.beginPath();
      ctx.moveTo(bx, by); ctx.lineTo(ex, ey);
      ctx.moveTo(ex, ey); ctx.lineTo(ex + fx * R * 0.22 + sx * R * 0.2, ey + fy * R * 0.22 + sy * R * 0.2);
      ctx.moveTo(ex, ey); ctx.lineTo(ex + fx * R * 0.22 - sx * R * 0.2, ey + fy * R * 0.22 - sy * R * 0.2);
      ctx.stroke();
    }
    for (const side of [-1, 1]) {
      const ex = hx + fx * R * 0.3 + sx * side * R * 0.44;
      const ey = hy + fy * R * 0.3 + sy * side * R * 0.44;
      ctx.fillStyle = '#FFFBF1';
      dot(ctx, ex, ey, R * 0.25);
      if (deadAt) {
        ctx.strokeStyle = '#140E08';
        ctx.lineWidth = Math.max(1, R * 0.09);
        ctx.lineCap = 'round';
        const q = R * 0.13;
        ctx.beginPath();
        ctx.moveTo(ex - q, ey - q); ctx.lineTo(ex + q, ey + q);
        ctx.moveTo(ex + q, ey - q); ctx.lineTo(ex - q, ey + q);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#0A0806';
        dot(ctx, ex + fx * R * 0.08, ey + fy * R * 0.08, R * 0.14);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        dot(ctx, ex - R * 0.05, ey - R * 0.07, R * 0.05);
      }
    }
  }

  function burst(cellX, cellY) {
    if (calm()) return;
    const born = performance.now();
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 2.6;
      sparks.push({ x: cellX + 0.5, y: cellY + 0.5, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 0.8, born, life: 420 + Math.random() * 380, gold: Math.random() < 0.72 });
    }
    pops.push({ x: cellX + 0.5, y: cellY + 0.5, born });
  }

  function drawSparks(cell, now) {
    if (!sparks.length && !pops.length) return;
    sparks = sparks.filter((p) => now - p.born < p.life);
    for (const p of sparks) {
      const age = (now - p.born) / 1000;
      const k = 1 - (now - p.born) / p.life;
      ctx.globalAlpha = k;
      ctx.fillStyle = p.gold ? '#F7E7A1' : '#FF8A7E';
      dot(ctx, (p.x + p.vx * age) * cell, (p.y + p.vy * age + 2.4 * age * age) * cell, cell * 0.07 * (0.5 + k));
    }
    pops = pops.filter((p) => now - p.born < 800);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(cell * 0.8)}px Archivo, system-ui, sans-serif`;
    for (const p of pops) {
      const age = (now - p.born) / 800;
      ctx.globalAlpha = 1 - age;
      ctx.fillStyle = '#F7E7A1';
      ctx.fillText('+1', p.x * cell, (p.y - 0.6 - age * 1.4) * cell);
    }
    ctx.globalAlpha = 1;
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
    sparks = [];
    pops = [];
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
      burst(food.x, food.y);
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
    timer = setInterval(step, TICK_MS);
  }

  function gameOver() {
    stop();
    deadAt = performance.now();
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
