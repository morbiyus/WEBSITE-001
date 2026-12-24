// VAZEDGAME — Nərd board (SVG) for uzun and qısa nərd. Every turn starts with
// the dice cup: hold it, shake it and let go (or press "Zəri at"; with
// "Avtomatik at" on, the cup throws by itself) and the dice tumble onto the
// table. Then pick a checker and a highlighted point: the checker slides there.
// Once every die is played the turn goes to the opponent by itself ("Geri al"
// undoes this turn's moves until then); the opponent's checkers slide the same
// way. Each point starts in a half-ring notch cut into the board's rim, where
// its first checker sits. The board, the checkers, the dice and the cup are
// pictures (img/nard/, drawn by scripts/nard-art/ to the measurements below),
// and the player picks one of five boards. The board turns so that the home of
// ctx.side is bottom-right: yours, or white's when two people share a board that
// stays put (then black plays from the top, with the cup on the left).
import { h, s } from '../../lib/dom.js';
import * as nard from '../../engines/nard.js';

// The same measurements are in scripts/nard-art/board.mjs: change both.
const LEFT = 16; const BAR_X = 316; const BAR_W = 40; const RIGHT_X = 356; const EDGE = 656;
const TRAY_X = 672; const TRAY_W = 68;
const TOP = 16; const BOTTOM = 504; const MID = 260; const TRI_H = 205; const R = 21;
const NOTCH = R + 3;  // the notch at a point's edge: its radius, and the depth of the rim it is cut into
const STACK = 8 * R;  // how far a stack may grow from its first checker: five side by side, more overlap
const DIE = 40; const DIE_GAP = 10;
const CUP_SCALE = 1;
// Each side's dice cup stands in the middle band of its own half, by the edge.
const CUPS = { near: { x: EDGE - 46, y: MID + 2 }, far: { x: LEFT + 46, y: MID + 2 } };
const COLORS = ['ağ', 'qara'];
const AUTO_KEY = 'vg_nard_autoroll';
const THEME_KEY = 'vg_nard_theme';
const ART = '/img/nard/';
/** The boards (css/style.css shows each one's picture) and the checkers that go with them. */
const THEMES = [
  ['qizil', 'Qara-qızılı', 'das'],
  ['qoz', 'Qoz ağacı', 'taxta'],
  ['mahud', 'Yaşıl mahud', 'bakelit'],
  ['laciverd', 'Lacivərd', 'bakelit'],
  ['mermer', 'Mərmər', 'das'],
];
const LOOKS = 4; // pictures of each colour in a set: no two neighbours share their grain
const SIDES = ['ag', 'qara'];
const motionOK = () => typeof Element.prototype.animate === 'function'
  && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });

