// VAZEDGAME — wait for the session, then require a signed-in user.
import { getSession, onSessionChange } from './session.js';
import { navigate, currentPath } from './router.js';

export function whenSessionKnown() {
  if (getSession().status !== 'loading') return Promise.resolve(getSession());
  return new Promise((resolve) => {
    const off = onSessionChange((s) => {
      if (s.status !== 'loading') {
        off();
        resolve(s);
      }
    });
  });
}

/** Resolves to the user, or redirects to login (returning here afterwards). */
export async function requireUser() {
  const session = await whenSessionKnown();
  if (session.status === 'auth') return session.user;
  navigate(`/giris?geri=${encodeURIComponent(currentPath())}`, { replace: true });
  return null;
}
