// VAZEDGAME — Domino table: your hand at the bottom, the opponent's face-down
// tiles on top, the bazar (face-down) in between. Pick a tile from your hand;
// if it fits more than one end, pick the end. When nothing fits, choose a
// tile from the bazar yourself. Two rule sets: 101 and Telefon.
import { h } from '../../lib/dom.js';
import { placements } from '../../engines/domino.js';

// The pictures (scripts/art3d/scenes/domino*.mjs). dik and yatiq hold all 49
// pairs, standing and lying: 7 columns for b, 7 rows for a. Both are needed
// because the light must not turn with the tile.
const ART = '/img/domino/';
const PICTURES = ['dik', 'yatiq', 'arxa', 'kolge-dik', 'kolge-yatiq', 'mahud', 'cerceve', 'halqa'];

/** A tile: `a` on the left/top half, `b` on the right/bottom half; or its back. */
function dominoTile(a, b, { vertical = false, back = false } = {}) {
  const tile = h('span', { class: ['domino', vertical ? 'is-standing' : 'is-lying', back && 'is-back'], 'aria-hidden': 'true' });
  if (!back) {
    tile.style.setProperty('--a', a);
    tile.style.setProperty('--b', b);
  }
  return tile;
}

const split = (tile) => tile.split('-').map(Number);
const SIDE_LABEL = { left: 'Sola qoy', right: 'Sağa qoy', up: 'Yuxarı qoy', down: 'Aşağı qoy' };
export const VARIANT_NAMES = { 101: '101', telefon: 'Telefon' };
const motionOK = () => typeof Element.prototype.animate === 'function'
  && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const RULES = {
  101: [
    'Hər oyunçuya 7 daş paylanır, qalan 14 daş üzüaşağı bazarda qalır.',
    'İlk raundu ən kiçik cüt daş açır: 1-1, yoxdursa 2-2 … 6-6, sonra 0-0. Sonrakı raundu əvvəlki raundun qalibi başlayır.',
    'Uyğun daş yoxdursa, bazardan istədiyiniz daşı özünüz seçirsiniz; bazar boşdursa, pas deyirsiniz.',
    'Daşlarını birinci bitirən qazanır; uduzan əlində qalan xalları özünə yazır (tək 0-0 = 25). Oyun bağlansa, xalı çox olan uduzur.',
    'İlk yazılış ən azı 13 xal olmalıdır: ondan az xal hələ yazılmır.',
    '101 xala çatan oyunu uduzur.',
  ],
  telefon: [
    'Hər oyunçuya 7 daş paylanır, qalan 14 daş üzüaşağı bazarda qalır.',
    'İlk raundu 0-0 olan başlayır; yoxdursa 6-6, 5-5 və s. Sonrakı raundu əvvəlki raundun qalibi başlayır.',
    'Masaya düşən ilk cüt daş "ev"dir. Evin hər iki yanı bağlandıqdan sonra o, yuxarı və aşağı da açılır: oyun dörd tərəfə gedir.',
    'Gedişdən sonra açıq ucların cəmi 5-ə bölünürsə (5, 10, 15…), həmin cəm xal kimi yazılır. Ucdakı cüt daş iki dəfə sayılır.',
    'Uyğun daş yoxdursa, bazardan istədiyiniz daşı özünüz seçirsiniz; bazar boşdursa, pas deyirsiniz.',
    'Daşlarını birinci bitirən rəqibin əlindəki xalları 5-ə qədər aşağı yuvarlaqlaşdırıb yazır (tək 0-0 = 10). Oyun bağlansa, xalı az olan qazanır.',
    '365 xala birinci çatan qalibdir.',
  ],
};

/** The rules of each set, shown before and during the game. */
export function rulesFor(variant) {
  return h('ol', { class: 'rules-list' }, RULES[variant === 'telefon' ? 'telefon' : '101'].map((t) => h('li', null, t)));
}

