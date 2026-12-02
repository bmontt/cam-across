// The account window: a modal like the result card. Signed out, it holds Google's own button (Google's
// script loads only now, when a person opens the window). Signed in, it shows the sync and offers
// "Sign out" and "Delete synced data".
import { announce } from './ui.js';

const GOOGLE_SCRIPT = 'https://accounts.google.com/gsi/client';
const BUTTON_WIDTH = 260;
const TICK_MS = 20000; // how often the "last synced" line is made again

let google = null;       // the loading of Google's script, kept once it works
let initialized = false;
let onCredential = () => {};

function loadGoogle() {
  google ||= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GOOGLE_SCRIPT;
    script.async = true;
    script.onload = () => resolve(window.google.accounts.id);
    script.onerror = () => { google = null; script.remove(); reject(new Error('Google did not load')); };
    document.head.append(script);
  });
  return google;
}

function node(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined) n.textContent = text;
  return n;
}

function button(className, label, onClick) {
  const b = node('button', className, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/**
 * Open the window. One window at a time.
 * @param {{ state: { clientId: string, signedIn: boolean, name: string }, signIn: (credential: string) => Promise<void>, signOut: () => Promise<void>, deleteSynced: () => Promise<void>, syncLine: () => string, watch: (fn: () => boolean|void) => void }} account the parts of account.js that the window uses
 * @param {HTMLElement} from where focus goes back to when the window closes
 */
export function showAccountDialog(account, from) {
  if (document.getElementById('accountModal')) return;
  const { state } = account;
  const modal = node('div', 'modal');
  modal.id = 'accountModal';
  const card = node('div', 'card account');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-labelledby', 'accountTitle');
  card.setAttribute('aria-describedby', 'accountInfo');
  card.tabIndex = -1;
  const close = button('icon close', '', () => finish());
  close.setAttribute('aria-label', 'Close');
  close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const title = node('h2');
  title.id = 'accountTitle';
  const info = node('p', 'muted');
  info.id = 'accountInfo';
  const slot = node('div', 'account-slot');
  const note = node('p', 'account-note');
  const problem = node('p', 'account-problem');
  problem.setAttribute('role', 'alert');
  const actions = node('div', 'actions');
  card.append(close, title, info, slot, note, problem, actions);
  modal.append(card);
  document.body.append(modal);

  const inerted = [...document.body.children].filter((el) => el !== modal && !el.inert && !['SCRIPT', 'STYLE'].includes(el.tagName) && !['live', 'toast'].includes(el.id));
  for (const el of inerted) el.inert = true;

  let view = '';
  let busy = false;
  let leaving = false; // the account is being left: the window closes, so it does not draw the signed-out view

  /** Run an action of the account; a refusal says why in the window. */
  async function act(run, failure) {
    if (busy) return;
    busy = true;
    problem.textContent = '';
    for (const b of actions.querySelectorAll('button')) b.disabled = true;
    try { await run(); } catch (err) {
      problem.textContent = typeof failure === 'function' ? failure(err) : failure;
      announce(problem.textContent);
    }
    busy = false;
    for (const b of actions.querySelectorAll('button')) b.disabled = false;
  }

  /** Run an action that ends with the window closed; `message` is announced when it is done. */
  async function leave(run, message) {
    leaving = true;
    try { await run(); } catch (err) { leaving = false; throw err; }
    announce(message);
    finish();
  }

  function showGoogle() {
    slot.textContent = '';
    const holder = node('div', 'account-google');
    slot.append(holder);
    loadGoogle().then((id) => {
      if (!modal.isConnected) return;
      if (!initialized) {
        id.initialize({ client_id: state.clientId, callback: (answer) => onCredential(answer.credential), auto_select: false });
        initialized = true;
      }
      id.renderButton(holder, {
        type: 'standard', size: 'large', shape: 'pill', text: 'signin_with', width: BUTTON_WIDTH,
        theme: document.documentElement.dataset.theme === 'dark' ? 'filled_black' : 'outline',
      });
    }).catch(() => {
      if (!modal.isConnected) return;
      slot.textContent = '';
      problem.textContent = 'Google sign-in did not load. Check the connection.';
      slot.append(button('secondary', 'Try again', () => { problem.textContent = ''; showGoogle(); }));
    });
  }

  /** Build the window for what the account is now: signed out, signed in, or asking before a deletion. */
  function render(next) {
    view = next;
    slot.textContent = '';
    problem.textContent = '';
    actions.textContent = '';
    card.dataset.view = view;
    if (view === 'out') {
      title.textContent = 'Sign in';
      info.textContent = 'Keeps your progress and times on all your devices';
      note.textContent = '';
      onCredential = (credential) => act(() => account.signIn(credential).then(() => announce(`Signed in${state.name ? ` as ${state.name}` : ''}`)), (err) => (err.status === 401 ? 'Google did not accept that sign-in. Try again.' : 'Sign-in did not work. Check the connection and try again.'));
      showGoogle();
    } else if (view === 'in') {
      title.textContent = state.name || 'Signed in';
      info.textContent = account.syncLine();
      note.textContent = 'Signing out keeps your progress on this device.';
      actions.append(
        button('primary', 'Sign out', () => act(() => leave(account.signOut, 'Signed out'), 'Sign-out did not work. Check the connection and try again.')),
        button('secondary', 'Delete synced data', () => render('confirm')),
      );
    } else {
      title.textContent = 'Delete synced data?';
      info.textContent = 'This removes your progress from the server and signs you out. This device keeps its copy.';
      note.textContent = '';
      actions.append(
        button('primary', 'Delete', () => act(() => leave(account.deleteSynced, 'Synced data deleted. You are signed out.'), 'Deleting did not work. Check the connection and try again.')),
        button('secondary', 'Cancel', () => render('in')),
      );
    }
    card.focus({ preventScroll: true });
  }

  const ticker = setInterval(() => { if (view === 'in') info.textContent = account.syncLine(); }, TICK_MS);
  account.watch(() => {
    if (!modal.isConnected) return false;
    if (leaving) return true;
    if (state.signedIn && view === 'out') render('in');
    else if (!state.signedIn && view !== 'out') render('out');
    else if (view === 'in') { info.textContent = account.syncLine(); title.textContent = state.name || 'Signed in'; }
    return true;
  });

  /** Escape closes the window, Tab stays on its controls, and no key reaches the page behind it. */
  function onKey(ev) {
    ev.stopPropagation();
    if (ev.key === 'Escape') { ev.preventDefault(); finish(); return; }
    if (ev.key !== 'Tab') return;
    const stops = [...card.querySelectorAll('button, iframe, [role="button"]')].filter((el) => !el.disabled && el.getClientRects().length);
    const at = document.activeElement;
    const [first, last] = [stops[0], stops[stops.length - 1]];
    if (!stops.length) ev.preventDefault();
    else if (ev.shiftKey && (at === first || at === card)) { last.focus(); ev.preventDefault(); }
    else if (!ev.shiftKey && at === last) { first.focus(); ev.preventDefault(); }
  }

  function finish() {
    clearInterval(ticker);
    document.removeEventListener('keydown', onKey, true);
    modal.remove();
    for (const el of inerted) el.inert = false;
    if (from?.isConnected) from.focus({ preventScroll: true });
  }

  document.addEventListener('keydown', onKey, true);
  modal.addEventListener('click', (ev) => { if (ev.target === modal) finish(); });
  render(state.signedIn ? 'in' : 'out');
}
