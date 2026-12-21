// VAZEDGAME — the Delta Force pictures: the stage with the Delta Force cover
// and the coins on the packages. Both are the owner's pictures.

import { h } from '../lib/dom.js';

const ART = '/img/delta/';

/** The cover on the right, the page's own words on the left; a blurred copy fills the rest of the band. */
export function deltaStage(...copy) {
  return h('div', { class: 'battle-stage delta-stage' },
    h('div', { class: 'battle-picture' },
      h('img', { class: 'battle-glow', src: `${ART}delta-force.webp`, width: '588', height: '330', alt: '', decoding: 'async' }),
      h('img', { class: 'battle-cover', src: `${ART}delta-force.webp`, width: '588', height: '330', alt: '', decoding: 'async', fetchpriority: 'high' })),
    h('div', { class: 'battle-copy' }, copy));
}

/** The Delta Coins as a small square icon (catalog tile, home band). */
export function deltaIcon(props = {}) {
  return h('img', {
    class: ['uc-coin', props.class], src: `${ART}delta-ikon.webp`, width: '256', height: '256',
    alt: '', 'aria-hidden': 'true', decoding: 'async',
  });
}

/** The same coins on every package. */
export function deltaPackArt() {
  return h('img', { class: 'uc-pack-art', src: `${ART}delta-paket.webp`, width: '480', height: '360', alt: '', loading: 'lazy', decoding: 'async' });
}
