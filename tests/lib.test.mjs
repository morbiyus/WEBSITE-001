import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { makeReq } from './helpers.mjs';

import {
  isValidToken,
  parseCookies,
  sessionCookies,
  clearSessionCookies,
  readSessionTokens,
} from '../api/_lib/cookies.js';
import { normalizeSupabaseUrl, getConfig } from '../api/_lib/supabase.js';
import { consume, hit, assertNotLimited, resetRateLimits, hashKey } from '../api/_lib/rate-limit.js';
import { assertSameOrigin, assertJsonContentType, readJsonBody, getClientIp } from '../api/_lib/http.js';

const A = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.c2ln';
const R = 'refresh-token-123456';

// ---------- cookies ----------

test('isValidToken accepts JWT/refresh shapes and rejects injection', () => {
  assert.equal(isValidToken(A), true);
  assert.equal(isValidToken(R), true);
  assert.equal(isValidToken('short'), false);
  assert.equal(isValidToken('abc;Path=/;HttpOnly'), false);
  assert.equal(isValidToken('abc def ghi jkl'), false);
  assert.equal(isValidToken(undefined), false);
  assert.equal(isValidToken(12345678), false);
});

test('parseCookies keeps the first occurrence (most specific path)', () => {
  const c = parseCookies('a=1; supabase_access_token=first; supabase_access_token=second; b=%41');
  assert.equal(c.supabase_access_token, 'first');
  assert.equal(c.a, '1');
  assert.equal(c.b, 'A');
  assert.deepEqual(parseCookies(''), {});
  assert.deepEqual(parseCookies(undefined), {});
});

test('sessionCookies sets secure attributes, narrow paths and clears legacy copies', () => {
  const cookies = sessionCookies({ access_token: A, refresh_token: R, expires_in: 3600 });
  const access = cookies.find((c) => c.startsWith(`supabase_access_token=${A}`));
  const refresh = cookies.find((c) => c.startsWith(`supabase_refresh_token=${R}`));
  assert.ok(access && refresh);
  for (const c of [access, refresh]) {
    assert.match(c, /HttpOnly/);
    assert.match(c, /Secure/);
    assert.match(c, /SameSite=Strict/);
  }
  assert.match(access, /Path=\/api;/);
  assert.match(access, /Max-Age=3600/);
  assert.match(refresh, /Path=\/api\/auth;/);
  assert.match(refresh, /Max-Age=2592000/);
  const legacy = cookies.filter((c) => /Path=\/;/.test(c));
  assert.equal(legacy.length, 2);
  legacy.forEach((c) => assert.match(c, /Max-Age=0/));
});

test('sessionCookies caps and defaults the access cookie lifetime', () => {
  const huge = sessionCookies({ access_token: A, refresh_token: R, expires_in: 10 ** 9 });
  assert.match(huge[0], /Max-Age=86400/);
  const missing = sessionCookies({ access_token: A, refresh_token: R });
  assert.match(missing[0], /Max-Age=3600/);
});

test('sessionCookies refuses malformed tokens', () => {
  assert.throws(() => sessionCookies({ access_token: 'x;Domain=evil', refresh_token: R }));
  assert.throws(() => sessionCookies(null));
});

test('clearSessionCookies expires current and legacy cookies', () => {
  const cookies = clearSessionCookies();
  assert.equal(cookies.length, 4);
  cookies.forEach((c) => {
    assert.match(c, /Max-Age=0/);
    assert.match(c, /Expires=Thu, 01 Jan 1970/);
  });
});

test('readSessionTokens ignores invalid values', () => {
  const req = { headers: { cookie: `supabase_access_token=bad;x; supabase_refresh_token=${R}` } };
  const t = readSessionTokens(req);
  assert.equal(t.accessToken, null);
  assert.equal(t.refreshToken, R);
  assert.equal(t.hadCookies, true);
});

// ---------- supabase config ----------

