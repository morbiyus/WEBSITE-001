import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(root + p, 'utf8');

function walk(dir) {
  return readdirSync(root + dir).flatMap((name) => {
    const rel = join(dir, name);
    return statSync(root + rel).isDirectory() ? walk(rel) : [rel];
  });
}
const frontendFiles = () => walk('js').filter((f) => f.endsWith('.js'));

test('frontend never touches session cookies or stores tokens', () => {
  for (const f of frontendFiles()) {
    const text = read(f);
    assert.ok(!text.includes('document.cookie'), `${f}: HttpOnly cookies are managed by the server only`);
    assert.ok(!/localStorage\.(setItem|getItem)\(['"][^'"]*token/i.test(text), `${f}: no tokens in localStorage`);
  }
});

test('frontend never builds HTML from strings (no innerHTML / insertAdjacentHTML / document.write)', () => {
  for (const f of frontendFiles()) {
    const text = read(f);
    assert.ok(!/\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML|document\.write/.test(text), `${f} must use DOM APIs / textContent`);
  }
});

test('escape() really escapes HTML', async () => {
  const { escape } = await import('../js/lib/dom.js');
  assert.equal(escape('<img src=x onerror="a()">'), '&lt;img src=x onerror=&quot;a()&quot;&gt;');
  assert.equal(escape("O'Neil & co"), 'O&#39;Neil &amp; co');
});

test('index.html has no inline scripts, handlers or styles (CSP: script-src/style-src self)', () => {
  const html = read('index.html');
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'no inline <script>');
  assert.ok(!/\son[a-z]+=/i.test(html), 'no inline event handlers');
  assert.ok(!/\sstyle=/i.test(html), 'no inline style attributes');
  assert.ok(!/<style/i.test(html), 'no <style> blocks');
});

test('frontend sets no inline style attributes (CSP style-src self)', () => {
  for (const f of frontendFiles()) {
    const text = read(f);
    assert.ok(!/setAttribute\(\s*['"]style['"]|\bstyle:\s*['"]/.test(text), `${f}: use classes or element.style (CSSOM) instead`);
  }
});

test('vercel.json builds and routes every API function, and nothing else', () => {
  const config = JSON.parse(read('vercel.json'));
  const fnBuilds = config.builds.filter((b) => b.use === '@vercel/node').map((b) => b.src);
  for (const src of fnBuilds) assert.ok(existsSync(root + src), `${src} exists`);
  const apiFiles = [
    ...readdirSync(root + 'api').filter((f) => f.endsWith('.js')).map((f) => `api/${f}`),
    ...readdirSync(root + 'api/auth').map((f) => `api/auth/${f}`),
  ];
  assert.deepEqual(apiFiles.sort(), fnBuilds.sort(), 'no unrouted or dead API files');
  for (const src of fnBuilds) {
    const route = `/${src.replace(/\.js$/, '')}`;
    assert.ok(config.routes.some((r) => r.src === route && r.dest === `/${src}`), `${route} is routed`);
  }
  assert.ok(fnBuilds.length <= 12, 'Vercel Hobby allows at most 12 functions per deployment');
});

test('static assets the page needs are included in the deployment', () => {
  const config = JSON.parse(read('vercel.json'));
  const globs = config.builds.filter((b) => b.use === '@vercel/static').map((b) => b.src);
  for (const g of ['index.html', 'css/*.css', 'js/**/*.js', 'fonts/*', 'img/**/*.svg', 'img/**/*.jpg', 'favicon.svg']) {
    assert.ok(globs.includes(g), `${g} is deployed`);
  }
  assert.ok(existsSync(root + 'fonts/archivo-latin-standard-normal.woff2'));
  assert.ok(existsSync(root + 'fonts/archivo-latin-ext-standard-normal.woff2'));
  assert.ok(existsSync(root + 'fonts/Archivo-OFL.txt'), 'font license ships with the font');
  for (const slug of ['snake', 'klikleyici', 'yaddas']) assert.ok(existsSync(root + `img/covers/${slug}.svg`));
  for (const slug of ['snake', 'klikleyici', 'yaddas', 'sahmat', 'nerd', 'domino', 'human-anatomy-aze']) {
    assert.ok(existsSync(root + `img/covers/${slug}.jpg`), `img/covers/${slug}.jpg exists`);
  }
});

test('security headers are configured for every route, with a strict CSP', () => {
  const config = JSON.parse(read('vercel.json'));
  const headerRoute = config.routes.find((r) => r.headers && r.src === '/(.*)');
  assert.ok(headerRoute, 'global header route exists');
  const h = headerRoute.headers;
  assert.equal(h['X-Frame-Options'], 'DENY');
  assert.equal(h['X-Content-Type-Options'], 'nosniff');
  const csp = h['Content-Security-Policy'];
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.match(csp, /style-src 'self'(;|$)/);
  assert.ok(!/unsafe-inline|unsafe-eval/.test(csp));
});

test('no service-role or secret key is referenced by application code', () => {
  const files = [
    ...readdirSync(root + 'api').filter((f) => f.endsWith('.js')).map((f) => `api/${f}`),
    ...readdirSync(root + 'api/auth').map((f) => `api/auth/${f}`),
    ...readdirSync(root + 'api/_lib').map((f) => `api/_lib/${f}`),
    ...frontendFiles(),
    'index.html',
  ];
  for (const f of files) {
    const text = read(f);
    assert.ok(!/SERVICE_ROLE|SECRET_KEY|JWT_SECRET|POSTGRES_/.test(text), `${f} must not use privileged secrets`);
  }
});

test('every route view exists and is imported', () => {
  const main = read('js/main.js');
  for (const [, path] of main.matchAll(/from '\.\/(views\/[a-z]+\.js)'/g)) {
    assert.ok(existsSync(root + 'js/' + path), `${path} exists`);
  }
});

test('SVG path data in brand art is well-formed (no console errors)', () => {
  const files = ['favicon.svg', ...walk('img').filter((f) => f.endsWith('.svg'))];
  for (const f of files) {
    for (const [, d] of read(f).matchAll(/<path[^>]*\sd="([^"]*)"/g)) {
      for (const seg of d.split('C').slice(1)) {
        const nums = seg.replace(/[ZLHVM].*$/s, '').trim().split(/\s+/).filter(Boolean);
        assert.equal(nums.length % 6, 0, `${f}: cubic segment needs 6 numbers: C${seg.slice(0, 40)}`);
      }
    }
  }
});

test('supabase/migrations is safe for the Supabase GitHub integration', () => {
  // The integration applies every file in supabase/migrations to Production on
  // each push to main. Rollbacks and demo data must never live there, and
  // versions (the prefix before the first "_") must be unique.
  const files = readdirSync(root + 'supabase/migrations').filter((f) => f.endsWith('.sql'));
  const versions = files.map((f) => f.split('_')[0]);
  assert.equal(new Set(versions).size, versions.length, `duplicate migration versions: ${files.join(', ')}`);
  for (const f of files) {
    assert.ok(!/rollback|revert|down|demo|test_only/i.test(f), `${f} must not be in supabase/migrations`);
    assert.ok(!/demo-[a-z]/.test(read(`supabase/migrations/${f}`)), `${f} must not insert demo products`);
  }
});

test('migration 004 never grants writes on store tables to API roles', () => {
  const sql = read('supabase/migrations/004_store.sql');
  assert.ok(!/grant\s+(insert|update|delete|all)[^;]*on\s+table\s+public\.(products|orders|admins)/i.test(sql));
  assert.ok(/revoke all on table public\.admins from anon, authenticated/i.test(sql));
  // every SECURITY DEFINER function pins search_path
  for (const [, body] of sql.matchAll(/create or replace function([\s\S]*?)as \$/gi)) {
    if (/security definer/i.test(body)) assert.match(body, /set search_path = ''/);
  }
});

test('the eagle mark is identical in the UI, /img/eagle.svg and the favicon', async () => {
  const { EAGLE_PATH, EAGLE_VIEWBOX } = await import('../js/lib/dom.js');
  const file = read('img/eagle.svg');
  assert.ok(file.includes(`viewBox="${EAGLE_VIEWBOX}"`), 'same viewBox');
  assert.ok(file.includes(`d="${EAGLE_PATH}"`), 'img/eagle.svg uses the same path');
  assert.ok(read('favicon.svg').includes(`d="${EAGLE_PATH}"`), 'favicon uses the same path');
});

test('every cover image referenced by a migration exists', () => {
  const files = readdirSync(root + 'supabase/migrations').filter((f) => f.endsWith('.sql'));
  for (const f of files) {
    for (const [, path] of read(`supabase/migrations/${f}`).matchAll(/'(\/img\/[a-z0-9/_-]+\.(?:svg|jpg))'/g)) {
      assert.ok(existsSync(root + path.slice(1)), `${f}: ${path} is missing`);
    }
  }
});

test('every free game in the catalog opens a game page', () => {
  // A catalog row whose slug has no entry in the play view would show an "Oyna"
  // button that leads to "Belə oyun yoxdur".
  const routes = new Set([...read('js/views/play.js').matchAll(/^  '?([a-z0-9-]+)'?: \{$/gm)].map((m) => m[1]));
  const games = [];
  for (const f of readdirSync(root + 'supabase/migrations').filter((f) => f.endsWith('.sql'))) {
    for (const [stmt] of read(`supabase/migrations/${f}`).matchAll(/insert into public\.products\s*\([^)]*\)\s*values[\s\S]*?\)\s*(?:on conflict[^;]*)?;/g)) {
      for (const row of stmt.split(/^\s*\(/m).slice(1)) {
        const slug = row.match(/^'([a-z0-9-]+)'/)?.[1];
        if (slug && /'browser'/.test(row)) games.push(slug);
      }
    }
  }
  assert.ok(games.length >= 6, `the free games were found: ${games.join(', ')}`);
  for (const slug of games) assert.ok(routes.has(slug), `${slug} is in the catalog but js/views/play.js has no game for it`);
});

test('migration 005 keeps rooms closed to direct API access and gates every function', () => {
  const sql = read('supabase/migrations/005_game_rooms.sql');
  assert.ok(/revoke all on table public\.game_rooms from anon, authenticated/i.test(sql));
  assert.ok(!/grant\s+[^;]*on\s+table\s+public\.game_rooms/i.test(sql), 'no table grants');
  assert.ok(/revoke all on schema private from public, anon, authenticated/i.test(sql));
  for (const [, name, body] of sql.matchAll(/create or replace function (public\.game_room_\w+)\(([\s\S]*?)\$\$;/gi)) {
    assert.match(body, /perform private\.require_game_secret\(p_secret\)/, `${name} checks the server secret`);
    assert.match(body, /set search_path = ''/, `${name} pins search_path`);
  }
  assert.ok(!/[0-9a-f]{64}/i.test(sql), 'no secret hash in the migration');
});
