// VAZEDGAME — PUBG Mobile UC top-ups by player ID.
// Packages and prices come from /api/uc. The cart and the orders placed
// from this browser are kept by js/lib/cart.js. After "Təsdiq et" the
// customer has 15 seconds to take the order back with the × and its
// countdown; then the order reaches the admin panel and, when e-mail is set
// up, the seller's inbox. The seller contacts the customer.

import { h, s } from '../lib/dom.js';
import { get, post } from '../lib/api.js';
import { formatPrice } from '../lib/format.js';
import { toast } from '../ui/toast.js';
import { tilt } from '../ui/tilt.js';
import { emptyState, errorState, loading } from '../ui/components.js';
import {
  getCart, onCartChange, qtyOf, setQty, addOne, removeLine, clearCart, cartTotals, MAX_PER_PACKAGE,
  getOrders, saveOrder, updateOrder, forgetOrder,
} from '../lib/cart.js';

export const UC_DESCRIPTION = 'PUBG Mobile hesabına sadəcə ID ilə UC yüklə! Rəsmi və təhlükəsiz sistem, ani çatdırılma və sərfəli qiymətlərlə.';

const WINDOW_MS = 15000;
// The server shows an order to the seller 3 s after its 15 s; ask a little later.
const GRACE_MS = 3500;

const STATUS = {
  pending: ['Təsdiqi gözlənilir', 'Satıcı sizinlə e-poçt və ya telefonla əlaqə saxlayacaq.'],
  confirmed: ['Təsdiqləndi', 'Satıcı ödəniş və yükləmə üçün sizinlə əlaqə saxlayacaq.'],
  completed: ['Tamamlandı', 'UC PUBG Mobile hesabınıza yükləndi.'],
  cancelled: ['Ləğv edildi', 'Satıcı bu sifarişi ləğv edib.'],
  withdrawn: ['İmtina etdiniz', 'Sifariş satıcıya göndərilmədi.'],
};

const MESSAGES = {
  pubg: 'PUBG Mobile ID yalnız rəqəmlərdən ibarət olmalıdır (5–20 rəqəm).',
  email: 'E-poçt ünvanını düzgün yazın, məsələn: ad@gmail.com.',
  phone: 'Mobil nömrəni düzgün yazın, məsələn: +994 50 123 45 67.',
};

const digits = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const ucName = (uc) => `${digits(uc)} UC`;
const lineSum = (price, qty) => (Math.round(price * 100) * qty) / 100;
const isLive = (o) => o.status === 'pending' && Date.now() < o.deadline;
const ringOffset = (left) => (100 * (1 - Math.min(1, left / WINDOW_MS))).toFixed(2);
const xLabel = (secs) => `Sifarişdən imtina et: ${secs} saniyə qalıb`;

// ---------- the coin ----------

// Twenty rays fan out of the centre of the face.
const UC_RAYS = Array.from({ length: 20 }, (_, i) => {
  const a = (i / 20) * Math.PI * 2;
  const p = (t) => `${(50 + 37 * Math.cos(t)).toFixed(2)} ${(50 + 37 * Math.sin(t)).toFixed(2)}`;
  return `M50 50L${p(a - 0.06)}L${p(a + 0.06)}Z`;
}).join('');
// The letters are drawn as strokes, so they look the same in every browser.
const UC_LETTERS = 'M29.5 38.5V53.5a7.75 7.75 0 0 0 15.5 0V38.5M72.4 43.6A10.5 10.5 0 1 0 72.4 58.4';
const UC_SPARK = 'M76 15l1.7 5.6 5.6 1.7-5.6 1.7L76 29.6l-1.7-5.6-5.6-1.7 5.6-1.7z';

