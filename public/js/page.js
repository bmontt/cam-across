// What every page starts with: theme, the glyph field behind the top band, page transitions, offline use, the manifest.
import { ambient } from './ambient.js';
import { initTheme } from './theme.js';
import { wireTransitions, pageIn } from './transitions.js';
import { nyToday } from './dates.js';

/** Start the shared parts of a page. Call once, before the page's own content loads. */
export function initPage() {
  initTheme();
  ambient(document.querySelector('.bar'));
  wireTransitions();
  pageIn();
  offline().catch(() => {}); // an enhancement: a page without it still works
  // the animation lab: a temporary tool, loaded only with ?lab=on (docs/animation-lab.md)
  if (new URLSearchParams(location.search).get('lab') === 'on') import('./lab.js');
}

let manifestPromise;
/** The manifest of every puzzle (fetched once). */
export function loadManifest() {
  manifestPromise ||= fetch('/puzzles/manifest.json').then((r) => {
    if (!r.ok) throw new Error('manifest missing');
    return r.json();
  });
  return manifestPromise;
}

/** True on a machine's own address, where a cache would hide the files the developer just changed. */
export function isDevHost(hostname) {
  return /^(localhost|127\.0\.0\.1|\[::1\])$|\.(localhost|test)$/.test(hostname);
}

/** How many of the coming puzzles a device keeps for offline use. */
const KEEP_AHEAD = 7;

/**
 * Install the service worker (sw.js) so the site opens offline, and tell it which puzzles to keep:
 * the manifest, the one on screen and the next few. On a development host it stays off, and removes
 * itself and its caches if an earlier ?sw=on left one, unless the URL has ?sw=on.
 */
async function offline() {
  if (!('serviceWorker' in navigator)) return;
  if (isDevHost(location.hostname) && new URLSearchParams(location.search).get('sw') !== 'on') {
    for (const reg of await navigator.serviceWorker.getRegistrations()) await reg.unregister();
    for (const name of await caches.keys()) if (name.startsWith('cam-across-')) await caches.delete(name);
    return;
  }
  await new Promise((resolve) => (document.readyState === 'complete' ? resolve() : addEventListener('load', resolve, { once: true })));
  const registration = await navigator.serviceWorker.register('/sw.js').catch(() => null);
  if (!registration) return;
  const [manifest, worker] = await Promise.all([loadManifest().catch(() => null), navigator.serviceWorker.ready.then((r) => r.active)]);
  if (!manifest || !worker) return;
  const today = nyToday();
  const shown = new URLSearchParams(location.search).get('date');
  const ahead = manifest.puzzles.filter((p) => p.date >= today).slice(0, KEEP_AHEAD).map((p) => p.date);
  worker.postMessage({ type: 'keep', paths: ['/puzzles/manifest.json', ...[shown, ...ahead].filter(Boolean).map((d) => `/puzzles/${d}.json`)] });
}
