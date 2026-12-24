// VAZEDGAME — Dəniz döyüşü board. First you hide your fleet: drag the ships from
// the dock (or tap a ship, then a square), tap a placed ship to turn it. Then
// two seas lie side by side: the opponent's, where a tap fires, and your own,
// where the opponent's shots land. Shots drop one after another; whatever fell
// while a player was not looking is shown to them when they are back.
// The sea, the ships and the pegs are pictures (img/deniz/, drawn by
// scripts/art3d/scenes/sea.mjs); the ships come lying and standing, because the
// light must not turn with them.
import { h } from '../../lib/dom.js';
import { SIZE, FLEET, around, cellsOf, closedCells, fits, randomFleet } from '../../engines/sea.js';

const ART = '/img/deniz/';
const PICTURES = ['lovhe', 'bos', 'vurdu', ...[1, 2, 3, 4].flatMap((n) => [`gemi-${n}`, `gemi-${n}-dik`])];
const SHIP_PAD = 0.25; // room for the shadow round a ship's picture, in squares
const LETTERS = 'ABCDEFGHIJ';
const SHIP_NAMES = { 4: 'Linkor', 3: 'Kreyser', 2: 'Esmines', 1: 'Kater' };
const STEPS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
const cellName = (cell) => `${LETTERS[cell % SIZE]}${Math.floor(cell / SIZE) + 1}`;
const at = (cell) => ({ r: Math.floor(cell / SIZE), c: cell % SIZE });
const percent = (squares) => `${squares * (100 / SIZE)}%`;
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const motionOK = () => typeof Element.prototype.animate === 'function'
  && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const RULES = [
  'Hər oyunçunun 10 × 10 xanalıq dənizi və on gəmisi var: bir linkor (4 xana), iki kreyser (3 xana), üç esmines (2 xana), dörd kater (1 xana).',
  'Əvvəlcə hər kəs gəmilərini öz dənizində gizlədir. Gəmilər düz durur, uzununa və ya eninə; bir-birinə nə yanla, nə də küncdən toxuna bilər.',
  'Kimin birinci atəş açacağını püşk həll edir. Növbəniz gələndə rəqibin dənizində bir xana seçirsiniz.',
  'Dəysə (qırmızı işarə), yenə atırsınız. Boş çıxsa (ağ işarə), növbə rəqibə keçir.',
  'Gəminin bütün xanaları vurulanda o batır. Ətrafındakı xanalar mütləq boşdur, ona görə özü nöqtə ilə işarələnir və ora atmaq lazım deyil.',
  'Rəqibin bütün gəmilərini birinci batıran qalibdir.',
  'Düzmək üçün: gəmini sürükləyin, ya da gəmini, sonra xananı seçin. Çevirmək üçün qoyduğunuz gəmiyə toxunun. Klaviaturada ox düymələri, Enter, R (çevir) və Delete (geri götür) işləyir.',
];

/** The rules shown on the game page. */
export function rulesFor() {
  return h('ol', { class: 'rules-list' }, RULES.map((t) => h('li', null, t)));
}

const shipFile = ({ len, v }) => `${ART}gemi-${len}${v ? '-dik' : ''}.webp`;

function shipArt(ship, state = '') {
  const img = h('img', { class: ['sea-ship', state], src: shipFile(ship), alt: '', draggable: 'false' });
  Object.assign(img.style, {
    left: percent(ship.c - SHIP_PAD), top: percent(ship.r - SHIP_PAD),
    width: percent((ship.v ? 1 : ship.len) + 2 * SHIP_PAD), height: percent((ship.v ? ship.len : 1) + 2 * SHIP_PAD),
  });
  return img;
}

