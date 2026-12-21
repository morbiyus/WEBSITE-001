import { test, afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { run, mockFetch, USER_ID } from './helpers.mjs';

import uc from '../api/uc.js';
import admin from '../api/admin.js';
import { ucOrderMail } from '../api/_lib/mail.js';
import { resetRateLimits } from '../api/_lib/rate-limit.js';

let fetchMock = null;
beforeEach(() => {
  resetRateLimits();
  delete process.env.RESEND_API_KEY;
  delete process.env.ORDER_NOTIFY_EMAIL;
});
afterEach(() => {
  if (fetchMock) fetchMock.restore();
  fetchMock = null;
});

const payload = Buffer.from(JSON.stringify({ sub: USER_ID, role: 'authenticated' })).toString('base64url');
const cookie = `supabase_access_token=eyJhbGciOiJIUzI1NiJ9.${payload}.c2lnbmF0dXJl`;

const ORDER_ID = '33333333-3333-4333-8333-333333333333';
const KEY = 'k'.repeat(32);
const ORDER_JSON = {
  id: ORDER_ID, order_no: 5001, status: 'pending',
  items: [{ uc: 60, qty: 2, price: 2.41 }, { uc: 325, qty: 1, price: 11.53 }],
  total_uc: 445, total: 16.35, currency: 'AZN', pubg_id: '5123456789', admin_note: null,
  cancel_until: '2026-12-10T12:00:15Z', created_at: '2026-12-10T12:00:00Z', server_now: '2026-12-10T12:00:00Z',
};
const CONTACT = { pubgId: ' 5123456789 ', email: 'Oyuncu@Gmail.com ', phone: '+994 (50) 123-45-67' };

// ---------- packages ----------

test('uc: lists active packages with prices from the database, cached briefly at the edge', async () => {
  fetchMock = mockFetch({
    'GET /rest/v1/uc_packages': () => ({ status: 200, body: [{ uc: 60, price: '2.41', source_price: '1.85', is_active: true }] }),
  });
  const res = await run(uc, { method: 'GET', url: '/api/uc' });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.packages, [{ uc: 60, price: 2.41 }], 'the source price stays private');
  const call = fetchMock.calls[0];
  assert.equal(call.url.searchParams.get('is_active'), 'eq.true');
  assert.equal(call.headers.Authorization, undefined, 'public data needs no user token');
  assert.match(res.getHeader('cache-control'), /s-maxage=30/);
});

// ---------- checkout ----------

test('uc: create sends only UC amounts and quantities, the contact, and the hash of a fresh key', async () => {
  fetchMock = mockFetch({ 'POST /rest/v1/rpc/uc_create_order': () => ({ status: 200, body: ORDER_JSON }) });
  const res = await run(uc, {
    body: { action: 'create', items: [{ uc: 60, qty: 2, price: 0.01 }, { uc: 325, qty: 1 }], ...CONTACT },
  });
  assert.equal(res.statusCode, 201);
  assert.match(res.body.key, /^[A-Za-z0-9_-]{32}$/);
  assert.equal(res.body.order.orderNo, 5001);
  assert.equal(res.body.order.total, 16.35);
  assert.deepEqual(res.body.order.items[0], { uc: 60, qty: 2, price: 2.41 });

  const sent = fetchMock.calls[0].body;
  assert.deepEqual(sent.p_items, [{ uc: 60, qty: 2 }, { uc: 325, qty: 1 }], 'a price from the browser is dropped');
  assert.equal(sent.p_pubg_id, '5123456789');
  assert.equal(sent.p_email, 'oyuncu@gmail.com');
  assert.equal(sent.p_phone, '+994501234567');
  assert.equal(sent.p_cancel_hash, createHash('sha256').update(res.body.key).digest('hex'));
  assert.ok(!JSON.stringify(sent).includes(res.body.key), 'the database never sees the key itself');
});

