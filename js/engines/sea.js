// VAZEDGAME — Dəniz döyüşü (Sea Battle) rules engine, 2 players. No DOM;
// shared by the browser and the API.
//
// Each side hides ten ships on its own 10 × 10 sea: one of four squares, two
// of three, three of two, four of one. Ships are straight and never touch, not
// even at a corner. Then the sides shoot in turn: a hit earns another shot, a
// miss passes the turn. A ship is sunk when all its squares are hit; the
// squares round it are then known to be empty and cannot be shot at. Whoever
// sinks the whole fleet first wins.
//
// A square is a number: row * 10 + column. A ship is { r, c, len, v }: its top
// left square, its length, and v = true when it stands (runs downwards).
// The fleets are hidden: viewFor() returns only what one player may see.

export const SIZE = 10;
export const FLEET = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];
const SQUARES = SIZE * SIZE;

export const cellsOf = ({ r, c, len, v }) => Array.from({ length: len }, (_, i) => (v ? (r + i) * SIZE + c : r * SIZE + c + i));
export const inside = ({ r, c, len, v }) => r >= 0 && c >= 0 && (v ? r + len : r + 1) <= SIZE && (v ? c + 1 : c + len) <= SIZE;

/** The squares round a ship, corners too (inside the sea). */
export function around(ship) {
  const { r, c, len, v } = ship;
  const own = new Set(cellsOf(ship));
  const out = [];
  for (let y = Math.max(0, r - 1); y <= Math.min(SIZE - 1, v ? r + len : r + 1); y++) {
    for (let x = Math.max(0, c - 1); x <= Math.min(SIZE - 1, v ? c + 1 : c + len); x++) {
      if (!own.has(y * SIZE + x)) out.push(y * SIZE + x);
    }
  }
  return out;
}

/** True when `ship` lies inside the sea and touches none of `ships`. */
export function fits(ships, ship) {
  if (!inside(ship)) return false;
  const near = new Set([...cellsOf(ship), ...around(ship)]);
  return ships.every((other) => cellsOf(other).every((cell) => !near.has(cell)));
}

/** A whole fleet put down at random. */
export function randomFleet(rng = Math.random) {
  for (;;) {
    const ships = [];
    for (const len of FLEET) {
      const free = [];
      for (const v of len === 1 ? [false] : [false, true]) {
        for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (fits(ships, { r, c, len, v })) free.push({ r, c, len, v });
      }
      if (!free.length) break;
      ships.push(free[Math.floor(rng() * free.length)]);
    }
    if (ships.length === FLEET.length) return ships;
  }
}

/** A clean copy of a complete, legal fleet (the largest ship first), or null. */
export function checkFleet(ships) {
  if (!Array.isArray(ships) || ships.length !== FLEET.length) return null;
  const clean = [];
  for (const s of ships) {
    if (!s || typeof s !== 'object' || ![s.r, s.c, s.len].every(Number.isInteger) || s.len < 1) return null;
    const ship = { r: s.r, c: s.c, len: s.len, v: s.len > 1 && s.v === true };
    if (!fits(clean, ship)) return null;
    clean.push(ship);
  }
  clean.sort((a, b) => b.len - a.len);
  return clean.every((s, i) => s.len === FLEET[i]) ? clean : null;
}

export function newGame() {
  return {
    fleets: [null, null],
    shots: [[], []],  // squares shot at by each side, in order
    turn: null,       // who shoots; null while the fleets are being placed
    run: null,        // the latest shots in a row by one side: { player, cells }
    winner: null,
  };
}

/** Who may act: 'either' while nobody has placed a fleet, then a player, or null when over. */
export function toMove(s) {
  if (s.winner !== null) return null;
  if (!s.fleets[0] && !s.fleets[1]) return 'either';
  if (!s.fleets[0]) return 0;
  if (!s.fleets[1]) return 1;
  return s.turn;
}

/** What p's shots have shown: each shot with its outcome, the ships sunk, and the squares that are closed now. */
export function report(s, p) {
  const fleet = s.fleets[1 - p] || [];
  const taken = new Set(s.shots[p]);
  const full = new Set(fleet.flatMap(cellsOf));
  const sunk = fleet.filter((ship) => cellsOf(ship).every((cell) => taken.has(cell)));
  return { shots: s.shots[p].map((cell) => ({ cell, hit: full.has(cell) })), sunk };
}

/** The squares that need no shot: shot at already, or beside a sunk ship. */
export function closedCells({ shots, sunk }) {
  return new Set([...shots.map((x) => x.cell), ...sunk.flatMap(around)]);
}

/** Applies a move for player p: { type: 'place', ships } or { type: 'fire', cell }. Null when illegal. */
export function play(s, p, move, rng = Math.random) {
  const turn = toMove(s);
  if (!move || (turn !== p && turn !== 'either')) return null;
  if (move.type === 'place') {
    const fleet = s.fleets[p] ? null : checkFleet(move.ships);
    if (!fleet) return null;
    const fleets = p === 0 ? [fleet, s.fleets[1]] : [s.fleets[0], fleet];
    // Both fleets are hidden: a coin decides who shoots first.
    return { ...s, fleets, turn: fleets[0] && fleets[1] ? (rng() < 0.5 ? 0 : 1) : null };
  }
  if (move.type !== 'fire' || turn !== s.turn) return null;
  const { cell } = move;
  if (!Number.isInteger(cell) || cell < 0 || cell >= SQUARES || closedCells(report(s, p)).has(cell)) return null;
  const shots = [s.shots[0].slice(), s.shots[1].slice()];
  shots[p].push(cell);
  const run = s.run && s.run.player === p ? { player: p, cells: [...s.run.cells, cell] } : { player: p, cells: [cell] };
  const n = { ...s, shots, run };
  const { shots: seen, sunk } = report(n, p);
  if (sunk.length === FLEET.length) n.winner = p;
  else if (!seen[seen.length - 1].hit) n.turn = 1 - p;
  return n;
}

/** What player p is allowed to see. The other fleet appears only once the game is over. */
export function viewFor(s, p) {
  return {
    you: p,
    phase: s.winner !== null ? 'over' : s.turn === null ? 'place' : 'fire',
    ready: [Boolean(s.fleets[0]), Boolean(s.fleets[1])],
    fleet: s.fleets[p] ? s.fleets[p].map((x) => ({ ...x })) : null,
    fired: report(s, p),
    taken: report(s, 1 - p),
    enemy: s.winner !== null ? s.fleets[1 - p].map((x) => ({ ...x })) : null,
    turn: s.turn,
    run: s.run ? { player: s.run.player, cells: s.run.cells.slice() } : null,
    winner: s.winner,
  };
}
