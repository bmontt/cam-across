// Accounts: who is signed in, the sync of this device's progress with the server, and the places on
// the pages that open the account window (the More-menu item of the puzzle page, the archive's row).
// Everything is off until /api/config says the site has accounts. Playing never waits for the network:
// the page reads local storage, and a sync only writes to it. The window itself is account-dialog.js.
import { store, session, progressDoc, applyProgress } from './store.js';
import { merge, same } from './sync.js';
import { isDevHost } from './page.js';
import { toast } from './ui.js';

const SAVE_DELAY_MS = 2000;                          // a change is sent this long after the last change
const RETRY_MS = [2000, 5000, 15000, 60000, 300000]; // waits after a failed sync; the last one repeats
const KEEPALIVE_LIMIT = 60000;                       // browsers refuse a request that outlives the page with a larger body

/** What the pages and the window show. `status`: idle (no sync yet), ok, or failed (a retry is set). */
const account = { enabled: false, clientId: '', signedIn: false, name: '', status: 'idle', syncedAt: 0 };

let range = null;            // { first, last }: the dates that have a puzzle
let onPull = () => {};       // told which puzzle dates a sync changed on this device
let known = null;            // the document the server held at the last sync
let running = false, queued = null;
let saveTimer = 0, retryTimer = 0, failures = 0;
const watchers = new Set();  // functions called when `account` changes; one that returns false is dropped

const notify = () => { for (const fn of [...watchers]) if (fn() === false) watchers.delete(fn); };
const firstName = (full) => String(full ?? '').trim().split(/\s+/)[0];

/** An error with the HTTP status of the answer. */
class ApiError extends Error {
  constructor(status) { super(`status ${status}`); this.status = status; }
}

async function call(method, path, body, keepalive = false) {
  const text = body === undefined ? undefined : JSON.stringify(body);
  const res = await fetch(path, {
    method, body: text, cache: 'no-store', credentials: 'same-origin',
    keepalive: keepalive && (text?.length ?? 0) < KEEPALIVE_LIMIT,
    headers: text === undefined ? {} : { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new ApiError(res.status);
  return res.json();
}

// ── sync ─────────────────────────────────────────────────────────────────────

/**
 * One round with the server: 'pull' reads its document, 'push' sends this device's and reads the
 * server's merge of both. Either way the merge with what is on this device is written to local
 * storage in one step, and a pull that finds this device ahead is followed by a push. A failure is
 * silent; the window says so, and a retry is set.
 * @param {'pull'|'push'} kind
 * @param {boolean} [keepalive] the page is closing: let the request finish after it
 */
async function sync(kind, keepalive = false) {
  if (!account.signedIn) return;
  if (running) { queued = queued === 'pull' ? 'pull' : kind; return; }
  running = true;
  let next = null;
  try {
    let remote;
    if (kind === 'pull') remote = await call('GET', '/api/progress');
    else {
      const sent = progressDoc(range);
      if (known && same(sent, known)) return;
      remote = await call('PUT', '/api/progress', sent, keepalive);
    }
    const local = progressDoc(range);
    const merged = merge(local, remote);
    const changed = applyProgress(merged, local);
    known = remote;
    failures = 0;
    clearTimeout(retryTimer);
    account.status = 'ok';
    account.syncedAt = Date.now();
    next = queued ?? (same(merged, remote) ? null : 'push');
    queued = null;
    if (changed.length) onPull(changed);
  } catch (err) {
    queued = null;
    if (err.status === 401) leave();
    else {
      account.status = 'failed';
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => sync('pull'), RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)]);
    }
  } finally {
    running = false;
    notify();
  }
  if (next) sync(next);
}

/** Forget the session on this device. The progress stays. */
function leave() {
  clearTimeout(saveTimer);
  clearTimeout(retryTimer);
  account.signedIn = false;
  account.name = '';
  account.status = 'idle';
  known = null;
  store.set('account', null);
}

/** This device's progress changed (a letter, a check, a reveal): send it soon. */
export function noteChange() {
  if (!account.signedIn) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => sync('push'), SAVE_DELAY_MS);
}

/** A puzzle was solved: send it now. */
export function noteSolve() {
  if (!account.signedIn) return;
  clearTimeout(saveTimer);
  sync('push');
}

// ── the actions of the window ────────────────────────────────────────────────

async function signIn(credential) {
  const answer = await call('POST', '/api/session', { credential });
  account.signedIn = true;
  account.name = firstName(answer.name);
  account.status = 'idle';
  known = null;
  store.set('account', { name: account.name });
  notify();
  await sync('pull');
}

