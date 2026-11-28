// Drives a headless Chromium-based browser (Edge or Chrome) over the DevTools protocol, and serves
// the repository to it. No packages needed: Node 22 or newer has WebSocket and fetch built in.

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };

/** Serve the repository on a free local port. Returns { url, close }. */
export function serve() {
  const server = createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.resolve(ROOT, rel);
    if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() })));
}

/** Path of a Chromium-based browser: PAPERCRAFT_BROWSER, or the usual places for Edge and Chrome. */
export function findBrowser() {
  const candidates = [
    process.env.PAPERCRAFT_BROWSER,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge',
  ];
  return candidates.find((p) => p && existsSync(p)) || null;
}

/**
 * Start the browser and connect to it.
 * @param {{ width?: number, height?: number, shots?: string }} options  `shots`: folder for screenshots
 */
export async function launch({ width = 1440, height = 880, shots } = {}) {
  const exe = findBrowser();
  if (!exe) throw new Error('No Chromium-based browser found. Set PAPERCRAFT_BROWSER to the path of Edge or Chrome.');
  const profile = mkdtempSync(path.join(tmpdir(), 'papercraft-test-'));
  if (shots) mkdirSync(shots, { recursive: true });
  const proc = spawn(exe, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${width},${height}`,
    '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', 'about:blank',
  ], { stdio: 'ignore' });

  // the browser writes the port it chose into its profile folder
  let port = null;
  for (let i = 0; i < 100 && !port; i++) {
    await new Promise((r) => setTimeout(r, 100));
    try { port = Number(readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]); } catch { /* not there yet */ }
  }
  let target = null;
  for (let i = 0; i < 50 && port && !target; i++) {
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  if (!target) { proc.kill(); throw new Error('The browser did not start.'); }

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const waiting = new Map(), problems = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && waiting.has(msg.id)) {
      const { res, rej } = waiting.get(msg.id);
      waiting.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message)); else res(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      problems.push('exception: ' + (d.exception && d.exception.description ? d.exception.description : d.text));
    } else if (msg.method === 'Runtime.consoleAPICalled' && (msg.params.type === 'error' || msg.params.type === 'warning')) {
      problems.push(`console.${msg.params.type}: ` + msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      problems.push(`${msg.params.entry.source}: ${msg.params.entry.text} ${msg.params.entry.url || ''}`);
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => { waiting.set(++id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
  for (const domain of ['Runtime', 'Page', 'Log', 'Network']) await send(domain + '.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true }); // always the files as they are on disk
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const b = {
    /** Errors and warnings the page wrote to the console. A clean run leaves this empty. */
    problems, sleep, send,
    async open(url, wait = 900) { await send('Page.navigate', { url }); await sleep(wait); },
    /** Run an expression in the page and return its value. */
    async js(expression) {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error('in page: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text) + '\n  ' + expression.slice(0, 200));
      return r.result.value;
    },
    async shot(name) {
      if (!shots) return null;
      const file = path.join(shots, name + '.png');
      writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
      return file;
    },
    async move(x, y) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 }); await sleep(30); },
    async press(x, y, modifiers = 0) { await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1, modifiers }); },
    async release(x, y, modifiers = 0) { await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1, modifiers }); },
    async click(x, y) { await b.move(x, y); await b.press(x, y); await b.release(x, y); await sleep(120); },
    async drag(x0, y0, x1, y1, { steps = 8, modifiers = 0 } = {}) {
      await b.move(x0, y0);
      await b.press(x0, y0, modifiers);
      for (let i = 1; i <= steps; i++) {
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + ((x1 - x0) * i) / steps, y: y0 + ((y1 - y0) * i) / steps, button: 'left', buttons: 1, modifiers });
        await sleep(15);
      }
      await b.release(x1, y1, modifiers);
      await sleep(150);
    },
    async wheel(x, y, deltaY) { await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY }); await sleep(120); },
    /** Press a key. modifiers: 1 Alt, 2 Ctrl, 4 Meta, 8 Shift. */
    async key(key, { code = key, modifiers = 0, vk } = {}) {
      const p = { key, code, modifiers, windowsVirtualKeyCode: vk };
      await send('Input.dispatchKeyEvent', { type: 'keyDown', ...p });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...p });
      await sleep(100);
    },
    /** Change the size of the screen, and whether it is a touch screen (a phone or tablet) or a desktop with a mouse. */
    async device({ width, height, touch = false }) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: touch ? 2 : 1, mobile: touch });
      await send('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 1 });
      await sleep(300);
    },
    /** Fingers on the screen: [[x, y], ...], one entry per finger. An empty list lifts them all. */
    async touch(type, points) { await send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) }); },
    async tap(x, y) { await b.touch('touchStart', [[x, y]]); await b.touch('touchEnd', []); await sleep(150); },
    async tapOn(selector) { const [x, y] = await b.at(selector); await b.tap(x, y); },
    /** One finger drags from one point to another. */
    async swipe(x0, y0, x1, y1, steps = 8) {
      await b.touch('touchStart', [[x0, y0]]);
      for (let i = 1; i <= steps; i++) await b.touch('touchMove', [[x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps]]);
      await b.touch('touchEnd', []);
      await sleep(150);
    },
    /** Two fingers, side by side around (cx, cy), go from `from` px apart to `to` px apart. `firstAt`: where the first finger lands instead. */
    async pinch(cx, cy, from, to, { steps = 8, firstAt } = {}) {
      const first = firstAt || [cx - from / 2, cy];
      await b.touch('touchStart', [first]);
      await b.touch('touchStart', [first, [cx + from / 2, cy]]);
      for (let i = 1; i <= steps; i++) {
        const d = from + ((to - from) * i) / steps;
        await b.touch('touchMove', [[cx - d / 2, cy], [cx + d / 2, cy]]);
      }
      await b.touch('touchEnd', [[cx + to / 2, cy]]);
      await b.touch('touchEnd', []);
      await sleep(150);
    },
    /** Centre and size of an element: [x, y, width, height]. */
    async at(selector) {
      const r = await b.js(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height]; })()`);
      if (!r) throw new Error('no element ' + selector);
      return r;
    },
    async clickOn(selector) { const [x, y] = await b.at(selector); await b.click(x, y); },
    async close() {
      try { await send('Browser.close'); } catch { /* already gone */ }
      ws.close();
      proc.kill();
      await sleep(300);
      try { rmSync(profile, { recursive: true, force: true }); } catch { /* the browser may still hold a file */ }
    },
  };
  return b;
}
