import { h } from '../lib/dom.js';
import { get, post } from '../lib/api.js';
import { getSession, setUser, displayName } from '../lib/session.js';
import { requireUser } from '../lib/guard.js';
import { formatPrice, formatDate, orderNumber } from '../lib/format.js';
import { statusBadge, emptyState, errorState, loading, cover } from '../ui/components.js';
import { toast } from '../ui/toast.js';

function ordersList(orders) {
  if (!orders.length) {
    return emptyState('Hələ sifarişiniz yoxdur', 'Kataloqdan məhsul seçin və sifarişinizi bir neçə addımda verin.',
      h('a', { class: 'btn btn-primary', href: '#/katalog?nov=reqemsal' }, 'Kataloqa bax'));
  }
  return h('ul', { class: 'order-list' }, orders.map((o) => h('li', null,
    h('a', { class: 'order-row', href: `#/sifaris/${o.id}` },
      cover(o.productCoverUrl, '', { class: 'cover-thumb' }),
      h('span', { class: 'order-row-main' },
        h('span', { class: 'order-row-title' }, o.productTitle),
        h('span', { class: 'order-row-meta' }, `${orderNumber(o.orderNo)}, ${formatDate(o.createdAt)}`)),
      h('span', { class: 'order-row-price price' }, formatPrice(o.unitPrice)),
      statusBadge(o.status)))));
}

const GAME_TITLES = { sahmat: 'Şahmat', nerd: 'Nərd', domino: 'Domino', 'deniz-doyusu': 'Dəniz döyüşü' };
const ROOM_STATUS = { waiting: 'Rəqib gözlənilir', playing: 'Davam edir', finished: 'Bitib' };

function gamesList(rooms) {
  if (!rooms.length) {
    return emptyState('Onlayn oyununuz yoxdur', 'Şahmat, nərd, domino və ya dəniz döyüşü üçün otaq yaradın və dostunuzu dəvət edin.',
      h('a', { class: 'btn btn-ghost', href: '#/oyna/sahmat' }, 'Şahmata başla'));
  }
  return h('ul', { class: 'game-list' }, rooms.map((r) => h('li', null,
    h('a', { class: 'game-list-row', href: `#/oyna/${r.game}?otaq=${r.id}` },
      cover(`/img/covers/${r.game}.jpg`, '', { class: 'cover-thumb' }),
      h('span', { class: 'order-row-main' },
        h('span', { class: 'order-row-title' }, `${GAME_TITLES[r.game] || r.game}${r.opponent ? `: ${r.opponent} ilə` : ''}`),
        h('span', { class: 'order-row-meta' }, `Otaq ${r.code}, ${formatDate(r.updatedAt)}`)),
      h('span', { class: ['status', r.status === 'playing' ? 'status-confirmed' : r.status === 'finished' ? 'status-completed' : null] }, ROOM_STATUS[r.status] || r.status)))));
}

function accountForm(user) {
  const username = h('input', { id: 'acc-username', value: user.username || '', maxlength: '30', autocomplete: 'username', spellcheck: 'false', required: true, 'aria-describedby': 'acc-username-hint acc-username-error' });
  const display = h('input', { id: 'acc-display', value: user.displayName || '', maxlength: '60', autocomplete: 'nickname', 'aria-describedby': 'acc-display-hint' });
  const usernameError = h('p', { class: 'field-error', id: 'acc-username-error', 'aria-live': 'polite' });
  const submit = h('button', { type: 'submit', class: 'btn btn-primary' }, 'Dəyişiklikləri saxla');
  const isAuto = /^vazed_user_[0-9a-f]{8}$/.test(user.username || '');

  return h('form', {
    class: 'account-form',
    onSubmit: async (e) => {
      e.preventDefault();
      usernameError.textContent = '';
      submit.disabled = true;
      try {
        const data = await post('/api/profile', { username: username.value.trim(), displayName: display.value.trim() });
        const next = { ...getSession().user, username: data.profile.username, displayName: data.profile.displayName };
        setUser(next);
        const heading = document.querySelector('.profile-head h1');
        if (heading) heading.textContent = displayName(next);
        toast('Dəyişikliklər saxlanıldı.', { tone: 'success' });
      } catch (err) {
        if (err.code === 'USERNAME_TAKEN' || err.code === 'INVALID_USERNAME') usernameError.textContent = err.message;
        else toast(err.message, { tone: 'error' });
      } finally {
        submit.disabled = false;
      }
    },
  },
  isAuto ? h('p', { class: 'notice' }, 'Hesabınıza avtomatik ad verilib. İstəsəniz, öz istifadəçi adınızı seçin.') : null,
  h('div', { class: 'field' }, h('label', { for: 'acc-username' }, 'İstifadəçi adı'), username,
    h('p', { class: 'field-hint', id: 'acc-username-hint' }, '3-30 simvol: hərf, rəqəm və alt xətt (_).'), usernameError),
  h('div', { class: 'field' }, h('label', { for: 'acc-display' }, 'Görünən ad (istəyə bağlı)'), display,
    h('p', { class: 'field-hint', id: 'acc-display-hint' }, 'Başlıqda istifadəçi adının yerinə göstərilir.')),
  submit);
}

export async function profileView() {
  const user = await requireUser();
  if (!user) return null;

  const orders = h('div', null, loading());
  const games = h('div', null, loading());
  const gamesSection = h('section', { class: 'profile-games', 'aria-labelledby': 'games-title' },
    h('h2', { id: 'games-title' }, 'Onlayn oyunlarım'), games);
  const node = h('div', { class: 'page-profile container' },
    h('header', { class: 'profile-head' },
      h('h1', null, displayName(user)),
      h('p', { class: 'lead' }, user.email)),
    h('div', { class: 'profile-layout' },
      h('section', { class: 'profile-orders', 'aria-labelledby': 'orders-title' },
        h('h2', { id: 'orders-title' }, 'Sifarişlərim'), orders, gamesSection),
      h('aside', { class: 'profile-account', 'aria-labelledby': 'account-title' },
        h('h2', { id: 'account-title' }, 'Hesab məlumatları'),
        h('dl', { class: 'facts' },
          h('div', null, h('dt', null, 'E-poçt'), h('dd', null, user.email)),
          h('div', null, h('dt', null, 'Üzv olub'), h('dd', null, formatDate(user.createdAt)))),
        accountForm(user))));

  const fill = async () => {
    try {
      const data = await get('/api/orders');
      orders.replaceChildren(ordersList(data.orders || []));
    } catch (err) {
      orders.replaceChildren(errorState(err, fill));
    }
  };
  fill();
  get('/api/rooms?list=1')
    .then((data) => games.replaceChildren(gamesList(data.rooms || [])))
    .catch(() => gamesSection.remove()); // online play not available here
  return { node, title: 'Profil' };
}
