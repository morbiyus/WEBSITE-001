// VAZEDGAME — Yaddaş: find the 8 pairs in as few moves as possible.
// Each card is a real two-sided card that turns over in 3D, lying on a walnut
// board; the pictures in img/memory are rendered by scripts/art3d/scenes/memory*.mjs.
import { h } from '../lib/dom.js';
import { readBest, writeBest } from './storage.js';

const BEST_KEY = 'vg_memory_best';
// What is printed on the faces, in the order of img/memory/esyalar.webp (4 x 2).
const NAMES = {
  zer: 'zər', top: 'şahmat topu', alma: 'qırmızı alma', acar: 'köhnə açar',
  zumrud: 'zümrüd', 'qum-saati': 'qum saatı', kompas: 'kompas', uzum: 'üzüm',
};
const SYMBOLS = Object.keys(NAMES);
const PICTURES = ['stol', 'arxa', 'uz', 'esyalar', 'kolge', 'kolge-qalxiq', 'mohur'];

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function mountMemory(root) {
  let cards = [];
  let open = [];
  let matched = 0;
  let moves = 0;
  let locked = false;
  let seconds = 0;
  let clock = null;
  let best = readBest(BEST_KEY);

  const movesEl = h('output', { class: 'stat-value' }, '0');
  const timeEl = h('output', { class: 'stat-value' }, '0:00');
  const bestEl = h('output', { class: 'stat-value' }, best ? String(best) : '—');
  const grid = h('div', { class: 'memory-grid' });
  const overlay = h('div', { class: 'game-overlay', hidden: true });
  const status = h('p', { class: 'visually-hidden', 'aria-live': 'polite' });
  PICTURES.forEach((name) => { new Image().src = `/img/memory/${name}.webp`; }); // the faces and the seal before the first turn

  root.append(
    h('div', { class: 'game-bar' },
      h('div', { class: 'stat' }, h('span', { class: 'stat-label' }, 'Gediş'), movesEl),
      h('div', { class: 'stat' }, h('span', { class: 'stat-label' }, 'Vaxt'), timeEl),
      h('div', { class: 'stat' }, h('span', { class: 'stat-label' }, 'Ən az gediş'), bestEl),
      h('div', { class: 'game-buttons' }, h('button', { type: 'button', class: 'btn btn-ghost', onClick: () => deal() }, 'Yenidən qarışdır'))),
    h('div', { class: 'game-stage' }, h('div', { class: 'memory-board' }, grid), overlay),
    status);

  const fmt = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;

  function deal() {
    clearInterval(clock);
    clock = null;
    seconds = 0;
    moves = 0;
    matched = 0;
    open = [];
    locked = false;
    movesEl.textContent = '0';
    timeEl.textContent = '0:00';
    overlay.hidden = true;
    const symbols = shuffle([...SYMBOLS, ...SYMBOLS]);
    cards = symbols.map((symbol, i) => {
      const print = h('span', { class: 'memory-print' });
      const at = SYMBOLS.indexOf(symbol);
      print.style.setProperty('--col', String(at % 4));
      print.style.setProperty('--row', String(Math.floor(at / 4)));
      const btn = h('button', { type: 'button', class: 'memory-card', 'aria-label': `Kart ${i + 1}, bağlı` },
        h('span', { class: 'memory-shadow' }),
        h('span', { class: 'memory-inner' },
          h('span', { class: 'memory-back' }),
          h('span', { class: 'memory-face' }, print, h('span', { class: 'memory-seal' }))));
      btn.style.setProperty('--deal', String(i));
      const card = { symbol, btn, done: false, index: i };
      btn.addEventListener('click', () => flip(card));
      return card;
    });
    grid.replaceChildren(...cards.map((c) => c.btn));
  }

  function flip(card) {
    if (locked || card.done || open.includes(card)) return;
    if (!clock) clock = setInterval(() => { seconds += 1; timeEl.textContent = fmt(seconds); }, 1000);
    card.btn.classList.add('is-open');
    card.btn.setAttribute('aria-label', `Kart ${card.index + 1}, ${NAMES[card.symbol]}`);
    open.push(card);
    if (open.length < 2) return;

    moves += 1;
    movesEl.textContent = String(moves);
    const [a, b] = open;
    if (a.symbol === b.symbol) {
      a.done = b.done = true;
      a.btn.classList.add('is-matched');
      b.btn.classList.add('is-matched');
      a.btn.disabled = b.btn.disabled = true;
      open = [];
      matched += 1;
      status.textContent = `Cüt tapıldı: ${NAMES[a.symbol]}.`;
      if (matched === 8) win();
      return;
    }
    locked = true;
    setTimeout(() => [a, b].forEach((c) => c.btn.classList.add('is-miss')), 420);
    setTimeout(() => {
      [a, b].forEach((c) => {
        c.btn.classList.remove('is-open', 'is-miss');
        c.btn.setAttribute('aria-label', `Kart ${c.index + 1}, bağlı`);
      });
      open = [];
      locked = false;
    }, 1000);
  }

  function win() {
    clearInterval(clock);
    const record = !best || moves < best;
    if (record) {
      best = moves;
      bestEl.textContent = String(best);
      writeBest(BEST_KEY, best);
    }
    overlay.replaceChildren(
      h('p', { class: 'game-overlay-title' }, 'Bütün cütlər tapıldı'),
      h('p', null, `${moves} gediş, ${fmt(seconds)}. ${record ? 'Yeni rekord!' : `Rekordunuz: ${best} gediş.`}`),
      h('button', { type: 'button', class: 'btn btn-primary', onClick: () => deal() }, 'Yenidən oyna'));
    overlay.hidden = false;
    overlay.querySelector('button').focus();
  }

  deal();
  return () => clearInterval(clock);
}
