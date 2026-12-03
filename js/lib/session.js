// VAZEDGAME — who is signed in. Tokens live in HttpOnly cookies; the server
// reports the user, the browser never sees a token.

const listeners = new Set();
let state = { status: 'loading', user: null };

export function getSession() {
  return state;
}

export function setUser(user) {
  state = user ? { status: 'auth', user } : { status: 'anon', user: null };
  listeners.forEach((fn) => fn(state));
}

export function onSessionChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** GET /api/auth/session (refreshes tokens server-side when needed). */
export async function restoreSession() {
  try {
    const res = await fetch('/api/auth/session', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    const data = await res.json().catch(() => null);
    if (res.ok && data && data.authenticated && data.user) {
      setUser(data.user);
      return true;
    }
    if (res.status === 503) {
      setUser(null);
      return null; // unknown: service unavailable
    }
  } catch {
    // network failure: treat as signed out for this page view
  }
  setUser(null);
  return false;
}

export function displayName(user) {
  if (!user) return '';
  return user.displayName || user.username || user.email || 'İstifadəçi';
}
