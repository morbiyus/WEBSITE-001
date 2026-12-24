import { h } from '../lib/dom.js';
import { mountSnake } from '../games/snake.js';
import { mountClicker } from '../games/clicker.js';
import { mountMemory } from '../games/memory.js';
import { notFoundView } from './notfound.js';

// Board games load their rules engines only when opened.
const table = (gameId, boardModule, factory, extra = {}) => async (root, ctx) => {
  const [{ mountTable }, boards] = await Promise.all([import('../games/table/table.js'), boardModule()]);
  const variants = extra.variants || null;
  return mountTable(root, { gameId, makeBoard: boards[factory], query: ctx.query, variants, rules: boards.rulesFor || null });
};

const GAMES = {
  snake: {
    title: 'Snake', mount: mountSnake,
    help: 'Ox düymələri və ya W A S D ilə idarə edin, telefonda sürüşdürün və ya aşağıdakı düymələrdən istifadə edin. P və ya boşluq: dayandır, R: yenidən.',
  },
  klikleyici: {
    title: 'Klikləyici', mount: mountClicker,
    help: '30 saniyədə hədəfi mümkün qədər çox vurun. Boş yerə klik bir xal aparır.',
  },
  yaddas: {
    title: 'Yaddaş', mount: mountMemory,
    help: 'Kartları iki-iki çevirin və eyni fiqurları tapın. Klaviaturada Tab və Enter ilə də oynamaq olar.',
  },
  sahmat: {
    title: 'Şahmat', board: true,
    mount: table('sahmat', () => import('../games/table/chess-board.js'), 'createChessBoard'),
    help: 'Fiquru seçin, sonra işıqlanan xananı. Klaviaturada ox düymələri və Enter ilə də oynamaq olar.',
  },
  nerd: {
    title: 'Nərd', board: true,
    mount: table('nerd', () => import('../games/table/nard-board.js'), 'createNardBoard', { variants: [['uzun', 'Uzun nərd'], ['qisa', 'Qısa nərd']] }),
    help: 'İki növ: uzun və qısa nərd. Qabı basıb saxlayın, silkələyin və buraxın: zər masaya atılır (və ya “Avtomatik at”). Sonra daşı seçin və işıqlanan nöqtəni seçin: zərlər bitəndə növbə özü rəqibə keçir. Kompüterə qarşı və onlayn oyunda növbəsində 2 dəqiqə gediş etməyən olsa, oyun ləğv olunur. Bütün daşlarını birinci çıxaran qazanır.',
  },
  domino: {
    title: 'Domino', board: true,
    mount: table('domino', () => import('../games/table/domino-board.js'), 'createDominoBoard', { variants: [['101', '101'], ['telefon', 'Telefon']] }),
    help: 'İki növ: 101 və Telefon. Uyğun daşı masadakı uclardan birinə qoyun; uyğun daş yoxdursa, bazardan istədiyiniz daşı özünüz seçin.',
  },
  'deniz-doyusu': {
    title: 'Dəniz döyüşü', board: true,
    mount: table('deniz-doyusu', () => import('../games/table/sea-board.js'), 'createSeaBoard'),
    help: 'Gəmilərinizi dənizdə gizlədin, sonra rəqibin dənizində xana seçib onun gəmilərini vuraraq tapın. Dəysə, yenə atırsınız. Bütün donanmanı birinci batıran qazanır.',
  },
  'human-anatomy-aze': {
    title: 'Human Anatomy AZE',
    // The physics lab loads only when opened.
    mount: async (root, ctx) => (await import('../games/anatomy/game.js')).mountAnatomy(root, ctx),
    help: 'İnsan bədəninin fizika laboratoriyası. Alət seçin: fiquru tutub atın, zərbə vurun, atəş açın, partladın, əşya atın, platforma qurun və ya müalicə edin. Zədələr, sınıqlar və həyati göstəricilər anındaca dəyişir; “Anatomiya” sümükləri və orqanları göstərir, “Qan” qanı söndürüb-yandırır. Klaviatura: 1–0 alətlər, Boşluq pauza, S yavaş, G cazibə, A anatomiya, Q qan, H müalicə, O bütün otaq, R yenidən.',
  },
};

/** Title and, one tap away, how to play: the game itself starts higher on the screen. */
function playHead(game) {
  const help = h('p', { class: 'play-help', id: 'play-help', hidden: true }, game.help);
  const toggle = h('button', {
    type: 'button', class: 'btn btn-ghost btn-small', 'aria-expanded': 'false', 'aria-controls': 'play-help',
    onClick: () => {
      help.hidden = !help.hidden;
      toggle.setAttribute('aria-expanded', String(!help.hidden));
    },
  }, 'Necə oynanır');
  return h('header', { class: 'play-head' }, h('h1', null, game.title), toggle, help);
}

export async function playView({ params, query }) {
  const game = GAMES[params[0]];
  if (!game) return notFoundView({ message: 'Belə oyun yoxdur.' });
  const stage = h('div', { class: ['game', `game-${params[0]}`, game.board && 'game-table'] });
  const node = h('div', { class: ['page-play container', game.board && 'page-table'] },
    h('nav', { class: 'breadcrumbs', 'aria-label': 'Yol' },
      h('a', { href: '#/oyunlar' }, 'Pulsuz oyunlar'), h('span', { 'aria-hidden': 'true' }, '/'), h('span', { 'aria-current': 'page' }, game.title)),
    playHead(game),
    stage);
  let cleanup;
  try {
    cleanup = await game.mount(stage, { query });
  } catch (err) {
    console.error(err);
    stage.replaceChildren(h('div', { class: 'empty empty-error', role: 'alert' },
      h('h3', null, 'Oyun yüklənmədi'),
      h('p', null, 'Səhifəni yeniləyin. Problem davam edərsə, başqa brauzerdə yoxlayın.')));
  }
  return { node, title: game.title, cleanup };
}
