// VAZEDGAME — the computer's move for any board game (runs in a worker when
// the browser allows it, otherwise on the page).
import * as chess from '../../engines/chess.js';
import { chooseMove as chessMove, LEVELS as CHESS } from '../../engines/chess-ai.js';
import * as nard from '../../engines/nard.js';
import { chooseTurn, LEVELS as NARD } from '../../engines/nard-ai.js';
import * as domino from '../../engines/domino.js';
import { chooseMove as dominoMove, LEVELS as DOMINO } from '../../engines/domino-ai.js';

/** Returns a move in the registry's format, or null when there is none. */
export function decide(game, state, level, seat) {
  if (game === 'sahmat') {
    const uci = chessMove(chess.deserialize(state), CHESS[level] || CHESS.medium);
    return uci ? { type: 'move', uci } : null;
  }
  if (game === 'nerd') {
    const s = nard.deserialize(state);
    if (nard.awaitingRoll(s)) return { type: 'roll' };
    return { type: 'turn', moves: chooseTurn(s, NARD[level] || NARD.medium) };
  }
  if (game === 'domino') {
    return dominoMove(domino.deserialize(state), seat, DOMINO[level] || DOMINO.medium);
  }
  return null;
}
