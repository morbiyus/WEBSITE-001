// VAZEDGAME — header (with mobile menu) and footer.
import { h, eagle, clear } from '../lib/dom.js';
import { getSession, onSessionChange, displayName, setUser } from '../lib/session.js';
import { post } from '../lib/api.js';
import { navigate, currentPath } from '../lib/router.js';
import { toast } from './toast.js';
import { ucStore, deltaStore } from '../lib/cart.js';

const NAV = [
  ['#/katalog', 'Kataloq', '/katalog'],
  ['#/oyunlar', 'Pulsuz oyunlar', '/oyunlar'],
  ['#/uc', 'PUBG UC', '/uc'],
  ['#/delta', 'Delta Coin', '/delta'],
  ['#/nece-isleyir', 'Necə işləyir', '/nece-isleyir'],
];

async function logout() {
  try {
    await post('/api/auth/logout');
  } catch {
    toast('Çıxış zamanı xəta baş verdi. Zəhmət olmasa, yenidən cəhd edin.', { tone: 'error' });
    return;
  }
  setUser(null);
  toast('Hesabdan çıxdınız.');
  navigate('/');
}

function renderAccount(container) {
  clear(container);
  const { status, user } = getSession();
  if (status === 'loading') return;
  if (status === 'auth') {
    // Node.append() would turn null into the text "null", so filter first.
    container.append(...[
      user.isAdmin ? h('a', { class: 'nav-link', href: '#/admin' }, 'Admin') : null,
      h('a', { class: 'account-link', href: '#/profil' },
        h('span', { class: 'account-label' }, 'Profil'),
        h('span', { class: 'account-name' }, displayName(user))),
      h('button', { type: 'button', class: 'btn btn-ghost btn-small', onClick: logout }, 'Çıxış'),
    ].filter(Boolean));
  } else {
    container.append(
      h('a', { class: 'btn btn-ghost btn-small', href: '#/giris' }, 'Daxil ol'),
      h('a', { class: 'btn btn-primary btn-small', href: '#/qeydiyyat' }, 'Qeydiyyat'),
    );
  }
}

export function mountHeader(root) {
  const account = h('div', { class: 'header-account' });
  const links = NAV.map(([href, label, path]) => h('a', { class: 'nav-link', href, dataset: { path } }, label));
  // The top-up links show how many packages are in their carts.
  for (const [path, store] of [['/uc', ucStore], ['/delta', deltaStore]]) {
    const link = links.find((a) => a.dataset.path === path);
    const label = link.textContent;
    const badge = h('span', { class: 'nav-badge', hidden: true, 'aria-hidden': 'true' });
    link.appendChild(badge);
    const showCount = (lines) => {
      const n = lines.reduce((sum, l) => sum + l.qty, 0);
      badge.textContent = String(n);
      badge.hidden = !n;
      if (n) link.setAttribute('aria-label', `${label}, səbətdə ${n} paket`);
      else link.removeAttribute('aria-label');
    };
    store.onCartChange(showCount);
    showCount(store.getCart());
  }
  const nav = h('nav', { class: 'header-nav', id: 'site-nav', 'aria-label': 'Əsas menyu' }, links, account);
  const toggle = h('button', {
    type: 'button', class: 'menu-toggle', 'aria-expanded': 'false', 'aria-controls': 'site-nav',
    onClick: () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'),
  }, 'Menyu');

  function setOpen(open) {
    toggle.setAttribute('aria-expanded', String(open));
    root.classList.toggle('menu-open', open);
  }

  root.append(h('div', { class: 'header-inner container' },
    h('a', { class: 'brand', href: '#/', 'aria-label': 'VAZEDGAME ana səhifə' }, eagle({ class: 'brand-mark' }), h('span', { class: 'brand-word' }, 'VAZEDGAME')),
    toggle,
    nav));

  const markActive = () => {
    const path = currentPath();
    links.forEach((a) => {
      const active = path === a.dataset.path || (a.dataset.path === '/katalog' && path.startsWith('/mehsul'));
      if (active) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    setOpen(false);
  };
  window.addEventListener('vg:route', markActive);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
  onSessionChange(() => renderAccount(account));
  renderAccount(account);
}

export function mountFooter(root) {
  const year = new Date().getFullYear();
  root.append(h('div', { class: 'footer-inner container' },
    h('div', { class: 'footer-brand' },
      h('a', { class: 'brand', href: '#/', 'aria-label': 'VAZEDGAME ana səhifə' }, eagle({ class: 'brand-mark' }), h('span', { class: 'brand-word' }, 'VAZEDGAME')),
      h('p', null, 'Oyunlar, rəqəmsal məhsullar və sifarişlər bir yerdə.')),
    h('nav', { class: 'footer-nav', 'aria-label': 'Alt menyu' },
      h('a', { href: '#/katalog' }, 'Kataloq'),
      h('a', { href: '#/oyunlar' }, 'Pulsuz oyunlar'),
      h('a', { href: '/nerd-oyna' }, 'Nərdin qaydaları'),
      h('a', { href: '/domino-oyna' }, 'Dominonun qaydaları'),
      h('a', { href: '/sahmat-oyna' }, 'Şahmatın qaydaları'),
      h('a', { href: '/deniz-doyusu-oyna' }, 'Dəniz döyüşünün qaydaları'),
      h('a', { href: '#/nece-isleyir' }, 'Sifariş necə işləyir'),
      h('a', { href: '#/mexfilik' }, 'Məxfilik'),
      h('a', { href: 'mailto:vasifmikayilov00@gmail.com' }, 'Əlaqə: vasifmikayilov00@gmail.com')),
    h('p', { class: 'footer-legal' }, `© ${year} VAZEDGAME`)));
}
