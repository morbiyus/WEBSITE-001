// VAZEDGAME — database security checks for the TEST Supabase project ONLY.
//
// Creates two disposable accounts (vazed.selftest.*@example.com), checks RLS,
// privileges, constraints and the signup trigger after 003, then prints the
// SQL to delete them. Tokens and passwords are never printed.
//
//   SB_URL=https://<test-ref>.supabase.co SB_KEY=<test publishable key> \
//     node scripts/db-security-check.mjs
//
// Refuses to run against the production project.
const PRODUCTION_REF = 'nfjypyddttyzeviqezqi';
if (!process.env.SB_URL || !process.env.SB_KEY) {
  console.error('Set SB_URL and SB_KEY (TEST project).');
  process.exit(2);
}
if (process.env.SB_URL.includes(PRODUCTION_REF)) {
  console.error('Refusing to run against the production project.');
  process.exit(2);
}
const URL_ = process.env.SB_URL;
const KEY = process.env.SB_KEY;
const run = Date.now().toString(36);
const pw = 'T3st!' + Math.random().toString(36).slice(2) + 'Aa9';
const results = [];
const check = (name, ok, detail) => results.push({ name, ok, detail });

async function req(path, { method = 'GET', token, body, headers = {} } = {}) {
  const h = { apikey: KEY, 'Content-Type': 'application/json', ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  const r = await fetch(URL_ + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let data = null;
  try { data = JSON.parse(text); } catch {}
  return { status: r.status, data };
}
const signup = (email, username) =>
  req('/auth/v1/signup', { method: 'POST', body: { email, password: pw, data: { username } } });

const nameA = `SelfTest_${run}`.slice(0, 30);
const a = await signup(`vazed.selftest.a.${run}@example.com`, nameA);
check('signup A succeeds (trigger still fires after EXECUTE revoke)', a.status === 200 && !!a.data?.access_token, a.status);
const tokA = a.data?.access_token, idA = a.data?.user?.id;

const b = await signup(`vazed.selftest.b.${run}@example.com`, '<b>bad name</b>');
check('signup B with malformed username succeeds', b.status === 200 && !!b.data?.access_token, b.status);
const tokB = b.data?.access_token, idB = b.data?.user?.id;

const c = await signup(`vazed.selftest.c.${run}@example.com`, nameA.toUpperCase());
check('signup C with A\'s name in other case is rejected (unique)', c.status >= 400 && String(c.data?.message || c.data?.msg || '').includes('profiles_username_unique'), `${c.status} ${c.data?.code}`);

const ownA = await req(`/rest/v1/profiles?id=eq.${idA}&select=username,display_name`, { token: tokA });
check('A reads own profile with requested username', ownA.status === 200 && ownA.data?.[0]?.username === nameA, ownA.status);

const ownB = await req(`/rest/v1/profiles?id=eq.${idB}&select=username`, { token: tokB });
check('B malformed username replaced by fallback', ownB.status === 200 && /^vazed_user_[0-9a-f]{8}$/.test(ownB.data?.[0]?.username || ''), ownB.data?.[0]?.username);

const crossRead = await req(`/rest/v1/profiles?id=eq.${idB}&select=username`, { token: tokA });
check('A cannot read B (0 rows)', crossRead.status === 200 && crossRead.data?.length === 0, crossRead.status);

const all = await req(`/rest/v1/profiles?select=id`, { token: tokA });
check('A listing all profiles sees only own row', all.status === 200 && all.data?.length === 1 && all.data[0].id === idA, all.data?.length);

const anon = await req(`/rest/v1/profiles?select=id`);
check('anon read denied', anon.status === 401 || anon.status === 403, `${anon.status} ${anon.data?.code}`);

const upd = await req(`/rest/v1/profiles?id=eq.${idA}`, { method: 'PATCH', token: tokA, body: { username: 'hacked_name' }, headers: { Prefer: 'return=minimal' } });
check('A update own profile denied (no UPDATE grant yet)', upd.status === 401 || upd.status === 403, `${upd.status} ${upd.data?.code}`);

const ins = await req(`/rest/v1/profiles`, { method: 'POST', token: tokA, body: { id: idA, username: 'dup_insert' } });
check('A insert denied', ins.status === 401 || ins.status === 403, `${ins.status} ${ins.data?.code}`);

const del = await req(`/rest/v1/profiles?id=eq.${idB}`, { method: 'DELETE', token: tokA });
check('A delete denied', del.status === 401 || del.status === 403, `${del.status} ${del.data?.code}`);

const anonDel = await req(`/rest/v1/profiles?id=eq.${idA}`, { method: 'DELETE' });
check('anon delete denied', anonDel.status === 401 || anonDel.status === 403, `${anonDel.status} ${anonDel.data?.code}`);

const rpc = await req(`/rest/v1/rpc/handle_on_auth_user_created`, { method: 'POST', token: tokA, body: {} });
check('trigger function not callable via API', rpc.status >= 400, rpc.status);

const after = await req(`/rest/v1/profiles?id=eq.${idA}&select=username`, { token: tokA });
check('A profile unchanged after rejected writes', after.data?.[0]?.username === nameA, after.data?.[0]?.username);

for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}  [${r.detail}]`);
console.log(`${results.filter((r) => r.ok).length}/${results.length} passed; run=${run}`);
console.log(`Cleanup (TEST SQL editor): delete from auth.users where email like 'vazed.selftest.%.${run}@example.com';`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
