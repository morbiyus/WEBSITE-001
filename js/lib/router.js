// VAZEDGAME — hash router. Routes look like #/katalog or #/mehsul/snake.

const routes = [];
let cleanup = null;
let renderId = 0;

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

  let result;
  try {
    result = await view(ctx);
  } catch (err) {
    console.error(err);
    result = null;
  }
  if (id !== renderId || !result) return; // a newer navigation won

  const { node, title, cleanup: dispose } = result;
  outlet.replaceChildren(node);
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
