import { h } from '../lib/dom.js';
import { get, post } from '../lib/api.js';
import { requireUser } from '../lib/guard.js';
import { navigate } from '../lib/router.js';
import { formatPrice, formatDateTime, orderNumber, ORDER_STATUS } from '../lib/format.js';
import { statusBadge, errorState, loading, cover, chips } from '../ui/components.js';
import { toast } from '../ui/toast.js';
import { notFoundView } from './notfound.js';

const FLOW = ['pending', 'confirmed', 'completed'];
const FLOW_LABELS = { pending: 'Qəbul edildi', confirmed: 'Təsdiqləndi', completed: 'Tamamlandı' };

function timeline(status) {
  if (status === 'cancelled') {
    return h('ol', { class: 'timeline timeline-cancelled' },
      h('li', { class: 'is-done' }, 'Qəbul edildi'),
      h('li', { class: 'is-current' }, 'Ləğv edildi'));
  }
  const index = FLOW.indexOf(status);
  return h('ol', { class: 'timeline' }, FLOW.map((step, i) => h('li', {
    class: i < index ? 'is-done' : i === index ? 'is-current' : '',
    'aria-current': i === index ? 'step' : null,
  }, FLOW_LABELS[step])));
}

function render(order, onChange) {
  const info = ORDER_STATUS[order.status] || {};
  const cancel = order.status === 'pending'
    ? h('button', {
      type: 'button', class: 'btn btn-ghost',
      onClick: async (e) => {
        if (!window.confirm('Sifarişi ləğv etmək istədiyinizə əminsiniz?')) return;
        e.target.disabled = true;
        try {
          const data = await post('/api/orders', { action: 'cancel', id: order.id });
          toast('Sifariş ləğv edildi.');
          onChange(data.order);
        } catch (err) {
          toast(err.message, { tone: 'error' });
          e.target.disabled = false;
        }
      },
    }, 'Sifarişi ləğv et')
    : null;

  return h('div', { class: 'page-order container' },
    h('nav', { class: 'breadcrumbs', 'aria-label': 'Yol' },
      h('a', { href: '#/profil' }, 'Profil'), h('span', { 'aria-hidden': 'true' }, '/'), h('span', { 'aria-current': 'page' }, `Sifariş ${orderNumber(order.orderNo)}`)),
    h('header', { class: 'order-head' },
      h('h1', null, `Sifariş ${orderNumber(order.orderNo)}`),
      statusBadge(order.status)),
    timeline(order.status),
    h('p', { class: 'order-next', role: 'status' }, info.next || ''),
    h('div', { class: 'order-layout' },
      h('section', { class: 'order-product', 'aria-label': 'Məhsul' },
        cover(order.productCoverUrl, `${order.productTitle} üz qabığı`, { class: 'cover-medium' }),
        h('div', null,
          h('h2', null, h('a', { href: `#/mehsul/${order.productSlug}` }, order.productTitle)),
          chips(order.productPlatform, order.productRegion),
          h('p', { class: 'price price-large' }, formatPrice(order.unitPrice)))),
      h('section', { class: 'order-details', 'aria-label': 'Sifariş məlumatları' },
        h('dl', { class: 'facts' },
          h('div', null, h('dt', null, 'Sifariş nömrəsi'), h('dd', null, orderNumber(order.orderNo))),
          h('div', null, h('dt', null, 'Tarix'), h('dd', null, formatDateTime(order.createdAt))),
          h('div', null, h('dt', null, 'Son yenilənmə'), h('dd', null, formatDateTime(order.statusChangedAt))),
          h('div', null, h('dt', null, 'Məbləğ'), h('dd', null, formatPrice(order.unitPrice))),
          h('div', null, h('dt', null, 'Ödəniş'), h('dd', null, 'Təsdiqdən sonra, satıcı ilə razılaşdırılır'))),
        order.customerNote ? h('div', { class: 'note' }, h('h3', null, 'Sizin qeydiniz'), h('p', null, order.customerNote)) : null,
        order.adminNote ? h('div', { class: 'note note-seller' }, h('h3', null, 'Satıcının qeydi'), h('p', null, order.adminNote)) : null,
        h('div', { class: 'order-actions' },
          cancel,
          h('a', { class: 'btn btn-quiet', href: '#/profil' }, 'Bütün sifarişlər')))));
}

export async function orderView({ params }) {
  const user = await requireUser();
  if (!user) return null;
  const [id] = params;
  const holder = h('div', null, loading());
  try {
    const data = await get(`/api/orders?id=${encodeURIComponent(id)}`);
    const update = (order) => {
      holder.replaceChildren(render(order, update));
    };
    update(data.order);
    return { node: holder, title: `Sifariş ${orderNumber(data.order.orderNo)}` };
  } catch (err) {
    if (err.status === 404) return notFoundView({ message: 'Bu sifariş tapılmadı.' });
    holder.replaceChildren(h('div', { class: 'container' }, errorState(err, () => navigate(`/sifaris/${id}`, { replace: true }))));
    return { node: holder, title: 'Sifariş' };
  }
}
