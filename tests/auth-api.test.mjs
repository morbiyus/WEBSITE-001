import { test, afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  run,
  mockFetch,
  cookiesOf,
  tokenResponse,
  bodyHasNoTokens,
  ACCESS,
  REFRESH,
  NEW_ACCESS,
  NEW_REFRESH,
  USER_ID,
  ANON_KEY,
} from './helpers.mjs';

import register from '../api/auth/register.js';
import login from '../api/auth/login.js';
import session from '../api/auth/session.js';
import logout from '../api/auth/logout.js';
import { resetRateLimits } from '../api/_lib/rate-limit.js';

let fetchMock = null;

beforeEach(() => resetRateLimits());
afterEach(() => {
  if (fetchMock) fetchMock.restore();
  fetchMock = null;
});

const profileRoute = () => ({ status: 200, body: [{ username: 'player_one', display_name: null }] });
const sessionCookie = `supabase_access_token=${ACCESS}; supabase_refresh_token=${REFRESH}`;

let emailCounter = 0;
const uniqueEmail = () => `user${++emailCounter}@example.com`;

// ---------- register ----------

test('register: sends username as top-level metadata and signs the user in', async () => {
  fetchMock = mockFetch({
    'POST /auth/v1/signup': () => ({ status: 200, body: tokenResponse() }),
    'GET /rest/v1/profiles': profileRoute,
  });
  const res = await run(register, {
    body: { username: 'player_one', email: 'New@Example.com', password: 'secret123' },
  });

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.success, true);
  assert.equal(res.body.authenticated, true);
  assert.deepEqual(res.body.user, {
    id: USER_ID,
    email: 'user@example.com',
    username: 'player_one',
    displayName: '',
    createdAt: null,
    isAdmin: false,
  });
  assert.ok(bodyHasNoTokens(res), 'tokens must never be in the JSON body');

  const signup = fetchMock.calls[0];
  assert.deepEqual(signup.body, {
    email: 'new@example.com',
    password: 'secret123',
    data: { username: 'player_one' },
  });
  assert.equal(signup.body.options, undefined, 'options.data is ignored by the Auth REST API');
  assert.equal(signup.headers.apikey, ANON_KEY);

  const profileCall = fetchMock.calls[1];
  assert.equal(profileCall.headers.Authorization, `Bearer ${NEW_ACCESS}`);
  assert.equal(profileCall.url.searchParams.get('id'), `eq.${USER_ID}`);

  const cookies = cookiesOf(res);
  assert.ok(cookies.some((c) => c.startsWith(`supabase_access_token=${NEW_ACCESS}`)));
  assert.ok(cookies.some((c) => c.startsWith(`supabase_refresh_token=${NEW_REFRESH}`)));
  assert.equal(res.getHeader('cache-control'), 'no-store');
});

test('register: profile read failure does not break signup', async () => {
  fetchMock = mockFetch({
    'POST /auth/v1/signup': () => ({ status: 200, body: tokenResponse() }),
    'GET /rest/v1/profiles': () => ({ status: 401, body: { code: '42501', message: 'permission denied' } }),
  });
  const res = await run(register, {
    body: { username: 'player_two', email: uniqueEmail(), password: 'secret123' },
  });
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.user.username, '');
});

test('register: email confirmation projects return no session', async () => {
  fetchMock = mockFetch({
    'POST /auth/v1/signup': () => ({ status: 200, body: { id: USER_ID, email: 'a@b.co' } }),
  });
  const res = await run(register, {
    body: { username: 'player_three', email: uniqueEmail(), password: 'secret123' },
  });
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.authenticated, false);
  assert.equal(res.body.requireEmailVerification, true);
  assert.equal(cookiesOf(res).length, 0);
});

test('register: duplicate username maps to 409 USERNAME_TAKEN', async () => {
  fetchMock = mockFetch({
    'POST /auth/v1/signup': () => ({
      status: 500,
      body: {
        code: '23505',
        message: 'duplicate key value violates unique constraint "profiles_username_unique"',
      },
    }),
  });
  const res = await run(register, {
    body: { username: 'taken_name', email: uniqueEmail(), password: 'secret123' },
  });
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.code, 'USERNAME_TAKEN');
});

