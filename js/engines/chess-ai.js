// VAZEDGAME — chess computer opponent: negamax with alpha-beta, quiescence
// search on captures, MVV-LVA move ordering and piece-square tables.
import { generateMoves, makeMove, inCheck, moveToUci } from './chess.js';

const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

// Piece-square tables from white's point of view, rank 8 first (index 0 = a8).
const PST = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
    0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
};

function pstIndex(sq, color) {
  const file = sq & 7;
  const rank = sq >> 4;
  return color === 'w' ? (7 - rank) * 8 + file : rank * 8 + file;
}

/** Static evaluation from the side to move's point of view. */
export function evaluate(s) {
  let score = 0;
  for (let sq = 0; sq < 128; sq++) {
    if (sq & 0x88) { sq += 7; continue; }
    const p = s.board[sq];
    if (!p) continue;
    const type = p.toLowerCase();
    const color = p === type ? 'b' : 'w';
    const v = VALUE[type] + PST[type][pstIndex(sq, color)];
    score += color === 'w' ? v : -v;
  }
  return s.turn === 'w' ? score : -score;
}

function orderMoves(moves) {
  return moves
    .map((m) => ({ m, k: (m.captured ? 10 * VALUE[m.captured.toLowerCase()] - VALUE[m.piece.toLowerCase()] : 0) + (m.promotion ? 800 : 0) }))
    .sort((a, b) => b.k - a.k)
    .map((x) => x.m);
}

const MATE = 100000;

export function chooseMove(s, { depth = 2, timeMs = 1500, randomness = 0 } = {}) {
  const deadline = Date.now() + timeMs;
  let nodes = 0;
  let stopped = false;

  function quiesce(state, alpha, beta, qdepth) {
    nodes++;
    const stand = evaluate(state);
    if (stand >= beta) return beta;
    if (alpha < stand) alpha = stand;
    if (qdepth <= 0) return alpha;
    const captures = orderMoves(generateMoves(state).filter((m) => m.captured || m.promotion));
    for (const m of captures) {
      const score = -quiesce(makeMove(state, m), -beta, -alpha, qdepth - 1);
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  function search(state, d, alpha, beta, ply) {
    if ((++nodes & 1023) === 0 && Date.now() > deadline) stopped = true;
    if (stopped) return 0;
    const moves = generateMoves(state);
    if (moves.length === 0) return inCheck(state) ? -MATE + ply : 0;
    if (state.half >= 100) return 0;
    if (d === 0) return quiesce(state, alpha, beta, 4);
    for (const m of orderMoves(moves)) {
      const score = -search(makeMove(state, m), d - 1, -beta, -alpha, ply + 1);
      if (stopped) return 0;
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  const rootMoves = orderMoves(generateMoves(s));
  if (rootMoves.length === 0) return null;
  let best = rootMoves[0];
  // Iterative deepening: keep the best move from the last finished depth.
  for (let d = 1; d <= depth; d++) {
    let alpha = -Infinity;
    const scored = [];
    for (const m of rootMoves) {
      // With a narrowed window, weaker root moves only return a bound equal
      // to the best score. Levels that pick among near-best moves need exact
      // scores, so they search every root move with the full window.
      const beta = randomness > 0 ? Infinity : -alpha;
      const score = -search(makeMove(s, m), d - 1, -Infinity, beta, 1);
      if (stopped) break;
      scored.push({ m, score });
      if (score > alpha) alpha = score;
    }
    if (stopped && scored.length < rootMoves.length) break;
    scored.sort((a, b) => b.score - a.score);
    // Easier levels sometimes pick among near-best moves.
    const pool = randomness > 0 ? scored.filter((x) => x.score >= scored[0].score - randomness) : [scored[0]];
    best = pool[Math.floor(Math.random() * pool.length)].m;
    rootMoves.sort((a, b) => (a === scored[0].m ? -1 : b === scored[0].m ? 1 : 0));
  }
  return moveToUci(best);
}

export const LEVELS = {
  easy: { depth: 1, timeMs: 400, randomness: 120 },
  medium: { depth: 2, timeMs: 1200, randomness: 25 },
  hard: { depth: 4, timeMs: 2500, randomness: 0 },
};
