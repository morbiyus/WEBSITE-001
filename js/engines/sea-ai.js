// VAZEDGAME — Dəniz döyüşü computer opponent. It is handed only the view its
// own seat has (viewFor), so it cannot peek at the player's ships.
import { SIZE, FLEET, cellsOf, around, inside, closedCells } from './sea.js';

const pick = (list, rng) => list[Math.floor(rng() * list.length)];

/** The hits on ships that are still afloat. */
function wounded({ shots, sunk }) {
  const down = new Set(sunk.flatMap(cellsOf));
  return shots.filter((x) => x.hit && !down.has(x.cell)).map((x) => x.cell);
}

/** The lengths of the ships still afloat. */
function afloat({ sunk }) {
  const left = FLEET.slice();
  for (const { len } of sunk) left.splice(left.indexOf(len), 1);
  return left;
}

/**
 * How many ways the ships still afloat could lie on each open square. With a
 * wounded ship, only the ways that run through all of its hits count.
 */
function chances(report) {
  const hits = new Set(wounded(report));
  const shut = closedCells(report);
  // Beside a hit but not in line with it no ship can lie: ships never touch.
  const start = [...hits][0];
  const cluster = new Set(start === undefined ? [] : [start]);
  for (const cell of cluster) for (const d of [1, -1, SIZE, -SIZE]) if (hits.has(cell + d) && (Math.abs(d) > 1 || Math.floor((cell + d) / SIZE) === Math.floor(cell / SIZE))) cluster.add(cell + d);
  const weight = new Array(SIZE * SIZE).fill(0);
  for (const len of afloat(report)) {
    for (const v of len === 1 ? [false] : [false, true]) {
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const ship = { r, c, len, v };
          if (!inside(ship)) continue;
          const cells = cellsOf(ship);
          if (cells.some((cell) => shut.has(cell) && !cluster.has(cell))) continue;
          if (cluster.size ? ![...cluster].every((cell) => cells.includes(cell)) : false) continue;
          if (around(ship).some((cell) => hits.has(cell))) continue; // it would touch another ship
          for (const cell of cells) if (!hits.has(cell)) weight[cell]++;
        }
      }
    }
  }
  return weight;
}

/**
 * The square to shoot at. `chase`: how often it follows up a hit; `plan`: how
 * often it works out the likeliest square instead of trying any possible one.
 */
export function chooseShot(view, { chase = 1, plan = 1 } = {}, rng = Math.random) {
  const report = view.fired;
  const shut = closedCells(report);
  const open = Array.from({ length: SIZE * SIZE }, (_, cell) => cell).filter((cell) => !shut.has(cell));
  if (!open.length) return null;
  const hunting = !wounded(report).length;
  if (!hunting && rng() >= chase) return pick(open, rng);
  const weight = chances(report);
  const possible = open.filter((cell) => weight[cell] > 0);
  if (!possible.length) return pick(open, rng);
  if (rng() >= plan) return pick(possible, rng);
  const best = Math.max(...possible.map((cell) => weight[cell]));
  return pick(possible.filter((cell) => weight[cell] === best), rng);
}

export const LEVELS = {
  easy: { chase: 0.25, plan: 0 },
  medium: { chase: 0.9, plan: 0.3 },
  hard: { chase: 1, plan: 1 },
};
