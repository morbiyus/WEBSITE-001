// Files in and out. PNG is written here; WebP (and the rasterised emblem) come
// from a headless Edge or Chrome, so nothing has to be installed.
import { deflateSync, crc32 } from 'node:zlib';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const BROWSERS = [process.env.BROWSER_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'];

export function png({ w, h, data }) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    const at = y * (w * 4 + 1); raw[at] = y ? 2 : 0;
    for (let i = 0; i < w * 4; i++) raw[at + 1 + i] = y ? data[y * w * 4 + i] - data[(y - 1) * w * 4 + i] : data[i];
  }
  const chunk = (type, body) => {
    const b = Buffer.concat([Buffer.from(type), body]); const out = Buffer.alloc(b.length + 8);
    out.writeUInt32BE(body.length, 0); b.copy(out, 4); out.writeUInt32BE(crc32(b), b.length + 4); return out;
  };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 4 })), chunk('IEND', Buffer.alloc(0))]);
}

/** Runs `script` in a headless browser; what it hands to done(text) comes back. */
function inBrowser(script) {
  const exe = BROWSERS.find((p) => p && existsSync(p));
  if (!exe) throw new Error('Needs Edge or Chrome; set BROWSER_PATH.');
  const dir = mkdtempSync(join(tmpdir(), 'nard-art-')); const page = join(dir, 'page.html');
  writeFileSync(page, `<!doctype html><pre id=out></pre><script>const done=(t)=>{out.textContent='<<'+t+'>>'};${script}</script>`);
  return new Promise((ok, fail) => {
    execFile(exe, ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${join(dir, 'profile')}`, '--virtual-time-budget=20000', '--dump-dom', pathToFileURL(page).href],
      { maxBuffer: 1 << 28 }, (err, stdout) => {
        try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the browser still holds its profile */ }
        const found = /&lt;&lt;([^&]*)&gt;&gt;/.exec(stdout || '');
        if (found) ok(found[1]); else fail(err || new Error('The browser returned nothing.'));
      });
  });
}

/** WebP files for the pictures, in the same order. */
export async function webp(images, quality) {
  const sources = images.map((im) => `data:image/png;base64,${png(im).toString('base64')}`);
  const text = await inBrowser(`Promise.all(${JSON.stringify(sources)}.map((src)=>new Promise((ok)=>{const i=new Image();i.onload=()=>{const c=document.createElement('canvas');c.width=i.width;c.height=i.height;c.getContext('2d').drawImage(i,0,0);ok(c.toDataURL('image/webp',${quality}).split(',')[1])};i.src=src}))).then((all)=>done(all.join(' ')))`);
  return text.split(' ').map((t) => Buffer.from(t, 'base64'));
}

/** The emblem as a soft mask: (u, v) in 0..1 → 0..1. */
export async function emblem(path, viewBox) {
  const [, , vw, vh] = viewBox.split(' ').map(Number); const w = 640; const h = Math.round(w * vh / vw);
  const text = await inBrowser(`const c=document.createElement('canvas');c.width=${w};c.height=${h};const g=c.getContext('2d');g.filter='blur(1.4px)';g.scale(${w / vw},${h / vh});g.fill(new Path2D(${JSON.stringify(path)}),'evenodd');const d=g.getImageData(0,0,${w},${h}).data;let s='';for(let i=3;i<d.length;i+=4)s+=String.fromCharCode(d[i]);done(btoa(s))`);
  const mask = Buffer.from(text, 'base64');
  return (u, v) => {
    const x = Math.min(w - 1.001, Math.max(0, u * w - 0.5)); const y = Math.min(h - 1.001, Math.max(0, v * h - 0.5));
    const X = x | 0; const Y = y | 0; const a = x - X; const b = y - Y; const i = Y * w + X;
    return ((mask[i] * (1 - a) + mask[i + 1] * a) * (1 - b) + (mask[i + w] * (1 - a) + mask[i + w + 1] * a) * b) / 255;
  };
}
