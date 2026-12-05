// VAZEDGAME — Domino computer opponent.
import { legalMoves, pips, openEnds } from './domino.js';

const numbers = (tile) => tile.split('-').map(Number);

/** Scores a placement: shed heavy tiles and doubles, keep ends we can follow. */
function score(s, p, move) {
  const [a, b] = numbers(move.tile);
  let v = pips(move.tile) * 2;
  if (a === b) v += 6;
  const rest = s.hands[p].filter((t) => t !== move.tile);
  const e = openEnds(s);
  let newEnd = a;
  if (e) {
    const matched = move.side === 'right' ? e.right : e.left;
    newEnd = a === matched ? b : a;
  }
  // Prefer leaving an end we still hold tiles for.
  v += rest.filter((t) => numbers(t).includes(newEnd)).length * 3;
  return v;
}

export function chooseMove(s, p = s.turn, { randomness = 0 } = {}) {
  const moves = legalMoves(s, p);
  if (moves.length === 0) return null;
  if (moves[0].type !== 'play') return moves[0];
  const scored = moves.map((m) => ({ m, v: score(s, p, m) })).sort((x, y) => y.v - x.v);
  const pool = randomness > 0 ? scored.filter((x) => x.v >= scored[0].v - randomness) : [scored[0]];
  return pool[Math.floor(Math.random() * pool.length)].m;
}

export const LEVELS = {
  easy: { randomness: 1000 },
  medium: { randomness: 6 },
  hard: { randomness: 0 },
};
