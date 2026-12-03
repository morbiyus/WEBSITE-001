import { h } from '../lib/dom.js';
import { loadProducts } from '../lib/catalog.js';
import { navigate } from '../lib/router.js';
import { productCard, emptyState, errorState, loading, pageHead } from '../ui/components.js';

const KINDS = [
  ['', 'Hamısı'],
  ['reqemsal', 'Rəqəmsal oyunlar'],
  ['pulsuz', 'Pulsuz oyunlar'],
];

function matches(p, { kind, platform, q }) {
  if (kind === 'reqemsal' && p.kind !== 'digital') return false;
  if (kind === 'pulsuz' && p.kind !== 'browser') return false;
  if (platform && p.platform !== platform) return false;
  if (q) {
    const hay = `${p.title} ${p.summary} ${p.platform} ${p.region}`.toLocaleLowerCase('az');
    if (!hay.includes(q.toLocaleLowerCase('az'))) return false;
  }
  return true;
}

export async function catalogView({ query, path }) {
  const state = {
    kind: path === '/oyunlar' ? 'pulsuz' : (query.get('nov') || ''),
    platform: query.get('platforma') || '',
    q: query.get('axtar') || '',
  };
  const title = state.kind === 'pulsuz' ? 'Pulsuz oyunlar' : 'Kataloq';
  const results = h('div', { class: 'catalog-results' }, loading());
  const count = h('p', { class: 'catalog-count', 'aria-live': 'polite' });
  const filters = h('form', { class: 'filters', role: 'search', onSubmit: (e) => e.preventDefault() });
  const node = h('div', { class: 'page-catalog' },
    pageHead(title, state.kind === 'pulsuz'
      ? 'Brauzerdə dərhal oynanan oyunlar. Qeydiyyat tələb olunmur.'
      : 'Rəqəmsal oyunlar və pulsuz brauzer oyunları. Platforma və regiona görə süz.'),
    h('div', { class: 'container' }, filters, count, results));

  let products = [];

  const syncUrl = () => {
    const params = new URLSearchParams();
    if (state.kind && path !== '/oyunlar') params.set('nov', state.kind);
    if (state.platform) params.set('platforma', state.platform);
    if (state.q) params.set('axtar', state.q);
    const qs = params.toString();
    history.replaceState(null, '', `#${path}${qs ? `?${qs}` : ''}`);
  };

  const draw = () => {
    // Store first: products for sale, then the free browser games.
    const list = products.filter((p) => matches(p, state))
      .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'digital' ? -1 : 1));
    count.textContent = `${list.length} məhsul`;
    results.replaceChildren(list.length
      ? h('div', { class: 'product-grid' }, list.map(productCard))
      : emptyState('Uyğun məhsul tapılmadı', 'Süzgəcləri dəyişin və ya axtarışı təmizləyin.',
        h('button', { type: 'button', class: 'btn btn-ghost', onClick: () => { Object.assign(state, { kind: '', platform: '', q: '' }); if (path === '/oyunlar') navigate('/katalog'); else { buildFilters(); syncUrl(); draw(); } } }, 'Süzgəcləri təmizlə')));
  };

  const buildFilters = () => {
    const platforms = [...new Set(products.map((p) => p.platform))].sort((a, b) => a.localeCompare(b, 'az'));
    const kindGroup = h('fieldset', { class: 'segmented' },
      h('legend', { class: 'visually-hidden' }, 'Növ'),
      KINDS.map(([value, label]) => h('label', { class: 'segmented-option' },
        h('input', {
          type: 'radio', name: 'kind', value, checked: state.kind === value,
          onChange: () => {
            if (path === '/oyunlar') return navigate(value === 'pulsuz' ? '/oyunlar' : `/katalog${value ? `?nov=${value}` : ''}`);
            state.kind = value; syncUrl(); draw();
          },
        }),
        h('span', null, label))));
    const platformSelect = h('select', {
      id: 'platform-filter',
      onChange: (e) => { state.platform = e.target.value; syncUrl(); draw(); },
    }, h('option', { value: '' }, 'Bütün platformalar'), platforms.map((p) => h('option', { value: p, selected: state.platform === p }, p)));
    const search = h('input', {
      id: 'catalog-search', type: 'search', placeholder: 'Oyun adı və ya platforma', value: state.q, autocomplete: 'off',
      onInput: (e) => { state.q = e.target.value.trim(); syncUrl(); draw(); },
    });
    filters.replaceChildren(kindGroup,
      h('div', { class: 'field field-inline' }, h('label', { for: 'platform-filter' }, 'Platforma'), platformSelect),
      h('div', { class: 'field field-inline field-grow' }, h('label', { for: 'catalog-search' }, 'Axtar'), search));
  };

  const fill = async () => {
    try {
      products = await loadProducts();
      buildFilters();
      draw();
    } catch (err) {
      results.replaceChildren(errorState(err, fill));
    }
  };
  fill();
  return { node, title };
}
