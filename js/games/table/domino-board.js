// VAZEDGAME — Domino table: your hand at the bottom, the chain in the middle,
// the opponent's face-down tiles on top. Pick a tile; if it fits both ends,
// choose the end.
import { h } from '../../lib/dom.js';
import { placements } from '../../engines/domino.js';
import { dominoSvg } from './art.js';

const split = (tile) => tile.split('-').map(Number);
const REASONS = { domino: 'daşlarını bitirdi', blocked: 'oyun bağlandı, az xal qalan qazandı' };

export function createDominoBoard({ onMove }) {
  const opponent = h('div', { class: 'dom-opponent', 'aria-label': 'Rəqibin daşları' });
  const chain = h('div', { class: 'dom-chain', role: 'list', 'aria-label': 'Masadakı daşlar' });
  const chainWrap = h('div', { class: 'dom-chain-wrap', tabindex: '0', 'aria-label': 'Masa' }, chain);
  const hand = h('div', { class: 'dom-hand', role: 'group', 'aria-label': 'Sənin daşların' });
  const tools = h('div', { class: 'dom-tools' });
  const roundBox = h('div', { class: 'dom-round', hidden: true, role: 'status' });
  const el = h('div', { class: 'domino-board' }, opponent, chainWrap, roundBox, tools, hand);

  const scores = h('dl', { class: 'facts facts-compact' });
  const hint = h('p', { class: 'side-hint', 'aria-live': 'polite' });
  const side = h('section', { class: 'side-block', 'aria-labelledby': 'dom-side-title' },
    h('h3', { id: 'dom-side-title' }, 'Hesab'), scores, hint);

  let view = null;
  let ctx = { you: 0, canMove: false };
  let picked = null;
  let prevChain = [];

  const myTurn = () => ctx.canMove && view && !view.roundResult && view.winner === null && view.turn === view.you;
  const fits = (tile) => placements({ chain: view.chain }, tile);

  function play(tile, side) {
    picked = null;
    onMove({ type: 'play', tile, side });
  }

  function pick(tile) {
    if (!myTurn()) return;
    const options = fits(tile);
    if (!options.length) {
      hint.textContent = `${tile} bu masaya uyğun gəlmir.`;
      return;
    }
    if (options.length === 1) return play(tile, options[0] === 'any' ? 'left' : options[0]);
    picked = picked === tile ? null : tile;
    paint();
  }

  function chainTile(item, isNew) {
    const double = item.l === item.r;
    return h('div', { class: ['dom-link', double && 'is-double', isNew && 'is-new'], role: 'listitem', 'aria-label': `${item.l}-${item.r}` },
      dominoSvg(item.l, item.r, { vertical: double }));
  }

  function endButton(sideName) {
    return h('button', {
      type: 'button', class: ['dom-end', `dom-end-${sideName}`],
      onClick: () => play(picked, sideName),
    }, sideName === 'left' ? 'Sola qoy' : 'Sağa qoy');
  }

  function paint() {
    // Opponent: face-down tiles.
    opponent.replaceChildren(
      ...Array.from({ length: view.opponentCount }, () => h('span', { class: 'dom-back' }, dominoSvg(0, 0, { vertical: true, back: true }))),
      h('span', { class: 'dom-count' }, `Rəqib: ${view.opponentCount} daş`));

    // Chain, with the newest tile marked.
    const added = view.chain.length - prevChain.length;
    const newAtLeft = added === 1 && prevChain.length > 0 && view.chain[0].tile !== prevChain[0].tile;
    const links = view.chain.map((item, k) => chainTile(item, added === 1 && (prevChain.length === 0 || (newAtLeft ? k === 0 : k === view.chain.length - 1))));
    if (picked) {
      links.unshift(endButton('left'));
      links.push(endButton('right'));
    }
    chain.replaceChildren(...links);
    if (!view.chain.length) chain.appendChild(h('p', { class: 'dom-empty' }, myTurn() ? 'İlk daşı sən qoyursan.' : 'Masa boşdur.'));
    if (added === 1 && newAtLeft) chainWrap.scrollLeft = 0;
    else if (added >= 1) chainWrap.scrollLeft = chainWrap.scrollWidth;

    // My hand.
    const mine = myTurn();
    hand.replaceChildren(...view.hand.map((tile) => {
      const [a, b] = split(tile);
      const playable = mine && fits(tile).length > 0;
      return h('button', {
        type: 'button',
        class: ['dom-tile', playable && 'is-playable', picked === tile && 'is-picked'],
        'aria-label': `${a}-${b}${playable ? ', oynamaq olar' : ''}${picked === tile ? ', seçilib' : ''}`,
        'aria-pressed': picked === tile ? 'true' : 'false',
        disabled: !mine,
        onClick: () => pick(tile),
      }, dominoSvg(a, b, { vertical: true }));
    }));

    // Draw / pass when nothing fits.
    const canPlay = mine && view.hand.some((t) => fits(t).length);
    // replaceChildren() would print null as text, so drop the empty slots.
    tools.replaceChildren(...[
      h('span', { class: 'dom-yard' }, `Bazarda: ${view.boneyardCount}`),
      mine && !canPlay && view.boneyardCount > 0
        ? h('button', { type: 'button', class: 'btn btn-primary btn-small', onClick: () => onMove({ type: 'draw' }) }, 'Bazardan götür')
        : null,
      mine && !canPlay && view.boneyardCount === 0
        ? h('button', { type: 'button', class: 'btn btn-primary btn-small', onClick: () => onMove({ type: 'pass' }) }, 'Pas')
        : null,
      picked ? h('button', { type: 'button', class: 'btn btn-quiet btn-small', onClick: () => { picked = null; paint(); } }, 'Seçimi ləğv et') : null,
    ].filter(Boolean));

    // Round summary.
    const rr = view.roundResult;
    roundBox.hidden = !rr;
    if (rr) {
      const you = view.you;
      const title = rr.winner === null ? 'Heç-heçə: xal yazılmadı' : rr.winner === you ? `Raundu qazandın: +${rr.points}` : `Rəqib raundu qazandı: +${rr.points}`;
      roundBox.replaceChildren(...[
        h('p', { class: 'dom-round-title' }, title),
        h('p', null, rr.winner === null ? 'Oyun bağlandı və xallar bərabərdir.' : `${rr.winner === you ? 'Sən' : 'Rəqib'} ${REASONS[rr.reason] || ''}.`),
        h('div', { class: 'dom-reveal' },
          h('span', { class: 'dom-reveal-label' }, 'Rəqibin daşları:'),
          rr.hands[1 - you].length
            ? rr.hands[1 - you].map((t) => h('span', { class: 'dom-mini' }, dominoSvg(...split(t))))
            : h('span', null, 'qalmadı')),
        view.winner === null && ctx.canRound
          ? h('button', { type: 'button', class: 'btn btn-primary', onClick: () => onMove({ type: 'next-round' }) }, 'Növbəti raund')
          : null,
      ].filter(Boolean));
    }

    hint.textContent = !mine ? '' : picked ? 'Daşı hansı uca qoyacağını seç.' : canPlay ? 'Uyğun daşlardan birini seç.' : view.boneyardCount ? 'Uyğun daş yoxdur: bazardan götür.' : 'Uyğun daş yoxdur və bazar boşdur: pas de.';
    scores.replaceChildren(
      h('div', null, h('dt', null, 'Sən'), h('dd', null, `${view.scores[view.you]} / ${view.target}`)),
      h('div', null, h('dt', null, 'Rəqib'), h('dd', null, `${view.scores[1 - view.you]} / ${view.target}`)),
      h('div', null, h('dt', null, 'Raund'), h('dd', null, String(view.round))));
  }

  return {
    el,
    side,
    render(v, c) {
      const sameRound = view && view.round === v.round;
      prevChain = sameRound ? view.chain : [];
      view = v;
      ctx = c;
      picked = null;
      paint();
    },
  };
}