/** A minted gold coin with raised "UC" letters (drawn here; no game artwork). */
export function ucCoin(props = {}) {
  return s('svg', { viewBox: '0 0 100 100', class: ['uc-coin', props.class], 'aria-hidden': 'true', focusable: 'false' },
    s('circle', { cx: '50', cy: '50', r: '48', class: 'uc-coin-rim' }),
    s('circle', { cx: '50', cy: '50', r: '45.4', class: 'uc-coin-mill' }),
    s('circle', { cx: '50', cy: '50', r: '41.5', class: 'uc-coin-bevel' }),
    s('circle', { cx: '50', cy: '50', r: '37.5', class: 'uc-coin-face' }),
    s('path', { d: UC_RAYS, class: 'uc-coin-rays' }),
    s('circle', { cx: '50', cy: '50', r: '37.5', class: 'uc-coin-groove' }),
    s('path', { d: UC_LETTERS, class: 'uc-coin-letters-shadow' }),
    s('path', { d: UC_LETTERS, class: 'uc-coin-letters' }),
    s('circle', { cx: '50', cy: '50', r: '48', class: 'uc-coin-shine' }),
    s('path', { d: UC_SPARK, class: 'uc-coin-spark' }));
}

/** The hero coin has real thickness: two faces and a stack of edge discs. */
function heroCoin(cleanups) {
  const edge = Array.from({ length: 9 }, (_, i) => {
    const disc = h('i', { class: 'uc-coin3d-edge' });
    disc.style.setProperty('--z', `${(i - 4) * 1.5}px`);
    return disc;
  });
  const turn = h('div', { class: 'uc-coin3d-tilt' },
    h('div', { class: 'uc-coin3d' },
      h('div', { class: 'uc-coin3d-face uc-coin3d-back' }, ucCoin()),
      edge,
      h('div', { class: 'uc-coin3d-face uc-coin3d-front' }, ucCoin())));
  const stage = h('div', { class: 'uc-hero-coin', 'aria-hidden': 'true' }, h('div', { class: 'uc-hero-glow' }), turn);
  cleanups.push(tilt(stage, turn, { max: 22, baseX: 8, baseY: -14 }));
  return stage;
}

// ---------- handing orders to the seller ----------

const finalizing = new Set();

function scheduleFinalize(o) {
  if (o.finalized || o.status !== 'pending' || finalizing.has(o.id)) return;
  finalizing.add(o.id);
  setTimeout(() => finalize(o.id, 0), Math.max(0, o.deadline + GRACE_MS - Date.now()));
}

/** After the 15 s: e-mails the seller (once; the server decides). */
async function finalize(id, attempt) {
  const o = getOrders().find((x) => x.id === id);
  if (!o || o.finalized || o.status !== 'pending') {
    finalizing.delete(id);
    return;
  }
  let answered = false;
  let done = false;
  try {
    const res = await post('/api/uc', { action: 'finalize', id: o.id, key: o.key });
    answered = true;
    done = res.notified === true;
  } catch (err) {
    if (err.status === 404) answered = true;
  }
  if (done || (answered && attempt >= 2)) {
    updateOrder(id, { finalized: true });
    finalizing.delete(id);
  } else if (attempt >= 2) {
    finalizing.delete(id); // no connection: the next visit tries again
  } else {
    setTimeout(() => finalize(id, attempt + 1), 3000);
  }
}

/** At start-up: finishes orders whose 15 seconds ended while the page was closed. */
export function resumeUcOrders() {
  getOrders().forEach(scheduleFinalize);
}

function toRecord(order, key) {
  const told = Date.parse(order.cancelUntil) - Date.parse(order.serverNow);
  const left = Number.isFinite(told) ? Math.min(WINDOW_MS + 2000, Math.max(0, told)) : WINDOW_MS;
  return {
    id: order.id,
    key,
    orderNo: order.orderNo,
    items: order.items,
    total: order.total,
    totalUc: order.totalUc,
    pubgId: order.pubgId,
    status: order.status,
    adminNote: order.adminNote || '',
    placedAt: Date.now(),
    deadline: Date.now() + left,
    finalized: false,
  };
}

// ---------- keeping keyboard focus when a region is rebuilt ----------

