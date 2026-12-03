// VAZEDGAME — Snake. Grid with obstacles, wall collisions, best score per browser.
import { h } from '../lib/dom.js';
import { readBest, writeBest } from './storage.js';

const SIZE = 20;
const TICK_MS = 150;
const BEST_KEY = 'snakeHighScore';
const COLORS = [['yellow', 'Sarı'], ['blue', 'Mavi'], ['red', 'Qırmızı'], ['green', 'Yaşıl']];
const DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

export function mountSnake(root) {
  let snake = [];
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

  const key = (x, y) => y * SIZE + x;
  const tiles = [];
  const board = h('div', { class: 'snake-board', role: 'img', 'aria-label': 'Snake oyun sahəsi' });
  for (let i = 0; i < SIZE * SIZE; i++) {
    const t = h('div', { class: 'snake-tile' });
    tiles.push(t);
    board.appendChild(t);
  }
  const overlay = h('div', { class: 'game-overlay', hidden: true });
  const scoreEl = h('output', { class: 'stat-value' }, '0');
  const bestEl = h('output', { class: 'stat-value' }, String(best));
  const startBtn = h('button', { type: 'button', class: 'btn btn-primary', onClick: () => toggle() }, 'Başla');
  const restartBtn = h('button', { type: 'button', class: 'btn btn-ghost', onClick: () => reset() }, 'Yenidən');
  const swatches = COLORS.map(([value, label]) => h('button', {
    type: 'button', class: ['swatch', `swatch-${value}`], 'aria-label': label, 'aria-pressed': String(value === color),
    onClick: () => { color = value; swatches.forEach((b) => b.setAttribute('aria-pressed', String(b === swatchFor(value)))); draw(); },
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
    scoreEl.textContent = '0';
    const mid = SIZE / 2;
    snake = [{ x: mid, y: mid }, { x: mid - 1, y: mid }, { x: mid - 2, y: mid }];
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
    food = null;
    food = randomFree();
    overlay.hidden = true;
    startBtn.textContent = 'Başla';
    draw();
  }

  function draw() {
    tiles.forEach((t) => { t.className = 'snake-tile'; });
    obstacles.forEach((k) => tiles[k].classList.add('is-obstacle'));
    if (food) tiles[key(food.x, food.y)].classList.add('is-food');
    snake.forEach((p, i) => tiles[key(p.x, p.y)].classList.add(i === 0 ? 'is-head' : 'is-body', `snake-${color}`));
  }

  function step() {
    dir = nextDir;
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
      food = randomFree();
    } else {
      snake.pop();
    }
    draw();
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
    startBtn.textContent = 'Dayandır';
    timer = setInterval(step, TICK_MS);
  }

  function gameOver() {
    stop();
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
  reset();

  return () => {
    stop();
    document.removeEventListener('keydown', onKey);
  };
}
