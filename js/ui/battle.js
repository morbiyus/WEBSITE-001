// VAZEDGAME — the PUBG Mobile scenery: the stage with the PUBG Mobile cover,
// the UC picture on the packages and the gear that turns in the visitor's hand.
// Only js/views/uc.js uses it, for the PUBG Mobile half of GAMES.
// The cover and the UC cards are the owner's pictures; the gear objects are
// our own models (scripts/art3d/scenes/battle-*.mjs).

import { h, s } from '../lib/dom.js';

const ART = '/img/pubg/';

/**
 * The PUBG Mobile cover (the owner's picture) on the right, the page's own
 * words on the left; a blurred copy of the cover fills the rest of the band.
 */
export function battleStage(...copy) {
  return h('div', { class: 'battle-stage' },
    h('div', { class: 'battle-picture' },
      h('img', { class: 'battle-glow', src: `${ART}pubg-mobile.webp`, width: '640', height: '860', alt: '', decoding: 'async' }),
      h('img', { class: 'battle-cover', src: `${ART}pubg-mobile.webp`, width: '640', height: '860', alt: '', decoding: 'async', fetchpriority: 'high' })),
    h('div', { class: 'battle-copy' }, copy));
}

/** The stack of UC cards as a small square icon (catalog tile, home band). */
export function ucIcon(props = {}) {
  return h('img', {
    class: ['uc-coin', props.class], src: `${ART}uc-ikon.webp`, width: '256', height: '256',
    alt: '', 'aria-hidden': 'true', decoding: 'async',
  });
}

// Every package shows the same stack of UC cards (the owner's picture).
export function packArt() {
  return h('img', { class: 'uc-pack-art', src: `${ART}uc-paket.webp`, width: '480', height: '360', alt: '', loading: 'lazy', decoding: 'async' });
}

// ---------- gear to turn ----------

