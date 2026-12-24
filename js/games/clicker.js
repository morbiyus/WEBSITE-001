// VAZEDGAME — Klikləyici: hit the moving target as often as you can in 30 s.
// The target is a struck gold medal lying in a leather-lined walnut tray; the
// pictures in img/clicker are rendered by scripts/art3d/scenes/clicker*.mjs.
import { h } from '../lib/dom.js';
import { readBest, writeBest } from './storage.js';

const DURATION = 30;
const BEST_KEY = 'vg_clicker_best';
const PICTURES = ['tepsi', 'medal', 'kolge', 'donme', 'iz'];
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function mountClicker(root) {
  let score = 0;
  let left = DURATION;
  let timer = null;
  let playing = false;
  let best = readBest(BEST_KEY);

  const scoreEl = h('output', { class: 'stat-value' }, '0');
  const timeEl = h('output', { class: 'stat-value' }, String(DURATION));
  const bestEl = h('output', { class: 'stat-value' }, String(best));
  PICTURES.forEach((name) => { new Image().src = `/img/clicker/${name}.webp`; }); // before the first medal
  const target = h('button', { type: 'button', class: 'clicker-target', 'aria-label': 'Hədəf', hidden: true },
    h('span', { class: 'clicker-shadow' }), h('span', { class: 'clicker-medal' }));
  const overlay = h('div', { class: 'game-overlay' });
  const timebar = h('span', { class: 'clicker-timebar', 'aria-hidden': 'true' }, h('span'));
  const marks = h('div', { class: 'clicker-marks', 'aria-hidden': 'true' }); // no z-index: a dent must blend with the leather
  const fxLayer = h('div', { class: 'clicker-fx-layer', 'aria-hidden': 'true' });
  const field = h('div', { class: 'clicker-field' }, marks, timebar, fxLayer, target, overlay);
  const fxTimers = new Set();
  const startBtn = h('button', { type: 'button', class: 'btn btn-primary', onClick: () => start() }, 'Başla');

  root.append(
    h('div', { class: 'game-bar' },
      h('div', { class: 'stat' }, h('span', { class: 'stat-label' }, 'Xal'), scoreEl),
      h('div', { class: 'stat stat-time' }, h('span', { class: 'stat-label' }, 'Vaxt'), timeEl),
      h('div', { class: 'stat' }, h('span', { class: 'stat-label' }, 'Rekord'), bestEl),
      h('div', { class: 'game-buttons' }, startBtn)),
    h('div', { class: 'game-stage game-stage-wide' }, h('div', { class: 'clicker-tray' }, field)));

  function showIntro(text) {
    overlay.replaceChildren(
      h('p', { class: 'game-overlay-title' }, text || '30 saniyə'),
      h('p', null, 'Hədəfi vurun: hər dəqiq zərbə +1 xal, boş yerə klik -1. Xal artdıqca hədəf kiçilir.'),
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
    if (!calm()) {
      target.classList.remove('is-spawn');
      void target.offsetWidth; // restart the pop-in
      target.classList.add('is-spawn');
    }
  }

  /** Shows el in a layer of the field for a moment. */
  function briefly(el, ms, layer = fxLayer) {
    layer.appendChild(el);
    const id = setTimeout(() => { el.remove(); fxTimers.delete(id); }, ms);
    fxTimers.add(id);
  }

  // A floating score where the click landed; a miss also leaves a fingertip's
  // dent in the leather that slowly fills again.
  function effect(x, y, text, kind) {
    if (calm()) return;
    const at = (el) => { el.style.left = `${Math.round(x)}px`; el.style.top = `${Math.round(y)}px`; return el; };
    if (kind === 'miss') briefly(at(h('span', { class: 'clicker-dent' })), 1500, marks);
    briefly(at(h('span', { class: ['clicker-pop', `is-${kind}`] }, text)), 760);
  }

  // The struck medal turns over and flies off where it lay.
  function flickAway() {
    if (calm()) return;
    const coin = h('span', { class: 'clicker-flip' }, h('span', { class: 'clicker-shadow' }), h('span', { class: 'clicker-turn' }));
    for (const k of ['left', 'top', 'width', 'height']) coin.style[k] = target.style[k];
    briefly(coin, 520);
  }

  function pointIn(e, el) {
    const box = field.getBoundingClientRect();
    if (e.detail > 0 && (e.clientX || e.clientY)) return [e.clientX - box.left, e.clientY - box.top];
    const r = el.getBoundingClientRect(); // keyboard press: the middle of the element
    return [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top];
  }

  function showTime() {
    timeEl.textContent = String(left);
    timebar.style.setProperty('--left', String(left / DURATION));
    timeEl.parentElement.classList.toggle('is-low', playing && left <= 5);
  }

  function start() {
    clearInterval(timer);
    score = 0;
    left = DURATION;
    playing = true;
    scoreEl.textContent = '0';
    showTime();
    overlay.hidden = true;
    target.hidden = false;
    startBtn.textContent = 'Yenidən başla';
    moveTarget();
    target.focus();
    timer = setInterval(() => {
      left -= 1;
      showTime();
      if (left <= 0) finish();
    }, 1000);
  }

  function finish() {
    clearInterval(timer);
    playing = false;
    target.hidden = true;
    showTime();
    const record = score > best;
    if (record) {
      best = score;
      bestEl.textContent = String(best);
      writeBest(BEST_KEY, best);
    }
    overlay.replaceChildren(
      h('p', { class: 'game-overlay-title' }, `${score} xal`),
      h('p', null, record ? 'Yeni rekord!' : `Rekordunuz: ${best}`),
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
    flickAway();
    effect(...pointIn(e, target), '+1', 'hit');
    moveTarget();
  });
  field.addEventListener('click', (e) => {
    if (!playing || target.contains(e.target) || overlay.contains(e.target)) return;
    score = Math.max(0, score - 1);
    scoreEl.textContent = String(score);
    effect(...pointIn(e, field), '−1', 'miss');
  });

  showIntro();
  showTime();
  return () => {
    clearInterval(timer);
    fxTimers.forEach((id) => clearTimeout(id));
  };
}
