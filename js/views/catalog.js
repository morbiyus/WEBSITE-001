// VAZEDGAME — the catalog. #/katalog shows the platforms (PUBG Mobile first)
// and the products of the one chosen: ?platforma=<slug> keeps the choice in
// the address. The old ?nov=reqemsal and ?nov=pulsuz links still land in the
// right place. The platforms on sale stand first as large tiles; those still to
// come wait in one quiet row. #/oyunlar lists the free browser games.

import { h, s } from '../lib/dom.js';
import { loadProducts } from '../lib/catalog.js';
import { tilt } from '../ui/tilt.js';
import { productCard, emptyState, errorState, loading, pageHead } from '../ui/components.js';
import { gameGrid, isTableGame, TABLE_LEAD } from '../ui/games.js';
import { PLATFORMS, DEFAULT_PLATFORM, platformBySlug } from '../lib/platforms.js';
import { GAMES, topupShelf, TOPUP_DESCRIPTION } from './uc.js';

/** The top-up game sold on a platform, if any. */
const topupOf = (p) => Object.values(GAMES).find((g) => g.slug === p.slug) || null;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- tile drawings (no game artwork) ----------

const glyphSvg = (...children) => s('svg', { viewBox: '0 0 48 48', class: 'platform-glyph', 'aria-hidden': 'true', focusable: 'false' }, ...children);

const GLYPHS = {
  coin: () => glyphSvg(
    s('circle', { cx: '24', cy: '24', r: '19', class: 'glyph-metal' }),
    s('circle', { cx: '24', cy: '24', r: '14.5', class: 'glyph-line' }),
    s('path', { d: 'M24 14.5l2.7 6.2 6.7.6-5.1 4.4 1.5 6.6L24 28.8l-5.8 3.5 1.5-6.6-5.1-4.4 6.7-.6z', class: 'glyph-dark' })),
  gem: () => glyphSvg(
    s('path', { d: 'M15 9h18l10 12-19 19L5 21z', class: 'glyph-metal' }),
    s('path', { d: 'M5 21h38M15 9l9 31M33 9l-9 31M15 9l-3 12M33 9l3 12M12 21l12-12 12 12', class: 'glyph-line' })),
  card: () => glyphSvg(
    s('rect', { x: '5', y: '11', width: '38', height: '26', rx: '3.5', class: 'glyph-metal' }),
    s('path', { d: 'M5 18.5h38', class: 'glyph-line glyph-thick' }),
    s('rect', { x: '10', y: '25', width: '8', height: '6', rx: '1.2', class: 'glyph-dark' }),
    s('path', { d: 'M23 30h14', class: 'glyph-line' })),
  disc: () => glyphSvg(
    s('circle', { cx: '24', cy: '24', r: '19', class: 'glyph-metal' }),
    s('circle', { cx: '24', cy: '24', r: '5', class: 'glyph-dark' }),
    s('path', { d: 'M24 9.5a14.5 14.5 0 0 1 14.5 14.5M24 13.5A10.5 10.5 0 0 1 34.5 24', class: 'glyph-line' })),
};

function glyph(p) {
  const topup = topupOf(p);
  if (topup) return topup.icon({ class: 'platform-glyph' });
  return (GLYPHS[p.glyph] || GLYPHS.coin)();
}

// ---------- product listings ----------

function matches(p, q) {
  if (!q) return true;
  return `${p.title} ${p.summary} ${p.platform} ${p.region}`.toLocaleLowerCase('az').includes(q.toLocaleLowerCase('az'));
}

/** A search box over a list of products. */
function listing(list, { id, placeholder }) {
  const count = h('p', { class: 'catalog-count', 'aria-live': 'polite' });
  const grid = h('div', { class: 'catalog-results' });
  const search = h('input', {
    id, type: 'search', placeholder, autocomplete: 'off',
    onInput: (e) => draw(e.target.value.trim()),
  });
  const draw = (q = '') => {
    const shown = list.filter((p) => matches(p, q));
    count.textContent = `${shown.length} məhsul`;
    grid.replaceChildren(shown.length
      ? h('div', { class: 'product-grid' }, shown.map(productCard))
      : emptyState('Uyğun məhsul tapılmadı', 'Axtarışı dəyişin və ya təmizləyin.',
        h('button', { type: 'button', class: 'btn btn-ghost', onClick: () => { search.value = ''; draw(); search.focus(); } }, 'Axtarışı təmizlə')));
  };
  draw();
  return h('div', { class: 'catalog-listing' },
    h('form', { class: 'filters', role: 'search', onSubmit: (e) => e.preventDefault() },
      h('div', { class: 'field field-inline field-grow' }, h('label', { for: id }, 'Axtar'), search)),
    count, grid);
}

