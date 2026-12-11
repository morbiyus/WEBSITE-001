// VAZEDGAME — Nərd board (SVG) for uzun and qısa nərd. Every turn starts with
// the dice cup: hold it, shake it and let go (or press "Zəri at"; with
// "Avtomatik at" on, the cup throws by itself) and the dice tumble onto the
// table. Then pick a checker and a highlighted point; "Geri al" undoes this
// turn's moves, "Gedişi təsdiqlə" sends the turn. The board turns so that your
// home is always bottom-right.
import { h, s, EAGLE_PATH, EAGLE_VIEWBOX } from '../../lib/dom.js';
import * as nard from '../../engines/nard.js';
import { dieGroup } from './art.js';

const LEFT = 16; const BAR_X = 316; const BAR_W = 40; const RIGHT_X = 356; const EDGE = 656;
const TRAY_X = 672; const TRAY_W = 68;
const TOP = 16; const BOTTOM = 504; const MID = 260; const TRI_H = 205; const R = 21;
const DIE = 40; const DIE_GAP = 10;
const CUP_SCALE = 0.9;
// Each side's dice cup stands in the middle band of its own half, by the edge.
const CUPS = { mine: { x: EDGE - 46, y: MID + 2 }, theirs: { x: LEFT + 46, y: MID + 2 } };
const COLORS = ['ağ', 'qara'];
const AUTO_KEY = 'vg_nard_autoroll';
const motionOK = () => typeof Element.prototype.animate === 'function'
  && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });

function readAuto() {
  try { return localStorage.getItem(AUTO_KEY) === '1'; } catch { return false; }
}
function writeAuto(on) {
  try { localStorage.setItem(AUTO_KEY, on ? '1' : '0'); } catch { /* storage unavailable */ }
}

const OPENING = 'Kim başlayır: qabdan iki zər atılır, biri sənin, biri rəqibin. Böyük düşən başlayır və ilk gedişi elə həmin iki rəqəmlə oynayır. Bərabər düşsə, zər yenidən atılır.';
const CONTROLS = 'İdarə: qabı basıb saxla, silkələ və burax, zər masaya atılır (“Zəri at” düyməsi də var; “Avtomatik at” açıq olanda zər öz-özünə atılır). Sonra daşı seç, işıqlanan nöqtəni seç. İki zəri bir daşla oynamaq üçün birbaşa son nöqtəni seçmək olar. Səhv etsən “Geri al”, hazır olanda “Gedişi təsdiqlə”.';
const RULES = {
  uzun: [
    'Hər oyunçunun 15 daşı var və hamısı “baş”da başlayır: sənin daşların öz tərəfindən sağ yuxarı küncdə, rəqibinki də onun öz tərəfindən sağ yuxarıda (sənə görə sol aşağıda).',
    'Hər iki tərəf eyni istiqamətdə, saat əqrəbinin əksinə gedir. Sənin daşların yuxarı cərgə ilə sola, sonra aşağı cərgə ilə sağa, sağ aşağıdakı evinə (1–6-cı nöqtələr) gedir. Rəqib də öz tərəfindən eyni yolu gedir.',
    OPENING,
    'Daş zərdəki rəqəm qədər irəliləyir. Hər zər ayrı gedişdir; iki zəri bir daşla da oynamaq olar. Cüt düşəndə (məsələn, 4-4) dörd gediş edilir.',
    'Vurmaq yoxdur: rəqibin heç olmasa bir daşı olan nöqtəyə daş qoymaq olmaz. Boş nöqtəyə və öz daşlarının üstünə getmək olar.',
    'Başdan hər gedişdə yalnız bir daş götürülür. İstisna: ilk gedişdə 6-6, 4-4 və ya 3-3 düşsə, başdan iki daş götürmək olar.',
    'Ardıcıl altı nöqtəni tutub çəpər qurmaq olar, amma yalnız rəqibin heç olmasa bir daşı artıq o çəpəri keçibsə. Rəqibin bütün daşlarını bağlayan çəpər qadağandır.',
    'Oynana bilən bütün zərləri oynamaq məcburidir. Yalnız birini oynamaq mümkündürsə, böyüyü oynanılır. Heç bir gediş yoxdursa, növbə rəqibə keçir.',
    'Bütün 15 daş evə gələndən sonra daşları lövhədən çıxarmaq olar. Zər lazım olandan böyükdürsə və daha uzaqda daş qalmayıbsa, ən uzaqdakı daş çıxarılır.',
    'Bütün daşlarını birinci çıxaran qalibdir: adi qələbə (oyun) 1 xal, mars (rəqib bir daş da çıxarmayıb) 2 xal. Uzun nərddə koks yoxdur.',
    CONTROLS,
  ],
  qisa: [
    'Hər oyunçunun 15 daşı var. Sənin daşların lövhə boyunca sağ aşağıdakı evinə (1–6-cı nöqtələr) doğru gedir, rəqibin daşları isə əks istiqamətdə.',
    OPENING,
    'Daş zərdəki rəqəm qədər irəliləyir. Hər zər ayrı gedişdir; iki zəri bir daşla da oynamaq olar. Cüt düşəndə (məsələn, 4-4) dörd gediş edilir.',
    'Daş boş nöqtəyə, öz daşlarının yanına və ya rəqibin tək daşı olan nöqtəyə gedə bilər. Rəqibin iki və daha çox daşı olan nöqtə bağlıdır.',
    'Rəqibin tək daşının üstünə düşən daş onu vurur: vurulan daş bara (ortadakı zolağa) çıxır. Barda daşı olan oyunçu əvvəlcə onu rəqibin evinə qaytarmalıdır, o vaxta qədər başqa daş oynaya bilməz.',
    'Oynana bilən bütün zərləri oynamaq məcburidir. Yalnız birini oynamaq mümkündürsə, böyüyü oynanılır. Heç bir gediş yoxdursa, növbə rəqibə keçir.',
    'Bütün 15 daş evə gələndən sonra daşları lövhədən çıxarmaq olar. Zər daşın nöqtəsindən böyükdürsə və daha yuxarı nöqtədə daş qalmayıbsa, ən yuxarıdakı daş çıxarılır.',
    'Bütün daşlarını birinci çıxaran qalibdir: adi qələbə 1 xal, mars (rəqib bir daş da çıxarmayıb) 2 xal, koks (üstəlik rəqibin daşı hələ barda və ya sənin evindədir) 3 xal.',
    CONTROLS,
  ],
};

