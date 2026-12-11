// VAZEDGAME — Nərd rules engine: uzun nərd (long nardy, the default) and qısa
// nərd (backgammon, no doubling cube). No DOM; shared by the browser and the API.
//
// points[i] > 0: white (player 0) checkers on point i; < 0: black (player 1).
// Seen from white's side: 0..5 bottom right (0 in the corner), 6..11 bottom
// left, 12..17 top left, 18..23 top right (23 in the corner).
// A single move is { from: 'bar' | 0..23, to: 0..23 | 'off', die }.
//
// Every turn has two steps: the side to move throws the dice (`rollDice`),
// then plays the whole roll (`playTurn`). The game opens with one throw of two
// dice, white's die and black's: the higher one starts and plays both numbers;
// a tie is thrown again. A double is played four times. Every die that can be
// played must be, and if only one of two can, the larger one. A side that
// cannot play passes (`playTurn` with no moves). Bearing off starts once all
// 15 checkers are home; a die larger than needed bears off the rearmost one.
//
// Uzun nərd: all 15 checkers start on the head (white on 23, black on 11) and
// both sides travel the same way round: white 23 → 0, home 0..5; black 11 → 0,
// then 23 → 12, home 12..17. Nothing is hit: a checker may not land on a point
// with any opponent checker. One checker leaves the head per turn (two on a
// side's first turn with 6-6, 4-4 or 3-3, which one checker could not play).
// Six points in a row are allowed only while some opponent checker is already
// past them. Win: 1 point, mars (the loser has borne off none) 2.
//
// Qısa nərd: the usual backgammon start; white moves 23 → 0 (home 0..5),
// black 0 → 23 (home 18..23). A lone checker that is hit goes to the bar and
// must re-enter before anything else moves. Win: 1 point, mars 2, koks 3 (the
// loser has borne off none and still has a checker on the bar or in the
// winner's home).

export const CHECKERS = 15;
export const VARIANTS = ['uzun', 'qisa'];

const sign = (p) => (p === 0 ? 1 : -1);
const ownAt = (points, p, i) => (p === 0 ? points[i] > 0 : points[i] < 0);
const own = (s, p, i) => ownAt(s.points, p, i);
const count = (s, i) => Math.abs(s.points[i]);

function clone(s) {
  return {
    ...s, points: s.points.slice(), bar: s.bar.slice(), off: s.off.slice(),
    dice: s.dice.slice(), rolled: s.rolled.slice(), turns: s.turns.slice(),
  };
}

/** Adds an entry to the short game history (the last ten events). */
const logged = (s, entry) => ({ ...s, log: [...(s.log || []).slice(-9), entry] });

// ---------------------------------------------------------------- qısa nərd
const QISA_START = [-2, 0, 0, 0, 0, 5, 0, 3, 0, 0, 0, -5, 5, 0, 0, 0, -3, 0, -5, 0, 0, 0, 0, 2];

function homeQisa(s, p) {
  if (s.bar[p] > 0) return false;
  for (let i = 0; i < 24; i++) {
    if (!own(s, p, i)) continue;
    if (p === 0 && i > 5) return false;
    if (p === 1 && i < 18) return false;
  }
  return true;
}