const FOCUS_FALLBACK = [
  [/^add-(\d+)$/, (m) => [`pack-plus-${m[1]}`]],
  [/^pack-(?:minus|plus)-(\d+)$/, (m) => [`pack-minus-${m[1]}`, `add-${m[1]}`]],
  [/^(?:cart-(?:minus|plus)|rm)-(\d+)$/, (m) => [`cart-minus-${m[1]}`, 'cart-title']],
  [/^x-(.+)$/, (m) => [`order-${m[1]}`]],
];

function rerender(box, build) {
  const active = document.activeElement;
  const key = active && box.contains(active) ? active.dataset.fk : null;
  box.replaceChildren(...[].concat(build() || []));
  if (!key) return;
  const rule = FOCUS_FALLBACK.find(([re]) => re.test(key));
  const keys = [key, ...(rule ? rule[1](key.match(rule[0])) : [])];
  for (const k of keys) {
    const el = box.querySelector(`[data-fk="${k}"]`);
    if (el && !el.disabled) {
      el.focus();
      return;
    }
  }
}

// ---------- packages and cart ----------

function stepper(uc, qty, where) {
  const name = ucName(uc);
  return h('div', { class: 'uc-stepper', role: 'group', 'aria-label': `${name}: say` },
    h('button', {
      type: 'button', class: 'uc-step', dataset: { fk: `${where}-minus-${uc}` },
      'aria-label': qty === 1 ? `${name} paketini səbətdən çıxar` : `${name}: bir ədəd azalt`,
      onClick: () => setQty(uc, qty - 1),
    }, '−'),
    h('output', { class: 'uc-step-qty' }, String(qty)),
    h('button', {
      type: 'button', class: 'uc-step', dataset: { fk: `${where}-plus-${uc}` },
      'aria-label': `${name}: bir ədəd artır`, disabled: qty >= MAX_PER_PACKAGE,
      onClick: () => setQty(uc, qty + 1),
    }, '+'));
}

function packCard(p) {
  const qty = qtyOf(p.uc);
  const action = qty
    ? stepper(p.uc, qty, 'pack')
    : h('button', {
      type: 'button', class: 'btn btn-primary btn-small btn-block', dataset: { fk: `add-${p.uc}` },
      'aria-label': `${ucName(p.uc)}, ${formatPrice(p.price)}: səbətə əlavə et`,
      onClick: () => addOne(p.uc),
    }, 'Səbətə əlavə et');
  return h('li', { class: ['uc-pack', qty ? 'is-in-cart' : null] },
    ucCoin({ class: 'uc-pack-coin' }),
    h('h3', { class: 'uc-pack-amount' }, h('span', { class: 'uc-pack-num' }, digits(p.uc)), h('span', { class: 'uc-pack-unit' }, 'UC')),
    h('p', { class: 'uc-pack-price' }, formatPrice(p.price)),
    action);
}

const removeIcon = () => s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' }, s('path', { d: 'M6 6l12 12M18 6L6 18' }));

