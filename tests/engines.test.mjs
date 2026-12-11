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

/** A new game of `variant` after the opening throw `roll` ([white's die, black's die]). */
const nardOpened = (variant, roll) => nard.rollDice(nard.newGame(variant), fixedRoll(roll));

test('nərd: opening moves, blocked points and whole-turn validation', () => {
  const s = nardOpened('qisa', [3, 1]);
  const moves = nard.legalMoves(s);
  assert.ok(moves.some((m) => m.from === 7 && m.to === 4 && m.die === 3));
  assert.ok(!moves.some((m) => m.from === 12 && m.to === 11), 'cannot land on 2+ opponent checkers');
  assert.equal(nard.playTurn(s, [{ from: 7, to: 4, die: 3 }]), null, 'must use every playable die');
  const next = nard.playTurn(s, [{ from: 7, to: 4, die: 3 }, { from: 5, to: 4, die: 1 }]);
  assert.equal(next.turn, 1);
  assert.equal(next.points[4], 2);
  assert.ok(nard.awaitingRoll(next), 'the next player throws the dice first');
  assert.deepEqual(next.rolled, []);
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
  const done = nard.playTurn(w, [{ from: 1, to: 'off', die: 2 }]);
  assert.equal(done.winner, 0);
  assert.equal(done.result, 'mars');
});

const nardBlank = (over) => nard.deserialize({ points: Array(24).fill(0), bar: [0, 0], off: [0, 0], turn: 0, dice: [], rolled: [], winner: null, result: null, log: [], ...over });
const uzunBlank = (over) => nardBlank({ variant: 'uzun', turns: [5, 5], ...over });

test('nərd: a new game waits for the opening throw; the higher die starts, a tie is thrown again', () => {
  const s = nard.newGame('qisa');
  assert.equal(s.opening, true);
  assert.equal(s.turn, 0, 'white throws the opening dice');
  assert.ok(nard.awaitingRoll(s));
  assert.equal(nard.legalMoves(s).length, 0);
  assert.equal(nard.playTurn(s, []), null, 'nothing is played before the throw');
  // One throw: white's die, then black's. A tie is thrown again.
  const tie = nard.rollDice(s, fixedRoll([4, 4]));
  assert.equal(tie.opening, true);
  assert.ok(nard.awaitingRoll(tie));
  assert.deepEqual(tie.log.at(-1), { opening: [4, 4], tie: true });
  const black = nard.rollDice(tie, fixedRoll([2, 5]));
  assert.equal(black.turn, 1, 'black threw the higher die');
  assert.equal(black.opening, false);
  assert.deepEqual(black.dice, [2, 5], 'the starter plays both opening numbers');
  assert.deepEqual(black.log.at(-1), { player: 1, opening: [2, 5] });
  assert.equal(black.throws, 2);
  assert.equal(black.throwBy, 0);
  assert.equal(nard.rollDice(black, fixedRoll([1, 1])), null, 'one throw per turn');
  const next = nard.playTurn(black, nard.sequences(black)[0].moves);
  const doubled = nard.rollDice(next, fixedRoll([3, 3]));
  assert.equal(doubled.turn, 0);
  assert.deepEqual(doubled.dice, [3, 3, 3, 3], 'a double is played four times');
  assert.equal(doubled.throwBy, 0);
  const white = nardOpened('qisa', [6, 1]);
  assert.equal(white.turn, 0);
  assert.deepEqual(white.dice, [6, 1]);
});

