// VAZEDGAME — hash router. Routes look like #/katalog or #/mehsul/snake.
// Page changes happen in 3D: going deeper turns the site like a cube, the
// sign-in pages open like a vault door, and a game is a dive into depth.
// The old and the new page move together; then the old one is removed.
// The moves are short: the visitor came for the page, not for the turn.

const routes = [];
let cleanup = null;
let renderId = 0;
let current = null; // the page node on screen
let lastPath = null; // and its path
let moving = []; // animations of the page change in flight
let settleTimer = 0;

const motionOK = () => typeof Element.prototype.animate === 'function'
  && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Home is 0, lists are 1, a single product, game, order or form is 2. */
function depth(path) {
  if (path === '/') return 0;
  if (/^\/(katalog|oyunlar|uc|delta|nece-isleyir|mexfilik)$/.test(path)) return 1;
  return 2;
}
const isAuth = (path) => path === '/giris' || path === '/qeydiyyat';
const isPlay = (path) => path.startsWith('/oyna/');
const ORDER = ['/', '/oyunlar', '/uc', '/delta', '/katalog', '/nece-isleyir', '/mexfilik'];

/** Which 3D move takes the visitor from one page to the next. */
export function pickTransition(from, to) {
  if (from === to) return 'fade';
  if (isAuth(from) && isAuth(to)) return 'flip';
  if (isAuth(to)) return 'vault-open';
  if (isAuth(from)) return 'vault-close';
  if (isPlay(to)) return 'dive-in';
  if (isPlay(from)) return 'dive-out';
  const d = depth(to) - depth(from);
  if (d) return d > 0 ? 'cube-fwd' : 'cube-back';
  return ORDER.indexOf(to) < ORDER.indexOf(from) ? 'cube-back' : 'cube-fwd';
}

const SOFT = 'cubic-bezier(0.65, 0, 0.25, 1)';
const DOOR = 'cubic-bezier(0.6, 0, 0.3, 1)';
const DIVE = 'cubic-bezier(0.55, 0, 0.2, 1)';

/** The pages are two faces of a cube turning about its centre. */
const cube = (dir) => ({
  duration: 520, easing: SOFT, origin: 'cube',
  out: [
    { transform: 'translateZ(0) rotateY(0deg)', opacity: 1 },
    { transform: `translateZ(-240px) rotateY(${-45 * dir}deg)`, opacity: 0.6, offset: 0.5 },
    { transform: `translateZ(0) rotateY(${-90 * dir}deg)`, opacity: 0.1 },
  ],
  in: [
    { transform: `translateZ(0) rotateY(${90 * dir}deg)`, opacity: 0.1 },
    { transform: `translateZ(-240px) rotateY(${45 * dir}deg)`, opacity: 0.6, offset: 0.5 },
    { transform: 'translateZ(0) rotateY(0deg)', opacity: 1 },
  ],
});

// origin: where the page turns (cube centre, left hinge, or screen centre);
// front: which page is drawn on top while they move.
const TRANSITIONS = {
  arrive: {
    duration: 640, easing: 'cubic-bezier(0.2, 0.7, 0.1, 1)', origin: 'center',
    in: [
      { transform: 'translateZ(-380px) rotateX(12deg)', opacity: 0 },
      { transform: 'translateZ(0) rotateX(0deg)', opacity: 1 },
    ],
  },
  'cube-fwd': cube(1),
  'cube-back': cube(-1),
  'vault-open': {
    duration: 600, easing: DOOR, origin: 'hinge', front: 'old',
    out: [
      { transform: 'rotateY(0deg)', opacity: 1 },
      { transform: 'rotateY(-62deg)', opacity: 0.9, offset: 0.55 },
      { transform: 'rotateY(-100deg)', opacity: 0 },
    ],
    in: [
      { transform: 'translateZ(-420px)', opacity: 0 },
      { transform: 'translateZ(-420px)', opacity: 0.4, offset: 0.35 },
      { transform: 'translateZ(0)', opacity: 1 },
    ],
  },
  'vault-close': {
    duration: 600, easing: DOOR, origin: 'hinge', front: 'new',
    out: [
      { transform: 'translateZ(0)', opacity: 1 },
      { transform: 'translateZ(-420px)', opacity: 0 },
    ],
    in: [
      { transform: 'rotateY(-100deg)', opacity: 0 },
      { transform: 'rotateY(-60deg)', opacity: 0.9, offset: 0.45 },
      { transform: 'rotateY(2.5deg)', opacity: 1, offset: 0.86 },
      { transform: 'rotateY(0deg)', opacity: 1 },
    ],
  },
  'dive-in': {
    duration: 540, easing: DIVE, origin: 'center', front: 'old',
    out: [
      { transform: 'translateZ(0)', opacity: 1 },
      { transform: 'translateZ(560px)', opacity: 0 },
    ],
    in: [
      { transform: 'translateZ(-1100px) rotateX(10deg)', opacity: 0 },
      { transform: 'translateZ(-1100px) rotateX(10deg)', opacity: 0, offset: 0.2 },
      { transform: 'translateZ(0) rotateX(0deg)', opacity: 1 },
    ],
  },
  'dive-out': {
    duration: 540, easing: DIVE, origin: 'center', front: 'new',
    out: [
      { transform: 'translateZ(0) rotateX(0deg)', opacity: 1 },
      { transform: 'translateZ(-1100px) rotateX(-8deg)', opacity: 0 },
    ],
    in: [
      { transform: 'translateZ(560px)', opacity: 0 },
      { transform: 'translateZ(560px)', opacity: 0, offset: 0.25 },
      { transform: 'translateZ(0)', opacity: 1 },
    ],
  },
  flip: {
    duration: 480, easing: 'cubic-bezier(0.45, 0, 0.25, 1)', origin: 'center',
    out: [
      { transform: 'rotateY(0deg)', opacity: 1 },
      { transform: 'rotateY(90deg)', opacity: 1, offset: 0.5 },
      { transform: 'rotateY(90deg)', opacity: 0 },
    ],
    in: [
      { transform: 'rotateY(-90deg)', opacity: 0 },
      { transform: 'rotateY(-90deg)', opacity: 1, offset: 0.5 },
      { transform: 'rotateY(0deg)', opacity: 1 },
    ],
  },
  fade: {
    duration: 200, easing: 'ease', origin: 'center',
    out: [{ opacity: 1 }, { opacity: 0 }],
    in: [{ opacity: 0 }, { opacity: 1 }],
  },
};