function cartPanel(packages, onCheckout) {
  const title = h('h2', { id: 'uc-cart-title', class: 'uc-side-title', tabindex: '-1', dataset: { fk: 'cart-title' } }, 'Səbət');
  if (!packages) {
    return h('section', { class: 'uc-cart', 'aria-labelledby': 'uc-cart-title' }, h('div', { class: 'uc-cart-head' }, title), loading());
  }
  const price = new Map(packages.map((p) => [p.uc, p.price]));
  const lines = getCart().filter((l) => price.has(l.uc));
  const { total, totalUc, count } = cartTotals(lines, packages);
  const head = h('div', { class: 'uc-cart-head' }, title, count ? h('span', { class: 'uc-cart-count' }, `${count} paket`) : null);
  if (!lines.length) {
    return h('section', { class: 'uc-cart', 'aria-labelledby': 'uc-cart-title' }, head,
      h('p', { class: 'uc-cart-empty' }, 'Səbət boşdur. Paket seçin, cəmi qiyməti burada görəcəksiniz.'));
  }
  return h('section', { class: 'uc-cart', 'aria-labelledby': 'uc-cart-title' },
    head,
    h('ul', { class: 'uc-lines' }, lines.map((l) => h('li', { class: 'uc-line' },
      h('div', { class: 'uc-line-name' },
        h('span', { class: 'uc-line-uc' }, ucName(l.uc)),
        h('span', { class: 'uc-line-unit' }, `${formatPrice(price.get(l.uc))} / ədəd`)),
      h('span', { class: 'uc-line-sum' }, formatPrice(lineSum(price.get(l.uc), l.qty))),
      h('button', {
        type: 'button', class: 'uc-remove', dataset: { fk: `rm-${l.uc}` },
        'aria-label': `${ucName(l.uc)} paketini səbətdən sil`, title: 'Səbətdən sil',
        onClick: () => removeLine(l.uc),
      }, removeIcon()),
      stepper(l.uc, l.qty, 'cart')))),
    h('div', { class: 'uc-total' },
      h('span', { class: 'uc-total-label' }, 'Cəmi'),
      h('strong', { class: 'uc-total-price price', 'aria-live': 'polite' }, formatPrice(total)),
      h('span', { class: 'uc-total-uc' }, `${digits(totalUc)} UC`)),
    h('button', { type: 'button', class: 'btn btn-primary btn-large btn-block', dataset: { fk: 'checkout' }, onClick: onCheckout }, 'Sifarişi təsdiq et'),
    h('p', { class: 'uc-cart-note' }, 'Kart məlumatı istənmir. Təsdiqdən sonra satıcı sizinlə əlaqə saxlayıb ödənişi və yükləməni razılaşdıracaq.'));
}

/** On small screens the cart sits below the packages; this bar leads to it. */
function cartBar(packages, cartBox) {
  const { total, count } = cartTotals(getCart(), packages);
  if (!count) return null;
  return h('div', { class: 'uc-cart-bar' },
    h('span', null, `Səbətdə ${count} paket: `, h('strong', null, formatPrice(total))),
    h('button', {
      type: 'button', class: 'btn btn-primary btn-small',
      onClick: () => {
        cartBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
        const title = cartBox.querySelector('h2');
        if (title) title.focus({ preventScroll: true });
      },
    }, 'Səbətə keç'));
}

// ---------- orders ----------

function cancelControl(o, onWithdraw) {
  const left = Math.max(0, o.deadline - Date.now());
  const secs = Math.ceil(left / 1000);
  const btn = h('button', {
    type: 'button', class: 'uc-x', 'aria-label': xLabel(secs),
    dataset: { fk: `x-${o.id}`, countdown: o.id, secs: String(secs) },
  },
  s('svg', { viewBox: '0 0 48 48', 'aria-hidden': 'true', focusable: 'false' },
    s('circle', { cx: '24', cy: '24', r: '21', class: 'uc-x-track' }),
    s('circle', {
      cx: '24', cy: '24', r: '21', class: 'uc-x-ring', pathLength: '100', 'stroke-dasharray': '100', 'stroke-dashoffset': ringOffset(left),
    }),
    s('path', { d: 'M18 18 30 30M30 18 18 30', class: 'uc-x-cross' })));
  btn.addEventListener('click', () => onWithdraw(o.id, btn));
  return h('div', { class: 'uc-x-wrap' }, btn, h('span', { class: 'uc-x-secs', 'aria-hidden': 'true' }, `${secs} san`));
}

