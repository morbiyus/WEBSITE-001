// VAZEDGAME — Şahmat board: click (or Enter) a piece, then a highlighted square.
// Arrow keys move between squares. The board turns around for black.
import { h } from '../../lib/dom.js';
import * as chess from '../../engines/chess.js';
import { pieceSvg, PIECE_NAMES } from './art.js';

const FILES = 'abcdefgh';
const PROMOTIONS = ['q', 'r', 'b', 'n'];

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

  function build(flip) {
    flipped = flip;
    squares.clear();
    const rows = [];
    for (let r = 0; r < 8; r++) {
      const rank = flip ? r + 1 : 8 - r;
      const row = h('div', { class: 'chess-row', role: 'row' });
      for (let f = 0; f < 8; f++) {
        const file = flip ? FILES[7 - f] : FILES[f];
        const name = `${file}${rank}`;
        const btn = h('button', {
          type: 'button', role: 'gridcell', tabindex: '-1',
          class: ['chess-sq', (FILES.indexOf(file) + rank) % 2 === 0 ? 'is-light' : 'is-dark'],
          dataset: { sq: name },
          onClick: () => press(name),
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
        }, pieceSvg(white ? p.toUpperCase() : p));
      })),
      h('button', { type: 'button', class: 'btn btn-quiet btn-small', onClick: () => { promo.hidden = true; selected = null; paint(); } }, 'Ləğv et'));
    promo.hidden = false;
    promo.querySelector('button').focus();
  }

  function commit(move) {
    selected = null;
    // Show the move at once; the game confirms it (or puts the board back).
    pos = chess.makeMove(pos, move);
    lastMove = chess.moveToUci(move);
    legal = [];
    paint();
    onMove({ type: 'move', uci: chess.moveToUci(move) });
  }

  function paint() {
    const targets = new Set(selected ? legal.filter((m) => chess.squareName(m.from) === selected).map((m) => chess.squareName(m.to)) : []);
    const movable = new Set(legal.map((m) => chess.squareName(m.from)));
    const checkSq = chess.inCheck(pos) ? findKing(pos.turn) : null;
    const last = lastMove ? [lastMove.slice(0, 2), lastMove.slice(2, 4)] : [];
    for (const [name, btn] of squares) {
      const piece = chess.pieceAt(pos, name);
      const old = btn.querySelector('.piece');
      if (old) old.remove();
      if (piece) btn.insertBefore(pieceSvg(piece), btn.firstChild);
      btn.classList.toggle('is-selected', name === selected);
      btn.classList.toggle('is-target', targets.has(name));
      btn.classList.toggle('is-capture', targets.has(name) && Boolean(piece));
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
      const flip = c.you === 1;
      if (flipped !== flip) {
        build(flip);
        focusName = flip ? 'e7' : 'e2';
      }
      pos = chess.fromFEN(view.fen);
      lastMove = view.lastMove || null;
      const mineToMove = (pos.turn === 'w' ? 0 : 1) === c.you;
      legal = c.canMove && mineToMove ? chess.generateMoves(pos) : [];
      if (!legal.length) selected = null;
      promo.hidden = true;
      paint();
      renderMoves(view.moves || []);
    },
    describeTurn(view) {
      const p = chess.fromFEN(view.fen);
      return chess.inCheck(p) ? 'Şah!' : '';
    },
  };
}
