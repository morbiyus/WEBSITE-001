// VAZEDGAME — Domino (double-six, 2 players, draw game to 101). No DOM;
// shared by the browser and the API. Hands and the boneyard are hidden
// information: viewFor() returns only what one player may see.
//
// Tiles are strings "a-b" with a <= b. The chain is a list of oriented
// tiles { tile, l, r } from left to right.

export const TARGET = 101;
const HAND = 7;

export function allTiles() {
  const t = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) t.push(`${a}-${b}`);
  return t;
}

export const pips = (tile) => tile.split('-').reduce((sum, x) => sum + Number(x), 0);
const ends = (tile) => tile.split('-').map(Number);
const handSum = (hand) => hand.reduce((sum, t) => sum + pips(t), 0);

function shuffle(list, random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Who leads a fresh deal: highest double, else highest tile. */
function leader(hands) {
  for (let d = 6; d >= 0; d--) {
    for (let p = 0; p < 2; p++) if (hands[p].includes(`${d}-${d}`)) return p;
  }
  const best = (h) => Math.max(...h.map(pips));
  return best(hands[0]) >= best(hands[1]) ? 0 : 1;
}

export function deal(random, scores = [0, 0], round = 1, starter = null) {
  const tiles = shuffle(allTiles(), random);
  const hands = [tiles.slice(0, HAND).sort(), tiles.slice(HAND, HAND * 2).sort()];
  return {
    hands,
    boneyard: tiles.slice(HAND * 2),
    chain: [],
    turn: starter === null ? leader(hands) : starter,
    passes: 0,
    scores: scores.slice(),
    round,
    roundResult: null, // { winner, points, reason, hands }
    winner: null,      // match winner
  };
}

export function newGame(random = Math.random) {
  return deal(random);
}

export function openEnds(s) {
  if (s.chain.length === 0) return null;
  return { left: s.chain[0].l, right: s.chain[s.chain.length - 1].r };
}

/** Playable placements for a tile: [] or a list of 'left' / 'right' / 'any'. */
export function placements(s, tile) {
  const e = openEnds(s);
  if (!e) return ['any'];
  const [a, b] = ends(tile);
  const sides = [];
  if (a === e.left || b === e.left) sides.push('left');
  if (a === e.right || b === e.right) sides.push('right');
  if (sides.length === 2 && e.left === e.right) return ['left']; // same either way
  return sides;
}

export function legalMoves(s, p = s.turn) {
  if (s.winner !== null || s.roundResult || p !== s.turn) return [];
  const moves = [];
  for (const tile of s.hands[p]) for (const side of placements(s, tile)) moves.push({ type: 'play', tile, side });
  if (moves.length) return moves;
  return s.boneyard.length ? [{ type: 'draw' }] : [{ type: 'pass' }];
}

function clone(s) {
  return { ...s, hands: [s.hands[0].slice(), s.hands[1].slice()], boneyard: s.boneyard.slice(), chain: s.chain.slice(), scores: s.scores.slice() };
}

function endRound(n, winner, reason) {
  const loser = winner === null ? null : 1 - winner;
  const points = winner === null ? 0 : handSum(n.hands[loser]);
  if (winner !== null) n.scores[winner] += points;
  n.roundResult = { winner, points, reason, hands: [n.hands[0].slice(), n.hands[1].slice()] };
  if (winner !== null && n.scores[winner] >= TARGET) n.winner = winner;
  return n;
}

/** Applies a move for player p. Returns the new state or null if illegal. */
export function play(s, p, move) {
  if (!move || p !== s.turn || s.winner !== null || s.roundResult) return null;
  const legal = legalMoves(s, p);
  const n = clone(s);
  if (move.type === 'draw') {
    if (!legal.some((m) => m.type === 'draw')) return null;
    n.hands[p].push(n.boneyard.pop());
    n.hands[p].sort();
    return n;
  }
  if (move.type === 'pass') {
    if (!legal.some((m) => m.type === 'pass')) return null;
    n.passes += 1;
    n.turn = 1 - p;
    if (n.passes >= 2) {
      const a = handSum(n.hands[0]);
      const b = handSum(n.hands[1]);
      return endRound(n, a === b ? null : a < b ? 0 : 1, 'blocked');
    }
    return n;
  }
  if (move.type !== 'play') return null;
  const side = move.side === 'right' ? 'right' : move.side === 'left' ? 'left' : 'any';
  const ok = legal.find((m) => m.tile === move.tile && (m.side === side || m.side === 'any' || (side === 'any' && m.side === 'left')));
  if (!ok) return null;
  const [a, b] = ends(move.tile);
  n.hands[p] = n.hands[p].filter((t) => t !== move.tile);
  if (n.chain.length === 0) n.chain.push({ tile: move.tile, l: a, r: b });
  else if (ok.side === 'left') {
    const e = n.chain[0].l;
    n.chain.unshift({ tile: move.tile, l: a === e ? b : a, r: e });
  } else {
    const e = n.chain[n.chain.length - 1].r;
    n.chain.push({ tile: move.tile, l: e, r: a === e ? b : a });
  }
  n.passes = 0;
  n.turn = 1 - p;
  if (n.hands[p].length === 0) return endRound(n, p, 'domino');
  return n;
}

/** Starts the next round after a finished one (round winner leads). */
export function nextRound(s, random = Math.random) {
  if (!s.roundResult || s.winner !== null) return null;
  const starter = s.roundResult.winner === null ? null : s.roundResult.winner;
  return deal(random, s.scores, s.round + 1, starter);
}

/** What player p is allowed to see. */
export function viewFor(s, p) {
  return {
    you: p,
    hand: s.hands[p].slice(),
    opponentCount: s.hands[1 - p].length,
    boneyardCount: s.boneyard.length,
    chain: s.chain.slice(),
    turn: s.turn,
    scores: s.scores.slice(),
    target: TARGET,
    round: s.round,
    roundResult: s.roundResult,
    winner: s.winner,
  };
}

export function serialize(s) {
  return JSON.parse(JSON.stringify(s));
}
export function deserialize(d) {
  return JSON.parse(JSON.stringify(d));
}
