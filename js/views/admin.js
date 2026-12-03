import { h } from '../lib/dom.js';
import { get, post } from '../lib/api.js';
import { requireUser } from '../lib/guard.js';
import { invalidateCatalog } from '../lib/catalog.js';
import { formatPrice, formatDateTime, orderNumber, ORDER_STATUS, AVAILABILITY, slugify } from '../lib/format.js';
import { statusBadge, emptyState, errorState, loading, pageHead } from '../ui/components.js';
import { toast } from '../ui/toast.js';
import { notFoundView } from './notfound.js';

const STATUS_FILTERS = [['', 'Hamısı'], ['pending', 'Gözləmədə'], ['confirmed', 'Təsdiqləndi'], ['completed', 'Tamamlandı'], ['cancelled', 'Ləğv edildi']];

function select(id, options, value) {
  return h('select', { id }, options.map(([v, label]) => h('option', { value: v, selected: v === value }, label)));
}

// ---------- orders ----------
function orderItem(o, onSaved) {
  const status = select(`st-${o.id}`, Object.entries(ORDER_STATUS).map(([v, s]) => [v, s.label]), o.status);
  const note = h('textarea', { id: `note-${o.id}`, rows: '2', maxlength: '500', value: o.adminNote, placeholder: 'Müştəriyə görünən qeyd: ödəniş qaydası, çatdırılma vaxtı...' });
  note.value = o.adminNote || '';
  const save = h('button', { type: 'submit', class: 'btn btn-primary btn-small' }, 'Yadda saxla');
  return h('li', { class: 'admin-order' },
    h('details', null,
      h('summary', null,
        h('span', { class: 'admin-order-no' }, orderNumber(o.orderNo)),
        h('span', { class: 'admin-order-title' }, o.productTitle),
        h('span', { class: 'admin-order-customer' }, o.customerUsername || o.customerEmail),
        h('span', { class: 'price' }, formatPrice(o.unitPrice)),
        statusBadge(o.status)),
      h('div', { class: 'admin-order-body' },
        h('dl', { class: 'facts' },
          h('div', null, h('dt', null, 'Müştəri'), h('dd', null, `${o.customerUsername || '—'}`)),
          h('div', null, h('dt', null, 'E-poçt'), h('dd', null, h('a', { href: `mailto:${o.customerEmail}` }, o.customerEmail))),
          h('div', null, h('dt', null, 'Platforma və region'), h('dd', null, `${o.productPlatform}, ${o.productRegion}`)),
          h('div', null, h('dt', null, 'Tarix'), h('dd', null, formatDateTime(o.createdAt))),
          o.customerNote ? h('div', null, h('dt', null, 'Müştərinin qeydi'), h('dd', null, o.customerNote)) : null),
        h('form', {
          class: 'admin-order-form',
          onSubmit: async (e) => {
            e.preventDefault();
            save.disabled = true;
            try {
              await post('/api/admin', { action: 'set-status', id: o.id, status: status.value, note: note.value });
              toast(`Sifariş ${orderNumber(o.orderNo)} yeniləndi.`, { tone: 'success' });
              onSaved();
            } catch (err) {
              toast(err.message, { tone: 'error' });
              save.disabled = false;
            }
          },
        },
        h('div', { class: 'field' }, h('label', { for: `st-${o.id}` }, 'Status'), status),
        h('div', { class: 'field' }, h('label', { for: `note-${o.id}` }, 'Satıcının qeydi'), note),
        save))));
}

