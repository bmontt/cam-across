// Moving between pages.
// Click: the link gives a small push, the page (all but the header) breaks into glyphs from the
// click point, and its last swarm frame is handed to the next page through sessionStorage. The
// next page's js/boot.js redraws that frame before its first paint and holds the page
// content; the page's first assemble takes the swarm over and releases the hold in one task.
import { assemble, dissolve, reduced, releaseHold } from './ascii.js';

const HANDOFF = 'camacross:handoff';
const LEAVE_MS = 520;
let leaving = null; // { url, handle } while the page dissolves on its way out

function handOff(handle, at) {
  try {
    let p = handle.particles();
    const cap = 900;
    if (p.length > cap) { const step = p.length / cap; p = Array.from({ length: cap }, (_, k) => p[Math.floor(k * step)]); }
    const r1 = (v) => Math.round(v * 10) / 10;
    sessionStorage.setItem(HANDOFF, JSON.stringify({
      at: Date.now(), w: innerWidth, h: innerHeight, o: [Math.round(at.x), Math.round(at.y)],
      p: p.map(([x, y, size, ch, col, alpha]) => [r1(x), r1(y), r1(size), ch, col, Math.round(alpha * 100) / 100]),
    }));
  } catch { /* storage full or blocked: the next page assembles from its own swarm */ }
}

function press(el) {
  el.classList.add('ca-press');
  setTimeout(() => el.classList.remove('ca-press'), 180);
}

/** Warm the next page on intent (hover, touch, focus): its document, script and data. */
const warmed = new Set();
const specRules = typeof HTMLScriptElement !== 'undefined' && HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules');
function warm(a) {
  let url;
  try { url = new URL(a.getAttribute('href'), location.href); } catch { return; }
  if (url.origin !== location.origin) return;
  const add = (href) => {
    if (warmed.has(href)) return;
    warmed.add(href);
    const l = document.createElement('link');
    l.rel = 'prefetch';
    l.href = href;
    document.head.append(l);
  };
  if (!specRules) add(url.pathname + url.search); // Chrome prefetches documents from the speculation rules
  if (url.pathname === '/' || url.pathname === '/index.html') {
    add('/js/solver.js');
    const date = url.searchParams.get('date');
    if (/^\d{4}-\d{2}-\d{2}$/.test(date || '')) add(`/puzzles/${date}.json`);
  } else if (url.pathname === '/archive') add('/js/archive.js');
}

/** Take over same-site link clicks: dissolve this page, hand its swarm to the next one. */
export function wireTransitions() {
  const intent = (ev) => { const a = ev.target.closest && ev.target.closest('a[href]'); if (a) warm(a); };
  document.addEventListener('pointerover', intent, { passive: true });
  document.addEventListener('touchstart', intent, { passive: true });
  document.addEventListener('focusin', intent);
  document.addEventListener('click', (ev) => {
    const a = ev.target.closest && ev.target.closest('a[href]');
    if (!a || ev.defaultPrevented || ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || a.target || a.hasAttribute('download')) return;
    const url = new URL(a.getAttribute('href'), location.href);
    if (url.origin !== location.origin || url.href === location.href || reduced()) return;
    if (url.pathname === location.pathname && url.search === location.search) return; // a hash link
    ev.preventDefault();
    press(a);
    if (leaving) { leaving.url = url.href; return; } // a second click retargets the move in flight
    const r = a.getBoundingClientRect();
    const at = ev.detail && (ev.clientX || ev.clientY) ? { x: ev.clientX, y: ev.clientY } : { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    const move = (leaving = { url: url.href, handle: null });
    dissolve(document.body, { ms: LEAVE_MS, keep: true, origin: at }).then((h) => {
      if (leaving !== move) { h.remove(); return; }
      move.handle = h;
      handOff(h, at);
      location.href = move.url;
      // a move that never leaves (no-content reply, blocked, offline): bring the page back
      move.stuck = setTimeout(() => {
        if (leaving !== move || document.hidden) return;
        leaving = null;
        assemble(document.body, { ms: 700, from: h });
      }, 8000);
    });
  });
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    // back/forward cache: the page comes back as it left (broken into glyphs); assemble it again
    const h = leaving && leaving.handle;
    if (leaving) clearTimeout(leaving.stuck);
    leaving = null;
    try { sessionStorage.removeItem(HANDOFF); } catch { /* ignore */ }
    if (h && !reduced()) assemble(document.body, { ms: 700, from: h });
    else { releaseHold(); document.querySelectorAll('.ascii-overlay').forEach((c) => c.remove()); }
  });
}

/**
 * The page content is held from first paint (js/boot.js). The page's own assemble
 * (after its data loads) releases it. If a page has nothing to assemble (a locked date, an
 * error), assemble the page as soon as its content stops changing, or at a deadline.
 */
export function pageIn() {
  const root = document.documentElement;
  if (!root.classList.contains('ca-hold')) return;
  if (reduced()) { releaseHold(); return; }
  let quiet = 0;
  const held = () => root.classList.contains('ca-hold');
  const go = () => {
    mo.disconnect();
    clearTimeout(quiet);
    clearTimeout(hard);
    if (held()) assemble(document.body, { ms: 950 });
  };
  const mo = new MutationObserver(() => {
    if (!held()) { mo.disconnect(); clearTimeout(hard); clearTimeout(quiet); return; }
    clearTimeout(quiet);
    quiet = setTimeout(go, 90);
  });
  const main = document.querySelector('main');
  if (main) mo.observe(main, { childList: true, subtree: true, characterData: true });
  const hard = setTimeout(go, document.body.classList.contains('game') ? 900 : 600);
}