/** The free games in two groups; a card opens its game at once. */
function freeGamesView() {
  const cleanups = [];
  const results = h('div', { class: 'container games-groups' }, loading());
  const node = h('div', { class: 'page-catalog page-games' },
    pageHead('Pulsuz oyunlar', 'Oyunu seçin və dərhal oynayın. Yükləmə və qeydiyyat tələb olunmur.'),
    results);
  const group = (id, title, lead, games) => (games.length
    ? h('section', { class: 'games-group', 'aria-labelledby': id },
      h('div', { class: 'section-head' }, h('div', null, h('h2', { id }, title), h('p', { class: 'section-lead' }, lead))),
      gameGrid(games, cleanups))
    : null);
  const fill = async () => {
    try {
      const games = (await loadProducts()).filter((p) => p.kind === 'browser');
      results.replaceChildren(...[
        group('table-title', 'Masa oyunları', TABLE_LEAD, games.filter(isTableGame)),
        group('games-title', 'Sürətli oyunlar', 'Tək oynayın, rekordunuzu yeniləyin.', games.filter((p) => !isTableGame(p))),
      ].filter(Boolean));
    } catch (err) {
      results.replaceChildren(errorState(err, fill));
    }
  };
  fill();
  return { node, title: 'Pulsuz oyunlar', cleanup: () => cleanups.forEach((fn) => fn()) };
}

// ---------- the platform catalog ----------