test('register: other database errors are not reported as username conflicts', async () => {
  fetchMock = mockFetch({
    'POST /auth/v1/signup': () => ({
      status: 500,
      body: { code: '23505', message: 'duplicate key value violates unique constraint "profiles_pkey"' },
    }),
  });
  const res = await run(register, {
    body: { username: 'some_name', email: uniqueEmail(), password: 'secret123' },
  });
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.code, 'UPSTREAM_UNAVAILABLE');
});

test('register: existing email gets a neutral 409', async () => {
  fetchMock = mockFetch({
    'POST /auth/v1/signup': () => ({ status: 422, body: { error_code: 'user_already_exists', msg: 'User already registered' } }),
  });
  const res = await run(register, {
    body: { username: 'another', email: uniqueEmail(), password: 'secret123' },
  });
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.code, 'EMAIL_UNAVAILABLE');
  assert.ok(!JSON.stringify(res.body).includes('User already registered'), 'raw upstream text is not exposed');
});

test('register: validates input before calling Supabase', async () => {
  fetchMock = mockFetch({});
  const cases = [
    [{ username: 'ab', email: 'a@b.co', password: 'secret123' }, 'INVALID_USERNAME'],
    [{ username: '<script>', email: 'a@b.co', password: 'secret123' }, 'INVALID_USERNAME'],
    [{ username: 'x'.repeat(31), email: 'a@b.co', password: 'secret123' }, 'INVALID_USERNAME'],
    [{ username: 'valid_name', email: 'not-an-email', password: 'secret123' }, 'INVALID_EMAIL'],
    [{ username: 'valid_name', email: 'a<b@c.co', password: 'secret123' }, 'INVALID_EMAIL'],
    [{ username: 'valid_name', email: 'a@b.co', password: '123' }, 'WEAK_PASSWORD'],
    [{ username: 'valid_name', email: 'a@b.co', password: 'x'.repeat(73) }, 'PASSWORD_TOO_LONG'],
    [{ username: 'valid_name', email: 'a@b.co' }, 'MISSING_FIELDS'],
    [{ username: 123, email: 'a@b.co', password: 'secret123' }, 'MISSING_FIELDS'],
  ];
  for (const [body, code] of cases) {
    const res = await run(register, { body });
    assert.equal(res.statusCode, 400, JSON.stringify(body));
    assert.equal(res.body.code, code, JSON.stringify(body));
  }
  assert.equal(fetchMock.calls.length, 0);
});