/** The rules shown on the game page. */
export function rulesFor(variant = 'uzun') {
  return h('ol', { class: 'rules-list' }, RULES[variant === 'qisa' ? 'qisa' : 'uzun'].map((t) => h('li', null, t)));
}

/** One line of the game history, from player `you`'s point of view. */
function historyLine(x, you) {
  if (x.opening && x.tie) return `Başlanğıc zəri bərabər düşdü (${x.opening[0]} və ${x.opening[1]}): yenidən atılır.`;
  const mine = x.player === you;
  if (x.opening) {
    const [white, black] = x.opening;
    const [me, them] = you === 0 ? [white, black] : [black, white];
    return `Başlanğıc zəri: sən ${me}, rəqib ${them}. ${mine ? 'Birinci sən oynayırsan.' : 'Birinci rəqib oynayır.'}`;
  }
  if (!x.rolled) return '';
  const roll = `${x.rolled[0]} və ${x.rolled[1]}`;
  if (x.passed) return mine ? `Sən ${roll} atdın: gediş yox idi, növbə rəqibə keçdi.` : `Rəqib ${roll} atdı: gediş yox idi, növbə sənə keçdi.`;
  const hits = x.hits ? (mine ? ` Rəqibin ${x.hits} daşını vurdun.` : ` Sənin ${x.hits} daşını vurdu.`) : '';
  return mine ? `Sən ${roll} atdın.${hits}` : `Rəqib ${roll} atdı.${hits}`;
}

function geom(d) {
  if (d <= 5) return { cx: EDGE - d * 50 - 25, base: BOTTOM, dir: -1 };
  if (d <= 11) return { cx: BAR_X - (d - 6) * 50 - 25, base: BOTTOM, dir: -1 };
  if (d <= 17) return { cx: LEFT + (d - 12) * 50 + 25, base: TOP, dir: 1 };
  return { cx: RIGHT_X + (d - 18) * 50 + 25, base: TOP, dir: 1 };
}

