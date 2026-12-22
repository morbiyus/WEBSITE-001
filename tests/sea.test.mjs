// Dəniz döyüşü: the rules, what each side may see, and the computer's shooting.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sea from '../js/engines/sea.js';
import { chooseShot, LEVELS } from '../js/engines/sea-ai.js';
import { decide } from '../js/games/table/decide.js';
import { GAMES } from '../js/engines/registry.js';

const seeded = (seed = 42) => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const ship = (r, c, len, v = false) => ({ r, c, len, v });
// A legal fleet to test with: rows 0, 2, 4, 6, 8.
const FLEET_A = [ship(0, 0, 4), ship(0, 5, 3), ship(2, 0, 3), ship(2, 4, 2), ship(2, 7, 2), ship(4, 0, 2),
  ship(4, 3, 1), ship(4, 5, 1), ship(4, 7, 1), ship(4, 9, 1)];
const started = (first = 0) => {
  const one = sea.play(sea.newGame(), 0, { type: 'place', ships: FLEET_A });
  return sea.play(one, 1, { type: 'place', ships: FLEET_A }, () => (first === 0 ? 0.1 : 0.9));
};
const fire = (s, p, cell) => sea.play(s, p, { type: 'fire', cell });

test('sea: random fleets are always complete, inside the sea and never touching', () => {
  const rng = seeded(7);
  for (let i = 0; i < 300; i++) {
    const fleet = sea.randomFleet(rng);
    assert.deepEqual(fleet.map((x) => x.len), sea.FLEET);
    assert.ok(sea.checkFleet(fleet));
    const cells = fleet.flatMap(sea.cellsOf);
    assert.equal(new Set(cells).size, 20);
    for (const x of fleet) assert.ok(sea.around(x).every((cell) => !cells.includes(cell)));
  }
});

test('sea: a fleet that is short, touching, outside, crooked or malformed is refused', () => {
  const change = (i, x) => FLEET_A.map((s, k) => (k === i ? x : s));
  assert.ok(sea.checkFleet(FLEET_A));
  assert.equal(sea.checkFleet(FLEET_A.slice(1)), null, 'a ship is missing');
  assert.equal(sea.checkFleet(change(9, ship(5, 8, 1))), null, 'touches at a corner');
  assert.equal(sea.checkFleet(change(1, ship(0, 4, 3))), null, 'touches end to end');
  assert.equal(sea.checkFleet(change(9, ship(9, 9, 2))), null, 'runs off the edge');
  assert.equal(sea.checkFleet(change(9, ship(6, 0, 2))), null, 'one two-square ship too many');
  assert.equal(sea.checkFleet(change(9, ship(10, 0, 1))), null);
  assert.equal(sea.checkFleet(change(9, { r: '4', c: 9, len: 1 })), null);
  assert.equal(sea.checkFleet(change(9, { r: 4.5, c: 9, len: 1 })), null);
  assert.equal(sea.checkFleet(change(9, null)), null);
  assert.equal(sea.checkFleet('x'), null);
  assert.deepEqual(sea.checkFleet([...FLEET_A].reverse()).map((x) => x.len), sea.FLEET, 'any order is taken');
  assert.deepEqual(Object.keys(sea.checkFleet(change(9, { ...ship(4, 9, 1), note: 'x' }))[9]), ['r', 'c', 'len', 'v'], 'nothing else is stored');
});

test('sea: both sides place in any order, once; a coin decides who shoots first', () => {
  const s = sea.newGame();
  assert.equal(sea.toMove(s), 'either');
  assert.equal(fire(s, 0, 5), null, 'no shooting before the fleets are hidden');
  const guest = sea.play(s, 1, { type: 'place', ships: FLEET_A });
  assert.equal(sea.toMove(guest), 0);
  assert.equal(sea.play(guest, 1, { type: 'place', ships: FLEET_A }), null, 'a fleet cannot be moved afterwards');
  assert.equal(sea.toMove(started(0)), 0);
  assert.equal(sea.toMove(started(1)), 1);
  assert.equal(sea.play(started(0), 0, { type: 'place', ships: FLEET_A }), null);
});

test('sea: a hit earns another shot, a miss passes the turn, no square is shot at twice', () => {
  let s = started(0);
  assert.equal(fire(s, 1, 0), null, 'not their turn');
  s = fire(s, 0, 0);
  assert.equal(sea.toMove(s), 0, 'hit: shoot again');
  assert.equal(fire(s, 0, 0), null, 'shot at already');
  for (const bad of [-1, 100, 3.5, '7', undefined]) assert.equal(fire(s, 0, bad), null);
  s = fire(s, 0, 99);
  assert.equal(sea.toMove(s), 1, 'miss: the other side shoots');
  assert.deepEqual(s.run, { player: 0, cells: [0, 99] });
  s = fire(s, 1, 98);
  assert.deepEqual(s.run, { player: 1, cells: [98] });
});

