// VAZEDGAME — tiny DOM helpers. User data only ever reaches the page as text
// (textContent / attribute values), never as HTML.

const SVG_NS = 'http://www.w3.org/2000/svg';

function append(parent, child) {
  if (child === null || child === undefined || child === false || child === true) return;
  if (Array.isArray(child)) {
    child.forEach((c) => append(parent, c));
    return;
  }
  parent.appendChild(typeof child === 'object' && child.nodeType ? child : document.createTextNode(String(child)));
}

function applyProps(el, props) {
  for (const [key, value] of Object.entries(props || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') el.setAttribute('class', Array.isArray(value) ? value.filter(Boolean).join(' ') : value);
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'value' && 'value' in el) el.value = value;
    else if (key === 'checked' || key === 'disabled' || key === 'selected') el[key] = Boolean(value);
    else el.setAttribute(key, value === true ? '' : String(value));
  }
}

/** h('a', { href: '#/', class: 'x', onClick }, 'text', child, [more]) */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  applyProps(el, props);
  append(el, children);
  return el;
}

/** Same as h() for SVG elements. */
export function s(tag, props, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  applyProps(el, props);
  append(el, children);
  return el;
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

/** HTML-escapes text. Prefer h()/textContent; kept for the rare string case. */
export function escape(value) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value).replace(/[&<>"']/g, (c) => map[c]);
}

/** The brand eagle (same artwork as /img/eagle.svg). */
export function eagle(props = {}) {
  return s('svg', { viewBox: '0 0 120 120', 'aria-hidden': 'true', focusable: 'false', ...props },
    s('path', { class: 'eagle-body', d: 'M10 104 L20 74 L12 72 L26 52 L18 48 L36 32 L30 28 L52 16 L78 11 L98 18 L112 29 L119 44 L117 62 L106 73 L107 56 L100 52 L95 57 L87 58 L92 67 L79 71 L70 67 L61 85 L53 110 L45 94 L34 106 L27 91 Z' }),
    s('path', { class: 'eagle-cut', d: 'M70 30 L95 24 L92 31 L74 36 Z' }),
    s('path', { class: 'eagle-cut', d: 'M97 21 L101 21 L106 48 L101 50 Z' }));
}