test('uc: bad contact or cart never reaches the database', async () => {
  fetchMock = mockFetch({});
  const cases = [
    [{ items: [{ uc: 60, qty: 1 }], ...CONTACT, pubgId: '51234x' }, 'INVALID_PUBG_ID'],
    [{ items: [{ uc: 60, qty: 1 }], ...CONTACT, email: 'oyuncu.gmail.com' }, 'INVALID_EMAIL'],
    [{ items: [{ uc: 60, qty: 1 }], ...CONTACT, phone: '12' }, 'INVALID_PHONE'],
    [{ items: [], ...CONTACT }, 'INVALID_CART'],
    [{ items: [{ uc: 60, qty: 11 }], ...CONTACT }, 'INVALID_CART'],
    [{ items: [{ uc: 60, qty: 1 }, { uc: 60, qty: 2 }], ...CONTACT }, 'INVALID_CART'],
    [{ items: [{ uc: '60', qty: 1 }], ...CONTACT }, 'INVALID_CART'],
  ];
  for (const [body, code] of cases) {
    const res = await run(uc, { body: { action: 'create', ...body } });
    assert.equal(res.statusCode, 400, code);
    assert.equal(res.body.code, code);
  }
  assert.equal(fetchMock.calls.length, 0);
});

test('uc: database refusals become clear messages', async () => {
  let message = 'UC_PACKAGE_UNAVAILABLE';
  fetchMock = mockFetch({ 'POST /rest/v1/rpc/uc_create_order': () => ({ status: 400, body: { code: 'P0001', message } }) });
  const gone = await run(uc, { body: { action: 'create', items: [{ uc: 61, qty: 1 }], ...CONTACT } });
  assert.equal(gone.statusCode, 409);
  assert.equal(gone.body.code, 'UC_PACKAGE_UNAVAILABLE');
  message = 'TOO_MANY_ORDERS';
  const flood = await run(uc, { body: { action: 'create', items: [{ uc: 60, qty: 1 }], ...CONTACT } });
  assert.equal(flood.statusCode, 429);
});

test('uc: create is refused from another site (CSRF) and rate limited per IP', async () => {
  fetchMock = mockFetch({ 'POST /rest/v1/rpc/uc_create_order': () => ({ status: 200, body: ORDER_JSON }) });
  const foreign = await run(uc, {
    body: { action: 'create', items: [{ uc: 60, qty: 1 }], ...CONTACT },
    headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
  });
  assert.equal(foreign.statusCode, 403);

  let last;
  for (let i = 0; i < 11; i += 1) {
    last = await run(uc, { ip: '10.9.9.9', body: { action: 'create', items: [{ uc: 60, qty: 1 }], ...CONTACT } });
  }
  assert.equal(last.statusCode, 429);
});

// ---------- the 15 seconds ----------

test('uc: withdraw passes the hash of the key; after the window it says so', async () => {
  let closed = false;
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/uc_withdraw_order': () => (closed
      ? { status: 400, body: { code: 'P0001', message: 'WITHDRAW_CLOSED' } }
      : { status: 200, body: { ...ORDER_JSON, status: 'withdrawn' } }),
  });
  const ok = await run(uc, { body: { action: 'withdraw', id: ORDER_ID, key: KEY } });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.body.order.status, 'withdrawn');
  assert.deepEqual(fetchMock.calls[0].body, { p_id: ORDER_ID, p_cancel_hash: createHash('sha256').update(KEY).digest('hex') });

  closed = true;
  const late = await run(uc, { body: { action: 'withdraw', id: ORDER_ID, key: KEY } });
  assert.equal(late.statusCode, 409);
  assert.equal(late.body.code, 'WITHDRAW_CLOSED');

  const badKey = await run(uc, { body: { action: 'withdraw', id: ORDER_ID, key: 'short' } });
  assert.equal(badKey.statusCode, 404);
  assert.equal(fetchMock.calls.length, 2, 'a malformed key never reaches the database');
});