/** @param {boolean} [flush] send what is waiting first (not after the server's copy was deleted) */
async function signOut(flush = true) {
  clearTimeout(saveTimer);
  if (flush) await sync('push');
  await call('DELETE', '/api/session');
  leave();
  notify();
}

async function deleteSynced() {
  await call('DELETE', '/api/progress');
  await signOut(false);
}

/** How long ago the last sync was, or that it has not happened. */
function syncLine() {
  if (account.status === 'failed') return 'Not synced yet — will retry';
  if (!account.syncedAt) return 'Syncing…';
  const mins = Math.floor((Date.now() - account.syncedAt) / 60000);
  if (mins < 1) return 'Last synced just now';
  return mins < 60 ? `Last synced ${mins} min ago` : `Last synced ${Math.floor(mins / 60)} h ago`;
}

const facade = { state: account, signIn, signOut, deleteSynced, syncLine, watch: (fn) => watchers.add(fn) };

async function openWindow(from) {
  try {
    const { showAccountDialog } = await import('./account-dialog.js');
    showAccountDialog(facade, from);
  } catch {
    toast('The sign-in window did not load. Check the connection.');
  }
}

// ── the places on the pages ──────────────────────────────────────────────────

/** The More-menu item of the puzzle page: "Sign in", or the person's first name. */
function wireMenuItem() {
  const item = document.getElementById('accountBtn');
  if (!item) return;
  item.hidden = false;
  item.removeAttribute('aria-disabled');
  item.addEventListener('click', () => openWindow(document.getElementById('moreMenu')));
  const paint = () => { item.textContent = account.signedIn ? account.name || 'Signed in' : 'Sign in'; };
  paint();
  facade.watch(paint);
}

/**
 * The row of the archive's statistics card: what signing in does, or how the sync stands, and a
 * button for the account window. Hidden while the site has no accounts. Put it in the card; it
 * keeps itself up to date until it leaves the page.
 * @returns {HTMLElement}
 */
export function accountRow() {
  const row = document.createElement('p');
  row.className = 'stats-account';
  const text = document.createElement('span');
  const button = document.createElement('button');
  button.className = 'text';
  button.setAttribute('aria-haspopup', 'dialog');
  button.addEventListener('click', () => openWindow(button));
  row.append(text, button);
  const paint = () => {
    row.hidden = !account.enabled;
    text.textContent = account.signedIn ? `${account.name || 'Signed in'} · ${syncLine()}` : 'Sync your progress';
    button.textContent = account.signedIn ? 'Account' : 'Sign in';
  };
  paint();
  facade.watch(() => (row.isConnected ? paint() : false));
  return row;
}

// ── start ────────────────────────────────────────────────────────────────────

/** The server's answer to /api/config, asked once for each tab; anything but a clear yes is "off". */
async function loadConfig() {
  const kept = session.get('config', null);
  if (kept) return kept;
  try {
    const res = await fetch('/api/config', { cache: 'no-store' });
    if (!res.ok) return { enabled: false };
    const config = await res.json();
    session.set('config', config);
    return config;
  } catch { return { enabled: false }; }
}

/**
 * A development host asks only after ?account=on (kept for the tab; ?account=off stops), because
 * its server may not run the functions. A real host always asks.
 */
function mayAsk() {
  const flag = new URLSearchParams(location.search).get('account');
  if (flag) { session.set('config', null); session.set('account-dev', flag === 'on'); }
  return !isDevHost(location.hostname) || session.get('account-dev', false);
}

/**
 * Start accounts on a page. Does nothing, and asks no one, unless the site has accounts. When this
 * device is signed in, it pulls at once, and again whenever the page becomes visible or the
 * network returns; it sends when the page is hidden.
 * @param {{ first: string, last: string }} dates the first and the last puzzle date
 * @param {(dates: string[]) => void} pulled called with the puzzle dates that a sync changed on this device
 * @returns {Promise<void>}
 */
export async function startAccount(dates, pulled) {
  range = dates;
  onPull = pulled;
  if (!mayAsk()) return;
  const config = await loadConfig();
  if (!config.enabled) return;
  const saved = store.get('account', null);
  account.enabled = true;
  account.clientId = config.clientId;
  account.signedIn = !!saved;
  account.name = saved?.name ?? '';
  wireMenuItem();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { clearTimeout(saveTimer); sync('push', true); } else sync('pull');
  });
  addEventListener('pagehide', () => { clearTimeout(saveTimer); sync('push', true); });
  addEventListener('online', () => sync('pull'));
  notify();
  sync('pull');
}
