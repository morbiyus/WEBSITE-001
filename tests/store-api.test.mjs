import { test, afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { run, mockFetch, ACCESS, USER_ID } from './helpers.mjs';

import catalog from '../api/catalog.js';
import orders from '../api/orders.js';
import profile from '../api/profile.js';
import admin from '../api/admin.js';
import { resetRateLimits } from '../api/_lib/rate-limit.js';

let fetchMock = null;
beforeEach(() => resetRateLimits());
afterEach(() => {
  if (fetchMock) fetchMock.restore();
  fetchMock = null;
});

// A JWT-shaped token whose payload carries sub = USER_ID (signature not checked here;
// PostgREST verifies it in production).
const payload = Buffer.from(JSON.stringify({ sub: USER_ID, role: 'authenticated' })).toString('base64url');
const USER_TOKEN = `eyJhbGciOiJIUzI1NiJ9.${payload}.c2lnbmF0dXJl`;
const cookie = `supabase_access_token=${USER_TOKEN}`;

const PRODUCT_ROW = {
  id: '11111111-1111-4111-8111-111111111111', slug: 'polad-seher', title: 'Polad Şəhər', summary: 's', description: 'd',
  kind: 'digital', platform: 'PC (Steam)', region: 'Qlobal', price: '49.90', currency: 'AZN',
  availability: 'available', cover_url: '/img/demo/demo-polad-seher.svg', is_published: true, sort_order: 100, updated_at: '2026-12-03T00:00:00Z',
};
const ORDER_ROW = {
  id: '22222222-2222-4222-8222-222222222222', order_no: 1001, status: 'pending', product_slug: 'polad-seher',
  product_title: 'Polad Şəhər', product_platform: 'PC (Steam)', product_region: 'Qlobal', product_cover_url: null,
  unit_price: '49.90', currency: 'AZN', customer_note: 'qeyd', admin_note: null,
  created_at: '2026-12-03T10:00:00Z', status_changed_at: '2026-12-03T10:00:00Z',
};

// ---------- catalog ----------

test('catalog: lists published products with the anon key only, cached at the edge', async () => {
  fetchMock = mockFetch({ 'GET /rest/v1/products': () => ({ status: 200, body: [PRODUCT_ROW] }) });
  const res = await run(catalog, { method: 'GET', url: '/api/catalog' });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.products.length, 1);
  assert.deepEqual(res.body.products[0], {
    id: PRODUCT_ROW.id, slug: 'polad-seher', title: 'Polad Şəhər', summary: 's', description: 'd', kind: 'digital',
    platform: 'PC (Steam)', region: 'Qlobal', price: 49.9, currency: 'AZN', availability: 'available',
    coverUrl: '/img/demo/demo-polad-seher.svg',
  });
  const call = fetchMock.calls[0];
  assert.equal(call.url.searchParams.get('is_published'), 'eq.true');
  assert.equal(call.headers.Authorization, undefined, 'no user token for public data');
  assert.match(res.getHeader('cache-control'), /s-maxage=60/);
});

test('catalog: single product by slug, 404 for unknown or malformed slugs', async () => {
  fetchMock = mockFetch({
    'GET /rest/v1/products': ({ url }) => ({ status: 200, body: url.searchParams.get('slug') === 'eq.polad-seher' ? [PRODUCT_ROW] : [] }),
  });
  const ok = await run(catalog, { method: 'GET', url: '/api/catalog?slug=polad-seher' });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.body.product.slug, 'polad-seher');
  const missing = await run(catalog, { method: 'GET', url: '/api/catalog?slug=nope' });
  assert.equal(missing.statusCode, 404);
  assert.equal(missing.getHeader('cache-control'), 'no-store');
  const bad = await run(catalog, { method: 'GET', url: '/api/catalog?slug=..%2Fadmins' });
  assert.equal(bad.statusCode, 404);
  assert.equal(fetchMock.calls.length, 2, 'malformed slug never reaches the database');
});

test('catalog: GET and HEAD only; upstream outage → 503', async () => {
  fetchMock = mockFetch({ 'GET /rest/v1/products': () => ({ status: 500, body: {} }) });
  assert.equal((await run(catalog, { method: 'POST', body: {} })).statusCode, 405);
  assert.equal((await run(catalog, { method: 'HEAD', url: '/api/catalog' })).statusCode, 503);
  assert.equal((await run(catalog, { method: 'GET', url: '/api/catalog' })).statusCode, 503);
});

// ---------- orders ----------

test('orders: no access cookie → 401 SESSION_EXPIRED (browser then refreshes)', async () => {
  fetchMock = mockFetch({});
  const res = await run(orders, { method: 'GET', url: '/api/orders' });
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.code, 'SESSION_EXPIRED');
});

test('orders: list uses the user token and filters to the caller', async () => {
  fetchMock = mockFetch({ 'GET /rest/v1/orders': () => ({ status: 200, body: [ORDER_ROW] }) });
  const res = await run(orders, { method: 'GET', url: '/api/orders', cookie });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.orders[0].orderNo, 1001);
  assert.equal(res.body.orders[0].unitPrice, 49.9);
  const call = fetchMock.calls[0];
  assert.equal(call.headers.Authorization, `Bearer ${USER_TOKEN}`);
  assert.equal(call.url.searchParams.get('user_id'), `eq.${USER_ID}`);
});

