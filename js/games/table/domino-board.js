// VAZEDGAME — Domino table: your hand at the bottom, the opponent's face-down
// tiles on top, the bazar (face-down) in between. Pick a tile from your hand;
// if it fits more than one end, pick the end. When nothing fits, choose a
// tile from the bazar yourself. Two rule sets: 101 and Telefon.
import { h } from '../../lib/dom.js';
import { placements } from '../../engines/domino.js';
import { dominoSvg } from './art.js';

const split = (tile) => tile.split('-').map(Number);
const SIDE_LABEL = { left: 'Sola qoy', right: 'Sağa qoy', up: 'Yuxarı qoy', down: 'Aşağı qoy' };
export const VARIANT_NAMES = { 101: '101', telefon: 'Telefon' };
const motionOK = () => typeof Element.prototype.animate === 'function'
  && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The rules of each set, shown before and during the game. */
export function rulesFor(variant) {
  const items = variant === 'telefon'
    ? [
      'Hər oyunçuya 7 daş paylanır, qalan 14 daş üzüaşağı bazarda qalır.',
      'İlk raundu 0-0 olan başlayır; yoxdursa 6-6, 5-5 və s. Sonrakı raundu əvvəlki raundun qalibi başlayır.',
      'Masaya düşən ilk cüt daş "ev"dir. Evin hər iki yanı bağlandıqdan sonra o, yuxarı və aşağı da açılır: oyun dörd tərəfə gedir.',
      'Gedişdən sonra açıq ucların cəmi 5-ə bölünürsə (5, 10, 15…), həmin cəm xal kimi yazılır. Ucdakı cüt daş iki dəfə sayılır.',
      'Uyğun daş yoxdursa, bazardan istədiyin daşı özün seçirsən; bazar boşdursa, pas deyirsən.',
      'Daşlarını birinci bitirən rəqibin əlindəki xalları 5-ə qədər aşağı yuvarlaqlaşdırıb yazır (tək 0-0 = 10). Oyun bağlansa, xalı az olan qazanır.',
      '365 xala birinci çatan qalibdir.',
    ]
    : [
      'Hər oyunçuya 7 daş paylanır, qalan 14 daş üzüaşağı bazarda qalır.',
      'İlk raundu ən kiçik cüt daş açır: 1-1, yoxdursa 2-2 … 6-6, sonra 0-0. Sonrakı raundu əvvəlki raundun qalibi başlayır.',
      'Uyğun daş yoxdursa, bazardan istədiyin daşı özün seçirsən; bazar boşdursa, pas deyirsən.',
      'Daşlarını birinci bitirən qazanır; uduzan əlində qalan xalları özünə yazır (tək 0-0 = 25). Oyun bağlansa, xalı çox olan uduzur.',
      'İlk yazılış ən azı 13 xal olmalıdır: ondan az xal hələ yazılmır.',
      '101 xala çatan oyunu uduzur.',
    ];
  return h('ol', { class: 'rules-list' }, items.map((t) => h('li', null, t)));
}