/** Ends a page change at once: drops the old page and every inline trace. */
function settle(outlet) {
  clearTimeout(settleTimer);
  moving.forEach((a) => a.cancel());
  moving = [];
  outlet.querySelectorAll(':scope > .page-leaving').forEach((el) => el.remove());
  outlet.classList.remove('is-swapping');
  outlet.style.removeProperty('perspective-origin');
  for (const el of outlet.children) {
    el.classList.remove('page-entering', 'page-pending');
    el.style.removeProperty('transform-origin');
    el.style.removeProperty('z-index');
  }
}

/** Puts the new page in place and plays the move between the two pages. */
function swap(outlet, previous, node, kind) {
  settle(outlet);
  const spec = TRANSITIONS[kind];
  if (!spec || !motionOK()) {
    outlet.replaceChildren(node);
    window.scrollTo(0, 0);
    return;
  }

  // The old page stays exactly where it was on screen while the window
  // scrolls back to the top for the new one.
  const y = window.scrollY;
  const hasOld = Boolean(spec.out && previous && previous.isConnected && previous.tagName !== 'NOSCRIPT');
  if (hasOld) {
    previous.classList.add('page-leaving');
    previous.style.top = `${-y}px`;
    outlet.append(node);
  } else {
    outlet.replaceChildren(node);
  }
  node.classList.add('page-entering');
  outlet.classList.add('is-swapping');
  window.scrollTo(0, 0);

  // Turn about the middle of the screen, not the middle of a tall page.
  const cy = window.innerHeight / 2 - outlet.getBoundingClientRect().top;
  outlet.style.perspectiveOrigin = `50% ${Math.round(cy)}px`;
  const half = Math.round(window.innerWidth / 2);
  const origin = (offset) => {
    const oy = `${Math.round(cy + offset)}px`;
    if (spec.origin === 'cube') return `50% ${oy} -${half}px`;
    if (spec.origin === 'hinge') return `0% ${oy}`;
    return `50% ${oy}`;
  };

  const timing = { duration: spec.duration, easing: spec.easing };
  node.style.transformOrigin = origin(0);
  moving = [node.animate(spec.in, { ...timing, fill: 'backwards' })];
  if (hasOld) {
    previous.classList.remove('page-pending');
    previous.style.transformOrigin = origin(y);
    moving.push(previous.animate(spec.out, { ...timing, fill: 'forwards' }));
    if (spec.front) (spec.front === 'old' ? previous : node).style.zIndex = '2';
  }
  settleTimer = setTimeout(() => settle(outlet), spec.duration + 60);
}

export function route(pattern, view) {
  routes.push({ pattern, view });
}

export function parseHash(hash = location.hash) {
  const raw = (hash || '').replace(/^#/, '') || '/';
  const [path, query = ''] = raw.split('?');
  return { path: path || '/', query: new URLSearchParams(query) };
}

export function navigate(to, { replace = false } = {}) {
  const target = to.startsWith('#') ? to : `#${to}`;
  if (replace) history.replaceState(null, '', target);
  else if (location.hash !== target) {
    location.hash = target;
    return; // hashchange renders
  }
  render();
}

export function currentPath() {
  return parseHash().path;
}

export async function render() {
  const outlet = document.getElementById('app');
  const { path, query } = parseHash();
  const id = ++renderId;
  const from = lastPath;

  if (typeof cleanup === 'function') {
    try { cleanup(); } catch { /* ignore */ }
  }
  cleanup = null;

  let match = null;
  let params = [];
  for (const r of routes) {
    const m = path.match(r.pattern);
    if (m) {
      match = r;
      params = m.slice(1).map(decodeURIComponent);
      break;
    }
  }
  const view = match ? match.view : routes.find((r) => r.pattern === null)?.view;
  const ctx = { params, query, path };

  const previous = current || outlet.firstElementChild;
  const kind = from === null ? 'arrive' : pickTransition(from, path);
  // The background reacts at once, even while the next page is loading.
  if (from !== null) window.dispatchEvent(new CustomEvent('vg:route-start', { detail: { from, to: path, kind } }));
  if (current) current.classList.add('page-pending');

  let result;
  try {
    result = await view(ctx);
  } catch (err) {
    console.error(err);
    result = null;
  }
  if (id !== renderId) return; // a newer navigation won
  if (!result) {
    // The view redirected or failed; keep showing the old page.
    if (current) current.classList.remove('page-pending');
    return;
  }

  const { node, title, cleanup: dispose } = result;
  swap(outlet, previous, node, kind);
  current = node;
  lastPath = path;
  cleanup = dispose || null;
  document.title = title ? `${title} | VAZEDGAME` : 'VAZEDGAME | Oynayın, kəşf edin, sifariş edin';
  window.dispatchEvent(new CustomEvent('vg:route', { detail: { path } }));

  // Move focus to the page heading for screen-reader and keyboard users.
  const heading = node.querySelector('h1');
  if (heading) {
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
  }
}

export function start() {
  window.addEventListener('hashchange', render);
  return render();
}