/** One sea: the framed water with its ships, the hundred squares, and a layer for what flies over them. */
function createField(kind, label, onPress) {
  const ships = h('div', { class: 'sea-ships', 'aria-hidden': 'true' });
  const cells = Array.from({ length: SIZE * SIZE }, (_, cell) => h('button', {
    type: 'button', role: 'gridcell', tabindex: '-1', class: 'sea-cell', dataset: { cell: String(cell) }, onClick: () => onPress(cell),
  }));
  const grid = h('div', { class: 'sea-grid', role: 'grid', 'aria-label': label },
    Array.from({ length: SIZE }, (_, r) => h('div', { class: 'sea-row', role: 'row' }, cells.slice(r * SIZE, (r + 1) * SIZE))));
  const fx = h('div', { class: 'sea-fx', 'aria-hidden': 'true' });
  const caption = h('p', { class: 'sea-caption' }, label);
  const letters = (text, cls) => h('div', { class: ['sea-coords', cls], 'aria-hidden': 'true' }, text.map((t) => h('span', null, t)));
  const el = h('div', { class: ['sea-field', `is-${kind}`] }, caption,
    h('div', { class: 'sea-frame' },
      letters([...LETTERS], 'is-top'), letters(Array.from({ length: SIZE }, (_, r) => String(r + 1)), 'is-left'),
      h('div', { class: 'sea-water' }, ships, grid, fx)));
  const drawn = new Map(); // ships on the water now

  const field = {
    el, grid, cells, fx, caption,
    focus: 0, // the square the keyboard is on
    setShips(list) {
      const want = new Map(list.map((x) => [`${x.ship.r}:${x.ship.c}:${x.ship.len}:${x.ship.v}:${x.state}`, x]));
      for (const [key, node] of drawn) {
        if (want.has(key)) continue;
        node.remove();
        drawn.delete(key);
      }
      for (const [key, x] of want) {
        if (drawn.has(key)) continue;
        const node = shipArt(x.ship, x.state);
        drawn.set(key, node);
        ships.append(node);
      }
    },
    /** Puts `classes` (name → test of a square) and a spoken label on every square. */
    mark(classes, describe) {
      cells.forEach((btn, cell) => {
        for (const [name, test] of Object.entries(classes)) btn.classList.toggle(name, Boolean(test(cell)));
        btn.setAttribute('aria-label', `${cellName(cell)}, ${describe(cell)}`);
        btn.tabIndex = cell === field.focus ? 0 : -1;
      });
    },
    moveFocus(cell) {
      cells[field.focus].tabIndex = -1;
      field.focus = cell;
      cells[cell].tabIndex = 0;
      cells[cell].focus();
    },
  };
  grid.addEventListener('focusin', (e) => {
    const btn = e.target.closest('.sea-cell');
    if (!btn) return;
    cells[field.focus].tabIndex = -1;
    field.focus = Number(btn.dataset.cell);
    btn.tabIndex = 0;
  });
  grid.addEventListener('keydown', (e) => {
    const step = STEPS[e.key];
    if (!step) return;
    e.preventDefault();
    const { r, c } = at(field.focus);
    const [y, x] = [r + step[0], c + step[1]];
    if (y >= 0 && y < SIZE && x >= 0 && x < SIZE) field.moveFocus(y * SIZE + x);
  });
  return field;
}