test('register: rejects cross-site requests and wrong content type', async () => {
  fetchMock = mockFetch({});
  const body = { username: 'valid_name', email: 'a@b.co', password: 'secret123' };

  const cross = await run(register, {
    body,
    headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
  });
  assert.equal(cross.statusCode, 403);

  const form = await run(register, { body, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(form.statusCode, 415);

  const get = await run(register, { method: 'GET' });
  assert.equal(get.statusCode, 405);
  assert.equal(get.getHeader('allow'), 'POST');

  assert.equal(fetchMock.calls.length, 0);
});

test('register: per-IP rate limit', async () => {
  fetchMock = mockFetch({
    'POST /auth/v1/signup': () => ({ status: 422, body: { error_code: 'user_already_exists' } }),
  });
  const statuses = [];
  for (let i = 0; i < 6; i++) {
    const res = await run(register, {
      ip: '203.0.113.7',
      body: { username: `name_${i}`, email: uniqueEmail(), password: 'secret123' },
    });
    statuses.push(res.statusCode);
  }
  assert.deepEqual(statuses.slice(0, 5), [409, 409, 409, 409, 409]);
  assert.equal(statuses[5], 429);
});

// ---------- login ----------

test('login: success sets cookies and returns only public fields', async () => {
  fetchMock = mockFetch({
    'POST /auth/v1/token': () => ({ status: 200, body: tokenResponse() }),
    'GET /rest/v1/profiles': profileRoute,
  });
  const res = await run(login, { body: { email: 'User@Example.com', password: 'secret123' } });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(Object.keys(res.body.user).sort(), ['createdAt', 'displayName', 'email', 'id', 'isAdmin', 'username']);
  assert.equal(res.body.user.username, 'player_one');
  assert.ok(bodyHasNoTokens(res));
  assert.equal(fetchMock.calls[0].url.searchParams.get('grant_type'), 'password');
  assert.equal(fetchMock.calls[0].body.email, 'user@example.com');
  assert.ok(cookiesOf(res).some((c) => c.startsWith(`supabase_access_token=${NEW_ACCESS}`)));
});

test('login: wrong password is generic and locks the account after 5 failures', async () => {
  fetchMock = mockFetch({
    'POST /auth/v1/token': () => ({ status: 400, body: { error_code: 'invalid_credentials', msg: 'Invalid login credentials' } }),
  });
  const email = uniqueEmail();
  const statuses = [];
  for (let i = 0; i < 6; i++) {
    const res = await run(login, { body: { email, password: 'wrong-pass' } });
    statuses.push(res.statusCode);
    if (res.statusCode === 401) assert.equal(res.body.code, 'INVALID_CREDENTIALS');
  }
  assert.deepEqual(statuses, [401, 401, 401, 401, 401, 429]);
  assert.equal(fetchMock.calls.length, 5, 'locked account does not reach Supabase');
});

test('login: upstream outage returns 503, not 401', async () => {
  fetchMock = mockFetch({ 'POST /auth/v1/token': () => ({ status: 502, body: {} }) });
  const res = await run(login, { body: { email: uniqueEmail(), password: 'secret123' } });
  assert.equal(res.statusCode, 503);
});

test('login: unconfirmed email has its own message', async () => {
  fetchMock = mockFetch({
    'POST /auth/v1/token': () => ({ status: 400, body: { error_code: 'email_not_confirmed' } }),
  });
  const res = await run(login, { body: { email: uniqueEmail(), password: 'secret123' } });
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, 'EMAIL_NOT_CONFIRMED');
});

test('login: missing fields and cross-site requests', async () => {
  fetchMock = mockFetch({});
  const missing = await run(login, { body: { email: 'a@b.co' } });
  assert.equal(missing.statusCode, 400);
  const cross = await run(login, {
    body: { email: 'a@b.co', password: 'x' },
    headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
  });
  assert.equal(cross.statusCode, 403);
  assert.equal(fetchMock.calls.length, 0);
});

// ---------- session ----------

test('session GET: no cookies means anonymous (200, not an error)', async () => {
  fetchMock = mockFetch({});
  const res = await run(session, { method: 'GET' });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.authenticated, false);
  assert.equal(fetchMock.calls.length, 0);
});

test('session GET: valid access token restores the user with profile', async () => {
  fetchMock = mockFetch({
    'GET /auth/v1/user': () => ({ status: 200, body: { id: USER_ID, email: 'user@example.com' } }),
    'GET /rest/v1/profiles': profileRoute,
  });
  const res = await run(session, { method: 'GET', cookie: sessionCookie });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.authenticated, true);
  assert.equal(res.body.user.username, 'player_one');
  assert.equal(cookiesOf(res).length, 0, 'valid session does not rewrite cookies');
  assert.equal(fetchMock.calls[0].headers.Authorization, `Bearer ${ACCESS}`);
});

test('session GET: expired access token is refreshed', async () => {
  fetchMock = mockFetch({
    'GET /auth/v1/user': () => ({ status: 401, body: { msg: 'expired' } }),
    'POST /auth/v1/token': () => ({ status: 200, body: tokenResponse() }),
    'GET /rest/v1/profiles': profileRoute,
  });
  const res = await run(session, { method: 'GET', cookie: sessionCookie });
  assert.equal(res.statusCode, 200);
  assert.ok(bodyHasNoTokens(res));
  const cookies = cookiesOf(res);
  assert.ok(cookies.some((c) => c.startsWith(`supabase_access_token=${NEW_ACCESS}`)));
  assert.ok(cookies.some((c) => c.startsWith(`supabase_refresh_token=${NEW_REFRESH}`)));
  const refreshCall = fetchMock.calls.find((c) => c.method === 'POST');
  assert.equal(refreshCall.body.refresh_token, REFRESH);
});