test('uc: finalize does nothing too early, and e-mails the seller once the window is over', async () => {
  let claim = null;
  let mailBody = null;
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/uc_claim_notification': () => ({ status: 200, body: claim }),
    'POST /emails': ({ body, headers }) => {
      mailBody = { body, headers };
      return { status: 200, body: { id: 'mail-1' } };
    },
  });

  const early = await run(uc, { body: { action: 'finalize', id: ORDER_ID, key: KEY } });
  assert.deepEqual(early.body, { success: true, notified: false });

  claim = { ...ORDER_JSON, email: 'oyuncu@gmail.com', phone: '+994501234567' };
  const off = await run(uc, { body: { action: 'finalize', id: ORDER_ID, key: KEY } });
  assert.equal(off.body.notified, true);
  assert.equal(off.body.mail, 'off', 'no e-mail settings: the order is in the admin panel only');
  assert.equal(mailBody, null);

  process.env.RESEND_API_KEY = 're_test_key';
  process.env.ORDER_NOTIFY_EMAIL = 'seller@example.com';
  const sent = await run(uc, { body: { action: 'finalize', id: ORDER_ID, key: KEY } });
  assert.equal(sent.body.mail, 'sent');
  assert.deepEqual(mailBody.body.to, ['seller@example.com']);
  assert.equal(mailBody.body.reply_to, 'oyuncu@gmail.com');
  assert.equal(mailBody.headers.Authorization, 'Bearer re_test_key');
  assert.match(mailBody.body.subject, /#5001/);
  for (const part of ['5123456789', 'oyuncu@gmail.com', '+994501234567', '445 UC', '16,35 ₼']) {
    assert.ok(mailBody.body.text.includes(part), `the e-mail shows ${part}`);
  }
  assert.ok(!JSON.stringify(sent.body).includes('oyuncu@gmail.com'), 'the response repeats no contact data');
});

test('uc: e-mail HTML escapes everything', () => {
  const { html } = ucOrderMail({
    orderNo: 1, pubgId: '123456', email: '<b>x</b>@y.az', phone: '+994', items: [{ uc: 60, qty: 1, price: 2.41 }],
    totalUc: 60, total: 2.41, createdAt: '2026-12-10T12:00:00Z',
  });
  assert.ok(!html.includes('<b>x</b>'));
  assert.ok(html.includes('&lt;b&gt;x&lt;/b&gt;'));
});

test('uc: status returns the order for its own key only', async () => {
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/uc_order_status': ({ body }) => (body.p_cancel_hash === createHash('sha256').update(KEY).digest('hex')
      ? { status: 200, body: { ...ORDER_JSON, status: 'confirmed', admin_note: 'Yükləndi' } }
      : { status: 400, body: { code: 'P0001', message: 'ORDER_NOT_FOUND' } }),
  });
  const mine = await run(uc, { body: { action: 'status', id: ORDER_ID, key: KEY } });
  assert.equal(mine.body.order.status, 'confirmed');
  assert.equal(mine.body.order.adminNote, 'Yükləndi');
  const other = await run(uc, { body: { action: 'status', id: ORDER_ID, key: 'z'.repeat(32) } });
  assert.equal(other.statusCode, 404);
});

// ---------- admin ----------

test('admin: UC orders with contact, only for admins', async () => {
  let isAdmin = false;
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/is_admin': () => ({ status: 200, body: isAdmin }),
    'POST /rest/v1/rpc/admin_uc_list_orders': () => ({
      status: 200,
      body: [{ ...ORDER_JSON, email: 'oyuncu@gmail.com', phone: '+994501234567', status_changed_at: ORDER_JSON.created_at }],
    }),
  });
  const denied = await run(admin, { method: 'GET', url: '/api/admin?view=uc-orders', cookie });
  assert.equal(denied.statusCode, 403);
  isAdmin = true;
  const res = await run(admin, { method: 'GET', url: '/api/admin?view=uc-orders&status=pending', cookie });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.orders[0].phone, '+994501234567');
  assert.equal(res.body.orders[0].pubgId, '5123456789');
  assert.equal(res.body.orders[0].totalUc, 445);
  assert.deepEqual(fetchMock.calls.at(-1).body, { p_status: 'pending' });
});

