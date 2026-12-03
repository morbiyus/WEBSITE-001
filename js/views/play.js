import { h } from '../lib/dom.js';
import { mountSnake } from '../games/snake.js';
import { mountClicker } from '../games/clicker.js';
import { mountMemory } from '../games/memory.js';
import { notFoundView } from './notfound.js';

const GAMES = {
  snake: {
    title: 'Snake', mount: mountSnake,
    help: 'Ox düymələri və ya W A S D ilə idarə et, telefonda sürüşdür və ya aşağıdakı düymələrdən istifadə et. P və ya boşluq: dayandır, R: yenidən.',
  },
  klikleyici: {
    title: 'Klikləyici', mount: mountClicker,
    help: '30 saniyədə hədəfi mümkün qədər çox vur. Boş yerə klik bir xal aparır.',
  },
  yaddas: {
    title: 'Yaddaş', mount: mountMemory,
    help: 'Kartları iki-iki çevir və eyni fiqurları tap. Klaviaturada Tab və Enter ilə də oynamaq olar.',
  },
};

export async function playView({ params }) {
  const game = GAMES[params[0]];
  if (!game) return notFoundView({ message: 'Belə oyun yoxdur.' });
  const stage = h('div', { class: ['game', `game-${params[0]}`] });
  const node = h('div', { class: 'page-play container' },
    h('nav', { class: 'breadcrumbs', 'aria-label': 'Yol' },
      h('a', { href: '#/oyunlar' }, 'Pulsuz oyunlar'), h('span', { 'aria-hidden': 'true' }, '/'), h('span', { 'aria-current': 'page' }, game.title)),
    h('header', { class: 'play-head' }, h('h1', null, game.title), h('p', { class: 'lead' }, game.help)),
    stage);
  const cleanup = game.mount(stage);
  return { node, title: game.title, cleanup };
}
