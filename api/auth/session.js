/**
 * VAZEDGAME — Session
 *
 * GET  /api/auth/session                 → current user (refreshes tokens if needed)
 * POST /api/auth/session { action }      → 'refresh' | 'logout'
 *
 * Responses never contain tokens. If Supabase is unreachable the session
 * cookies are kept (503) so a temporary outage does not log users out.
 */

import {
  setBaseHeaders,
  sendJson,
  sendError,
  sendFailure,
  methodNotAllowed,
  assertStateChangingRequest,
  readJsonBody,
  getClientIp,
  MESSAGES,
} from '../_lib/http.js';
import { consume, LIMITS } from '../_lib/rate-limit.js';
import { getConfig, refreshGrant, getUser } from '../_lib/supabase.js';
import { readSessionTokens, sessionCookies, clearSessionCookies } from '../_lib/cookies.js';
import { resolveSession, endSession, toPublicUser, loadProfile } from '../_lib/session.js';

const NO_SESSION = 'Sessiya tapılmadı. Zəhmət olmasa, daxil olun.';

async function handleGet(req, res) {
  const session = await resolveSession(req);

  if (session.state === 'unavailable') {
    return sendError(res, 503, 'UPSTREAM_UNAVAILABLE', MESSAGES.UPSTREAM_UNAVAILABLE);
  }
  if (session.setCookies) res.setHeader('Set-Cookie', session.setCookies);

  if (session.state === 'authenticated') {
    const profile = await loadProfile(session.accessToken, session.user.id);
    return sendJson(res, 200, {
      success: true,
      authenticated: true,
      user: toPublicUser(session.user, profile),
    });
  }

  // Signed out is a normal state for a page load, not an error: answer 200 so
  // every anonymous visitor's console does not show a failed request.
  return sendJson(res, 200, { success: true, authenticated: false, code: 'NO_SESSION' });
}

async function handleRefresh(req, res) {
  const { refreshToken } = readSessionTokens(req);
  if (!refreshToken) {
    return sendError(res, 401, 'NO_SESSION', NO_SESSION);
  }

  const refreshed = await refreshGrant(refreshToken);
  if (refreshed.ok && refreshed.data && refreshed.data.access_token) {
    const tokens = refreshed.data;
    let user = tokens.user;
    if (!user || !user.id) {
      const lookup = await getUser(tokens.access_token);
      user = lookup.ok ? lookup.data : null;
    }
    res.setHeader('Set-Cookie', sessionCookies(tokens));
    if (!user || !user.id) {
      return sendError(res, 503, 'UPSTREAM_UNAVAILABLE', MESSAGES.UPSTREAM_UNAVAILABLE);
    }
    const profile = await loadProfile(tokens.access_token, user.id);
    return sendJson(res, 200, {
      success: true,
      authenticated: true,
      refreshed: true,
      user: toPublicUser(user, profile),
    });
  }

  if (refreshed.status >= 500 || refreshed.status === 429) {
    return sendError(res, 503, 'UPSTREAM_UNAVAILABLE', MESSAGES.UPSTREAM_UNAVAILABLE);
  }

  res.setHeader('Set-Cookie', clearSessionCookies());
  return sendError(res, 401, 'NO_SESSION', NO_SESSION);
}

export default async function handler(req, res) {
  setBaseHeaders(res);

  if (req.method !== 'GET' && req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST']);
  if (!getConfig()) return sendError(res, 500, 'SERVER_CONFIG', MESSAGES.SERVER_CONFIG);

  try {
    consume(`session-ip:${getClientIp(req)}`, LIMITS.SESSION_PER_IP.limit, LIMITS.SESSION_PER_IP.windowMs);

    if (req.method === 'GET') return await handleGet(req, res);

    assertStateChangingRequest(req);
    const body = await readJsonBody(req);

    if (body.action === 'refresh') return await handleRefresh(req, res);

    if (body.action === 'logout') {
      res.setHeader('Set-Cookie', await endSession(req));
      return sendJson(res, 200, { success: true, message: 'Sistemdən çıxış etdiniz.' });
    }

    return sendError(res, 400, 'UNKNOWN_ACTION', 'Naməlum əməliyyat.');
  } catch (err) {
    return sendFailure(res, err, 'session');
  }
}
