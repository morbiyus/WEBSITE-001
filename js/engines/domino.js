// VAZEDGAME — Domino (double-six, 2 players). No DOM; shared by the browser
// and the API. Two rule sets:
//
//  '101'      The loser of a round writes down the pips left in their hand
//             (a first entry must be at least 13; a lone 0-0 counts 25).
//             Whoever reaches 101 loses the match.
//  'telefon'  The first double played is the "house": once both of its sides
//             are covered it opens up and down too (four ways). Whenever the
//             open ends add up to a multiple of five, the player scores that
//             sum. The round winner also scores the opponent's pips, rounded
//             down to five (a lone 0-0 counts 10). First to 365 wins.
//
// Hands and the bazar (boneyard) are hidden: viewFor() returns only what one
// player may see. The bazar lies face down; a player picks a tile by its
// position, so choosing reveals nothing.
//
// Tiles are strings "a-b" with a <= b. A straight line is `chain`, a list of
// oriented tiles { tile, l, r } from left to right. In Telefon, once the house
// is down, the layout is `house` { tile, h } plus four `arms`, each a list of
// tiles { tile, a, b } going outwards (a = the side touching the previous tile).

export const VARIANTS = ['101', 'telefon'];
export const TARGETS = { 101: 101, telefon: 365 };
export const TARGET = TARGETS[101];
const HAND = 7;
const OPENING_MIN = 13;

export function allTiles() {
  const t = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) t.push(`${a}-${b}`);
  return t;
}

export const pips = (tile) => tile.split('-').reduce((sum, x) => sum + Number(x), 0);
const ends = (tile) => tile.split('-').map(Number);
const isDouble = (tile) => { const [a, b] = ends(tile); return a === b; };
const handSum = (hand) => hand.reduce((sum, t) => sum + pips(t), 0);
const variantOf = (s) => (s.variant === 'telefon' ? 'telefon' : '101');

/** Pips a hand is worth at the end of a round (a lone 0-0 is special). */
export function handValue(hand, variant) {
  if (hand.length === 1 && hand[0] === '0-0') return variant === 'telefon' ? 10 : 25;
  return handSum(hand);
}

