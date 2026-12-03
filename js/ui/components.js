// VAZEDGAME — shared building blocks.
import { h } from '../lib/dom.js';
import { formatPrice, AVAILABILITY, ORDER_STATUS } from '../lib/format.js';

export function link(href, text, props = {}) {
  return h('a', { href, ...props }, text);
}

export function button(text, props = {}) {
  return h('button', { type: 'button', ...props }, text);
}

/** Cover image with a fixed 3:4 frame; falls back to the eagle mark. */
export function cover(url, alt, props = {}) {
  const frame = h('div', { class: ['cover', props.class] });
  if (url) {
    const img = h('img', { src: url, alt: alt || '', loading: 'lazy', decoding: 'async' });
    img.addEventListener('error', () => {
      img.remove();
      frame.classList.add('cover-empty');
    }, { once: true });
    frame.appendChild(img);
  } else {
    frame.classList.add('cover-empty');
  }
  return frame;
}

export function chips(...values) {
  return h('ul', { class: 'chips', 'aria-label': 'Platforma və region' },
    values.filter(Boolean).map((v) => h('li', { class: 'chip' }, v)));
}

export function availability(value) {
  return h('span', { class: ['availability', `availability-${value}`] }, AVAILABILITY[value] || value);
}

export function statusBadge(status) {
  return h('span', { class: ['status', `status-${status}`] }, (ORDER_STATUS[status] || {}).label || status);
}

/** Catalog card: cover, title, platform + region, price, availability, action. */
export function productCard(p) {
  const href = `#/mehsul/${p.slug}`;
  const isGame = p.kind === 'browser';
  const action = isGame
    ? h('a', { class: 'btn btn-primary btn-small', href: `#/oyna/${p.slug}` }, 'Oyna')
    : p.availability === 'out_of_stock'
      ? h('span', { class: 'btn btn-disabled btn-small', 'aria-disabled': 'true' }, 'Stokda yoxdur')
      : h('a', { class: 'btn btn-primary btn-small', href }, p.availability === 'preorder' ? 'Ön sifariş et' : 'Sifariş et');

  return h('article', { class: 'product-card' },
    h('a', { class: 'product-card-media', href, tabindex: '-1', 'aria-hidden': 'true' }, cover(p.coverUrl, '')),
    h('div', { class: 'product-card-body' },
      h('h3', { class: 'product-card-title' }, h('a', { href }, p.title)),
      chips(p.platform, p.region),
      h('div', { class: 'product-card-foot' },
        h('div', { class: 'product-card-price' },
          h('span', { class: 'price' }, formatPrice(p.price)),
          availability(isGame ? 'available' : p.availability)),
        action)));
}

export function emptyState(title, text, actionNode) {
  return h('div', { class: 'empty' }, h('h3', null, title), text ? h('p', null, text) : null, actionNode || null);
}

export function errorState(err, retry) {
  return h('div', { class: 'empty empty-error', role: 'alert' },
    h('h3', null, 'Məlumat yüklənmədi'),
    h('p', null, (err && err.message) || 'Xəta baş verdi.'),
    retry ? button('Yenidən cəhd et', { class: 'btn btn-ghost', onClick: retry }) : null);
}

export function loading(text = 'Yüklənir...') {
  return h('div', { class: 'loading', role: 'status' }, text);
}

export function pageHead(title, lead) {
  return h('header', { class: 'page-head container' }, h('h1', null, title), lead ? h('p', { class: 'lead' }, lead) : null);
}
