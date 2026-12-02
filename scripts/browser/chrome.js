// A minimal driver for headless Chrome over the DevTools protocol. No dependency: Node's own
// fetch and WebSocket (Node 22 or later). Used by the smoke test and the screenshot script.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];

/** The path of a Chrome or Chromium binary, or null. Set CHROME_PATH to choose one. */
export function findChrome() {
  return CANDIDATES.find((p) => p && existsSync(p)) ?? null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Start headless Chrome and open one page.
 * @param {{ width?: number, height?: number, scale?: number, mobile?: boolean, dark?: boolean, reducedMotion?: boolean, webgl?: boolean }} [view] `webgl: false` starts Chrome with no WebGL at all, so the page draws its scene with Canvas 2D
 * @returns {Promise<object>} a page: goto, evaluate, waitFor, type, press, click, screenshot, problems, close
 */
export async function openPage({ width = 1280, height = 800, scale = 1, mobile = false, dark = false, reducedMotion = false, webgl = true } = {}) {
  const chrome = findChrome();
  if (!chrome) throw new Error('Chrome was not found. Set CHROME_PATH.');
  const profile = mkdtempSync(path.join(tmpdir(), 'cam-chrome-'));
  const child = spawn(chrome, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${width},${height}`,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--no-sandbox',
    ...(webgl
      // software WebGL, so the glyph field in the top band draws in headless runs too
      ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
      : ['--disable-gpu', '--disable-3d-apis']),
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const close = () => { child.kill(); try { rmSync(profile, { recursive: true, force: true }); } catch { /* still in use */ } };

  try {
    // Chrome prints the DevTools address on stderr
    const port = await new Promise((resolve, reject) => {
      let text = '';
      const timer = setTimeout(() => reject(new Error('Chrome did not start')), 15000);
      child.stderr.on('data', (chunk) => {
        text += chunk;
        const m = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec(text);
        if (m) { clearTimeout(timer); resolve(+m[1]); }
      });
      child.on('exit', () => reject(new Error('Chrome stopped')));
    });
    let target;
    for (let i = 0; i < 50 && !target; i++) {
      target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
      if (!target) await sleep(100);
    }
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });

    let nextId = 0;
    const pending = new Map();
    const problems = [];
    ws.onmessage = (message) => {
      const d = JSON.parse(message.data);
      if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); return; }
      if (d.method === 'Runtime.exceptionThrown') problems.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
      if (d.method === 'Runtime.consoleAPICalled' && (d.params.type === 'error' || d.params.type === 'warning')) problems.push(d.params.args.map((a) => a.value ?? a.description).join(' '));
      if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') problems.push(`${d.params.entry.text} ${d.params.entry.url ?? ''}`.trim());
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, (d) => (d.error ? reject(new Error(`${method}: ${d.error.message}`)) : resolve(d.result)));
      ws.send(JSON.stringify({ id, method, params }));
    });

    await send('Runtime.enable');
    await send('Page.enable');
    await send('Log.enable');
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
    if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await send('Emulation.setEmulatedMedia', { features: [
      { name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' },
      { name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' },
    ] });

    /** Run an expression in the page; a promise is awaited; the value comes back as JSON. */
    const evaluate = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    /** Wait until an expression is truthy. */
    const waitFor = async (expression, { timeout = 8000, what = expression } = {}) => {
      const end = Date.now() + timeout;
      for (;;) {
        const v = await evaluate(expression).catch(() => false);
        if (v) return v;
        if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
        await sleep(50);
      }
    };
    const key = async (params) => {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', ...params });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...params });
    };

    return {
      evaluate,
      waitFor,
      sleep,
      /** Console errors, warnings and uncaught exceptions so far. */
      problems,
      async goto(url) {
        await send('Page.navigate', { url });
        await waitFor('document.readyState === "complete"', { what: `${url} to load` });
      },
      /** Type letters, one key each. */
      async type(text) {
        for (const ch of text) await key({ key: ch, text: ch, code: `Key${ch.toUpperCase()}`, windowsVirtualKeyCode: ch.toUpperCase().charCodeAt(0) });
      },
      /** Press a named key: Tab, Enter, Backspace, ArrowLeft … */
      async press(name) {
        const codes = { Tab: 9, Enter: 13, Backspace: 8, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };
        await key({ key: name, code: name, windowsVirtualKeyCode: codes[name] });
      },
      /** Click the centre of the first element that matches a selector. */
      async click(selector) {
        const at = await evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect(); return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
        if (!at) throw new Error(`no element ${selector}`);
        for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 });
      },
      /** A PNG of the viewport as a Buffer. */
      async screenshot() {
        return Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
      },
      close,
    };
  } catch (err) {
    close();
    throw err;
  }
}