function shuffle(list, random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Who opens the first round, and with which tile. 101: the lowest double
 * (1-1 … 6-6, then 0-0). Telefon: 0-0, then 6-6 down to 1-1. Without any
 * double, the heaviest tile opens.
 */
function opening(hands, variant) {
  const order = variant === 'telefon' ? [0, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 0];
  for (const d of order) {
    for (let p = 0; p < 2; p++) if (hands[p].includes(`${d}-${d}`)) return { player: p, tile: `${d}-${d}` };
  }
  let best = null;
  for (let p = 0; p < 2; p++) {
    for (const t of hands[p]) {
      if (!best || pips(t) > pips(best.tile) || (pips(t) === pips(best.tile) && t > best.tile)) best = { player: p, tile: t };
    }
  }
  return best;
}

export function deal(random, { variant = '101', scores = [0, 0], round = 1, starter = null } = {}) {
  const v = variant === 'telefon' ? 'telefon' : '101';
  const tiles = shuffle(allTiles(), random);
  const hands = [tiles.slice(0, HAND).sort(), tiles.slice(HAND, HAND * 2).sort()];
  const open = starter === null ? opening(hands, v) : null;
  return {
    variant: v,
    hands,
    boneyard: tiles.slice(HAND * 2),
    chain: [],
    house: null,
    arms: null,
    turn: open ? open.player : starter,
    starter: open ? open.player : starter,
    lead: open ? open.tile : null, // the tile that must open the match
    passes: 0,
    scores: scores.slice(),
    round,
    lastScore: null,   // Telefon: { player, points } for the last move
    roundResult: null, // { winner, loser, points, raw, reason, hands }
    winner: null,      // match winner
  };
}

export function newGame(random = Math.random, variant = '101') {
  return deal(random, { variant });
}

/** Open ends of the layout: [{ side, value, double }]. */
export function openEnds(s) {
  if (s.house) {
    const h = s.house.h;
    const out = [];
    const armEnd = (side) => {
      const arm = s.arms[side];
      const t = arm[arm.length - 1];
      return t ? { side, value: t.b, double: t.a === t.b } : { side, value: h, double: true, empty: true };
    };
    out.push(armEnd('left'), armEnd('right'));
    // The house opens up and down once both of its sides are covered.
    if (s.arms.left.length && s.arms.right.length) out.push(armEnd('up'), armEnd('down'));
    return out;
  }
  if (!s.chain.length) return [];
  const first = s.chain[0];
  const last = s.chain[s.chain.length - 1];
  return [
    { side: 'left', value: first.l, double: first.l === first.r },
    { side: 'right', value: last.r, double: last.l === last.r },
  ];
}

/** Telefon: the sum of the open ends (a double at an end counts twice). */
export function endsSum(s) {
  if (s.house) {
    const h = s.house.h;
    const { left, right, up, down } = s.arms;
    const outer = (arm) => { const t = arm[arm.length - 1]; return t.a === t.b ? 2 * t.b : t.b; };
    let sum = !left.length && !right.length
      ? 2 * h
      : (left.length ? outer(left) : 2 * h) + (right.length ? outer(right) : 2 * h);
    if (up.length) sum += outer(up);
    if (down.length) sum += outer(down);
    return sum;
  }
  if (!s.chain.length) return 0;
  const first = s.chain[0];
  const last = s.chain[s.chain.length - 1];
  return (first.l === first.r ? 2 * first.l : first.l) + (last.l === last.r ? 2 * last.r : last.r);
}

/** Where a tile may go: [] or a list of 'left' / 'right' / 'up' / 'down' / 'any'. */
export function placements(s, tile) {
  const e = openEnds(s);
  if (!e.length) return ['any'];
  const [a, b] = ends(tile);
  let sides = e.filter((x) => x.value === a || x.value === b).map((x) => x.side);
  // Mirror-image choices lead to the same game; offer one of them.
  if (!s.house && sides.length === 2 && e[0].value === e[1].value) sides = ['left'];
  if (s.house) {
    if (!s.arms.left.length && !s.arms.right.length) sides = sides.filter((x) => x !== 'right');
    if (!s.arms.up.length && !s.arms.down.length) sides = sides.filter((x) => x !== 'down');
  }
  return sides;
}

export function legalMoves(s, p = s.turn) {
  if (s.winner !== null || s.roundResult || p !== s.turn) return [];
  if (s.lead) return [{ type: 'play', tile: s.lead, side: 'any' }];
  const moves = [];
  for (const tile of s.hands[p]) for (const side of placements(s, tile)) moves.push({ type: 'play', tile, side });
  if (moves.length) return moves;
  return s.boneyard.length ? [{ type: 'draw' }] : [{ type: 'pass' }];
}

function clone(s) {
  return {
    ...s,
    hands: [s.hands[0].slice(), s.hands[1].slice()],
    boneyard: s.boneyard.slice(),
    chain: s.chain.slice(),
    house: s.house ? { ...s.house } : null,
    arms: s.arms ? { left: s.arms.left.slice(), right: s.arms.right.slice(), up: s.arms.up.slice(), down: s.arms.down.slice() } : null,
    scores: s.scores.slice(),
  };
}

function place(n, tile, side) {
  const [a, b] = ends(tile);
  if (n.house) {
    const arm = n.arms[side];
    const t = arm[arm.length - 1];
    const v = t ? t.b : n.house.h;
    arm.push({ tile, a: v, b: a === v ? b : a });
    return;
  }
  const telefonDouble = n.variant === 'telefon' && a === b;
  if (!n.chain.length) {
    if (telefonDouble) {
      n.house = { tile, h: a };
      n.arms = { left: [], right: [], up: [], down: [] };
    } else {
      n.chain.push({ tile, l: a, r: b });
    }
    return;
  }
  if (telefonDouble) {
    // The first double becomes the house; the line so far becomes one arm.
    const arms = { left: [], right: [], up: [], down: [] };
    if (side === 'left') arms.right = n.chain.map((x) => ({ tile: x.tile, a: x.l, b: x.r }));
    else arms.left = n.chain.slice().reverse().map((x) => ({ tile: x.tile, a: x.r, b: x.l }));
    n.house = { tile, h: a };
    n.arms = arms;
    n.chain = [];
    return;
  }
  if (side === 'left') {
    const e = n.chain[0].l;
    n.chain.unshift({ tile, l: a === e ? b : a, r: e });
  } else {
    const e = n.chain[n.chain.length - 1].r;
    n.chain.push({ tile, l: e, r: a === e ? b : a });
  }
}

function endRound(n, winner, reason) {
  const loser = winner === null ? null : 1 - winner;
  const hands = [n.hands[0].slice(), n.hands[1].slice()];
  if (variantOf(n) === 'telefon') {
    const raw = loser === null ? 0 : handValue(n.hands[loser], 'telefon');
    const points = Math.floor(raw / 5) * 5;
    if (winner !== null) n.scores[winner] += points;
    n.roundResult = { winner, loser, points, raw, reason, hands };
    if (winner !== null && n.scores[winner] >= TARGETS.telefon) n.winner = winner;
    return n;
  }
  // 101: the loser writes their pips; the first entry must be at least 13.
  const raw = loser === null ? 0 : handValue(n.hands[loser], '101');
  const points = loser !== null && n.scores[loser] === 0 && raw < OPENING_MIN ? 0 : raw;
  if (loser !== null) n.scores[loser] += points;
  n.roundResult = { winner, loser, points, raw, reason, hands };
  if (loser !== null && n.scores[loser] >= TARGETS[101]) n.winner = winner;
  return n;
}

/** Applies a move for player p. Returns the new state or null if illegal. */
export function play(s, p, move) {
  if (!move || p !== s.turn || s.winner !== null || s.roundResult) return null;
  const legal = legalMoves(s, p);
  const n = clone(s);
  n.lastScore = null;
  if (move.type === 'draw') {
    if (!legal.some((m) => m.type === 'draw')) return null;
    const index = move.index === undefined ? n.boneyard.length - 1 : move.index;
    if (!Number.isInteger(index) || index < 0 || index >= n.boneyard.length) return null;
    const [tile] = n.boneyard.splice(index, 1);
    n.hands[p].push(tile);
    n.hands[p].sort();
    return n;
  }
  if (move.type === 'pass') {
    if (!legal.some((m) => m.type === 'pass')) return null;
    n.passes += 1;
    n.turn = 1 - p;
    if (n.passes >= 2) {
      // Fish: nobody can move. The lighter hand wins the round.
      const a = handSum(n.hands[0]);
      const b = handSum(n.hands[1]);
      return endRound(n, a === b ? null : a < b ? 0 : 1, 'blocked');
    }
    return n;
  }
  if (move.type !== 'play') return null;
  const side = ['left', 'right', 'up', 'down'].includes(move.side) ? move.side : 'any';
  const options = legal.filter((m) => m.type === 'play' && m.tile === move.tile);
  // A tile with a single possible place goes there whatever side was asked.
  const ok = options.find((m) => m.side === side || m.side === 'any') || (side === 'any' || options.length === 1 ? options[0] : null);
  if (!ok) return null;
  n.hands[p] = n.hands[p].filter((t) => t !== move.tile);
  place(n, move.tile, ok.side);
  n.lead = null;
  n.passes = 0;
  n.turn = 1 - p;
  if (variantOf(n) === 'telefon') {
    const sum = endsSum(n);
    if (sum > 0 && sum % 5 === 0) {
      n.scores[p] += sum;
      n.lastScore = { player: p, points: sum };
      if (n.scores[p] >= TARGETS.telefon) {
        n.winner = p;
        n.roundResult = { winner: p, loser: 1 - p, points: 0, raw: 0, reason: 'target', hands: [n.hands[0].slice(), n.hands[1].slice()] };
        return n;
      }
    }
  }
  if (n.hands[p].length === 0) return endRound(n, p, 'domino');
  return n;
}

/** Starts the next round after a finished one (the round winner leads). */
export function nextRound(s, random = Math.random) {
  if (!s.roundResult || s.winner !== null) return null;
  const starter = s.roundResult.winner === null ? 1 - (s.starter ?? 0) : s.roundResult.winner;
  return deal(random, { variant: variantOf(s), scores: s.scores, round: s.round + 1, starter });
}

/** What player p is allowed to see. */
export function viewFor(s, p) {
  return {
    you: p,
    variant: variantOf(s),
    hand: s.hands[p].slice(),
    opponentCount: s.hands[1 - p].length,
    boneyardCount: s.boneyard.length,
    chain: s.chain.slice(),
    house: s.house ? { ...s.house } : null,
    arms: s.arms ? { left: s.arms.left.slice(), right: s.arms.right.slice(), up: s.arms.up.slice(), down: s.arms.down.slice() } : null,
    turn: s.turn,
    lead: s.lead && s.turn === p ? s.lead : null,
    scores: s.scores.slice(),
    target: TARGETS[variantOf(s)],
    round: s.round,
    lastScore: s.lastScore || null,
    roundResult: s.roundResult,
    winner: s.winner,
  };
}

export function serialize(s) {
  return JSON.parse(JSON.stringify(s));
}

/** Also upgrades states saved before the two rule sets existed. */
export function deserialize(d) {
  const s = JSON.parse(JSON.stringify(d));
  s.variant = variantOf(s);
  if (s.house === undefined) s.house = null;
  if (s.arms === undefined) s.arms = null;
  if (s.lead === undefined) s.lead = null;
  if (s.lastScore === undefined) s.lastScore = null;
  if (s.starter === undefined) s.starter = s.turn;
  return s;
}