test('normalizeSupabaseUrl reduces API suffixes and rejects unsafe URLs', () => {
  assert.equal(normalizeSupabaseUrl('https://abc.supabase.co'), 'https://abc.supabase.co');
  assert.equal(normalizeSupabaseUrl('https://abc.supabase.co/'), 'https://abc.supabase.co');
  assert.equal(normalizeSupabaseUrl('https://abc.supabase.co/rest/v1/'), 'https://abc.supabase.co');
  assert.equal(normalizeSupabaseUrl('https://abc.supabase.co/auth/v1'), 'https://abc.supabase.co');
  assert.equal(normalizeSupabaseUrl('  https://abc.supabase.co  '), 'https://abc.supabase.co');
  assert.equal(normalizeSupabaseUrl('http://abc.supabase.co'), '');
  assert.equal(normalizeSupabaseUrl('http://127.0.0.1:54321'), 'http://127.0.0.1:54321');
  assert.equal(normalizeSupabaseUrl('https://abc.supabase.co/other'), '');
  assert.equal(normalizeSupabaseUrl('not a url'), '');
  assert.equal(normalizeSupabaseUrl(''), '');
});

test('getConfig reads environment variables', () => {
  const config = getConfig();
  assert.equal(config.url, 'https://testproject.supabase.co');
  assert.equal(config.anonKey, 'anon-test-key');
});

// ---------- rate limit ----------

test('consume allows up to the limit, then throws 429 with Retry-After', () => {
  resetRateLimits();
  const now = 1_000_000;
  for (let i = 0; i < 3; i++) consume('k', 3, 60_000, now);
  assert.throws(
    () => consume('k', 3, 60_000, now),
    (err) => err.status === 429 && err.code === 'RATE_LIMITED' && err.headers['Retry-After'] === '60'
  );
  // Window passes: allowed again.
  consume('k', 3, 60_000, now + 60_001);
});

test('assertNotLimited does not count; hit does', () => {
  resetRateLimits();
  assertNotLimited('e', 1);
  hit('e', 1000);
  assert.throws(() => assertNotLimited('e', 1));
});

test('hashKey hides personal data', () => {
  const h = hashKey('user@example.com');
  assert.equal(h.length, 32);
  assert.ok(!h.includes('user'));
});

// ---------- http ----------

function fakeReq(headers) {
  return { headers };
}

test('assertSameOrigin accepts the site itself', () => {
  assertSameOrigin(fakeReq({ host: 'vazedgame.vercel.app', origin: 'https://vazedgame.vercel.app' }));
  assertSameOrigin(fakeReq({ host: 'x', 'sec-fetch-site': 'same-origin' }));
  assertSameOrigin(fakeReq({ host: 'localhost:3000', origin: 'http://localhost:3000' }));
});

test('assertSameOrigin rejects cross-site and anonymous requests', () => {
  const reject = (headers) =>
    assert.throws(() => assertSameOrigin(fakeReq(headers)), (e) => e.status === 403);
  reject({ host: 'vazedgame.vercel.app', origin: 'https://evil.example' });
  reject({ host: 'vazedgame.vercel.app', origin: 'http://vazedgame.vercel.app' });
  reject({ host: 'vazedgame.vercel.app', 'sec-fetch-site': 'cross-site', origin: 'https://vazedgame.vercel.app' });
  reject({ host: 'vazedgame.vercel.app' });
  reject({ host: 'vazedgame.vercel.app', origin: 'null' });
});

test('assertJsonContentType requires application/json', () => {
  assertJsonContentType(fakeReq({ 'content-type': 'application/json; charset=utf-8' }));
  assert.throws(() => assertJsonContentType(fakeReq({ 'content-type': 'text/plain' })), (e) => e.status === 415);
  assert.throws(() => assertJsonContentType(fakeReq({})), (e) => e.status === 415);
});

test('readJsonBody parses objects and rejects bad input', async () => {
  assert.deepEqual(await readJsonBody(makeReq({ body: { a: 1 } })), { a: 1 });
  assert.deepEqual(await readJsonBody(makeReq({ body: '' })), {});
  await assert.rejects(readJsonBody(makeReq({ body: '{bad' })), (e) => e.status === 400);
  await assert.rejects(readJsonBody(makeReq({ body: '[1,2]' })), (e) => e.status === 400);
  await assert.rejects(readJsonBody(makeReq({ body: 'x'.repeat(9000) })), (e) => e.status === 413);
});

test('getClientIp prefers platform headers', () => {
  assert.equal(getClientIp({ headers: { 'x-real-ip': '1.2.3.4' } }), '1.2.3.4');
  assert.equal(getClientIp({ headers: { 'x-forwarded-for': '5.6.7.8, 9.9.9.9' } }), '5.6.7.8');
  assert.equal(getClientIp({ headers: {}, socket: { remoteAddress: '::1' } }), '::1');
});
