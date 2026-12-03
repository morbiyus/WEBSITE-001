/**
 * VAZEDGAME — shared session logic used by the auth API functions.
 */

import { getUser, refreshGrant, signOut, getOwnProfile, isAdmin } from './supabase.js';
import { readSessionTokens, sessionCookies, clearSessionCookies } from './cookies.js';

function isUpstreamFailure(result) {
  return result.status >= 500 || result.status === 429;
}

/** The only user fields ever sent to the browser. */
export function toPublicUser(user, profile) {
  return {
    id: user.id,
    email: user.email || '',
    username: (profile && profile.username) || '',
    displayName: (profile && profile.display_name) || '',
    createdAt: user.created_at || null,
    isAdmin: Boolean(profile && profile.isAdmin),
  };
}

/** Loads the profile; a profile failure must never break authentication. */
export async function loadProfile(accessToken, userId) {
  const [profile, admin] = await Promise.all([
    getOwnProfile(accessToken, userId).catch((err) => {
      console.error('[session] profile lookup failed:', err && err.name);
      return null;
    }),
    isAdmin(accessToken).catch(() => false),
  ]);
  if (!profile) return admin ? { isAdmin: true } : null;
  return { ...profile, isAdmin: admin };
}

/**
 * Works out the current session from the request cookies.
 *
 * Returns one of:
 *  { state: 'authenticated', user, accessToken, setCookies }
 *  { state: 'anonymous', setCookies }   – no session / session ended
 *  { state: 'unavailable' }             – Supabase unreachable; cookies kept
 */
export async function resolveSession(req) {
  const { accessToken, refreshToken, hadCookies } = readSessionTokens(req);

  if (!accessToken && !refreshToken) {
    return { state: 'anonymous', setCookies: hadCookies ? clearSessionCookies() : null };
  }

  if (accessToken) {
    const result = await getUser(accessToken);
    if (result.ok && result.data && result.data.id) {
      return { state: 'authenticated', user: result.data, accessToken, setCookies: null };
    }
    if (isUpstreamFailure(result)) return { state: 'unavailable' };
    // 401/403: access token expired or revoked — try the refresh token.
  }

  if (refreshToken) {
    const refreshed = await refreshGrant(refreshToken);
    if (refreshed.ok && refreshed.data && refreshed.data.access_token) {
      const tokens = refreshed.data;
      let user = tokens.user;
      if (!user || !user.id) {
        const lookup = await getUser(tokens.access_token);
        if (!lookup.ok || !lookup.data || !lookup.data.id) return { state: 'unavailable' };
        user = lookup.data;
      }
      return {
        state: 'authenticated',
        user,
        accessToken: tokens.access_token,
        setCookies: sessionCookies(tokens),
      };
    }
    if (isUpstreamFailure(refreshed)) return { state: 'unavailable' };
  }

  return { state: 'anonymous', setCookies: clearSessionCookies() };
}

/**
 * Revokes the session in Supabase (best effort) and returns the Set-Cookie
 * values that clear it locally. Local cookies are always cleared.
 */
export async function endSession(req) {
  const { accessToken, refreshToken } = readSessionTokens(req);
  try {
    let token = accessToken;
    let revoked = false;
    if (token) {
      const result = await signOut(token);
      revoked = result.ok;
    }
    if (!revoked && refreshToken) {
      // Access token missing or expired: refresh once so the session can be revoked.
      const refreshed = await refreshGrant(refreshToken);
      if (refreshed.ok && refreshed.data && refreshed.data.access_token) {
        token = refreshed.data.access_token;
        await signOut(token);
      }
    }
  } catch (err) {
    console.error('[logout] revoke failed:', err && err.name);
  }
  return clearSessionCookies();
}
