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
        stop('0', '#4A4036'), stop('0.7', '#1B1713'), stop('1', '#000000'))));
  document.body.appendChild(defs);
}