test('uzun nərd: all checkers start on the head and both sides go the same way round', () => {
  const s = nard.newGame();
  assert.equal(s.variant, 'uzun', 'uzun nərd is the default');
  assert.equal(s.points[23], 15, 'white: top right from its side');
  assert.equal(s.points[11], -15, 'black: top right from its own side (bottom left from white)');
  assert.equal(s.points.filter(Boolean).length, 2);
  assert.equal(nard.pipCount(s, 0), 15 * 24);
  assert.equal(nard.pipCount(s, 1), 15 * 24);

  const w = nard.rollDice(s, fixedRoll([6, 5]));
  assert.ok(nard.legalMoves(w).every((m) => m.from === 23));
  const after = nard.applySingle(w, { from: 23, to: 17, die: 6 });
  assert.deepEqual(nard.legalMoves(after), [{ from: 17, to: 12, die: 5 }], 'only one checker leaves the head');
  assert.equal(nard.playTurn(w, [{ from: 23, to: 17, die: 6 }, { from: 23, to: 18, die: 5 }]), null);

  // Black travels 11 → 0, then 23 → 12.
  const b = nard.rollDice(s, fixedRoll([1, 3]));
  assert.equal(b.turn, 1);
  assert.deepEqual(nard.legalMoves(b).map((m) => m.to).sort((x, y) => x - y), [8, 10]);
  const late = uzunBlank({ turn: 1, dice: [3], rolled: [3, 1] });
  late.points[1] = -1; late.points[11] = -14; late.points[23] = 15;
  assert.deepEqual(nard.legalMoves(late).filter((m) => m.from === 1), [{ from: 1, to: 22, die: 3 }], 'black goes round from 0 to 23');
});

test('uzun nərd: no hitting; two checkers leave the head only on a first 6-6, 4-4 or 3-3', () => {
  const s = uzunBlank({ dice: [2, 1], rolled: [2, 1] });
  s.points[12] = 1; s.points[10] = -1; s.points[0] = 14; s.points[22] = -14;
  const moves = nard.legalMoves(s);
  assert.ok(!moves.some((m) => m.to === 10), 'a point with any opponent checker is closed');
  const played = nard.playTurn(s, [{ from: 12, to: 11, die: 1 }, { from: 11, to: 9, die: 2 }]);
  assert.equal(played.points[10], -1, 'nothing is ever hit');
  assert.deepEqual(played.bar, [0, 0]);

  // Black's first turn after white played 6-5: 6-6 takes two checkers off the head.
  const firstTurn = (turns) => {
    const t = nard.deserialize({ ...nard.serialize(nard.newGame()), opening: false, turn: 1, turns });
    t.points[23] = 14; t.points[12] = 1;
    return nard.rollDice(t, fixedRoll([6, 6]));
  };
  const first = nard.sequences(firstTurn([1, 0]));
  assert.equal(first.length, 1);
  assert.deepEqual(first[0].moves, [{ from: 11, to: 5, die: 6 }, { from: 11, to: 5, die: 6 }]);
  const later = nard.sequences(firstTurn([1, 1]));
  assert.ok(later.every((o) => o.moves.filter((m) => m.from === 11).length === 1), 'later on, one checker per turn');
});

test('uzun nərd: six points in a row may not shut in every opponent checker', () => {
  const wall = (blackAhead) => {
    const s = uzunBlank({ dice: [3, 2], rolled: [3, 2] });
    s.points[10] = 2; s.points[9] = 2; s.points[8] = 3; s.points[7] = 2; s.points[6] = 2; s.points[0] = 4;
    s.points[11] = blackAhead ? -14 : -15;
    if (blackAhead) s.points[3] = -1; // a black checker already past the wall
    return nard.legalMoves(s);
  };
  assert.ok(!wall(false).some((m) => m.to === 5), 'closing 10..5 would trap all 15 black checkers');
  assert.ok(wall(true).some((m) => m.to === 5), 'allowed once a black checker is in front of it');
});

test('uzun nərd: bearing off, mars and the registry points', () => {
  const s = uzunBlank({ off: [14, 0], dice: [6, 2], rolled: [6, 2] });
  s.points[1] = 1; s.points[16] = -15;
  assert.deepEqual(nard.legalMoves(s), [{ from: 1, to: 'off', die: 6 }], 'the larger die when only one can be used');
  const mars = nard.playTurn(s, [{ from: 1, to: 'off', die: 6 }]);
  assert.equal(mars.winner, 0);
  assert.equal(mars.result, 'mars');
  assert.equal(GAMES.nerd.outcome(nard.serialize(mars)).points, 2);
  const normal = uzunBlank({ off: [14, 1], dice: [6, 2], rolled: [6, 2] });
  normal.points[1] = 1; normal.points[16] = -14;
  assert.equal(GAMES.nerd.outcome(nard.serialize(nard.playTurn(normal, [{ from: 1, to: 'off', die: 6 }]))).points, 1);
  const outside = uzunBlank({ dice: [6, 5], rolled: [6, 5] });
  outside.points[2] = 14; outside.points[7] = 1; outside.points[16] = -15;
  assert.ok(!nard.legalMoves(outside).some((m) => m.to === 'off'), 'bearing off waits until all 15 are home');
});

