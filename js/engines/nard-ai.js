// VAZEDGAME — Nərd computer opponent. Enumerates every way to play the roll,
// scores the resulting positions with a hand-tuned heuristic and plays the
// best (or, on easier levels, one of the good) sequences.
import { pipCount, sequences, uzunRoute, headOf } from './nard.js';

export { sequences };

const own = (s, p, i) => (p === 0 ? s.points[i] > 0 : s.points[i] < 0);
const opp = (s, p, i) => own(s, 1 - p, i);
const count = (s, i) => Math.abs(s.points[i]);

// ---------------------------------------------------------------- qısa nərd

/** Distance from the player's point of view (1 = nearest to bearing off). */
const pos = (p, i) => (p === 0 ? i + 1 : 24 - i);

/**
 * Can the two sides still hit each other? In p's distances p moves down
 * towards 1 and the opponent moves up towards 24, so they have passed each
 * other once p's last checker is nearer home than the opponent's last one.
 */
export function contact(s, p) {
  if (s.bar[p] || s.bar[1 - p]) return true;
  let myBack = 0;   // p's checker furthest from home
  let oppBack = 25; // the opponent's checker furthest from its home
  for (let i = 0; i < 24; i++) {
    if (own(s, p, i)) myBack = Math.max(myBack, pos(p, i));
    if (opp(s, p, i)) oppBack = Math.min(oppBack, pos(p, i));
  }
  return myBack > oppBack;
}

/** Pure race: every way to play the roll saves the same pips, so bring the furthest checkers home. */
function raceShape(s, p, distance) {
  let score = 0;
  for (let i = 0; i < 24; i++) {
    if (!own(s, p, i)) continue;
    const d = distance(i);
    score -= count(s, i) * (d * d * 0.02 + (d > 6 ? 2 : 0));
  }
  return score;
}

function evaluateQisa(s, p) {
  const q = 1 - p;
  let score = (pipCount(s, q) - pipCount(s, p)) * 1.2 + s.off[p] * 6 - s.off[q] * 6;
  if (!contact(s, p)) return score + raceShape(s, p, (i) => pos(p, i));
  score += s.bar[q] * 18 - s.bar[p] * 22;

  let prime = 0;
  for (let i = 0; i < 24; i++) {
    const n = count(s, i);
    if (own(s, p, i)) {
      const d = pos(p, i);
      if (n >= 2) {
        score += d <= 6 ? 7 : d <= 9 ? 4 : 2;
        prime++;
        if (prime >= 3) score += prime * 2;
      } else {
        prime = 0;
        // Blot: how many opponent checkers (and bar) can hit it with one die or two?
        // A checker on the bar enters in our home (distances 1..6): a direct shot.
        let threat = s.bar[q] > 0 && d <= 6 ? 2 : 0;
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

// ---------------------------------------------------------------- uzun nərd

/** The step of x's rearmost checker on its way round (24 when none is left). */
function rearmost(s, x) {
  let r = 24;
  for (let i = 0; i < 24; i++) if (own(s, x, i)) r = Math.min(r, uzunRoute(x, i));
  return r;
}

/**
 * How much x's points get in the way of the other side: every point still in
 * front of the other side's rearmost checker counts, a longer wall more.
 */
export function blocking(s, x) {
  const y = 1 - x;
  let score = 0;
  let run = 0;
  for (let r = rearmost(s, y) + 1; r < 24; r++) {
    if (own(s, x, uzunRoute(y, r))) {
      run++;
      score += 1.2 + (run - 1) * 1.6;
    } else {
      run = 0;
    }
  }
  return score;
}

function evaluateUzun(s, p) {
  const q = 1 - p;
  let score = (pipCount(s, q) - pipCount(s, p)) + s.off[p] * 6 - s.off[q] * 6;
  const mine = blocking(s, p);
  const theirs = blocking(s, q);
  if (mine === 0 && theirs === 0) return score + raceShape(s, p, (i) => 24 - uzunRoute(p, i));
  score += mine - theirs;
  const head = headOf(s, p);
  for (let i = 0; i < 24; i++) {
    if (!own(s, p, i)) continue;
    const n = count(s, i);
    if (i === head) score -= n * 1.5;          // get the checkers off the head
    else if (n > 4) score -= (n - 4) * 1.5;    // tall stacks are wasted checkers
  }
  return score;
}

export function evaluate(s, p) {
  if (s.off[p] === 15) return 10000;
  return s.variant === 'uzun' ? evaluateUzun(s, p) : evaluateQisa(s, p);
}

export function chooseTurn(s, { randomness = 0 } = {}) {
  const options = sequences(s);
  if (options.length === 0) return [];
  const p = s.turn;
  const scored = options.map((o) => ({ ...o, score: evaluate(o.state, p) })).sort((a, b) => b.score - a.score);
  // Equal scores are broken at random, not by move order (which favours one colour).
  const pool = scored.filter((o) => o.score >= scored[0].score - Math.max(randomness, 1e-9));
  return pool[Math.floor(Math.random() * pool.length)].moves;
}

export const LEVELS = {
  easy: { randomness: 40 },
  medium: { randomness: 8 },
  hard: { randomness: 0 },
};
