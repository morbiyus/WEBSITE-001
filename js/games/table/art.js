// VAZEDGAME — shared artwork for the table games: metallic gradients, the
// chess pieces (original drawings), dice and domino tiles. Everything is
// built as DOM/SVG nodes, never from HTML strings.
import { s, EAGLE_PATH, EAGLE_VIEWBOX } from '../../lib/dom.js';

export { ensureDefs } from '../../ui/defs.js';

// ---------- chess pieces (45 × 45 drawings) ----------
const BASE = 'M9.5 40.5 H35.5 L33.5 35 H11.5 Z';
const PIECES = {
  p: [
    ['path', { d: BASE }],
    ['path', { d: 'M15 35 L18.5 24.5 H26.5 L30 35 Z' }],
    ['ellipse', { cx: '22.5', cy: '24', rx: '7', ry: '2' }],
    ['circle', { cx: '22.5', cy: '16.5', r: '6' }],
  ],
  r: [
    ['path', { d: BASE }],
    ['path', { d: 'M14 35 L15.2 18.5 H29.8 L31 35 Z' }],
    ['path', { d: 'M12 18.5 V9.5 H16.2 V12.8 H20.3 V9.5 H24.7 V12.8 H28.8 V9.5 H33 V18.5 Z' }],
    ['path', { class: 'pc-line', d: 'M15 30 H30 M15.6 22.5 H29.4' }],
  ],
  b: [
    ['path', { d: BASE }],
    ['path', { d: 'M15 35 C16 29 18 26.5 18.5 24.5 H26.5 C27 26.5 29 29 30 35 Z' }],
    ['ellipse', { cx: '22.5', cy: '24', rx: '7', ry: '2' }],
    ['path', { d: 'M22.5 7 C28.5 11.5 30.5 17 27 22 H18 C14.5 17 16.5 11.5 22.5 7 Z' }],
    ['circle', { cx: '22.5', cy: '5.2', r: '2' }],
    ['path', { class: 'pc-line', d: 'M25 12 L20.5 17.5' }],
  ],
  n: [
    ['path', { d: BASE }],
    ['path', { d: 'M14 35 C14 28.5 17.5 25.5 21 22.5 C18.5 22.6 15.8 23.6 13.2 24.4 C10.6 25.2 8.7 23 9.9 20.6 C12 16.2 15 12.4 18 9.4 L18 5.2 L21.6 8.4 C27.4 8.2 32.4 12.4 32.9 19 C33.4 26 30.2 30 31 35 Z' }],
    ['circle', { class: 'pc-eye', cx: '19.6', cy: '13.4', r: '1.3' }],
    ['path', { class: 'pc-line', d: 'M24.5 10.5 C29 13.5 30 20 29 27.5' }],
  ],
  q: [
    ['path', { d: BASE }],
    ['path', { d: 'M14 35 L16 24 H29 L31 35 Z' }],
    ['path', { d: 'M11.8 13 L16.2 23 H28.8 L33.2 13 L28 18.3 L25.6 10.2 L22.5 17.5 L19.4 10.2 L17 18.3 Z' }],
    ['ellipse', { cx: '22.5', cy: '23.4', rx: '7.6', ry: '1.9' }],
    ['circle', { cx: '11.6', cy: '12', r: '2' }],
    ['circle', { cx: '19.3', cy: '9', r: '2' }],
    ['circle', { cx: '25.7', cy: '9', r: '2' }],
    ['circle', { cx: '33.4', cy: '12', r: '2' }],
  ],
  k: [
    ['path', { d: BASE }],
    ['path', { d: 'M14 35 L15.5 22.5 H29.5 L31 35 Z' }],
    ['path', { d: 'M13 22.5 C11.8 16.5 16 13.2 22.5 15.2 C29 13.2 33.2 16.5 32 22.5 Z' }],
    ['ellipse', { cx: '22.5', cy: '22.8', rx: '8', ry: '1.9' }],
    ['path', { d: 'M21.2 3.5 H23.8 V6.8 H27 V9.4 H23.8 V14 H21.2 V9.4 H18 V6.8 H21.2 Z' }],
  ],
};
export const PIECE_NAMES = { p: 'piyada', r: 'top', n: 'at', b: 'fil', q: 'vəzir', k: 'şah' };

