import { h } from '../lib/dom.js';
import { get, post } from '../lib/api.js';
import { requireUser } from '../lib/guard.js';
import { invalidateCatalog } from '../lib/catalog.js';
import { loadAllOrders, orderHref } from '../lib/all-orders.js';
import { formatPrice, formatDateTime, orderNumber, ORDER_STATUS, AVAILABILITY, slugify } from '../lib/format.js';
import { statusBadge, emptyState, errorState, loading, pageHead } from '../ui/components.js';
import { toast } from '../ui/toast.js';
import { notFoundView } from './notfound.js';
import { GAMES } from './uc.js';

const STATUS_FILTERS = [['', 'Hamısı'], ['pending', 'Gözləmədə'], ['confirmed', 'Təsdiqləndi'], ['completed', 'Tamamlandı'], ['cancelled', 'Ləğv edildi']];

function select(id, options, value) {
  return h('select', { id }, options.map(([v, label]) => h('option', { value: v, selected: v === value }, label)));
}

function statusFilter(value, onPick) {
  return h('fieldset', { class: 'segmented' }, h('legend', { class: 'visually-hidden' }, 'Status'),
    STATUS_FILTERS.map(([status, label]) => h('label', { class: 'segmented-option' },
      h('input', { type: 'radio', name: 'order-status', value: status, checked: status === value, onChange: () => onPick(status) }),
      h('span', null, label))));
}

const refreshButton = (load) => h('button', { type: 'button', class: 'btn btn-ghost btn-small', onClick: () => load() }, 'Yenilə');

// ---------- every category's orders in one list ----------
function allOrderRow(o) {
  return h('li', null, h('a', { class: 'all-order', href: orderHref(o) },
    h('span', { class: 'all-order-category' }, o.category, ' ', h('span', { class: 'all-order-sub' }, orderNumber(o.orderNo))),
    h('span', { class: 'all-order-title' }, o.title, ' ', h('span', { class: 'all-order-sub' }, o.customer)),
    h('span', { class: 'all-order-date' }, formatDateTime(o.createdAt)),
    h('span', { class: 'price' }, formatPrice(o.price)),
    statusBadge(o.status)));
}

function allOrdersPanel(query) {
  const list = h('div', null, loading());
  // The status stays in the address, so "back" from an order keeps the filter.
  let filter = STATUS_FILTERS.some(([status]) => status === query.get('status')) ? query.get('status') : '';
  let latest = 0;
  const load = async () => {
    const turn = ++latest;
    list.replaceChildren(loading());
    try {
      const { orders, failed } = await loadAllOrders(filter, get);
      if (turn !== latest) return; // another status was picked meanwhile
      list.replaceChildren(
        ...(failed.length ? [h('p', { class: 'hint all-orders-failed', role: 'alert' }, `Bu bölmələrin sifarişləri yüklənmədi: ${failed.join(', ')}. "Yenilə" düyməsini basın.`)] : []),
        orders.length
          ? h('ul', { class: 'admin-orders' }, orders.map(allOrderRow))
          : emptyState('Sifariş yoxdur', filter ? 'Bu statusda sifariş tapılmadı.' : 'Bütün bölmələrin yeni sifarişləri burada görünəcək.'));
    } catch (err) {
      if (turn === latest) list.replaceChildren(errorState(err, load));
    }
  };
  const filters = statusFilter(filter, (status) => {
    filter = status;
    history.replaceState(null, '', `#/admin${status ? `?status=${status}` : ''}`);
    load();
  });
  load();
  return h('div', null, h('div', { class: 'admin-toolbar uc-admin-toolbar' }, filters, refreshButton(load)), list);
}

/** Opens the order that was picked in the list of all orders. */
function openOrder(list, orderNo) {
  const item = [...list.querySelectorAll('.admin-order')].find((li) => li.dataset.no === orderNo);
  if (!item) {
    toast(`Sifariş #${orderNo} bu siyahıda tapılmadı.`, { tone: 'error' });
    return;
  }
  item.querySelector('details').open = true;
  item.querySelector('summary').focus({ preventScroll: true });
  item.scrollIntoView({ block: 'start' });
}