/** The leather dice cup, drawn around (0, 0) with its mouth at the top. */
function cupArt() {
  return [
    s('ellipse', { class: 'cup-shadow', cx: '3', cy: '31', rx: '25', ry: '6' }),
    s('path', { class: 'cup-body', d: 'M-24 -26 L24 -26 L19 27 Q0 33 -19 27 Z' }),
    s('path', { class: 'cup-band', d: 'M-23 -16 Q0 -11 23 -16 M-20 17 Q0 22 20 17' }),
    s('svg', { class: 'cup-eagle', x: '-10', y: '-8', width: '20', height: '18', viewBox: EAGLE_VIEWBOX },
      s('path', { 'fill-rule': 'evenodd', d: EAGLE_PATH })),
    s('ellipse', { class: 'cup-mouth', cx: '0', cy: '-26', rx: '24', ry: '6.5' }),
  ];
}
const cupAt = (x, y) => `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${CUP_SCALE})`;

export function createNardBoard({ onMove }) {
  const svg = s('svg', { class: 'nard-svg', viewBox: '0 0 756 520', role: 'group', 'aria-label': 'Nərd lövhəsi' });
  const el = h('div', { class: 'nard-board' }, svg);

  const dice = h('p', { class: 'nard-dice-text' });
  const hint = h('p', { class: 'side-hint', 'aria-live': 'polite' });
  const pips = h('dl', { class: 'facts facts-compact' });
  const rollBtn = h('button', { type: 'button', class: 'btn btn-primary btn-small', onClick: () => autoThrow() }, 'Zəri at');
  const autoBtn = h('button', {
    type: 'button', class: 'btn btn-ghost btn-small nard-auto', 'aria-pressed': 'false',
    title: 'Açıq olanda növbən gələn kimi zər öz-özünə atılır', onClick: () => toggleAuto(),
  }, 'Avtomatik at');
  const rollRow = h('div', { class: 'side-actions' }, rollBtn, autoBtn);
  const undoBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-small', onClick: () => undo() }, 'Geri al');
  const confirmBtn = h('button', { type: 'button', class: 'btn btn-primary btn-small', onClick: () => confirm() }, 'Gedişi təsdiqlə');
  const actions = h('div', { class: 'side-actions' }, undoBtn, confirmBtn);
  const log = h('ul', { class: 'nard-log', 'aria-label': 'Son gedişlər' });
  const side = h('section', { class: 'side-block', 'aria-labelledby': 'nard-side-title' },
    h('h3', { id: 'nard-side-title' }, 'Zər və hesab'), dice, hint, rollRow, actions, pips, log);

  let view = null;
  let ctx = { you: 0, canMove: false };
  let base = null;      // state at the start of my turn
  let current = null;   // state after my pending moves
  let pending = [];
  let selected = null;  // 'bar' | point index
  let focusKey = null;
  let introShown = false;
  let seenThrows = null;   // throws already shown (null before the first render)
  let auto = readAuto();
  let throwing = false;    // my cup is being shaken, or the throw was sent
  let throwFrom = null;    // where my cup was let go: the dice fly out from there
  let rolling = false;     // the dice are still tumbling
  let rollToken = null;
  let focusAfterThrow = false;

  // Uzun nərd turns the board half way round for black; qısa nərd mirrors it.
  const toDisplay = (i) => (ctx.you === 0 ? i : current.variant === 'uzun' ? (i + 12) % 24 : 23 - i);

  function myTurn() {
    return ctx.canMove && current && current.winner === null && current.turn === ctx.you;
  }
  /** My turn, the dice still in the cup. */
  function canThrow() {
    return myTurn() && nard.awaitingRoll(base);
  }
  /** My turn, the dice on the table and settled. */
  function canPlay() {
    return myTurn() && !nard.awaitingRoll(base) && !rolling;
  }

  function legal() {
    return canPlay() ? nard.legalMoves(current) : [];
  }

  /** True when every playable die is used (or none could be: then the turn is passed). */
  function complete() {
    if (!canPlay()) return false;
    return current.off[ctx.you] === nard.CHECKERS || nard.legalMoves(current).length === 0;
  }

  /**
   * Where the checker on `from` can get this turn, with the single moves for
   * each target: one die, or several dice played by the same checker. Fewer
   * steps win, then fewer hits on the way, then the smaller dice.
   */
  function reach(from) {
    const out = new Map();
    const walk = (state, at, path, hitsOnWay, pipsSoFar) => {
      for (const m of nard.legalMoves(state)) {
        if (m.from !== at) continue;
        const hit = m.to !== 'off' && state.points[m.to] === (state.turn === 0 ? -1 : 1);
        const next = [...path, m];
        const cost = next.length * 1000 + hitsOnWay * 100 + pipsSoFar + m.die;
        const best = out.get(m.to);
        if (!best || cost < best.cost) out.set(m.to, { path: next, cost });
        if (m.to !== 'off') walk(nard.applySingle(state, m), m.to, next, hitsOnWay + (hit ? 1 : 0), pipsSoFar + m.die);
      }
    };
    if (canPlay()) walk(current, from, [], 0, 0);
    return out;
  }

  function press(target) {
    if (!canPlay()) return;
    focusKey = String(target);
    const moves = legal();
    if (selected !== null) {
      const route = reach(selected).get(target);
      if (route) {
        for (const m of route.path) {
          current = nard.applySingle(current, m);
          pending.push(m);
        }
        selected = null;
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

  // ---------- the dice cup ----------
  function toggleAuto() {
    auto = !auto;
    writeAuto(auto);
    renderSide();
    if (auto) autoThrow();
  }

  /** Shakes my cup for a moment, then throws (the "Zəri at" button, a tap, the keyboard, auto). */
  function autoThrow(from = CUPS.mine, ms = 650) {
    if (!canThrow() || throwing) return;
    throwing = true;
    const v0 = view;
    const cup = svg.querySelector('.nard-cup.is-mine');
    if (cup) cup.classList.add('is-shaking');
    renderSide();
    setTimeout(() => {
      if (view !== v0) return;
      throwing = false;
      throwDice(from, 0.45);
    }, motionOK() ? ms : 0);
  }

  function throwDice(from, energy) {
    if (!canThrow() || throwing) return;
    throwing = true;
    throwFrom = { x: from.x, y: from.y, energy };
    renderSide();
    const v0 = view;
    // If the throw never comes back (say a request was already in flight), give the cup back.
    setTimeout(() => {
      if (view !== v0 || !throwing) return;
      throwing = false;
      throwFrom = null;
      paint();
    }, 8000);
    onMove({ type: 'roll' });
  }

  /** Hold the cup to shake it (drag it about if you like) and let go to throw. */
  function wireCup(g, at) {
    let hold = null;
    const place = (dx, dy) => g.setAttribute('transform', cupAt(at.x + dx, at.y + dy));
    g.addEventListener('pointerdown', (e) => {
      if (!canThrow() || throwing || hold || e.button > 0) return;
      e.preventDefault();
      try { g.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
      hold = { id: e.pointerId, t: performance.now(), x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      g.classList.add('is-held', 'is-shaking');
    });
    g.addEventListener('pointermove', (e) => {
      if (!hold || e.pointerId !== hold.id) return;
      const k = 756 / Math.max(1, svg.getBoundingClientRect().width);
      hold.dx = Math.max(-80, Math.min(30, (e.clientX - hold.x) * k));
      hold.dy = Math.max(-30, Math.min(30, (e.clientY - hold.y) * k));
      place(hold.dx, hold.dy);
    });
    const end = (e, cancelled) => {
      if (!hold || e.pointerId !== hold.id) return;
      const held = performance.now() - hold.t;
      const from = { x: at.x + hold.dx, y: at.y + hold.dy };
      hold = null;
      g.classList.remove('is-held');
      if (cancelled) {
        g.classList.remove('is-shaking');
        place(0, 0);
        return;
      }
      // A quick tap still gets a short shake; a long one throws at once.
      if (held < 300) autoThrow(from, 450);
      else throwDice(from, Math.min(1, held / 1500));
    };
    g.addEventListener('pointerup', (e) => end(e, false));
    g.addEventListener('pointercancel', (e) => end(e, true));
  }

  function cupNode(mine) {
    const at = mine ? CUPS.mine : CUPS.theirs;
    const g = s('g', {
      class: ['nard-cup', mine ? 'is-mine' : 'is-theirs'],
      transform: cupAt(at.x, at.y),
      role: mine ? 'button' : null,
      tabindex: mine ? '-1' : null,
      dataset: mine ? { key: 'cup' } : null,
      'aria-label': mine ? 'Zər qabı: basıb saxla, silkələ və burax, zər atılacaq' : null,
      'aria-hidden': mine ? null : 'true',
    }, s('g', { class: 'cup-shake' }, cupArt()));
    if (mine) wireCup(g, at);
    return g;
  }

  // ---------- painting ----------
  function checker(cx, cy, player, label) {
    return s('g', { class: 'ck' },
      s('circle', { class: ['ck-body', player === 0 ? 'ck-ivory' : 'ck-ebony'], cx, cy, r: R }),
      s('circle', { class: 'ck-ring', cx, cy, r: R - 6 }),
      label ? s('text', { class: 'ck-count', x: cx, y: cy + 5, 'text-anchor': 'middle' }, label) : null);
  }

  function pointNode(i, moves, lastSet, targets) {
    const d = toDisplay(i);
    const { cx, base: by, dir } = geom(d);
    const n = Math.abs(current.points[i]);
    const owner = current.points[i] > 0 ? 0 : current.points[i] < 0 ? 1 : null;
    const isTarget = targets.has(i);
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
    const targets = selected !== null ? reach(selected) : new Map();
    const lastSet = new Set();
    if (view && view.last && pending.length === 0) {
      for (const m of view.last.moves) {
        if (typeof m.from === 'number') lastSet.add(m.from);
        if (typeof m.to === 'number') lastSet.add(m.to);
      }
    }
    const nodes = [];
    nodes.push(s('defs', null, s('linearGradient', { id: 'nard-leather', x1: '0', y1: '0', x2: '1', y2: '0' },
      s('stop', { offset: '0', 'stop-color': '#2A140A' }),
      s('stop', { offset: '0.45', 'stop-color': '#76411F' }),
      s('stop', { offset: '1', 'stop-color': '#22100A' }))));
    nodes.push(s('rect', { class: 'nard-frame', x: '0', y: '0', width: '756', height: '520', rx: '14' }));
    nodes.push(s('rect', { class: 'nard-felt', x: LEFT, y: TOP, width: EDGE - LEFT, height: BOTTOM - TOP }));
    nodes.push(s('rect', { class: 'nard-bar', x: BAR_X, y: TOP, width: BAR_W, height: BOTTOM - TOP }));
    nodes.push(s('svg', { class: 'nard-inlay', x: BAR_X + 4, y: MID - 16, width: BAR_W - 8, height: '32', viewBox: EAGLE_VIEWBOX },
      s('path', { 'fill-rule': 'evenodd', d: EAGLE_PATH })));
    nodes.push(s('rect', { class: 'nard-tray', x: TRAY_X, y: TOP, width: TRAY_W, height: BOTTOM - TOP, rx: '6' }));
    nodes.push(s('line', { class: 'nard-tray-split', x1: TRAY_X + 8, y1: MID, x2: TRAY_X + TRAY_W - 8, y2: MID }));
    for (let i = 0; i < 24; i++) nodes.push(pointNode(i, moves, lastSet, targets));

    // Bar (qısa nərd only: nothing is hit in uzun nərd): mine below the middle, the opponent's above.
    for (const p of current.variant === 'uzun' ? [] : [0, 1]) {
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
      const isTarget = mine && targets.has('off');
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

    const toRoll = current.winner === null && nard.awaitingRoll(base);
    // The cup of the side about to throw (after a tie, once the dice have settled).
    if (toRoll && !rolling) nodes.push(cupNode(current.turn === ctx.you));

    // Dice: in the half of the side playing them (an opening tie stays where it fell).
    if (current.winner === null && current.rolled.length) {
      const [a, b] = current.rolled;
      const all = a === b && !current.opening ? [a, a, a, a] : [a, b];
      const left = current.dice.slice();
      const total = all.length * DIE + (all.length - 1) * DIE_GAP;
      const x0 = (current.turn === ctx.you ? (RIGHT_X + EDGE) / 2 - 20 : (LEFT + BAR_X) / 2 + 20) - total / 2;
      all.forEach((v, k) => {
        const at = left.indexOf(v);
        const used = !toRoll && at === -1;
        if (at !== -1) left.splice(at, 1);
        const x = x0 + k * (DIE + DIE_GAP);
        const y = MID - DIE / 2;
        nodes.push(s('g', { class: ['die-wrap', toRoll && 'is-tie'], dataset: { x: String(x), y: String(y), value: String(v) } },
          dieGroup(v, x, y, DIE, used)));
      });
    }
    svg.replaceChildren(...nodes);

    // Keyboard: one focusable element at a time, arrows move between points.
    const focusables = [...svg.querySelectorAll('[role="button"]')];
    const keyNow = focusKey && focusables.find((n) => n.dataset.key === focusKey) ? focusKey : null;
    const source = (focusables.find((n) => n.classList.contains('is-source')) || {}).dataset?.key;
    const chosen = canThrow() ? 'cup' : keyNow || (selected !== null ? null : source) || focusables[0]?.dataset.key;
    focusables.forEach((n) => { n.tabIndex = n.dataset.key === chosen ? 0 : -1; });

    renderSide();
  }

  // ---------- animations ----------
  /** The checkers are stirred in a heap in the middle, then fly to their points; the cup comes last. */
  function intro() {
    if (!motionOK()) return null;
    svg.classList.add('is-intro');
    const heap = { x: (LEFT + EDGE) / 2, y: MID };
    const rand = (n) => (Math.random() - 0.5) * n;
    const checkers = [...svg.querySelectorAll('.pt .ck')];
    const jobs = checkers.map((g, i) => {
      const c = g.querySelector('circle');
      const cx = Number(c.getAttribute('cx'));
      const cy = Number(c.getAttribute('cy'));
      const at = (x, y) => `translate(${(heap.x + x - cx).toFixed(1)}px, ${(heap.y + y - cy).toFixed(1)}px)`;
      return g.animate([
        { transform: at(rand(60), rand(40)), opacity: 0 },
        { transform: at(rand(150), rand(110)), opacity: 1, offset: 0.18 },
        { transform: at(rand(150), rand(110)), offset: 0.34 },
        { transform: at(rand(150), rand(110)), offset: 0.5 },
        { transform: at(rand(90), rand(70)), offset: 0.62 },
        { transform: 'translate(0px, 0px)', offset: 1 },
      ], { duration: 2000, delay: i * 16, easing: 'cubic-bezier(0.5, 0, 0.15, 1)', fill: 'backwards' }).finished.catch(() => {});
    });
    const cup = svg.querySelector('.nard-cup .cup-shake');
    if (cup) {
      jobs.push(cup.animate([
        { transform: 'translateY(-40px) scale(0.6)', opacity: 0 },
        { transform: 'translateY(4px) scale(1.04)', opacity: 1, offset: 0.7 },
        { transform: 'none', opacity: 1 },
      ], { duration: 600, delay: 2100, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'backwards' }).finished.catch(() => {}));
    }
    return Promise.all(jobs).then(() => svg.classList.remove('is-intro'));
  }

  /**
   * One die flies out of the cup, bounces twice on the felt while it spins
   * and shows random faces, slides a little past its spot and settles.
   */
  function tumble(w, k, from, energy) {
    const x = Number(w.dataset.x);
    const y = Number(w.dataset.y);
    const value = Number(w.dataset.value);
    const dx = from.x - (x + DIE / 2) + (Math.random() - 0.5) * 12;
    const dy = from.y - 24 * CUP_SCALE - (y + DIE / 2) + (Math.random() - 0.5) * 10;
    const spin = (Math.random() < 0.5 ? -1 : 1) * (560 + Math.random() * 300 + energy * 320);
    const drift = (Math.random() - 0.5) * 34;
    const duration = 1150 + energy * 350 + k * 110;
    const delay = k * 70;
    const at = (f, lift, turn, sx, sy) => `translate(${(dx * f).toFixed(1)}px, ${(dy * f + lift).toFixed(1)}px) rotate(${turn.toFixed(0)}deg) scale(${sx}, ${sy})`;
    const anim = w.animate([
      { transform: at(1, 0, spin, 0.5, 0.5), opacity: 0 },
      { transform: at(0.9, -10, spin * 0.9, 1.28, 1.28), opacity: 1, offset: 0.08 },
      { transform: at(0.48, drift, spin * 0.5, 0.9, 1.1), offset: 0.34 },
      { transform: at(0.26, drift * 0.55 - 7, spin * 0.27, 1.12, 1.12), offset: 0.5 },
      { transform: at(0.07, drift * 0.15, spin * 0.08, 1.04, 0.96), offset: 0.68 },
      { transform: at(-0.03, 0, -spin * 0.012, 1, 1), offset: 0.84 },
      { transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)', opacity: 1 },
    ], { duration, delay, easing: 'cubic-bezier(0.3, 0.6, 0.3, 1)', fill: 'backwards' });
    // While it tumbles the die shows other faces, quickly at first.
    const face = (v) => w.replaceChildren(dieGroup(v, x, y, DIE, false));
    let shown = value;
    const timers = [];
    for (let t = 40, gap = 55; t < duration * 0.7; t += gap, gap *= 1.22) {
      timers.push(setTimeout(() => {
        shown = 1 + ((shown + Math.floor(Math.random() * 5)) % 6); // any face but the one showing
        face(shown);
      }, delay + t));
    }
    timers.push(setTimeout(() => face(value), delay + duration * 0.72));
    return anim.finished.catch(() => {}).then(() => {
      timers.forEach(clearTimeout);
      face(value);
    });
  }

  /** The dice just thrown by `by` tumble out of that side's cup onto the table. */
  function animateThrow(by) {
    const mine = by === ctx.you;
    const from = mine && throwFrom ? throwFrom : (mine ? CUPS.mine : CUPS.theirs);
    const energy = from.energy ?? 0.5;
    throwFrom = null;
    const wraps = [...svg.querySelectorAll('.die-wrap')];
    if (!rolling || !wraps.length) {
      rolling = false;
      return null;
    }
    const token = {};
    rollToken = token;
    svg.classList.add('is-rolling');
    const dir = from.x > (LEFT + EDGE) / 2 ? -1 : 1; // tip the cup towards the table
    const ghost = s('g', { class: 'nard-cup is-ghost', transform: cupAt(from.x, from.y), 'aria-hidden': 'true' },
      s('g', { class: 'cup-tilt' }, cupArt()));
    svg.appendChild(ghost);
    const jobs = [ghost.firstChild.animate([
      { transform: 'rotate(0deg)', opacity: 1 },
      { transform: `rotate(${dir * 78}deg)`, opacity: 1, offset: 0.3 },
      { transform: `rotate(${dir * 64}deg)`, opacity: 1, offset: 0.62 },
      { transform: `rotate(${dir * 20}deg)`, opacity: 0 },
    ], { duration: 950, easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {})];
    wraps.forEach((w, k) => jobs.push(tumble(w, k, from, energy)));
    return Promise.all(jobs).then(() => {
      ghost.remove();
      if (rollToken !== token) return;
      rollToken = null;
      rolling = false;
      svg.classList.remove('is-rolling');
      paint();
      if (focusAfterThrow) {
        focusAfterThrow = false;
        const next = svg.querySelector('[tabindex="0"]');
        if (next) next.focus();
      }
    });
  }

  svg.addEventListener('keydown', (e) => {
    const nodes = [...svg.querySelectorAll('[role="button"]')];
    const at = nodes.indexOf(document.activeElement);
    if (e.key === 'Enter' || e.key === ' ') {
      if (at === -1) return;
      e.preventDefault();
      const key = nodes[at].dataset.key;
      if (key === 'cup') {
        if (e.repeat) return;
        focusAfterThrow = true;
        autoThrow(CUPS.mine, 450);
        return;
      }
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
    const you = ctx.you;
    const over = current.winner !== null;
    const toRoll = !over && nard.awaitingRoll(base);
    if (over || toRoll || !current.rolled.length) dice.textContent = '';
    else {
      const [a, b] = current.rolled;
      const who = current.turn === you ? 'Sənin zərin' : 'Rəqibin zəri';
      dice.textContent = `${who}: ${a} və ${b}${a === b ? ' (cüt: dörd gediş)' : ''}.`;
    }
    pips.replaceChildren(
      h('div', null, h('dt', null, 'Sənin yolun'), h('dd', null, `${nard.pipCount(current, you)} xal, çıxarılıb ${current.off[you]}/15`)),
      h('div', null, h('dt', null, 'Rəqibin yolu'), h('dd', null, `${nard.pipCount(current, 1 - you)} xal, çıxarılıb ${current.off[1 - you]}/15`)));
    // Newest first: the opening throw, each side's roll and hits, passed turns.
    const lines = (view.log || []).slice(-4).reverse().map((x) => historyLine(x, you)).filter(Boolean);
    log.replaceChildren(...lines.map((t) => h('li', null, t)));

    const throwNow = canThrow();
    const tie = toRoll && current.rolled.length === 2;
    const active = canPlay();
    const done = complete();
    const stuck = done && pending.length === 0 && current.off[you] !== nard.CHECKERS;
    hint.textContent = rolling ? 'Zər masada fırlanır...'
      : throwNow ? (throwing ? 'Zər qabda qarışır...'
        : tie ? `Bərabər düşdü (${current.rolled[0]} və ${current.rolled[1]}): zəri yenidən at.`
          : current.opening ? 'Kim başlayır? Qabı basıb saxla, silkələ və burax: bir zər sənin, biri rəqibin.'
            : 'Qabı basıb saxla, silkələ və burax: zər masaya atılacaq.')
        : !active ? ''
          : stuck ? 'Bu zərlə heç bir gediş mümkün deyil: növbəni ötür.'
            : done ? 'Gediş hazırdır: təsdiqlə və ya geri al.'
              : selected === null ? 'Oynamaq istədiyin daşı seç.' : 'İndi işıqlanan nöqtəni seç.';
    rollRow.hidden = over;
    rollBtn.hidden = !throwNow;
    rollBtn.disabled = throwing;
    autoBtn.setAttribute('aria-pressed', auto ? 'true' : 'false');
    actions.hidden = !active && pending.length === 0;
    undoBtn.disabled = pending.length === 0;
    confirmBtn.textContent = stuck ? 'Növbəni ötür' : 'Gedişi təsdiqlə';
    confirmBtn.disabled = !done;
    confirmBtn.classList.toggle('is-ready', done);
  }

  return {
    el,
    side,
    render(v, c) {
      const prevThrows = seenThrows;
      view = v;
      ctx = c;
      base = nard.deserialize(v);
      current = base;
      pending = [];
      selected = null;
      throwing = false;
      rollToken = null;
      seenThrows = v.throws || 0;
      // A throw made since the last render (by anyone) tumbles onto the table.
      const fresh = prevThrows !== null && seenThrows > prevThrows && current.winner === null && current.rolled.length > 0;
      rolling = fresh && motionOK();
      if (!fresh) throwFrom = null;
      paint();
      let anim = null;
      // A new game opens with the checkers mixed in a heap, then set out.
      if (v.opening && !introShown) {
        introShown = true;
        anim = intro();
      } else if (!v.opening) {
        introShown = false;
      }
      if (fresh) anim = animateThrow(v.throwBy ?? current.turn) || anim;
      if (auto && canThrow()) {
        Promise.resolve(anim).then(() => wait(500)).then(() => { if (view === v) autoThrow(); });
      }
      return anim;
    },
    describeTurn(state) {
      if (!state || state.winner !== null || (state.dice && state.dice.length)) return '';
      return state.opening ? 'Zəri at: böyük düşən başlayır.' : 'Zəri at.';
    },
    /** The computer shakes its cup before it throws. */
    beforeOpponentMove(move) {
      if (!move || move.type !== 'roll') return Promise.resolve();
      const cup = svg.querySelector('.nard-cup.is-theirs');
      if (cup && motionOK()) cup.classList.add('is-shaking');
      return wait(motionOK() ? 750 : 250);
    },
  };
}