test('orders: single order by id; malformed id → 404 without a query', async () => {
  fetchMock = mockFetch({ 'GET /rest/v1/orders': () => ({ status: 200, body: [ORDER_ROW] }) });
  const res = await run(orders, { method: 'GET', url: `/api/orders?id=${ORDER_ROW.id}`, cookie });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.order.id, ORDER_ROW.id);
  const bad = await run(orders, { method: 'GET', url: '/api/orders?id=1%20or%201=1', cookie });
  assert.equal(bad.statusCode, 404);
  assert.equal(fetchMock.calls.length, 1);
});

test('orders: create sends only slug and note; the price comes from the database', async () => {
  fetchMock = mockFetch({ 'POST /rest/v1/rpc/create_order': () => ({ status: 200, body: ORDER_ROW }) });
  const res = await run(orders, { body: { action: 'create', slug: 'polad-seher', note: '  qeyd ', price: 0.01, user_id: 'x' }, cookie });
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.order.orderNo, 1001);
  assert.deepEqual(fetchMock.calls[0].body, { p_slug: 'polad-seher', p_note: 'qeyd' });
  assert.equal(fetchMock.calls[0].headers.Authorization, `Bearer ${USER_TOKEN}`);
});

test('orders: database errors map to clear messages', async () => {
  const cases = [
    ['PRODUCT_UNAVAILABLE', 409], ['TOO_MANY_PENDING', 409], ['PRODUCT_NOT_FOUND', 404], ['ORDER_NOT_CANCELLABLE', 409],
  ];
  for (const [code, status] of cases) {
    fetchMock = mockFetch({ 'POST /rest/v1/rpc/create_order': () => ({ status: 400, body: { code: 'P0001', message: code } }) });
    const res = await run(orders, { body: { action: 'create', slug: 'polad-seher' }, cookie });
    assert.equal(res.statusCode, status, code);
    assert.equal(res.body.code, code);
    assert.ok(res.body.error && !res.body.error.includes('P0001'));
    fetchMock.restore();
  }
  fetchMock = mockFetch({ 'POST /rest/v1/rpc/create_order': () => ({ status: 401, body: { code: 'PGRST301', message: 'JWT expired' } }) });
  const expired = await run(orders, { body: { action: 'create', slug: 'polad-seher' }, cookie });
  assert.equal(expired.statusCode, 401);
  assert.equal(expired.body.code, 'SESSION_EXPIRED');
});

test('orders: validation and CSRF before any database call', async () => {
  fetchMock = mockFetch({});
  const longNote = await run(orders, { body: { action: 'create', slug: 'polad-seher', note: 'x'.repeat(501) }, cookie });
  assert.equal(longNote.statusCode, 400);
  const badSlug = await run(orders, { body: { action: 'create', slug: 'DROP TABLE' }, cookie });
  assert.equal(badSlug.statusCode, 404);
  const badId = await run(orders, { body: { action: 'cancel', id: 'nope' }, cookie });
  assert.equal(badId.statusCode, 404);
  const unknown = await run(orders, { body: { action: 'refund' }, cookie });
  assert.equal(unknown.statusCode, 400);
  const cross = await run(orders, {
    body: { action: 'create', slug: 'polad-seher' }, cookie,
    headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
  });
  assert.equal(cross.statusCode, 403);
  assert.equal(fetchMock.calls.length, 0);
});

test('orders: cancel', async () => {
  fetchMock = mockFetch({ 'POST /rest/v1/rpc/cancel_order': () => ({ status: 200, body: { ...ORDER_ROW, status: 'cancelled' } }) });
  const res = await run(orders, { body: { action: 'cancel', id: ORDER_ROW.id }, cookie });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.order.status, 'cancelled');
  assert.deepEqual(fetchMock.calls[0].body, { p_id: ORDER_ROW.id });
});

test('orders: per-IP limit on creating orders', async () => {
  fetchMock = mockFetch({ 'POST /rest/v1/rpc/create_order': () => ({ status: 200, body: ORDER_ROW }) });
  const statuses = [];
  for (let i = 0; i < 21; i++) {
    statuses.push((await run(orders, { body: { action: 'create', slug: 'polad-seher' }, cookie, ip: '198.51.100.9' })).statusCode);
  }
  assert.equal(statuses.filter((s) => s === 201).length, 20);
  assert.equal(statuses[20], 429);
});

// ---------- profile ----------

test('profile: updates username and display name via the database function', async () => {
  fetchMock = mockFetch({ 'POST /rest/v1/rpc/update_my_profile': () => ({ status: 200, body: { username: 'Qartal_1', display_name: 'Qartal' } }) });
  const res = await run(profile, { body: { username: ' Qartal_1 ', displayName: ' Qartal ' }, cookie });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.profile, { username: 'Qartal_1', displayName: 'Qartal' });
  assert.deepEqual(fetchMock.calls[0].body, { p_username: 'Qartal_1', p_display_name: 'Qartal' });
});

