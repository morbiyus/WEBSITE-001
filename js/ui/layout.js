// VAZEDGAME — header (with mobile menu), the tab bar of phones and tablets, and footer.
import { h, s, eagle, clear } from '../lib/dom.js';
import { getSession, onSessionChange, displayName, setUser } from '../lib/session.js';
import { post } from '../lib/api.js';
import { navigate, currentPath } from '../lib/router.js';
import { toast } from './toast.js';
import { ucStore, deltaStore } from '../lib/cart.js';

const NAV = [
  ['#/oyunlar', 'Pulsuz oyunlar', '/oyunlar'],
  ['#/uc', 'PUBG UC', '/uc'],
  ['#/delta', 'Delta Coin', '/delta'],
  ['#/katalog', 'Kataloq', '/katalog'],
  ['#/nece-isleyir', 'Necə işləyir', '/nece-isleyir'],
];

/** The menu entry a page belongs to. */
function sectionOf(path) {
  if (path.startsWith('/oyna/')) return '/oyunlar';
  if (path.startsWith('/mehsul/')) return '/katalog';
  if (path === '/giris' || path === '/qeydiyyat' || path.startsWith('/sifaris/')) return '/profil';
  return path;
}

/** Keeps a badge on a top-up link: how many packages are in that cart. */
function cartBadge(link, label, store) {
  const badge = h('span', { class: 'nav-badge', hidden: true, 'aria-hidden': 'true' });
  link.appendChild(badge);
  const show = (lines) => {
    const n = lines.reduce((sum, l) => sum + l.qty, 0);
    badge.textContent = String(n);
    badge.hidden = !n;
    if (n) link.setAttribute('aria-label', `${label}, səbətdə ${n} paket`);
    else link.removeAttribute('aria-label');
  };
  store.onCartChange(show);
  show(store.getCart());
}

function markCurrent(links, path) {
  const section = sectionOf(path);
  links.forEach((a) => {
    if (a.dataset.path === section) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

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
    cartBadge(link, link.textContent, store);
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
    markCurrent(links, currentPath());
    setOpen(false);
  };
  window.addEventListener('vg:route', markActive);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
  onSessionChange(() => renderAccount(account));
  renderAccount(account);
}

// ---------- the tab bar ----------

const icon = (...children) => s('svg', { viewBox: '0 0 24 24', class: 'tab-icon', 'aria-hidden': 'true', focusable: 'false' }, ...children);
const pip = (cx, cy) => s('circle', { cx, cy, r: '1.5', class: 'tab-solid' });

const TAB_ICONS = {
  home: () => eagle({ class: 'tab-icon tab-eagle' }),
  games: () => icon(s('rect', { x: '3.5', y: '3.5', width: '17', height: '17', rx: '4' }), pip(8.3, 8.3), pip(15.7, 8.3), pip(12, 12), pip(8.3, 15.7), pip(15.7, 15.7)),
  uc: () => icon(s('rect', { x: '2', y: '5', width: '20', height: '14', rx: '2.5' }), s('path', { d: 'M6.8 9v3.7a2.2 2.2 0 0 0 4.4 0V9M17.6 10.2a2.6 2.6 0 1 0 0 3.6' })),
  delta: () => icon(s('circle', { cx: '12', cy: '12', r: '9' }), s('path', { d: 'M12 7.2l4.4 8.1H7.6z' })),
  profile: () => icon(s('circle', { cx: '12', cy: '8.2', r: '4' }), s('path', { d: 'M4 20.3c.9-4 4-6 8-6s7.1 2 8 6' })),
};

const TABS = [
  ['#/', 'Ana səhifə', '/', 'home'],
  ['#/oyunlar', 'Oyunlar', '/oyunlar', 'games'],
  ['#/uc', 'PUBG UC', '/uc', 'uc'],
  ['#/delta', 'Delta Coin', '/delta', 'delta'],
  ['#/profil', 'Profil', '/profil', 'profile'],
];

/**
 * Phones and tablets: the main places are always one tap away, under the thumb.
 * The bar leaves while a game is open, where the bottom of the screen belongs
 * to the game (css: body.is-playing).
 */
export function mountTabs(root) {
  const links = TABS.map(([href, label, path, name]) => h('a', { class: 'tab', href, dataset: { path } },
    TAB_ICONS[name](), h('span', { class: 'tab-label' }, label)));
  root.append(...links);
  document.body.classList.add('has-tabs'); // makes room for the bar
  for (const [path, store] of [['/uc', ucStore], ['/delta', deltaStore]]) {
    const link = links.find((a) => a.dataset.path === path);
    cartBadge(link, link.textContent, store);
  }
  const profile = links.find((a) => a.dataset.path === '/profil');
  onSessionChange(({ status }) => {
    profile.href = status === 'auth' ? '#/profil' : '#/giris';
    profile.querySelector('.tab-label').textContent = status === 'auth' ? 'Profil' : 'Daxil ol';
  });
  window.addEventListener('vg:route', () => {
    const path = currentPath();
    document.body.classList.toggle('is-playing', path.startsWith('/oyna/'));
    markCurrent(links, path);
  });
}

// ---------- footer ----------

const footerGroup = (title, ...links) => h('div', { class: 'footer-group' }, h('h2', { class: 'footer-title' }, title), links);

export function mountFooter(root) {
  const year = new Date().getFullYear();
  root.append(h('div', { class: 'footer-inner container' },
    h('div', { class: 'footer-brand' },
      h('a', { class: 'brand', href: '#/', 'aria-label': 'VAZEDGAME ana səhifə' }, eagle({ class: 'brand-mark' }), h('span', { class: 'brand-word' }, 'VAZEDGAME')),
      h('p', null, 'Oyunlar, rəqəmsal məhsullar və sifarişlər bir yerdə.')),
    h('nav', { class: 'footer-nav', 'aria-label': 'Alt menyu' },
      footerGroup('Mağaza',
        h('a', { href: '#/uc' }, 'PUBG Mobile UC'),
        h('a', { href: '#/delta' }, 'Delta Force Coin'),
        h('a', { href: '#/katalog' }, 'Kataloq'),
        h('a', { href: '#/nece-isleyir' }, 'Sifariş necə işləyir')),
      footerGroup('Oyunlar',
        h('a', { href: '#/oyunlar' }, 'Pulsuz oyunlar'),
        h('a', { href: '/nerd-oyna' }, 'Nərdin qaydaları'),
        h('a', { href: '/domino-oyna' }, 'Dominonun qaydaları'),
        h('a', { href: '/sahmat-oyna' }, 'Şahmatın qaydaları'),
        h('a', { href: '/deniz-doyusu-oyna' }, 'Dəniz döyüşünün qaydaları')),
      footerGroup('Əlaqə',
        h('a', { href: 'mailto:vasifmikayilov00@gmail.com' }, 'vasifmikayilov00@gmail.com'),
        h('a', { href: '#/mexfilik' }, 'Məxfilik'))),
    h('p', { class: 'footer-legal' }, `© ${year} VAZEDGAME`)));
}