test('admin: UC status and prices are validated before the database', async () => {
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/is_admin': () => ({ status: 200, body: true }),
    'POST /rest/v1/rpc/admin_uc_set_status': () => ({ status: 200, body: { ...ORDER_JSON, status: 'completed' } }),
    'POST /rest/v1/rpc/admin_uc_save_package': ({ body }) => ({
      status: 200, body: { uc: body.p_uc, price: body.p_price, source_price: body.p_source_price, is_active: body.p_is_active },
    }),
  });
  const done = await run(admin, { body: { action: 'uc-set-status', id: ORDER_ID, status: 'completed', note: 'Yükləndi' }, cookie });
  assert.equal(done.statusCode, 200);
  assert.equal(done.body.order.status, 'completed');
  const bad = await run(admin, { body: { action: 'uc-set-status', id: ORDER_ID, status: 'withdrawn' }, cookie });
  assert.equal(bad.statusCode, 400, 'only the seller statuses can be set');

  const saved = await run(admin, { body: { action: 'uc-save-package', uc: 60, price: '2,50', sourcePrice: '1.90', isActive: true }, cookie });
  assert.equal(saved.statusCode, 200);
  assert.deepEqual(saved.body.package, { uc: 60, price: 2.5, sourcePrice: 1.9, isActive: true });
  for (const price of ['0', '-1', 'abc', '']) {
    const res = await run(admin, { body: { action: 'uc-save-package', uc: 60, price }, cookie });
    assert.equal(res.statusCode, 400, `price ${JSON.stringify(price)} is refused`);
  }
});

// ---------- migration ----------

