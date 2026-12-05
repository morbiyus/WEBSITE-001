// VAZEDGAME — hash router. Routes look like #/katalog or #/mehsul/snake.

const routes = [];
let cleanup = null;
let renderId = 0;

const motionOK = () => typeof Element.prototype.animate === 'function'
  && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The old page turns away in depth while the next one loads. */
function leave(page) {
  if (!page || !motionOK() || page.dataset.leaving) return Promise.resolve();
  page.dataset.leaving = '1';
  const anim = page.animate([
    { opacity: 1, transform: 'none' },
    { opacity: 0, transform: 'perspective(1600px) rotateY(-6deg) translate3d(-2%, 0, -110px)' },
  ], { duration: 210, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' });
  return anim.finished.catch(() => {});
}

/** The new page swings in from depth. */
function enter(page) {
  if (!motionOK()) return;
  page.animate([
    { opacity: 0, transform: 'perspective(1600px) rotateY(7deg) translate3d(2%, 0, -140px)' },
    { opacity: 1, transform: 'none' },
  ], { duration: 520, easing: 'cubic-bezier(0.2, 0.7, 0.1, 1)' });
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

  const previous = outlet.firstElementChild;
  const leaving = leave(previous);
  let result;
  try {
    result = await view(ctx);
  } catch (err) {
    console.error(err);
    result = null;
  }
  await leaving;
  if (id !== renderId) return; // a newer navigation won
  if (!result) {
    // The view redirected or failed; keep showing the old page.
    if (previous && previous.isConnected) {
      previous.getAnimations().forEach((a) => a.cancel());
      delete previous.dataset.leaving;
    }
    return;
  }

  const { node, title, cleanup: dispose } = result;
  outlet.replaceChildren(node);
  enter(node);
  cleanup = dispose || null;
  document.title = title ? `${title} | VAZEDGAME` : 'VAZEDGAME | Oyna, kəşf et, sifariş et';
  window.scrollTo(0, 0);
  window.dispatchEvent(new CustomEvent('vg:route', { detail: { path } }));

  // Move focus to the page heading for screen-reader and keyboard users.
  const heading = outlet.querySelector('h1');
  if (heading) {
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
  }
}

export function start() {
  window.addEventListener('hashchange', render);
  return render();
}
