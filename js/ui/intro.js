// VAZEDGAME — the entrance: the owner's signature writes itself in gold, then
// the site opens. On the home page it plays on every visit, elsewhere once per
// tab, so a reload in the middle of a game or an order is never held up.
// Any key, tap or scroll skips it. The site loads underneath meanwhile.
import { h, s } from '../lib/dom.js';
import { currentPath } from '../lib/router.js';
import { SIGNATURE } from './signature.js';

const SEEN = 'vg_intro';
const PICTURE = '/img/signature.webp';
const NIB = 36;          // just wider than the line, so crossings do not show early
const WRITING = 2300;    // ms for all the strokes
const LIFT = 110;        // ms the pen is in the air between two strokes
const HOLD = 750;        // ms the finished signature stays
const PATIENCE = 1500;   // ms to wait for the picture before opening without it
const SKIP = ['pointerdown', 'keydown', 'wheel', 'touchmove'];

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const hand = (t) => 0.45 * t + 0.55 * (0.5 - Math.cos(Math.PI * t) / 2); // quick in the middle of a stroke

function firstTime() {
  try {
    if (sessionStorage.getItem(SEEN)) return false;
    sessionStorage.setItem(SEEN, '1');
  } catch {
    return false; // no storage: never hold up a reload; the home page plays it anyway
  }
  return true;
}

/** Uncovers the strokes one after another; resolves when the last one is done. */
function write(strokes, stopped) {
  const lengths = strokes.map((p) => p.getTotalLength());
  const all = lengths.reduce((a, b) => a + b, 0);
  let end = 0;
  const plan = lengths.map((length) => {
    const from = end;
    const time = (length / all) * WRITING;
    end = from + time + LIFT;
    return { from, time, length };
  });
  const show = (i, part) => {
    const { length } = plan[i];
    strokes[i].style.strokeDasharray = `${length} ${length + NIB * 2}`;
    strokes[i].style.strokeDashoffset = String(length * (1 - part));
    strokes[i].style.visibility = part > 0 ? 'visible' : 'hidden';
  };
  plan.forEach((_, i) => show(i, 0));
  return new Promise((done) => {
    let begun = 0;
    const step = (now) => {
      if (stopped()) return;
      begun ||= now;
      const t = now - begun;
      plan.forEach((p, i) => { if (t > p.from) show(i, hand(Math.min(1, (t - p.from) / p.time))); });
      if (t < end) requestAnimationFrame(step);
      else done();
    };
    requestAnimationFrame(step);
  });
}

export async function playIntro(root = document.getElementById('intro')) {
  if (!root) return;
  if (!firstTime() && currentPath() !== '/') {
    root.remove();
    return;
  }
  const [w, hgt] = SIGNATURE.box;
  const strokes = SIGNATURE.pen.map((d) => s('path', { class: 'intro-stroke', d, 'stroke-width': NIB }));
  const picture = s('image', { width: w, height: hgt, mask: 'url(#intro-ink)' });
  root.append(
    s('svg', { class: 'intro-sign', viewBox: `0 0 ${w} ${hgt}`, 'aria-hidden': 'true', focusable: 'false' },
      s('mask', { id: 'intro-ink', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: w, height: hgt }, strokes),
      picture),
    h('p', { class: 'intro-skip', 'aria-hidden': 'true' }, 'Keçmək üçün toxunun'));

  let over = false;
  let skip;
  const skipped = new Promise((ok) => { skip = ok; });
  SKIP.forEach((type) => window.addEventListener(type, skip, { passive: true }));

  const gold = new Image();
  gold.src = PICTURE;
  const ready = await Promise.race([gold.decode().then(() => true, () => false), wait(PATIENCE), skipped]);
  if (ready === true) {
    picture.setAttribute('href', PICTURE);
    if (!calm()) await Promise.race([write(strokes, () => over), skipped]);
    picture.removeAttribute('mask'); // whole from here on, down to the last speck
    await Promise.race([wait(HOLD), skipped]);
  }
  over = true;
  SKIP.forEach((type) => window.removeEventListener(type, skip));
  root.classList.add('is-open');
  await wait(calm() ? 400 : 600); // until the tap that skipped it is over
  root.remove();
}
