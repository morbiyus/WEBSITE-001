// The pages search engines can find (scripts/pages/build.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { files, PAGES, SITE } from '../scripts/pages/build.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (f) => readFileSync(root + f, 'utf8').replace(/\r\n/g, '\n');
const config = JSON.parse(read('vercel.json'));

test('the written pages, sitemap and robots.txt are what the script makes now', () => {
  for (const [path, text] of files()) assert.equal(read(path), text, `${path} is out of date: node scripts/pages/build.mjs`);
});

test('every page is deployed under its own address, before the catch-all route', () => {
  const statics = config.builds.filter((b) => b.use === '@vercel/static').map((b) => b.src);
  for (const g of ['pages/*.html', 'sitemap.xml', 'robots.txt']) assert.ok(statics.includes(g), `${g} is deployed`);
  // With cleanUrls Vercel stores a page without .html, and a route to the .html name is a 404.
  assert.equal(config.cleanUrls, true);
  const last = config.routes.findIndex((r) => r.dest === '/$1');
  for (const { slug } of PAGES) {
    const at = config.routes.findIndex((r) => r.src === `/${slug}` && r.dest === `/pages/${slug}`);
    assert.ok(at >= 0 && at < last, `/${slug} is routed`);
    assert.ok(read('sitemap.xml').includes(`<loc>${SITE}/${slug}</loc>`));
    assert.ok(read('js/ui/layout.js').includes(`href: '/${slug}'`), `the footer links to /${slug}`);
  }
});

test('each page has its own title, description and one heading, and keeps the CSP', () => {
  const seen = new Set();
  for (const { slug, game } of PAGES) {
    const html = read(`pages/${slug}.html`);
    const title = /<title>([^<]+)<\/title>/.exec(html)[1];
    const description = /name="description" content="([^"]+)"/.exec(html)[1];
    assert.ok(title.length <= 70 && description.length <= 160, `${slug}: ${title.length}, ${description.length}`);
    assert.ok(!seen.has(title)); seen.add(title);
    assert.equal(html.split('<h1>').length, 2);
    assert.ok(html.includes(`href="/#/oyna/${game}"`));
    assert.ok(existsSync(root + `img/covers/${game}.jpg`));
    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>|\son[a-z]+=|\sstyle=|<style/i.test(html), 'no inline script or style');
  }
});

test('shared links have a picture', () => {
  assert.ok(existsSync(root + 'img/og.jpg'));
  assert.ok(read('index.html').includes(`<meta property="og:image" content="${SITE}/img/og.jpg">`));
});