test('migration 008 keeps UC orders closed to direct API access and gates every function', () => {
  const sql = readFileSync(new URL('../supabase/migrations/008_pubg_uc.sql', import.meta.url), 'utf8');
  assert.match(sql, /revoke all on table public\.uc_orders from anon, authenticated;/);
  assert.ok(!/grant\s+[^;]*on\s+table\s+public\.uc_orders/i.test(sql), 'no table grants on orders');
  assert.ok(!/grant\s+(insert|update|delete|all)[^;]*on\s+table\s+public\.uc_packages/i.test(sql), 'packages are read-only');
  for (const [, name, body] of sql.matchAll(/create or replace function (public\.\w+)\(([\s\S]*?)\$\$;/gi)) {
    assert.match(body, /set search_path = ''/, `${name} pins search_path`);
    if (name.startsWith('public.admin_')) assert.match(body, /if not public\.is_admin\(\) then/, `${name} checks is_admin()`);
  }
  for (const fn of ['admin_uc_list_orders', 'admin_uc_set_status', 'admin_uc_save_package']) {
    assert.ok(!new RegExp(`grant execute on function public\\.${fn}\\([^)]*\\) to anon`).test(sql), `${fn} is not for anon`);
  }
});

test('migration 011 sets every price to Midasbuy plus 20%, and no package is dearer than its parts', () => {
  const sql = readFileSync(new URL('../supabase/migrations/011_uc_prices_midasbuy.sql', import.meta.url), 'utf8');
  assert.match(sql, /price = round\(m\.usd \* 1\.70 \* 1\.20, 2\)/);
  const usd = {};
  for (const [, uc, a, op, b] of sql.matchAll(/\((\d+), (\d+\.\d+)(?: ([*+]) (\d[\d.]*))?\)/g)) {
    usd[uc] = op === '*' ? a * b : Number(a) + Number(b || 0);
  }
  assert.deepEqual(Object.keys(usd).map(Number), [60, 120, 180, 325, 385, 660, 720, 985, 1320, 1800, 3850, 8100]);
  const price = Object.fromEntries(Object.entries(usd).map(([uc, d]) => [uc, Math.round(Math.round(d * 100) * 1.7 * 1.2 + 1e-6) / 100]));
  assert.deepEqual(price, {
    60: 1.82, 120: 3.63, 180: 5.45, 325: 9.16, 385: 10.98, 660: 18.34, 720: 20.16, 985: 27.5, 1320: 36.68, 1800: 45.88, 3850: 91.78, 8100: 183.58,
  });
  const amounts = Object.keys(price).map(Number);
  for (const a of amounts) for (const b of amounts) if (price[a + b]) assert.ok(price[a + b] <= price[a] + price[b] + 1e-9, `${a + b} UC against ${a} + ${b}`);
});

// ---------- Delta Force ----------

const DELTA_JSON = {
  ...ORDER_JSON, order_no: 20001, items: [{ uc: 300, qty: 2, price: 9.54 }], total_uc: 600, total: 19.08, pubg_id: undefined, player_id: '5123456789',
};

test('delta: the same API with game=delta-force uses the Delta Force tables and functions only', async () => {
  fetchMock = mockFetch({
    'GET /rest/v1/delta_packages': () => ({ status: 200, body: [{ uc: 300, price: '9.54', source_price: '7.63', is_active: true }] }),
    'POST /rest/v1/rpc/delta_create_order': () => ({ status: 200, body: DELTA_JSON }),
    'POST /rest/v1/rpc/delta_withdraw_order': () => ({ status: 200, body: { ...DELTA_JSON, status: 'withdrawn' } }),
    'POST /rest/v1/rpc/delta_order_status': () => ({ status: 200, body: DELTA_JSON }),
  });
  const list = await run(uc, { method: 'GET', url: '/api/uc?game=delta-force' });
  assert.deepEqual(list.body.packages, [{ uc: 300, price: 9.54 }]);

  const game = 'delta-force';
  const made = await run(uc, { body: { action: 'create', game, items: [{ uc: 300, qty: 2 }], ...CONTACT } });
  assert.equal(made.statusCode, 201);
  assert.equal(made.body.order.pubgId, '5123456789');
  const sent = fetchMock.calls.at(-1).body;
  assert.equal(sent.p_player_id, '5123456789');
  assert.equal(sent.p_pubg_id, undefined);

  const back = await run(uc, { body: { action: 'withdraw', game, id: ORDER_ID, key: KEY } });
  assert.equal(back.body.order.status, 'withdrawn');
  const status = await run(uc, { body: { action: 'status', game, id: ORDER_ID, key: KEY } });
  assert.equal(status.body.order.orderNo, 20001);

  const badId = await run(uc, { body: { action: 'create', game, items: [{ uc: 300, qty: 1 }], ...CONTACT, pubgId: 'abc' } });
  assert.equal(badId.body.code, 'INVALID_DELTA_ID');
  for (const name of ['free-fire', 'constructor', '', 5]) {
    const res = await run(uc, { body: { action: 'create', game: name, items: [{ uc: 300, qty: 1 }], ...CONTACT } });
    assert.equal(res.statusCode, 400, `game ${JSON.stringify(name)} is refused`);
  }
  assert.ok(fetchMock.calls.every((c) => !/uc_/.test(c.url.pathname)), 'no UC table or function is touched');
});

test('delta: the e-mail names the game, its ID and Delta Coins', async () => {
  let mailBody = null;
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/delta_claim_notification': () => ({ status: 200, body: { ...DELTA_JSON, email: 'oyuncu@gmail.com', phone: '+994501234567' } }),
    'POST /emails': ({ body }) => { mailBody = body; return { status: 200, body: { id: 'mail-1' } }; },
  });
  process.env.RESEND_API_KEY = 're_test_key';
  process.env.ORDER_NOTIFY_EMAIL = 'seller@example.com';
  const res = await run(uc, { body: { action: 'finalize', game: 'delta-force', id: ORDER_ID, key: KEY } });
  assert.equal(res.body.mail, 'sent');
  for (const part of ['Delta Force ID: 5123456789', '300 Delta Coin × 2', 'Cəmi: 600 Delta Coin, 19,08 ₼', 'bolme=delta']) {
    assert.ok(mailBody.text.includes(part), `the e-mail shows ${part}`);
  }
  assert.ok(!/PUBG|\bUC\b/.test(mailBody.subject + mailBody.text + mailBody.html), 'nothing about PUBG Mobile UC');
});

