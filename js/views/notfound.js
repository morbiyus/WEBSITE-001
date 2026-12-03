import { h, eagle } from '../lib/dom.js';

export async function notFoundView({ message } = {}) {
  return {
    title: 'Səhifə tapılmadı',
    node: h('section', { class: 'notfound container' },
      eagle({ class: 'notfound-mark' }),
      h('h1', null, 'Səhifə tapılmadı'),
      h('p', null, message || 'Keçid köhnəlib və ya səhv yazılıb.'),
      h('div', { class: 'hero-actions' },
        h('a', { class: 'btn btn-primary', href: '#/katalog' }, 'Kataloqa qayıt'),
        h('a', { class: 'btn btn-ghost', href: '#/' }, 'Ana səhifə'))),
  };
}
