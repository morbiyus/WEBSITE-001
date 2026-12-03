/**
 * VAZEDGAME — minimal server-side Supabase client (Auth + REST).
 *
 * Uses only SUPABASE_URL and SUPABASE_ANON_KEY. Profile reads are sent with
 * the user's own access token, so Supabase Row Level Security decides what
 * the user may see. No service-role key is used anywhere.
 */

const TIMEOUT_MS = 8000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * SUPABASE_URL must be the base Project URL (https://<ref>.supabase.co).
 * This code appends /auth/v1/... and /rest/v1/... itself, so a value that was
 * entered with an API suffix (e.g. ".../rest/v1/") is reduced to the base URL.
 * Plain http is accepted only for local loopback testing.
 */
export function normalizeSupabaseUrl(raw) {
  let url = String(raw || '').trim().replace(/\/+$/, '');
  url = url.replace(/\/(rest|auth)\/v1$/i, '').replace(/\/+$/, '');
  if (!url) return '';
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return '';
  }
  const loopback = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && loopback)) return '';
  if (parsed.pathname !== '/' && parsed.pathname !== '') return '';
  return parsed.origin;
}

export function getConfig() {
  const url = normalizeSupabaseUrl(process.env.SUPABASE_URL);
  const anonKey = (process.env.SUPABASE_ANON_KEY || '').trim();
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

async function call(path, { method = 'GET', token, body } = {}) {
  const config = getConfig();
  if (!config) throw new Error('Supabase is not configured');

  const headers = { apikey: config.anonKey, Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const resp = await fetch(config.url + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await resp.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }
    return { ok: resp.ok, status: resp.status, data };
  } finally {
    clearTimeout(timer);
  }
}

/** Machine-readable error code from a Supabase Auth error body (if any). */
export function errorCode(result) {
  const d = result && result.data;
  if (!d || typeof d !== 'object') return '';
  return String(d.error_code || d.code || d.error || '');
}

/** Human-readable error text from a Supabase Auth error body (if any). */
export function errorText(result) {
  const d = result && result.data;
  if (!d || typeof d !== 'object') return '';
  return String(d.msg || d.message || d.error_description || '');
}

export function passwordGrant(email, password) {
  return call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
}

export function refreshGrant(refreshToken) {
  return call('/auth/v1/token?grant_type=refresh_token', {
    method: 'POST',
    body: { refresh_token: refreshToken },
  });
}

/**
 * Supabase Auth REST signup. User metadata goes in the top-level `data`
 * field; the on_auth_user_created trigger reads `username` from it.
 */
export function signUp(email, password, username) {
  return call('/auth/v1/signup', { method: 'POST', body: { email, password, data: { username } } });
}

export function getUser(accessToken) {
  return call('/auth/v1/user', { token: accessToken });
}

/** Revokes the current session only (other devices stay signed in). */
export function signOut(accessToken) {
  return call('/auth/v1/logout?scope=local', { method: 'POST', token: accessToken });
}

/** Reads the caller's own profile row, enforced by RLS. */
export async function getOwnProfile(accessToken, userId) {
  if (!UUID_PATTERN.test(String(userId || ''))) return null;
  const result = await call(
    `/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=username,display_name&limit=1`,
    { token: accessToken }
  );
  if (!result.ok || !Array.isArray(result.data) || result.data.length === 0) return null;
  return result.data[0];
}

/** Calls a Postgres function through PostgREST (POST /rest/v1/rpc/<name>). */
export function rpc(name, args, accessToken) {
  if (!/^[a-z_]+$/.test(name)) throw new Error('Invalid function name');
  return call(`/rest/v1/rpc/${name}`, { method: 'POST', token: accessToken, body: args || {} });
}

/** Reads rows through PostgREST. `pathAndQuery` is relative to /rest/v1/. */
export function select(pathAndQuery, accessToken) {
  return call(`/rest/v1/${pathAndQuery}`, { token: accessToken });
}

/** True when the signed-in user is listed in public.admins. */
export async function isAdmin(accessToken) {
  const result = await rpc('is_admin', {}, accessToken);
  return result.ok && result.data === true;
}

export { UUID_PATTERN };
