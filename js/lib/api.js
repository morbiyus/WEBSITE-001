// VAZEDGAME — JSON API client with one automatic session refresh.

import { restoreSession } from './session.js';

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message || 'Xəta baş verdi.');
    this.status = status;
    this.code = code || 'ERROR';
  }
}

const NETWORK_MESSAGE = 'Serverlə əlaqə yaradılmadı. İnternet bağlantınızı yoxlayın.';

async function send(method, url, body) {
  let res;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: body === undefined
        ? { Accept: 'application/json' }
        : { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK', NETWORK_MESSAGE);
  }
  const data = await res.json().catch(() => null);
  return { res, data };
}

/**
 * Calls the API. The access-token cookie is only sent to /api, and expires
 * after an hour; on SESSION_EXPIRED we ask /api/auth/session to refresh it
 * (the refresh cookie is scoped to /api/auth) and retry once.
 */
export async function api(method, url, body) {
  let { res, data } = await send(method, url, body);
  if (res.status === 401 && data && data.code === 'SESSION_EXPIRED') {
    const restored = await restoreSession();
    if (restored) ({ res, data } = await send(method, url, body));
    else throw new ApiError(401, 'NOT_AUTHENTICATED', 'Davam etmək üçün daxil olun.');
  }
  if (!res.ok || !data || data.success === false) {
    throw new ApiError(res.status, data && data.code, (data && data.error) || 'Xəta baş verdi. Zəhmət olmasa, yenidən cəhd edin.');
  }
  return data;
}

export const get = (url) => api('GET', url);
export const post = (url, body) => api('POST', url, body || {});
