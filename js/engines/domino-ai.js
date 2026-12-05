// VAZEDGAME — Domino computer opponent (both rule sets). It sees only its own
// hand and the table; drawing from the bazar picks a random face-down tile.
import { legalMoves, pips, placements, play } from './domino.js';

const numbers = (tile) => tile.split('-').map(Number);

/** Scores a placement: points now (Telefon), shed heavy tiles, keep options. */
function score(s, p, move) {
  const [a, b] = numbers(move.tile);
  let v = pips(move.tile) * 2;
  if (a === b) v += 6;
  const after = play(s, p, move);
  if (!after) return -Infinity;
  if (after.lastScore && after.lastScore.player === p) v += after.lastScore.points * 3;
  if (after.winner === p) v += 10000;
  // Prefer leaving ends we can still follow next turn.
  const rest = after.hands[p];
  const view = { ...after, turn: p, lead: null };
  v += rest.filter((t) => placements(view, t).length > 0).length * 3;
  return v;
}

export function chooseMove(s, p = s.turn, { randomness = 0 } = {}) {
  const moves = legalMoves(s, p);
  if (moves.length === 0) return null;
  if (moves[0].type === 'draw') return { type: 'draw', index: Math.floor(Math.random() * s.boneyard.length) };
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