function ordersPanel() {
  const list = h('div', null, loading());
  let filter = '';
  const load = async () => {
    list.replaceChildren(loading());
    try {
      const data = await get(`/api/admin?view=orders${filter ? `&status=${filter}` : ''}`);
      const orders = data.orders || [];
      list.replaceChildren(orders.length
        ? h('ul', { class: 'admin-orders' }, orders.map((o) => orderItem(o, load)))
        : emptyState('Sifariş yoxdur', filter ? 'Bu statusda sifariş tapılmadı.' : 'Yeni sifarişlər burada görünəcək.'));
    } catch (err) {
      list.replaceChildren(errorState(err, load));
    }
  };
  const filters = h('fieldset', { class: 'segmented' }, h('legend', { class: 'visually-hidden' }, 'Status'),
    STATUS_FILTERS.map(([value, label]) => h('label', { class: 'segmented-option' },
      h('input', { type: 'radio', name: 'order-status', value, checked: value === filter, onChange: () => { filter = value; load(); } }),
      h('span', null, label))));
  load();
  return h('div', null, filters, list);
}

// ---------- products ----------
function productForm(product, onDone) {
  const p = product || { kind: 'digital', availability: 'available', price: 0, isPublished: false, sortOrder: 100 };
  const isNew = !p.id;
  const f = {};
  const input = (key, label, attrs = {}, hint) => {
    f[key] = h('input', { id: `pf-${key}`, ...attrs });
    if (attrs.type === 'checkbox') f[key].checked = Boolean(p[key]);
    else f[key].value = p[key] === undefined || p[key] === null ? '' : String(p[key]);
    return h('div', { class: attrs.type === 'checkbox' ? 'field field-check' : 'field' },
      attrs.type === 'checkbox' ? [f[key], h('label', { for: `pf-${key}` }, label)] : [h('label', { for: `pf-${key}` }, label), f[key]],
      hint ? h('p', { class: 'field-hint' }, hint) : null);
  };
  const area = (key, label, rows, max) => {
    f[key] = h('textarea', { id: `pf-${key}`, rows: String(rows), maxlength: String(max) });
    f[key].value = p[key] || '';
    return h('div', { class: 'field' }, h('label', { for: `pf-${key}` }, label), f[key]);
  };
  f.kind = select('pf-kind', [['digital', 'Rəqəmsal məhsul (sifarişlə)'], ['browser', 'Brauzer oyunu (pulsuz)']], p.kind);
  f.availability = select('pf-availability', Object.entries(AVAILABILITY), p.availability);

  const titleField = input('title', 'Ad', { maxlength: '80', required: true });
  const slugField = input('slug', 'Ünvan (slug)', { maxlength: '60', required: true, pattern: '[a-z0-9]+(-[a-z0-9]+)*', spellcheck: 'false' }, 'Kiçik latın hərfləri, rəqəm və tire. Məhsulun linkində görünür.');
  if (isNew) f.title.addEventListener('input', () => { if (!f.slug.dataset.touched) f.slug.value = slugify(f.title.value); });
  f.slug.addEventListener('input', () => { f.slug.dataset.touched = '1'; });

  const save = h('button', { type: 'submit', class: 'btn btn-primary' }, isNew ? 'Məhsulu əlavə et' : 'Yadda saxla');
  return h('form', {
    class: 'product-form',
    onSubmit: async (e) => {
      e.preventDefault();
      save.disabled = true;
      const body = {
        id: p.id || undefined,
        title: f.title.value, slug: f.slug.value.trim(), kind: f.kind.value,
        platform: f.platform.value, region: f.region.value, price: f.price.value.replace(',', '.'),
        availability: f.availability.value, coverUrl: f.coverUrl.value.trim(),
        summary: f.summary.value, description: f.description.value,
        isPublished: f.isPublished.checked, sortOrder: f.sortOrder.value,
      };
      try {
        await post('/api/admin', { action: 'save-product', product: body });
        invalidateCatalog();
        toast(isNew ? 'Məhsul əlavə olundu.' : 'Məhsul yeniləndi.', { tone: 'success' });
        onDone();
      } catch (err) {
        toast(err.message, { tone: 'error' });
        save.disabled = false;
      }
    },
  },
  h('div', { class: 'form-grid' },
    titleField, slugField,
    h('div', { class: 'field' }, h('label', { for: 'pf-kind' }, 'Növ'), f.kind),
    h('div', { class: 'field' }, h('label', { for: 'pf-availability' }, 'Mövcudluq'), f.availability),
    input('platform', 'Platforma', { maxlength: '40', required: true, placeholder: 'PC (Steam), PlayStation 5...' }),
    input('region', 'Region', { maxlength: '40', required: true, placeholder: 'Qlobal, Avropa, Türkiyə...' }),
    input('price', 'Qiymət (AZN)', { inputmode: 'decimal', required: true }),
    input('sortOrder', 'Sıra', { inputmode: 'numeric' }, 'Kiçik rəqəm kataloqda əvvəl göstərilir.'),
    input('coverUrl', 'Üz qabığı (şəkil linki)', { maxlength: '500', placeholder: 'https://...' }, 'https:// ilə başlayan şəkil linki. Ən yaxşısı 3:4 ölçü.')),
  area('summary', 'Qısa təsvir', 2, 200),
  area('description', 'Ətraflı təsvir', 5, 4000),
  input('isPublished', 'Kataloqda göstər', { type: 'checkbox' }),
  h('div', { class: 'form-actions' }, save, h('button', { type: 'button', class: 'btn btn-quiet', onClick: onDone }, 'Ləğv et')));
}

