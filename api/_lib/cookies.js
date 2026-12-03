/**
 * VAZEDGAME — session cookie handling.
 *
 * Tokens live only in HttpOnly cookies; they are never returned in JSON.
 *
 * - Access token:  Path=/api       Max-Age = token lifetime (expires_in)
 * - Refresh token: Path=/api/auth  Max-Age = 30 days
 *
 * The narrower paths mean the tokens are only sent to the API, not with every
 * page/asset request. Older builds used Path=/, so those copies are cleared
 * whenever new cookies are written or the user logs out.
 */

export const ACCESS_COOKIE = 'supabase_access_token';
export const REFRESH_COOKIE = 'supabase_refresh_token';

const ACCESS_PATH = '/api';
const REFRESH_PATH = '/api/auth';
const LEGACY_PATH = '/';

const REFRESH_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const DEFAULT_ACCESS_MAX_AGE = 60 * 60; // Supabase default: 1 hour
const MAX_ACCESS_MAX_AGE = 60 * 60 * 24;

// JWTs and Supabase refresh tokens only use URL-safe characters. Anything else
// is rejected so a token can never inject attributes into Set-Cookie.
const TOKEN_PATTERN = /^[A-Za-z0-9._~+/=-]{8,4096}$/;

export function isValidToken(value) {
  return typeof value === 'string' && TOKEN_PATTERN.test(value);
}

/** Parses a Cookie header. The first occurrence of a name wins, which is the
 *  most specific path (browsers send longer paths first). */
export function parseCookies(header) {
  const result = {};
  if (!header) return result;
  for (const part of String(header).split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    const name = part.slice(0, eq).trim();
    if (!name || Object.prototype.hasOwnProperty.call(result, name)) continue;
    let value = part.slice(eq + 1).trim();
    try {
      value = decodeURIComponent(value);
    } catch {
      // keep raw value; it will fail token validation if malformed
    }
    result[name] = value;
  }
  return result;
}

function serialize(name, value, path, maxAge) {
  const parts = [`${name}=${value}`, `Path=${path}`, `Max-Age=${maxAge}`];
  if (maxAge === 0) parts.push('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  parts.push('HttpOnly', 'Secure', 'SameSite=Strict');
  return parts.join('; ');
}

function legacyClears() {
  return [serialize(ACCESS_COOKIE, '', LEGACY_PATH, 0), serialize(REFRESH_COOKIE, '', LEGACY_PATH, 0)];
}

/** Set-Cookie values for a fresh Supabase session (token grant response). */
export function sessionCookies(tokens) {
  if (!tokens || !isValidToken(tokens.access_token) || !isValidToken(tokens.refresh_token)) {
    throw new Error('Invalid token format received from auth provider');
  }
  const expiresIn = Number(tokens.expires_in);
  const accessMaxAge =
    Number.isFinite(expiresIn) && expiresIn > 0
      ? Math.min(Math.floor(expiresIn), MAX_ACCESS_MAX_AGE)
      : DEFAULT_ACCESS_MAX_AGE;

  return [
    serialize(ACCESS_COOKIE, tokens.access_token, ACCESS_PATH, accessMaxAge),
    serialize(REFRESH_COOKIE, tokens.refresh_token, REFRESH_PATH, REFRESH_MAX_AGE),
    ...legacyClears(),
  ];
}

/** Set-Cookie values that remove every session cookie, current and legacy. */
export function clearSessionCookies() {
  return [
    serialize(ACCESS_COOKIE, '', ACCESS_PATH, 0),
    serialize(REFRESH_COOKIE, '', REFRESH_PATH, 0),
    ...legacyClears(),
  ];
}

/** Reads the session tokens from the request (invalid values are ignored). */
export function readSessionTokens(req) {
  const cookies = parseCookies(req.headers.cookie);
  const access = cookies[ACCESS_COOKIE];
  const refresh = cookies[REFRESH_COOKIE];
  return {
    accessToken: isValidToken(access) ? access : null,
    refreshToken: isValidToken(refresh) ? refresh : null,
    hadCookies: Boolean(access || refresh),
  };
}