export function createSeaBoard({ onMove }) {
  // Loaded while the player is still choosing a mode.
  PICTURES.forEach((name) => { new Image().src = `${ART}${name}.webp`; });

  const target = createField('target', 'Rəqibin dənizi', (cell) => shoot(cell));
  const own = createField('own', 'Sizin dəniziniz', (cell) => pressOwn(cell));
  // Made once: a button that is being dragged from must stay in the page, or a finger loses it.
  const dockBtns = FLEET.map((len, i) => h('button', {
    type: 'button', class: ['sea-dock-ship', `is-${len}`], onClick: () => pickShip(i),
    onPointerdown: (e) => {
      const box = e.currentTarget.getBoundingClientRect();
      const along = Math.floor(((e.clientX - box.left) / Math.max(1, box.width)) * len);
      grabShip(e, i, Math.max(0, Math.min(len - 1, along)));
    },
  }, h('img', { src: shipFile({ len, v: false }), alt: '', draggable: 'false' })));
  const dockShips = h('div', { class: 'sea-dock-ships', role: 'group', 'aria-label': 'Düzülməmiş gəmilər' }, dockBtns);
  const tool = (text, onClick) => h('button', { type: 'button', class: 'btn btn-ghost btn-small', onClick }, text);
  const turnBtn = tool('Çevir', () => turnPicked());
  const randomBtn = tool('Təsadüfi düz', () => { draft = randomFleet(); picked = null; note = ''; paint(); });
  const clearBtn = tool('Təmizlə', () => { clearDraft(); paint(); });
  const readyBtn = h('button', { type: 'button', class: 'btn btn-primary sea-ready', onClick: () => submitFleet() }, 'Döyüşə başla');
  const dock = h('div', { class: 'sea-dock' }, h('p', { class: 'sea-caption' }, 'Gəmiləriniz'), dockShips,
    h('div', { class: 'sea-tools' }, randomBtn, turnBtn, clearBtn), readyBtn);
  const hint = h('p', { class: 'sea-hint', 'aria-live': 'polite' });
  const el = h('div', { class: 'sea-board' }, target.el, own.el, dock, hint);

  const roster = h('div', { class: 'sea-rosters' });
  const facts = h('dl', { class: 'facts facts-compact' });
  const score = h('div', { class: 'side-block' }, h('h3', null, 'Donanmalar'), roster, facts);
  const side = h('section', { class: 'side-block', 'aria-label': 'Oyunun gedişi' }, score,
    h('details', { class: 'rules' }, h('summary', null, 'Qaydalar'), rulesFor()));

  let view = null;
  let ctx = { you: 0, canMove: false };
  let sent = false;            // a move is on its way
  // hiding the fleet
  let draft = [];              // by place in FLEET: the ship put down, or null
  let draftOf = null;          // whose
  let picked = null;           // { i, v }: the ship from the dock that goes down next, and how
  let hover = null;            // the square under the mouse
  let drag = null;
  let skipClick = false;       // the click that ends a drag is not a tap
  let note = '';               // why the last try did not work
  // shooting
  let seen = [null, null];     // how many shots each player has watched: { fired, taken }
  let shown = { fired: 0, taken: 0 };
  let fresh = null;            // the shot landing right now: { where, cell }
  let playing = null;          // token of the shots being shown
  let aimed = null;            // the square chosen for the next shot

  clearDraft();

  // ---------- hiding the fleet ----------
  const placing = () => Boolean(view) && view.phase === 'place' && !view.ready[view.you] && (ctx.canMove || ctx.canRound) && !sent;
  const others = (i) => draft.filter((ship, k) => ship && k !== i);
  const shipOn = (cell) => draft.findIndex((ship) => ship && cellsOf(ship).includes(cell));
  const nextShip = () => { const i = draft.indexOf(null); return i === -1 ? null : { i, v: picked ? picked.v : false }; };

  function clearDraft() {
    draft = FLEET.map(() => null);
    picked = { i: 0, v: false };
    note = '';
  }

  /** The ship of `len` squares whose square number `grab` lies on `cell`, moved inside the sea when it sticks out. */
  function spotFor(cell, len, v, grab = 0) {
    const { r, c } = at(cell);
    const last = SIZE - len;
    return v ? { r: Math.max(0, Math.min(last, r - grab)), c, len, v } : { r, c: Math.max(0, Math.min(last, c - grab)), len, v };
  }

  function pickShip(i) {
    if (skipClick || !placing() || draft[i]) return;
    picked = { i, v: picked ? picked.v : false };
    note = '';
    paint();
  }

  function pressOwn(cell) {
    if (skipClick || !placing()) return;
    note = '';
    const on = shipOn(cell);
    if (on !== -1) turnShip(on, cell);
    else if (picked) {
      const spot = spotFor(cell, FLEET[picked.i], picked.v);
      if (fits(others(picked.i), spot)) {
        draft[picked.i] = spot;
        picked = nextShip();
      } else note = 'Bura olmaz: gəmilər bir-birinə toxunmamalıdır.';
    }
    paint();
  }

  /** Turns a placed ship about the square touched, or as near to it as there is room. */
  function turnShip(i, cell) {
    const ship = draft[i];
    if (ship.len === 1) return;
    const grab = cellsOf(ship).indexOf(cell);
    const { r, c } = at(cell);
    const goal = ship.v ? { r, c: c - grab } : { r: r - grab, c };
    let best = null;
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const off = Math.abs(y - goal.r) + Math.abs(x - goal.c);
        const spot = { r: y, c: x, len: ship.len, v: !ship.v };
        if (off <= 3 && (!best || off < best.off) && fits(others(i), spot)) best = { off, spot };
      }
    }
    if (best) draft[i] = best.spot;
    else note = 'Burada çevirməyə yer yoxdur: gəmini əvvəl başqa yerə sürükləyin.';
  }

  function turnPicked() {
    if (!placing() || !picked) return;
    picked.v = !picked.v;
    paint();
  }

  own.grid.addEventListener('keydown', (e) => {
    if (!placing()) return;
    const on = shipOn(own.focus);
    if (e.key === 'r' || e.key === 'R') {
      note = '';
      if (on !== -1) turnShip(on, own.focus);
      else if (picked) picked.v = !picked.v;
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && on !== -1) {
      draft[on] = null;
      picked = { i: on, v: false };
    } else if (!STEPS[e.key]) return;
    if (!STEPS[e.key]) e.preventDefault();
    hover = own.focus;
    paint();
  });
  own.grid.addEventListener('pointerover', (e) => {
    const cell = e.pointerType === 'mouse' && e.target.closest('.sea-cell');
    if (!cell || !placing() || drag) return;
    hover = Number(cell.dataset.cell);
    paintPreview();
  });
  own.grid.addEventListener('pointerleave', () => { hover = null; if (placing() && !drag) paintPreview(); });

  // Dragging: a ship in the dock or on the water follows the pointer; over the sea it snaps to the squares.
  own.grid.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('.sea-cell');
    const i = btn && placing() ? shipOn(Number(btn.dataset.cell)) : -1;
    if (i !== -1) grabShip(e, i, cellsOf(draft[i]).indexOf(Number(btn.dataset.cell)));
  });

  function grabShip(e, i, grab) {
    if (drag || e.button > 0 || !placing() ) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, i, grab, home: draft[i], v: draft[i] ? draft[i].v : Boolean(picked && picked.v), spot: null, moved: false, ghost: null };
    window.addEventListener('pointermove', dragTo);
    window.addEventListener('pointerup', drop);
    window.addEventListener('pointercancel', drop);
  }

  function dragTo(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.moved = true;
      draft[drag.i] = null;
      note = '';
      const px = own.grid.getBoundingClientRect().width / SIZE;
      const len = FLEET[drag.i];
      const [w, hgt] = [((drag.v ? 1 : len) + 2 * SHIP_PAD) * px, ((drag.v ? len : 1) + 2 * SHIP_PAD) * px];
      drag.offset = [(drag.v ? 0.5 : drag.grab + 0.5) * px + SHIP_PAD * px, (drag.v ? drag.grab + 0.5 : 0.5) * px + SHIP_PAD * px];
      drag.ghost = h('img', { class: 'sea-drag', src: shipFile({ len, v: drag.v }), alt: '' });
      Object.assign(drag.ghost.style, { width: `${w}px`, height: `${hgt}px` });
      document.body.append(drag.ghost); // outside the tilted table, so that it stays under the finger
      el.classList.add('is-dragging');
      paint();
    }
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const btn = under && own.grid.contains(under) ? under.closest('.sea-cell') : null;
    drag.spot = btn ? spotFor(Number(btn.dataset.cell), FLEET[drag.i], drag.v, drag.grab) : null;
    drag.ghost.style.transform = `translate(${e.clientX - drag.offset[0]}px, ${e.clientY - drag.offset[1]}px)`;
    drag.ghost.hidden = Boolean(drag.spot);
    paintPreview();
  }

  function drop(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const { moved, spot, i, home } = drag;
    endDrag();
    if (!moved) return; // a tap: the click does the rest
    skipClick = true;
    setTimeout(() => { skipClick = false; }, 0);
    if (!placing()) return;
    if (spot && fits(others(i), spot)) draft[i] = spot;
    else {
      // Off the sea it goes back to the dock; where it does not fit, back to where it was.
      draft[i] = spot || e.type === 'pointercancel' ? home : null;
      if (spot) note = 'Bura olmaz: gəmilər bir-birinə toxunmamalıdır.';
    }
    picked = draft[i] ? nextShip() : { i, v: false };
    paint();
  }

  function endDrag() {
    window.removeEventListener('pointermove', dragTo);
    window.removeEventListener('pointerup', drop);
    window.removeEventListener('pointercancel', drop);
    if (drag && drag.ghost) drag.ghost.remove();
    drag = null;
    el.classList.remove('is-dragging');
  }

  function submitFleet() {
    if (!placing() || draft.includes(null)) return;
    dispatch({ type: 'place', ships: draft.map((ship) => ({ ...ship })) });
  }

  /** Sends a move; if nothing comes of it (say a request was already in flight), lets the player try again. */
  function dispatch(move) {
    const v0 = view;
    sent = true;
    setTimeout(() => {
      if (view !== v0 || !sent) return;
      sent = false;
      aimed = null;
      paint();
    }, 8000);
    paint();
    onMove(move);
  }

  // ---------- shooting ----------
  const myShot = () => Boolean(view) && view.phase === 'fire' && ctx.canMove && view.turn === view.you && !sent;

  function shoot(cell) {
    if (!myShot() || closedCells(view.fired).has(cell)) return;
    aimed = cell;
    if (playing) paint(); // fired as soon as the last shot has landed
    else dispatch({ type: 'fire', cell });
  }

  /** What the first `n` shots of a report had shown. */
  function firstShots({ shots, sunk }, n) {
    if (n >= shots.length) return { shots, sunk };
    const some = shots.slice(0, n);
    const cells = new Set(some.map((x) => x.cell));
    return { shots: some, sunk: sunk.filter((ship) => cellsOf(ship).every((cell) => cells.has(cell))) };
  }

  /** A shell drops onto the square. */
  function fall(field, cell, duration) {
    const { r, c } = at(cell);
    const shell = h('span', { class: 'sea-shell' });
    Object.assign(shell.style, { left: percent(c + 0.5), top: percent(r + 0.5) });
    field.fx.append(shell);
    return shell.animate([
      { transform: 'translate(-50%, -50%) translate(-220%, -620%) scale(2.6)', opacity: 0 },
      { opacity: 1, offset: 0.3 },
      { transform: 'translate(-50%, -50%) scale(0.8)', opacity: 1 },
    ], { duration, easing: 'cubic-bezier(0.55, 0.05, 0.9, 0.6)' }).finished.catch(() => {}).then(() => shell.remove());
  }

  /** Water leaps up round a miss, fire out of a hit. */
  function burst(field, cell, hit) {
    const { r, c } = at(cell);
    const node = h('span', { class: hit ? 'sea-fire' : 'sea-splash' });
    Object.assign(node.style, { left: percent(c + 0.5), top: percent(r + 0.5) });
    field.fx.append(node);
    node.animate([
      { transform: 'translate(-50%, -50%) scale(0.3)', opacity: 1 },
      { transform: `translate(-50%, -50%) scale(${hit ? 1.5 : 1.25})`, opacity: 0 },
    ], { duration: hit ? 620 : 520, easing: 'cubic-bezier(0.1, 0.6, 0.3, 1)' }).finished.catch(() => {}).then(() => node.remove());
  }

  /** Shows new shots one after another; resolves when the last has landed. */
  async function playShots(news) {
    const token = {};
    playing = token;
    const pace = news.length > 3 ? 0.65 : 1;
    paint();
    for (const { where, cell, hit } of news) {
      const field = where === 'fired' ? target : own;
      await fall(field, cell, 380 * pace);
      if (playing !== token) return;
      shown[where] += 1;
      fresh = { where, cell };
      paint();
      burst(field, cell, hit);
      await wait((hit ? 420 : 320) * pace);
      if (playing !== token) return;
    }
    playing = null;
    fresh = null;
    paint();
    if (aimed === null) return;
    const cell = aimed;
    aimed = null;
    shoot(cell);
  }

  // ---------- painting ----------
  /** Where the ship in hand would go, while hiding the fleet. */
  function paintPreview() {
    own.fx.replaceChildren();
    const hand = drag && drag.moved ? { i: drag.i, spot: drag.spot }
      : picked && hover !== null && shipOn(hover) === -1 && !drag ? { i: picked.i, spot: spotFor(hover, FLEET[picked.i], picked.v) } : null;
    if (!hand || !hand.spot) return;
    const { r, c, len, v } = hand.spot;
    const slot = h('span', { class: ['sea-slot', !fits(others(hand.i), hand.spot) && 'is-bad'] });
    Object.assign(slot.style, { left: percent(c), top: percent(r), width: percent(v ? 1 : len), height: percent(v ? len : 1) });
    own.fx.append(shipArt(hand.spot, 'is-ghost'), slot);
  }

  function paintPlacing() {
    own.setShips(draft.filter(Boolean).map((ship) => ({ ship, state: '' })));
    const near = new Set(draft.filter(Boolean).flatMap(around));
    own.mark({
      'is-ship': (cell) => shipOn(cell) !== -1, 'is-closed': (cell) => near.has(cell),
      'is-miss': () => false, 'is-hit': () => false, 'is-fresh': () => false, 'is-last': () => false, 'is-aimed': () => false, 'is-open': () => false,
    }, (cell) => {
      const i = shipOn(cell);
      return i !== -1 ? `${SHIP_NAMES[draft[i].len]}, çevirmək üçün seçin` : near.has(cell) ? 'gəmiyə bitişikdir' : 'boş';
    });
    dockBtns.forEach((btn, i) => {
      const down = Boolean(draft[i]) || Boolean(drag && drag.moved && drag.i === i);
      const chosen = !down && Boolean(picked) && picked.i === i;
      btn.classList.toggle('is-down', down);
      btn.classList.toggle('is-picked', chosen);
      btn.tabIndex = down ? -1 : 0;
      btn.setAttribute('aria-disabled', String(down));
      btn.setAttribute('aria-pressed', String(chosen));
      btn.setAttribute('aria-label', `${SHIP_NAMES[FLEET[i]]}, ${FLEET[i]} xana${down ? ', qoyulub' : ''}`);
    });
    const left = draft.filter((ship) => !ship).length;
    turnBtn.disabled = !picked;
    clearBtn.disabled = left === FLEET.length;
    readyBtn.disabled = left > 0 || sent;
    readyBtn.classList.toggle('is-ready', left === 0);
    hint.textContent = note || (left === 0 ? 'Donanma yerindədir. Gəmini sürükləyib yerini dəyişə, toxunub çevirə bilərsiniz.'
      : picked ? `${SHIP_NAMES[FLEET[picked.i]]} (${FLEET[picked.i]} xana): dənizə sürükləyin və ya xananı seçin. Qalan gəmi: ${left}.`
        : `Qalan gəmi: ${left}.`);
    paintPreview();
  }

  /** A sea that has been shot at: its pegs, the ships that may be seen, the closed squares. */
  function paintShots(field, where, ships) {
    const rep = firstShots(view[where], shown[where]);
    const shots = new Map(rep.shots.map((x) => [x.cell, x.hit]));
    const sunk = new Set(rep.sunk.flatMap(cellsOf));
    const closed = closedCells(rep);
    const run = view.run && (view.run.player === view.you) === (where === 'fired') ? new Set(view.run.cells) : new Set();
    const full = new Set(ships.flatMap(cellsOf));
    const open = where === 'fired' && (myShot() || (playing && ctx.canMove && view.turn === view.you));
    const same = (a, b) => a.r === b.r && a.c === b.c;
    field.setShips([
      ...ships.map((ship) => ({ ship, state: rep.sunk.some((x) => same(x, ship)) ? 'is-sunk' : where === 'fired' ? 'is-revealed' : '' })),
      ...rep.sunk.filter((ship) => !ships.some((x) => same(x, ship))).map((ship) => ({ ship, state: 'is-sunk' })),
    ]);
    field.mark({
      'is-ship': () => false,
      'is-miss': (cell) => shots.get(cell) === false,
      'is-hit': (cell) => shots.get(cell) === true,
      'is-closed': (cell) => closed.has(cell) && !shots.has(cell),
      'is-last': (cell) => run.has(cell) && shots.has(cell),
      'is-fresh': (cell) => Boolean(fresh) && fresh.where === where && fresh.cell === cell,
      'is-aimed': (cell) => where === 'fired' && aimed === cell && !shots.has(cell),
      'is-open': (cell) => open && !closed.has(cell),
    }, (cell) => (shots.has(cell) ? (sunk.has(cell) ? 'batıb' : shots.get(cell) ? 'dəyib' : 'boş çıxıb')
      : full.has(cell) ? 'gəmi' : closed.has(cell) ? 'boşdur' : where === 'fired' ? 'atılmayıb' : 'dəniz'));
    return rep;
  }

  /** The last shots in words. */
  function lastShots() {
    const { run, you } = view;
    if (view.phase === 'over' || playing) return '';
    if (!run) return view.turn === you ? 'Püşk sizə düşdü: birinci siz atırsınız.' : 'Püşk rəqibə düşdü: birinci o atır.';
    const mine = run.player === you;
    const rep = mine ? view.fired : view.taken;
    const hit = new Map(rep.shots.map((x) => [x.cell, x.hit]));
    const last = run.cells[run.cells.length - 1];
    const down = rep.sunk.find((ship) => cellsOf(ship).includes(last));
    if (mine) {
      if (!hit.get(last)) return `${cellName(last)}: boş. Növbə rəqibə keçir.`;
      return `${cellName(last)}: ${down ? `${SHIP_NAMES[down.len].toLowerCase()} batdı` : 'dəydi'}! Yenə atın.`;
    }
    const hits = run.cells.filter((cell) => hit.get(cell)).map(cellName).join(', ');
    if (hit.get(last)) return `Rəqib vurdu (${hits}) və yenə atır.`;
    return `Rəqib ${hits ? `vurdu (${hits}), sonra ` : ''}${cellName(last)} xanasına atdı: boş. Növbə sizindir.`;
  }

  function paintSide(fired, taken) {
    const { you } = view;
    const fleet = (title, sunk) => {
      const down = sunk.map((ship) => ship.len);
      const icons = FLEET.map((len) => {
        const k = down.indexOf(len);
        if (k !== -1) down.splice(k, 1);
        return h('img', { class: [`is-${len}`, k !== -1 && 'is-sunk'], src: shipFile({ len, v: false }), alt: '' });
      });
      return h('div', { class: 'sea-roster' }, h('p', null, title, h('span', null, `${FLEET.length - sunk.length} qalıb`)), h('div', { class: 'sea-roster-ships', 'aria-hidden': 'true' }, icons));
    };
    roster.replaceChildren(fleet(ctx.names ? ctx.names[1 - you] : 'Rəqib', fired.sunk), fleet(ctx.names ? ctx.names[you] : 'Siz', taken.sunk));
    const hits = fired.shots.filter((x) => x.hit).length;
    facts.hidden = fired.shots.length === 0;
    facts.replaceChildren(
      h('div', null, h('dt', null, 'Atəşiniz'), h('dd', null, String(fired.shots.length))),
      h('div', null, h('dt', null, 'Dəqiqlik'), h('dd', null, `${fired.shots.length ? Math.round((hits / fired.shots.length) * 100) : 0}%`)));
  }

  function paint() {
    const { you, phase } = view;
    const place = phase === 'place';
    const hiding = place && !view.ready[you];
    el.classList.toggle('is-placing', hiding);
    el.classList.toggle('is-waiting', place && !hiding);
    target.el.hidden = place;
    dock.hidden = !hiding;
    target.el.classList.toggle('is-active', myShot() || (Boolean(playing) && ctx.canMove && view.turn === you));
    target.caption.textContent = ctx.names ? `Rəqibin dənizi: ${ctx.names[1 - you]}` : 'Rəqibin dənizi';
    if (hiding) paintPlacing();
    else {
      own.fx.querySelectorAll('.sea-slot, .sea-ship').forEach((node) => node.remove());
      const fired = paintShots(target, 'fired', view.enemy && !playing ? view.enemy : []);
      const taken = paintShots(own, 'taken', view.fleet || []);
      hint.textContent = place ? 'Gəmiləriniz gizləndi. Rəqib öz gəmilərini düzür.' : lastShots();
      paintSide(fired, taken);
    }
    score.hidden = place;
  }

  /** Another game: nothing of the last one stays. */
  function reset() {
    view = null;
    playing = null;
    seen = [null, null];
    draftOf = null;
    clearDraft();
  }

  return {
    el,
    side,
    render(v, c) {
      if (view && v.phase === 'place' && view.phase !== 'place') reset(); // a rematch in the same room
      if (draftOf !== v.you) {
        clearDraft();
        hover = null;
        draftOf = v.you;
      }
      endDrag();
      [target, own].forEach((field) => field.fx.replaceChildren());
      const known = seen[v.you];
      const now = { fired: v.fired.shots.length, taken: v.taken.shots.length };
      seen[v.you] = now;
      view = v;
      ctx = c;
      sent = false;
      aimed = null;
      playing = null;
      fresh = null;
      const news = known && motionOK() ? ['fired', 'taken'].flatMap((where) => v[where].shots.slice(known[where]).map((shot) => ({ ...shot, where }))) : [];
      shown = news.length ? { ...known } : now;
      if (news.length) return playShots(news);
      paint();
      return null;
    },
    describeTurn: (v) => (v.phase === 'place' ? 'Gəmilərinizi düzün və gizlədin.' : v.phase === 'fire' ? 'Rəqibin dənizində bir xana seçin.' : ''),
    describeOpen: () => 'Gəmilərinizi düzün və gizlədin.',
    reset,
  };
}
