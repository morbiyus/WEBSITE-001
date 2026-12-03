/**
 * Test helpers: fake Node request/response objects and a scripted fetch.
 * No network access: every Supabase call is answered by the test.
 */

import { EventEmitter } from 'node:events';

export const SUPABASE_URL = 'https://testproject.supabase.co';
export const ANON_KEY = 'anon-test-key';
export const HOST = 'vazedgame.test';

process.env.SUPABASE_URL = SUPABASE_URL;
process.env.SUPABASE_ANON_KEY = ANON_KEY;

// Realistic-looking token values (JWT-shaped access token, opaque refresh token).
export const ACCESS = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyLTEifQ.c2lnbmF0dXJl';
export const REFRESH = 'refresh-token-abcdef123456';
export const NEW_ACCESS = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyLTEiLCJuIjoyfQ.bmV3c2ln';
export const NEW_REFRESH = 'refresh-token-new-7890xyz';
export const USER_ID = '6f1c2b8e-1d2a-4c3b-9e8f-0a1b2c3d4e5f';

let ipCounter = 0;

/**
 * Builds a fake IncomingMessage. A unique client IP is used per request by
 * default so that per-IP rate limits do not leak between tests.
 */
export function makeReq({ method = 'POST', body, headers = {}, cookie, ip, url = '/' } = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = url;
  ipCounter += 1;
  req.headers = {
    host: HOST,
    'x-real-ip': ip || `10.0.${Math.floor(ipCounter / 250)}.${ipCounter % 250}`,
    ...(method === 'POST'
      ? { origin: `https://${HOST}`, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }
      : {}),
    ...(cookie ? { cookie } : {}),
    ...headers,
  };
  // Remove headers explicitly set to undefined by a test.
  for (const key of Object.keys(req.headers)) {
    if (req.headers[key] === undefined) delete req.headers[key];
  }
  req.socket = { remoteAddress: '127.0.0.1' };
  setImmediate(() => {
    if (body !== undefined) {
      req.emit('data', Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)));
    }
    req.emit('end');
  });
  return req;
}

/** Fake ServerResponse that records status, headers and the JSON body. */
export function makeRes() {
  const headers = {};
  const res = {
    statusCode: 200,
    headers,
    body: undefined,
    ended: false,
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
    getHeader(name) {
      return headers[name.toLowerCase()];
    },
    end(chunk) {
      this.ended = true;
      if (chunk !== undefined) {
        const text = String(chunk);
        try {
          this.body = JSON.parse(text);
        } catch {
          this.body = text;
        }
      }
    },
  };
  return res;
}

/** Runs a handler and returns the recorded response. */
export async function run(handler, reqOptions) {
  const req = makeReq(reqOptions);
  const res = makeRes();
  await handler(req, res);
  return res;
}

/** Set-Cookie header as an array. */
export function cookiesOf(res) {
  const value = res.getHeader('set-cookie');
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

/**
 * Replaces global fetch. `routes` maps "METHOD /path" (path without query
 * string, or with it for an exact match) to a function returning
 * { status, body }. Every call is recorded in `calls`.
 */
export function mockFetch(routes) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url);
    const method = (init.method || 'GET').toUpperCase();
    const body = init.body ? JSON.parse(init.body) : undefined;
    const call = { url: u, method, headers: init.headers || {}, body };
    calls.push(call);
    const handler =
      routes[`${method} ${u.pathname}${u.search}`] || routes[`${method} ${u.pathname}`];
    if (!handler) {
      throw new Error(`Unexpected fetch: ${method} ${u.pathname}${u.search}`);
    }
    const { status = 200, body: respBody } = await handler(call);
    const text = respBody === undefined ? '' : JSON.stringify(respBody);
    return {
      ok: status >= 200 && status < 300,
      status,
      text: async () => text,
      json: async () => JSON.parse(text),
    };
  };
  return {
    calls,
    restore() {
      globalThis.fetch = original;
    },
  };
}

export function tokenResponse(overrides = {}) {
  return {
    access_token: NEW_ACCESS,
    refresh_token: NEW_REFRESH,
    expires_in: 3600,
    token_type: 'bearer',
    user: { id: USER_ID, email: 'user@example.com' },
    ...overrides,
  };
}

/** Asserts that no session token appears anywhere in a JSON body. */
export function bodyHasNoTokens(res) {
  const text = JSON.stringify(res.body || {});
  return ![ACCESS, REFRESH, NEW_ACCESS, NEW_REFRESH].some((t) => text.includes(t));
}
