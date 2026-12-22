// Two people at one device: names, handing the device over, results in words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanNames, handOver, duoResult, drawText, DEFAULT_NAMES, NAME_MAX } from '../js/games/table/duo.js';
import { GAMES } from '../js/engines/registry.js';
import { randomFleet } from '../js/engines/sea.js';

const seeded = (seed = 5) => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

test('duo: names are trimmed, short, never empty and never the same', () => {
  assert.deepEqual(cleanNames(['  Əli   Can ', 'Vəli']), ['Əli Can', 'Vəli']);
  assert.deepEqual(cleanNames(['', '   ']), DEFAULT_NAMES);
  assert.deepEqual(cleanNames(null), DEFAULT_NAMES);
  assert.deepEqual(cleanNames([5, { a: 1 }]), DEFAULT_NAMES);
  const [one, two] = cleanNames(['ş'.repeat(40), 'Ş'.repeat(40)]);
  assert.ok([...one].length <= NAME_MAX && [...two].length <= NAME_MAX);
  assert.notEqual(one.toLocaleLowerCase('az'), two.toLocaleLowerCase('az'));
  assert.deepEqual(cleanNames(['Aysel', 'aysel']), ['Aysel', 'aysel 2']);
});

test('duo: in an open game the device passes without a curtain', () => {
  const at = { secret: false, turns: true, open: false };
  assert.deepEqual(handOver({ ...at, seat: null, turn: 0, open: true }), { seat: 0, look: false, curtain: false });
  assert.deepEqual(handOver({ ...at, seat: 0, turn: 1 }), { seat: 1, look: true, curtain: false }, 'the move is seen before the board turns');
  assert.deepEqual(handOver({ ...at, seat: 0, turn: 1, turns: false }), { seat: 1, look: false, curtain: false });
  assert.deepEqual(handOver({ ...at, seat: 1, turn: null }), { seat: 1, look: false, curtain: false }, 'over: nothing moves');
});

test('duo: with something to hide, a curtain falls whenever the device changes hands', () => {
  const at = { secret: true, turns: false, open: false };
  assert.equal(handOver({ ...at, seat: null, turn: 'either', open: true }).curtain, true, 'at the start');
  assert.deepEqual(handOver({ ...at, seat: 0, turn: 1 }), { seat: 1, look: true, curtain: true });
  assert.deepEqual(handOver({ ...at, seat: 1, turn: 1 }), { seat: 1, look: false, curtain: false }, 'a hit: the same player goes on');
  assert.equal(handOver({ ...at, seat: 1, turn: 1, open: true }).curtain, true, 'a new round: new tiles for both');
});

test('duo: the two games with hidden sides say when there is something to hide', () => {
  assert.equal(GAMES.sahmat.hidden, undefined);
  assert.equal(GAMES.nerd.hidden, undefined);
  const domino = GAMES.domino.create(seeded());
  assert.equal(GAMES.domino.hidden(domino), true);
  assert.equal(GAMES.domino.hidden({ ...domino, winner: 0 }), false);
  assert.equal(GAMES.domino.hidden({ ...domino, roundResult: { winner: 0 } }), false, 'tiles lie open after a round');
  const sea = GAMES['deniz-doyusu'];
  const fresh = sea.create(seeded());
  assert.equal(sea.hidden(fresh), true);
  assert.equal(sea.hidden({ ...fresh, winner: 1 }), false);
});

test('duo: what the next player is handed never holds the other fleet', () => {
  const sea = GAMES['deniz-doyusu'];
  const rng = seeded(11);
  const fleets = [randomFleet(rng), randomFleet(rng)];
  let state = sea.apply(sea.create(rng), 0, { type: 'place', ships: fleets[0] }, rng);
  const waiting = sea.view(state, 1);
  assert.equal(waiting.fleet, null);
  assert.ok(!JSON.stringify(waiting).includes('"len"'), 'the ships already placed are not in the second player\'s view');
  state = sea.apply(state, 1, { type: 'place', ships: fleets[1] }, rng);
  for (const p of [0, 1]) {
    const view = sea.view(state, p);
    assert.deepEqual(view.fleet, fleets[p]);
    assert.ok(!JSON.stringify({ ...view, fleet: null }).includes('"len"'));
  }
});

test('duo: the result names both players', () => {
  const names = ['Leyla', 'Tural'];
  assert.deepEqual(duoResult({ winner: 1, reason: 'fleet' }, names), ['Tural qazandı!', 'Tural rəqibin bütün gəmilərini batırdı.']);
  assert.deepEqual(duoResult({ winner: 0, reason: 'resign' }, names), ['Leyla qazandı!', 'Tural təslim oldu.']);
  assert.deepEqual(duoResult({ winner: null, reason: 'stalemate' }, names), ['Heç-heçə', drawText('stalemate')]);
  assert.deepEqual(duoResult(null, names), ['', '']);
  for (const reason of ['checkmate', 'mars', 'koks', 'normal', '101', 'telefon']) {
    assert.ok(duoResult({ winner: 0, reason }, names)[1].length > 5, `${reason} is explained`);
  }
});
