// VAZEDGAME — Nərd computer opponent. Enumerates every way to play the roll,
// scores the resulting positions with a hand-tuned heuristic and plays the
// best (or, on easier levels, one of the good) sequences.
import { legalMoves, applySingle, pipCount } from './nard.js';

const own = (s, p, i) => (p === 0 ? s.points[i] > 0 : s.points[i] < 0);
const opp = (s, p, i) => own(s, 1 - p, i);

/** Distance from the player's point of view (1 = nearest to bearing off). */
const pos = (p, i) => (p === 0 ? i + 1 : 24 - i);

function contact(s, p) {
  // Is there still a checker of p behind an opponent checker?
  let myBack = 0;
  let oppBack = 25;
  for (let i = 0; i < 24; i++) {
    if (own(s, p, i)) myBack = Math.max(myBack, pos(p, i));
    if (opp(s, p, i)) oppBack = Math.min(oppBack, pos(p, i));
  }
  if (s.bar[p] || s.bar[1 - p]) return true;
  return myBack > 25 - oppBack;
}

export function evaluate(s, p) {
  const q = 1 - p;
  if (s.off[p] === 15) return 10000;
  let score = (pipCount(s, q) - pipCount(s, p)) * 1.2 + s.off[p] * 6 - s.off[q] * 6;
  if (!contact(s, p)) return score; // pure race
  score += s.bar[q] * 18 - s.bar[p] * 22;

  let prime = 0;
  for (let i = 0; i < 24; i++) {
    const n = Math.abs(s.points[i]);
    if (own(s, p, i)) {
      const d = pos(p, i);
      if (n >= 2) {
        score += d <= 6 ? 7 : d <= 9 ? 4 : 2;
        prime++;
        if (prime >= 3) score += prime * 2;
      } else {
        prime = 0;
        // Blot: how many opponent checkers (and bar) can hit it with one die or two?
        let threat = s.bar[q] > 0 && d >= 19 ? 1 : 0;
        for (let j = 0; j < 24; j++) {
          if (!opp(s, p, j)) continue;
          const dist = p === 0 ? i - j : j - i; // opponent moves towards our high points
          if (dist > 0 && dist <= 12) threat += dist <= 6 ? 2 : 1;
        }
        score -= threat * (d <= 6 ? 4 : 3);
      }
    } else {
      prime = 0;
    }
  }
  return score;
}

/** All distinct end positions reachable with this roll, with their move lists. */
export function sequences(s) {
  const out = new Map();
  const walk = (state, moves) => {
    const legal = legalMoves(state);
    if (legal.length === 0 || state.turn !== s.turn) {
      const key = `${state.points}|${state.bar}|${state.off}`;
      if (!out.has(key)) out.set(key, { moves, state });
      return;
    }
    for (const m of legal) {
      const n = applySingle(state, m);
      if (n.off[s.turn] === 15) {
        out.set(`win|${moves.length}`, { moves: [...moves, m], state: n });
        continue;
      }
      walk(n, [...moves, m]);
    }
  };
  walk(s, []);
  return [...out.values()];
}

export function chooseTurn(s, { randomness = 0 } = {}) {
  const options = sequences(s);
  if (options.length === 0) return [];
  const p = s.turn;
  const scored = options.map((o) => ({ ...o, score: evaluate(o.state, p) })).sort((a, b) => b.score - a.score);
  const pool = randomness > 0 ? scored.filter((o) => o.score >= scored[0].score - randomness) : [scored[0]];
  return pool[Math.floor(Math.random() * pool.length)].moves;
}

export const LEVELS = {
  easy: { randomness: 40 },
  medium: { randomness: 8 },
  hard: { randomness: 0 },
};