test('nərd: koks (3 points) when the loser still has a checker in the winner home or on the bar', () => {
  const lastWhite = (setup) => {
    const s = nardBlank({ off: [14, 0], dice: [2], rolled: [2, 1], ...setup.over });
    s.points[1] = 1;
    setup.place(s.points);
    return nard.playTurn(s, [{ from: 1, to: 'off', die: 2 }]);
  };
  const inHome = lastWhite({ over: {}, place: (p) => { p[0] = -1; p[20] = -14; } });
  assert.equal(inHome.result, 'koks');
  assert.equal(GAMES.nerd.outcome(nard.serialize(inHome)).points, 3);
  const onBar = lastWhite({ over: { bar: [0, 1] }, place: (p) => { p[20] = -14; } });
  assert.equal(onBar.result, 'koks');
  const mars = lastWhite({ over: {}, place: (p) => { p[20] = -15; } });
  assert.equal(mars.result, 'mars');
  assert.equal(GAMES.nerd.outcome(nard.serialize(mars)).points, 2);
  const normal = lastWhite({ over: { off: [14, 1] }, place: (p) => { p[0] = -1; p[20] = -13; } });
  assert.equal(normal.result, 'normal');
});

test('nərd: a turn with no possible move is passed; the history keeps rolls and hits', () => {
  // White on the bar against a closed black home board.
  const s = nardBlank({ bar: [1, 0], dice: [3, 4], rolled: [3, 4] });
  for (let i = 18; i < 24; i++) s.points[i] = -2;
  s.points[2] = -3; s.points[10] = 14;
  assert.equal(nard.legalMoves(s).length, 0);
  const passed = nard.playTurn(s, []);
  assert.ok(passed, 'an empty turn is accepted when nothing can be played');
  assert.equal(passed.turn, 1);
  assert.deepEqual(passed.log.at(-1), { player: 0, rolled: [3, 4], passed: true });
  assert.ok(nard.awaitingRoll(passed), 'black throws next');

  const h = nardBlank({ dice: [2, 5], rolled: [2, 5] });
  h.points[10] = 1; h.points[8] = -1; h.points[0] = -14; h.points[20] = 14;
  const hit = nard.playTurn(h, [{ from: 10, to: 8, die: 2 }, { from: 20, to: 15, die: 5 }]);
  assert.deepEqual(hit.log.at(-1), { player: 0, rolled: [2, 5], moves: 2, hits: 1 });

  const next = GAMES.nerd.apply(nard.serialize(h), 0, { type: 'turn', moves: [{ from: 10, to: 8, die: 2 }, { from: 20, to: 15, die: 5 }] }, seeded(3));
  assert.deepEqual(next.last.rolled, [2, 5]);
  assert.equal(next.last.hits, 1);
});

test('nərd AI: sees blots while the checkers are in contact', () => {
  const s = nardOpened('qisa', [3, 1]);
  assert.equal(nardAi.contact(s, 0), true, 'the opening position is not a race');
  assert.equal(nardAi.contact(s, 1), true);
  const race = nardBlank({});
  race.points[3] = 15; race.points[20] = -15;
  assert.equal(nardAi.contact(race, 0), false, 'checkers that have passed each other race');
  const safe = nard.applySingle(nard.applySingle(s, { from: 7, to: 4, die: 3 }), { from: 5, to: 4, die: 1 });
  const blots = nard.applySingle(nard.applySingle(s, { from: 23, to: 20, die: 3 }), { from: 23, to: 22, die: 1 });
  assert.ok(nardAi.evaluate(safe, 0) > nardAi.evaluate(blots, 0), 'making the 5-point beats two blots');
});

