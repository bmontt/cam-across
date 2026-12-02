// The service worker: the site opens offline, and a change that is deployed reaches the next load.
// Every same-site request goes to the network first, with a revalidation of the browser's own cache, and
// falls back to the copy kept here when the network fails or takes longer than SLOW_MS. Nothing is
// served stale while the network answers, so a new day or a new file is never hidden. The functions
// under /api are not touched: they are never cached and have no fallback.
// Two caches: the shell (pages, styles, scripts; replaced when VERSION changes) and the puzzles
// (kept for good, so a puzzle that was opened once stays openable). test/site.test.js checks SHELL
// against the files the pages load.

const VERSION = 2; // bump to throw away the cached shell
const SHELL_CACHE = `cam-across-shell-${VERSION}`;
const PUZZLE_CACHE = 'cam-across-puzzles';
const SLOW_MS = 4000;
const SHELL_CHECK_MS = 24 * 3600 * 1000; // how often the shell is revalidated in the background
const CHECKED = '/.shell-checked'; // the shell cache's own note of that time
const PUZZLE_URL = /^\/puzzles\/(\d{4}-\d{2}-\d{2}|manifest)\.json$/;

const SHELL = [
  '/', '/archive', '/about', '/manifest.webmanifest',
  '/css/about.css', '/css/pages.css', '/css/rail.css', '/css/site.css', '/css/transitions.css',
  '/js/about.js', '/js/accessories.js', '/js/account.js', '/js/ambient-field-2d.js', '/js/ambient-field.js', '/js/ambient.js', '/js/archive.js',
  '/js/ascii.js', '/js/boot.js', '/js/celebrate.js', '/js/dates.js', '/js/game.js', '/js/page.js', '/js/palette.js',
  '/js/rail.js', '/js/solver.js', '/js/stats.js', '/js/store.js', '/js/sync.js', '/js/theme.js', '/js/transitions.js', '/js/ui.js',
  '/js/scenes/christmas-eve.js', '/js/scenes/christmas.js', '/js/scenes/columbus-day.js', '/js/scenes/day-clay.js',
  '/js/scenes/day-copper.js', '/js/scenes/day-harbor.js', '/js/scenes/day-indigo.js', '/js/scenes/day-lavender.js',
  '/js/scenes/day-moss.js', '/js/scenes/day-ochre.js', '/js/scenes/day-pine.js', '/js/scenes/day-plum.js',
  '/js/scenes/day-rose.js', '/js/scenes/day-sage.js', '/js/scenes/depth.js', '/js/scenes/easter.js', '/js/scenes/field.js',
  '/js/scenes/halloween.js', '/js/scenes/independence-day.js', '/js/scenes/index.js', '/js/scenes/juneteenth.js',
  '/js/scenes/kit.js', '/js/scenes/labor-day.js', '/js/scenes/memorial-day.js', '/js/scenes/mlk-day.js',
  '/js/scenes/mood-film.js', '/js/scenes/mood-food.js', '/js/scenes/mood-home.js', '/js/scenes/mood-mathcs.js',
  '/js/scenes/mood-music.js', '/js/scenes/mood-puzzles.js', '/js/scenes/mood-science.js', '/js/scenes/mood-sport.js',
  '/js/scenes/mood-travel.js', '/js/scenes/mood-world.js', '/js/scenes/new-years-day.js',
  '/js/scenes/new-years-eve.js', '/js/scenes/presidents-day.js', '/js/scenes/st-patricks-day.js',
  '/js/scenes/thanksgiving.js', '/js/scenes/valentines-day.js', '/js/scenes/veterans-day.js',
];

const isPuzzle = (url) => url.pathname.startsWith('/puzzles/');
/** A page is stored under its path alone: the query (?date=…) changes the puzzle, not the page. */
const keyOf = (request, url) => (request.mode === 'navigate' ? url.pathname : request.url);

async function precache() {
  const cache = await caches.open(SHELL_CACHE);
  await Promise.all(SHELL.map((path) => cache.add(new Request(path, { cache: 'reload' }))));
}

/** Fetch the shell again, with revalidation, once a day: files that the visitor did not open still follow a deploy. */
async function refreshShell() {
  const cache = await caches.open(SHELL_CACHE);
  const note = await cache.match(CHECKED);
  if (note && Date.now() - Number(await note.text()) < SHELL_CHECK_MS) return;
  await cache.put(CHECKED, new Response(String(Date.now())));
  await Promise.all(SHELL.map(async (path) => {
    const res = await fetch(path, { cache: 'no-cache' }).catch(() => null);
    if (res?.ok) await cache.put(path, res);
  }));
}

/** Keep the puzzle files that the page names (the manifest, the puzzle on screen, the next few days), so they open offline. */
async function keepPuzzles(paths) {
  const cache = await caches.open(PUZZLE_CACHE);
  for (const path of paths.filter((p) => PUZZLE_URL.test(p))) {
    if (await cache.match(path)) continue;
    const res = await fetch(path, { cache: 'no-cache' }).catch(() => null);
    if (res?.ok) await cache.put(path, res);
  }
}

/**
 * The network's answer, kept in the cache; the cached copy if the network fails or is slow.
 * @param {FetchEvent} event
 * @param {URL} url
 */
async function networkFirst(event, url) {
  const { request } = event;
  const cache = await caches.open(isPuzzle(url) ? PUZZLE_CACHE : SHELL_CACHE);
  const key = keyOf(request, url);
  // a navigation keeps its own redirect rules; every other request is revalidated with the server
  const network = fetch(request.mode === 'navigate' ? request : new Request(request, { cache: 'no-cache' })).then((res) => {
    if (res.ok) cache.put(key, res.clone());
    return res;
  });
  event.waitUntil(network.catch(() => {}));
  const cached = await cache.match(key);
  if (!cached) return network;
  const slow = new Promise((resolve) => setTimeout(resolve, SLOW_MS, cached));
  return Promise.race([network, slow]).catch(() => cached);
}

self.addEventListener('install', (event) => event.waitUntil(precache().then(() => self.skipWaiting())));

self.addEventListener('activate', (event) => event.waitUntil(
  caches.keys()
    .then((names) => Promise.all(names.filter((n) => n.startsWith('cam-across-shell-') && n !== SHELL_CACHE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()),
));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('range') || url.pathname.startsWith('/api/')) return; // the functions of api/ always go to the network
  event.respondWith(networkFirst(event, url));
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'keep') event.waitUntil(Promise.all([keepPuzzles(event.data.paths ?? []), refreshShell()]));
});
