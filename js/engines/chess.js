// VAZEDGAME — chess rules engine (no DOM; shared by the browser and the API).
//
// 0x88 board: square index = rank * 16 + file, rank 0 = white's first rank.
// Pieces are FEN letters: uppercase = white, lowercase = black.
// Moves travel as UCI strings ("e2e4", "e7e8q") between client and server.

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const N = 16; const S = -16; const E = 1; const W = -1;
const KNIGHT = [33, 31, 18, 14, -33, -31, -18, -14];
const KING = [N, S, E, W, N + E, N + W, S + E, S + W];
const BISHOP = [N + E, N + W, S + E, S + W];
const ROOK = [N, S, E, W];

const onBoard = (sq) => (sq & 0x88) === 0;
const fileOf = (sq) => sq & 7;
const rankOf = (sq) => sq >> 4;
const colorOf = (p) => (p === p.toUpperCase() ? 'w' : 'b');
const other = (c) => (c === 'w' ? 'b' : 'w');

export function squareName(sq) {
  return 'abcdefgh'[fileOf(sq)] + (rankOf(sq) + 1);
}
export function squareIndex(name) {
  const f = 'abcdefgh'.indexOf(name[0]);
  const r = Number(name[1]) - 1;
  if (f < 0 || !(r >= 0 && r < 8) || name.length !== 2) return -1;
  return r * 16 + f;
}

export function fromFEN(fen = START_FEN) {
  const [placement, turn, castling, ep, half, full] = fen.trim().split(/\s+/);
  const board = new Array(128).fill(null);
  const rows = placement.split('/');
  if (rows.length !== 8) throw new Error('bad FEN');
  rows.forEach((row, i) => {
    let file = 0;
    const rank = 7 - i;
    for (const ch of row) {
      if (/\d/.test(ch)) file += Number(ch);
      else board[rank * 16 + file++] = ch;
    }
  });
  return {
    board,
    turn: turn === 'b' ? 'b' : 'w',
    castling: castling === '-' ? '' : castling,
    ep: ep && ep !== '-' ? squareIndex(ep) : -1,
    half: Number(half) || 0,
    full: Number(full) || 1,
    history: [],
  };
}

export function toFEN(s) {
  const rows = [];
  for (let rank = 7; rank >= 0; rank--) {
    let row = '';
    let empty = 0;
    for (let file = 0; file < 8; file++) {
      const p = s.board[rank * 16 + file];
      if (!p) empty++;
      else {
        if (empty) row += empty;
        empty = 0;
        row += p;
      }
    }
    rows.push(row + (empty || ''));
  }
  return `${rows.join('/')} ${s.turn} ${s.castling || '-'} ${s.ep >= 0 ? squareName(s.ep) : '-'} ${s.half} ${s.full}`;
}

/** Position key for repetition detection (placement, turn, castling, ep). */
function positionKey(s) {
  return toFEN(s).split(' ').slice(0, 4).join(' ');
}

function kingSquare(board, color) {
  const k = color === 'w' ? 'K' : 'k';
  for (let sq = 0; sq < 128; sq++) if (onBoard(sq) && board[sq] === k) return sq;
  return -1;
}

export function isAttacked(board, sq, by) {
  // pawns
  const pawn = by === 'w' ? 'P' : 'p';
  const dir = by === 'w' ? -16 : 16; // squares a pawn of `by` attacks from
  for (const d of [dir - 1, dir + 1]) {
    const from = sq + d;
    if (onBoard(from) && board[from] === pawn) return true;
  }
  for (const d of KNIGHT) {
    const from = sq + d;
    if (onBoard(from) && board[from] === (by === 'w' ? 'N' : 'n')) return true;
  }
  for (const d of KING) {
    const from = sq + d;
    if (onBoard(from) && board[from] === (by === 'w' ? 'K' : 'k')) return true;
  }
  const slide = (dirs, pieces) => dirs.some((d) => {
    let from = sq + d;
    while (onBoard(from)) {
      const p = board[from];
      if (p) return colorOf(p) === by && pieces.includes(p.toLowerCase());
      from += d;
    }
    return false;
  });
  return slide(BISHOP, ['b', 'q']) || slide(ROOK, ['r', 'q']);
}

export function inCheck(s, color = s.turn) {
  return isAttacked(s.board, kingSquare(s.board, color), other(color));
}

