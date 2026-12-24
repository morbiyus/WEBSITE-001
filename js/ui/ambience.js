// VAZEDGAME — what happens around the pages: the living background, the gold
// light that crosses the screen on a page change, and sections that rise in
// 3D as they scroll into view. The router announces page changes with the
// vg:route-start and vg:route events.
import { createScene } from './scene.js';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function sweep(band) {
  if (!band || typeof band.animate !== 'function' || reducedMotion()) return;
  band.animate([
    { transform: 'translateX(-60vw) skewX(-18deg)', opacity: 0 },
    { opacity: 1, offset: 0.15 },
    { opacity: 1, offset: 0.85 },
    { transform: 'translateX(130vw) skewX(-18deg)', opacity: 0 },
  ], { duration: 560, easing: 'cubic-bezier(0.65, 0, 0.25, 1)' });
}

/** Distance from the top of the document, ignoring transforms in flight. */
function docTop(el) {
  let y = 0;
  for (let n = el; n; n = n.offsetParent) y += n.offsetTop;
  return y;
}

function mountReveal() {
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-revealed');
      io.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -10% 0px', threshold: 0.06 });

  window.addEventListener('vg:route', () => {
    io.disconnect();
    if (reducedMotion()) return;
    const fold = window.scrollY + window.innerHeight * 0.92;
    for (const section of document.querySelectorAll('#app .section')) {
      if (docTop(section) < fold) continue; // on screen already: it arrives with the page
      section.classList.add('reveal');
      io.observe(section);
    }
  });
}

export function mountAmbience() {
  const canvas = document.getElementById('amb-scene');
  const scene = canvas ? createScene(canvas) : null;
  const band = document.querySelector('.route-sweep span');

  window.addEventListener('vg:route-start', () => {
    scene?.warp();
    sweep(band);
  });
  window.addEventListener('vg:route', (e) => {
    const { path } = e.detail;
    scene?.setCalm(path.startsWith('/oyna/'));
    // The planet's horizon belongs to the home page; elsewhere it would run through the text.
    document.body.classList.toggle('is-home', path === '/');
  });
  mountReveal();
}