function orderCard(o, { onWithdraw, notices }) {
  const live = isLive(o);
  const [label, text] = live
    ? ['Təsdiqi gözlənilir', 'Fikrinizi dəyişsəniz, 15 saniyə ərzində × düyməsinə toxunun.']
    : (STATUS[o.status] || [o.status, '']);
  const notice = notices.get(o.id);
  return h('article', { class: ['uc-order', live ? 'is-live' : null], tabindex: '-1', dataset: { fk: `order-${o.id}` } },
    h('div', { class: 'uc-order-body' },
      h('div', { class: 'uc-order-head' },
        h('strong', null, `Sifariş #${o.orderNo}`),
        h('span', { class: ['status', `status-${o.status}`] }, label)),
      h('p', { class: 'uc-order-items' }, o.items.map((i) => (i.qty > 1 ? `${ucName(i.uc)} × ${i.qty}` : ucName(i.uc))).join(', ')),
      h('p', { class: 'uc-order-meta' }, h('span', null, `PUBG ID: ${o.pubgId}`), h('span', { class: 'price' }, formatPrice(o.total))),
      o.adminNote && !live ? h('p', { class: 'uc-order-note' }, `Satıcının qeydi: ${o.adminNote}`) : null,
      h('p', { class: 'uc-order-text' }, text),
      notice ? h('p', { class: 'uc-order-notice', role: 'status' }, notice) : null),
    live ? cancelControl(o, onWithdraw) : null);
}

function ordersPanel(list, opts) {
  return h('section', { class: 'uc-orders', 'aria-labelledby': 'uc-orders-title' },
    h('h2', { id: 'uc-orders-title', class: 'uc-side-title' }, 'Sifarişləriniz'),
    h('ul', { class: 'uc-order-list' }, list.map((o) => h('li', null, orderCard(o, opts)))),
    h('p', { class: 'uc-orders-note' }, 'Bu siyahı yalnız bu cihazda görünür.'));
}

// ---------- checkout window ----------

function field({ id, label, type = 'text', autocomplete, hint, attrs = {} }) {
  const input = h('input', {
    id, name: id, type, autocomplete, required: true, 'aria-describedby': `${id}-error${hint ? ` ${id}-hint` : ''}`, ...attrs,
  });
  const error = h('p', { class: 'field-error', id: `${id}-error`, 'aria-live': 'polite' });
  const wrap = h('div', { class: 'field' },
    h('label', { for: id }, label), input,
    hint ? h('p', { class: 'field-hint', id: `${id}-hint` }, hint) : null,
    error);
  const setError = (msg) => {
    error.textContent = msg || '';
    wrap.classList.toggle('has-error', Boolean(msg));
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  };
  input.addEventListener('input', () => setError(''));
  return { wrap, input, setError };
}