function pseudoMoves(s) {
  const moves = [];
  const { board, turn } = s;
  const add = (from, to, flags = '', promotion = '') => moves.push({ from, to, piece: board[from], captured: board[to] || (flags === 'e' ? (turn === 'w' ? 'p' : 'P') : null), flags, promotion });
  for (let from = 0; from < 128; from++) {
    if (!onBoard(from)) { from += 7; continue; }
    const p = board[from];
    if (!p || colorOf(p) !== turn) continue;
    const type = p.toLowerCase();
    if (type === 'p') {
      const fwd = turn === 'w' ? N : S;
      const startRank = turn === 'w' ? 1 : 6;
      const lastRank = turn === 'w' ? 7 : 0;
      const one = from + fwd;
      const pushPromo = (to, flags) => {
        if (rankOf(to) === lastRank) ['q', 'r', 'b', 'n'].forEach((pr) => add(from, to, flags, pr));
        else add(from, to, flags);
      };
      if (onBoard(one) && !board[one]) {
        pushPromo(one, '');
        const two = one + fwd;
        if (rankOf(from) === startRank && !board[two]) add(from, two, 'b');
      }
      for (const d of [fwd - 1, fwd + 1]) {
        const to = from + d;
        if (!onBoard(to)) continue;
        if (board[to] && colorOf(board[to]) !== turn) pushPromo(to, 'c');
        else if (to === s.ep) add(from, to, 'e');
      }
    } else if (type === 'n' || type === 'k') {
      for (const d of type === 'n' ? KNIGHT : KING) {
        const to = from + d;
        if (!onBoard(to)) continue;
        if (!board[to]) add(from, to);
        else if (colorOf(board[to]) !== turn) add(from, to, 'c');
      }
      if (type === 'k') {
        const rank = turn === 'w' ? 0 : 112;
        const enemy = other(turn);
        const can = (flag) => s.castling.includes(turn === 'w' ? flag.toUpperCase() : flag);
        if (from === rank + 4 && !isAttacked(board, from, enemy)) {
          if (can('k') && !board[rank + 5] && !board[rank + 6] && board[rank + 7] === (turn === 'w' ? 'R' : 'r')
            && !isAttacked(board, rank + 5, enemy) && !isAttacked(board, rank + 6, enemy)) add(from, rank + 6, 'k');
          if (can('q') && !board[rank + 3] && !board[rank + 2] && !board[rank + 1] && board[rank] === (turn === 'w' ? 'R' : 'r')
            && !isAttacked(board, rank + 3, enemy) && !isAttacked(board, rank + 2, enemy)) add(from, rank + 2, 'q');
        }
      }
    } else {
      const dirs = type === 'b' ? BISHOP : type === 'r' ? ROOK : KING;
      for (const d of dirs) {
        let to = from + d;
        while (onBoard(to)) {
          if (!board[to]) add(from, to);
          else {
            if (colorOf(board[to]) !== turn) add(from, to, 'c');
            break;
          }
          to += d;
        }
      }
    }
  }
  return moves;
}

/** Applies a move object (from generateMoves) and returns a new state. */
export function makeMove(s, m) {
  const board = s.board.slice();
  const turn = s.turn;
  board[m.to] = m.promotion ? (turn === 'w' ? m.promotion.toUpperCase() : m.promotion) : board[m.from];
  board[m.from] = null;
  if (m.flags === 'e') board[m.to + (turn === 'w' ? S : N)] = null;
  if (m.flags === 'k') { board[m.to - 1] = board[m.to + 1]; board[m.to + 1] = null; }
  if (m.flags === 'q') { board[m.to + 1] = board[m.to - 2]; board[m.to - 2] = null; }

  let castling = s.castling;
  const strip = (chars) => { for (const c of chars) castling = castling.replace(c, ''); };
  if (m.piece === 'K') strip('KQ');
  if (m.piece === 'k') strip('kq');
  const rookSquares = { 0: 'Q', 7: 'K', 112: 'q', 119: 'k' };
  if (rookSquares[m.from] !== undefined) strip(rookSquares[m.from]);
  if (rookSquares[m.to] !== undefined) strip(rookSquares[m.to]);

  const next = {
    board,
    turn: other(turn),
    castling,
    ep: m.flags === 'b' ? m.from + (turn === 'w' ? N : S) : -1,
    half: m.piece.toLowerCase() === 'p' || m.captured ? 0 : s.half + 1,
    full: turn === 'b' ? s.full + 1 : s.full,
    history: s.history,
  };
  return next;
}