test('admin: Delta Force orders, statuses and prices go to their own functions', async () => {
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/is_admin': () => ({ status: 200, body: true }),
    'POST /rest/v1/rpc/admin_delta_list_orders': () => ({ status: 200, body: [{ ...DELTA_JSON, email: 'oyuncu@gmail.com', phone: '+994501234567' }] }),
    'POST /rest/v1/rpc/admin_delta_set_status': () => ({ status: 200, body: { ...DELTA_JSON, status: 'confirmed' } }),
    'GET /rest/v1/delta_packages': () => ({ status: 200, body: [{ uc: 300, price: '9.54', source_price: '7.63', is_active: false }] }),
    'POST /rest/v1/rpc/admin_delta_save_package': ({ body }) => ({
      status: 200, body: { uc: body.p_uc, price: body.p_price, source_price: body.p_source_price, is_active: body.p_is_active },
    }),
  });
  const orders = await run(admin, { method: 'GET', url: '/api/admin?view=uc-orders&game=delta-force', cookie });
  assert.equal(orders.body.orders[0].pubgId, '5123456789');
  const packages = await run(admin, { method: 'GET', url: '/api/admin?view=uc-packages&game=delta-force', cookie });
  assert.deepEqual(packages.body.packages, [{ uc: 300, price: 9.54, sourcePrice: 7.63, isActive: false }]);
  const set = await run(admin, { body: { action: 'uc-set-status', game: 'delta-force', id: ORDER_ID, status: 'confirmed' }, cookie });
  assert.equal(set.body.order.status, 'confirmed');
  const saved = await run(admin, { body: { action: 'uc-save-package', game: 'delta-force', uc: 300, price: '9.60', isActive: true }, cookie });
  assert.equal(saved.body.package.price, 9.6);
});

test('migration 012 keeps Delta Force orders closed, gates every function and leaves the UC tables alone', () => {
  const sql = readFileSync(new URL('../supabase/migrations/012_delta_force.sql', import.meta.url), 'utf8');
  const code = sql.replace(/--.*$/gm, '');
  assert.ok(!/public\.(admin_)?uc_(?!window_closed\()/.test(code), 'only the shared window helper comes from the UC part');
  assert.match(sql, /revoke all on table public\.delta_orders from anon, authenticated;/);
  assert.ok(!/grant\s+[^;]*on\s+table\s+public\.delta_orders/i.test(sql), 'no table grants on orders');
  assert.ok(!/grant\s+(insert|update|delete|all)[^;]*on\s+table\s+public\.delta_packages/i.test(sql), 'packages are read-only');
  const names = [];
  for (const [, name, body] of sql.matchAll(/create or replace function (public\.\w+)\(([\s\S]*?)\$\$;/gi)) {
    names.push(name);
    assert.match(body, /set search_path = ''/, `${name} pins search_path`);
    if (name.startsWith('public.admin_')) assert.match(body, /if not public\.is_admin\(\) then/, `${name} checks is_admin()`);
    assert.ok(sql.includes(`revoke all on function ${name}(`), `${name} is taken from everyone first`);
  }
  assert.equal(names.length, 8);
  assert.ok(!/grant execute on function public\.admin_\w+\([^)]*\) to anon/.test(sql), 'no admin function is for anon');
});

test('migration 012 sets every price to Midasbuy plus 25%', () => {
  const sql = readFileSync(new URL('../supabase/migrations/012_delta_force.sql', import.meta.url), 'utf8');
  assert.match(sql, /round\(usd \* 1\.70, 2\), round\(usd \* 1\.70 \* 1\.25, 2\)/);
  const price = Object.fromEntries([...sql.matchAll(/\((\d+), (\d+\.\d+)\)/g)].map(([, uc, usd]) => [uc, Math.round(Math.round(usd * 100) * 1.7 * 1.25 + 1e-6) / 100]));
  assert.deepEqual(price, {
    18: 0.62, 30: 1.04, 60: 1.89, 300: 9.54, 420: 13.15, 680: 18.68, 1280: 37.17, 1680: 46.73, 3280: 94.54, 6480: 189.1, 12960: 378.23, 19440: 567.35,
  });
});
