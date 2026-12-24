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
  for (const g of ['index.html', 'css/*.css', 'js/**/*.js', 'fonts/*', 'img/**/*.svg', 'img/**/*.jpg', 'img/**/*.webp', 'favicon.svg']) {
    assert.ok(globs.includes(g), `${g} is deployed`);
  }
  assert.ok(existsSync(root + 'fonts/archivo-latin-standard-normal.woff2'));
  assert.ok(existsSync(root + 'fonts/archivo-latin-ext-standard-normal.woff2'));
  assert.ok(existsSync(root + 'fonts/Archivo-OFL.txt'), 'font license ships with the font');
  for (const slug of ['snake', 'klikleyici', 'yaddas']) assert.ok(existsSync(root + `img/covers/${slug}.svg`));
  for (const slug of ['snake', 'klikleyici', 'yaddas', 'sahmat', 'nerd', 'domino', 'deniz-doyusu', 'human-anatomy-aze']) {
    assert.ok(existsSync(root + `img/covers/${slug}.jpg`), `img/covers/${slug}.jpg exists`);
  }
});

test('every nərd picture the board and the stylesheet ask for is in img/nard', () => {
  const board = read('js/games/table/nard-board.js');
  const themes = [...board.matchAll(/^  \['(\w+)', '[^']+', '(\w+)'\],$/gm)].map((m) => [m[1], m[2]]);
  assert.equal(themes.length, 5);
  const looks = Number(/const LOOKS = (\d+)/.exec(board)[1]);
  const files = new Set(['qab', ...[1, 2, 3, 4, 5, 6].map((v) => `zer-${v}`)]);
  const css = read('css/style.css');
  for (const [id, set] of themes) {
    for (const file of [id, `${id}-numune`]) {
      files.add(file);
      assert.ok(css.includes(`url('/img/nard/${file}.webp')`), `${file} is shown by the stylesheet`);
    }
    for (const side of ['ag', 'qara']) for (const n of ['yan', ...Array.from({ length: looks }, (_, i) => i + 1)]) files.add(`${set}-${side}-${n}`);
  }
  const there = readdirSync(root + 'img/nard').map((f) => f.replace(/\.webp$/, ''));
  assert.deepEqual([...files].sort(), there.sort(), 'no picture missing, none left over');
});

test('every sea battle picture the board and the stylesheet ask for is in img/deniz', () => {
  const asked = new Set([...read('css/style.css').matchAll(/url\('\/img\/deniz\/([\w-]+)\.webp'\)/g)].map((m) => m[1]));
  for (const len of [1, 2, 3, 4]) for (const turned of ['', '-dik']) asked.add(`gemi-${len}${turned}`);
  assert.ok(read('js/games/table/sea-board.js').includes("const ART = '/img/deniz/'"));
  const there = readdirSync(root + 'img/deniz').map((f) => f.replace(/\.webp$/, ''));
  assert.deepEqual([...asked].sort(), there.sort(), 'no picture missing, none left over');
});

/** Width and height from a WebP file's first bytes. */
function webpSize(path) {
  const b = readFileSync(root + path);
  assert.equal(b.toString('latin1', 8, 12), 'WEBP', `${path} is a WebP picture`);
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

test('every picture of the PUBG Mobile scenery is in img/pubg, and the turntables have the size the code expects', () => {
  const code = read('js/ui/battle.js');
  const used = new Set([...code.matchAll(/\$\{ART\}([\w-]+)\.webp/g)].map((m) => m[1]));
  for (const m of code.matchAll(/, '(uc-\w+)'\]/g)) used.add(m[1]);
  const gear = [...code.matchAll(/file: '([\w-]+)', name: '[^']+', w: (\d+), h: (\d+), frames: (\d+), cols: (\d+)/g)];
  assert.equal(gear.length, 5);
  for (const [, file, w, h, frames, cols] of gear) {
    used.add(file);
    assert.deepEqual(webpSize(`img/pubg/${file}.webp`), [w * cols, h * Math.ceil(frames / cols)], `${file}: one full turn`);
  }
  const there = readdirSync(root + 'img/pubg').map((f) => f.replace(/\.webp$/, ''));
  assert.deepEqual([...used].sort(), there.sort(), 'no picture missing, none left over');
});

test('the weapons and figures stay in the PUBG Mobile parts of the site', () => {
  const users = frontendFiles().filter((f) => /\bbattle\.js['"]|img\/pubg/.test(read(f))).map((f) => f.replace(/\\/g, '/'));
  assert.deepEqual(users.sort(), ['js/ui/battle.js', 'js/views/uc.js']);
  assert.ok(!read('css/style.css').includes('img/pubg'));
});

test('the Delta Force pages use exactly the pictures in img/delta', () => {
  const used = new Set([...read('js/ui/delta.js').matchAll(/\$\{ART\}([\w-]+\.webp)/g)].map((m) => m[1]));
  assert.deepEqual([...used].sort(), readdirSync(root + 'img/delta').sort());
  assert.deepEqual(webpSize('img/delta/delta-force.webp'), [588, 330]);
});

test('the entrance shows the signature: its picture is preloaded and it can never lock the page', () => {
  const html = read('index.html');
  assert.match(html, /<link rel="preload" href="\/img\/signature\.webp" as="image" type="image\/webp">/);
  assert.match(html, /<div class="intro" id="intro"><\/div>/);
  assert.match(read('js/main.js'), /\n\s*playIntro\(\)/);
  const intro = read('js/ui/intro.js');
  assert.match(intro, /prefers-reduced-motion/);
  const css = read('css/style.css');
  assert.match(css, /@media \(scripting: none\)/);
  assert.match(css, /\.intro \{[^}]*animation: intro-failsafe 1ms 9s forwards;/, 'a failsafe hides the entrance if the script never runs');
  assert.match(css, /\.intro \{ animation: intro-failsafe 1ms 9s forwards !important; \}/, 'and reduced motion keeps it');
  webpSize('img/signature.webp');
});

test('the Ronaldo section says it is not an advertisement and has its pictures', () => {
  const home = read('js/views/home.js');
  assert.ok(home.includes('rəsmi əməkdaşlıq və ya reklam deyil'));
  assert.deepEqual(webpSize('img/ronaldo/ronaldo-7.webp'), [1800, 1000]);
  assert.deepEqual(webpSize('img/ronaldo/ronaldo-7-tall.webp'), [900, 1125]);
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

test('a game card opens the game itself, not a page about it', async () => {
  const { TABLE_GAMES } = await import('../js/ui/games.js');
  const play = read('js/views/play.js');
  assert.ok(TABLE_GAMES.length > 0);
  for (const g of TABLE_GAMES) {
    assert.ok(new RegExp(`^ {2}'?${g.slug}'?: \\{`, 'm').test(play), `${g.slug} needs an entry in js/views/play.js`);
    assert.ok(g.title && g.summary, `${g.slug} needs a title and a summary`);
  }
  assert.ok(read('js/ui/games.js').includes('#/oyna/'), 'cards link to the game');
});

test('the site says "siz" to the visitor, never "sən"', () => {
  const informal = /(?<![\p{L}])(?:sən(?:in|ə|i|dən|də|inlə|indir)?|\p{L}+(?:ırsan|irsən|ursan|ürsən|yırsan|yirsən)|(?:edə |\p{L}+ )?bilərsən|istəsən|əminsən)(?![\p{L}])/iu;
  const files = [...frontendFiles(), ...walk('api'), ...walk('pages'), 'index.html', 'scripts/pages/build.mjs'];
  for (const f of files) {
    read(f).split('\n').forEach((line, i) => {
      if (/^\s*(?:\/\/|\*|\/\*)/.test(line)) return;
      assert.ok(!informal.test(line), `${f}:${i + 1} speaks informally: ${line.trim().slice(0, 120)}`);
    });
  }
});

test('the tab bar of phones leads to pages that exist, and nothing sticky hides behind it', () => {
  const layout = read('js/ui/layout.js');
  const main = read('js/main.js');
  assert.ok(read('index.html').includes('id="site-tabs"'));
  const tabs = layout.match(/const TABS = \[([\s\S]*?)\n\];/)[1];
  const paths = [...tabs.matchAll(/'#(\/[^']*)'/g)].map((m) => m[1]);
  assert.ok(paths.length >= 5, 'five tabs');
  for (const p of paths) {
    const name = p.replace(/\//g, '\\/');
    assert.ok(main.includes(`route(/^${name}$/`) || main.includes(`route(/^${name}\\/?$/`), `${p} has no route in js/main.js`);
  }
  const css = read('css/style.css');
  for (const cls of ['uc-bar-box', 'uc-shelf-bar-box']) {
    assert.ok(new RegExp(`\\.${cls} \\{[^}]*position: sticky; bottom: calc\\(var\\(--tabs-h\\)`).test(css), `.${cls} must stand above the tab bar`);
  }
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
