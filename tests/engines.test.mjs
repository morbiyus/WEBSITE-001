import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as chess from '../js/engines/chess.js';
import * as chessAi from '../js/engines/chess-ai.js';
import * as nard from '../js/engines/nard.js';
import * as nardAi from '../js/engines/nard-ai.js';
import * as domino from '../js/engines/domino.js';
import * as dominoAi from '../js/engines/domino-ai.js';
import { GAMES } from '../js/engines/registry.js';

const fixedRoll = (...rolls) => { let i = 0; return () => rolls[i++ % rolls.length]; };
const seeded = (seed = 42) => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

// ---------- chess ----------

test('chess: perft matches the standard reference counts', () => {
  const cases = [
    [chess.START_FEN, [20, 400, 8902]],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039]],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812]],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
    ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486]],
  ];
  for (const [fen, expected] of cases) {
    const s = chess.fromFEN(fen);
    expected.forEach((n, i) => assert.equal(chess.perft(s, i + 1), n, `${fen} depth ${i + 1}`));
  }
});

test('chess: FEN round trip, SAN, checkmate and illegal moves', () => {
  let s = chess.newGame();
  assert.equal(chess.toFEN(s), chess.START_FEN);
  const sans = [];
  for (const uci of ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7']) {
    const r = chess.playUci(s, uci);
    assert.ok(r, uci);
    sans.push(r.san);
    s = r.state;
  }
  assert.deepEqual(sans, ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#']);
  assert.deepEqual(chess.status(s), { over: true, result: '1-0', reason: 'checkmate', check: true, winner: 'w' });
  assert.equal(chess.playUci(chess.newGame(), 'e2e5'), null);
  assert.equal(chess.playUci(chess.newGame(), 'e7e5'), null, 'black cannot move first');
  assert.equal(chess.playUci(chess.newGame(), "e2e4'; drop"), null);
});

test('chess: stalemate, insufficient material and repetition are draws', () => {
  assert.equal(chess.status(chess.fromFEN('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).reason, 'stalemate');
  assert.equal(chess.status(chess.fromFEN('8/8/4k3/8/8/3NK3/8/8 w - - 0 1')).reason, 'material');
  let s = chess.newGame();
  for (const uci of ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']) s = chess.playUci(s, uci).state;
  assert.equal(chess.status(s).reason, 'repetition');
});

test('chess AI finds mate in one and only plays legal moves', () => {
  const s = chess.fromFEN('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4');
  assert.equal(chessAi.chooseMove(s, chessAi.LEVELS.medium), 'h5f7');
  let g = chess.newGame();
  for (let i = 0; i < 40 && !chess.status(g).over; i++) {
    const r = chess.playUci(g, chessAi.chooseMove(g, chessAi.LEVELS.easy));
    assert.ok(r);
    g = r.state;
  }
});

// ---------- nərd ----------

test('nərd: opening moves, blocked points and whole-turn validation', () => {
  const s = nard.newGame(fixedRoll([3, 1]));
  const moves = nard.legalMoves(s);
  assert.ok(moves.some((m) => m.from === 7 && m.to === 4 && m.die === 3));
  assert.ok(!moves.some((m) => m.from === 12 && m.to === 11), 'cannot land on 2+ opponent checkers');
  assert.equal(nard.playTurn(s, [{ from: 7, to: 4, die: 3 }], fixedRoll([6, 5])), null, 'must use every playable die');
  const next = nard.playTurn(s, [{ from: 7, to: 4, die: 3 }, { from: 5, to: 4, die: 1 }], fixedRoll([6, 5]));
  assert.equal(next.turn, 1);
  assert.equal(next.points[4], 2);
});

test('nərd: hits, bar entry, larger-die rule, bearing off, mars', () => {
  const blank = (over) => nard.deserialize({ points: Array(24).fill(0), bar: [0, 0], off: [0, 0], turn: 0, dice: [], rolled: [], winner: null, result: null, log: [], ...over });
  let h = blank({ dice: [2], rolled: [2, 5] });
  h.points[10] = 1; h.points[8] = -1; h.points[0] = -14;
  h = nard.applySingle(h, { from: 10, to: 8, die: 2 });
  assert.equal(h.bar[1], 1);
  const bar = nard.deserialize({ ...nard.serialize(h), turn: 1, dice: [3, 4], rolled: [3, 4] });
  assert.ok(nard.legalMoves(bar).every((m) => m.from === 'bar'));

  const bo = blank({ off: [12, 14], dice: [6, 5], rolled: [6, 5] });
  bo.points[3] = 2; bo.points[1] = 1; bo.points[22] = -1;
  const bom = nard.legalMoves(bo);
  assert.ok(bom.some((m) => m.from === 3 && m.to === 'off' && m.die === 6));
  assert.ok(!bom.some((m) => m.from === 1 && m.die === 6));

  const w = blank({ off: [14, 0], dice: [2], rolled: [2, 1] });
  w.points[1] = 1; w.points[20] = -15;
  const done = nard.playTurn(w, [{ from: 1, to: 'off', die: 2 }], fixedRoll([1, 2]));
  assert.equal(done.winner, 0);
  assert.equal(done.result, 'mars');
});

test('nərd AI plays only legal turns and beats random play', () => {
  let wins = 0;
  for (let g = 0; g < 6; g++) {
    let s = nard.newGame(nard.randomRoll);
    for (let guard = 0; s.winner === null && guard < 600; guard++) {
      let moves = [];
      if (s.turn === 1) moves = nardAi.chooseTurn(s, nardAi.LEVELS.hard);
      else {
        let t = s;
        for (;;) {
          const l = nard.legalMoves(t);
          if (!l.length) break;
          const m = l[Math.floor(Math.random() * l.length)];
          moves.push(m);
          t = nard.applySingle(t, m);
          if (t.off[s.turn] === 15) break;
        }
      }
      const n = nard.playTurn(s, moves, nard.randomRoll);
      assert.ok(n, 'turn must be legal');
      s = n;
    }
    if (s.winner === 1) wins++;
  }
  assert.ok(wins >= 4, `AI won ${wins}/6`);
});

// ---------- domino ----------

test('domino: deal, hidden information and move validation', () => {
  const s = domino.newGame(seeded(7));
  assert.equal(new Set([...s.hands[0], ...s.hands[1], ...s.boneyard]).size, 28);
  const v = domino.viewFor(s, 0);
  assert.ok(!('hands' in v) && !('boneyard' in v));
  assert.equal(v.opponentCount, 7);
  assert.equal(domino.play(s, 1 - s.turn, { type: 'play', tile: s.hands[1 - s.turn][0], side: 'left' }), null);
  assert.equal(domino.play(s, s.turn, { type: 'draw' }), null, 'cannot draw while holding a playable tile');
});

test('domino: blocked round and a full match to 101', () => {
  let b = { ...domino.newGame(seeded(1)), hands: [['0-1'], ['5-6']], boneyard: [], chain: [{ tile: '3-3', l: 3, r: 3 }], turn: 0, passes: 0, scores: [0, 0] };
  b = domino.play(b, 0, { type: 'pass' });
  b = domino.play(b, 1, { type: 'pass' });
  assert.equal(b.roundResult.winner, 0);
  assert.equal(b.scores[0], 11);

  let g = domino.newGame(seeded(3));
  for (let i = 0; g.winner === null && i < 5000; i++) {
    if (g.roundResult) { g = domino.nextRound(g, seeded(i)); continue; }
    const n = domino.play(g, g.turn, dominoAi.chooseMove(g, g.turn, dominoAi.LEVELS.medium));
    assert.ok(n);
    g = n;
  }
  assert.ok(g.winner !== null && Math.max(...g.scores) >= domino.TARGET);
});

// ---------- registry (what the online rooms use) ----------

test('registry: every game creates, validates turns and reports outcomes', () => {
  const rng = seeded(11);
  const c = GAMES.sahmat;
  let cs = c.create(rng);
  assert.equal(c.turn(cs), 0);
  assert.equal(c.apply(cs, 1, { type: 'move', uci: 'e7e5' }, rng), null, 'guest cannot move for white');
  cs = c.apply(cs, 0, { type: 'move', uci: 'e2e4' }, rng);
  assert.equal(c.turn(cs), 1);
  assert.deepEqual(cs.moves, ['e4']);

  const n = GAMES.nerd;
  const ns = n.create(rng);
  assert.equal(n.turn(ns), ns.turn);
  assert.equal(n.apply(ns, 1 - ns.turn, { type: 'turn', moves: [] }, rng), null);
  assert.equal(ns.dice.length >= 2, true, 'server rolled the dice');

  const d = GAMES.domino;
  const ds = d.create(rng);
  const view = d.view(ds, 1);
  assert.equal(view.hand.length, 7);
  assert.ok(!JSON.stringify(view).includes(JSON.stringify(ds.hands[0])), 'opponent hand never in the view');
});

test('registry: a nərd turn is recorded for the other player, with only validated fields', () => {
  const rng = seeded(5);
  const n = GAMES.nerd;
  const start = n.create(rng);
  const mover = start.turn;
  const moves = nardAi.chooseTurn(nard.deserialize(start), { randomness: 0 });
  const sent = moves.map((m) => ({ ...m, note: '<script>', extra: { x: 1 } }));
  const next = n.apply(start, mover, { type: 'turn', moves: sent }, rng);
  assert.ok(next, 'legal turn accepted');
  assert.equal(next.last.player, mover);
  assert.deepEqual(next.last.moves, moves.map(({ from, to, die }) => ({ from, to, die })));
  assert.deepEqual(n.view(next, 1 - mover).last, next.last, 'the opponent sees what changed');
  assert.equal(n.view(start, 0).last, null);
});
