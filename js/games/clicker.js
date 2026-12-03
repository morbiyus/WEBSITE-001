// VAZEDGAME — Klikləyici: hit the moving target as often as you can in 30 s.
import { h, eagle } from '../lib/dom.js';
import { readBest, writeBest } from './storage.js';

const DURATION = 30;
const BEST_KEY = 'vg_clicker_best';

export function mountClicker(root) {
  let score = 0;
  let left = DURATION;
  let timer = null;
  let playing = false;
  let best = readBest(BEST_KEY);

  const scoreEl = h('output', { class: 'stat-value' }, '0');
  const timeEl = h('output', { class: 'stat-value' }, String(DURATION));
  const bestEl = h('output', { class: 'stat-value' }, String(best));
  const target = h('button', { type: 'button', class: 'clicker-target', 'aria-label': 'Hədəf', hidden: true }, eagle());
  const overlay = h('div', { class: 'game-overlay' });
  const field = h('div', { class: 'clicker-field' }, target, overlay);
  const startBtn = h('button', { type: 'button', class: 'btn btn-primary', onClick: () => start() }, 'Başla');

  root.append(
    h('div', { class: 'game-bar' },
      h('div', { class: 'stat' }, h('span', { class: 'stat-label' }, 'Xal'), scoreEl),
      h('div', { class: 'stat' }, h('span', { class: 'stat-label' }, 'Vaxt'), timeEl),
      h('div', { class: 'stat' }, h('span', { class: 'stat-label' }, 'Rekord'), bestEl),
      h('div', { class: 'game-buttons' }, startBtn)),
    h('div', { class: 'game-stage game-stage-wide' }, field));

  function showIntro(text) {
    overlay.replaceChildren(
      h('p', { class: 'game-overlay-title' }, text || '30 saniyə'),
      h('p', null, 'Hədəfi vur: hər dəqiq zərbə +1 xal, boş yerə klik -1. Xal artdıqca hədəf kiçilir.'),
      h('button', { type: 'button', class: 'btn btn-primary', onClick: () => start() }, 'Başla'));
    overlay.hidden = false;
  }

  function moveTarget() {
    const size = Math.max(40, 84 - score * 1.5);
    const rect = field.getBoundingClientRect();
    const maxX = Math.max(0, rect.width - size);
    const maxY = Math.max(0, rect.height - size);
    target.style.width = `${size}px`;
    target.style.height = `${size}px`;
    target.style.left = `${Math.round(Math.random() * maxX)}px`;
    target.style.top = `${Math.round(Math.random() * maxY)}px`;
  }

  function start() {
    clearInterval(timer);
    score = 0;
    left = DURATION;
    playing = true;
    scoreEl.textContent = '0';
    timeEl.textContent = String(left);
    overlay.hidden = true;
    target.hidden = false;
    startBtn.textContent = 'Yenidən başla';
    moveTarget();
    target.focus();
    timer = setInterval(() => {
      left -= 1;
      timeEl.textContent = String(left);
      if (left <= 0) finish();
    }, 1000);
  }

  function finish() {
    clearInterval(timer);
    playing = false;
    target.hidden = true;
    const record = score > best;
    if (record) {
      best = score;
      bestEl.textContent = String(best);
      writeBest(BEST_KEY, best);
    }
    overlay.replaceChildren(
      h('p', { class: 'game-overlay-title' }, `${score} xal`),
      h('p', null, record ? 'Yeni rekord!' : `Rekordun: ${best}`),
      h('button', { type: 'button', class: 'btn btn-primary', onClick: () => start() }, 'Yenidən oyna'));
    overlay.hidden = false;
    overlay.querySelector('button').focus();
    startBtn.textContent = 'Başla';
  }

  target.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!playing) return;
    score += 1;
    scoreEl.textContent = String(score);
    moveTarget();
  });
  field.addEventListener('click', (e) => {
    if (!playing || e.target !== field) return;
    score = Math.max(0, score - 1);
    scoreEl.textContent = String(score);
  });

  showIntro();
  return () => clearInterval(timer);
}