function checkoutDialog({ onPlaced, onCartRefused }) {
  const inner = h('div', { class: 'uc-dialog-inner' });
  const el = h('dialog', { class: 'uc-dialog', 'aria-labelledby': 'uc-dialog-title' }, inner);
  const slot = h('div', { class: 'uc-dialog-order' });
  let placedId = null;

  // A click on the dimmed backdrop lands on the dialog itself.
  el.addEventListener('click', (e) => { if (e.target === el) el.close(); });
  el.addEventListener('close', () => { placedId = null; });

  function placedState(record) {
    placedId = record.id;
    const title = h('h2', { id: 'uc-dialog-title', tabindex: '-1' }, 'Sifarişinizin təsdiqi gözlənilir');
    inner.replaceChildren(
      title,
      h('p', { class: 'uc-dialog-lead' }, 'Fikrinizi dəyişsəniz, 15 saniyə ərzində sifarişin sağındakı × düyməsinə toxunun. Vaxt bitəndə sifariş satıcıya göndəriləcək və o sizinlə əlaqə saxlayacaq.'),
      slot,
      h('div', { class: 'uc-dialog-actions' }, h('button', { type: 'button', class: 'btn btn-ghost', onClick: () => el.close() }, 'Bağla')));
    title.focus();
  }

  function formState({ count, totalUc, total }) {
    const pubg = field({
      id: 'uc-pubg', label: 'PUBG Mobile ID', autocomplete: 'off',
      hint: 'Oyunda profilinizi açın: ID rəqəmləri adınızın altında yazılıb.',
      attrs: { inputmode: 'numeric', maxlength: '24', placeholder: '5123456789', spellcheck: 'false' },
    });
    const email = field({
      id: 'uc-email', label: 'E-poçt ünvanı', type: 'email', autocomplete: 'email',
      hint: 'Hal-hazırda istifadə etdiyiniz ünvan: satıcı sizə buradan yazacaq.',
      attrs: { inputmode: 'email', maxlength: '254', placeholder: 'ad@gmail.com', spellcheck: 'false' },
    });
    const phone = field({
      id: 'uc-phone', label: 'Mobil nömrə', type: 'tel', autocomplete: 'tel',
      hint: 'Hal-hazırda istifadə etdiyiniz nömrə: satıcı sizə zəng edə bilər.',
      attrs: { inputmode: 'tel', maxlength: '24', placeholder: '+994 50 123 45 67' },
    });
    const formError = h('p', { class: 'form-error', role: 'alert' });
    const submit = h('button', { type: 'submit', class: 'btn btn-primary btn-large' }, 'Təsdiq et');
    const form = h('form', { class: 'uc-form', novalidate: true },
      pubg.wrap, email.wrap, phone.wrap, formError,
      h('div', { class: 'uc-dialog-actions' }, submit,
        h('button', { type: 'button', class: 'btn btn-ghost btn-large', onClick: () => el.close() }, 'Bağla')));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      formError.textContent = '';
      const values = {
        pubgId: pubg.input.value.replace(/\s/g, ''),
        email: email.input.value.trim(),
        phone: phone.input.value.trim(),
      };
      const errors = [];
      if (!/^[0-9]{5,20}$/.test(values.pubgId)) errors.push([pubg, MESSAGES.pubg]);
      if (values.email.length < 6 || values.email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(values.email)) errors.push([email, MESSAGES.email]);
      if (!/^\+?[0-9]{7,15}$/.test(values.phone.replace(/[\s().-]/g, ''))) errors.push([phone, MESSAGES.phone]);
      errors.forEach(([f, msg]) => f.setError(msg));
      if (errors.length) {
        errors[0][0].input.focus();
        return;
      }
      const items = getCart();
      if (!items.length) {
        formError.textContent = 'Səbət boşdur. Əvvəlcə paket seçin.';
        return;
      }
      submit.disabled = true;
      submit.textContent = 'Göndərilir...';
      try {
        const res = await post('/api/uc', { action: 'create', items, ...values });
        const record = toRecord(res.order, res.key);
        saveOrder(record);
        scheduleFinalize(record);
        clearCart();
        placedState(record);
        onPlaced(record);
      } catch (err) {
        const target = { INVALID_PUBG_ID: pubg, INVALID_EMAIL: email, INVALID_PHONE: phone }[err.code];
        if (target) {
          target.setError(err.message);
          target.input.focus();
        } else {
          formError.textContent = err.message;
        }
        if (err.code === 'UC_PACKAGE_UNAVAILABLE' || err.code === 'INVALID_CART') onCartRefused();
        submit.disabled = false;
        submit.textContent = 'Təsdiq et';
      }
    });

    inner.replaceChildren(
      h('h2', { id: 'uc-dialog-title' }, 'Sifarişi təsdiq et'),
      h('p', { class: 'uc-dialog-sum' }, `Səbətdə ${count} paket, ${digits(totalUc)} UC. Cəmi: `, h('strong', { class: 'price' }, formatPrice(total))),
      form);
  }

  return {
    el,
    slot,
    placedId: () => placedId,
    open(summary) {
      placedId = null;
      formState(summary);
      el.showModal();
    },
  };
}

// ---------- the shelf in the catalog ----------

/**
 * The UC packages on their own, for the catalog page: add to the cart here,
 * confirm the order on the UC page (the cart is shared).
 */