export function createDominoBoard({ onMove }) {
  const opponent = h('div', { class: 'dom-opponent', 'aria-label': 'Rəqibin daşları' });
  const table = h('div', { class: 'dom-table', role: 'list', 'aria-label': 'Masadakı daşlar' });
  const tableWrap = h('div', { class: 'dom-table-wrap', tabindex: '0', 'aria-label': 'Masa' }, table);
  const bazar = h('div', { class: 'dom-bazar', role: 'group', 'aria-label': 'Bazar' });
  const tools = h('div', { class: 'dom-tools' });
  const roundBox = h('div', { class: 'dom-round', hidden: true, role: 'status' });
  const hand = h('div', { class: 'dom-hand', role: 'group', 'aria-label': 'Sənin daşların' });
  const el = h('div', { class: 'domino-board' }, opponent, tableWrap, roundBox, bazar, tools, hand);

  const variantLabel = h('p', { class: 'dom-variant' });
  const scores = h('dl', { class: 'facts facts-compact' });
  const hint = h('p', { class: 'side-hint', 'aria-live': 'polite' });
  const rules = h('details', { class: 'rules' }, h('summary', null, 'Qaydalar'));
  const side = h('section', { class: 'side-block', 'aria-labelledby': 'dom-side-title' },
    h('h3', { id: 'dom-side-title' }, 'Hesab'), variantLabel, scores, hint, rules);

  let view = null;
  let ctx = { you: 0, canMove: false };
  let picked = null;
  let shownTiles = new Set();
  let shownHand = new Set();
  let prevKnown = false; // the previous render was the same round
  let lastDealSig = null;
  let lastScoreSig = null;
  let rulesVariant = null;

  const layout = () => ({ chain: view.chain, house: view.house, arms: view.arms });
  const fits = (tile) => (view.lead ? (tile === view.lead ? ['any'] : []) : placements(layout(), tile));
  const myTurn = () => ctx.canMove && view && !view.roundResult && view.winner === null && view.turn === view.you;
  const canPlay = () => myTurn() && view.hand.some((t) => fits(t).length);
  const mustDraw = () => myTurn() && !canPlay() && view.boneyardCount > 0;

  function play(tile, where) {
    picked = null;
    onMove({ type: 'play', tile, side: where });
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

  // ---------- tiles on the table ----------
  function link(svg, tile, { vertical = false, house = false } = {}) {
    return h('div', {
      class: ['dom-link', vertical && 'is-vertical', house && 'is-house', prevKnown && !shownTiles.has(tile) && 'is-new'],
      role: 'listitem', 'aria-label': house ? `Ev: ${tile}` : tile,
    }, svg);
  }

  function endButton(where) {
    return h('button', { type: 'button', class: ['dom-end', `dom-end-${where}`], onClick: () => play(picked, where) }, SIDE_LABEL[where]);
  }

  function linearTable() {
    const options = picked ? fits(picked) : [];
    const links = view.chain.map((item) => link(dominoSvg(item.l, item.r, { vertical: item.l === item.r }), item.tile, { vertical: item.l === item.r }));
    if (options.includes('left')) links.unshift(endButton('left'));
    if (options.includes('right')) links.push(endButton('right'));
    return h('div', { class: 'dom-chain' }, links);
  }

  function crossTable() {
    const options = picked ? fits(picked) : [];
    const { house, arms } = view;
    const arm = (where) => {
      const tiles = arms[where].map((t) => {
        const double = t.a === t.b;
        const horizontalArm = where === 'left' || where === 'right';
        // Draw each tile with its outer number away from the house.
        const [first, second] = where === 'left' || where === 'up' ? [t.b, t.a] : [t.a, t.b];
        const vertical = horizontalArm ? double : !double;
        return link(dominoSvg(first, second, { vertical }), t.tile, { vertical });
      });
      const nodes = where === 'left' || where === 'up' ? tiles.reverse() : tiles;
      if (options.includes(where)) {
        if (where === 'left' || where === 'up') nodes.unshift(endButton(where));
        else nodes.push(endButton(where));
      }
      return h('div', { class: ['dom-arm', `dom-arm-${where}`] }, nodes);
    };
    return h('div', { class: 'dom-cross' },
      arm('up'),
      arm('left'),
      h('div', { class: 'dom-house' }, link(dominoSvg(house.h, house.h, { vertical: true }), house.tile, { vertical: true, house: true })),
      arm('right'),
      arm('down'));
  }

  function tableTiles() {
    const all = view.chain.map((x) => x.tile);
    if (view.house) {
      all.push(view.house.tile);
      for (const k of ['left', 'right', 'up', 'down']) for (const t of view.arms[k]) all.push(t.tile);
    }
    return all;
  }

  function centerTable() {
    const houseEl = table.querySelector('.dom-house');
    if (houseEl) {
      tableWrap.scrollLeft = houseEl.offsetLeft - tableWrap.clientWidth / 2 + houseEl.offsetWidth / 2;
      tableWrap.scrollTop = houseEl.offsetTop - tableWrap.clientHeight / 2 + houseEl.offsetHeight / 2;
      return;
    }
    const fresh = table.querySelector('.is-new');
    if (fresh) fresh.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // ---------- painting ----------
  function paint() {
    opponent.replaceChildren(
      ...Array.from({ length: view.opponentCount }, () => h('span', { class: 'dom-back' }, dominoSvg(0, 0, { vertical: true, back: true }))),
      h('span', { class: 'dom-count' }, `Rəqib: ${view.opponentCount} daş`));

    const empty = !view.chain.length && !view.house;
    table.replaceChildren(empty
      ? h('p', { class: 'dom-empty' }, view.lead && myTurn() ? `Oyunu ${view.lead} ilə sən açırsan.` : myTurn() ? 'İlk daşı sən qoyursan.' : 'Masa boşdur.')
      : view.house ? crossTable() : linearTable());

    // The bazar: face down; when you must draw, you choose the tile.
    const drawNow = mustDraw();
    bazar.classList.toggle('is-open', drawNow);
    bazar.replaceChildren(
      h('span', { class: 'dom-bazar-label' }, `Bazar: ${view.boneyardCount}`),
      h('div', { class: 'dom-bazar-tiles' }, Array.from({ length: view.boneyardCount }, (_, k) => (drawNow
        ? h('button', {
          type: 'button', class: 'dom-yard-tile is-pickable', 'aria-label': `Bazardan ${k + 1}-ci daşı götür`,
          onClick: () => onMove({ type: 'draw', index: k }),
        }, dominoSvg(0, 0, { vertical: true, back: true }))
        : h('span', { class: 'dom-yard-tile', 'aria-hidden': 'true' }, dominoSvg(0, 0, { vertical: true, back: true }))))));

    const mine = myTurn();
    hand.replaceChildren(...view.hand.map((tile) => {
      const [a, b] = split(tile);
      const playable = mine && fits(tile).length > 0;
      return h('button', {
        type: 'button',
        class: ['dom-tile', playable && 'is-playable', picked === tile && 'is-picked', prevKnown && !shownHand.has(tile) && 'is-drawn'],
        'aria-label': `${a}-${b}${playable ? ', oynamaq olar' : ''}${picked === tile ? ', seçilib' : ''}`,
        'aria-pressed': picked === tile ? 'true' : 'false',
        disabled: !mine,
        onClick: () => pick(tile),
      }, dominoSvg(a, b, { vertical: true }));
    }));

    const mustPass = mine && !canPlay() && view.boneyardCount === 0;
    tools.replaceChildren(...[
      mustPass ? h('button', { type: 'button', class: 'btn btn-primary btn-small', onClick: () => onMove({ type: 'pass' }) }, 'Pas') : null,
      picked ? h('button', { type: 'button', class: 'btn btn-quiet btn-small', onClick: () => { picked = null; paint(); } }, 'Seçimi ləğv et') : null,
    ].filter(Boolean));

    paintRound();
    hint.textContent = !mine ? ''
      : picked ? 'Daşı hansı uca qoyacağını seç.'
        : view.lead ? `Oyunu ${view.lead} ilə aç.`
          : canPlay() ? 'Uyğun daşlardan birini seç.'
            : view.boneyardCount ? 'Uyğun daş yoxdur: bazardan istədiyin daşı seç.'
              : 'Uyğun daş yoxdur və bazar boşdur: pas de.';
    paintScores();
  }

  function paintRound() {
    const rr = view.roundResult;
    roundBox.hidden = !rr;
    if (!rr) return;
    const you = view.you;
    let title;
    let text;
    if (rr.reason === 'target') {
      title = rr.winner === you ? `${view.target} xala çatdın!` : `Rəqib ${view.target} xala çatdı`;
      text = '';
    } else if (view.variant === 'telefon') {
      title = rr.winner === null ? 'Heç-heçə: xal yazılmadı' : rr.winner === you ? `Raundu qazandın: +${rr.points}` : `Rəqib raundu qazandı: +${rr.points}`;
      text = rr.winner === null ? 'Oyun bağlandı və xallar bərabərdir.'
        : `${rr.winner === you ? 'Sən' : 'Rəqib'} ${rr.reason === 'blocked' ? 'oyun bağlananda az xalla qaldı' : 'daşlarını bitirdi'}. Əldə qalan ${rr.raw} xal ${rr.points} kimi yazıldı.`;
    } else {
      const loserYou = rr.loser === you;
      title = rr.winner === null ? 'Heç-heçə: xal yazılmadı' : rr.winner === you ? 'Raundu qazandın' : 'Rəqib raundu qazandı';
      text = rr.winner === null ? 'Oyun bağlandı və xallar bərabərdir.'
        : rr.points === 0 && rr.raw > 0
          ? `${loserYou ? 'Sənin' : 'Rəqibin'} əlində ${rr.raw} xal qaldı, amma ilk yazılış ən azı 13 olmalıdır: yazılmadı.`
          : `${loserYou ? 'Sənə' : 'Rəqibə'} ${rr.points} xal yazıldı.`;
    }
    roundBox.replaceChildren(...[
      h('p', { class: 'dom-round-title' }, title),
      text ? h('p', null, text) : null,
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

  function paintScores() {
    const telefon = view.variant === 'telefon';
    variantLabel.textContent = telefon
      ? `Telefon: ${view.target} xala birinci çatan qazanır.`
      : `101: yazılan xal cərimədir, ${view.target}-ə çatan uduzur.`;
    scores.replaceChildren(
      h('div', null, h('dt', null, 'Sən'), h('dd', null, `${view.scores[view.you]} / ${view.target}`)),
      h('div', null, h('dt', null, 'Rəqib'), h('dd', null, `${view.scores[1 - view.you]} / ${view.target}`)),
      h('div', null, h('dt', null, 'Raund'), h('dd', null, String(view.round))),
      h('div', null, h('dt', null, 'Bazar'), h('dd', null, `${view.boneyardCount} daş`)));
    if (rulesVariant !== view.variant) {
      rulesVariant = view.variant;
      rules.replaceChildren(h('summary', null, `Qaydalar: ${VARIANT_NAMES[view.variant]}`), rulesFor(view.variant));
    }
  }

  // ---------- animations ----------
  function popScore() {
    const ls = view.lastScore;
    const sig = ls ? `${view.round}:${ls.player}:${ls.points}:${tableTiles().length}` : null;
    if (!ls || sig === lastScoreSig) { lastScoreSig = sig; return; }
    lastScoreSig = sig;
    const pop = h('p', { class: ['dom-pop', ls.player === view.you ? 'is-mine' : 'is-theirs'], role: 'status' },
      `${ls.player === view.you ? 'Sən' : 'Rəqib'}: +${ls.points}`);
    el.appendChild(pop);
    setTimeout(() => pop.remove(), 1900);
  }

  /** Shuffle the 28 tiles face down in the middle, then deal them out. */
  function shuffleAndDeal() {
    if (!motionOK()) return null;
    const box = el.getBoundingClientRect();
    if (!box.width) return null;
    const layer = h('div', { class: 'dom-shuffle', 'aria-hidden': 'true' });
    const tiles = Array.from({ length: 28 }, () => h('span', { class: 'dom-shuffle-tile' }, dominoSvg(0, 0, { vertical: true, back: true })));
    layer.append(...tiles);
    el.classList.add('is-dealing');
    el.appendChild(layer);
    const centre = (node) => {
      const r = node.getBoundingClientRect();
      return { x: r.left + r.width / 2 - (box.left + box.width / 2), y: r.top + r.height / 2 - (box.top + box.height / 2) };
    };
    const targets = [centre(hand), centre(opponent), centre(bazar)];
    const rand = (n) => (Math.random() - 0.5) * n;
    const jobs = tiles.map((tile, i) => {
      const goal = i < 7 ? targets[0] : i < 14 ? targets[1] : targets[2];
      const spread = i < 14 ? 42 : 140;
      const at = (x, y, r) => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${r.toFixed(0)}deg)`;
      return tile.animate([
        { transform: at(rand(40), rand(30), rand(180)), opacity: 0 },
        { transform: at(rand(170), rand(90), rand(360)), opacity: 1, offset: 0.2 },
        { transform: at(rand(170), rand(90), rand(360)), offset: 0.4 },
        { transform: at(rand(140), rand(80), rand(360)), offset: 0.6 },
        { transform: at(goal.x + rand(spread), goal.y + rand(10), rand(8)), opacity: 1, offset: 0.92 },
        { transform: at(goal.x + rand(spread), goal.y, 0), opacity: 0 },
      ], { duration: 2100, delay: i * 12, easing: 'cubic-bezier(0.45, 0, 0.2, 1)', fill: 'both' }).finished.catch(() => {});
    });
    return Promise.all(jobs).then(() => {
      layer.remove();
      el.classList.remove('is-dealing');
    });
  }

  return {
    el,
    side,
    render(v, c) {
      const sameRound = view && view.round === v.round && view.variant === v.variant;
      shownTiles = sameRound ? new Set(tableTiles()) : new Set();
      shownHand = sameRound ? new Set(view.hand) : new Set();
      prevKnown = Boolean(sameRound);
      view = v;
      ctx = c;
      picked = null;
      paint();
      requestAnimationFrame(centerTable);
      popScore();
      // A fresh deal (nothing played yet) gets the shuffle animation once.
      const fresh = !v.chain.length && !v.house && v.boneyardCount === 14 && v.hand.length === 7 && v.opponentCount === 7 && !v.roundResult;
      const sig = `${v.round}:${v.hand.join(',')}`;
      if (fresh && sig !== lastDealSig) {
        lastDealSig = sig;
        return shuffleAndDeal();
      }
      if (!fresh) lastDealSig = sig;
      return null;
    },
  };
}
