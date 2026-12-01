/**
 * VAZEDGAME — Register
 *
 * Endpoint: POST /api/auth/register   body: { username, email, password }
 *
 * Creates the account with Supabase Auth. Email confirmation is intentionally
 * disabled in the Supabase project, so signup returns a session; it is stored
 * in HttpOnly cookies and the user is signed in straight away.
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
import { getConfig, signUp, errorCode, errorText } from '../_lib/supabase.js';
import { sessionCookies } from '../_lib/cookies.js';
import { toPublicUser, loadProfile } from '../_lib/session.js';

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,30}$/;
const EMAIL_PATTERN = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;
const MIN_PASSWORD = 6;
const MAX_PASSWORD_BYTES = 72; // Supabase/bcrypt limit

const GENERIC_FAILURE = 'Qeydiyyat tamamlanmadı. Zəhmət olmasa, yenidən cəhd edin.';

// The case-insensitive unique index on public.profiles(username_lower).
const USERNAME_UNIQUE_INDEX = 'profiles_username_unique';

/**
 * True only for a PostgreSQL unique violation (23505) on the username index,
 * raised by the on_auth_user_created trigger. Supabase Auth returns it as
 *   HTTP 500 { code: "23505", message: "duplicate key value violates unique
 *   constraint \"profiles_username_unique\"", detail: "Key (username_lower)=..." }
 * Any other 23505 (or any other database error) is NOT a username conflict.
 */
export function isUsernameConflict(result) {
  const d = result && result.data;
  if (!d || typeof d !== 'object') return false;
  if (String(d.code) !== '23505' && String(d.error_code) !== '23505') return false;
  const message = String(d.message || d.msg || '');
  return message.includes(`unique constraint "${USERNAME_UNIQUE_INDEX}"`);
}

/** Maps a failed Supabase signup to a safe, fixed response. */
function signupFailure(res, result) {
  const code = errorCode(result);
  const text = errorText(result).toLowerCase();

  if (isUsernameConflict(result)) {
    return sendError(res, 409, 'USERNAME_TAKEN', 'Bu istifadəçi adı artıq tutulub. Başqa ad seçin.');
  }
  if (result.status === 429 || code.startsWith('over_')) {
    return sendError(res, 429, 'RATE_LIMITED', MESSAGES.RATE_LIMITED);
  }
  if (code === 'user_already_exists' || code === 'email_exists' || text.includes('already registered')) {
    return sendError(res, 409, 'EMAIL_UNAVAILABLE',
      'Bu e-poçt ilə qeydiyyat mümkün olmadı. Hesabınız varsa, daxil olun.');
  }
  if (code === 'weak_password') {
    return sendError(res, 400, 'WEAK_PASSWORD', 'Şifrə minimum 6 simvoldan ibarət olmalıdır.');
  }
  if (code === 'email_address_invalid' || code === 'validation_failed') {
    return sendError(res, 400, 'INVALID_EMAIL', 'Düzgün e-poçt ünvanı daxil edin.');
  }
  if (code === 'signup_disabled') {
    return sendError(res, 403, 'SIGNUP_DISABLED', 'Qeydiyyat müvəqqəti olaraq bağlıdır.');
  }
  // Other database errors (other constraints, trigger failures) are not
  // reported as a username conflict; only the code is logged, never the
  // message/detail (which can contain user input).
  console.error('[register] signup failed:', result.status, code || 'no_code');
  if (result.status >= 500) {
    return sendError(res, 503, 'UPSTREAM_UNAVAILABLE', MESSAGES.UPSTREAM_UNAVAILABLE);
  }
  return sendError(res, 400, 'REGISTRATION_FAILED', GENERIC_FAILURE);
}

export default async function handler(req, res) {
  setBaseHeaders(res);

  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  if (!getConfig()) return sendError(res, 500, 'SERVER_CONFIG', MESSAGES.SERVER_CONFIG);

  try {
    assertStateChangingRequest(req);

    const ip = getClientIp(req);
    consume(`register-ip:${ip}`, LIMITS.REGISTER_PER_IP.limit, LIMITS.REGISTER_PER_IP.windowMs);

    const body = await readJsonBody(req);
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!username || !email || !password) {
      return sendError(res, 400, 'MISSING_FIELDS', 'Bütün xanaları doldurun.');
    }
    if (!USERNAME_PATTERN.test(username)) {
      return sendError(res, 400, 'INVALID_USERNAME', 'İstifadəçi adı 3-30 simvol, hərf/rəqəm/_ olmalıdır.');
    }
    if (password.length < MIN_PASSWORD) {
      return sendError(res, 400, 'WEAK_PASSWORD', 'Şifrə minimum 6 simvoldan ibarət olmalıdır.');
    }
    if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
      return sendError(res, 400, 'PASSWORD_TOO_LONG', 'Şifrə ən çox 72 simvoldan ibarət ola bilər.');
    }
    if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
      return sendError(res, 400, 'INVALID_EMAIL', 'Düzgün e-poçt ünvanı daxil edin.');
    }

    const result = await signUp(email, password, username);
    if (!result.ok) return signupFailure(res, result);

    const data = result.data || {};
    if (data.access_token && data.user) {
      res.setHeader('Set-Cookie', sessionCookies(data));
      const profile = await loadProfile(data.access_token, data.user.id);
      return sendJson(res, 201, {
        success: true,
        authenticated: true,
        requireEmailVerification: false,
        user: toPublicUser(data.user, profile),
        message: 'Qeydiyyat uğurla tamamlandı.',
      });
    }

    // No session returned: the Supabase project requires email confirmation
    // (production has it disabled; a misconfigured project would land here).
    return sendJson(res, 201, {
      success: true,
      authenticated: false,
      requireEmailVerification: true,
      message: 'Qeydiyyat tamamlandı. Daxil olmaq üçün e-poçtunuzu təsdiqləyin.',
    });
  } catch (err) {
    return sendFailure(res, err, 'register');
  }
}
