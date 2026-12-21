// The admin panel's list of every category's orders (js/lib/all-orders.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES, loadAllOrders, orderHref } from '../js/lib/all-orders.js';

const product = {
  id: 'p1', orderNo: 1001, status: 'pending', productTitle: 'Elden Ring', productPlatform: 'PC (Steam)',
  unitPrice: 79.9, customerUsername: 'aysel', customerEmail: 'aysel@example.com', createdAt: '2026-12-20T10:00:00+00:00',
};
const topup = (over) => ({
  id: 'u1', orderNo: 5001, status: 'pending', phone: '+994501234567', email: 'a@example.com',
  items: [{ uc: 60, qty: 2, price: 2 }, { uc: 325, qty: 1, price: 10 }], totalUc: 445, total: 14,
  createdAt: '2026-12-21T09:00:00.123456+00:00', ...over,
});

/** Answers each category's request from `lists` (keyed by tab); an Error is thrown. */
function api(lists) {
  const calls = [];
  const fetcher = async (url) => {
    calls.push(url);
    const category = CATEGORIES.find((c) => url.startsWith(`/api/admin?${c.query}`));
    const answer = lists[category.tab];
    if (answer instanceof Error) throw answer;
    return { success: true, orders: answer };
  };
  return { calls, fetcher };
}

test('all orders: every category in one list, newest first', async () => {
  const { calls, fetcher } = api({
    sifarisler: [product],
    uc: [topup()],
    delta: [
      topup({ orderNo: 20002, createdAt: '2026-12-21T12:00:00+00:00', items: [{ uc: 300, qty: 1, price: 9.54 }], total: 9.54 }),
      topup({ orderNo: 20001, createdAt: '2026-12-19T12:00:00+00:00', status: 'completed' }),
    ],
  });
  const { orders, failed } = await loadAllOrders('', fetcher);
  assert.deepEqual(calls, [
    '/api/admin?view=orders', '/api/admin?view=uc-orders&game=pubg-mobile', '/api/admin?view=uc-orders&game=delta-force',
  ]);
  assert.deepEqual(failed, []);
  assert.deepEqual(orders.map((o) => [o.tab, o.orderNo]), [['delta', 20002], ['uc', 5001], ['sifarisler', 1001], ['delta', 20001]]);
  assert.deepEqual(orders[0], {
    tab: 'delta', category: 'Delta Coin', orderNo: 20002, title: '300 Delta Coin × 1', customer: '+994501234567',
    price: 9.54, status: 'pending', createdAt: '2026-12-21T12:00:00+00:00',
  });
  assert.equal(orders[1].title, '60 UC × 2, 325 UC × 1');
  assert.deepEqual([orders[2].category, orders[2].title, orders[2].customer, orders[2].price], ['Məhsul', 'Elden Ring, PC (Steam)', 'aysel', 79.9]);
});

test('all orders: the status filter goes to every category', async () => {
  const { calls, fetcher } = api({ sifarisler: [], uc: [], delta: [] });
  assert.deepEqual((await loadAllOrders('confirmed', fetcher)).orders, []);
  assert.equal(calls.length, CATEGORIES.length);
  assert.ok(calls.every((url) => url.endsWith('&status=confirmed')));
});

test('all orders: one category that fails is named and does not hide the others', async () => {
  const { fetcher } = api({ sifarisler: [product], uc: new Error('x'), delta: [topup()] });
  const { orders, failed } = await loadAllOrders('', fetcher);
  assert.equal(orders.length, 2);
  assert.deepEqual(failed, ['PUBG Mobile UC']);
});

test('all orders: when every category fails the error is passed on', async () => {
  const { fetcher } = api({ sifarisler: new Error('Sessiya bitib'), uc: new Error('x'), delta: new Error('x') });
  await assert.rejects(loadAllOrders('', fetcher), /Sessiya bitib/);
});

test('all orders: a row leads to the order in its category, and that tab exists', () => {
  assert.equal(orderHref({ tab: 'delta', orderNo: 20002 }), '#/admin?bolme=delta&sifaris=20002');
  const admin = readFileSync(new URL('../js/views/admin.js', import.meta.url), 'utf8');
  for (const { tab } of CATEGORIES) assert.ok(admin.includes(`['${tab}', `), `admin.js has no "${tab}" tab`);
});
