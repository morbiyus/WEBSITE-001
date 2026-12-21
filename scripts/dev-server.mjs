// VAZEDGAME — local development server (no Vercel CLI needed).
//
// Serves the static site and runs the API functions in-process, routed the
// same way as vercel.json. Point it at the TEST Supabase project:
//
//   SUPABASE_URL=https://<test-ref>.supabase.co SUPABASE_ANON_KEY=<test key> \
//     node scripts/dev-server.mjs            # http://localhost:3000
//
// Refuses to run against the production project.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PRODUCTION_REF = 'nfjypyddttyzeviqezqi';
if ((process.env.SUPABASE_URL || '').includes(PRODUCTION_REF)) {
  console.error('Refusing to run the dev server against the production project.');
  process.exit(2);
}

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.env.PORT || 3000);
const config = JSON.parse(await readFile(join(root, 'vercel.json'), 'utf8'));

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

// Headers from the catch-all header route in vercel.json.
const globalHeaders = (config.routes.find((r) => r.headers && r.src === '/(.*)') || {}).headers || {};
const apiRoutes = config.routes.filter((r) => r.dest && r.dest.startsWith('/api/'));
const pageRoutes = new Map(config.routes.filter((r) => r.dest && r.dest.startsWith('/pages/')).map((r) => [r.src, r.dest]));

async function serveStatic(pathname, res) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  if (pageRoutes.has(rel)) rel = `${pageRoutes.get(rel)}.html`; // cleanUrls: Vercel knows the pages without .html
  const file = normalize(join(root, rel));
  if (!file.startsWith(root) || rel.includes('/.') || rel.startsWith('/api/') || rel.startsWith('/scripts/') || rel.startsWith('/tests/') || rel.startsWith('/supabase/')) {
    res.statusCode = 404;
    return res.end('Not found');
  }
  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error('not a file');
    res.setHeader('Content-Type', TYPES[extname(file)] || 'application/octet-stream');
    res.end(await readFile(file));
  } catch {
    res.statusCode = 404;
    res.end('Not found');
  }
}

createServer(async (req, res) => {
  for (const [name, value] of Object.entries(globalHeaders)) res.setHeader(name, value);
  const url = new URL(req.url, `http://${req.headers.host}`);
  const route = apiRoutes.find((r) => new RegExp(`^${r.src}$`).test(url.pathname));
  if (route) {
    try {
      const mod = await import(pathToFileURL(join(root, route.dest)).href);
      req.query = Object.fromEntries(url.searchParams);
      await mod.default(req, res);
    } catch (err) {
      console.error('[dev-server]', err);
      if (!res.headersSent) res.statusCode = 500;
      res.end();
    }
    return;
  }
  return serveStatic(url.pathname, res);
}).listen(port, () => console.log(`VAZEDGAME dev server on http://localhost:${port}`));