// ---------- catalog orders ----------
function orderItem(o, onSaved) {
  const status = select(`st-${o.id}`, Object.entries(ORDER_STATUS).map(([v, s]) => [v, s.label]), o.status);
  const note = h('textarea', { id: `note-${o.id}`, rows: '2', maxlength: '500', value: o.adminNote, placeholder: 'Müştəriyə görünən qeyd: ödəniş qaydası, çatdırılma vaxtı...' });
  note.value = o.adminNote || '';
  const save = h('button', { type: 'submit', class: 'btn btn-primary btn-small' }, 'Yadda saxla');
  return h('li', { class: 'admin-order', dataset: { no: o.orderNo } },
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

function ordersPanel(query) {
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
  const filters = statusFilter(filter, (status) => { filter = status; load(); });
  load().then(() => { if (query.get('sifaris')) openOrder(list, query.get('sifaris')); });
  return h('div', null, h('div', { class: 'admin-toolbar uc-admin-toolbar' }, filters, refreshButton(load)), list);
}

// ---------- top-ups: PUBG Mobile UC, Delta Force Delta Coins ----------
/** markup: what the seller adds to the Midasbuy price, in percent. */
const TOPUPS = {
  uc: {
    ...GAMES.uc, markup: 20, example: ['660', '15.28', '18.34'], unsold: '; 10 UC orada satılmır',
  },
  delta: {
    ...GAMES.delta, markup: 25, example: ['680', '14.94', '18.68'], unsold: ', orada verilən bonus coinlər hesaba alınmır',
  },
};
const topupItems = (g, items) => items.map((i) => `${i.uc} ${g.unit} × ${i.qty}`).join(', ');
const toNumber = (value) => {
  const n = Number(String(value).trim().replace(',', '.'));
  return String(value).trim() && Number.isFinite(n) ? n : null;
};
/** The game's markup over the source price (Midasbuy, in AZN), in whole qəpik. */
const withMarkup = (g, source) => Math.round((Math.round(source * 100) * (100 + g.markup)) / 100) / 100;

function copyButton(text, label) {
  return h('button', {
    type: 'button', class: 'btn btn-quiet btn-small', 'aria-label': label,
    onClick: async () => {
      try {
        await navigator.clipboard.writeText(text);
        toast('Kopyalandı.', { tone: 'success' });
      } catch {
        toast('Kopyalamaq alınmadı. Mətni əl ilə seçin.', { tone: 'error' });
      }
    },
  }, 'Kopyala');
}

function ucOrderItem(g, o, onSaved) {
  const status = select(`ucst-${o.id}`, Object.entries(ORDER_STATUS).map(([v, s]) => [v, s.label]), o.status);
  const note = h('textarea', { id: `ucnote-${o.id}`, rows: '2', maxlength: '500', placeholder: 'Müştəriyə görünən qeyd: ödəniş qaydası, yükləmə vaxtı...' });
  note.value = o.adminNote || '';
  const save = h('button', { type: 'submit', class: 'btn btn-primary btn-small' }, 'Yadda saxla');
  const fact = (term, ...value) => h('div', null, h('dt', null, term), h('dd', null, ...value));
  return h('li', { class: 'admin-order', dataset: { no: o.orderNo } },
    h('details', null,
      h('summary', null,
        h('span', { class: 'admin-order-no' }, orderNumber(o.orderNo)),
        h('span', { class: 'admin-order-title' }, `${o.totalUc} ${g.unit}: ${topupItems(g, o.items)}`),
        h('span', { class: 'admin-order-customer' }, o.phone),
        h('span', { class: 'price' }, formatPrice(o.total)),
        statusBadge(o.status)),
      h('div', { class: 'admin-order-body' },
        h('dl', { class: 'facts' },
          fact(g.idLabel, h('strong', { class: 'uc-admin-id' }, o.pubgId), ' ', copyButton(o.pubgId, `${g.idLabel} ${o.pubgId} kopyala`)),
          fact('E-poçt', h('a', { href: `mailto:${o.email}` }, o.email)),
          fact('Mobil nömrə', h('a', { href: `tel:${o.phone}` }, o.phone)),
          fact('Paketlər', o.items.map((i) => h('span', { class: 'uc-admin-line' }, `${i.uc} ${g.unit} × ${i.qty}: ${formatPrice(i.price * i.qty)}`))),
          fact('Cəmi', `${o.totalUc} ${g.unit}, ${formatPrice(o.total)}`),
          fact('Tarix', formatDateTime(o.createdAt))),
        h('form', {
          class: 'admin-order-form',
          onSubmit: async (e) => {
            e.preventDefault();
            save.disabled = true;
            try {
              await post('/api/admin', { action: 'uc-set-status', game: g.slug, id: o.id, status: status.value, note: note.value });
              toast(`${g.unit} sifarişi #${o.orderNo} yeniləndi.`, { tone: 'success' });
              onSaved();
            } catch (err) {
              toast(err.message, { tone: 'error' });
              save.disabled = false;
            }
          },
        },
        h('div', { class: 'field' }, h('label', { for: `ucst-${o.id}` }, 'Status'), status),
        h('div', { class: 'field' }, h('label', { for: `ucnote-${o.id}` }, 'Satıcının qeydi'), note),
        save))));
}

function ucOrdersPanel(g, query) {
  const list = h('div', null, loading());
  let filter = '';
  const load = async () => {
    list.replaceChildren(loading());
    try {
      const data = await get(`/api/admin?view=uc-orders&game=${g.slug}${filter ? `&status=${filter}` : ''}`);
      const orders = data.orders || [];
      list.replaceChildren(orders.length
        ? h('ul', { class: 'admin-orders' }, orders.map((o) => ucOrderItem(g, o, load)))
        : emptyState(`${g.unit} sifarişi yoxdur`, filter ? 'Bu statusda sifariş tapılmadı.' : 'Müştəri 15 saniyəlik imtina müddətini keçən kimi sifariş burada görünəcək.'));
    } catch (err) {
      list.replaceChildren(errorState(err, load));
    }
  };
  const filters = statusFilter(filter, (status) => { filter = status; load(); });
  load().then(() => { if (query.get('sifaris')) openOrder(list, query.get('sifaris')); });
  return h('div', null, h('div', { class: 'admin-toolbar uc-admin-toolbar' }, filters, refreshButton(load)), list);
}

function ucPriceRow(g, p, onSaved) {
  const name = `${p.uc} ${g.unit}`;
  const price = h('input', { class: 'uc-price-input', inputmode: 'decimal', 'aria-label': `${name}: satış qiyməti, AZN` });
  price.value = p.price.toFixed(2);
  const source = h('input', { class: 'uc-price-input', inputmode: 'decimal', 'aria-label': `${name}: mənbə qiyməti, AZN` });
  source.value = p.sourcePrice === null ? '' : p.sourcePrice.toFixed(2);
  const active = h('input', { type: 'checkbox', class: 'uc-price-check', 'aria-label': `${name} satışdadır`, checked: p.isActive });
  const markup = h('span', { class: 'uc-markup' });
  const showMarkup = () => {
    const a = toNumber(price.value);
    const b = toNumber(source.value);
    markup.textContent = a && b ? `${a >= b ? '+' : ''}${Math.round((a / b - 1) * 100)}%` : '—';
  };
  price.addEventListener('input', showMarkup);
  source.addEventListener('input', showMarkup);
  showMarkup();
  const save = h('button', { type: 'button', class: 'btn btn-primary btn-small' }, 'Yadda saxla');
  save.addEventListener('click', async () => {
    save.disabled = true;
    try {
      await post('/api/admin', { action: 'uc-save-package', game: g.slug, uc: p.uc, price: price.value, sourcePrice: source.value, isActive: active.checked });
      toast(`${name} yeniləndi.`, { tone: 'success' });
      onSaved();
    } catch (err) {
      toast(err.message, { tone: 'error' });
      save.disabled = false;
    }
  });
  return h('tr', { class: p.isActive ? null : 'is-muted' },
    h('th', { scope: 'row' }, name),
    h('td', null, source),
    h('td', null, h('div', { class: 'uc-price-cell' }, price,
      h('button', {
        type: 'button', class: 'btn btn-quiet btn-small', 'aria-label': `${name}: mənbə qiymətinin ${g.markup}% artığını yaz`,
        onClick: () => {
          const b = toNumber(source.value);
          if (!b) {
            toast('Əvvəlcə mənbə qiymətini yazın.', { tone: 'error' });
            return;
          }
          price.value = withMarkup(g, b).toFixed(2);
          showMarkup();
        },
      }, `+${g.markup}%`))),
    h('td', null, markup),
    h('td', null, active),
    h('td', null, save));
}

function ucNewPackageForm(g, onSaved) {
  const uc = h('input', { id: 'ucn-uc', inputmode: 'numeric', required: true, placeholder: g.example[0] });
  const source = h('input', { id: 'ucn-src', inputmode: 'decimal', placeholder: g.example[1] });
  const price = h('input', { id: 'ucn-price', inputmode: 'decimal', required: true, placeholder: g.example[2] });
  source.addEventListener('input', () => {
    const b = toNumber(source.value);
    if (b) price.value = withMarkup(g, b).toFixed(2);
  });
  const save = h('button', { type: 'submit', class: 'btn btn-primary' }, 'Paket əlavə et');
  return h('form', {
    class: 'uc-new-package',
    onSubmit: async (e) => {
      e.preventDefault();
      const amount = Number(uc.value.trim());
      if (!Number.isInteger(amount) || amount < 1) {
        toast(`${g.unit} miqdarını tam rəqəmlə yazın, məsələn: ${g.example[0]}.`, { tone: 'error' });
        uc.focus();
        return;
      }
      save.disabled = true;
      try {
        await post('/api/admin', { action: 'uc-save-package', game: g.slug, uc: amount, price: price.value, sourcePrice: source.value, isActive: true });
        toast(`${amount} ${g.unit} paketi əlavə olundu.`, { tone: 'success' });
        onSaved();
      } catch (err) {
        toast(err.message, { tone: 'error' });
        save.disabled = false;
      }
    },
  },
  h('h2', { class: 'uc-admin-subtitle' }, 'Yeni paket'),
  h('div', { class: 'form-grid' },
    h('div', { class: 'field' }, h('label', { for: 'ucn-uc' }, `${g.unit} miqdarı`), uc),
    h('div', { class: 'field' }, h('label', { for: 'ucn-src' }, 'Mənbə qiyməti (AZN)'), source),
    h('div', { class: 'field' }, h('label', { for: 'ucn-price' }, 'Satış qiyməti (AZN)'), price,
      h('p', { class: 'field-hint' }, `Mənbə Midasbuy qiymətidir: dolları 1,70-ə vurun. ${g.markup}% artığı avtomatik hesablanır.`))),
  h('div', { class: 'form-actions' }, save));
}

function ucPricesPanel(g) {
  const holder = h('div', null, loading());
  const load = async () => {
    holder.replaceChildren(loading());
    try {
      const data = await get(`/api/admin?view=uc-packages&game=${g.slug}`);
      const packages = data.packages || [];
      holder.replaceChildren(
        h('p', { class: 'hint uc-admin-hint' }, `Müştəri yalnız satış qiymətini görür. Mənbə qiyməti Midasbuy qiymətidir (dollar × 1,70)${g.unsold}. "+${g.markup}%" mənbə qiymətinin ${g.markup}% artığını yazır; sonra sətirdə "Yadda saxla" düyməsini basın. Satışda olmayan paket ${g.product} səhifəsində görünmür.`),
        packages.length
          ? h('div', { class: 'admin-table-wrap' }, h('table', { class: 'admin-table uc-price-table' },
            h('thead', null, h('tr', null, ['Paket', 'Mənbə qiyməti', 'Satış qiyməti', 'Fərq', 'Satışda', ''].map((t) => h('th', { scope: 'col' }, t)))),
            h('tbody', null, packages.map((p) => ucPriceRow(g, p, load)))))
          : emptyState(`${g.unit} paketi yoxdur`, 'Aşağıdan ilk paketi əlavə edin.'),
        ucNewPackageForm(g, load));
    } catch (err) {
      holder.replaceChildren(errorState(err, load));
    }
  };
  load();
  return holder;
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

  const TABS = [
    ['hamisi', 'Bütün sifarişlər', '#/admin', allOrdersPanel],
    ['sifarisler', 'Məhsul sifarişləri', '#/admin?bolme=sifarisler', ordersPanel],
    ['uc', 'UC sifarişləri', '#/admin?bolme=uc', (q) => ucOrdersPanel(TOPUPS.uc, q)],
    ['uc-qiymet', 'UC qiymətləri', '#/admin?bolme=uc-qiymet', () => ucPricesPanel(TOPUPS.uc)],
    ['delta', 'Delta Coin sifarişləri', '#/admin?bolme=delta', (q) => ucOrdersPanel(TOPUPS.delta, q)],
    ['delta-qiymet', 'Delta Coin qiymətləri', '#/admin?bolme=delta-qiymet', () => ucPricesPanel(TOPUPS.delta)],
    ['mehsullar', 'Məhsullar', '#/admin?bolme=mehsullar', productsPanel],
  ];
  const current = TABS.find(([key]) => key === query.get('bolme')) || TABS[0];
  const tabs = h('nav', { class: 'tabs', 'aria-label': 'Admin bölmələri' },
    TABS.map(([key, label, href]) => h('a', { href, 'aria-current': key === current[0] ? 'page' : null }, label)));
  // On a narrow screen the tabs scroll sideways: bring the open one into view.
  requestAnimationFrame(() => {
    const tab = tabs.querySelector('[aria-current]');
    tabs.scrollLeft = tab.offsetLeft - tabs.firstElementChild.offsetLeft - (tabs.clientWidth - tab.offsetWidth) / 2;
  });
  return {
    title: 'Admin',
    node: h('div', { class: 'page-admin' },
      pageHead('Admin paneli', 'Bütün sifarişləri bir siyahıda görün, üstünə klikləyib öz bölməsində idarə edin. UC və Delta Coin qiymətləri və kataloq da buradadır.'),
      h('div', { class: 'container' }, tabs, current[3](query))),
  };
}
