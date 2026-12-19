// VAZEDGAME — shared artwork for the table games: the metallic gradients and
// the chess pieces. The pieces are pictures of a turned boxwood and ebony set,
// rendered by scripts/art3d/scenes/chess.mjs.
import { h } from '../../lib/dom.js';

export { ensureDefs } from '../../ui/defs.js';

export const PIECE_NAMES = { p: 'piyada', r: 'top', n: 'at', b: 'fil', q: 'vəzir', k: 'şah' };

const ART = '/img/chess/';
const TWINS = 'brnp'; // pieces with a second picture, so that two of a kind are not copies of each other

/** Every picture a chess game needs. */
export const CHESS_PICTURES = ['board', 'get', 'vur', 'sec', 'sah',
  ...Object.keys(PIECE_NAMES).flatMap((k) => [`s${k}`, `w${k}1`, `b${k}1`, ...(TWINS.includes(k) ? [`w${k}2`, `b${k}2`] : [])])]
  .map((name) => `${ART}${name}.webp`);

/** Chess piece from its FEN letter (uppercase = white): its shadow on the board and the piece itself. */
export function pieceArt(letter, look = 1) {
  const kind = letter.toLowerCase();
  const body = `${letter === kind ? 'b' : 'w'}${kind}${TWINS.includes(kind) ? look : 1}`;
  const picture = (cls, name) => h('img', { class: cls, src: `${ART}${name}.webp`, alt: '', decoding: 'sync', draggable: 'false' });
  return h('span', { class: 'piece', 'aria-hidden': 'true' }, picture('piece-shadow', `s${kind}`), picture('piece-body', body));
}
