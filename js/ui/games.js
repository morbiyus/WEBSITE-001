// VAZEDGAME — the card of a free game (home page and #/oyunlar). The whole card
// is one link and it opens the game itself, not a page about the game.
import { h, s } from '../lib/dom.js';
import { tilt } from './tilt.js';
import { cover } from './components.js';

/** The board games: they are known without the catalog, so the home page shows them at once. */
export const TABLE_GAMES = [
  { slug: 'sahmat', title: 'Şahmat', summary: 'Klassik qaydalar, üç çətinlik səviyyəsi.' },
  { slug: 'nerd', title: 'Nərd', summary: 'Uzun və qısa nərd: zəri qabla atın, daşları evə gətirin.' },
  { slug: 'domino', title: 'Domino', summary: 'İki növ: 101 və Telefon.' },
  { slug: 'deniz-doyusu', title: 'Dəniz döyüşü', summary: 'Gəmilərinizi gizlədin, rəqibinkini vuraraq tapın.' },
];

export const TABLE_LEAD = 'Kompüterə qarşı, bir cihazda iki nəfər və ya dostunuzla onlayn.';

export const isTableGame = (p) => TABLE_GAMES.some((g) => g.slug === p.slug);

const playMark = () => s('svg', { class: 'game-card-play', viewBox: '0 0 32 32', 'aria-hidden': 'true', focusable: 'false' },
  s('circle', { cx: '16', cy: '16', r: '16' }), s('path', { d: 'M12.5 9.8v12.4L23 16z' }));

/** { slug, title, summary, coverUrl? } → a list of cards. `cleanups` collects what to undo when the page closes. */
export function gameGrid(games, cleanups) {
  return h('ul', { class: 'game-grid' }, games.map((g) => {
    const card = h('a', { class: 'game-card', href: `#/oyna/${g.slug}` },
      cover(g.coverUrl || `/img/covers/${g.slug}.jpg`, ''),
      h('div', { class: 'game-card-body' },
        h('h3', { class: 'game-card-title' }, g.title),
        playMark(),
        g.summary ? h('p', { class: 'game-card-text' }, g.summary) : null));
    cleanups.push(tilt(card, card, { max: 6 }));
    return h('li', null, card);
  }));
}