const GEAR = [
  { file: 'doyuscu', name: 'Döyüşçü', w: 250, h: 470, frames: 24, cols: 8, text: 'Tam ləvazimatda: üçüncü səviyyə dəbilqə, zirehli jilet, çanta və avtomat.' },
  { file: 'avtomat', name: 'Avtomat', w: 560, h: 270, frames: 24, cols: 6, text: 'AKM tipli: uzunluğu 88 sm, darağı 30 patronluq. Yaxın və orta məsafənin silahı.' },
  { file: 'debilqe', name: 'Dəbilqə', w: 340, h: 340, frames: 24, cols: 6, text: 'Polad gövdə və qalın şüşəli üzlük. Oyundakı üçüncü səviyyə dəbilqə bu tipdəndir.' },
  { file: 'tava', name: 'Tava', w: 520, h: 270, frames: 24, cols: 6, text: 'Çuqun tava. Yaxın döyüşün ən məşhur əşyası: kəmərdə olanda gülləni də saxlayır.' },
  { file: 'yuk-qutusu', name: 'Yük qutusu', w: 440, h: 340, frames: 24, cols: 6, text: 'Təyyarədən paraşütlə düşür. Nadir silahlar və güclü zireh onun içindən çıxır.' },
];

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** One object at a time; drag it (or use the arrow keys) to turn it. */
export function gearViewer() {
  let item = GEAR[0];
  let turn = 0; // in frames, may be fractional
  let speed = 0; // frames per millisecond after the hand lets go
  let frame = 0;
  let drag = null;
  let wanted = 0; // only the newest picture may appear
  let seen = false;

  const view = h('div', { class: 'gear-object' });
  const dial = h('div', {
    class: 'gear-dial', role: 'slider', tabindex: '0', 'aria-valuemin': '0', 'aria-valuemax': '359',
  }, view);
  const text = h('p', { class: 'gear-text', 'aria-live': 'polite' });
  const buttons = GEAR.map((g) => h('button', { type: 'button', class: 'gear-choice', onClick: () => choose(g) }, g.name));

  const show = () => {
    const i = ((Math.round(turn) % item.frames) + item.frames) % item.frames;
    const rows = Math.ceil(item.frames / item.cols);
    view.style.backgroundPosition = `${((i % item.cols) / (item.cols - 1)) * 100}% ${(Math.floor(i / item.cols) / (rows - 1)) * 100}%`;
    // Turning to the right (drag or key) counts up, as a slider should.
    const angle = Math.round((((item.frames - i) % item.frames) / item.frames) * 360);
    dial.setAttribute('aria-valuenow', String(angle));
    dial.setAttribute('aria-valuetext', `${angle} dərəcə`);
  };

  const stop = () => { cancelAnimationFrame(frame); frame = 0; };
  const coast = (last) => {
    frame = requestAnimationFrame((now) => {
      const ms = Math.min(40, now - last);
      turn += speed * ms;
      speed *= 0.995 ** ms;
      show();
      if (Math.abs(speed) > 0.002) coast(now); else frame = 0;
    });
  };

  /** A new object comes round by a third of a turn and stops at its best side. */
  const arrive = () => {
    stop();
    if (reducedMotion()) { turn = 0; show(); return; }
    const from = -item.frames / 3;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / 1300);
      turn = from * (1 - t) ** 3;
      show();
      frame = t < 1 ? requestAnimationFrame(step) : 0;
    };
    frame = requestAnimationFrame(step);
  };

  const load = () => {
    const mine = wanted += 1;
    const g = item;
    const src = `${ART}${g.file}.webp`;
    const img = new Image();
    const ready = () => {
      if (mine !== wanted) return;
      view.style.backgroundImage = `url("${src}")`;
      view.style.backgroundSize = `${g.cols * 100}% ${Math.ceil(g.frames / g.cols) * 100}%`;
      view.style.setProperty('--w', g.w);
      view.style.setProperty('--h', g.h);
      view.classList.remove('is-waiting');
      arrive();
    };
    view.classList.add('is-waiting');
    img.src = src;
    img.decode().then(ready, ready);
  };

  function choose(g) {
    item = g;
    stop();
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(GEAR[i] === g)));
    dial.setAttribute('aria-label', `${g.name}: fırlat`);
    text.textContent = g.text;
    if (seen) load();
  }

  dial.addEventListener('pointerdown', (e) => {
    if (e.button || drag) return; // one hand at a time: a second finger is ignored
    stop();
    speed = 0;
    drag = { id: e.pointerId, x: e.clientX, t: e.timeStamp };
    dial.setPointerCapture(e.pointerId);
    dial.classList.add('is-held');
  });
  dial.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const step = -((e.clientX - drag.x) / (dial.clientWidth * 0.9)) * item.frames;
    speed = 0.7 * speed + 0.3 * (step / Math.max(1, e.timeStamp - drag.t));
    drag = { ...drag, x: e.clientX, t: e.timeStamp };
    turn += step;
    show();
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const still = e.timeStamp - drag.t > 80;
    drag = null;
    dial.classList.remove('is-held');
    if (!still && !reducedMotion()) coast(performance.now());
  };
  dial.addEventListener('pointerup', release);
  dial.addEventListener('pointercancel', release);
  dial.addEventListener('keydown', (e) => {
    const by = { ArrowLeft: 1, ArrowDown: 1, ArrowRight: -1, ArrowUp: -1 }[e.key];
    const to = { Home: 0, End: 1 - item.frames }[e.key];
    if (!by && to === undefined) return;
    e.preventDefault();
    stop();
    turn = by ? Math.round(turn) + by : to;
    show();
  });

  choose(item);
  const near = new IntersectionObserver((entries) => {
    if (!entries.some((x) => x.isIntersecting)) return;
    near.disconnect();
    seen = true;
    load();
  }, { rootMargin: '240px' });

  const node = h('section', { class: 'gear', 'aria-labelledby': 'gear-title' },
    h('div', { class: 'gear-copy' },
      h('h2', { id: 'gear-title', class: 'uc-side-title' }, 'Ləvazimata yaxından baxın'),
      h('div', { class: 'gear-choices', role: 'group', 'aria-label': 'Ləvazimat' }, buttons),
      text,
      h('p', { class: 'gear-note' }, 'Modellər VAZEDGAME üçün hazırlanıb, oyunun rəsmi təsvirləri deyil.')),
    h('div', { class: 'gear-stand' }, dial,
      h('p', { class: 'gear-hint', 'aria-hidden': 'true' },
        s('svg', { viewBox: '0 0 48 16', focusable: 'false' }, s('path', { d: 'M4 6c5 6 35 6 40 0M4 6l-1 6M4 6l6 .6M44 6l1 6M44 6l-6 .6' })),
        'Fırlatmaq üçün sürüşdürün')));
  near.observe(dial);

  return { node, cleanup: () => { near.disconnect(); stop(); wanted += 1; } };
}
