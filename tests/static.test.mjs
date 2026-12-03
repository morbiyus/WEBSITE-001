import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(root + p, 'utf8');

test('frontend never touches session cookies directly', () => {
  const app = read('js/app.js');
  assert.ok(!app.includes('document.cookie'), 'HttpOnly cookies are managed by the server only');
  assert.ok(!/localStorage\.(setItem|getItem)\(['"][^'"]*token/i.test(app), 'no tokens in localStorage');
});

test('frontend escape() really escapes HTML', () => {
  const app = read('js/app.js');
  // Run app.js in a sandbox with a minimal DOM stub and read window.app.
  const sandbox = {
    window: {},
    document: { addEventListener() {} },
    localStorage: { getItem() { return null; }, setItem() {} },
    requestAnimationFrame() {},
    setTimeout,
    console,
  };
  vm.runInNewContext(app, sandbox);
  const escape = sandbox.window.app.escape.bind(sandbox.window.app);
  assert.equal(escape('<img src=x onerror="a()">'), '&lt;img src=x onerror=&quot;a()&quot;&gt;');
  assert.equal(escape("O'Neil & co"), 'O&#39;Neil &amp; co');
});

test('vercel.json routes every function file that exists, and nothing else', () => {
  const config = JSON.parse(read('vercel.json'));
  const fnBuilds = config.builds.filter((b) => b.use === '@vercel/node').map((b) => b.src);
  for (const src of fnBuilds) assert.ok(existsSync(root + src), `${src} exists`);
  const authFiles = readdirSync(root + 'api/auth').map((f) => `api/auth/${f}`);
  assert.deepEqual(authFiles.sort(), fnBuilds.sort(), 'no unrouted or dead files in api/auth');
});

test('security headers are configured for every route', () => {
  const config = JSON.parse(read('vercel.json'));
  const headerRoute = config.routes.find((r) => r.headers && r.src === '/(.*)');
  assert.ok(headerRoute, 'global header route exists');
  const h = headerRoute.headers;
  assert.equal(h['X-Frame-Options'], 'DENY');
  assert.equal(h['X-Content-Type-Options'], 'nosniff');
  assert.match(h['Content-Security-Policy'], /frame-ancestors 'none'/);
});

test('no service-role or secret key is referenced by application code', () => {
  const files = [
    ...readdirSync(root + 'api/auth').map((f) => `api/auth/${f}`),
    ...readdirSync(root + 'api/_lib').map((f) => `api/_lib/${f}`),
    'js/app.js',
    'index.html',
  ];
  for (const f of files) {
    const text = read(f);
    assert.ok(!/SERVICE_ROLE|SECRET_KEY|JWT_SECRET|POSTGRES_/.test(text), `${f} must not use privileged secrets`);
  }
});

test('every signup field error target exists (showFieldError id mapping)', () => {
  const app = read('js/app.js');
  const calls = [...app.matchAll(/showFieldError\('(su\w+)'/g)].map((m) => m[1]);
  assert.ok(calls.length >= 3);
  for (const field of new Set(calls)) {
    const target = field.replace(/^su/, 'err');
    assert.ok(app.includes(`id="${target}"`), `${field} -> #${target} exists`);
    assert.ok(app.includes(`id="${field}"`), `#${field} input exists`);
  }
  assert.ok(app.includes("fieldId.replace(/^su/, 'err')"), 'showFieldError uses the same mapping');
});

test('inline SVG path data is well-formed (no console errors)', () => {
  const html = read('index.html');
  for (const [, d] of html.matchAll(/<path d="([^"]*)"/g)) {
    for (const seg of d.split('C').slice(1)) {
      const nums = seg.replace(/Z/g, '').trim().split(/\s+/).filter(Boolean);
      assert.equal(nums.length % 6, 0, `cubic segment needs 6 numbers: C${seg.slice(0, 40)}`);
    }
  }
});

test('supabase/migrations is safe for the Supabase GitHub integration', () => {
  // The integration applies every file in supabase/migrations to Production on
  // each push to main. Rollbacks must never live there, and versions (the
  // prefix before the first "_") must be unique.
  const files = readdirSync(root + 'supabase/migrations').filter((f) => f.endsWith('.sql'));
  const versions = files.map((f) => f.split('_')[0]);
  assert.equal(new Set(versions).size, versions.length, `duplicate migration versions: ${files.join(', ')}`);
  for (const f of files) {
    assert.ok(!/rollback|revert|down/i.test(f), `${f} must not be in supabase/migrations`);
  }
});
