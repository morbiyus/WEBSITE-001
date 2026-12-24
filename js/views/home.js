import { h, eagle } from '../lib/dom.js';
import { tilt } from '../ui/tilt.js';
import { loadProducts } from '../lib/catalog.js';
import { productCard, errorState, loading } from '../ui/components.js';
import { gameGrid, isTableGame, TABLE_GAMES, TABLE_LEAD } from '../ui/games.js';
import { GAMES } from './uc.js';

/** Top-ups: one band for each game, right under the hero, leading to its packages. */
function topupSection() {
  return h('section', { class: 'container topup-promos', 'aria-label': 'Oyun ID-si ilə yükləmə' },
    Object.values(GAMES).map((g) => h('a', { class: 'uc-promo', href: g.href },
      h('span', { class: 'uc-promo-coins', 'aria-hidden': 'true' }, g.icon()),
      h('span', { class: 'uc-promo-copy' },
        h('h2', null, g.title),
        h('span', { class: 'uc-promo-text' }, 'Oyun ID-niz kifayətdir, şifrə istəmirik.')),
      h('span', { class: 'btn btn-ghost btn-small uc-promo-cta' }, 'Paketlərə bax'))));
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

function sectionHead(title, { id, lead, href, linkText } = {}) {
  return h('div', { class: 'section-head' },
    h('div', null, h('h2', { id }, title), lead ? h('p', { class: 'section-lead' }, lead) : null),
    href ? h('a', { class: 'section-link', href }, linkText) : null);
}

function tableGamesSection(cleanups) {
  return h('section', { class: 'section container', 'aria-labelledby': 'table-title' },
    sectionHead('Masa oyunları', { id: 'table-title', lead: TABLE_LEAD, href: '#/oyunlar', linkText: 'Bütün oyunlar' }),
    gameGrid(TABLE_GAMES, cleanups));
}

function gamesSection(products, cleanups) {
  const games = products.filter((p) => p.kind === 'browser' && !isTableGame(p));
  if (!games.length) return null;
  return h('section', { class: 'section container', 'aria-labelledby': 'games-title' },
    sectionHead('Sürətli oyunlar', { id: 'games-title', lead: 'Tək oynayın, rekordunuzu yeniləyin. Qeydiyyat lazım deyil.' }),
    gameGrid(games, cleanups));
}

/** Digital games for sale. While there are none, the section stays away: the catalog says what is coming. */
function storeSection(products) {
  const digital = products.filter((p) => p.kind === 'digital').slice(0, 4);
  if (!digital.length) return null;
  return h('section', { class: 'section container', 'aria-labelledby': 'store-title' },
    sectionHead('Mağazada', { id: 'store-title', href: '#/katalog?platforma=reqemsal', linkText: 'Bütün məhsullar' }),
    h('div', { class: 'product-grid' }, digital.map(productCard)));
}

function stepsSection() {
  const steps = [
    ['Seçin', 'Kataloqda platformanı, regionu və qiyməti müqayisə edin.'],
    ['Sifariş verin', 'Hesabınıza daxil olun və sifarişi təsdiqləyin. Kart məlumatı tələb olunmur.'],
    ['Alın', 'Satıcı sifarişi təsdiqləyir, ödəniş və çatdırılma e-poçtla razılaşdırılır. Statusu profilinizdə izləyin.'],
  ];
  return h('section', { class: 'section container', 'aria-labelledby': 'steps-title' },
    sectionHead('Sifariş necə işləyir', { id: 'steps-title', href: '#/nece-isleyir', linkText: 'Ətraflı' }),
    h('ol', { class: 'steps' }, steps.map(([title, text]) => h('li', { class: 'step' }, h('h3', null, title), h('p', null, text)))));
}

export async function homeView() {
  const cleanups = [];
  // The catalog answers a moment later; what does not need it is on the page at once.
  const fromCatalog = h('div', { class: 'home-sections' }, h('div', { class: 'section container' }, loading()));
  const node = h('div', { class: 'page-home' },
    hero(cleanups), topupSection(), tableGamesSection(cleanups), fromCatalog, ronaldoSection(), stepsSection());

  const fill = async () => {
    try {
      const list = await loadProducts();
      fromCatalog.replaceChildren(...[gamesSection(list, cleanups), storeSection(list)].filter(Boolean));
    } catch (err) {
      fromCatalog.replaceChildren(h('div', { class: 'section container' }, errorState(err, fill)));
    }
  };
  fill();
  return { node, cleanup: () => cleanups.forEach((fn) => fn()) };
}