test('nərd AI: in a race brings the last checkers home instead of piling them deep', () => {
  const s = nardBlank({ off: [2, 0], dice: [3, 1], rolled: [3, 1] });
  s.points[0] = 2; s.points[1] = 2; s.points[2] = 2; s.points[8] = 3; s.points[10] = 4; s.points[21] = -15;
  assert.equal(nardAi.contact(s, 0), false);
  const moves = nardAi.chooseTurn(s, { randomness: 0 });
  assert.ok(moves.every((m) => m.from > 5), `moved outside checkers, got ${JSON.stringify(moves)}`);
});

test('nərd AI: keeps blots out of its home while the opponent is on the bar', () => {
  const s = nardBlank({ bar: [0, 1], dice: [4, 2], rolled: [4, 2] });
  s.points[7] = 1; s.points[12] = 14; s.points[22] = -14;
  const moves = nardAi.chooseTurn(s, { randomness: 0 });
  const after = moves.reduce((t, m) => nard.applySingle(t, m), s);
  for (let i = 0; i < 6; i++) assert.ok(after.points[i] !== 1, `no blot on point ${i + 1}`);
});

test('uzun nərd AI: takes a checker off the head and builds walls', () => {
  const s = uzunBlank({ dice: [4], rolled: [4, 4] });
  s.points[23] = 12; s.points[20] = 3; s.points[11] = -15;
  assert.deepEqual(nardAi.chooseTurn(s, { randomness: 0 }), [{ from: 23, to: 19, die: 4 }]);
  const wall = uzunBlank({});
  wall.points[23] = 13; wall.points[17] = 1; wall.points[16] = 1; wall.points[11] = -15;
  const loose = uzunBlank({});
  loose.points[23] = 13; loose.points[17] = 1; loose.points[14] = 1; loose.points[11] = -15;
  assert.ok(nardAi.blocking(wall, 0) > nardAi.blocking(loose, 0), 'two points in a row block more');
});

test('nərd AI plays only legal turns and beats random play (both variants)', () => {
  for (const [variant, games, need] of [['qisa', 6, 4], ['uzun', 4, 3]]) {
    let wins = 0;
    for (let g = 0; g < games; g++) {
      let s = nard.newGame(variant);
      for (let guard = 0; s.winner === null && guard < 1500; guard++) {
        if (nard.awaitingRoll(s)) {
          s = nard.rollDice(s, nard.randomRoll);
          continue;
        }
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
        const n = nard.playTurn(s, moves);
        assert.ok(n, `${variant}: turn must be legal`);
        s = n;
      }
      assert.notEqual(s.winner, null, `${variant}: the game ends`);
      if (s.winner === 1) wins++;
    }
    assert.ok(wins >= need, `${variant}: AI won ${wins}/${games}`);
  }
});

// ---------- domino ----------

test('domino: deal, hidden information, validation and picking from the bazar', () => {
  const s = domino.newGame(seeded(7));
  assert.equal(s.variant, '101');
  assert.equal(new Set([...s.hands[0], ...s.hands[1], ...s.boneyard]).size, 28);
  const v = domino.viewFor(s, 0);
  assert.ok(!('hands' in v) && !('boneyard' in v));
  assert.equal(v.opponentCount, 7);
  assert.equal(v.boneyardCount, 14);
  assert.equal(domino.play(s, 1 - s.turn, { type: 'play', tile: s.hands[1 - s.turn][0], side: 'left' }), null);
  assert.equal(domino.play(s, s.turn, { type: 'draw', index: 0 }), null, 'cannot draw while holding a playable tile');

  // Nothing fits: the player chooses which face-down tile to take.
  const stuck = { ...s, lead: null, turn: 0, hands: [['0-1', '0-2'], ['6-6']], chain: [{ tile: '5-5', l: 5, r: 5 }], boneyard: ['3-4', '1-1', '2-3'] };
  assert.equal(domino.play(stuck, 0, { type: 'draw', index: 3 }), null, 'index out of range');
  assert.equal(domino.play(stuck, 0, { type: 'draw', index: 1.5 }), null);
  const drew = domino.play(stuck, 0, { type: 'draw', index: 1 });
  assert.ok(drew.hands[0].includes('1-1'));
  assert.deepEqual(drew.boneyard, ['3-4', '2-3']);
  assert.equal(drew.turn, 0, 'still your turn after drawing');
});