export function createDominoBoard({ onMove }) {
  PICTURES.forEach((name) => { new Image().src = `${ART}${name}.webp`; }); // before the first deal
  const opponent = h('div', { class: 'dom-opponent', 'aria-label': 'Rəqibin daşları' });
  const table = h('div', { class: 'dom-table', role: 'list', 'aria-label': 'Masadakı daşlar' });
  const tableWrap = h('div', { class: 'dom-table-wrap', tabindex: '0', 'aria-label': 'Masa' }, table);
  const bazar = h('div', { class: 'dom-bazar', role: 'group', 'aria-label': 'Bazar' });
  const tools = h('div', { class: 'dom-tools' });
  const roundBox = h('div', { class: 'dom-round', hidden: true, role: 'status' });
  const hand = h('div', { class: 'dom-hand', role: 'group', 'aria-label': 'Sizin daşlarınız' });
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
  // What each player saw last ({ round, variant, tiles, hand }): what is new to them stands out.
  let seen = [null, null];
  let shownTiles = new Set();
  let shownHand = new Set();
  let prevKnown = false; // this player has seen the round before
  let lastDealSig = null;
  let lastScoreSig = null;
  let rulesVariant = null;

  /** A player in words: by name when both sit at this device. */
  const who = (seat) => (ctx.names ? ctx.names[seat] : seat === view.you ? 'Siz' : 'Rəqib');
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
  // Laid out like a real table: the line grows both ways from the tile it
  // started with, and a row that reaches the edge turns the corner and comes
  // back one row further out (the left end upwards, the right end downwards),
  // so both open ends always stay in sight. In Telefon the house's left and
  // right arms turn the same way, clear of the up and down arms.
  const GAP = 3;
  let anchor = null;   // the tile the line grew from
  let laid = '';       // width and tile size of the last layout

  const tileLong = () => parseFloat(getComputedStyle(el).getPropertyValue('--dom-long')) || 68;
  function tableWidth() {
    const cs = getComputedStyle(tableWrap);
    return tableWrap.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0);
  }

  /**
   * Boxes for `pieces` set in a row from `at` ({ x: the outer edge so far,
   * y: the row's centre line, dir: ±1 along the row, vdir: ±1 towards the next
   * row, half: half the height of the last piece }). A piece that would cross
   * `bounds` goes across the corner instead, and the next row runs back.
   */
  function snake(pieces, at, bounds, L) {
    const S = L / 2;
    const out = [];
    let { x, y, dir, half } = at;
    let inRow = 0;
    for (const p of pieces) {
      const w = p.double ? S : L;
      const fits = dir > 0 ? x + GAP + w <= bounds[1] : x - GAP - w >= bounds[0];
      if (fits || inRow === 0) {
        const hgt = p.double ? L : S;
        const left = dir > 0 ? x + GAP : x - GAP - w;
        out.push({ p, x: left, y: y - hgt / 2, w, h: hgt, flip: dir < 0 });
        x = dir > 0 ? left + w : left;
        half = hgt / 2;
        inRow++;
      } else {
        const top = at.vdir > 0 ? y + half + GAP : y - half - GAP - L;
        const left = dir > 0 ? x - S : x;
        out.push({ p, x: left, y: top, w: S, h: L, flip: at.vdir < 0 });
        y = at.vdir > 0 ? top + L - S / 2 : top + S / 2;
        x = dir > 0 ? left : left + S;
        dir = -dir;
        half = S / 2;
        inRow = 0;
      }
    }
    return out;
  }

  /** Boxes for a straight Telefon arm going up (vdir -1) or down (+1) from edge y0. */
  function column(pieces, y0, vdir, L) {
    const S = L / 2;
    const out = [];
    let y = y0;
    for (const p of pieces) {
      const w = p.double ? L : S;
      const hgt = p.double ? S : L;
      const top = vdir > 0 ? y + GAP : y - GAP - hgt;
      out.push({ p, x: -w / 2, y: top, w, h: hgt, flip: vdir < 0 });
      y = vdir > 0 ? top + hgt : top;
    }
    return out;
  }

  /** All boxes on the table, in reading order, around the first tile (or the house) at 0,0. */
  function tableBoxes(width, L) {
    const S = L / 2;
    const options = picked ? fits(picked) : [];
    const withEnd = (list, where) => (options.includes(where) ? [...list, { end: where }] : list);
    if (view.house) {
      const { house, arms } = view;
      const arm = (where) => withEnd(arms[where].map((t) => ({ tile: t.tile, near: t.a, far: t.b, double: t.a === t.b })), where);
      const side = L / 2 + GAP;
      return [
        { p: { tile: house.tile, near: house.h, far: house.h, double: true, house: true }, x: -S / 2, y: -L / 2, w: S, h: L, flip: false },
        ...snake(arm('left'), { x: -S / 2, y: 0, dir: -1, vdir: -1, half: L / 2 }, [-width / 2, -side], L),
        ...snake(arm('right'), { x: S / 2, y: 0, dir: 1, vdir: 1, half: L / 2 }, [side, width / 2], L),
        ...column(arm('up'), -L / 2, -1, L),
        ...column(arm('down'), L / 2, 1, L),
      ];
    }
    const chain = view.chain;
    let at = chain.findIndex((x) => x.tile === anchor);
    if (at === -1) {
      // Not seen from the start (a reload): grow from the middle from now on.
      at = Math.floor((chain.length - 1) / 2);
      anchor = chain[at].tile;
    }
    const fwd = (x) => ({ tile: x.tile, near: x.l, far: x.r, double: x.l === x.r });
    const back = (x) => ({ tile: x.tile, near: x.r, far: x.l, double: x.l === x.r });
    const first = fwd(chain[at]);
    const w = first.double ? S : L;
    const hgt = first.double ? L : S;
    const bounds = [-width / 2, width / 2];
    return [
      ...snake(withEnd(chain.slice(0, at).reverse().map(back), 'left'), { x: -w / 2, y: 0, dir: -1, vdir: -1, half: hgt / 2 }, bounds, L).reverse(),
      { p: first, x: -w / 2, y: -hgt / 2, w, h: hgt, flip: false },
      ...snake(withEnd(chain.slice(at + 1).map(fwd), 'right'), { x: w / 2, y: 0, dir: 1, vdir: 1, half: hgt / 2 }, bounds, L),
    ];
  }

  function endButton(where) {
    return h('button', {
      type: 'button', class: ['dom-end', `dom-end-${where}`], title: SIDE_LABEL[where], 'aria-label': SIDE_LABEL[where],
      onClick: () => play(picked, where),
    }, '+');
  }

  function layoutTable(animate) {
    const L = tileLong();
    const measured = tableWidth();
    const width = measured > 0 ? Math.max(measured, 3 * L) : 640;
    laid = measured > 0 ? `${Math.round(measured)}:${L}` : '';
    const boxes = tableBoxes(width, L);
    const minX = Math.min(...boxes.map((b) => b.x));
    const minY = Math.min(...boxes.map((b) => b.y));
    const layer = h('div', { class: 'dom-layout' }, boxes.map((b) => {
      let node;
      if (b.p.end) node = endButton(b.p.end);
      else {
        // Each tile shows the number it shares with its neighbour on that side.
        const [a, c] = b.flip ? [b.p.far, b.p.near] : [b.p.near, b.p.far];
        node = h('div', {
          class: ['dom-link', b.p.house && 'is-house', animate && prevKnown && !shownTiles.has(b.p.tile) && 'is-new'],
          role: 'listitem', 'aria-label': b.p.house ? `Ev: ${b.p.tile}` : b.p.tile,
        }, dominoTile(a, c, { vertical: b.h > b.w }));
      }
      Object.assign(node.style, { left: `${b.x - minX}px`, top: `${b.y - minY}px`, width: `${b.w}px`, height: `${b.h}px` });
      return node;
    }));
    layer.style.width = `${Math.max(...boxes.map((b) => b.x + b.w)) - minX}px`;
    layer.style.height = `${Math.max(...boxes.map((b) => b.y + b.h)) - minY}px`;
    return layer;
  }

  function paintTable(animate) {
    const empty = !view.chain.length && !view.house;
    if (empty) anchor = null;
    table.replaceChildren(empty
      ? h('p', { class: 'dom-empty' }, view.lead && myTurn() ? `Oyunu ${view.lead} ilə siz açırsınız.` : myTurn() ? 'İlk daşı siz qoyursunuz.' : 'Masa boşdur.')
      : layoutTable(animate));
  }

  // A new width (a turned phone, a resized window) lays the table out again.
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => {
      if (!view || (!view.chain.length && !view.house)) return;
      if (laid === `${Math.round(tableWidth())}:${tileLong()}`) return;
      paintTable(false);
    }).observe(tableWrap);
  }

  function tableTiles() {
    const all = view.chain.map((x) => x.tile);
    if (view.house) {
      all.push(view.house.tile);
      for (const k of ['left', 'right', 'up', 'down']) for (const t of view.arms[k]) all.push(t.tile);
    }
    return all;
  }

  /** The table wraps to fit; only on a very narrow screen can it overflow. Then keep the newest tile in view. */
  function centerTable() {
    const focus = table.querySelector('.is-new') || table.querySelector('.is-house');
    if (!focus || (tableWrap.scrollWidth <= tableWrap.clientWidth && tableWrap.scrollHeight <= tableWrap.clientHeight)) return;
    const frame = tableWrap.getBoundingClientRect();
    const box = focus.getBoundingClientRect();
    tableWrap.scrollLeft += box.left + box.width / 2 - (frame.left + frame.width / 2);
    tableWrap.scrollTop += box.top + box.height / 2 - (frame.top + frame.height / 2);
  }

  // ---------- painting ----------
  function paint() {
    opponent.replaceChildren(
      ...Array.from({ length: view.opponentCount }, () => h('span', { class: 'dom-back' }, dominoTile(0, 0, { vertical: true, back: true }))),
      h('span', { class: 'dom-count' }, `${who(1 - view.you)}: ${view.opponentCount} daş`));

    paintTable(true);

    // The bazar: face down; when you must draw, you choose the tile.
    const drawNow = mustDraw();
    bazar.classList.toggle('is-open', drawNow);
    bazar.replaceChildren(
      h('span', { class: 'dom-bazar-label' }, `Bazar: ${view.boneyardCount}`),
      h('div', { class: 'dom-bazar-tiles' }, Array.from({ length: view.boneyardCount }, (_, k) => (drawNow
        ? h('button', {
          type: 'button', class: 'dom-yard-tile is-pickable', 'aria-label': `Bazardan ${k + 1}-ci daşı götür`,
          onClick: () => onMove({ type: 'draw', index: k }),
        }, dominoTile(0, 0, { vertical: true, back: true }))
        : h('span', { class: 'dom-yard-tile', 'aria-hidden': 'true' }, dominoTile(0, 0, { vertical: true, back: true }))))));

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
      }, dominoTile(a, b, { vertical: true }));
    }));

    const mustPass = mine && !canPlay() && view.boneyardCount === 0;
    tools.replaceChildren(...[
      mustPass ? h('button', { type: 'button', class: 'btn btn-primary btn-small', onClick: () => onMove({ type: 'pass' }) }, 'Pas') : null,
      picked ? h('button', { type: 'button', class: 'btn btn-quiet btn-small', onClick: () => { picked = null; paint(); } }, 'Seçimi ləğv et') : null,
    ].filter(Boolean));

    paintRound();
    hint.textContent = !mine ? ''
      : picked ? 'Daşı hansı uca qoyacağınızı seçin: yaşıl “+” yerlərindən birinə toxunun.'
        : view.lead ? `Oyunu ${view.lead} ilə açın.`
          : canPlay() ? 'Uyğun daşlardan birini seçin.'
            : view.boneyardCount ? 'Uyğun daş yoxdur: bazardan istədiyiniz daşı seçin.'
              : 'Uyğun daş yoxdur və bazar boşdur: pas deyin.';
    paintScores();
  }

  function paintRound() {
    const rr = view.roundResult;
    roundBox.hidden = !rr;
    if (!rr) return;
    const you = view.you;
    let title;
    let text;
    if (ctx.names && rr.winner !== null) {
      const won = who(rr.winner);
      const lost = who(1 - rr.winner);
      if (rr.reason === 'target') {
        title = `${won} ${view.target} xala çatdı`;
        text = '';
      } else if (view.variant === 'telefon') {
        title = `${won} raundu qazandı: +${rr.points}`;
        text = `${won} ${rr.reason === 'blocked' ? 'oyun bağlananda az xalla qaldı' : 'daşlarını bitirdi'}. Əldə qalan ${rr.raw} xal ${rr.points} kimi yazıldı.`;
      } else {
        title = `${won} raundu qazandı`;
        text = rr.points === 0 && rr.raw > 0
          ? `${lost}: əldə ${rr.raw} xal qaldı, amma ilk yazılış ən azı 13 olmalıdır: yazılmadı.`
          : `${lost}: ${rr.points} xal yazıldı.`;
      }
    } else if (rr.reason === 'target') {
      title = rr.winner === you ? `${view.target} xala çatdınız!` : `Rəqib ${view.target} xala çatdı`;
      text = '';
    } else if (view.variant === 'telefon') {
      title = rr.winner === null ? 'Heç-heçə: xal yazılmadı' : rr.winner === you ? `Raundu qazandınız: +${rr.points}` : `Rəqib raundu qazandı: +${rr.points}`;
      text = rr.winner === null ? 'Oyun bağlandı və xallar bərabərdir.'
        : `${rr.winner === you
          ? (rr.reason === 'blocked' ? 'Siz oyun bağlananda az xalla qaldınız' : 'Siz daşlarınızı bitirdiniz')
          : (rr.reason === 'blocked' ? 'Rəqib oyun bağlananda az xalla qaldı' : 'Rəqib daşlarını bitirdi')}. Əldə qalan ${rr.raw} xal ${rr.points} kimi yazıldı.`;
    } else {
      const loserYou = rr.loser === you;
      title = rr.winner === null ? 'Heç-heçə: xal yazılmadı' : rr.winner === you ? 'Raundu qazandınız' : 'Rəqib raundu qazandı';
      text = rr.winner === null ? 'Oyun bağlandı və xallar bərabərdir.'
        : rr.points === 0 && rr.raw > 0
          ? `${loserYou ? 'Sizin əlinizdə' : 'Rəqibin əlində'} ${rr.raw} xal qaldı, amma ilk yazılış ən azı 13 olmalıdır: yazılmadı.`
          : `${loserYou ? 'Sizə' : 'Rəqibə'} ${rr.points} xal yazıldı.`;
    }
    roundBox.replaceChildren(...[
      h('p', { class: 'dom-round-title' }, title),
      text ? h('p', null, text) : null,
      h('div', { class: 'dom-reveal' },
        h('span', { class: 'dom-reveal-label' }, ctx.names ? `${who(1 - you)}, qalan daşlar:` : 'Rəqibin daşları:'),
        rr.hands[1 - you].length
          ? rr.hands[1 - you].map((t) => h('span', { class: 'dom-mini' }, dominoTile(...split(t))))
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
      ...(ctx.names ? [0, 1] : [view.you, 1 - view.you]).map((p) => h('div', null, h('dt', null, who(p)), h('dd', null, `${view.scores[p]} / ${view.target}`))),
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
      `${who(ls.player)}: +${ls.points}`);
    el.appendChild(pop);
    setTimeout(() => pop.remove(), 1900);
  }

  /** Shuffle the 28 tiles face down in the middle, then deal them out. */
  function shuffleAndDeal() {
    if (!motionOK()) return null;
    const box = el.getBoundingClientRect();
    if (!box.width) return null;
    const layer = h('div', { class: 'dom-shuffle', 'aria-hidden': 'true' });
    const tiles = Array.from({ length: 28 }, () => h('span', { class: 'dom-shuffle-tile' }, dominoTile(0, 0, { vertical: true, back: true })));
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
      const sameRound = (x) => Boolean(x) && x.round === v.round && x.variant === v.variant;
      if (!sameRound(view)) anchor = null;
      const known = sameRound(seen[v.you]) ? seen[v.you] : { tiles: [], hand: [] };
      prevKnown = known === seen[v.you];
      shownTiles = new Set(known.tiles);
      shownHand = new Set(known.hand);
      view = v;
      ctx = c;
      picked = null;
      seen[v.you] = { round: v.round, variant: v.variant, tiles: tableTiles(), hand: v.hand.slice() };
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
    describeOpen: () => 'Raund bitdi. Növbəti raundu başlat.',
    /** Another game is about to be shown. */
    reset() {
      view = null;
      seen = [null, null];
    },
  };
}
