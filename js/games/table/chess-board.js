// VAZEDGAME — Şahmat board: click (or Enter) a piece, then a highlighted square.
// Arrow keys move between squares. The board turns so that ctx.side sits at the
// bottom. The board and the pieces are pictures (img/chess/) taken by one camera that looks down
// at 53 degrees: the lower rows stand in front and are painted last.
import { h } from '../../lib/dom.js';
import * as chess from '../../engines/chess.js';
import { pieceArt, CHESS_PICTURES, PIECE_NAMES } from './art.js';

const FILES = 'abcdefgh';
const PROMOTIONS = ['q', 'r', 'b', 'n'];
const GLIDE = 260;
/** How far a piece reaches up from the middle of its square, and half its width there (in squares). */
const REACH = { k: [1.19, 0.2], q: [1, 0.22], b: [0.82, 0.15], n: [0.76, 0.27], r: [0.88, 0.22], p: [0.57, 0.13] };
const motionOK = () => typeof Element.prototype.animate === 'function'
  && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function describe(piece) {
  if (!piece) return 'boş';
  return `${piece === piece.toUpperCase() ? 'ağ' : 'qara'} ${PIECE_NAMES[piece.toLowerCase()]}`;
}

export function createChessBoard({ onMove }) {
  const grid = h('div', { class: 'chess-grid', role: 'grid', 'aria-label': 'Şahmat taxtası' });
  const promo = h('div', { class: 'chess-promo', hidden: true, role: 'dialog', 'aria-label': 'Piyadanı nəyə çevirək?' });
  const el = h('div', { class: 'chess-board' }, grid, promo);
  const movesList = h('ol', { class: 'move-list' });
  const side = h('section', { class: 'side-block', 'aria-labelledby': 'chess-moves-title' },
    h('h3', { id: 'chess-moves-title' }, 'Gedişlər'), movesList);

  let pos = null;
  let ctx = { you: 0, canMove: false };
  let legal = [];
  let selected = null;
  let flipped = null;
  let focusName = 'e2';
  let lastMove = null;
  const squares = new Map();
  const shown = new Map();  // the piece standing on each square right now
  let landing = null;       // resolves when the piece in the air has landed
  // Loaded while the player is still choosing a mode, so the board never flashes empty.
  CHESS_PICTURES.forEach((src) => { new Image().src = src; });

  function build(flip) {
    flipped = flip;
    squares.clear();
    shown.clear();
    const rows = [];
    for (let r = 0; r < 8; r++) {
      const rank = flip ? r + 1 : 8 - r;
      const row = h('div', { class: 'chess-row', role: 'row' });
      for (let f = 0; f < 8; f++) {
        const file = flip ? FILES[7 - f] : FILES[f];
        const name = `${file}${rank}`;
        const btn = h('button', {
          type: 'button', role: 'gridcell', tabindex: '-1',
          class: 'chess-sq',
          dataset: { sq: name },
          onClick: (e) => press(aimedAt(name, e)),
        });
        if (f === 0) btn.appendChild(h('span', { class: 'coord coord-rank', 'aria-hidden': 'true' }, String(rank)));
        if (r === 7) btn.appendChild(h('span', { class: 'coord coord-file', 'aria-hidden': 'true' }, file));
        squares.set(name, btn);
        row.appendChild(btn);
      }
      rows.push(row);
    }
    grid.replaceChildren(...rows);
  }

  grid.addEventListener('keydown', (e) => {
    const steps = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    const step = steps[e.key];
    if (!step) {
      if (e.key === 'Escape') { selected = null; paint(); }
      return;
    }
    e.preventDefault();
    const dir = flipped ? -1 : 1;
    const f = FILES.indexOf(focusName[0]) + step[0] * dir;
    const r = Number(focusName[1]) + step[1] * dir;
    if (f < 0 || f > 7 || r < 1 || r > 8) return;
    focusName = `${FILES[f]}${r}`;
    paint();
    squares.get(focusName).focus();
  });

  const targetsOf = (from) => new Set(from ? legal.filter((m) => chess.squareName(m.from) === from).map((m) => chess.squareName(m.to)) : []);
  /** Where a square is on the screen: column and row from the top left. */
  const spot = (name) => {
    const f = FILES.indexOf(name[0]);
    const r = 8 - Number(name[1]);
    return flipped ? [7 - f, 7 - r] : [f, r];
  };
  /** The square just in front of this one (below it on the screen), if any. */
  function inFront(name) {
    const r = Number(name[1]) + (flipped ? 1 : -1);
    return r >= 1 && r <= 8 ? `${name[0]}${r}` : null;
  }

  /** A tall piece hides part of the square behind it: a tap on its head means the piece, not that square. */
  function aimedAt(name, e) {
    const front = inFront(name);
    const piece = e.detail && front && front !== selected && chess.pieceAt(pos, front); // detail is 0 for the keyboard
    if (!piece) return name;
    if (!targetsOf(selected).has(front) && !legal.some((m) => chess.squareName(m.from) === front)) return name;
    const box = squares.get(name).getBoundingClientRect();
    const [top, half] = REACH[piece.toLowerCase()];
    const x = Math.abs((e.clientX - box.left) / box.width - 0.5);
    const y = (box.bottom - e.clientY) / box.height + 0.5;
    return x <= half && y <= top ? front : name;
  }

  function press(name) {
    focusName = name;
    if (!ctx.canMove) return;
    const from = selected;
    if (from && from !== name) {
      const options = legal.filter((m) => chess.squareName(m.from) === from && chess.squareName(m.to) === name);
      if (options.length === 1) return commit(options[0]);
      if (options.length > 1) return askPromotion(options);
    }
    const piece = chess.pieceAt(pos, name);
    const mine = piece && (piece === piece.toUpperCase() ? 0 : 1) === ctx.you;
    selected = mine && from !== name && legal.some((m) => chess.squareName(m.from) === name) ? name : null;
    paint();
  }

  function askPromotion(options) {
    const white = ctx.you === 0;
    promo.replaceChildren(
      h('p', { class: 'chess-promo-title' }, 'Piyadanı nəyə çevirək?'),
      h('div', { class: 'chess-promo-options' }, PROMOTIONS.map((p) => {
        const move = options.find((m) => m.promotion === p);
        return h('button', {
          type: 'button', class: 'chess-promo-btn', 'aria-label': PIECE_NAMES[p],
          onClick: () => { promo.hidden = true; commit(move); },
        }, pieceArt(white ? p.toUpperCase() : p));
      })),
      h('button', { type: 'button', class: 'btn btn-quiet btn-small', onClick: () => { promo.hidden = true; selected = null; paint(); } }, 'Ləğv et'));
    promo.hidden = false;
    promo.querySelector('button').focus();
  }

  function commit(move) {
    selected = null;
    // Show the move at once; the game confirms it (or puts the board back).
    const slides = slidesOf(pos, chess.moveToUci(move));
    pos = chess.makeMove(pos, move);
    lastMove = chess.moveToUci(move);
    legal = [];
    paint(slides, true);
    onMove({ type: 'move', uci: chess.moveToUci(move) });
  }

  /** The pieces that slide in a move, as square they reach → square they leave: the mover, and the rook when castling. */
  function slidesOf(before, uci) {
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const slides = new Map([[to, from]]);
    const castles = /^[Kk]$/.test(chess.pieceAt(before, from) || '') && from[0] === 'e';
    if (castles && to[0] === 'g') slides.set(`f${to[1]}`, `h${to[1]}`);
    if (castles && to[0] === 'c') slides.set(`d${to[1]}`, `a${to[1]}`);
    return slides;
  }

  /** Puts the pieces where `pos` has them. Pieces in `slides` glide there, and what they take fades out. */
  function setPieces(slides, lifted) {
    const move = slides && motionOK();
    for (const [name, btn] of squares) {
      const piece = chess.pieceAt(pos, name);
      if ((shown.get(name) || null) === piece) continue;
      btn.querySelectorAll('.piece').forEach((old) => {
        if (move && ![...slides.values()].includes(name)) fadeOut(old);
        else old.remove();
      });
      shown.set(name, piece);
      if (!piece) continue;
      const art = pieceArt(piece, 1 + (FILES.indexOf(name[0]) % 2));
      btn.insertBefore(art, btn.firstChild);
      if (move && slides.has(name)) glide(art, slides.get(name), name, lifted);
    }
    if (!move) return;
    const done = new Promise((ok) => { setTimeout(ok, GLIDE); }).then(() => { if (landing === done) landing = null; });
    landing = done;
  }

  function fadeOut(art) {
    art.classList.add('is-taken');
    art.animate([{ opacity: 1 }, { opacity: 0 }], { duration: GLIDE * 0.8, fill: 'forwards' });
    setTimeout(() => art.remove(), GLIDE);
  }

  function glide(art, from, to, lifted) {
    const [x0, y0] = spot(from);
    const [x1, y1] = spot(to);
    const [shadow, body] = art.children;
    const time = { duration: GLIDE, easing: 'cubic-bezier(0.35, 0, 0.25, 1)' };
    const up = (rest, raised) => [lifted ? raised : rest, { ...raised, offset: 0.3 }, { ...raised, offset: 0.65 }, rest];
    art.classList.add('is-gliding');
    art.animate([{ transform: `translate(${(x0 - x1) * 100}%, ${(y0 - y1) * 100}%)` }, { transform: 'none' }], time);
    body.animate(up({ transform: 'none' }, { transform: 'translateY(-7%)' }), GLIDE);
    shadow.animate(up({ transform: 'none', opacity: 1 }, { transform: 'translate(3.5%, 1.5%)', opacity: 0.8 }), GLIDE);
    setTimeout(() => art.classList.remove('is-gliding'), GLIDE);
  }

  function paint(slides = null, lifted = false) {
    const targets = targetsOf(selected);
    const movable = new Set(legal.map((m) => chess.squareName(m.from)));
    const checkSq = chess.inCheck(pos) ? findKing(pos.turn) : null;
    const last = lastMove ? [lastMove.slice(0, 2), lastMove.slice(2, 4)] : [];
    setPieces(slides, lifted);
    for (const [name, btn] of squares) {
      const piece = chess.pieceAt(pos, name);
      btn.classList.toggle('is-selected', name === selected);
      btn.classList.toggle('is-target', targets.has(name));
      btn.classList.toggle('is-capture', targets.has(name) && Boolean(piece));
      btn.classList.toggle('is-hidden-behind', targets.has(name) && /^[kq]$/i.test(shown.get(inFront(name)) || ''));
      btn.classList.toggle('is-last', last.includes(name));
      btn.classList.toggle('is-check', name === checkSq);
      btn.classList.toggle('is-movable', !selected && movable.has(name));
      btn.tabIndex = name === focusName ? 0 : -1;
      const extra = targets.has(name) ? ', gediş mümkündür' : name === selected ? ', seçilib' : '';
      btn.setAttribute('aria-label', `${name}, ${describe(piece)}${extra}`);
    }
  }

  function findKing(color) {
    const k = color === 'w' ? 'K' : 'k';
    for (const [name] of squares) if (chess.pieceAt(pos, name) === k) return name;
    return null;
  }

  function renderMoves(sans) {
    const items = [];
    for (let i = 0; i < sans.length; i += 2) {
      items.push(h('li', null, h('span', { class: 'move-w' }, sans[i]), sans[i + 1] ? h('span', { class: 'move-b' }, sans[i + 1]) : null));
    }
    movesList.replaceChildren(...items);
    if (!items.length) movesList.appendChild(h('li', { class: 'move-empty' }, 'Hələ gediş yoxdur.'));
    movesList.scrollTop = movesList.scrollHeight;
  }

  return {
    el,
    side,
    render(view, c) {
      ctx = c;
      const flip = (c.side ?? c.you) === 1;
      const turned = flipped !== flip;
      const focused = turned && grid.contains(document.activeElement);
      if (turned) {
        build(flip);
        focusName = flip ? 'e7' : 'e2';
      }
      // The opponent's move glides; a first look, a reload or a board put back does not.
      const played = pos && view.lastMove ? chess.playUci(pos, view.lastMove) : null;
      const slides = played && chess.toFEN(played.state).split(' ')[0] === view.fen.split(' ')[0] ? slidesOf(pos, view.lastMove) : null;
      pos = chess.fromFEN(view.fen);
      lastMove = view.lastMove || null;
      const mineToMove = (pos.turn === 'w' ? 0 : 1) === c.you;
      legal = c.canMove && mineToMove ? chess.generateMoves(pos) : [];
      if (!legal.length) selected = null;
      promo.hidden = true;
      paint(slides);
      if (focused) squares.get(focusName).focus({ preventScroll: true });
      renderMoves(view.moves || []);
      return landing;
    },
    describeTurn(view) {
      const p = chess.fromFEN(view.fen);
      return chess.inCheck(p) ? 'Şah!' : '';
    },
  };
}