test('domino 101: opening double, the loser writes, 13 to open, lone 0-0 is 25, 101 loses', () => {
  const s = domino.deal(seeded(1));
  const lowest = [1, 2, 3, 4, 5, 6, 0].map((d) => `${d}-${d}`).find((t) => s.hands[0].includes(t) || s.hands[1].includes(t));
  assert.equal(s.lead, lowest, 'lowest double (1-1 first) opens the match');
  assert.ok(s.hands[s.turn].includes(lowest));
  assert.deepEqual(domino.legalMoves(s).map((m) => m.tile), [lowest], 'only the opening double may be played');

  const base = { ...s, lead: null, boneyard: [], chain: [{ tile: '3-3', l: 3, r: 3 }], passes: 0 };
  // Player 0 dominoes; player 1 holds 9 pips: below 13, so nothing is written yet.
  let r = domino.play({ ...base, turn: 0, hands: [['3-4'], ['4-5']], scores: [0, 0] }, 0, { type: 'play', tile: '3-4', side: 'right' });
  assert.deepEqual([r.roundResult.winner, r.roundResult.loser, r.roundResult.points, r.scores[1]], [0, 1, 0, 0]);
  // Once the score is open, small amounts count.
  r = domino.play({ ...base, turn: 0, hands: [['3-4'], ['4-5']], scores: [0, 20] }, 0, { type: 'play', tile: '3-4', side: 'right' });
  assert.equal(r.scores[1], 29);
  // A lone 0-0 is worth 25.
  r = domino.play({ ...base, turn: 0, hands: [['3-4'], ['0-0']], scores: [0, 0] }, 0, { type: 'play', tile: '3-4', side: 'right' });
  assert.equal(r.scores[1], 25);
  // Reaching 101 loses the match.
  r = domino.play({ ...base, turn: 0, hands: [['3-4'], ['5-6', '6-6']], scores: [40, 80] }, 0, { type: 'play', tile: '3-4', side: 'right' });
  assert.equal(r.scores[1], 103);
  assert.equal(r.winner, 0);
  // Fish: the heavier hand writes its pips.
  let f = { ...base, turn: 0, hands: [['0-1'], ['5-6']], scores: [0, 0] };
  f = domino.play(domino.play(f, 0, { type: 'pass' }), 1, { type: 'pass' });
  assert.deepEqual([f.roundResult.winner, f.roundResult.reason, f.scores[1]], [0, 'blocked', 0], '11 < 13, not written');

  let g = domino.newGame(seeded(3));
  for (let i = 0; g.winner === null && i < 5000; i++) {
    if (g.roundResult) { g = domino.nextRound(g, seeded(i)); continue; }
    const n = domino.play(g, g.turn, dominoAi.chooseMove(g, g.turn, dominoAi.LEVELS.medium));
    assert.ok(n);
    g = n;
  }
  assert.ok(g.winner !== null && g.scores[1 - g.winner] >= 101 && g.scores[g.winner] < 101);
});

