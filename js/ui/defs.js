// VAZEDGAME — metallic gradients used across the site (eagle, boards,
// pieces). Referenced from CSS as url(#vg-gold) etc.; added to the page once.
import { s } from '../lib/dom.js';

export function ensureDefs() {
  if (document.getElementById('vg-defs')) return;
  const stop = (offset, color) => s('stop', { offset, 'stop-color': color });
  const defs = s('svg', { id: 'vg-defs', width: '0', height: '0', 'aria-hidden': 'true', focusable: 'false', class: 'svg-defs' },
    s('defs', null,
      s('linearGradient', { id: 'vg-gold', x1: '0', y1: '0', x2: '1', y2: '1' },
        stop('0', '#7A5A1C'), stop('0.28', '#D4AF37'), stop('0.5', '#F7E7A1'), stop('0.72', '#C9A13B'), stop('1', '#6E5018')),
      s('linearGradient', { id: 'vg-ivory', x1: '0', y1: '0', x2: '0', y2: '1' },
        stop('0', '#FFFBF1'), stop('0.6', '#EFE4CC'), stop('1', '#D2C2A0')),
      s('linearGradient', { id: 'vg-ebony', x1: '0', y1: '0', x2: '0', y2: '1' },
        stop('0', '#3A322A'), stop('0.55', '#1A1612'), stop('1', '#050404')),
      s('radialGradient', { id: 'vg-shine', cx: '0.34', cy: '0.28', r: '0.7' },
        s('stop', { offset: '0', 'stop-color': '#FFFBEA', 'stop-opacity': '0.75' }),
        s('stop', { offset: '0.45', 'stop-color': '#FFFBEA', 'stop-opacity': '0.08' }),
        s('stop', { offset: '1', 'stop-color': '#FFFBEA', 'stop-opacity': '0' })),
      s('radialGradient', { id: 'vg-checker-ivory', cx: '0.38', cy: '0.32', r: '0.75' },
        stop('0', '#FFFDF6'), stop('0.7', '#E8DCC0'), stop('1', '#BFAE8A')),
      s('radialGradient', { id: 'vg-checker-ebony', cx: '0.38', cy: '0.32', r: '0.75' },
        stop('0', '#4A4036'), stop('0.7', '#1B1713'), stop('1', '#000000')),
      // The UC coin (js/views/uc.js): a bright milled rim, a bevel that
      // falls into a warm amber face, and raised letters lit from above.
      s('linearGradient', { id: 'vg-uc-rim', x1: '0.15', y1: '0', x2: '0.85', y2: '1' },
        stop('0', '#FFF4C2'), stop('0.22', '#F2C64B'), stop('0.5', '#B87A16'), stop('0.74', '#F6D66E'), stop('1', '#7E4C0A')),
      s('linearGradient', { id: 'vg-uc-bevel', x1: '0.2', y1: '1', x2: '0.8', y2: '0' },
        stop('0', '#FFE9A0'), stop('0.45', '#D99A26'), stop('1', '#6E3F07')),
      s('radialGradient', { id: 'vg-uc-face', cx: '0.4', cy: '0.34', r: '0.72' },
        stop('0', '#FFE07A'), stop('0.42', '#F2AE2E'), stop('0.8', '#C9741A'), stop('1', '#9A520D')),
      s('linearGradient', { id: 'vg-uc-letter', x1: '0', y1: '0', x2: '0', y2: '1' },
        stop('0', '#FFFEF4'), stop('0.45', '#FFF0B8'), stop('0.75', '#F7D46A'), stop('1', '#DDA32E'))));
  document.body.appendChild(defs);
}