test('profile: taken name → 409 USERNAME_TAKEN; invalid input rejected early', async () => {
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/update_my_profile': () => ({ status: 409, body: { code: '23505', message: 'duplicate key value violates unique constraint "profiles_username_unique"' } }),
  });
  const taken = await run(profile, { body: { username: 'taken_one' }, cookie });
  assert.equal(taken.statusCode, 409);
  assert.equal(taken.body.code, 'USERNAME_TAKEN');
  const calls = fetchMock.calls.length;
  assert.equal((await run(profile, { body: { username: 'a b' }, cookie })).body.code, 'INVALID_USERNAME');
  assert.equal((await run(profile, { body: { username: 'valid_one', displayName: 'x'.repeat(61) }, cookie })).body.code, 'INVALID_DISPLAY_NAME');
  assert.equal((await run(profile, { body: { username: 'valid_one' } })).statusCode, 401);
  assert.equal(fetchMock.calls.length, calls);
});

// ---------- admin ----------

test('admin: non-admins get 403 before any data is read', async () => {
  fetchMock = mockFetch({ 'POST /rest/v1/rpc/is_admin': () => ({ status: 200, body: false }) });
  const res = await run(admin, { method: 'GET', url: '/api/admin?view=orders', cookie });
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, 'FORBIDDEN');
  assert.equal(fetchMock.calls.length, 1);
});

test('admin: lists orders with customer contact and filters by status', async () => {
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/is_admin': () => ({ status: 200, body: true }),
    'POST /rest/v1/rpc/admin_list_orders': () => ({ status: 200, body: [{ ...ORDER_ROW, customer_email: 'a@b.co', customer_username: 'player' }] }),
  });
  const res = await run(admin, { method: 'GET', url: '/api/admin?view=orders&status=pending', cookie });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.orders[0].customerEmail, 'a@b.co');
  assert.deepEqual(fetchMock.calls[1].body, { p_status: 'pending' });
  const bad = await run(admin, { method: 'GET', url: '/api/admin?view=orders&status=paid', cookie });
  assert.equal(bad.statusCode, 400);
});

test('admin: set status passes only id, status and note', async () => {
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/is_admin': () => ({ status: 200, body: true }),
    'POST /rest/v1/rpc/admin_set_order_status': () => ({ status: 200, body: { ...ORDER_ROW, status: 'confirmed', admin_note: 'Ödəniş linki göndərildi' } }),
  });
  const res = await run(admin, { body: { action: 'set-status', id: ORDER_ROW.id, status: 'confirmed', note: 'Ödəniş linki göndərildi' }, cookie });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.order.status, 'confirmed');
  assert.deepEqual(fetchMock.calls[1].body, { p_id: ORDER_ROW.id, p_status: 'confirmed', p_admin_note: 'Ödəniş linki göndərildi' });
});

test('admin: product validation (slug, price, cover URL) before the database', async () => {
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/is_admin': () => ({ status: 200, body: true }),
    'POST /rest/v1/rpc/admin_save_product': ({ body }) => ({ status: 200, body: { ...PRODUCT_ROW, ...body.p, id: PRODUCT_ROW.id } }),
  });
  const good = {
    slug: 'yeni-oyun', title: 'Yeni oyun', platform: 'PC', region: 'Qlobal', price: '19,5'.replace(',', '.'),
    availability: 'preorder', kind: 'digital', coverUrl: 'https://example.com/c.jpg', isPublished: true,
  };
  const ok = await run(admin, { body: { action: 'save-product', product: good }, cookie });
  assert.equal(ok.statusCode, 200);
  const sent = fetchMock.calls[1].body.p;
  assert.equal(sent.price, 19.5);
  assert.equal(sent.is_published, true);
  assert.equal(sent.id, null);

  const bads = [
    { ...good, slug: 'Yeni Oyun' },
    { ...good, price: '-1' },
    { ...good, price: 'abc' },
    { ...good, coverUrl: 'javascript:alert(1)' },
    { ...good, coverUrl: 'http://insecure.example/c.jpg' },
    { ...good, availability: 'free' },
    { ...good, title: '' },
  ];
  for (const product of bads) {
    const res = await run(admin, { body: { action: 'save-product', product }, cookie });
    assert.equal(res.statusCode, 400, JSON.stringify(product));
    assert.equal(res.body.code, 'INVALID_PRODUCT');
  }
});

test('admin: duplicate slug → 409 SLUG_TAKEN', async () => {
  fetchMock = mockFetch({
    'POST /rest/v1/rpc/is_admin': () => ({ status: 200, body: true }),
    'POST /rest/v1/rpc/admin_save_product': () => ({ status: 409, body: { code: '23505', message: 'duplicate key value violates unique constraint "products_slug_key"' } }),
  });
  const res = await run(admin, {
    body: { action: 'save-product', product: { slug: 'snake', title: 'X', platform: 'PC', region: 'Qlobal', price: 1 } }, cookie,
  });
  assert.equal(res.statusCode, 409);
  assert.equal(res.body.code, 'SLUG_TAKEN');
});