export function ucShelf() {
  let packages = [];
  let loaded = false;
  let disposed = false;
  const grid = h('div', { class: 'uc-packs-box' }, loading('Paketlər yüklənir...'));
  const bar = h('div', { class: 'uc-shelf-bar-box', 'aria-live': 'polite' });

  const render = () => {
    if (!loaded || disposed) return;
    rerender(grid, () => (packages.length
      ? h('ul', { class: 'uc-pack-grid' }, packages.map(packCard))
      : emptyState('UC paketləri tezliklə burada olacaq', 'Satıcı qiymətləri yeniləyir. Bir az sonra yenidən baxın.')));
    const { total, count } = cartTotals(getCart(), packages);
    bar.replaceChildren(count
      ? h('div', { class: 'uc-shelf-bar' },
        h('span', null, `Səbətdə ${count} paket: `, h('strong', { class: 'price' }, formatPrice(total))),
        h('a', { class: 'btn btn-primary btn-small', href: '#/uc' }, 'Səbətə keç'))
      : '');
  };

  const load = async () => {
    grid.replaceChildren(loading('Paketlər yüklənir...'));
    try {
      const data = await get('/api/uc');
      if (disposed) return;
      packages = Array.isArray(data.packages) ? data.packages : [];
      loaded = true;
      render();
    } catch (err) {
      if (!disposed) grid.replaceChildren(errorState(err, load));
    }
  };

  const off = onCartChange(render);
  load();
  return {
    node: h('div', { class: 'uc-shelf' }, grid, bar),
    cleanup: () => { disposed = true; off(); },
  };
}

// ---------- the page ----------