function readPref(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writePref(key, value) {
  try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
}
const readTheme = () => {
  const t = readPref(THEME_KEY);
  return THEMES.some(([id]) => id === t) ? t : THEMES[0][0];
};

const OPENING = 'Kim başlayır: qabdan iki zər atılır, biri sizin, biri rəqibin. Böyük düşən başlayır və ilk gedişi elə həmin iki rəqəmlə oynayır. Bərabər düşsə, zər yenidən atılır.';
const CONTROLS = 'İdarə: qabı basıb saxlayın, silkələyin və buraxın, zər masaya atılır (“Zəri at” düyməsi də var; “Avtomatik at” açıq olanda zər öz-özünə atılır). Sonra daşı seçin, işıqlanan nöqtəni seçin. İki zəri bir daşla oynamaq üçün birbaşa son nöqtəni seçmək olar. Bütün zərlər oynananda növbə özü rəqibə keçir; o vaxta qədər səhvi “Geri al” ilə düzəltmək olar. Növbəsində 2 dəqiqə ərzində heç nə etməyən olsa, oyun ləğv olunur (bir cihazda iki nəfər oynayanda vaxt məhdudiyyəti yoxdur).';
export const RULES = {
  uzun: [
    'Hər oyunçunun 15 daşı var və hamısı “baş”da başlayır: sizin daşlarınız öz tərəfinizdən sağ yuxarı küncdə, rəqibinki də onun öz tərəfindən sağ yuxarıda (sizə görə sol aşağıda).',
    'Hər iki tərəf eyni istiqamətdə, saat əqrəbinin əksinə gedir. Sizin daşlarınız yuxarı cərgə ilə sola, sonra aşağı cərgə ilə sağa, sağ aşağıdakı evinizə (1–6-cı nöqtələr) gedir. Rəqib də öz tərəfindən eyni yolu gedir.',
    OPENING,
    'Daş zərdəki rəqəm qədər irəliləyir. Hər zər ayrı gedişdir; iki zəri bir daşla da oynamaq olar. Cüt düşəndə (məsələn, 4-4) dörd gediş edilir.',
    'Vurmaq yoxdur: rəqibin heç olmasa bir daşı olan nöqtəyə daş qoymaq olmaz. Boş nöqtəyə və öz daşlarınızın üstünə getmək olar.',
    'Başdan hər gedişdə yalnız bir daş götürülür. İstisna: ilk gedişdə 6-6, 4-4 və ya 3-3 düşsə, başdan iki daş götürmək olar.',
    'Ardıcıl altı nöqtəni tutub çəpər qurmaq olar, amma yalnız rəqibin heç olmasa bir daşı artıq o çəpəri keçibsə. Rəqibin bütün daşlarını bağlayan çəpər qadağandır.',
    'Oynana bilən bütün zərləri oynamaq məcburidir. Yalnız birini oynamaq mümkündürsə, böyüyü oynanılır. Heç bir gediş yoxdursa, növbə rəqibə keçir.',
    'Bütün 15 daş evə gələndən sonra daşları lövhədən çıxarmaq olar. Zər lazım olandan böyükdürsə və daha uzaqda daş qalmayıbsa, ən uzaqdakı daş çıxarılır.',
    'Bütün daşlarını birinci çıxaran qalibdir: adi qələbə (oyun) 1 xal, mars (rəqib bir daş da çıxarmayıb) 2 xal. Uzun nərddə koks yoxdur.',
    CONTROLS,
  ],
  qisa: [
    'Hər oyunçunun 15 daşı var. Sizin daşlarınız lövhə boyunca sağ aşağıdakı evinizə (1–6-cı nöqtələr) doğru gedir, rəqibin daşları isə əks istiqamətdə.',
    OPENING,
    'Daş zərdəki rəqəm qədər irəliləyir. Hər zər ayrı gedişdir; iki zəri bir daşla da oynamaq olar. Cüt düşəndə (məsələn, 4-4) dörd gediş edilir.',
    'Daş boş nöqtəyə, öz daşlarınızın yanına və ya rəqibin tək daşı olan nöqtəyə gedə bilər. Rəqibin iki və daha çox daşı olan nöqtə bağlıdır.',
    'Rəqibin tək daşının üstünə düşən daş onu vurur: vurulan daş bara (ortadakı zolağa) çıxır. Barda daşı olan oyunçu əvvəlcə onu rəqibin evinə qaytarmalıdır, o vaxta qədər başqa daş oynaya bilməz.',
    'Oynana bilən bütün zərləri oynamaq məcburidir. Yalnız birini oynamaq mümkündürsə, böyüyü oynanılır. Heç bir gediş yoxdursa, növbə rəqibə keçir.',
    'Bütün 15 daş evə gələndən sonra daşları lövhədən çıxarmaq olar. Zər daşın nöqtəsindən böyükdürsə və daha yuxarı nöqtədə daş qalmayıbsa, ən yuxarıdakı daş çıxarılır.',
    'Bütün daşlarını birinci çıxaran qalibdir: adi qələbə 1 xal, mars (rəqib bir daş da çıxarmayıb) 2 xal, koks (üstəlik rəqibin daşı hələ barda və ya sizin evinizdədir) 3 xal.',
    CONTROLS,
  ],
};

/** The rules shown on the game page. */
export function rulesFor(variant = 'uzun') {
  return h('ol', { class: 'rules-list' }, RULES[variant === 'qisa' ? 'qisa' : 'uzun'].map((t) => h('li', null, t)));
}

/** One line of the game history, from player `you`'s point of view, or with both players' `names`. */
function historyLine(x, you, names) {
  if (x.opening && x.tie) return `Başlanğıc zəri bərabər düşdü (${x.opening[0]} və ${x.opening[1]}): yenidən atılır.`;
  if (names) {
    if (x.opening) return `Başlanğıc zəri: ${names[0]} ${x.opening[0]}, ${names[1]} ${x.opening[1]}. Birinci ${names[x.player]} oynayır.`;
    if (!x.rolled) return '';
    return `${names[x.player]} ${x.rolled[0]} və ${x.rolled[1]} atdı${x.passed ? ': gediş yox idi, növbə rəqibə keçdi.' : `.${x.hits ? ` Rəqibin ${x.hits} daşını vurdu.` : ''}`}`;
  }
  const mine = x.player === you;
  if (x.opening) {
    const [white, black] = x.opening;
    const [me, them] = you === 0 ? [white, black] : [black, white];
    return `Başlanğıc zəri: siz ${me}, rəqib ${them}. ${mine ? 'Birinci siz oynayırsınız.' : 'Birinci rəqib oynayır.'}`;
  }
  if (!x.rolled) return '';
  const roll = `${x.rolled[0]} və ${x.rolled[1]}`;
  if (x.passed) return mine ? `Siz ${roll} atdınız: gediş yox idi, növbə rəqibə keçdi.` : `Rəqib ${roll} atdı: gediş yox idi, növbə sizə keçdi.`;
  const hits = x.hits ? (mine ? ` Rəqibin ${x.hits} daşını vurdunuz.` : ` Sizin ${x.hits} daşınızı vurdu.`) : '';
  return mine ? `Siz ${roll} atdınız.${hits}` : `Rəqib ${roll} atdı.${hits}`;
}

function geom(d) {
  if (d <= 5) return { cx: EDGE - d * 50 - 25, base: BOTTOM, dir: -1 };
  if (d <= 11) return { cx: BAR_X - (d - 6) * 50 - 25, base: BOTTOM, dir: -1 };
  if (d <= 17) return { cx: LEFT + (d - 12) * 50 + 25, base: TOP, dir: 1 };
  return { cx: RIGHT_X + (d - 18) * 50 + 25, base: TOP, dir: 1 };
}

/** A picture from img/nard/, w × h around (cx, cy). */
function picture(attrs, file, cx, cy, w, hgt) {
  return s('image', { ...attrs, href: `${ART}${file}.webp`, x: cx - w / 2, y: cy - hgt / 2, width: w, height: hgt });
}

/** A die lying at (x, y), turned a little, as it fell. */
function dieArt(value, x, y, turn, used) {
  const cx = x + DIE / 2;
  const cy = y + DIE / 2;
  return s('g', { class: ['die', used && 'is-used'], transform: `rotate(${turn} ${cx} ${cy})` }, picture({}, `zer-${value}`, cx, cy, DIE, DIE));
}

/** The leather dice cup, drawn around (0, 0) with its mouth at the top. */
function cupArt() {
  return [
    picture({ class: 'cup-art' }, 'qab', 0, 0, 84, 84),
    s('path', { class: 'cup-edge', d: 'M-25 -25 A25 6.8 0 0 1 25 -25 L20 27 A20 5 0 0 1 -20 27 Z' }),
  ];
}
const cupAt = (x, y) => `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${CUP_SCALE})`;

export function createNardBoard({ onMove }) {
  let theme = readTheme();
  let set = '';         // the checkers in use: their pictures are kept loaded, so a repaint never blinks
  let loaded = [];
  const layer = s('g');
  const svg = s('svg', { class: 'nard-svg', viewBox: '0 0 756 520', role: 'group', 'aria-label': 'Nərd lövhəsi' }, layer);
  const el = h('div', { class: 'nard-board' }, svg);

  const dice = h('p', { class: 'nard-dice-text' });
  const hint = h('p', { class: 'side-hint', 'aria-live': 'polite' });
  const pips = h('dl', { class: 'facts facts-compact' });
  const rollBtn = h('button', { type: 'button', class: 'btn btn-primary btn-small', onClick: () => autoThrow() }, 'Zəri at');
  const autoBtn = h('button', {
    type: 'button', class: 'btn btn-ghost btn-small nard-auto', 'aria-pressed': 'false',
    title: 'Açıq olanda növbəniz gələn kimi zər öz-özünə atılır', onClick: () => toggleAuto(),
  }, 'Avtomatik at');
  const rollRow = h('div', { class: 'side-actions' }, rollBtn, autoBtn);
  const undoBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-small', onClick: () => undo() }, 'Geri al');
  const actions = h('div', { class: 'side-actions' }, undoBtn);
  const log = h('ul', { class: 'nard-log', 'aria-label': 'Son gedişlər' });
  const themeName = h('strong');
  const themeBtns = THEMES.map(([id, name]) => h('button', {
    type: 'button', class: ['nard-swatch', `nb-${id}`], title: name, 'aria-label': name, 'aria-pressed': 'false',
    onClick: () => setTheme(id),
  }));
  const themeBox = h('div', { class: 'nard-theme' },
    h('p', { class: 'nard-theme-label' }, 'Lövhənin görünüşü: ', themeName),
    h('div', { class: 'nard-swatches', role: 'group', 'aria-label': 'Lövhənin görünüşü' }, themeBtns));
  const side = h('section', { class: 'side-block', 'aria-labelledby': 'nard-side-title' },
    h('h3', { id: 'nard-side-title' }, 'Zər və hesab'), dice, hint, rollRow, actions, pips, log, themeBox);

  let view = null;
  let ctx = { you: 0, canMove: false };
  let base = null;      // state at the start of my turn (as the server or the table sent it)
  let current = null;   // what the board shows: base after my pending moves, or a step of a move being played
  let pending = [];
  let selected = null;  // 'bar' | point index
  let focusKey = null;
  let introShown = false;
  let seenThrows = null;   // throws already shown (null before the first render)
  let auto = readPref(AUTO_KEY) === '1';
  let throwing = false;    // my cup is being shaken, or the throw was sent
  let throwFrom = null;    // where my cup was let go: the dice fly out from there
  let rolling = false;     // the dice are still tumbling
  let rollToken = null;
  let focusAfterThrow = false;
  let moving = false;      // checkers are sliding to their new points
  let movingWho = null;
  let moveToken = null;
  let submitting = false;  // my turn was sent, the next view has not come yet
  let passTimer = null;

  applyTheme();

  /** The side whose home is at the bottom right. */
  const near = () => ctx.side ?? ctx.you;
  const cupOf = (player) => (player === near() ? CUPS.near : CUPS.far);
  // Uzun nərd turns the board half way round for black; qısa nərd mirrors it.
  const toDisplay = (i) => (near() === 0 ? i : current.variant === 'uzun' ? (i + 12) % 24 : 23 - i);

  function myTurn() {
    return ctx.canMove && base && base.winner === null && base.turn === ctx.you;
  }
  /** My turn, the dice still in the cup. */
  function canThrow() {
    return myTurn() && nard.awaitingRoll(base) && !rolling && !moving;
  }
  /** My turn, the dice on the table and settled, nothing sliding, nothing sent. */
  function canPlay() {
    return myTurn() && !nard.awaitingRoll(base) && !rolling && !moving && !submitting;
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
    if (selected !== null) {
      const route = reach(selected).get(target);
      if (route) {
        selected = null;
        playMine(route.path);
        return;
      }
    }
    const canStart = legal().some((m) => m.from === target);
    selected = canStart && selected !== target ? target : null;
    paint();
  }

  /** My checker slides along `moves`; when the dice are used up the turn is sent. */
  function playMine(moves) {
    const finish = (end) => {
      pending.push(...moves);
      current = end;
      paint();
      settle();
    };
    if (!motionOK()) {
      finish(moves.reduce((st, m) => nard.applySingle(st, m), current));
      return;
    }
    const token = beginMoving(ctx.you);
    playMoves(current, moves, token, 1.5).then((end) => {
      if (endMoving(token)) finish(end);
    });
  }

  function undo() {
    if (moving || submitting) return;
    current = base;
    pending = [];
    selected = null;
    paint();
  }

  /** Once the dice are used up the turn goes to the opponent by itself. */
  function settle() {
    clearTimeout(passTimer);
    if (!complete()) return;
    if (pending.length) {
      submit();
      return;
    }
    // Nothing can be played with this roll: show it for a moment, then pass.
    const v0 = view;
    renderSide();
    passTimer = setTimeout(() => {
      if (view === v0 && complete() && !pending.length) submit();
    }, 1600);
  }

  function submit() {
    if (submitting) return;
    submitting = true;
    const moves = pending.map(({ from, to, die }) => ({ from, to, die }));
    renderSide();
    const v0 = view;
    // If the turn never comes back (a request already in flight), let me play it again.
    setTimeout(() => {
      if (view !== v0 || !submitting) return;
      submitting = false;
      undo();
      settle();
    }, 8000);
    onMove({ type: 'turn', moves });
  }

  // ---------- the board's look ----------
  function applyTheme() {
    THEMES.forEach(([id, name, checkers], k) => {
      el.classList.toggle(`nb-${id}`, id === theme);
      themeBtns[k].setAttribute('aria-pressed', String(id === theme));
      if (id !== theme) return;
      themeName.textContent = name;
      set = checkers;
    });
    const looks = SIDES.flatMap((c) => ['yan', ...Array.from({ length: LOOKS }, (_, i) => i + 1)].map((n) => `${set}-${c}-${n}`));
    loaded = [...looks, 'qab', ...[1, 2, 3, 4, 5, 6].map((v) => `zer-${v}`)].map((file) => Object.assign(new Image(), { src: `${ART}${file}.webp` }));
    svg.querySelectorAll('[data-look]').forEach((p) => p.setAttribute('href', `${ART}${set}-${p.dataset.look}.webp`));
  }

  function setTheme(id) {
    theme = id;
    writePref(THEME_KEY, id);
    applyTheme();
  }

  // ---------- the dice cup ----------
  function toggleAuto() {
    auto = !auto;
    writePref(AUTO_KEY, auto ? '1' : '0');
    renderSide();
    if (auto) autoThrow();
  }

  /** Shakes my cup for a moment, then throws (the "Zəri at" button, a tap, the keyboard, auto). */
  function autoThrow(from = cupOf(ctx.you), ms = 650) {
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
      const [left, right] = at === CUPS.near ? [-80, 30] : [-30, 80]; // over the board, not off its edge
      hold.dx = Math.max(left, Math.min(right, (e.clientX - hold.x) * k));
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

  function cupNode(player) {
    const mine = player === ctx.you;
    const at = cupOf(player);
    const g = s('g', {
      class: ['nard-cup', mine ? 'is-mine' : 'is-theirs'],
      transform: cupAt(at.x, at.y),
      role: mine ? 'button' : null,
      tabindex: mine ? '-1' : null,
      dataset: mine ? { key: 'cup' } : null,
      'aria-label': mine ? 'Zər qabı: basıb saxlayın, silkələyin və buraxın, zər atılacaq' : null,
      'aria-hidden': mine ? null : 'true',
    }, s('g', { class: 'cup-shake' }, cupArt()));
    if (mine) wireCup(g, at);
    return g;
  }

  // ---------- painting ----------
  /** A picture from the checkers in use; `look` is remembered, so it can change with the board. */
  const setPicture = (attrs, look, ...at) => picture({ ...attrs, dataset: { look } }, `${set}-${look}`, ...at);

  /** A checker at (cx, cy). `nth` picks its own grain; `mark` rings the one that can be played. */
  function checker(cx, cy, player, nth, { label = '', mark = false } = {}) {
    return s('g', { class: 'ck' },
      s('circle', { class: ['ck-body', player === 0 ? 'ck-ivory' : 'ck-ebony'], cx, cy, r: R - 1 }),
      setPicture({}, `${SIDES[player]}-${1 + (nth % LOOKS)}`, cx, cy, 60, 60),
      mark ? s('circle', { class: 'ck-mark', cx, cy, r: R }) : null,
      label ? s('text', { class: ['ck-count', player === 0 ? 'on-ivory' : 'on-ebony'], x: cx, y: cy + 5.5, 'text-anchor': 'middle' }, label) : null);
  }

  function pointNode(i, moves, lastSet, targets) {
    const d = toDisplay(i);
    const { cx, base: by, dir } = geom(d);
    const n = Math.abs(current.points[i]);
    const owner = current.points[i] > 0 ? 0 : current.points[i] < 0 ? 1 : null;
    const isTarget = targets.has(i);
    const isSource = selected === null && moves.some((m) => m.from === i);
    // The first checker sits in the notch; past five they overlap and the top one shows the count.
    const foot = by + dir * NOTCH;
    const step = n > 1 ? Math.min(2 * R, STACK / (n - 1)) : 0;
    const stack = [];
    for (let k = 0; k < n; k++) {
      const top = k === n - 1;
      stack.push(checker(cx, foot + dir * k * step, owner, i * 7 + k * 5, { label: top && n > 5 ? String(n) : '', mark: top && (isSource || selected === i) }));
    }
    // Where the chosen checker would land: on top of mine, or in place of the one it hits.
    const mine = owner === ctx.you ? n : 0;
    const land = isTarget ? s('circle', { class: 'pt-land', cx, cy: foot + dir * Math.min(mine * 2 * R, STACK), r: R - 2 }) : null;
    const label = `Nöqtə ${d + 1}: ${n ? `${n} ${COLORS[owner]} daş` : 'boş'}${selected === i ? ', seçilib' : ''}${isTarget ? ', bura oynamaq olar' : ''}`;
    const g = s('g', {
      class: ['pt', isTarget && 'is-target', isSource && 'is-source', selected === i && 'is-selected', lastSet.has(i) && 'is-last'],
      role: 'button', tabindex: '-1', 'aria-label': label, dataset: { key: String(i) },
    },
    s('path', { class: 'pt-tri', d: `M${cx - NOTCH} ${foot} A${NOTCH} ${NOTCH} 0 0 ${dir > 0 ? 0 : 1} ${cx + NOTCH} ${foot} L${cx} ${by + dir * TRI_H} Z` }),
    s('rect', { class: 'pt-hit', x: cx - 25, y: dir > 0 ? by : by - 240, width: 50, height: 240 }),
    stack, land);
    g.addEventListener('click', () => press(i));
    return g;
  }

  function paint() {
    const moves = legal();
    const targets = selected !== null ? reach(selected) : new Map();
    const lastSet = new Set();
    if (view && view.last && pending.length === 0 && !moving) {
      for (const m of view.last.moves) {
        if (typeof m.from === 'number') lastSet.add(m.from);
        if (typeof m.to === 'number') lastSet.add(m.to);
      }
    }
    const nodes = [];
    for (let i = 0; i < 24; i++) nodes.push(pointNode(i, moves, lastSet, targets));

    // Bar (qısa nərd only: nothing is hit in uzun nərd): the near side's below the middle, the other's above.
    for (const p of current.variant === 'uzun' ? [] : [0, 1]) {
      const mine = p === ctx.you;
      const low = p === near();
      const count = current.bar[p];
      const isSource = mine && selected === null && moves.some((m) => m.from === 'bar');
      const g = s('g', {
        class: ['bar-slot', mine && isSource && 'is-source', mine && selected === 'bar' && 'is-selected'],
        role: mine ? 'button' : null, tabindex: mine ? '-1' : null, dataset: mine ? { key: 'bar', bar: String(p) } : { bar: String(p) },
        'aria-label': mine ? `Bar: ${count} daşınız vurulub${selected === 'bar' ? ', seçilib' : ''}` : null,
      }, s('rect', { class: 'pt-hit', x: BAR_X, y: low ? MID : TOP, width: BAR_W, height: MID - TOP }));
      for (let k = 0; k < count; k++) {
        const cy = low ? MID + 30 + k * 34 : MID - 30 - k * 34;
        const top = k === count - 1;
        g.appendChild(checker(BAR_X + BAR_W / 2, cy, p, k, { label: top && count > 1 ? String(count) : '', mark: top && mine && (isSource || selected === 'bar') }));
      }
      if (mine) g.addEventListener('click', () => press('bar'));
      nodes.push(g);
    }

    // Borne-off checkers: the near side's in the lower tray, the other's in the upper.
    for (const p of [0, 1]) {
      const mine = p === ctx.you;
      const low = p === near();
      const isTarget = mine && targets.has('off');
      const g = s('g', {
        class: ['tray-slot', isTarget && 'is-target'],
        role: mine ? 'button' : null, tabindex: mine ? '-1' : null, dataset: mine ? { key: 'off', off: String(p) } : { off: String(p) },
        'aria-label': mine ? `Çıxarılmış daşlar: ${current.off[p]}${isTarget ? ', bura çıxarmaq olar' : ''}` : null,
      }, s('rect', { class: 'pt-hit', x: TRAY_X, y: low ? MID + 5 : TOP, width: TRAY_W, height: MID - TOP - 5 }));
      for (let k = 0; k < current.off[p]; k++) {
        const y = low ? BOTTOM - 12 - k * 14 : TOP + 12 + k * 14;
        g.appendChild(setPicture({ class: 'off-slab' }, `${SIDES[p]}-yan`, TRAY_X + TRAY_W / 2, y, 58, 19));
      }
      if (mine) g.addEventListener('click', () => press('off'));
      nodes.push(g);
    }

    const toRoll = !moving && current.winner === null && nard.awaitingRoll(base);
    // The cup of the side about to throw (after a tie, once the dice have settled).
    if (toRoll && !rolling) nodes.push(cupNode(base.turn));

    // Dice: in the half of the side playing them (an opening tie stays where it fell).
    if (current.winner === null && current.rolled.length) {
      const [a, b] = current.rolled;
      const all = a === b && !current.opening ? [a, a, a, a] : [a, b];
      const left = current.dice.slice();
      const total = all.length * DIE + (all.length - 1) * DIE_GAP;
      const x0 = (current.turn === near() ? (RIGHT_X + EDGE) / 2 - 20 : (LEFT + BAR_X) / 2 + 20) - total / 2;
      all.forEach((v, k) => {
        const at = left.indexOf(v);
        const used = !toRoll && at === -1;
        if (at !== -1) left.splice(at, 1);
        const x = x0 + k * (DIE + DIE_GAP);
        const y = MID - DIE / 2;
        const turn = ((v * 5 + k * 7) % 9 - 4) * 1.7;
        nodes.push(s('g', { class: ['die-wrap', toRoll && 'is-tie'], dataset: { x: String(x), y: String(y), value: String(v), turn: String(turn) } },
          dieArt(v, x, y, turn, used)));
      });
    }
    layer.replaceChildren(...nodes);

    // Keyboard: one focusable element at a time, arrows move between points.
    const focusables = [...svg.querySelectorAll('[role="button"]')];
    const keyNow = focusKey && focusables.find((n) => n.dataset.key === focusKey) ? focusKey : null;
    const source = (focusables.find((n) => n.classList.contains('is-source')) || {}).dataset?.key;
    const chosen = canThrow() ? 'cup' : keyNow || (selected !== null ? null : source) || focusables[0]?.dataset.key;
    focusables.forEach((n) => { n.tabIndex = n.dataset.key === chosen ? 0 : -1; });

    renderSide();
  }

  // ---------- animations ----------
  /** The topmost checker drawn on a point, the bar or (a slab) in the tray. */
  function topPiece(where, p) {
    const group = where === 'bar' ? svg.querySelector(`.bar-slot[data-bar="${p}"]`)
      : where === 'off' ? svg.querySelector(`.tray-slot[data-off="${p}"]`)
        : svg.querySelector(`.pt[data-key="${where}"]`);
    if (!group) return null;
    const all = group.querySelectorAll(where === 'off' ? '.off-slab' : '.ck');
    return all[all.length - 1] || null;
  }

  function centerOf(node) {
    if (!node) return null;
    if (node.classList.contains('off-slab')) {
      return { x: Number(node.getAttribute('x')) + Number(node.getAttribute('width')) / 2, y: Number(node.getAttribute('y')) + Number(node.getAttribute('height')) / 2 };
    }
    const c = node.querySelector('circle');
    return { x: Number(c.getAttribute('cx')), y: Number(c.getAttribute('cy')) };
  }

  /** `node` (already drawn at `to`) glides there from `from`, lifting off the board on the way. */
  function fly(node, from, to, speed = 1, delay = 0) {
    const dx = from.x - to.x;
    const dy = from.y - to.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return Promise.resolve();
    layer.appendChild(node); // above the other checkers while it travels
    node.classList.add('is-flying');
    const lift = Math.min(40, 12 + dist * 0.08);
    const duration = Math.min(780, 330 + dist * 0.6) / speed;
    return node.animate([
      { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(1)` },
      { transform: `translate(${(dx / 2).toFixed(1)}px, ${(dy / 2 - lift).toFixed(1)}px) scale(1.16)`, offset: 0.5 },
      { transform: 'translate(0px, 0px) scale(1)' },
    ], { duration, delay, easing: 'cubic-bezier(0.45, 0, 0.3, 1)', fill: 'backwards' }).finished.catch(() => {})
      .then(() => node.classList.remove('is-flying'));
  }

  /**
   * Plays `moves` from `start` one checker at a time: each checker slides from
   * its point to the next one (and a checker it hits flies to the bar).
   * `current` is left on the last state reached.
   */
  async function playMoves(start, moves, token, speed) {
    let st = start;
    for (const m of moves) {
      const p = st.turn;
      const next = nard.applySingle(st, m);
      current = st;
      paint();
      const from = centerOf(topPiece(m.from, p));
      current = next;
      paint();
      const piece = topPiece(m.to, p);
      const to = centerOf(piece);
      const jobs = [];
      if (from && to) jobs.push(fly(piece, from, to, speed));
      if (to && next.bar[1 - p] > st.bar[1 - p]) {
        const hit = topPiece('bar', 1 - p);
        const bar = centerOf(hit);
        if (bar) jobs.push(fly(hit, to, bar, speed, 160 / speed));
      }
      await Promise.all(jobs);
      if (moveToken !== token) return next;
      st = next;
    }
    current = st;
    return st;
  }

  function beginMoving(who) {
    const token = {};
    moveToken = token;
    moving = true;
    movingWho = who;
    svg.classList.add('is-moving');
    renderSide();
    return token;
  }

  /** False when something newer has taken over the board meanwhile. */
  function endMoving(token) {
    if (moveToken !== token) return false;
    moveToken = null;
    moving = false;
    movingWho = null;
    svg.classList.remove('is-moving');
    return true;
  }

  /**
   * The opponent's turn just played, as a replay from the view before it:
   * null when that view is missing or does not lead to the new one.
   */
  function opponentReplay(prev, v, you) {
    const last = v.last;
    if (!prev || !last || last.player === you || !Array.isArray(last.moves) || !last.moves.length || !motionOK()) return null;
    try {
      const start = nard.deserialize(prev);
      const end = nard.deserialize(v);
      if (start.variant !== end.variant || start.winner !== null || start.turn !== last.player) return null;
      if (end.turns[last.player] !== start.turns[last.player] + 1) return null;
      if (!start.dice.length) {
        // The throw itself was not seen (online, between two looks at the room).
        const [a, b] = last.rolled;
        start.rolled = [a, b];
        start.dice = a === b ? [a, a, a, a] : [a, b];
      }
      const st = last.moves.reduce((x, m) => nard.applySingle(x, m), start);
      const same = (x, y) => x.join(',') === y.join(',');
      if (!same(st.points, end.points) || !same(st.bar, end.bar) || !same(st.off, end.off)) return null;
      return { start, moves: last.moves, who: last.player };
    } catch {
      return null;
    }
  }

  function animateOpponent({ start, moves, who }) {
    const token = beginMoving(who);
    return playMoves(start, moves, token, 1).then(() => {
      if (!endMoving(token)) return;
      current = base;
      paint();
      settle();
    });
  }

  /** The checkers are stirred in a heap in the middle, then fly to their points; the cup comes last. */
  function intro() {
    if (!motionOK()) return null;
    svg.classList.add('is-intro');
    const heap = { x: (LEFT + EDGE) / 2, y: MID };
    const rand = (n) => (Math.random() - 0.5) * n;
    const jobs = [...svg.querySelectorAll('.pt .ck')].map((g, i) => {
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
        { transform: 'translate(0px, 0px)', opacity: 1 },
      ], { duration: 2000, delay: i * 16, easing: 'cubic-bezier(0.5, 0, 0.15, 1)', fill: 'backwards' }).finished.catch(() => {});
    });
    const shake = svg.querySelector('.nard-cup .cup-shake');
    if (shake) {
      jobs.push(shake.animate([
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
    const turn = Number(w.dataset.turn);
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
    const face = (v) => w.replaceChildren(dieArt(v, x, y, turn, false));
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
    const from = mine && throwFrom ? throwFrom : cupOf(by);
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
    layer.appendChild(ghost);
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
      settle();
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
        autoThrow(undefined, 450);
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
    const { you, names } = ctx;
    const over = current.winner !== null;
    const toRoll = !over && !moving && nard.awaitingRoll(base);
    if (over || toRoll || !current.rolled.length) dice.textContent = '';
    else {
      const [a, b] = current.rolled;
      const who = names ? `Zər (${names[current.turn]})` : current.turn === you ? 'Sizin zəriniz' : 'Rəqibin zəri';
      dice.textContent = `${who}: ${a} və ${b}${a === b ? ' (cüt: dörd gediş)' : ''}.`;
    }
    // How far each side still has to go: yours first, or both by name in their own order.
    pips.replaceChildren(...(names ? [0, 1] : [you, 1 - you]).map((p) => h('div', null,
      h('dt', null, names ? names[p] : p === you ? 'Sizin yolunuz' : 'Rəqibin yolu'),
      h('dd', null, `${nard.pipCount(current, p)} xal, çıxarılıb ${current.off[p]}/15`))));
    // Newest first: the opening throw, each side's roll and hits, passed turns.
    const lines = (view.log || []).slice(-4).reverse().map((x) => historyLine(x, you, names)).filter(Boolean);
    log.replaceChildren(...lines.map((t) => h('li', null, t)));

    const throwNow = canThrow();
    const tie = toRoll && current.rolled.length === 2;
    const active = canPlay();
    const stuck = active && complete() && pending.length === 0 && current.off[you] !== nard.CHECKERS;
    hint.textContent = rolling ? 'Zər masada fırlanır...'
      : moving ? (movingWho === you ? '' : 'Rəqib daşlarını oynayır...')
        : submitting ? 'Gediş edildi: növbə rəqibə keçir...'
          : throwNow ? (throwing ? 'Zər qabda qarışır...'
            : tie ? `Bərabər düşdü (${current.rolled[0]} və ${current.rolled[1]}): zəri yenidən atın.`
              : current.opening ? `Kim başlayır? Qabı basıb saxlayın, silkələyin və buraxın: ${names ? `birinci zər ${names[0]}, ikinci zər ${names[1]} üçündür.` : 'bir zər sizin, biri rəqibin.'}`
                : 'Qabı basıb saxlayın, silkələyin və buraxın: zər masaya atılacaq.')
            : !active ? ''
              : stuck ? 'Bu zərlə heç bir gediş mümkün deyil: növbə özü rəqibə keçir.'
                : selected !== null ? 'İndi işıqlanan nöqtəni seçin.'
                  : pending.length ? 'Növbəti daşı seçin (səhv etsəniz, “Geri al”).' : 'Oynamaq istədiyiniz daşı seçin.';
    rollRow.hidden = over;
    rollBtn.hidden = !throwNow;
    rollBtn.disabled = throwing;
    autoBtn.setAttribute('aria-pressed', auto ? 'true' : 'false');
    actions.hidden = pending.length === 0 || submitting;
    undoBtn.disabled = moving || submitting || pending.length === 0;
  }

  return {
    el,
    side,
    render(v, c) {
      const prevView = view;
      const prevThrows = seenThrows;
      view = v;
      ctx = c;
      base = nard.deserialize(v);
      current = base;
      pending = [];
      selected = null;
      throwing = false;
      submitting = false;
      clearTimeout(passTimer);
      rollToken = null;
      endMoving(moveToken); // a slide still running belongs to the old view
      seenThrows = v.throws || 0;
      // A throw made since the last render (by anyone) tumbles onto the table.
      const fresh = prevThrows !== null && seenThrows > prevThrows && current.winner === null && current.rolled.length > 0;
      rolling = fresh && motionOK();
      if (!fresh) throwFrom = null;
      // The opponent's checkers slide to where they went (at a shared board everyone saw them go).
      const replay = fresh || c.names ? null : opponentReplay(prevView, v, c.you);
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
      else if (replay) anim = animateOpponent(replay);
      if (auto && myTurn() && nard.awaitingRoll(base)) {
        Promise.resolve(anim).then(() => wait(500)).then(() => { if (view === v) autoThrow(); });
      }
      if (!anim) settle();
      return anim;
    },
    describeTurn(state) {
      if (!state || state.winner !== null || (state.dice && state.dice.length)) return '';
      return state.opening ? 'Zəri atın: böyük düşən başlayır.' : 'Zəri atın.';
    },
    /** True while there is something here that drawing the board again would undo or cut short. */
    busy: () => pending.length > 0 || rolling || moving || throwing || submitting,
    /** The computer shakes its cup before it throws. */
    beforeOpponentMove(move) {
      if (!move || move.type !== 'roll') return Promise.resolve();
      const cup = svg.querySelector('.nard-cup.is-theirs');
      if (cup && motionOK()) cup.classList.add('is-shaking');
      return wait(motionOK() ? 750 : 250);
    },
  };
}
