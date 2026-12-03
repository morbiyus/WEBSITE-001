// VAZEDGAME — store security checks for the TEST Supabase project ONLY.
//
// Signs up two disposable customers (and optionally promotes a third to admin
// through SQL you run yourself), then attacks the store tables and functions
// directly through the Supabase REST API, the way a hostile client could.
//
//   SB_URL=https://<test-ref>.supabase.co SB_KEY=<test publishable key> \
//     node scripts/store-security-check.mjs
//
// Prints the cleanup SQL at the end. Refuses to run against production.
const PRODUCTION_REF = 'nfjypyddttyzeviqezqi';
const URL_ = process.env.SB_URL;
const KEY = process.env.SB_KEY;
if (!URL_ || !KEY) {
  console.error('Set SB_URL and SB_KEY (TEST project).');
  process.exit(2);
}
if (URL_.includes(PRODUCTION_REF)) {
  console.error('Refusing to run against the production project.');
  process.exit(2);
}

const run = Date.now().toString(36);
const pw = 'St0re!' + Math.random().toString(36).slice(2) + 'Qq';
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok, detail });
const denied = (r) => r.status === 401 || r.status === 403 || r.status === 404;

async function req(path, { method = 'GET', token, body, headers = {} } = {}) {
  const h = { apikey: KEY, 'Content-Type': 'application/json', ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  const r = await fetch(URL_ + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* not json */ }
  return { status: r.status, data };
}
const signup = (tag) => req('/auth/v1/signup', { method: 'POST', body: { email: `vazed.selftest.${tag}.${run}@example.com`, password: pw, data: { username: `St_${tag}_${run}`.slice(0, 30) } } });
const rpc = (name, args, token) => req(`/rest/v1/rpc/${name}`, { method: 'POST', token, body: args });

const a = await signup('a');
const b = await signup('b');
const tokA = a.data?.access_token;
const tokB = b.data?.access_token;
check('two disposable customers signed up', Boolean(tokA && tokB), `${a.status}/${b.status}`);

// Catalog visibility
const anonProducts = await req('/rest/v1/products?select=slug,is_published');
check('anon sees published products only', anonProducts.status === 200 && anonProducts.data.length > 0 && anonProducts.data.every((p) => p.is_published), anonProducts.data?.length);
const digital = anonProducts.data.find((p) => p.slug.startsWith('demo-'));
const target = (await req(`/rest/v1/products?select=slug,price,availability&kind=eq.digital&availability=eq.available&limit=1`)).data[0];
check('a purchasable demo product exists', Boolean(target && digital), target?.slug);

// Writes on products are refused for everyone but the admin functions
check('anon cannot insert products', denied(await req('/rest/v1/products', { method: 'POST', body: { slug: 'x', title: 'x', kind: 'digital', platform: 'p', region: 'r' } })));
check('customer cannot update product price', denied(await req(`/rest/v1/products?slug=eq.${target.slug}`, { method: 'PATCH', token: tokA, body: { price: 0 } })));
check('customer cannot delete products', denied(await req(`/rest/v1/products?slug=eq.${target.slug}`, { method: 'DELETE', token: tokA })));
const afterPrice = (await req(`/rest/v1/products?select=price&slug=eq.${target.slug}`)).data[0].price;
check('product price unchanged', Number(afterPrice) === Number(target.price), afterPrice);

// Orders: only through create_order, price from the database
check('customer cannot insert an order row directly', denied(await req('/rest/v1/orders', { method: 'POST', token: tokA, body: { product_slug: target.slug, product_title: 'x', product_platform: 'x', product_region: 'x', unit_price: 0.01 } })));
const orderA = await rpc('create_order', { p_slug: target.slug, p_note: 'test', price: 0.01 }, tokA);
check('create_order ignores extra args (price) or rejects them', orderA.status === 200 ? Number(orderA.data.unit_price) === Number(target.price) : orderA.status >= 400, `${orderA.status} ${orderA.data?.unit_price ?? orderA.data?.code}`);
const orderA2 = await rpc('create_order', { p_slug: target.slug, p_note: 'test' }, tokA);
check('create_order uses the database price', orderA2.status === 200 && Number(orderA2.data.unit_price) === Number(target.price), `${orderA2.status} ${orderA2.data?.unit_price}`);
const idA = orderA2.data?.id;
check('anon cannot call create_order', denied(await rpc('create_order', { p_slug: target.slug }, undefined)));
const browserOrder = await rpc('create_order', { p_slug: 'snake' }, tokA);
check('free browser games cannot be ordered', browserOrder.status === 400 && browserOrder.data?.message === 'PRODUCT_NOT_FOUND', browserOrder.data?.message);
const oos = (await req('/rest/v1/products?select=slug&availability=eq.out_of_stock&kind=eq.digital&limit=1')).data[0];
if (oos) {
  const r = await rpc('create_order', { p_slug: oos.slug }, tokA);
  check('out-of-stock products cannot be ordered', r.data?.message === 'PRODUCT_UNAVAILABLE', r.data?.message);
}

// Isolation between customers
const bSeesA = await req(`/rest/v1/orders?select=id&id=eq.${idA}`, { token: tokB });
check('B cannot read A\'s order', bSeesA.status === 200 && bSeesA.data.length === 0, bSeesA.data?.length);
const bList = await req('/rest/v1/orders?select=id', { token: tokB });
check('B\'s order list is empty', bList.status === 200 && bList.data.length === 0, bList.data?.length);
const bCancel = await rpc('cancel_order', { p_id: idA }, tokB);
check('B cannot cancel A\'s order', bCancel.status === 400 && bCancel.data?.message === 'ORDER_NOT_FOUND', bCancel.data?.message);
check('customer cannot update own order status directly', denied(await req(`/rest/v1/orders?id=eq.${idA}`, { method: 'PATCH', token: tokA, body: { status: 'completed' } })));
check('anon cannot read orders', denied(await req('/rest/v1/orders?select=id')));

// Admin surface is closed to customers
const adm1 = await rpc('admin_set_order_status', { p_id: idA, p_status: 'completed' }, tokA);
check('customer cannot change status via admin function', adm1.data?.message === 'FORBIDDEN', adm1.data?.message);
const adm2 = await rpc('admin_list_orders', {}, tokA);
check('customer cannot list all orders', adm2.data?.message === 'FORBIDDEN', adm2.data?.message);
const adm3 = await rpc('admin_save_product', { p: { slug: 'hack', title: 'h', platform: 'p', region: 'r', price: 0, is_published: true } }, tokA);
check('customer cannot create products', adm3.data?.message === 'FORBIDDEN', adm3.data?.message);
check('customer cannot read admins table', denied(await req('/rest/v1/admins?select=*', { token: tokA })));
check('customer cannot add themselves as admin', denied(await req('/rest/v1/admins', { method: 'POST', token: tokA, body: { user_id: a.data.user.id } })));
const isAdm = await rpc('is_admin', {}, tokA);
check('is_admin() is false for a customer', isAdm.status === 200 && isAdm.data === false, isAdm.data);
check('anon cannot call is_admin()', denied(await rpc('is_admin', {}, undefined)));

// Cancel rules
const cancel = await rpc('cancel_order', { p_id: idA }, tokA);
check('owner can cancel a pending order', cancel.status === 200 && cancel.data.status === 'cancelled', cancel.data?.status);
const cancelAgain = await rpc('cancel_order', { p_id: idA }, tokA);
check('a cancelled order cannot be cancelled again', cancelAgain.data?.message === 'ORDER_NOT_CANCELLABLE', cancelAgain.data?.message);

// Pending cap
let capHit = null;
for (let i = 0; i < 6; i++) {
  const r = await rpc('create_order', { p_slug: target.slug }, tokB);
  if (r.status !== 200) { capHit = { i, msg: r.data?.message }; break; }
}
check('at most 5 pending orders per customer', capHit && capHit.i === 5 && capHit.msg === 'TOO_MANY_PENDING', JSON.stringify(capHit));

// Profile function
const up = await rpc('update_my_profile', { p_username: `Ren_${run}`.slice(0, 30), p_display_name: 'Test Ad' }, tokA);
check('customer can rename themselves', up.status === 200 && up.data.username === `Ren_${run}`.slice(0, 30), up.status);
const bTakes = await rpc('update_my_profile', { p_username: `ren_${run}`.slice(0, 30) }, tokB);
check('username stays unique regardless of case', bTakes.data?.code === '23505', bTakes.data?.code);
const bad = await rpc('update_my_profile', { p_username: '<script>' }, tokB);
check('invalid usernames rejected', bad.data?.message === 'INVALID_USERNAME', bad.data?.message);
const ownProfile = await req(`/rest/v1/profiles?select=username,display_name&id=eq.${a.data.user.id}`, { token: tokA });
check('rename visible on own profile', ownProfile.data?.[0]?.display_name === 'Test Ad', ownProfile.data?.[0]?.display_name);

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}  [${r.detail}]`);
console.log(`${results.filter((r) => r.ok).length}/${results.length} passed`);
console.log(`Cleanup (TEST SQL editor): delete from auth.users where email like 'vazed.selftest.%.${run}@example.com';`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