test('sea: a sunk ship closes the squares round it', () => {
  let s = started(0);
  s = fire(s, 0, 43); // a one-square ship at row 4, column 3
  const { sunk } = sea.report(s, 0);
  assert.deepEqual(sunk, [ship(4, 3, 1)]);
  assert.equal(sea.around(sunk[0]).length, 8);
  assert.equal(fire(s, 0, 32), null, 'beside the wreck');
  assert.equal(sea.around(ship(0, 0, 4)).length, 6, 'only squares inside the sea');
});

test('sea: neither side sees the other fleet until the game is over', () => {
  let s = started(0);
  s = fire(s, 0, 0);
  for (const p of [0, 1]) {
    const v = sea.viewFor(s, p);
    assert.equal(v.enemy, null);
    assert.equal('fleets' in v, false);
    assert.deepEqual(v.fleet, FLEET_A);
  }
  assert.deepEqual(sea.viewFor(s, 0).fired, { shots: [{ cell: 0, hit: true }], sunk: [] });
  assert.deepEqual(sea.viewFor(s, 1).taken, { shots: [{ cell: 0, hit: true }], sunk: [] });
  const half = sea.play(sea.newGame(), 0, { type: 'place', ships: FLEET_A });
  assert.deepEqual(sea.viewFor(half, 1).ready, [true, false]);
  assert.ok(!JSON.stringify(sea.viewFor(half, 1)).includes('"len"'), 'a placed fleet does not leak while the other is still placing');
});

test('sea: sinking the last ship wins and shows both fleets', () => {
  let s = started(0);
  for (const cell of FLEET_A.flatMap(sea.cellsOf)) {
    assert.equal(sea.toMove(s), 0);
    s = fire(s, 0, cell);
  }
  assert.equal(s.winner, 0);
  assert.equal(sea.toMove(s), null);
  assert.deepEqual(GAMES['deniz-doyusu'].outcome(s), { winner: 0, reason: 'fleet', points: 1 });
  assert.deepEqual(sea.viewFor(s, 1).enemy, FLEET_A);
  assert.equal(fire(s, 0, 99), null);
});

/** Shots a level needs to sink a whole random fleet, on average. */
function average(level, games, seed) {
  const rng = seeded(seed);
  let total = 0;
  for (let i = 0; i < games; i++) {
    const enemy = sea.randomFleet(rng);
    let s = { ...sea.newGame(), fleets: [enemy, enemy], turn: 0 };
    while (s.winner === null) {
      const cell = chooseShot(sea.viewFor(s, 0), LEVELS[level], rng);
      const next = fire(s, 0, cell);
      assert.ok(next, `${level}: ${cell} is a legal shot`);
      s = { ...next, turn: 0 };
      total++;
    }
  }
  return total / games;
}

test('sea AI: every shot is legal and each level shoots better than the one below', () => {
  const [easy, medium, hard] = ['easy', 'medium', 'hard'].map((level, i) => average(level, 30, 11 + i));
  assert.ok(easy > medium + 3 && medium > hard + 3, `average shots: ${easy}, ${medium}, ${hard}`);
  assert.ok(hard < 58, `hard needs ${hard}`);
});

test('sea AI: it follows up a hit in line', () => {
  let s = started(0);
  s = fire(s, 0, 1);
  s = fire(s, 0, 2);
  assert.ok([0, 3].includes(chooseShot(sea.viewFor(s, 0), LEVELS.hard)), 'the ship lies along the row');
});

test('sea: the computer plays whole games through the same interface as the other games', () => {
  const game = GAMES['deniz-doyusu'];
  for (const level of ['easy', 'medium', 'hard']) {
    let s = game.create();
    for (let i = 0; i < 400 && !game.outcome(s); i++) {
      const turn = game.turn(s);
      const p = turn === 'either' ? 0 : turn;
      s = game.apply(s, p, decide('deniz-doyusu', s, level, p), Math.random);
      assert.ok(s, `${level}: move ${i} is legal`);
      s = JSON.parse(JSON.stringify(s)); // saved games and rooms are JSON
    }
    assert.ok(game.outcome(s), `${level}: the game ends`);
  }
});
