// VAZEDGAME — Nərd board (SVG). Pick a checker, then a highlighted point;
// "Geri al" undoes this turn's moves, "Gedişi təsdiqlə" sends the turn.
// The board turns so that your home is always bottom-right.
import { h, s, EAGLE_PATH, EAGLE_VIEWBOX } from '../../lib/dom.js';
import * as nard from '../../engines/nard.js';
import { dieGroup } from './art.js';

const LEFT = 16; const BAR_X = 316; const BAR_W = 40; const RIGHT_X = 356; const EDGE = 656;
const TRAY_X = 672; const TRAY_W = 68;
const TOP = 16; const BOTTOM = 504; const MID = 260; const TRI_H = 205; const R = 21;
const COLORS = ['ağ', 'qara'];

function geom(d) {
  if (d <= 5) return { cx: EDGE - d * 50 - 25, base: BOTTOM, dir: -1 };
  if (d <= 11) return { cx: BAR_X - (d - 6) * 50 - 25, base: BOTTOM, dir: -1 };
  if (d <= 17) return { cx: LEFT + (d - 12) * 50 + 25, base: TOP, dir: 1 };
  return { cx: RIGHT_X + (d - 18) * 50 + 25, base: TOP, dir: 1 };
}

export function createNardBoard({ onMove }) {
  const svg = s('svg', { class: 'nard-svg', viewBox: '0 0 756 520', role: 'group', 'aria-label': 'Nərd lövhəsi' });
  const el = h('div', { class: 'nard-board' }, svg);

  const dice = h('p', { class: 'nard-dice-text' });
  const hint = h('p', { class: 'side-hint', 'aria-live': 'polite' });
  const pips = h('dl', { class: 'facts facts-compact' });
  const undoBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-small', onClick: () => undo() }, 'Geri al');
  const confirmBtn = h('button', { type: 'button', class: 'btn btn-primary btn-small', onClick: () => confirm() }, 'Gedişi təsdiqlə');
  const actions = h('div', { class: 'side-actions' }, undoBtn, confirmBtn);
  const log = h('ul', { class: 'nard-log' });
  const side = h('section', { class: 'side-block', 'aria-labelledby': 'nard-side-title' },
    h('h3', { id: 'nard-side-title' }, 'Zər və hesab'), dice, hint, actions, pips, log);

  let view = null;
  let ctx = { you: 0, canMove: false };
  let base = null;      // state at the start of my turn
  let current = null;   // state after my pending moves
  let pending = [];
  let selected = null;  // 'bar' | point index
  let focusKey = null;

  const toDisplay = (i) => (ctx.you === 0 ? i : 23 - i);

  function myTurn() {
    return ctx.canMove && current && current.winner === null && current.turn === ctx.you;
  }

  function legal() {
    return myTurn() ? nard.legalMoves(current) : [];
  }

  function complete() {
    return pending.length > 0 && (current.off[ctx.you] === nard.CHECKERS || nard.legalMoves(current).length === 0);
  }

  function press(target) {
    if (!myTurn()) return;
    focusKey = String(target);
    const moves = legal();
    if (selected !== null) {
      const options = moves.filter((m) => m.from === selected && m.to === target).sort((a, b) => a.die - b.die);
      if (options.length) {
        current = nard.applySingle(current, options[0]);
        pending.push(options[0]);
        selected = null;
        // Keep a checker selected if it can keep moving with the next die.
        paint();
        return;
      }
    }
    const canStart = moves.some((m) => m.from === target);
    selected = canStart && selected !== target ? target : null;
    paint();
  }

  function undo() {
    current = base;
    pending = [];
    selected = null;
    paint();
  }

  function confirm() {
    if (!complete()) return;
    const moves = pending.map(({ from, to, die }) => ({ from, to, die }));
    confirmBtn.disabled = true;
    undoBtn.disabled = true;
    onMove({ type: 'turn', moves });
  }

  function checker(cx, cy, player, label) {
    return s('g', { class: 'ck' },
      s('circle', { class: ['ck-body', player === 0 ? 'ck-ivory' : 'ck-ebony'], cx, cy, r: R }),
      s('circle', { class: 'ck-ring', cx, cy, r: R - 6 }),
      label ? s('text', { class: 'ck-count', x: cx, y: cy + 5, 'text-anchor': 'middle' }, label) : null);
  }

  function pointNode(i, moves, lastSet) {
    const d = toDisplay(i);
    const { cx, base: by, dir } = geom(d);
    const n = Math.abs(current.points[i]);
    const owner = current.points[i] > 0 ? 0 : current.points[i] < 0 ? 1 : null;
    const isTarget = selected !== null && moves.some((m) => m.from === selected && m.to === i);
    const isSource = selected === null && moves.some((m) => m.from === i);
    const step = n <= 5 ? 2 * R : Math.min(2 * R, (TRI_H - 2 * R) / (n - 1));
    const stack = [];
    for (let k = 0; k < n; k++) {
      const cy = by + dir * (R + 3 + k * step);
      stack.push(checker(cx, cy, owner, k === n - 1 && n > 5 ? String(n) : ''));
    }
    const label = `Nöqtə ${d + 1}: ${n ? `${n} ${COLORS[owner]} daş` : 'boş'}${selected === i ? ', seçilib' : ''}${isTarget ? ', bura oynamaq olar' : ''}`;
    const g = s('g', {
      class: ['pt', d % 2 ? 'pt-b' : 'pt-a', isTarget && 'is-target', isSource && 'is-source', selected === i && 'is-selected', lastSet.has(i) && 'is-last'],
      role: 'button', tabindex: '-1', 'aria-label': label, dataset: { key: String(i) },
    },
    s('polygon', { class: 'pt-tri', points: `${cx - 24},${by} ${cx + 24},${by} ${cx},${by + dir * TRI_H}` }),
    s('rect', { class: 'pt-hit', x: cx - 25, y: dir > 0 ? by : by - 240, width: 50, height: 240 }),
    stack);
    g.addEventListener('click', () => press(i));
    return g;
  }

  function paint() {
    const moves = legal();
    const lastSet = new Set();
    if (view && view.last && pending.length === 0) {
      for (const m of view.last.moves) {
        if (typeof m.from === 'number') lastSet.add(m.from);
        if (typeof m.to === 'number') lastSet.add(m.to);
      }
    }
    const nodes = [];
    nodes.push(s('rect', { class: 'nard-frame', x: '0', y: '0', width: '756', height: '520', rx: '14' }));
    nodes.push(s('rect', { class: 'nard-felt', x: LEFT, y: TOP, width: EDGE - LEFT, height: BOTTOM - TOP }));
    nodes.push(s('rect', { class: 'nard-bar', x: BAR_X, y: TOP, width: BAR_W, height: BOTTOM - TOP }));
    nodes.push(s('svg', { class: 'nard-inlay', x: BAR_X + 4, y: MID - 16, width: BAR_W - 8, height: '32', viewBox: EAGLE_VIEWBOX },
      s('path', { 'fill-rule': 'evenodd', d: EAGLE_PATH })));
    nodes.push(s('rect', { class: 'nard-tray', x: TRAY_X, y: TOP, width: TRAY_W, height: BOTTOM - TOP, rx: '6' }));
    nodes.push(s('line', { class: 'nard-tray-split', x1: TRAY_X + 8, y1: MID, x2: TRAY_X + TRAY_W - 8, y2: MID }));
    for (let i = 0; i < 24; i++) nodes.push(pointNode(i, moves, lastSet));

    // Bar: my checkers below the middle, the opponent's above.
    for (const p of [0, 1]) {
      const mine = p === ctx.you;
      const count = current.bar[p];
      const isSource = mine && selected === null && moves.some((m) => m.from === 'bar');
      const g = s('g', {
        class: ['bar-slot', mine && isSource && 'is-source', mine && selected === 'bar' && 'is-selected'],
        role: mine ? 'button' : null, tabindex: mine ? '-1' : null, dataset: mine ? { key: 'bar' } : null,
        'aria-label': mine ? `Bar: ${count} daşın vurulub${selected === 'bar' ? ', seçilib' : ''}` : null,
      }, s('rect', { class: 'pt-hit', x: BAR_X, y: mine ? MID : TOP, width: BAR_W, height: MID - TOP }));
      for (let k = 0; k < count; k++) {
        const cy = mine ? MID + 30 + k * 34 : MID - 30 - k * 34;
        g.appendChild(checker(BAR_X + BAR_W / 2, cy, p, k === count - 1 && count > 1 ? String(count) : ''));
      }
      if (mine) g.addEventListener('click', () => press('bar'));
      nodes.push(g);
    }

    // Borne-off checkers: mine in the lower tray, the opponent's in the upper.
    for (const p of [0, 1]) {
      const mine = p === ctx.you;
      const isTarget = mine && selected !== null && moves.some((m) => m.from === selected && m.to === 'off');
      const g = s('g', {
        class: ['tray-slot', isTarget && 'is-target'],
        role: mine ? 'button' : null, tabindex: mine ? '-1' : null, dataset: mine ? { key: 'off' } : null,
        'aria-label': mine ? `Çıxarılmış daşlar: ${current.off[p]}${isTarget ? ', bura çıxarmaq olar' : ''}` : null,
      }, s('rect', { class: 'pt-hit', x: TRAY_X, y: mine ? MID : TOP, width: TRAY_W, height: MID - TOP }));
      for (let k = 0; k < current.off[p]; k++) {
        const y = mine ? BOTTOM - 8 - (k + 1) * 14 : TOP + 8 + k * 14;
        g.appendChild(s('rect', { class: ['off-slab', p === 0 ? 'ck-ivory' : 'ck-ebony'], x: TRAY_X + 9, y, width: TRAY_W - 18, height: '11', rx: '3' }));
      }
      if (mine) g.addEventListener('click', () => press('off'));
      nodes.push(g);
    }

    // Dice: in my half while I play, in the left half while the opponent does.
    if (current.winner === null && current.rolled.length) {
      const all = current.rolled[0] === current.rolled[1] ? [current.rolled[0], current.rolled[0], current.rolled[0], current.rolled[0]] : current.rolled.slice();
      const left = current.dice.slice();
      const size = 40;
      const total = all.length * size + (all.length - 1) * 10;
      const x0 = (current.turn === ctx.you ? (RIGHT_X + EDGE) / 2 : (LEFT + BAR_X) / 2) - total / 2;
      all.forEach((v, k) => {
        const at = left.indexOf(v);
        const used = at === -1;
        if (!used) left.splice(at, 1);
        nodes.push(dieGroup(v, x0 + k * (size + 10), MID - size / 2, size, used));
      });
    }
    svg.replaceChildren(...nodes);

    // Keyboard: one focusable element at a time, arrows move between points.
    const focusables = [...svg.querySelectorAll('[role="button"]')];
    const keyNow = focusKey && focusables.find((n) => n.dataset.key === focusKey) ? focusKey : null;
    const first = keyNow || (selected !== null ? null : (focusables.find((n) => n.classList.contains('is-source')) || {}).dataset?.key) || null;
    focusables.forEach((n) => { n.tabIndex = n.dataset.key === (first ?? focusables[0]?.dataset.key) ? 0 : -1; });

    renderSide();
  }

  svg.addEventListener('keydown', (e) => {
    const nodes = [...svg.querySelectorAll('[role="button"]')];
    const at = nodes.indexOf(document.activeElement);
    if (e.key === 'Enter' || e.key === ' ') {
      if (at === -1) return;
      e.preventDefault();
      const key = nodes[at].dataset.key;
      focusKey = key;
      press(key === 'bar' || key === 'off' ? key : Number(key));
      const again = [...svg.querySelectorAll('[role="button"]')].find((n) => n.dataset.key === key);
      if (again) again.focus();
      return;
    }
    const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!dir || at === -1) return;
    e.preventDefault();
    const next = nodes[(at + dir + nodes.length) % nodes.length];
    nodes.forEach((n) => { n.tabIndex = -1; });
    next.tabIndex = 0;
    focusKey = next.dataset.key;
    next.focus();
  });

  function renderSide() {
    const mine = current.turn === ctx.you;
    if (current.winner !== null) dice.textContent = '';
    else if (!current.rolled.length) dice.textContent = '';
    else {
      const [a, b] = current.rolled;
      const who = mine ? 'Sənin zərin' : 'Rəqibin zəri';
      dice.textContent = `${who}: ${a} və ${b}${a === b ? ' (cüt: dörd gediş)' : ''}.`;
    }
    const you = ctx.you;
    pips.replaceChildren(
      h('div', null, h('dt', null, 'Sənin yolun'), h('dd', null, `${nard.pipCount(current, you)} xal, çıxarılıb ${current.off[you]}/15`)),
      h('div', null, h('dt', null, 'Rəqibin yolu'), h('dd', null, `${nard.pipCount(current, 1 - you)} xal, çıxarılıb ${current.off[1 - you]}/15`)));
    const passes = (view.log || []).filter((x) => x.passed).slice(-3).reverse();
    log.replaceChildren(...passes.map((x) => h('li', null,
      `${x.player === you ? 'Sən' : 'Rəqib'}: ${x.rolled[0]} və ${x.rolled[1]} atdı, gediş yox idi, növbə keçdi.`)));
    const active = myTurn();
    hint.textContent = !active ? '' : complete() ? 'Gediş hazırdır: təsdiqlə və ya geri al.' : selected === null ? 'Oynamaq istədiyin daşı seç.' : 'İndi işıqlanan nöqtəni seç.';
    actions.hidden = !active && pending.length === 0;
    undoBtn.disabled = pending.length === 0;
    confirmBtn.disabled = !complete();
    confirmBtn.classList.toggle('is-ready', complete());
  }

  return {
    el,
    side,
    render(v, c) {
      view = v;
      ctx = c;
      base = nard.deserialize(v);
      current = base;
      pending = [];
      selected = null;
      paint();
    },
  };
}
