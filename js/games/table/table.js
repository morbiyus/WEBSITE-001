// VAZEDGAME — the table around a board game: choose a mode (computer or a
// friend online), play, see the result. The board itself comes from
// chess-board.js, nard-board.js or domino-board.js; the rules from
// js/engines (the same code the server uses to referee online games).
import { h, eagle } from '../../lib/dom.js';
import { get, post } from '../../lib/api.js';
import { whenSessionKnown } from '../../lib/guard.js';
import { toast } from '../../ui/toast.js';
import { GAMES } from '../../engines/registry.js';
import { think } from './ai.js';
import { ensureDefs } from './art.js';

const LEVELS = [['easy', 'Asan'], ['medium', 'Orta'], ['hard', 'Çətin']];
const LEVEL_NAME = Object.fromEntries(LEVELS);
const SEATS = { sahmat: ['ağ', 'qara'], nerd: ['ağ daşlar', 'qara daşlar'], domino: [null, null] };
const CLAIM_AFTER_MS = 3 * 60 * 1000 + 5000;
const CODE = /^[A-HJ-NP-Z2-9]{6}$/;

function readJson(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}
function writeJson(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* storage unavailable */ }
}

function segmented(name, legend, options, value) {
  return h('fieldset', { class: 'segmented-field' },
    h('legend', null, legend),
    h('div', { class: 'segmented' }, options.map(([v, label]) => h('label', { class: 'segmented-option' },
      h('input', { type: 'radio', name, value: v, checked: v === value }),
      h('span', null, label)))));
}
const picked = (form, name) => (form.querySelector(`input[name="${name}"]:checked`) || {}).value;

/** Result headline and explanation from the player's point of view. */
function resultText(gameId, result, you) {
  if (!result) return ['', ''];
  const won = result.winner === you;
  if (result.reason === 'idle') {
    const mins = Math.round((GAMES[gameId].idleLimitMs || 2 * 60 * 1000) / 60000);
    return ['Oyun ləğv olundu', result.idle === you
      ? `Növbəndə ${mins} dəqiqə ərzində gediş etmədin.`
      : `Rəqib növbəsində ${mins} dəqiqə ərzində gediş etmədi.`];
  }
  if (result.winner === null) {
    const draws = {
      stalemate: 'Pat: hərəkət edə bilən fiqur qalmadı.',
      material: 'Mat vermək üçün fiqur qalmadı.',
      fifty: 'Son 50 gedişdə nə vurma, nə piyada gedişi oldu.',
      repetition: 'Eyni mövqe üç dəfə təkrarlandı.',
    };
    return ['Heç-heçə', draws[result.reason] || 'Oyun bərabərliklə bitdi.'];
  }
  const detail = {
    checkmate: won ? 'Şah-mat verdin.' : 'Sənə şah-mat verildi.',
    resign: won ? 'Rəqib təslim oldu.' : 'Təslim oldun.',
    timeout: won ? 'Rəqib vaxtında gediş etmədi.' : 'Vaxtında gediş etmədin.',
    mars: won ? 'Mars! Rəqib bir daş da çıxara bilmədi, qələbə iki xal sayılır.' : 'Mars: bir daş da çıxara bilmədin.',
    koks: won ? 'Koks! Rəqib bir daş da çıxarmadı, daşı hələ barda və ya sənin evində qaldı: qələbə üç xal sayılır.' : 'Koks: bir daş da çıxara bilmədin, daşın rəqibin evində və ya barda qaldı.',
    normal: won ? 'Bütün daşlarını birinci çıxardın.' : 'Rəqib daşlarını birinci çıxardı.',
    score: won ? '101 xala birinci sən çatdın.' : 'Rəqib 101 xala birinci çatdı.',
    101: won ? 'Rəqibin cərimə xalı 101-ə çatdı.' : 'Cərimə xalın 101-ə çatdı.',
    telefon: won ? '365 xala birinci sən çatdın.' : 'Rəqib 365 xala birinci çatdı.',
  }[result.reason] || '';
  return [won ? 'Qələbə!' : 'Məğlubiyyət', detail];
}

