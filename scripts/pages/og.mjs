// VAZEDGAME — the picture shown when a link to the site is shared (img/og.jpg).
//   node scripts/pages/og.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { EAGLE_PATH, EAGLE_VIEWBOX } from '../../js/lib/dom.js';
import { openBrowser } from '../art3d/browser.mjs';

const root = new URL('../../', import.meta.url);
const data = (path, type) => `data:${type};base64,${readFileSync(new URL(path, root)).toString('base64')}`;
const font = (name) => data(`fonts/archivo-${name}-standard-normal.woff2`, 'font/woff2');
const cover = (slug) => `<img src="${data(`img/covers/${slug}.jpg`, 'image/jpeg')}">`;
const html = `<!DOCTYPE html><html lang="az"><meta charset="utf-8"><style>
@font-face { font-family: Archivo; src: url(${font('latin')}); font-weight: 100 900; font-stretch: 62% 125%; }
@font-face { font-family: Archivo; src: url(${font('latin-ext')}); font-weight: 100 900; font-stretch: 62% 125%; unicode-range: U+0100-02BA, U+1E00-1E9F; }
* { margin: 0; box-sizing: border-box; }
body { width: 1200px; height: 630px; overflow: hidden; background: #0B0806; color: #F3EBDC; font-family: Archivo; display: grid; grid-template-columns: 520px 1fr; }
.copy { padding: 0 0 0 64px; align-self: center; }
svg { width: 118px; fill: #D4AF37; display: block; }
h1 { font-size: 41px; font-weight: 480; font-stretch: 125%; letter-spacing: 0.16em; color: #E6C65A; margin: 26px 0 22px; }
p { font-size: 33px; line-height: 1.28; font-weight: 340; font-stretch: 108%; }
.shots { display: grid; grid-template-columns: repeat(3, 1fr); height: 630px; }
img { width: 100%; height: 630px; object-fit: cover; }
img:nth-child(2) { object-position: 22% 50%; }
</style><div class="copy"><svg viewBox="${EAGLE_VIEWBOX}"><path fill-rule="evenodd" d="${EAGLE_PATH}"/></svg>
<h1>VAZEDGAME</h1><p>Nərd, şahmat və domino.<br>Pulsuz, birbaşa brauzerdə.</p></div>
<div class="shots">${['nerd', 'sahmat', 'domino'].map(cover).join('')}</div></html>`;

const b = await openBrowser({ angle: 'd3d11', args: ['--hide-scrollbars'] });
await b.send('Page.enable');
await b.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
const { frameTree } = await b.send('Page.getFrameTree');
await b.send('Page.setDocumentContent', { frameId: frameTree.frame.id, html });
await b.send('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.decode())))', awaitPromise: true });
const { data: jpg } = await b.send('Page.captureScreenshot', { format: 'jpeg', quality: 86 });
writeFileSync(new URL('img/og.jpg', root), Buffer.from(jpg, 'base64'));
await b.close();
process.exit(0);
