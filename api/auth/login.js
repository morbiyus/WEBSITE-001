/**
 * VAZEDGAME — Login
 *
 * Endpoint: POST /api/auth/login   body: { email, password }
 *
 * Authenticates with Supabase Auth (password grant). Tokens are stored only in
 * HttpOnly cookies; the JSON response contains the public user fields only.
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
import { consume, assertNotLimited, hit, hashKey, LIMITS } from '../_lib/rate-limit.js';
import { getConfig, passwordGrant, errorCode } from '../_lib/supabase.js';
import { sessionCookies } from '../_lib/cookies.js';
import { toPublicUser, loadProfile } from '../_lib/session.js';

const INVALID_CREDENTIALS = 'Yanlış e-poçt və ya şifrə.';

export default async function handler(req, res) {
  setBaseHeaders(res);

  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  if (!getConfig()) return sendError(res, 500, 'SERVER_CONFIG', MESSAGES.SERVER_CONFIG);

  try {
    assertStateChangingRequest(req);

    const ip = getClientIp(req);
    consume(`login-ip:${ip}`, LIMITS.LOGIN_PER_IP.limit, LIMITS.LOGIN_PER_IP.windowMs);

    const body = await readJsonBody(req);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !password) {
      return sendError(res, 400, 'MISSING_FIELDS', 'E-poçt və şifrəni daxil edin.');
    }
    if (email.length > 254 || password.length > 256) {
      return sendError(res, 401, 'INVALID_CREDENTIALS', INVALID_CREDENTIALS);
    }

    const emailKey = `login-email:${hashKey(email)}`;
    assertNotLimited(emailKey, LIMITS.LOGIN_FAILURES_PER_EMAIL.limit);

    const result = await passwordGrant(email, password);

    if (result.ok && result.data && result.data.access_token && result.data.user) {
      res.setHeader('Set-Cookie', sessionCookies(result.data));
      const profile = await loadProfile(result.data.access_token, result.data.user.id);
      return sendJson(res, 200, { success: true, user: toPublicUser(result.data.user, profile) });
    }

    // Only reported by Supabase after the password was accepted, and only
    // when the project requires email confirmation (production does not).
    if (errorCode(result) === 'email_not_confirmed') {
      return sendError(res, 403, 'EMAIL_NOT_CONFIRMED',
        'E-poçt ünvanınız hələ təsdiqlənməyib. Zəhmət olmasa, e-poçtunuzu yoxlayın.');
    }
    if (result.status === 429) {
      return sendError(res, 429, 'RATE_LIMITED', MESSAGES.RATE_LIMITED);
    }
    if (result.status >= 500) {
      console.error('[login] auth provider error status:', result.status);
      return sendError(res, 503, 'UPSTREAM_UNAVAILABLE', MESSAGES.UPSTREAM_UNAVAILABLE);
    }

    // Wrong credentials (and any other 4xx): one generic answer, counted
    // against the account to slow down password guessing.
    hit(emailKey, LIMITS.LOGIN_FAILURES_PER_EMAIL.windowMs);
    return sendError(res, 401, 'INVALID_CREDENTIALS', INVALID_CREDENTIALS);
  } catch (err) {
    return sendFailure(res, err, 'login');
  }
}
