// VAZEDGAME — Nərd (qısa nərd / backgammon) rules engine. No DOM; shared by
// the browser and the API. No doubling cube.
//
// points[i] > 0: player 0 checkers on point i; < 0: player 1 checkers.
// Player 0 moves from index 23 down to 0 (home 0..5) and bears off below 0.
// Player 1 moves from index 0 up to 23 (home 18..23) and bears off above 23.
// A single move is { from: 'bar' | 0..23, to: 0..23 | 'off', die }.

export const CHECKERS = 15;

export function newGame(roll) {
  const points = new Array(24).fill(0);
  points[23] = 2; points[12] = 5; points[7] = 3; points[5] = 5;
  points[0] = -2; points[11] = -5; points[16] = -3; points[18] = -5;
  const s = { points, bar: [0, 0], off: [0, 0], turn: 0, dice: [], rolled: [], winner: null, result: null, log: [] };
  return startTurn(s, 0, roll);
}

const sign = (p) => (p === 0 ? 1 : -1);
const own = (s, p, i) => (p === 0 ? s.points[i] > 0 : s.points[i] < 0);
const count = (s, i) => Math.abs(s.points[i]);

function clone(s) {
  return { ...s, points: s.points.slice(), bar: s.bar.slice(), off: s.off.slice(), dice: s.dice.slice(), rolled: s.rolled.slice(), log: s.log };
}

function allHome(s, p) {
  if (s.bar[p] > 0) return false;
  for (let i = 0; i < 24; i++) {
    if (!own(s, p, i)) continue;
    if (p === 0 && i > 5) return false;
    if (p === 1 && i < 18) return false;
  }
  return true;
}

/** Single-checker moves for one die value (ignores the max-dice rules). */
function movesForDie(s, p, die) {
  const res = [];
  const blocked = (i) => (p === 0 ? s.points[i] <= -2 : s.points[i] >= 2);
  if (s.bar[p] > 0) {
    const to = p === 0 ? 24 - die : die - 1;
    if (!blocked(to)) res.push({ from: 'bar', to, die });
    return res;
  }
  const home = allHome(s, p);
  for (let i = 0; i < 24; i++) {
    if (!own(s, p, i)) continue;
    const to = p === 0 ? i - die : i + die;
    if (to >= 0 && to <= 23) {
      if (!blocked(to)) res.push({ from: i, to, die });
    } else if (home) {
      const exact = p === 0 ? to === -1 : to === 24;
      // A larger die may bear off only the checker on the highest point.
      let highest = true;
      if (!exact) {
        if (p === 0) { for (let j = i + 1; j <= 5; j++) if (own(s, 0, j)) highest = false; }
        else { for (let j = i - 1; j >= 18; j--) if (own(s, 1, j)) highest = false; }
      }
      if (exact || highest) res.push({ from: i, to: 'off', die });
    }
  }
  return res;
}

/** Applies one single move (assumed legal) and returns a new state. */
export function applySingle(s, m) {
  const n = clone(s);
  const p = n.turn;
  if (m.from === 'bar') n.bar[p]--;
  else n.points[m.from] -= sign(p);
  if (m.to === 'off') n.off[p]++;
  else {
    if ((p === 0 && n.points[m.to] === -1) || (p === 1 && n.points[m.to] === 1)) {
      n.points[m.to] = 0;
      n.bar[1 - p]++;
    }
    n.points[m.to] += sign(p);
  }
  const k = n.dice.indexOf(m.die);
  n.dice.splice(k, 1);
  return n;
}

const keyOf = (s) => `${s.points.join(',')}|${s.bar}|${s.off}|${s.dice.slice().sort().join('')}`;

/** Largest number of dice that can still be used this turn. */
export function maxUsable(s, memo = new Map()) {
  if (s.dice.length === 0) return 0;
  const key = keyOf(s);
  if (memo.has(key)) return memo.get(key);
  let best = 0;
  for (const die of new Set(s.dice)) {
    for (const m of movesForDie(s, s.turn, die)) {
      best = Math.max(best, 1 + maxUsable(applySingle(s, m), memo));
      if (best === s.dice.length) break;
    }
    if (best === s.dice.length) break;
  }
  memo.set(key, best);
  return best;
}