test('domino Telefon: the house, four ways, multiples of five and the race to 365', () => {
  const s = domino.newGame(seeded(4), 'telefon');
  assert.equal(s.variant, 'telefon');
  const first = [0, 6, 5, 4, 3, 2, 1].map((d) => `${d}-${d}`).find((t) => s.hands[0].includes(t) || s.hands[1].includes(t));
  assert.equal(s.lead, first, '0-0 first, then 6-6 down');

  // A double on an empty table becomes the house and scores both halves.
  const t0 = { ...s, lead: null, turn: 0, hands: [['5-5', '0-1', '2-6'], ['5-0', '1-6', '4-4']], boneyard: [], chain: [], house: null, arms: null, scores: [0, 0] };
  let t = domino.play(t0, 0, { type: 'play', tile: '5-5', side: 'any' });
  assert.deepEqual(t.house, { tile: '5-5', h: 5 });
  assert.deepEqual([t.scores[0], t.lastScore], [10, { player: 0, points: 10 }]);
  assert.deepEqual(domino.placements(t, '5-0'), ['left'], 'mirror sides offered once');
  assert.ok(!domino.openEnds(t).some((e) => e.side === 'up'), 'up/down closed until both sides are covered');
  t = domino.play(t, 1, { type: 'play', tile: '5-0', side: 'left' });
  assert.equal(domino.endsSum(t), 0 + 10, 'open side of the house still counts double');
  assert.deepEqual([t.scores[1], t.lastScore.points], [10, 10]);
  t = { ...t, turn: 1, hands: [t.hands[0], ['5-4', '4-4']] };
  t = domino.play(t, 1, { type: 'play', tile: '5-4', side: 'right' });
  assert.ok(domino.openEnds(t).some((e) => e.side === 'up' && e.value === 5), 'the house opens up and down');
  assert.equal(domino.endsSum(t), 0 + 4);

  // The first double played onto a line turns the line into an arm.
  const line = { ...t0, chain: [{ tile: '2-5', l: 2, r: 5 }], hands: [['5-5'], ['1-1']] };
  const h = domino.play(line, 0, { type: 'play', tile: '5-5', side: 'right' });
  assert.deepEqual(h.house, { tile: '5-5', h: 5 });
  assert.deepEqual(h.arms.left, [{ tile: '2-5', a: 5, b: 2 }]);
  assert.equal(domino.endsSum(h), 2 + 10);

  // Round end: the winner adds the opponent's pips rounded down to five.
  const end = { ...t0, chain: [{ tile: '2-3', l: 2, r: 3 }], hands: [['3-4'], ['6-6', '1-2']], scores: [0, 0] };
  const e = domino.play(end, 0, { type: 'play', tile: '3-4', side: 'right' });
  assert.deepEqual([e.roundResult.winner, e.roundResult.raw, e.roundResult.points, e.scores[0]], [0, 15, 15, 15]);

  let g = domino.newGame(seeded(9), 'telefon');
  for (let i = 0; g.winner === null && i < 20000; i++) {
    if (g.roundResult) { g = domino.nextRound(g, seeded(i)); continue; }
    const n = domino.play(g, g.turn, dominoAi.chooseMove(g, g.turn, dominoAi.LEVELS.medium));
    assert.ok(n);
    g = n;
  }
  assert.ok(g.winner !== null && g.scores[g.winner] >= 365);
});

test('domino: states saved before the rule sets still load and play', () => {
  const old = domino.newGame(seeded(2));
  delete old.variant; delete old.house; delete old.arms; delete old.lead; delete old.lastScore; delete old.starter;
  const s = domino.deserialize(old);
  assert.equal(s.variant, '101');
  assert.ok(domino.legalMoves(s).length > 0);
  assert.equal(domino.viewFor(old, 0).variant, '101');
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
  assert.equal(ns.variant, 'uzun', 'uzun nərd unless asked otherwise');
  assert.equal(n.create(rng, { variant: 'qisa' }).variant, 'qisa');
  assert.equal(n.create(rng, { variant: 'nope' }).variant, 'uzun');
  assert.deepEqual(n.options(n.create(rng, { variant: 'qisa' })), { variant: 'qisa' }, 'a rematch keeps the variant');
  assert.equal(n.turn(ns), 0, 'white throws the opening dice');
  assert.equal(n.apply(ns, 1, { type: 'roll' }, rng), null, 'not your throw');
  assert.equal(n.apply(ns, 0, { type: 'turn', moves: [] }, rng), null, 'nothing to play before the throw');
  let thrown = ns;
  while (thrown.dice.length === 0) thrown = n.apply(thrown, thrown.turn, { type: 'roll' }, rng);
  assert.equal(thrown.dice.length, 2, 'the server threw the dice when asked');
  assert.equal(n.apply(thrown, thrown.turn, { type: 'roll' }, rng), null, 'one throw per turn');
  assert.equal(n.apply(thrown, 1 - thrown.turn, { type: 'turn', moves: [] }, rng), null);

  const d = GAMES.domino;
  const ds = d.create(rng);
  const view = d.view(ds, 1);
  assert.equal(view.hand.length, 7);
  assert.ok(!JSON.stringify(view).includes(JSON.stringify(ds.hands[0])), 'opponent hand never in the view');
});

test('registry: a nərd turn is recorded for the other player, with only validated fields', () => {
  const rng = seeded(5);
  const n = GAMES.nerd;
  let start = n.create(rng);
  while (start.dice.length === 0) start = n.apply(start, start.turn, { type: 'roll' }, rng);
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