/** Chess piece from its FEN letter (uppercase = white). */
export function pieceSvg(letter) {
  const type = letter.toLowerCase();
  const white = letter !== type;
  return s('svg', { class: ['piece', white ? 'piece-w' : 'piece-b'], viewBox: '0 0 45 45', 'aria-hidden': 'true', focusable: 'false' },
    PIECES[type].map(([tag, attrs]) => s(tag, { class: 'pc', ...attrs })));
}

// ---------- dice ----------
const PIP_SPOTS = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
  6: [[0.27, 0.25], [0.73, 0.25], [0.27, 0.5], [0.73, 0.5], [0.27, 0.75], [0.73, 0.75]],
};

/** A die face as an SVG group at (x, y) with the given size. */
export function dieGroup(value, x, y, size, used = false) {
  return s('g', { class: ['die', used && 'is-used'], transform: `translate(${x} ${y})` },
    s('rect', { class: 'die-body', width: size, height: size, rx: size * 0.18 }),
    (PIP_SPOTS[value] || []).map(([px, py]) => s('circle', { class: 'die-pip', cx: px * size, cy: py * size, r: size * 0.085 })));
}

// ---------- domino tiles ----------
const DOMINO_SPOTS = {
  0: [],
  1: [[0.5, 0.5]],
  2: [[0.25, 0.25], [0.75, 0.75]],
  3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
  4: [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]],
  5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
  6: [[0.25, 0.22], [0.75, 0.22], [0.25, 0.5], [0.75, 0.5], [0.25, 0.78], [0.75, 0.78]],
};

/**
 * A domino tile: `a` on the left/top half, `b` on the right/bottom half.
 * vertical = true draws it standing (doubles in the chain, tiles in hand).
 */
export function dominoSvg(a, b, { vertical = false, back = false } = {}) {
  const w = vertical ? 50 : 100;
  const hgt = vertical ? 100 : 50;
  const half = (value, ox, oy) => (DOMINO_SPOTS[value] || []).map(([px, py]) => {
    // Six is drawn in two columns along the long side of the tile.
    const [x, y] = vertical || value !== 6 ? [px, py] : [py, px];
    return s('circle', { class: 'dom-pip', cx: ox + 6 + x * 38, cy: oy + 6 + y * 38, r: 4.6 });
  });
  if (back) {
    return s('svg', { class: 'domino domino-back', viewBox: `0 0 ${w} ${hgt}`, 'aria-hidden': 'true', focusable: 'false' },
      s('rect', { class: 'dom-body', x: '1.5', y: '1.5', width: w - 3, height: hgt - 3, rx: '7' }),
      s('svg', { x: vertical ? 9 : 30, y: vertical ? 34 : 9, width: '32', height: '32', viewBox: EAGLE_VIEWBOX },
        s('path', { class: 'dom-eagle', 'fill-rule': 'evenodd', d: EAGLE_PATH })));
  }
  return s('svg', { class: 'domino', viewBox: `0 0 ${w} ${hgt}`, 'aria-hidden': 'true', focusable: 'false' },
    s('rect', { class: 'dom-body', x: '1.5', y: '1.5', width: w - 3, height: hgt - 3, rx: '7' }),
    vertical
      ? s('line', { class: 'dom-split', x1: '8', y1: '50', x2: '42', y2: '50' })
      : s('line', { class: 'dom-split', x1: '50', y1: '8', x2: '50', y2: '42' }),
    half(a, 0, 0),
    vertical ? half(b, 0, 50) : half(b, 50, 0));
}
