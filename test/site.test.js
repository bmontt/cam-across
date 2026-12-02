// The site's wrapping: the link preview, the install files, the 404 page, the host headers, and
// the service worker (its file list against the files the pages load, and its caching rules).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from '../scripts/lib/bank.js';
import { isDevHost } from '../public/js/page.js';

const PUBLIC = path.join(ROOT, 'public');
const read = (file) => readFileSync(path.join(PUBLIC, file), 'utf8');
const PAGES = readdirSync(PUBLIC).filter((f) => f.endsWith('.html'));
const meta = (html, key) => new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`).exec(html)?.[1];
const pngSize = (file) => {
  const b = readFileSync(path.join(PUBLIC, file));
  assert.equal(b.subarray(1, 4).toString(), 'PNG', `${file} is a PNG`);
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), bytes: b.length };
};

test('the pages are index, archive, about and 404', () => {
  assert.deepEqual([...PAGES].sort(), ['404.html', 'about.html', 'archive.html', 'index.html', 'privacy.html']);
});

test('every page carries the link preview, and all pages share one image', () => {
  const images = new Set();
  for (const page of PAGES) {
    const html = read(page);
    for (const key of ['description', 'og:title', 'og:description', 'og:type', 'og:image', 'og:image:alt']) assert.ok(meta(html, key), `${page} has ${key}`);
    assert.equal(meta(html, 'twitter:card'), 'summary_large_image', page);
    assert.equal(meta(html, 'og:title'), /<title>([^<]*)<\/title>/.exec(html)[1].replace(/ — a crossword a day$/, ''), `${page}: the preview title is the page title`);
    images.add(meta(html, 'og:image'));
  }
  assert.equal(images.size, 1, 'one og:image everywhere, so the domain changes in one pass');
  const [image] = images;
  const file = image.replace(/^https?:\/\/[^/]+/, '');
  assert.ok(existsSync(path.join(PUBLIC, file)), `${image} is a file in public/`);
  const { width, height, bytes } = pngSize(file);
  assert.deepEqual([width, height], [1200, 630]);
  assert.ok(bytes < 300 * 1024, `the image is ${Math.round(bytes / 1024)} KB`);
  for (const page of PAGES) {
    const html = read(page);
    assert.equal(+meta(html, 'og:image:width'), width, page);
    assert.equal(+meta(html, 'og:image:height'), height, page);
  }
});

test('the web manifest names the app, uses the light theme and points at real icons', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  const light = /:root \{[^}]*--bg: (#[0-9a-f]{6})/.exec(read('css/site.css'))[1];
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.name && manifest.short_name);
  assert.equal(manifest.background_color, light);
  assert.equal(manifest.theme_color, light);
  assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'));
  for (const icon of manifest.icons) {
    const { width, height } = pngSize(icon.src.slice(1));
    assert.equal(icon.sizes, `${width}x${height}`, icon.src);
  }
  assert.deepEqual(manifest.icons.map((i) => i.sizes).filter((s, k, all) => all.indexOf(s) === k).sort(), ['192x192', '512x512']);
});

test('every page links the manifest and the touch icon, and the icon is 180 px', () => {
  for (const page of PAGES) {
    const html = read(page);
    assert.ok(html.includes('<link rel="manifest" href="/manifest.webmanifest">'), `${page} links the manifest`);
    const touch = /<link rel="apple-touch-icon" href="([^"]+)"/.exec(html)?.[1];
    assert.ok(touch, `${page} has a touch icon`);
    const { width, height } = pngSize(touch.slice(1));
    assert.deepEqual([width, height], [180, 180]);
  }
});

test('the 404 page has the shared header, the page scripts and links to today and the archive', () => {
  const header = (html) => /<header class="bar">[\s\S]*?<\/header>/.exec(html)[0];
  assert.equal(header(read('404.html')), header(read('archive.html')));
  const html = read('404.html');
  assert.ok(html.includes('<script src="/js/boot.js"></script>'));
  assert.ok(html.includes("from '/js/page.js'"));
  assert.ok(html.includes('href="/"') && html.includes('href="/archive"'));
  assert.ok(!/(?:src|href)="(?!\/|https?:)/.test(html.replace(/<a [^>]*href="#[^"]*"/g, '')), 'every address is root-relative, since the page answers any path');
});

test('vercel.json keeps clean URLs, which serve the 404 page for unknown paths, and sets the headers', () => {
  const config = JSON.parse(readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  assert.equal(config.cleanUrls, true);
  assert.equal(config.outputDirectory, 'public');
  const headers = (source) => Object.fromEntries(config.headers.find((h) => h.source === source).headers.map((h) => [h.key, h.value]));
  assert.match(headers('/sw.js')['Cache-Control'], /max-age=0/);
  assert.equal(headers('/manifest.webmanifest')['Content-Type'], 'application/manifest+json');
  for (const page of ['archive', 'about']) assert.ok(existsSync(path.join(PUBLIC, `${page}.html`)), `/${page} resolves to ${page}.html`);
});

test('only a machine\'s own address counts as a development host', () => {
  for (const host of ['localhost', '127.0.0.1', '[::1]', 'cam.localhost', 'site.test']) assert.ok(isDevHost(host), host);
  for (const host of ['camacross.com', 'cam-across.vercel.app', 'mytest.com', 'localhost.example.com', '10.0.0.5']) assert.ok(!isDevHost(host), host);
});

// ── the service worker ──

const swSource = read('sw.js');
const SHELL_CACHE = `cam-across-shell-${/const VERSION = (\d+)/.exec(swSource)[1]}`;

/** Every file the three pages load at start: their styles, scripts and manifest, the scripts' static imports, and the scenes. */
function shellFromDisk() {
  const files = new Set(['/', '/archive', '/about', '/manifest.webmanifest']);
  const walk = (url) => {
    if (files.has(url)) return;
    files.add(url);
    if (!url.endsWith('.js')) return;
    for (const m of read(url).matchAll(/^\s*(?:import|export)\b[^'"\n]*?from\s+['"](\.[^'"]+)['"]|^import\s+['"](\.[^'"]+)['"]/gm)) {
      walk(path.posix.join(path.posix.dirname(url), m[1] ?? m[2]));
    }
  };
  for (const page of ['index', 'archive', 'about']) {
    const html = read(`${page}.html`);
    for (const m of html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)) files.add(m[1]);
    for (const m of html.matchAll(/<script[^>]* src="([^"]+)"/g)) walk(m[1]);
  }
  walk('/js/scenes/index.js'); // the scenes: the engine imports them on demand, on every page with the scene on
  return [...files].sort();
}

test('sw.js precaches exactly the files the pages load at start', () => {
  const listed = Function(`return (${/const SHELL = (\[[\s\S]*?\n\]);/.exec(swSource)[1]});`)();
  assert.equal(new Set(listed).size, listed.length, 'no file is listed twice');
  const disk = shellFromDisk();
  assert.deepEqual(disk.filter((f) => !listed.includes(f)), [], 'loaded by a page, missing from SHELL in sw.js');
  assert.deepEqual(listed.filter((f) => !disk.includes(f)), [], 'in SHELL in sw.js, loaded by no page');
  for (const file of listed.filter((f) => f.includes('.'))) assert.ok(statSync(path.join(PUBLIC, file)).isFile(), `${file} exists`);
});

/** sw.js in a sandbox with a fake network and fake caches. */
function worker() {
  const origin = 'https://cam.test';
  const href = (k) => new URL(typeof k === 'string' ? k : k.url, origin).href;
  const listeners = {}, stores = new Map(), calls = [];
  const net = { online: true, status: 200, slow: false, tag: 'network' };
  class FakeResponse {
    constructor(body, { status = 200 } = {}) { this.body = body; this.status = status; this.ok = status >= 200 && status < 300; }
    clone() { return this; }
    async text() { return this.body; }
  }
  class FakeRequest {
    constructor(input, init = {}) {
      const from = typeof input === 'string' ? { url: href(input) } : input;
      this.url = from.url;
      this.method = from.method ?? 'GET';
      this.mode = init.mode ?? from.mode ?? 'cors';
      this.cache = init.cache ?? from.cache ?? 'default';
      this.headers = from.headers ?? { has: () => false };
    }
  }
  const fakeFetch = async (input, init) => {
    const request = input instanceof FakeRequest ? input : new FakeRequest(input, init);
    calls.push(request);
    if (net.slow) await new Promise((resolve) => setTimeout(resolve, 20));
    if (!net.online) throw new TypeError('offline');
    return new FakeResponse(`${net.tag}:${request.url}`, { status: net.status });
  };
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      match: async (k) => m.get(href(k)),
      put: async (k, r) => { m.set(href(k), r); },
      add: async (request) => { m.set(href(request), await fakeFetch(request)); },
    };
  };
  const sandbox = {
    self: {
      addEventListener: (type, fn) => { listeners[type] = fn; },
      location: { origin },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    },
    caches: { open, keys: async () => [...stores.keys()], delete: async (n) => stores.delete(n) },
    fetch: fakeFetch, Request: FakeRequest, Response: FakeResponse, URL, Promise, Date, Number, String,
    setTimeout: (fn, ms, value) => { if (net.slow) fn(value); },
  };
  vm.runInNewContext(swSource, sandbox);
  /** Fire an event; returns what the worker answered (respondWith) and awaited (waitUntil). */
  const fire = async (type, event) => {
    const waits = [];
    let answer;
    listeners[type]({ ...event, respondWith: (p) => { answer = p; }, waitUntil: (p) => waits.push(p) });
    await Promise.allSettled(waits);
    return answer;
  };
  const get = (url, mode = 'cors') => ({ request: new FakeRequest(url, { mode }) });
  return { net, stores, calls, fire, get, open, href };
}

test('a request is answered from the network, with revalidation, and the answer is kept', async () => {
  const sw = worker();
  const res = await sw.fire('fetch', sw.get('/puzzles/manifest.json'));
  assert.equal(await res.text(), 'network:https://cam.test/puzzles/manifest.json');
  assert.equal(sw.calls.at(-1).cache, 'no-cache');
  assert.equal((await (await sw.open('cam-across-puzzles')).match('/puzzles/manifest.json')).body, res.body);
});

test('the network wins over the cache while it answers: a new day is never hidden', async () => {
  const sw = worker();
  await (await sw.open('cam-across-puzzles')).put('/puzzles/manifest.json', { ok: true, text: async () => 'old' });
  const res = await sw.fire('fetch', sw.get('/puzzles/manifest.json'));
  assert.match(await res.text(), /^network:/);
});

test('offline, the kept copy answers; with no copy the request fails', async () => {
  const sw = worker();
  await sw.fire('fetch', sw.get('/js/store.js'));
  sw.net.online = false;
  assert.equal(await (await sw.fire('fetch', sw.get('/js/store.js'))).text(), 'network:https://cam.test/js/store.js');
  await assert.rejects(sw.fire('fetch', sw.get('/puzzles/2027-10-31.json')));
});

test('a slow network gives way to the kept copy', async () => {
  const sw = worker();
  await sw.fire('fetch', sw.get('/css/site.css'));
  sw.net.slow = true;
  sw.net.tag = 'newer';
  const res = await sw.fire('fetch', sw.get('/css/site.css'));
  assert.equal(await res.text(), 'network:https://cam.test/css/site.css');
});

test('a page is kept by its path, so any ?date= opens the kept page offline', async () => {
  const sw = worker();
  await sw.fire('fetch', sw.get('/?date=2026-12-25&preview=on&sw=on', 'navigate'));
  sw.net.online = false;
  const res = await sw.fire('fetch', sw.get('/?date=2027-03-01', 'navigate'));
  assert.equal(await res.text(), 'network:https://cam.test/?date=2026-12-25&preview=on&sw=on');
  assert.equal([...sw.stores.get(SHELL_CACHE).keys()].join(), 'https://cam.test/');
});

test('a failed answer is passed on and not kept', async () => {
  const sw = worker();
  sw.net.status = 404;
  const res = await sw.fire('fetch', sw.get('/nowhere'));
  assert.equal(res.status, 404);
  assert.equal(await (await sw.open(SHELL_CACHE)).match('/nowhere'), undefined);
});

test('the worker leaves other methods, other sites and the functions of /api alone', async () => {
  const sw = worker();
  assert.equal(await sw.fire('fetch', { request: { ...sw.get('/x').request, method: 'POST' } }), undefined);
  assert.equal(await sw.fire('fetch', sw.get('https://elsewhere.test/x')), undefined);
  for (const api of ['/api/config', '/api/progress', '/api/session']) assert.equal(await sw.fire('fetch', sw.get(api)), undefined, `${api} goes to the network, uncached`);
  assert.equal(await sw.fire('fetch', { request: { ...sw.get('/x').request, headers: { has: (n) => n === 'range' } } }), undefined);
});

test('install keeps the whole shell, fetched fresh', async () => {
  const sw = worker();
  await sw.fire('install', {});
  const listed = Function(`return (${/const SHELL = (\[[\s\S]*?\n\]);/.exec(swSource)[1]});`)();
  assert.equal(sw.calls.length, listed.length);
  assert.ok(sw.calls.every((r) => r.cache === 'reload'));
  assert.equal(sw.stores.get(SHELL_CACHE).size, listed.length);
});

test('activate removes old shells and keeps the current shell and every puzzle', async () => {
  const sw = worker();
  for (const name of ['cam-across-shell-0', SHELL_CACHE, 'cam-across-puzzles', 'other-app']) await sw.open(name);
  await sw.fire('activate', {});
  assert.deepEqual([...sw.stores.keys()].sort(), ['cam-across-puzzles', SHELL_CACHE, 'other-app']);
});

test('the page can ask the worker to keep puzzles; only puzzle files are kept, and kept ones are not fetched again', async () => {
  const sw = worker();
  await sw.fire('message', { data: { type: 'keep', paths: ['/puzzles/2026-12-25.json', '/puzzles/manifest.json', '/js/store.js', '/puzzles/../x.json'] } });
  const puzzles = sw.stores.get('cam-across-puzzles');
  assert.deepEqual([...puzzles.keys()].sort(), ['https://cam.test/puzzles/2026-12-25.json', 'https://cam.test/puzzles/manifest.json']);
  const before = sw.calls.filter((c) => c.url.includes('/puzzles/')).length;
  await sw.fire('message', { data: { type: 'keep', paths: ['/puzzles/2026-12-25.json'] } });
  assert.equal(sw.calls.filter((c) => c.url.includes('/puzzles/')).length, before);
});