export function generateMoves(s) {
  const mover = s.turn;
  return pseudoMoves(s).filter((m) => !inCheck(makeMove(s, m), mover));
}

export function moveToUci(m) {
  return squareName(m.from) + squareName(m.to) + (m.promotion || '');
}

/** Short algebraic notation for the move list (computed before the move). */
export function moveToSan(s, m) {
  if (m.flags === 'k') return withCheck('O-O');
  if (m.flags === 'q') return withCheck('O-O-O');
  const type = m.piece.toUpperCase();
  let san = '';
  if (type !== 'P') {
    san += type;
    const rivals = generateMoves(s).filter((o) => o.to === m.to && o.from !== m.from && o.piece === m.piece);
    if (rivals.length) {
      const sameFile = rivals.some((o) => fileOf(o.from) === fileOf(m.from));
      const sameRank = rivals.some((o) => rankOf(o.from) === rankOf(m.from));
      if (!sameFile) san += squareName(m.from)[0];
      else if (!sameRank) san += squareName(m.from)[1];
      else san += squareName(m.from);
    }
  }
  if (m.captured) san += (type === 'P' ? squareName(m.from)[0] : '') + 'x';
  san += squareName(m.to);
  if (m.promotion) san += '=' + m.promotion.toUpperCase();
  return withCheck(san);

  function withCheck(text) {
    const after = makeMove(s, m);
    if (!inCheck(after)) return text;
    return text + (generateMoves(after).length ? '+' : '#');
  }
}

function insufficientMaterial(board) {
  const pieces = [];
  for (let sq = 0; sq < 128; sq++) if (onBoard(sq) && board[sq] && board[sq].toLowerCase() !== 'k') pieces.push({ p: board[sq], sq });
  if (pieces.length === 0) return true;
  if (pieces.length === 1 && 'bn'.includes(pieces[0].p.toLowerCase())) return true;
  // only bishops, all on the same square colour
  if (pieces.every((x) => x.p.toLowerCase() === 'b')) {
    const shade = (sq) => (fileOf(sq) + rankOf(sq)) % 2;
    return pieces.every((x) => shade(x.sq) === shade(pieces[0].sq));
  }
  return false;
}

/**
 * Game status from the side to move:
 * { over, result: '1-0'|'0-1'|'1/2-1/2'|null, reason, check }
 */
export function status(s) {
  const moves = generateMoves(s);
  const check = inCheck(s);
  if (moves.length === 0) {
    if (check) return { over: true, result: s.turn === 'w' ? '0-1' : '1-0', reason: 'checkmate', check, winner: other(s.turn) };
    return { over: true, result: '1/2-1/2', reason: 'stalemate', check, winner: null };
  }
  if (insufficientMaterial(s.board)) return { over: true, result: '1/2-1/2', reason: 'material', check, winner: null };
  if (s.half >= 100) return { over: true, result: '1/2-1/2', reason: 'fifty', check, winner: null };
  const key = positionKey(s);
  if (s.history.filter((k) => k === key).length >= 2) return { over: true, result: '1/2-1/2', reason: 'repetition', check, winner: null };
  return { over: false, result: null, reason: null, check, winner: null };
}

/**
 * Plays a UCI move if it is legal. Returns { state, san, move } or null.
 * `history` keeps the position keys before each move (for repetition).
 */
export function playUci(s, uci) {
  if (typeof uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
  const move = generateMoves(s).find((m) => moveToUci(m) === uci);
  if (!move) return null;
  const san = moveToSan(s, move);
  const next = makeMove(s, move);
  next.history = [...s.history, positionKey(s)];
  return { state: next, san, move };
}

export function newGame() {
  return fromFEN(START_FEN);
}

/** Serializable form used in rooms: FEN + repetition history + SAN list. */
export function serialize(s, sanList = []) {
  return { fen: toFEN(s), history: s.history.slice(-120), moves: sanList };
}
export function deserialize(data) {
  const s = fromFEN(data.fen);
  s.history = Array.isArray(data.history) ? data.history : [];
  return s;
}

export function pieceAt(s, name) {
  return s.board[squareIndex(name)] || null;
}

/** Counts leaf nodes to a depth (rules self-test, used by unit tests). */
export function perft(s, depth) {
  if (depth === 0) return 1;
  const moves = generateMoves(s);
  if (depth === 1) return moves.length;
  let n = 0;
  for (const m of moves) n += perft(makeMove(s, m), depth - 1);
  return n;
}

export { START_FEN };
