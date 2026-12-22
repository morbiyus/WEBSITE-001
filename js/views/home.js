import { h, eagle } from '../lib/dom.js';
import { tilt } from '../ui/tilt.js';
import { loadProducts } from '../lib/catalog.js';
import { productCard, cover, emptyState, errorState, loading } from '../ui/components.js';
import { GAMES, TOPUP_DESCRIPTION } from './uc.js';

/** Top-ups: one wide band for each game, leading to its page. */
function topupSection() {
  return h('section', { class: 'section container topup-promos', 'aria-label': 'Oyun ID-si ilə yükləmə' },
    Object.values(GAMES).map((g) => h('a', { class: 'uc-promo', href: g.href },
      h('span', { class: 'uc-promo-coins', 'aria-hidden': 'true' }, g.icon()),
      h('span', { class: 'uc-promo-copy' },
        h('h2', null, g.title),
        h('span', { class: 'uc-promo-text' }, TOPUP_DESCRIPTION)),
      h('span', { class: 'btn btn-primary uc-promo-cta' }, `${g.product} paketlərinə bax`))));
}

/** The eagle in 3D: stacked layers give it depth, the pointer turns it. */
function eagle3d() {
  const layers = Array.from({ length: 8 }, () => eagle({ class: 'eagle-layer eagle-depth' }));
  const body = h('div', { class: 'eagle-3d' }, layers, eagle({ class: 'eagle-layer eagle-face' }), h('span', { class: 'eagle-sheen', 'aria-hidden': 'true' }));
  return body;
}

function hero(cleanups) {
  // A ring of gold rays and two tilted orbits turn slowly behind the eagle.
  const body = eagle3d();
  const orbit = (name, dots) => h('div', { class: `hero-orbit ${name}`, 'aria-hidden': 'true' }, Array.from({ length: dots }, () => h('i')));
  const mark = h('div', { class: 'hero-mark' },
    h('div', { class: 'hero-halo', 'aria-hidden': 'true' }), orbit('hero-orbit-a', 3), orbit('hero-orbit-b', 2), body);
  cleanups.push(tilt(mark, body, { max: 16, baseX: 6, baseY: -14 }));
  return h('section', { class: 'hero', 'aria-labelledby': 'hero-title' },
    h('div', { class: 'hero-inner container' },
      h('div', { class: 'hero-copy' },
        h('h1', { id: 'hero-title', class: 'hero-title' },
          h('span', { class: 'hero-line' }, 'Oyunun lideri.'),
          h('span', { class: 'hero-line' }, 'Etibarın ünvanı.')),
        h('p', { class: 'hero-lead' }, 'Pulsuz oyunlar, PUBG Mobile UC və Delta Force Coin bir ünvanda. Kart məlumatı istənmir.'),
        h('div', { class: 'hero-actions' },
          h('a', { class: 'btn btn-primary btn-large', href: '#/katalog' }, 'Kataloqa bax'),
          h('a', { class: 'btn btn-ghost btn-large', href: '#/oyunlar' }, 'Pulsuz oyna'))),
      mark));
}

/** A fan's corner: the player on the site's own stage. No link and no button here, so it never reads as an advert. */
function ronaldoSection() {
  return h('section', { class: 'idol', 'aria-labelledby': 'idol-title' },
    h('picture', { class: 'idol-picture' },
      h('source', { media: '(max-width: 900px)', srcset: '/img/ronaldo/ronaldo-7-tall.webp', width: 900, height: 1125 }),
      h('img', {
        src: '/img/ronaldo/ronaldo-7.webp', width: 1800, height: 1000, loading: 'lazy', decoding: 'async',
        alt: 'Cristiano Ronaldo arxadan: qırmızı Portuqaliya formasında, 7 nömrə, qızıl 7 rəqəminin önündə',
      })),
    h('div', { class: 'idol-copy container' },
      h('h2', { id: 'idol-title', class: 'idol-title' },
        h('span', { class: 'idol-line' }, 'Cristiano'),
        h('span', { class: 'idol-line' }, 'Ronaldo')),
      h('p', { class: 'idol-lead' }, 'Meydanda da, oyunda da son dəqiqəyə qədər.'),
      h('p', { class: 'idol-note' }, 'Azarkeş hörmətidir, rəsmi əməkdaşlıq və ya reklam deyil.')));
}

const TABLE_GAMES = [
  ['sahmat', 'Şahmat', 'Klassik qaydalar, üç çətinlik səviyyəsi.'],
  ['nerd', 'Nərd', 'Uzun və qısa nərd: zəri qabla at, daşları evə gətir.'],
  ['domino', 'Domino', 'Altılıq domino, 101 xala qədər.'],
  ['deniz-doyusu', 'Dəniz döyüşü', 'Gəmilərini gizlət, rəqibin gəmilərini vuraraq tap.'],
];

function tableGamesSection(cleanups) {
  const cards = TABLE_GAMES.map(([slug, title, text]) => {
    const card = h('a', { class: 'tg-card', href: `#/oyna/${slug}` },
      cover(`/img/covers/${slug}.jpg`, ''),
      h('div', { class: 'tg-body' },
        h('h3', { class: 'tg-title' }, title),
        h('p', { class: 'tg-text' }, text),
        h('p', { class: 'tg-modes' }, 'Kompüterə qarşı, bir cihazda iki nəfər və ya onlayn')));
    cleanups.push(tilt(card, card, { max: 7 }));
    return card;
  });
  return h('section', { class: 'section container', 'aria-labelledby': 'table-title' },
    h('div', { class: 'section-head' },
      h('div', { class: 'section-seal' }, eagle(), h('h2', { id: 'table-title' }, 'Masa oyunları'))),
    h('div', { class: 'table-games' }, cards));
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
  const tableSlugs = TABLE_GAMES.map(([slug]) => slug);
  const games = products.filter((p) => p.kind === 'browser' && !tableSlugs.includes(p.slug));
  if (!games.length) return null;
  return h('section', { class: 'section container', 'aria-labelledby': 'games-title' },
    sectionHead('Sürətli oyunlar', '#/oyunlar', 'Bütün oyunlar'),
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
  const cleanups = [];
  const steps = stepsSection();
  const content = h('div', { class: 'home-sections' }, h('div', { class: 'section container' }, loading()), steps);
  const node = h('div', { class: 'page-home' }, hero(cleanups), ronaldoSection(), tableGamesSection(cleanups), topupSection(), content);

  const fill = async () => {
    try {
      const list = await loadProducts();
      content.replaceChildren(storeSection(list), gamesSection(list) || '', steps);
    } catch (err) {
      content.replaceChildren(h('div', { class: 'section container' }, errorState(err, fill)), steps);
    }
  };
  fill();
  return { node, cleanup: () => cleanups.forEach((fn) => fn()) };
}