export function mountTable(root, { gameId, makeBoard, query, variants = null, rules = null }) {
  ensureDefs();
  const game = GAMES[gameId];
  // Nərd: whoever lets this pass on their turn has the game called off.
  const idleLimit = game.idleLimitMs || 0;
  const idleMinutes = Math.round(idleLimit / 60000);
  const storeKey = `vg_table_${gameId}`;
  const variantKey = `vg_table_${gameId}_variant`;
  const variantName = (v) => (variants ? (variants.find(([id]) => id === v) || variants[0])[1] : '');
  let variant = variants ? (variants.some(([id]) => id === readJson(variantKey)) ? readJson(variantKey) : variants[0][0]) : undefined;
  let boardReady = null; // the board's opening animation, if any
  let disposed = false;
  let mode = 'menu';
  let local = null;   // { level, humanSeat, state, resigned, token }
  let online = null;  // { room, changedAt, timer, busy }
  let overlaySeen = null;

  const stage = h('div', { class: 'table-stage' });
  const panel = h('aside', { class: 'table-panel', hidden: true, 'aria-label': 'Oyun məlumatı' });
  const tableEl = h('div', { class: 'table' }, stage, panel);
  root.append(tableEl);
  const setPanel = (visible) => {
    panel.hidden = !visible;
    tableEl.classList.toggle('has-panel', visible);
  };

  const board = makeBoard({ onMove: (move) => (mode === 'local' ? localMove(move) : onlineMove(move)) });
  const overlay = h('div', { class: 'table-overlay', hidden: true, role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': `${gameId}-result` });
  const shell = h('div', { class: ['board-shell', readJson('vg_table_3d') === false ? null : 'is-3d'] }, board.el);
  const boardWrap = h('div', { class: 'board-wrap' }, shell, overlay);

  const players = h('ol', { class: 'players' });
  const status = h('p', { class: 'table-status', 'aria-live': 'polite' });
  const clock = h('p', { class: 'turn-timer', role: 'timer', hidden: true });
  const actions = h('div', { class: 'table-actions' });
  const roomInfo = h('div', { class: 'room-info' });
  panel.append(players, status, clock, board.side, actions, roomInfo);

  // ---------------- move clock ----------------
  // Counts down the time left for the side to move; at zero the game is
  // called off (here against the computer, by the server online).
  let deadline = null;   // { at, mine }
  let clockTimer = null;
  function setClock(at, mine = false) {
    deadline = at ? { at, mine } : null;
    clearInterval(clockTimer);
    clockTimer = deadline ? setInterval(tickClock, 500) : null;
    tickClock();
  }
  function tickClock() {
    if (!deadline || disposed) {
      clock.hidden = true;
      return;
    }
    const left = Math.max(0, deadline.at - Date.now());
    const sec = Math.ceil(left / 1000);
    clock.hidden = false;
    clock.textContent = `${deadline.mine ? 'Gediş üçün vaxtın' : 'Rəqibin vaxtı'}: ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    clock.classList.toggle('is-mine', deadline.mine);
    clock.classList.toggle('is-urgent', sec <= 30);
    if (left > 0) return;
    const { mine } = deadline;
    setClock(null);
    if (mode === 'local' && local && mine) {
      local.idle = true;
      stepLocal();
    } else if (mode === 'online') {
      refresh(); // the server calls the game off and says so
    }
  }

  // ---------------- menu ----------------
  function showMenu({ notice = '', code = '' } = {}) {
    mode = 'menu';
    stopOnline();
    if (local) local.token = null;
    setClock(null);
    setPanel(false);
    history.replaceState(null, '', `#/oyna/${gameId}`);

    let saved = readJson(storeKey);
    if (saved && typeof saved.deadline === 'number' && saved.deadline < Date.now()) {
      // Left on the player's turn for too long: that game is called off.
      writeJson(storeKey, null);
      saved = null;
      if (!notice) notice = `Yarımçıq oyun ləğv olundu: növbəndə ${idleMinutes} dəqiqə ərzində gediş edilmədi.`;
    }
    const vsForm = h('form', {
      class: 'mode-form',
      onSubmit: (e) => {
        e.preventDefault();
        const color = picked(vsForm, 'color') || 'w';
        const seat = color === 'r' ? (Math.random() < 0.5 ? 0 : 1) : color === 'b' ? 1 : 0;
        startLocal({ level: picked(vsForm, 'level') || 'medium', humanSeat: gameId === 'sahmat' ? seat : 0, variant });
      },
    },
    segmented('level', 'Çətinlik', LEVELS, 'medium'),
    gameId === 'sahmat' ? segmented('color', 'Rəngin', [['w', 'Ağ'], ['b', 'Qara'], ['r', 'Təsadüfi']], 'w') : null,
    h('div', { class: 'mode-buttons' },
      h('button', { type: 'submit', class: 'btn btn-primary btn-large' }, 'Oyuna başla'),
      saved && saved.state
        ? h('button', { type: 'button', class: 'btn btn-ghost btn-large', onClick: () => startLocal(saved) }, 'Yarımçıq oyunu davam etdir')
        : null));

    const onlineBody = h('div', { class: 'mode-online' });
    const card = (title, text, body, extra) => h('section', { class: ['mode-card', extra] },
      h('h2', null, title), h('p', { class: 'mode-text' }, text), body);

    let variantPick = null;
    if (variants) {
      const rulesBox = h('details', { class: 'rules' }, h('summary', null, `Qaydalar: ${variantName(variant)}`), rules ? rules(variant) : null);
      const picker = segmented('variant', 'Oyun növü', variants, variant);
      picker.addEventListener('change', () => {
        variant = picked(picker, 'variant') || variants[0][0];
        writeJson(variantKey, variant);
        rulesBox.replaceChildren(h('summary', null, `Qaydalar: ${variantName(variant)}`), rules ? rules(variant) : null);
      });
      variantPick = h('section', { class: 'variant-pick', 'aria-label': 'Oyun növü' }, picker, rulesBox);
    } else if (rules) {
      variantPick = h('section', { class: 'variant-pick', 'aria-label': 'Qaydalar' },
        h('details', { class: 'rules' }, h('summary', null, `${game.title}: oyunun qaydaları`), rules()));
    }

    stage.replaceChildren(h('div', { class: 'mode-grid' },
      notice ? h('p', { class: 'notice mode-notice', role: 'alert' }, notice) : null,
      variantPick,
      card('Kompüterə qarşı', 'Dərhal başla, hesab tələb olunmur. Oyun bu brauzerdə yadda qalır.', vsForm, 'mode-card-ai'),
      card('Dostunla onlayn', 'Otaq yarat və dəvət linkini göndər, ya da dostunun kodunu daxil et. Gedişləri server yoxlayır.', onlineBody, 'mode-card-online')));

    whenSessionKnown().then((session) => {
      if (disposed || mode !== 'menu') return;
      if (session.status !== 'auth') {
        const back = encodeURIComponent(`/oyna/${gameId}${code ? `?kod=${code}` : ''}`);
        onlineBody.replaceChildren(
          h('p', { class: 'hint' }, 'Onlayn oyun üçün hesabına daxil ol.'),
          h('div', { class: 'mode-buttons' },
            h('a', { class: 'btn btn-primary', href: `#/giris?geri=${back}` }, 'Daxil ol'),
            h('a', { class: 'btn btn-ghost', href: `#/qeydiyyat?geri=${back}` }, 'Qeydiyyat')));
        return;
      }
      const codeInput = h('input', {
        id: `${gameId}-code`, class: 'code-input', value: code, maxlength: '6', autocomplete: 'off', spellcheck: 'false',
        autocapitalize: 'characters', inputmode: 'text', 'aria-describedby': `${gameId}-code-hint`, placeholder: 'ABC234',
      });
      const createBtn = h('button', { type: 'button', class: 'btn btn-primary btn-large', onClick: () => busy(createBtn, createRoom) }, 'Otaq yarat');
      const joinBtn = h('button', { type: 'submit', class: 'btn btn-ghost' }, 'Qoşul');
      const mine = h('div', { class: 'my-rooms' });
      onlineBody.replaceChildren(
        createBtn,
        h('form', {
          class: 'join-form',
          onSubmit: (e) => {
            e.preventDefault();
            const value = codeInput.value.trim().toUpperCase();
            if (!CODE.test(value)) {
              toast('Kod 6 simvoldur: hərf və rəqəm.', { tone: 'error' });
              codeInput.focus();
              return;
            }
            busy(joinBtn, () => joinRoom(value));
          },
        },
        h('label', { for: `${gameId}-code` }, 'Dostunun kodu'),
        h('div', { class: 'join-row' }, codeInput, joinBtn),
        h('p', { class: 'field-hint', id: `${gameId}-code-hint` }, 'Kodu otağı yaradan dostun göndərir.')),
        mine);
      get('/api/rooms?list=1').then((data) => {
        const open = (data.rooms || []).filter((r) => r.game === gameId && r.status !== 'finished');
        if (!open.length || disposed || mode !== 'menu') return;
        mine.replaceChildren(h('h3', null, 'Davam edən oyunların'), h('ul', { class: 'room-list' }, open.map((r) => h('li', null,
          h('span', { class: 'room-code' }, r.code),
          h('span', { class: 'room-opp' }, r.status === 'waiting' ? 'rəqib gözlənilir' : `rəqib: ${r.opponent || '—'}`),
          h('button', { type: 'button', class: 'btn btn-ghost btn-small', onClick: () => openRoom(r.id) }, 'Aç')))));
      }).catch(() => { /* the list is optional */ });
    });
  }

  async function busy(btn, fn) {
    btn.disabled = true;
    try { await fn(); } finally { btn.disabled = false; }
  }

  // ---------------- board view ----------------
  function showBoard() {
    if (stage.firstChild !== boardWrap) stage.replaceChildren(boardWrap);
    setPanel(true);
  }

  function seatLabel(seat) {
    const color = SEATS[gameId][seat];
    return color ? ` (${color})` : '';
  }

  let shownRoom = null;
  function renderRoom(room, { canMove, canRound, thinking = false }) {
    showBoard();
    shownRoom = room;
    boardReady = board.render(room.state, { you: room.you, canMove, canRound }) || null;

    const names = room.players;
    players.replaceChildren(...[0, 1].map((seat) => h('li', {
      class: ['player', seat === room.you && 'is-you', room.status === 'playing' && room.turn === seat && 'is-turn'],
    },
    h('span', { class: ['player-mark', `seat-${gameId}-${seat}`], 'aria-hidden': 'true' }),
    h('span', { class: 'player-name' }, names[seat] || 'gözlənilir', seat === room.you && mode === 'online' ? ' (sən)' : ''),
    h('span', { class: 'player-seat' }, seatLabel(seat)))));

    let text;
    if (room.status === 'finished') {
      const [title, detail] = resultText(gameId, room.result, room.you);
      text = `${title}${/[.!?]$/.test(title) ? '' : '.'} ${detail}`;
    } else if (room.turn === 'either') text = 'Raund bitdi. Növbəti raundu başlat.';
    else if (room.turn === room.you) text = `Sənin növbən.${board.describeTurn ? ` ${board.describeTurn(room.state)}` : ''}`;
    else text = thinking ? 'Kompüter düşünür...' : 'Rəqibin növbəsi.';
    status.textContent = text.trim();
    status.classList.toggle('is-your-turn', room.status === 'playing' && room.turn === room.you);

    renderActions(room);
    if (room.status !== 'finished') overlay.hidden = true;
    else if (!boardReady) showResult(room);
    else {
      // Let the last move finish on the board first.
      boardReady.then(() => { if (shownRoom === room && !disposed) showResult(room); });
    }
  }

  function renderActions(room) {
    const list = [];
    if (room.status === 'playing') {
      const resign = h('button', {
        type: 'button', class: 'btn btn-ghost btn-small',
        onClick: () => {
          if (resign.dataset.armed) return doResign();
          resign.dataset.armed = '1';
          resign.textContent = 'Əminsən? Təsdiqlə';
          setTimeout(() => { delete resign.dataset.armed; resign.textContent = 'Təslim ol'; }, 4000);
        },
      }, 'Təslim ol');
      list.push(resign);
      if (mode === 'online' && !idleLimit && canClaim(room)) {
        list.push(h('button', { type: 'button', class: 'btn btn-primary btn-small', onClick: () => onlineAction('claim') }, 'Qələbəni tələb et'));
      }
    } else if (room.status === 'finished') {
      list.push(h('button', { type: 'button', class: 'btn btn-primary btn-small', onClick: () => again() }, mode === 'online' ? 'Revanş' : 'Yenidən oyna'));
    }
    const tilt = h('button', {
      type: 'button', class: 'btn btn-quiet btn-small', 'aria-pressed': shell.classList.contains('is-3d') ? 'true' : 'false',
      onClick: () => {
        const on = !shell.classList.contains('is-3d');
        shell.classList.toggle('is-3d', on);
        tilt.setAttribute('aria-pressed', String(on));
        writeJson('vg_table_3d', on);
      },
    }, '3D masa');
    list.push(tilt, h('button', { type: 'button', class: 'btn btn-quiet btn-small', onClick: () => showMenu() }, 'Rejim seç'));
    actions.replaceChildren(...list);

    if (mode === 'online') {
      roomInfo.replaceChildren(...[h('p', null, 'Otaq kodu: ', h('strong', { class: 'room-code' }, room.code)),
        variants && room.state.variant ? h('p', null, `Oyun növü: ${variantName(room.state.variant)}`) : null,
        room.status === 'playing' && idleLimit
          ? h('p', { class: 'field-hint' }, `Növbəsində ${idleMinutes} dəqiqə ərzində gediş etməyən olsa, oyun ləğv olunur.`)
          : room.status === 'playing' && room.turn !== room.you && room.turn !== 'either' && !canClaim(room)
            ? h('p', { class: 'field-hint' }, 'Rəqib 3 dəqiqə gediş etməsə, qələbəni tələb edə bilərsən.')
            : null].filter(Boolean));
    } else {
      roomInfo.replaceChildren(h('p', { class: 'field-hint' }, `Kompüter: ${LEVEL_NAME[local.level] || 'Orta'} səviyyə.${variants ? ` Oyun növü: ${variantName(local.state.variant)}.` : ''}${idleLimit && room.status === 'playing' ? ` Növbəndə ${idleMinutes} dəqiqə ərzində gediş etməsən, oyun ləğv olunur.` : ''}`));
    }
  }

  function showResult(room) {
    const key = `${room.id || 'local'}:${room.version ?? ''}:${JSON.stringify(room.result)}`;
    if (overlaySeen === key) return;
    const [title, detail] = resultText(gameId, room.result, room.you);
    const won = room.result && room.result.winner === room.you;
    overlay.replaceChildren(h('div', { class: ['result-card', won && 'is-win'] },
      won ? eagle({ class: 'result-crest' }) : null,
      h('p', { class: 'result-title', id: `${gameId}-result` }, title),
      detail ? h('p', { class: 'result-detail' }, detail) : null,
      h('div', { class: 'result-actions' },
        h('button', { type: 'button', class: 'btn btn-primary', onClick: () => again() }, mode === 'online' ? 'Revanş' : 'Yenidən oyna'),
        h('button', { type: 'button', class: 'btn btn-ghost', onClick: () => { overlaySeen = key; overlay.hidden = true; } }, 'Lövhəyə bax'))));
    overlay.hidden = false;
    const btn = overlay.querySelector('.btn-primary');
    if (btn) btn.focus({ preventScroll: true });
  }

  function again() {
    overlay.hidden = true;
    if (mode === 'online') onlineAction('rematch');
    else startLocal({ level: local.level, humanSeat: local.humanSeat, variant: game.options ? game.options(local.state).variant : undefined });
  }

  function doResign() {
    if (mode === 'online') return onlineAction('resign');
    local.resigned = 'human';
    stepLocal();
  }

  // ---------------- against the computer ----------------
  const names = () => ['Sən', `Kompüter (${(LEVEL_NAME[local.level] || 'Orta').toLowerCase()})`];

  function localRoom() {
    const state = local.state;
    const outcome = local.idle ? { winner: null, reason: 'idle', idle: local.humanSeat, points: 0 }
      : local.resigned ? { winner: local.resigned === 'ai' ? local.humanSeat : 1 - local.humanSeat, reason: 'resign', points: 1 }
        : game.outcome(state);
    const turn = outcome ? null : game.turn(state);
    const [me, ai] = names();
    return {
      you: local.humanSeat,
      players: local.humanSeat === 0 ? [me, ai] : [ai, me],
      status: outcome ? 'finished' : 'playing',
      turn,
      result: outcome,
      state: game.view(state, local.humanSeat),
    };
  }

  function startLocal({ level, humanSeat, state, variant: rules, deadline: savedDeadline }) {
    stopOnline();
    mode = 'local';
    overlaySeen = null;
    local = {
      level: LEVEL_NAME[level] ? level : 'medium', humanSeat: humanSeat === 1 ? 1 : 0, state: null, resigned: false, idle: false, token: null,
      // A resumed game keeps the time that was left on the player's turn.
      deadline: typeof savedDeadline === 'number' ? savedDeadline : null,
      resumed: typeof savedDeadline === 'number',
    };
    try {
      local.state = state || game.create(Math.random, { variant: rules });
      game.turn(local.state);
      game.view(local.state, local.humanSeat);
    } catch {
      local.state = game.create(Math.random); // a damaged saved game
    }
    history.replaceState(null, '', `#/oyna/${gameId}`);
    stepLocal();
  }

  async function stepLocal() {
    if (disposed || mode !== 'local') return;
    const token = {};
    local.token = token;
    const room = localRoom();
    // Every step the player takes restarts their clock.
    const humanTurn = room.status === 'playing' && room.turn === local.humanSeat;
    if (idleLimit && humanTurn) {
      if (!local.resumed || !local.deadline) local.deadline = Date.now() + idleLimit;
    } else {
      local.deadline = null;
    }
    local.resumed = false;
    writeJson(storeKey, room.status === 'finished' ? null : { level: local.level, humanSeat: local.humanSeat, state: local.state, deadline: local.deadline });
    const aiTurn = room.status === 'playing' && room.turn !== local.humanSeat && room.turn !== 'either';
    renderRoom(room, { canMove: humanTurn, canRound: room.turn === 'either', thinking: aiTurn });
    setClock(local.deadline, true);
    if (!aiTurn) return;
    if (boardReady) {
      await boardReady; // let the opening animation finish first
      if (disposed || mode !== 'local' || local.token !== token) return;
    }
    const move = await think(gameId, local.state, local.level, room.turn);
    if (disposed || mode !== 'local' || local.token !== token) return;
    if (move && board.beforeOpponentMove) {
      await board.beforeOpponentMove(move); // e.g. the computer shakes its dice cup
      if (disposed || mode !== 'local' || local.token !== token) return;
    }
    const next = move && game.apply(local.state, room.turn, move, Math.random);
    if (!next) {
      // Should never happen; the computer gives up rather than freeze the game.
      local.resigned = 'ai';
      stepLocal();
      return;
    }
    local.state = next;
    stepLocal();
  }

  function localMove(move) {
    if (mode !== 'local') return;
    const turn = game.turn(local.state);
    if (local.resigned || (turn !== local.humanSeat && turn !== 'either')) return;
    const next = game.apply(local.state, local.humanSeat, move, Math.random);
    if (!next) {
      toast('Bu gediş qaydalara uyğun deyil.', { tone: 'error' });
      stepLocal();
      return;
    }
    local.state = next;
    stepLocal();
  }

  // ---------------- online ----------------
  function stopOnline() {
    if (online) clearTimeout(online.timer);
    online = null;
    setClock(null);
  }

  function canClaim(room) {
    if (room.status !== 'playing' || room.turn === room.you || room.turn === 'either' || room.turn === null) return false;
    return room.canClaim || (online && Date.now() - online.changedAt > CLAIM_AFTER_MS);
  }

  function inviteLink(room) {
    return `${location.origin}/#/oyna/${gameId}?kod=${room.code}`;
  }

  function showWaiting(room) {
    setPanel(false);
    const link = inviteLink(room);
    const linkInput = h('input', { class: 'invite-link', value: link, readonly: true, 'aria-label': 'Dəvət linki' });
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(link);
        toast('Dəvət linki kopyalandı.', { tone: 'success' });
      } catch {
        linkInput.select();
        toast('Linki seçdik: kopyalamaq üçün Ctrl+C (və ya Cmd+C) bas.');
      }
    };
    stage.replaceChildren(h('section', { class: 'invite', 'aria-labelledby': `${gameId}-invite-title` },
      eagle({ class: 'invite-mark' }),
      h('h2', { id: `${gameId}-invite-title` }, 'Rəqib gözlənilir'),
      variants && room.state.variant ? h('p', { class: 'invite-variant' }, `${game.title}: ${variantName(room.state.variant)}`) : null,
      h('p', { class: 'mode-text' }, 'Bu kodu və ya linki dostuna göndər. O qoşulan kimi oyun bu səhifədə başlayacaq.'),
      h('p', { class: 'invite-code', 'aria-label': `Otaq kodu ${room.code.split('').join(' ')}` }, room.code.split('').map((c) => h('span', null, c))),
      h('div', { class: 'invite-row' }, linkInput,
        h('button', { type: 'button', class: 'btn btn-primary', onClick: copy }, 'Linki kopyala'),
        typeof navigator.share === 'function'
          ? h('button', { type: 'button', class: 'btn btn-ghost', onClick: () => navigator.share({ title: `VAZEDGAME: ${game.title}`, text: `${game.title} oynayaq? Otaq kodu: ${room.code}`, url: link }).catch(() => {}) }, 'Paylaş')
          : null),
      h('button', { type: 'button', class: 'btn btn-quiet', onClick: () => showMenu() }, 'Geri qayıt')));
  }

  function setRoom(room) {
    if (disposed) return;
    if (room.game !== gameId) {
      location.hash = `#/oyna/${room.game}?otaq=${room.id}`;
      return;
    }
    const prev = online && online.room;
    if (!online) online = { room: null, changedAt: Date.now(), timer: null, busy: false };
    if (!prev || prev.version !== room.version || prev.status !== room.status) online.changedAt = Date.now();
    online.room = room;
    mode = 'online';
    if (room.status === 'waiting') showWaiting(room);
    else renderRoom(room, { canMove: room.status === 'playing' && room.turn === room.you, canRound: room.status === 'playing' && room.turn === 'either' });
    // The server says how long the side to move has left (a little grace for the trip here).
    if (room.status === 'playing' && typeof room.idleLeftMs === 'number' && typeof room.turn === 'number') {
      setClock(Date.now() + room.idleLeftMs + 600, room.turn === room.you);
    } else {
      setClock(null);
    }
    schedulePoll();
  }

  function enterRoom(room) {
    stopOnline();
    overlaySeen = null;
    history.replaceState(null, '', `#/oyna/${room.game}?otaq=${room.id}`);
    setRoom(room);
  }

  function onlineError(err) {
    if (err.code === 'NOT_AUTHENTICATED') {
      showMenu({ notice: 'Sessiyanın müddəti bitib. Onlayn oyuna davam etmək üçün yenidən daxil ol.' });
      return;
    }
    toast(err.message, { tone: 'error' });
  }

  async function createRoom() {
    try {
      const data = await post('/api/rooms', { action: 'create', game: gameId, ...(variants ? { variant } : {}) });
      enterRoom(data.room);
    } catch (err) { onlineError(err); }
  }

  async function joinRoom(code) {
    try {
      const data = await post('/api/rooms', { action: 'join', code });
      enterRoom(data.room);
    } catch (err) {
      if (mode === 'menu') onlineError(err);
      else showMenu({ notice: err.message, code });
    }
  }

  async function openRoom(id) {
    try {
      const data = await get(`/api/rooms?id=${encodeURIComponent(id)}`);
      enterRoom(data.room);
    } catch (err) {
      showMenu({ notice: err.code === 'ROOM_NOT_FOUND' ? 'Otaq tapılmadı və ya artıq silinib.' : err.message });
    }
  }

  async function refresh() {
    if (!online || !online.room) return;
    try {
      const data = await get(`/api/rooms?id=${online.room.id}`);
      setRoom(data.room);
    } catch (err) { onlineError(err); }
  }

  async function send(body) {
    if (!online || !online.room || online.busy) return;
    online.busy = true;
    clearTimeout(online.timer);
    try {
      const data = await post('/api/rooms', { ...body, id: online.room.id, version: online.room.version });
      online.busy = false;
      setRoom(data.room);
    } catch (err) {
      online.busy = false;
      if (['VERSION_CONFLICT', 'NOT_YOUR_TURN', 'GAME_NOT_ACTIVE'].includes(err.code)) {
        toast(err.message);
        await refresh();
      } else {
        onlineError(err);
        if (online && online.room) setRoom(online.room); // put the board back
      }
    }
  }

  const onlineMove = (move) => send({ action: 'move', move });
  const onlineAction = (action) => send({ action });

  function schedulePoll() {
    if (!online) return;
    clearTimeout(online.timer);
    if (disposed || mode !== 'online' || !online.room) return;
    const r = online.room;
    const idle = Date.now() - online.changedAt;
    let delay;
    if (r.status === 'waiting') delay = idle < 60000 ? 2000 : 5000;
    else if (r.status === 'finished') delay = 6000;
    else if (r.turn === r.you) delay = 5000; // only resignations or claims can arrive now
    else delay = idle < 30000 ? 1500 : idle < 180000 ? 3000 : 6000;
    online.timer = setTimeout(poll, delay);
  }

  async function poll() {
    if (disposed || !online || !online.room || mode !== 'online') return;
    if (document.hidden || online.busy) return schedulePoll();
    const r = online.room;
    try {
      const data = await get(`/api/rooms?id=${r.id}&v=${r.version}`);
      if (!online || online.room !== r) return; // something newer arrived meanwhile
      if (data.changed) return setRoom(data.room);
      if (r.status === 'playing') renderActions(r);
    } catch (err) {
      if (err.code === 'NOT_AUTHENTICATED' || err.code === 'ROOM_NOT_FOUND') return onlineError(err);
    }
    schedulePoll();
  }

  const onVisible = () => { if (!document.hidden && mode === 'online') poll(); };
  document.addEventListener('visibilitychange', onVisible);

  // ---------------- start ----------------
  const roomId = query.get('otaq');
  const code = (query.get('kod') || '').trim().toUpperCase();
  if (roomId || CODE.test(code)) {
    mode = 'loading';
    stage.replaceChildren(h('div', { class: 'loading', role: 'status' }, 'Otaq açılır...'));
    whenSessionKnown().then((session) => {
      if (disposed) return;
      if (session.status !== 'auth') {
        showMenu({ notice: 'Onlayn oyuna qoşulmaq üçün hesabına daxil ol.', code: CODE.test(code) ? code : '' });
        return;
      }
      if (roomId) openRoom(roomId);
      else joinRoom(code);
    });
  } else {
    showMenu();
  }

  return () => {
    disposed = true;
    stopOnline();
    clearInterval(clockTimer);
    if (local) local.token = null;
    document.removeEventListener('visibilitychange', onVisible);
  };
}
