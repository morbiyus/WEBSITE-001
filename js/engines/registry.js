// VAZEDGAME — one interface over the four board games, used by the online
// room API (server-authoritative) and by the browser.
//
//   create(rng, options)       → full state (may contain hidden information);
//                                options: { variant } for domino ('101' | 'telefon')
//                                and nərd ('uzun' | 'qisa')
//   options(state)             → (optional) the options a rematch keeps
//   view(state, p)             → what player p (0 = host, 1 = guest) may see
//   turn(state)                → index of the player to move, 'either' when both
//                                may act, or null when over
//   apply(state, p, move, rng) → new state, or null if the move is illegal
//   outcome(state)             → null | { winner: 0|1|null, reason, points }
//   hidden(state)              → (optional) true while the players must not see
//                                each other's side: two people at one device
//                                then hand it over behind a closed screen
//
// `rng` returns a float in [0, 1); the server passes a crypto-backed one.
import * as chess from './chess.js';
import * as nard from './nard.js';
import * as domino from './domino.js';
import * as sea from './sea.js';

const dieFrom = (rng) => () => [1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6)];

const chessGame = {
  title: 'Şahmat',
  create() {
    const s = chess.newGame();
    return { ...chess.serialize(s, []), lastMove: null };
  },
  view(state) {
    return { fen: state.fen, moves: state.moves, lastMove: state.lastMove, resigned: state.resigned ?? null };
  },
  turn(state) {
    if (state.resigned !== undefined && state.resigned !== null) return null;
    const s = chess.deserialize(state);
    return chess.status(s).over ? null : (s.turn === 'w' ? 0 : 1);
  },
  apply(state, p, move) {
    if (!move || move.type !== 'move') return null;
    const s = chess.deserialize(state);
    if ((s.turn === 'w' ? 0 : 1) !== p || chess.status(s).over) return null;
    const r = chess.playUci(s, move.uci);
    if (!r) return null;
    return { ...chess.serialize(r.state, [...state.moves, r.san]), lastMove: move.uci };
  },
  outcome(state) {
    const st = chess.status(chess.deserialize(state));
    if (!st.over) return null;
    return { winner: st.winner === 'w' ? 0 : st.winner === 'b' ? 1 : null, reason: st.reason, points: 1 };
  },
};

const nardGame = {
  title: 'Nərd',
  /** A side that does nothing on its turn for this long has the game called off (no winner). */
  idleLimitMs: 2 * 60 * 1000,
  create(rng, { variant } = {}) {
    return nard.serialize(nard.newGame(nard.VARIANTS.includes(variant) ? variant : 'uzun'));
  },
  /** Settings a rematch keeps. */
  options(state) {
    return { variant: nard.deserialize(state).variant };
  },
  view(state) {
    return { ...nard.serialize(nard.deserialize(state)), last: state.last || null };
  },
  turn(state) {
    return state.winner === null ? state.turn : null;
  },
  apply(state, p, move, rng) {
    if (!move || state.winner !== null || state.turn !== p) return null;
    if (move.type === 'roll') {
      // The dice are thrown when the player throws them (on the server online).
      const rolled = nard.rollDice(nard.deserialize(state), dieFrom(rng));
      return rolled ? { ...nard.serialize(rolled), last: state.last || null } : null;
    }
    if (move.type !== 'turn') return null;
    const next = nard.playTurn(nard.deserialize(state), move.moves);
    if (!next) return null;
    // Remember the turn just played (already checked against the legal moves)
    // so the other player can see what changed.
    const hits = Math.max(0, next.bar[1 - p] - state.bar[1 - p]);
    const last = { player: p, rolled: state.rolled.slice(), hits, moves: move.moves.map((m) => ({ from: m.from, to: m.to, die: m.die })) };
    return { ...nard.serialize(next), last };
  },
  outcome(state) {
    if (state.winner === null) return null;
    return { winner: state.winner, reason: state.result, points: { koks: 3, mars: 2 }[state.result] || 1 };
  },
};

const dominoGame = {
  title: 'Domino',
  /** Between rounds all tiles lie open. */
  hidden(state) {
    return state.winner === null && !state.roundResult;
  },
  create(rng, { variant } = {}) {
    return domino.serialize(domino.newGame(rng, domino.VARIANTS.includes(variant) ? variant : '101'));
  },
  /** Settings a rematch keeps. */
  options(state) {
    return { variant: domino.deserialize(state).variant };
  },
  view(state, p) {
    return domino.viewFor(domino.deserialize(state), p);
  },
  turn(state) {
    if (state.winner !== null) return null;
    return state.roundResult ? 'either' : state.turn;
  },
  apply(state, p, move, rng) {
    if (!move) return null;
    if (move.type === 'next-round') {
      const next = domino.nextRound(domino.deserialize(state), rng);
      return next ? domino.serialize(next) : null;
    }
    const next = domino.play(domino.deserialize(state), p, move);
    return next ? domino.serialize(next) : null;
  },
  outcome(state) {
    if (state.winner === null) return null;
    return { winner: state.winner, reason: state.variant === 'telefon' ? 'telefon' : '101', points: 1 };
  },
};

const seaGame = {
  title: 'Dəniz döyüşü',
  hidden(state) {
    return state.winner === null;
  },
  create() {
    return sea.newGame();
  },
  view(state, p) {
    return sea.viewFor(state, p);
  },
  turn(state) {
    return sea.toMove(state);
  },
  apply(state, p, move, rng) {
    return sea.play(state, p, move, rng);
  },
  outcome(state) {
    return state.winner === null ? null : { winner: state.winner, reason: 'fleet', points: 1 };
  },
};

export const GAMES = { sahmat: chessGame, nerd: nardGame, domino: dominoGame, 'deniz-doyusu': seaGame };
export const GAME_IDS = Object.keys(GAMES);