function productsPanel() {
  const holder = h('div', null, loading());
  const showList = async () => {
    holder.replaceChildren(loading());
    try {
      const data = await get('/api/admin?view=products');
      const products = data.products || [];
      holder.replaceChildren(
        h('div', { class: 'admin-toolbar' }, h('button', { type: 'button', class: 'btn btn-primary', onClick: () => showForm(null) }, 'Yeni məhsul')),
        products.length
          ? h('table', { class: 'admin-table' },
            h('thead', null, h('tr', null, ['Ad', 'Platforma', 'Qiymət', 'Mövcudluq', 'Kataloqda', ''].map((t) => h('th', { scope: 'col' }, t)))),
            h('tbody', null, products.map((p) => h('tr', null,
              h('td', null, h('a', { href: `#/mehsul/${p.slug}` }, p.title)),
              h('td', null, p.platform),
              h('td', { class: 'price' }, formatPrice(p.price)),
              h('td', null, AVAILABILITY[p.availability]),
              h('td', null, p.isPublished ? 'Bəli' : 'Xeyr'),
              h('td', null, h('button', { type: 'button', class: 'btn btn-quiet btn-small', onClick: () => showForm(p) }, 'Redaktə et'))))))
          : emptyState('Məhsul yoxdur', 'İlk məhsulu əlavə edin.'));
    } catch (err) {
      holder.replaceChildren(errorState(err, showList));
    }
  };
  const showForm = (p) => {
    holder.replaceChildren(h('h2', null, p ? `Redaktə: ${p.title}` : 'Yeni məhsul'), productForm(p, showList));
    holder.querySelector('input')?.focus();
  };
  showList();
  return holder;
}

export async function adminView({ query }) {
  const user = await requireUser();
  if (!user) return null;
  if (!user.isAdmin) return notFoundView();

  const tab = query.get('bolme') === 'mehsullar' ? 'products' : 'orders';
  const tabs = h('nav', { class: 'tabs', 'aria-label': 'Admin bölmələri' },
    h('a', { href: '#/admin', 'aria-current': tab === 'orders' ? 'page' : null }, 'Sifarişlər'),
    h('a', { href: '#/admin?bolme=mehsullar', 'aria-current': tab === 'products' ? 'page' : null }, 'Məhsullar'));
  return {
    title: 'Admin',
    node: h('div', { class: 'page-admin' },
      pageHead('Admin paneli', 'Sifarişlərin statusunu dəyiş və kataloqu idarə et.'),
      h('div', { class: 'container' }, tabs, tab === 'orders' ? ordersPanel() : productsPanel())),
  };
}