function movesQisa(s, p, die) {
  const res = [];
  const blocked = (i) => (p === 0 ? s.points[i] <= -2 : s.points[i] >= 2);
  if (s.bar[p] > 0) {
    const to = p === 0 ? 24 - die : die - 1;
    if (!blocked(to)) res.push({ from: 'bar', to, die });
    return res;
  }
  const home = homeQisa(s, p);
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

function moveQisa(n, m, p) {
  if (m.from === 'bar') n.bar[p]--;
  else n.points[m.from] -= sign(p);
  if (m.to === 'off') { n.off[p]++; return; }
  if (n.points[m.to] === -sign(p)) { // a blot is hit
    n.points[m.to] = 0;
    n.bar[1 - p]++;
  }
  n.points[m.to] += sign(p);
}

function resultQisa(n, p) {
  const q = 1 - p;
  if (n.off[q] > 0) return 'normal';
  // Koks: a loser's checker is still on the bar or inside the winner's home.
  let stuck = n.bar[q] > 0;
  for (let i = 0; i < 24 && !stuck; i++) {
    if (own(n, q, i) && (p === 0 ? i <= 5 : i >= 18)) stuck = true;
  }
  return stuck ? 'koks' : 'mars';
}

function pipQisa(s, p) {
  let pips = s.bar[p] * 25;
  for (let i = 0; i < 24; i++) if (own(s, p, i)) pips += count(s, i) * (p === 0 ? i + 1 : 24 - i);
  return pips;
}

// ---------------------------------------------------------------- uzun nərd
const HEAD = [23, 11];
const UZUN_START = QISA_START.map((_, i) => (i === HEAD[0] ? 15 : i === HEAD[1] ? -15 : 0));

/**
 * Uzun nərd: step r on p's way round (0 = the head, 23 = the last point
 * before bearing off) ↔ point index. The same formula works both ways.
 */
export const uzunRoute = (p, x) => (p === 0 ? 23 - x : (35 - x) % 24);

function homeUzun(s, p) {
  for (let i = 0; i < 24; i++) if (own(s, p, i) && uzunRoute(p, i) < 18) return false;
  return true;
}

/** Checkers that may leave the head this turn. */
function headLimit(s, p) {
  const [a, b] = s.rolled;
  return s.turns[p] === 0 && a === b && (a === 3 || a === 4 || a === 6) ? 2 : 1;
}

/**
 * True when p holds six or more points in a row on the opponent's way with
 * every opponent checker still behind them (the one wall the rules forbid).
 */
function trapsAll(points, p, oppOff) {
  if (oppOff > 0) return false;
  const q = 1 - p;
  let run = 0;
  for (let r = 23; r >= 0; r--) { // from the end of the opponent's way back to its head
    const i = uzunRoute(q, r);
    if (ownAt(points, q, i)) return false; // this checker is past every wall further back
    run = ownAt(points, p, i) ? run + 1 : 0;
    if (run >= 6) return true;
  }
  return false;
}

function movesUzun(s, p, die) {
  const res = [];
  const home = homeUzun(s, p);
  const headOpen = s.headUsed < headLimit(s, p);
  for (let i = 0; i < 24; i++) {
    if (!own(s, p, i)) continue;
    const r = uzunRoute(p, i);
    if (r === 0 && !headOpen) continue;
    const r2 = r + die;
    if (r2 <= 23) {
      const to = uzunRoute(p, r2);
      if (own(s, 1 - p, to)) continue;
      const points = s.points.slice();
      points[i] -= sign(p);
      points[to] += sign(p);
      if (!trapsAll(points, p, s.off[1 - p])) res.push({ from: i, to, die });
    } else if (home) {
      let ok = r2 === 24;
      if (!ok) { // a larger die bears off only the rearmost checker
        ok = true;
        for (let k = 18; k < r && ok; k++) if (own(s, p, uzunRoute(p, k))) ok = false;
      }
      if (ok) res.push({ from: i, to: 'off', die });
    }
  }
  return res;
}

function moveUzun(n, m, p) {
  n.points[m.from] -= sign(p);
  if (m.from === HEAD[p]) n.headUsed++;
  if (m.to === 'off') n.off[p]++;
  else n.points[m.to] += sign(p);
}

const resultUzun = (n, p) => (n.off[1 - p] === 0 ? 'mars' : 'normal');

function pipUzun(s, p) {
  let pips = 0;
  for (let i = 0; i < 24; i++) if (own(s, p, i)) pips += count(s, i) * (24 - uzunRoute(p, i));
  return pips;
}

// ---------------------------------------------------------------- the turn
function makeEngine({ variant, start, movesForDie, move, result, pip }) {
  function applySingle(s, m) {
    const n = clone(s);
    move(n, m, n.turn);
    n.dice.splice(n.dice.indexOf(m.die), 1);
    return n;
  }

  const keyOf = (s) => `${s.points.join(',')}|${s.bar}|${s.off}|${s.headUsed}|${s.dice.slice().sort().join('')}`;

  /** Largest number of dice that can still be used this turn. */
  function maxUsable(s, memo) {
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

  /** Legal single moves right now, given the dice still unused this turn. */
  function legalMoves(s) {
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

  /** Every legal way to play the whole roll, one per distinct end position. */
  function sequences(s) {
    if (s.winner !== null || s.dice.length === 0) return [];
    const p = s.turn;
    const leaves = [];
    const seen = new Set();
    const walk = (state, moves) => {
      const key = keyOf(state);
      if (seen.has(key)) return;
      seen.add(key);
      let any = false;
      if (state.off[p] !== CHECKERS) {
        for (const die of new Set(state.dice)) {
          for (const m of movesForDie(state, p, die)) {
            any = true;
            walk(applySingle(state, m), [...moves, m]);
          }
        }
      }
      if (!any) leaves.push({ moves, state });
    };
    walk(s, []);
    const most = Math.max(...leaves.map((l) => l.moves.length));
    if (most === 0) return [];
    let best = leaves.filter((l) => l.moves.length === most);
    const [a, b] = s.rolled;
    if (most === 1 && a !== b) {
      const larger = Math.max(a, b);
      if (best.some((l) => l.moves[0].die === larger)) best = best.filter((l) => l.moves[0].die === larger);
    }
    const out = new Map();
    for (const l of best) {
      const key = `${l.state.points}|${l.state.bar}|${l.state.off}`;
      if (!out.has(key)) out.set(key, { moves: l.moves, state: l.state });
    }
    return [...out.values()];
  }

  function newGame() {
    return {
      variant, points: start.slice(), bar: [0, 0], off: [0, 0], turn: 0, dice: [], rolled: [],
      winner: null, result: null, log: [], opening: true, headUsed: 0, turns: [0, 0], throws: 0, throwBy: null,
    };
  }

  /**
   * The side to move throws the dice. The opening throw is white's die and
   * black's: the higher one starts with both numbers, a tie is thrown again.
   */
  function rollDice(s, roll) {
    if (s.winner !== null || s.dice.length) return null;
    const [a, b] = roll();
    const n = clone(s);
    n.throws = (s.throws || 0) + 1;
    n.throwBy = s.turn;
    n.rolled = [a, b];
    n.headUsed = 0;
    if (!s.opening) {
      n.dice = a === b ? [a, a, a, a] : [a, b];
      return n;
    }
    if (a === b) return logged(n, { opening: [a, b], tie: true });
    n.opening = false;
    n.turn = a > b ? 0 : 1;
    n.dice = [a, b];
    return logged(n, { player: n.turn, opening: [a, b] });
  }

  /**
   * Plays a whole turn (server validation of an online move). An empty list is
   * accepted only when the roll cannot be played at all: the turn is passed.
   */
  function playTurn(s, moves) {
    if (!Array.isArray(moves) || moves.length > 4 || s.winner !== null || s.dice.length === 0) return null;
    const mover = s.turn;
    let n = s;
    for (const m of moves) {
      if (!m || typeof m !== 'object') return null;
      const match = legalMoves(n).find((x) => x.from === m.from && x.to === m.to && x.die === m.die);
      if (!match) return null;
      n = applySingle(n, match);
      if (n.off[mover] === CHECKERS) break;
    }
    if (n.off[mover] !== CHECKERS && legalMoves(n).length !== 0) return null; // must use every playable die
    const rolled = s.rolled.slice();
    n = logged(n, moves.length
      ? { player: mover, rolled, moves: moves.length, hits: Math.max(0, n.bar[1 - mover] - s.bar[1 - mover]) }
      : { player: mover, rolled, passed: true });
    n = clone(n);
    n.turns[mover]++;
    n.dice = [];
    n.headUsed = 0;
    if (n.off[mover] === CHECKERS) {
      n.winner = mover;
      n.result = result(n, mover);
      return n;
    }
    n.turn = 1 - mover;
    n.rolled = [];
    return n;
  }

  return { newGame, rollDice, legalMoves, applySingle, playTurn, sequences, pip };
}

const ENGINES = {
  qisa: makeEngine({ variant: 'qisa', start: QISA_START, movesForDie: movesQisa, move: moveQisa, result: resultQisa, pip: pipQisa }),
  uzun: makeEngine({ variant: 'uzun', start: UZUN_START, movesForDie: movesUzun, move: moveUzun, result: resultUzun, pip: pipUzun }),
};
const engine = (s) => ENGINES[s.variant === 'uzun' ? 'uzun' : 'qisa'];

/** A new game, waiting for the opening throw. */
export const newGame = (variant = 'uzun') => ENGINES[variant === 'qisa' ? 'qisa' : 'uzun'].newGame();
export const rollDice = (s, roll) => engine(s).rollDice(s, roll);
export const legalMoves = (s) => engine(s).legalMoves(s);
export const applySingle = (s, m) => engine(s).applySingle(s, m);
export const playTurn = (s, moves) => engine(s).playTurn(s, moves);
export const sequences = (s) => engine(s).sequences(s);
export const pipCount = (s, p) => engine(s).pip(s, p);
/** The side to move has yet to throw the dice. */
export const awaitingRoll = (s) => s.winner === null && s.dice.length === 0;
/** Where the side's head is (uzun nərd) or null. */
export const headOf = (s, p) => (s.variant === 'uzun' ? HEAD[p] : null);

export function randomRoll() {
  const r = () => 1 + Math.floor(Math.random() * 6);
  return [r(), r()];
}

/** Compact serialisable form. */
export function serialize(s) {
  return {
    variant: s.variant, points: s.points, bar: s.bar, off: s.off, turn: s.turn, dice: s.dice, rolled: s.rolled,
    winner: s.winner, result: s.result, log: (s.log || []).slice(-10), opening: !!s.opening,
    headUsed: s.headUsed || 0, turns: s.turns, throws: s.throws || 0, throwBy: s.throwBy ?? null,
  };
}

/** Games saved before the variants existed are qısa nərd. */
export function deserialize(d) {
  return {
    variant: d.variant === 'uzun' ? 'uzun' : 'qisa',
    points: d.points.slice(), bar: (d.bar || [0, 0]).slice(), off: d.off.slice(), turn: d.turn,
    dice: (d.dice || []).slice(), rolled: (d.rolled || []).slice(), winner: d.winner ?? null, result: d.result ?? null,
    log: d.log || [], opening: !!d.opening, headUsed: d.headUsed || 0, turns: (d.turns || [0, 0]).slice(),
    throws: d.throws || 0, throwBy: d.throwBy ?? null,
  };
}