/**
 * Legal single moves right now, given the dice still unused this turn.
 * Enforces "use as many dice as possible" and "if only one die of a
 * non-double roll can be used, use the larger one".
 */
export function legalMoves(s) {
  if (s.winner !== null || s.dice.length === 0) return [];
  const memo = new Map();
  const need = maxUsable(s, memo);
  if (need === 0) return [];
  let moves = [];
  for (const die of new Set(s.dice)) {
    for (const m of movesForDie(s, s.turn, die)) {
      if (1 + maxUsable(applySingle(s, m), memo) === need) moves.push(m);
    }
  }
  const [a, b] = s.rolled;
  if (need === 1 && s.dice.length === 2 && a !== b) {
    const larger = Math.max(a, b);
    if (moves.some((m) => m.die === larger)) moves = moves.filter((m) => m.die === larger);
  }
  return moves;
}

const sameMove = (x, y) => x.from === y.from && x.to === y.to && x.die === y.die;

/** Plays one single move if legal; finishes the turn when no dice remain usable. */
export function playSingle(s, m, roll) {
  const legal = legalMoves(s);
  const match = legal.find((x) => sameMove(x, m)) || legal.find((x) => x.from === m.from && x.to === m.to);
  if (!match) return null;
  let n = applySingle(s, match);
  if (n.off[n.turn] === CHECKERS) return finish(n, n.turn);
  if (legalMoves(n).length === 0 && roll) n = startTurn(n, 1 - n.turn, roll);
  return n;
}

/** True when the side to move has used every die it can. */
export function turnComplete(s) {
  return s.winner !== null || legalMoves(s).length === 0;
}

/** Plays a whole turn (server validation of an online move). */
export function playTurn(s, moves, roll) {
  if (!Array.isArray(moves) || moves.length > 4) return null;
  const mover = s.turn;
  let n = s;
  for (const m of moves) {
    if (n.turn !== mover || n.winner !== null) return null;
    const legal = legalMoves(n);
    const match = legal.find((x) => sameMove(x, m));
    if (!match) return null;
    n = applySingle(n, match);
    if (n.off[mover] === CHECKERS) return finish(n, mover);
  }
  if (legalMoves(n).length !== 0) return null; // must use every playable die
  return startTurn(n, 1 - mover, roll);
}

function finish(s, p) {
  const n = clone(s);
  n.winner = p;
  n.result = n.off[1 - p] === 0 ? 'mars' : 'normal';
  n.dice = [];
  return n;
}

/**
 * Starts `p`'s turn with a fresh roll. If that roll has no legal move, the
 * turn passes automatically (logged) and the opponent rolls.
 */
export function startTurn(s, p, roll) {
  let n = clone(s);
  for (let guard = 0; guard < 6; guard++) {
    const [a, b] = roll();
    n.turn = p;
    n.rolled = [a, b];
    n.dice = a === b ? [a, a, a, a] : [a, b];
    if (legalMoves(n).length > 0) return n;
    n.log = [...(n.log || []).slice(-9), { player: p, rolled: [a, b], passed: true }];
    p = 1 - p;
  }
  return n;
}

export function pipCount(s, p) {
  let pips = s.bar[p] * 25;
  for (let i = 0; i < 24; i++) if (own(s, p, i)) pips += count(s, i) * (p === 0 ? i + 1 : 24 - i);
  return pips;
}

export function randomRoll() {
  const r = () => 1 + Math.floor(Math.random() * 6);
  return [r(), r()];
}

/** Compact serialisable form. */
export function serialize(s) {
  return { points: s.points, bar: s.bar, off: s.off, turn: s.turn, dice: s.dice, rolled: s.rolled, winner: s.winner, result: s.result, log: (s.log || []).slice(-10) };
}
export function deserialize(d) {
  return { points: d.points.slice(), bar: d.bar.slice(), off: d.off.slice(), turn: d.turn, dice: d.dice.slice(), rolled: d.rolled.slice(), winner: d.winner, result: d.result, log: d.log || [] };
}