export async function ucView() {
  const cleanups = [];
  const notices = new Map();
  let packages = [];
  let loaded = false;
  let disposed = false;
  let ticker = 0;
  let cache = [];

  const packsBox = h('div', { class: 'uc-packs-box' });
  const barBox = h('div', { class: 'uc-bar-box' });
  const cartBox = h('div', { class: 'uc-cart-box' });
  const ordersBox = h('div', { class: 'uc-orders-box' });

  const openCheckout = () => {
    const summary = cartTotals(getCart(), packages);
    if (summary.count) dialog.open(summary);
  };

  const renderShop = () => {
    if (!loaded) {
      rerender(cartBox, () => cartPanel(null));
      barBox.replaceChildren();
      return;
    }
    rerender(packsBox, () => (packages.length
      ? h('ul', { class: 'uc-pack-grid' }, packages.map(packCard))
      : emptyState('UC paketləri tezliklə burada olacaq', 'Satıcı qiymətləri yeniləyir. Bir az sonra yenidən baxın.')));
    rerender(cartBox, () => cartPanel(packages, openCheckout));
    rerender(barBox, () => cartBar(packages, cartBox));
  };

  const withdraw = async (id, btn) => {
    const o = cache.find((x) => x.id === id);
    if (!o || !isLive(o)) return;
    btn.disabled = true;
    notices.delete(id);
    try {
      const res = await post('/api/uc', { action: 'withdraw', id: o.id, key: o.key });
      updateOrder(id, { status: res.order.status, finalized: true });
      toast('Sifarişdən imtina etdiniz. Məlumatlarınız satıcıya göndərilmədi.', { tone: 'success' });
    } catch (err) {
      if (err.code === 'WITHDRAW_CLOSED') updateOrder(id, { deadline: Date.now() });
      notices.set(id, err.message);
      toast(err.message, { tone: 'error' });
    }
    if (!disposed) renderOrders();
  };

  const tick = () => {
    const now = Date.now();
    let ended = false;
    node.querySelectorAll('[data-countdown]').forEach((btn) => {
      const o = cache.find((x) => x.id === btn.dataset.countdown);
      if (!o) return;
      const left = Math.max(0, o.deadline - now);
      if (!left) {
        ended = true;
        return;
      }
      btn.querySelector('.uc-x-ring').setAttribute('stroke-dashoffset', ringOffset(left));
      const secs = String(Math.ceil(left / 1000));
      if (btn.dataset.secs !== secs) {
        btn.dataset.secs = secs;
        btn.setAttribute('aria-label', xLabel(secs));
        const label = btn.parentNode.querySelector('.uc-x-secs');
        if (label) label.textContent = `${secs} san`;
      }
    });
    if (ended) renderOrders();
  };

  const syncTicker = () => {
    const live = cache.some(isLive);
    if (live && !ticker) ticker = setInterval(tick, 100);
    else if (!live && ticker) {
      clearInterval(ticker);
      ticker = 0;
    }
  };

  const renderOrders = () => {
    cache = getOrders();
    const opts = { onWithdraw: withdraw, notices };
    rerender(ordersBox, () => (cache.length ? ordersPanel(cache, opts) : null));
    const placed = dialog.placedId();
    if (placed) {
      const o = cache.find((x) => x.id === placed);
      rerender(dialog.slot, () => (o ? orderCard(o, opts) : null));
    }
    syncTicker();
  };

  const load = async () => {
    loaded = false;
    packsBox.replaceChildren(loading('Paketlər yüklənir...'));
    renderShop();
    try {
      const data = await get('/api/uc');
      if (disposed) return;
      packages = Array.isArray(data.packages) ? data.packages : [];
      loaded = true;
      const onSale = new Set(packages.map((p) => p.uc));
      const gone = getCart().filter((l) => !onSale.has(l.uc));
      gone.forEach((l) => removeLine(l.uc));
      if (gone.length) toast('Səbətdəki bəzi paketlər artıq satışda deyil, onları səbətdən çıxardıq.');
      renderShop();
    } catch (err) {
      if (disposed) return;
      packsBox.replaceChildren(errorState(err, load));
      cartBox.replaceChildren();
    }
  };

  /** The seller may have answered since the last visit. */
  const refreshStatuses = async () => {
    const due = getOrders().filter((o) => (o.status === 'pending' || o.status === 'confirmed') && !isLive(o));
    if (!due.length) return;
    await Promise.all(due.map(async (o) => {
      try {
        const res = await post('/api/uc', { action: 'status', id: o.id, key: o.key });
        updateOrder(o.id, { status: res.order.status, adminNote: res.order.adminNote });
      } catch (err) {
        if (err.status === 404) forgetOrder(o.id);
      }
    }));
    if (!disposed) renderOrders();
  };

  const dialog = checkoutDialog({
    onPlaced: () => renderOrders(),
    onCartRefused: () => load(),
  });

  const node = h('div', { class: 'page-uc' },
    h('section', { class: 'uc-hero container', 'aria-labelledby': 'uc-title' },
      h('div', { class: 'uc-hero-copy' },
        h('h1', { id: 'uc-title' }, 'PUBG Mobile UC'),
        h('p', { class: 'lead' }, UC_DESCRIPTION),
        h('p', { class: 'uc-hero-how' }, 'Paketi seçin, oyun ID-nizi yazın və sifarişi təsdiqləyin. Satıcı sizinlə əlaqə saxlayıb UC-ni hesabınıza yükləyəcək.')),
      heroCoin(cleanups)),
    h('div', { class: 'uc-shop container' },
      h('section', { class: 'uc-packs', 'aria-labelledby': 'uc-packs-title' },
        h('h2', { id: 'uc-packs-title', class: 'uc-side-title' }, 'UC paketləri'),
        packsBox,
        barBox),
      h('aside', { class: 'uc-side', 'aria-label': 'Səbət və sifarişlər' }, cartBox, ordersBox)),
    dialog.el);

  cleanups.push(onCartChange(() => { if (!disposed) renderShop(); }));
  load();
  renderOrders();
  refreshStatuses();

  return {
    node,
    title: 'PUBG Mobile UC',
    cleanup: () => {
      disposed = true;
      cleanups.forEach((fn) => fn());
      if (ticker) clearInterval(ticker);
      if (dialog.el.open) dialog.el.close();
    },
  };
}