test('session GET: only a refresh cookie (access expired in browser) still restores', async () => {
  fetchMock = mockFetch({
    'POST /auth/v1/token': () => ({ status: 200, body: tokenResponse() }),
    'GET /rest/v1/profiles': profileRoute,
  });
  const res = await run(session, { method: 'GET', cookie: `supabase_refresh_token=${REFRESH}` });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.authenticated, true);
});

test('session GET: revoked refresh token clears cookies', async () => {
  fetchMock = mockFetch({
    'GET /auth/v1/user': () => ({ status: 401, body: {} }),
    'POST /auth/v1/token': () => ({ status: 400, body: { error_code: 'refresh_token_already_used' } }),
  });
  const res = await run(session, { method: 'GET', cookie: sessionCookie });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.authenticated, false);
  const cookies = cookiesOf(res);
  assert.equal(cookies.length, 4);
  cookies.forEach((c) => assert.match(c, /Max-Age=0/));
});

test('session GET: Supabase outage keeps cookies and returns 503', async () => {
  fetchMock = mockFetch({ 'GET /auth/v1/user': () => ({ status: 503, body: {} }) });
  const res = await run(session, { method: 'GET', cookie: sessionCookie });
  assert.equal(res.statusCode, 503);
  assert.equal(cookiesOf(res).length, 0, 'a temporary outage must not log users out');
});

test('session POST refresh: rotates tokens', async () => {
  fetchMock = mockFetch({
    'POST /auth/v1/token': () => ({ status: 200, body: tokenResponse() }),
    'GET /rest/v1/profiles': profileRoute,
  });
  const res = await run(session, { body: { action: 'refresh' }, cookie: sessionCookie });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.refreshed, true);
  assert.ok(bodyHasNoTokens(res));
  assert.ok(cookiesOf(res).some((c) => c.startsWith(`supabase_refresh_token=${NEW_REFRESH}`)));
});

test('session POST: unknown action and cross-site requests', async () => {
  fetchMock = mockFetch({});
  const unknown = await run(session, { body: { action: 'login' }, cookie: sessionCookie });
  assert.equal(unknown.statusCode, 400);
  const cross = await run(session, {
    body: { action: 'logout' },
    cookie: sessionCookie,
    headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
  });
  assert.equal(cross.statusCode, 403);
  assert.equal(fetchMock.calls.length, 0);
});

// ---------- logout ----------

test('logout: revokes the session at Supabase and clears every cookie', async () => {
  fetchMock = mockFetch({ 'POST /auth/v1/logout': () => ({ status: 204 }) });
  const res = await run(logout, { body: {}, cookie: sessionCookie });
  assert.equal(res.statusCode, 200);
  const call = fetchMock.calls[0];
  assert.equal(call.url.searchParams.get('scope'), 'local');
  assert.equal(call.headers.Authorization, `Bearer ${ACCESS}`);
  const cookies = cookiesOf(res);
  assert.equal(cookies.length, 4);
  cookies.forEach((c) => assert.match(c, /Max-Age=0/));
});

test('logout: with only a refresh cookie it refreshes once, then revokes', async () => {
  fetchMock = mockFetch({
    'POST /auth/v1/token': () => ({ status: 200, body: tokenResponse() }),
    'POST /auth/v1/logout': () => ({ status: 204 }),
  });
  const res = await run(logout, { body: {}, cookie: `supabase_refresh_token=${REFRESH}` });
  assert.equal(res.statusCode, 200);
  const logoutCall = fetchMock.calls.find((c) => c.url.pathname === '/auth/v1/logout');
  assert.equal(logoutCall.headers.Authorization, `Bearer ${NEW_ACCESS}`);
});

test('logout: Supabase failure still clears local cookies', async () => {
  fetchMock = mockFetch({
    'POST /auth/v1/logout': () => {
      throw new Error('network down');
    },
  });
  const res = await run(logout, { body: {}, cookie: sessionCookie });
  assert.equal(res.statusCode, 200);
  assert.equal(cookiesOf(res).length, 4);
});

test('logout: cross-site logout is refused', async () => {
  fetchMock = mockFetch({});
  const res = await run(logout, {
    body: {},
    cookie: sessionCookie,
    headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
  });
  assert.equal(res.statusCode, 403);
  assert.equal(fetchMock.calls.length, 0);
});