export async function catalogView({ query, path }) {
  const legacy = query.get('nov');
  if (path === '/oyunlar' || legacy === 'pulsuz') return freeGamesView();

  const cleanups = [];
  let panelCleanup = null;
  let disposed = false;
  let products = null;
  let productsError = null;
  let current = platformBySlug(query.get('platforma'))
    || (legacy === 'reqemsal' ? platformBySlug('reqemsal') : null)
    || platformBySlug(DEFAULT_PLATFORM);

  const panel = h('section', { class: 'platform-panel', 'aria-labelledby': 'platform-title' });
  const buttons = new Map();
  const badges = new Map();

  const goHome = () => h('button', {
    type: 'button', class: 'btn btn-ghost',
    onClick: () => select(platformBySlug(DEFAULT_PLATFORM), { focus: true }),
  }, 'PUBG Mobile UC paketlərinə bax');

  const panelHead = (p, text) => h('div', { class: 'platform-panel-head' },
    h('span', { class: 'platform-panel-icon' }, glyph(p)),
    h('div', { class: 'platform-panel-copy' },
      h('h2', { id: 'platform-title', tabindex: '-1' }, p.name),
      text ? h('p', { class: 'platform-panel-text' }, text) : null));

  const soonBody = (p) => h('div', { class: 'platform-soon' },
    h('ul', { class: 'platform-ghosts', 'aria-hidden': 'true' },
      Array.from({ length: 4 }, () => h('li', { class: 'platform-ghost' }, glyph(p), h('span', null, p.product)))),
    h('div', { class: 'platform-soon-copy' },
      h('p', { class: 'platform-soon-title' }, `${p.product} tezliklə`),
      h('p', null, `${p.name} üçün məhsullar hazırlanır. Satışa çıxanda burada görəcəksiniz.`),
      goHome()));

  const digitalBody = () => {
    if (productsError) return errorState(productsError, fillProducts);
    if (!products) return loading();
    const digital = products.filter((p) => p.kind === 'digital');
    if (!digital.length) {
      return emptyState('Rəqəmsal oyunlar tezliklə burada olacaq',
        'Kataloq hazırlanır. Hələlik PUBG Mobile UC paketlərini seçə və ya pulsuz oyunlarımızı oynaya bilərsiniz.', goHome());
    }
    return listing(digital, { id: 'digital-search', placeholder: 'Oyun adı və ya platforma' });
  };

  const renderPanel = ({ animate = true } = {}) => {
    if (panelCleanup) panelCleanup();
    panelCleanup = null;
    const p = current;
    const topup = topupOf(p);
    if (topup) {
      const shelf = topupShelf(topup);
      panelCleanup = () => { shelf.cleanup(); };
      panel.replaceChildren(
        topup.stage(
          h('h2', { id: 'platform-title', tabindex: '-1' }, topup.title),
          h('p', { class: 'lead' }, TOPUP_DESCRIPTION)),
        shelf.node);
    } else if (p.slug === 'reqemsal') {
      panel.replaceChildren(panelHead(p, p.blurb), digitalBody());
    } else {
      panel.replaceChildren(panelHead(p, p.blurb), soonBody(p));
    }
    if (animate && !reducedMotion() && typeof panel.animate === 'function') {
      panel.animate([
        { opacity: 0, transform: 'perspective(1400px) rotateX(9deg) translateY(28px)' },
        { opacity: 1, transform: 'none' },
      ], { duration: 560, easing: 'cubic-bezier(0.2, 0.7, 0.1, 1)' });
    }
  };

  function select(p, { focus = false } = {}) {
    if (!p) return;
    const changed = p !== current;
    current = p;
    for (const [slug, btn] of buttons) btn.setAttribute('aria-pressed', String(slug === p.slug));
    history.replaceState(null, '', `#/katalog?platforma=${p.slug}`);
    if (changed) renderPanel();
    if (focus) {
      panel.querySelector('#platform-title')?.focus({ preventScroll: true });
      if (panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
    }
  }

  const digitalLive = () => Boolean(products && products.some((p) => p.kind === 'digital'));

  const tileState = (p) => {
    if (p.slug === 'reqemsal') return products ? (digitalLive() ? 'Satışda' : 'Tezliklə') : '';
    return p.status === 'live' ? 'Satışda' : 'Tezliklə';
  };

  const tiles = PLATFORMS.map((p) => {
    const badge = h('span', { class: 'platform-state' }, tileState(p));
    const btn = h('button', {
      type: 'button',
      class: ['platform-tile', p.status === 'soon' ? 'is-soon' : null],
      'aria-pressed': String(p === current),
      onClick: () => select(p, { focus: p.status === 'soon' }), // their row is under the panel
    },
    h('span', { class: 'platform-icon' }, glyph(p)),
    h('span', { class: 'platform-copy' },
      h('span', { class: 'platform-name' }, p.name),
      h('span', { class: 'platform-product' }, p.product)),
    p.status === 'soon' ? null : badge);
    buttons.set(p.slug, btn);
    badges.set(p.slug, badge);
    if (p.status !== 'soon') cleanups.push(tilt(btn, btn, { max: 8 }));
    return h('li', null, btn);
  });
  const rail = (status) => tiles.filter((_, i) => (PLATFORMS[i].status === 'soon') === (status === 'soon'));

  async function fillProducts() {
    productsError = null;
    try {
      products = await loadProducts();
    } catch (err) {
      productsError = err;
    }
    if (disposed) return;
    badges.get('reqemsal').textContent = tileState(platformBySlug('reqemsal'));
    buttons.get('reqemsal').classList.toggle('is-soon', !digitalLive());
    if (current.slug === 'reqemsal') renderPanel({ animate: false });
  }

  const node = h('div', { class: 'page-catalog page-platforms' },
    pageHead('Kataloq', 'Platformanı seçin, məhsulu səbətə atın.'),
    h('div', { class: 'container' },
      h('ul', { class: 'platform-rail', 'aria-label': 'Platformalar' }, rail('live')),
      panel,
      h('section', { class: 'platform-coming', 'aria-labelledby': 'coming-title' },
        h('h2', { id: 'coming-title' }, 'Tezliklə satışda'),
        h('ul', { class: 'platform-rail-soon' }, rail('soon')))));

  renderPanel({ animate: false });
  fillProducts();

  return {
    node,
    title: 'Kataloq',
    cleanup: () => {
      disposed = true;
      if (panelCleanup) panelCleanup();
      cleanups.forEach((fn) => fn());
    },
  };
}
