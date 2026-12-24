import { h } from '../lib/dom.js';
import { loadProduct } from '../lib/catalog.js';
import { post } from '../lib/api.js';
import { getSession, onSessionChange } from '../lib/session.js';
import { navigate } from '../lib/router.js';
import { formatPrice } from '../lib/format.js';
import { cover, chips, availability, errorState, loading } from '../ui/components.js';
import { toast } from '../ui/toast.js';
import { notFoundView } from './notfound.js';

function orderPanel(p) {
  const panel = h('div', { class: 'order-panel' });

  const draw = () => {
    const { status } = getSession();
    if (p.kind === 'browser') {
      panel.replaceChildren(
        h('a', { class: 'btn btn-primary btn-large btn-block', href: `#/oyna/${p.slug}` }, 'İndi oyna'),
        h('p', { class: 'hint' }, 'Pulsuzdur və qeydiyyat tələb etmir. Rekordunuz bu cihazda saxlanılır.'));
      return;
    }
    if (p.availability === 'out_of_stock') {
      panel.replaceChildren(
        h('span', { class: 'btn btn-disabled btn-large btn-block', 'aria-disabled': 'true' }, 'Stokda yoxdur'),
        h('p', { class: 'hint' }, 'Bu məhsul hazırda satışda deyil. Stok yenilənəndə kataloqda yenidən görünəcək.'));
      return;
    }
    if (status === 'loading') {
      panel.replaceChildren(loading());
      return;
    }
    if (status !== 'auth') {
      panel.replaceChildren(
        h('a', { class: 'btn btn-primary btn-large btn-block', href: `#/giris?geri=${encodeURIComponent(`/mehsul/${p.slug}`)}` }, 'Sifariş üçün daxil ol'),
        h('p', { class: 'hint' }, 'Hesabınız yoxdur? ', h('a', { href: `#/qeydiyyat?geri=${encodeURIComponent(`/mehsul/${p.slug}`)}` }, 'Qeydiyyatdan keçin'), '.'));
      return;
    }

    const note = h('textarea', { id: 'order-note', rows: '3', maxlength: '500', placeholder: 'Məsələn: ödəniş üçün əlverişli vaxt və ya əlavə əlaqə vasitəsi' });
    const submit = h('button', { type: 'submit', class: 'btn btn-primary btn-large btn-block' }, p.availability === 'preorder' ? 'Ön sifarişi təsdiqlə' : 'Sifarişi təsdiqlə');
    const form = h('form', {
      class: 'order-form',
      onSubmit: async (e) => {
        e.preventDefault();
        submit.disabled = true;
        submit.textContent = 'Göndərilir...';
        try {
          const data = await post('/api/orders', { action: 'create', slug: p.slug, note: note.value });
          toast(`Sifariş ${'#' + data.order.orderNo} qəbul edildi.`, { tone: 'success' });
          navigate(`/sifaris/${data.order.id}`);
        } catch (err) {
          toast(err.message, { tone: 'error' });
          if (err.code === 'NOT_AUTHENTICATED') navigate(`/giris?geri=${encodeURIComponent(`/mehsul/${p.slug}`)}`);
          submit.disabled = false;
          submit.textContent = 'Sifarişi təsdiqlə';
        }
      },
    },
    h('div', { class: 'field' }, h('label', { for: 'order-note' }, 'Satıcıya qeyd (istəyə bağlı)'), note),
    submit,
    h('p', { class: 'hint' }, 'Kart məlumatı tələb olunmur. Satıcı sifarişi təsdiqləyəndən sonra ödəniş və çatdırılma qaydasını e-poçtunuza göndərir.'));
    panel.replaceChildren(form);
  };

  draw();
  const off = onSessionChange(draw);
  return { panel, off };
}

export async function productView({ params }) {
  const [slug] = params;
  const holder = h('div', { class: 'page-product container' }, loading());
  let off = null;
  let title = 'Məhsul';
  try {
    const p = await loadProduct(slug);
    title = p.title;
    const { panel, off: unsubscribe } = orderPanel(p);
    off = unsubscribe;
    holder.replaceChildren(
      h('nav', { class: 'breadcrumbs', 'aria-label': 'Yol' },
        p.kind === 'browser' ? h('a', { href: '#/oyunlar' }, 'Pulsuz oyunlar') : h('a', { href: '#/katalog' }, 'Kataloq'),
        h('span', { 'aria-hidden': 'true' }, '/'), h('span', { 'aria-current': 'page' }, p.title)),
      h('div', { class: 'product-layout' },
        h('div', { class: 'product-media' }, cover(p.coverUrl, `${p.title} üz qabığı`, { class: 'cover-large' })),
        h('div', { class: 'product-info' },
          h('h1', { class: 'product-title' }, p.title),
          chips(p.platform, p.region),
          h('div', { class: 'product-price-row' },
            h('span', { class: 'price price-large' }, formatPrice(p.price)),
            availability(p.kind === 'browser' ? 'available' : p.availability)),
          p.summary ? h('p', { class: 'product-summary' }, p.summary) : null,
          panel,
          p.description ? h('div', { class: 'product-description' }, h('h2', null, 'Təsvir'), h('p', null, p.description)) : null,
          h('dl', { class: 'facts' },
            h('div', null, h('dt', null, 'Platforma'), h('dd', null, p.platform)),
            h('div', null, h('dt', null, 'Region'), h('dd', null, p.region)),
            h('div', null, h('dt', null, 'Növ'), h('dd', null, p.kind === 'browser' ? 'Brauzer oyunu' : 'Rəqəmsal məhsul'))))));
  } catch (err) {
    if (err.status === 404) return notFoundView({ message: 'Bu məhsul tapılmadı və ya artıq satışda deyil.' });
    holder.replaceChildren(errorState(err, () => navigate(`/mehsul/${slug}`, { replace: true })));
  }
  return { node: holder, title, cleanup: () => off && off() };
}
