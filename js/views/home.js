import { h, eagle } from '../lib/dom.js';
import { loadProducts } from '../lib/catalog.js';
import { productCard, cover, emptyState, errorState, loading } from '../ui/components.js';

function hero() {
  return h('section', { class: 'hero', 'aria-labelledby': 'hero-title' },
    h('div', { class: 'hero-inner container' },
      h('div', { class: 'hero-copy' },
        h('h1', { id: 'hero-title', class: 'hero-title' },
          h('span', { class: 'hero-line' }, 'Bacarığını göstər.'),
          h('span', { class: 'hero-line' }, 'Qazan!')),
        h('p', { class: 'hero-lead' }, 'Pulsuz oyunlarda rekord qır, mağazada rəqəmsal oyunları seç və sifarişini profilindən izlə.'),
        h('div', { class: 'hero-actions' },
          h('a', { class: 'btn btn-primary btn-large', href: '#/katalog' }, 'Kataloqa bax'),
          h('a', { class: 'btn btn-ghost btn-large', href: '#/oyunlar' }, 'Pulsuz oyna'))),
      h('div', { class: 'hero-mark' }, eagle({ class: 'hero-eagle' }))));
}

function sectionHead(title, linkHref, linkText) {
  return h('div', { class: 'section-head' },
    h('h2', null, title),
    linkHref ? h('a', { class: 'section-link', href: linkHref }, linkText) : null);
}

function storeSection(products) {
  const digital = products.filter((p) => p.kind === 'digital').slice(0, 4);
  return h('section', { class: 'section container', 'aria-labelledby': 'store-title' },
    h('div', { class: 'section-head' },
      h('h2', { id: 'store-title' }, 'Mağazada'),
      digital.length ? h('a', { class: 'section-link', href: '#/katalog?nov=reqemsal' }, 'Bütün məhsullar') : null),
    digital.length
      ? h('div', { class: 'product-grid' }, digital.map(productCard))
      : emptyState('Rəqəmsal oyunlar tezliklə burada olacaq',
        'Kataloq hazırlanır. Hələlik pulsuz oyunlarımızı oyna, yeni məhsullar əlavə olunanda kataloqda görəcəksən.',
        h('a', { class: 'btn btn-ghost', href: '#/oyunlar' }, 'Pulsuz oyunlara bax')));
}

function gamesSection(products) {
  const games = products.filter((p) => p.kind === 'browser');
  if (!games.length) return null;
  return h('section', { class: 'section container', 'aria-labelledby': 'games-title' },
    sectionHead('Pulsuz oyna', '#/oyunlar', 'Bütün oyunlar'),
    h('ul', { class: 'game-rows' }, games.map((g) => h('li', { class: 'game-row' },
      h('a', { class: 'game-row-media', href: `#/oyna/${g.slug}`, tabindex: '-1', 'aria-hidden': 'true' }, cover(g.coverUrl, '')),
      h('div', { class: 'game-row-body' },
        h('h3', null, h('a', { href: `#/oyna/${g.slug}` }, g.title)),
        h('p', null, g.summary)),
      h('a', { class: 'btn btn-primary', href: `#/oyna/${g.slug}`, 'aria-label': `${g.title} oyna` }, 'Oyna')))));
}

function stepsSection() {
  const steps = [
    ['Seç', 'Kataloqda platformanı, regionu və qiyməti müqayisə et.'],
    ['Sifariş ver', 'Hesabına daxil ol və sifarişi təsdiqlə. Kart məlumatı tələb olunmur.'],
    ['Al', 'Satıcı sifarişi təsdiqləyir, ödəniş və çatdırılma e-poçtla razılaşdırılır. Statusu profilində izlə.'],
  ];
  return h('section', { class: 'section container', 'aria-labelledby': 'steps-title' },
    sectionHead('Sifariş necə işləyir', '#/nece-isleyir', 'Ətraflı'),
    h('ol', { class: 'steps' }, steps.map(([title, text]) => h('li', { class: 'step' }, h('h3', null, title), h('p', null, text)))));
}

export async function homeView() {
  const steps = stepsSection();
  const content = h('div', { class: 'home-sections' }, h('div', { class: 'section container' }, loading()), steps);
  const node = h('div', { class: 'page-home' }, hero(), content);

  const fill = async () => {
    try {
      const list = await loadProducts();
      content.replaceChildren(storeSection(list), gamesSection(list) || '', steps);
    } catch (err) {
      content.replaceChildren(h('div', { class: 'section container' }, errorState(err, fill)), steps);
    }
  };
  fill();
  return { node };
}
