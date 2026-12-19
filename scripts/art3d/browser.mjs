// A headless Edge or Chrome with the graphics card switched on, driven over
// the DevTools protocol. Nothing to install: Node's own WebSocket talks to it.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BROWSERS = [process.env.BROWSER_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'];

/** Opens a blank page; run(code) evaluates code in it and returns its value. */
export async function openBrowser({ angle = process.env.ART_ANGLE || 'vulkan', args = [] } = {}) {
  const exe = BROWSERS.find((p) => p && existsSync(p));
  if (!exe) throw new Error('Needs Edge or Chrome; set BROWSER_PATH.');
  const dir = mkdtempSync(join(tmpdir(), 'art3d-'));
  const child = spawn(exe, ['--headless=new', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${dir}`, '--remote-debugging-port=0',
    `--use-angle=${angle}`, '--ignore-gpu-blocklist', '--enable-gpu', '--force_high_performance_gpu', '--disable-gpu-watchdog', ...args, 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'] });
  const stop = () => child.kill();
  process.once('exit', stop); // an error must not leave a browser behind
  const ended = new Promise((ok) => { child.once('exit', () => { process.off('exit', stop); ok(); }); });
  const root = await new Promise((ok, fail) => {
    let text = '';
    child.stderr.on('data', (d) => { text += d; const m = text.match(/ws:\/\/[^/\s]+/); if (m) ok(m[0].replace('ws:', 'http:')); });
    child.once('error', fail);
    setTimeout(() => fail(new Error(`The browser did not start. ${text.slice(0, 400)}`)), 30000).unref();
  });
  const page = (await (await fetch(`${root}/json`)).json()).find((t) => t.type === 'page');
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, fail) => { socket.onopen = ok; socket.onerror = fail; });
  let last = 0; const waiting = new Map(); const listeners = [];
  const drop = (why) => { for (const { fail } of waiting.values()) fail(new Error(why)); waiting.clear(); };
  socket.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (!msg.id) { listeners.forEach((fn) => fn(msg)); return; }
    const w = waiting.get(msg.id); waiting.delete(msg.id);
    if (msg.error) w.fail(new Error(msg.error.message)); else w.ok(msg.result);
  };
  socket.onclose = () => drop('The browser closed.');
  const send = (method, params = {}) => new Promise((ok, fail) => { waiting.set(++last, { ok, fail }); socket.send(JSON.stringify({ id: last, method, params })); });
  return {
    send,
    on: (fn) => listeners.push(fn),
    async run(code) {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    },
    async close() {
      try { await send('Browser.close'); } catch { child.kill(); }
      await Promise.race([ended, new Promise((ok) => { setTimeout(ok, 4000).unref(); })]);
      try { rmSync(dir, { recursive: true, force: true, maxRetries: 6, retryDelay: 250 }); } catch { /* the profile is still held; the system clears it */ }
    },
  };
}
