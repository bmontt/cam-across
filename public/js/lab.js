// The animation lab: a temporary panel that plays every animation of the site on demand.
// js/page.js loads it only when the URL has ?lab=on; nothing else refers to it. It runs on
// import and exports nothing. While it is open, same-site links carry ?lab=on, so it follows
// the visitor through the page hand-off. Its panel is marked data-critter, which keeps the
// page transitions and the critter away from it. Removal: docs/animation-lab.md.
import { assemble, dissolve, burst, decode, reduced } from './ascii.js';
import { celebrate, openCard } from './celebrate.js';
import { showPalette } from './theme.js';
import { PALETTE_IDS, paletteById } from './palette.js';
import { sceneReact } from './ambient.js';
import { sceneFor } from './scenes/index.js';
import { accessoryOf } from './accessories.js';

const KEY = 'camacross:lab'; // sessionStorage: present while the lab is open; holds { x, y, w, h, collapsed }
const SAMPLE = { time: '0:47', info: 'no help · 3-day streak', best: true };
const ASSEMBLE_MS = 900;
const DISSOLVE_MS = 600;
const HOLD_MS = 160; // between a dissolve and the assemble that follows it
const CYCLE_MS = 1200;
const PAGES = [['Today', '/'], ['Archive', '/archive'], ['About', '/about']];
const REGIONS = [
  ['Page', 'body'],
  ['Board', '.boardwrap'],
  ['Clue list', '#clues'],
  ['Clue bar', '#cluebar'],
  ['Toolbar', '#toolbar'],
  ['Result card', '#doneModal .card'],
  ['Page content', 'main.page'],
];

const root = document.documentElement;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const $ = (id) => document.getElementById(id);
const isSheet = () => matchMedia('(max-width: 600px)').matches;
const here = () => location.pathname.replace(/\/index\.html$/, '/').replace(/\.html$/, '');

let state = {};
try { state = JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { /* a blocked or empty store: default placement */ }
const remember = () => { try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage blocked: placement is not kept */ } };

const sheetLink = document.createElement('link');
sheetLink.rel = 'stylesheet';
sheetLink.href = new URL('../css/lab.css', import.meta.url).href;
document.head.append(sheetLink);
await new Promise((resolve) => { sheetLink.onload = resolve; sheetLink.onerror = resolve; });

const critter = $('board') ? await import('./critter.js') : null;

// ── small builders ────────────────────────────────────────────────────────────

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
}

const status = h('p', { class: 'lab-status', role: 'status' }, 'Ready.');
let seq = 0; // the newest run owns the status line

/** Run one job under a label: mark its button, show the status, report the time it took. */
async function run(label, button, job) {
  const mine = ++seq;
  const t0 = performance.now();
  status.textContent = `Playing: ${label}`;
  button?.setAttribute('aria-current', 'true');
  let note;
  try { note = await job(); } finally { button?.removeAttribute('aria-current'); }
  if (mine !== seq) return;
  status.textContent = note ? `${label}: ${note}` : `Last: ${label}, ${((performance.now() - t0) / 1000).toFixed(1)} s`;
}

/** A button that runs a job under a label. */
function action(text, label, job, attrs = {}) {
  const b = h('button', { type: 'button', class: 'lab-btn', ...attrs }, text);
  b.addEventListener('click', (ev) => run(label, b, () => job(ev, b)));
  return b;
}

/** A row of buttons of which one is pressed. */
function segmented(name, options, current, onPick) {
  const wrap = h('div', { class: 'lab-seg', role: 'group', 'aria-label': name });
  for (const [text, value] of options) {
    const b = h('button', { type: 'button', class: 'lab-btn', 'aria-pressed': String(value === current) }, text);
    b.addEventListener('click', () => {
      wrap.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      onPick(value);
    });
    wrap.append(b);
  }
  return wrap;
}

const section = (title, ...kids) => h('section', { class: 'lab-sec' }, h('h3', { class: 'lab-h' }, title), ...kids);
const row = (...kids) => h('div', { class: 'lab-row' }, ...kids);
const onScreen = (el) => { const r = el.getBoundingClientRect(); return r.width >= 4 && r.height >= 4; };

// ── 1 transitions ─────────────────────────────────────────────────────────────

let speed = 1;
let atPointer = false;
let pointer = null; // the last place the pointer touched the page, outside the panel
const origin = () => (atPointer && pointer ? { ...pointer } : [0.5, 0.5]);
const latest = new Map(); // region element → its newest run, so a repeat takes over the one before

async function recompose(el, mode) {
  if (el.matches('#doneModal .card') && $('doneModal').hidden) {
    openCard(SAMPLE);
    await sleep(900);
  }
  if (!onScreen(el)) return 'not on screen here';
  const mine = Symbol();
  latest.set(el, mine);
  const at = origin();
  if (mode === 'assemble') { await assemble(el, { ms: ASSEMBLE_MS * speed, origin: at }); return; }
  const gone = await dissolve(el, { ms: DISSOLVE_MS * speed, keep: true, origin: at });
  if (latest.get(el) !== mine) { gone.remove(); return; }
  await sleep(HOLD_MS);
  await assemble(el, { ms: ASSEMBLE_MS * speed, origin: at, from: gone });
}

function transitions() {
  const rows = REGIONS.filter(([, sel]) => document.querySelector(sel)).map(([name, sel]) => h('div', { class: 'lab-region' },
    h('span', {}, name),
    action('Assemble', `${name} assemble`, () => recompose(document.querySelector(sel), 'assemble')),
    action('Dissolve', `${name} dissolve and assemble`, () => recompose(document.querySelector(sel), 'dissolve'))));
  return section('Transitions',
    h('div', { class: 'lab-controls' },
      h('span', {}, 'Duration'), segmented('Duration', [['0.5×', 0.5], ['1×', 1], ['2×', 2]], speed, (v) => { speed = v; }),
      h('span', {}, 'Origin'), segmented('Origin', [['Centre', false], ['At pointer', true]], atPointer, (v) => { atPointer = v; })),
    ...rows,
    h('p', { class: 'lab-note' }, 'A dissolve is followed by an assemble of the same region.'));
}

function handOff() {
  return section('Page hand-off', row(...PAGES.map(([name, path]) => action(name, `Hand-off to ${name}`, () => {
    if (new URL(`${path}?lab=on`, location.origin).href === location.href) return 'already on this page';
    const link = document.querySelector(`.bar a[href="${path}"]`);
    if (!link) return 'no link to it on this page';
    link.click();
    return 'leaving this page';
  }))));
}

// ── 3 pause and resume ────────────────────────────────────────────────────────

const paused = () => !$('pause').hidden;

async function pause() {
  if ($('pauseBtn').hidden) return 'the puzzle is solved';
  if (!paused()) $('pauseBtn').click();
  await sleep(1000);
}

async function resume() {
  if (!paused()) return 'the puzzle is not paused';
  $('resumeBtn').click();
  await sleep(1100);
}

function pauseSection() {
  return section('Pause and resume', row(
    action('Pause and resume', 'Pause and resume', async () => {
      const why = await pause();
      if (why) return why;
      await sleep(1200);
      await resume();
    }),
    action('Pause', 'Pause', pause),
    action('Resume', 'Resume', resume)));
}

// ── 4 celebration and small feedback ──────────────────────────────────────────

let bursting = false;
const burstAt = (ev) => { if (!ev.target.closest('.lab')) burst(ev.clientX, ev.clientY); };

function celebration() {
  const board = $('board');
  const card = async () => { openCard(SAMPLE); await sleep(900); };
  const letters = () => [...board.querySelectorAll('.cell:not(.black) .ch')].filter((c) => c.textContent);
  const burstToggle = h('button', { type: 'button', class: 'lab-btn', 'aria-pressed': 'false' }, 'Burst at click');
  burstToggle.addEventListener('click', () => {
    bursting = !bursting;
    burstToggle.setAttribute('aria-pressed', String(bursting));
    if (bursting) document.addEventListener('pointerdown', burstAt, true);
    else document.removeEventListener('pointerdown', burstAt, true);
    status.textContent = bursting ? 'Click the page to burst there.' : 'Burst off.';
    seq++;
  });
  return section('Celebration',
    row(
      action('Sweep and bursts', 'Sweep and bursts', () => celebrate(board)),
      action('Card', 'Card', card),
      action('Full solve sequence', 'Full solve sequence', async () => { await celebrate(board); await card(); }),
      action('Close card', 'Close card', () => ($('doneModal').hidden ? 'the card is closed' : $('doneClose').click()))),
    row(
      action('Letter decode', 'Letter decode', async () => {
        const some = letters().slice(0, 8);
        if (!some.length) return 'the board has no letters';
        some.forEach((ch, k) => setTimeout(() => decode(ch, ch.textContent), k * 90));
        await sleep(some.length * 90 + 200);
      }),
      action('Entry ripple', 'Entry ripple', async () => {
        const cells = [...board.querySelectorAll('.cell.cur, .cell.word')].sort((a, b) => a.dataset.i - b.dataset.i);
        cells.forEach((el, k) => setTimeout(() => {
          el.classList.remove('pop');
          void el.offsetWidth;
          el.classList.add('pop');
        }, k * 35));
        await sleep(cells.length * 35 + 200);
      }),
      burstToggle));
}

// ── 5 critter ────────────────────────────────────────────────────────────────

function critterTarget(name) {
  const kinds = critter.ANIMATIONS[name].targets;
  if (kinds.includes('cell')) return { cell: +($('board').querySelector('.cell.cur')?.dataset.i ?? 12) };
  if (kinds.includes('rail')) return { list: 'A' };
  return {};
}

const accessoryName = h('p', { class: 'lab-note' });

function critterSection() {
  const { ANIMATIONS, play, cancel } = critter;
  const stop = h('button', { type: 'button', class: 'lab-btn' }, 'Stop');
  stop.addEventListener('click', () => { seq++; cancel(); status.textContent = 'Critter stopped.'; });
  return section('Critter', row(
    ...Object.keys(ANIMATIONS).map((name) => action(name.replace(/_/g, ' '), `Critter: ${name}`, async () => {
      const t0 = performance.now();
      await play(name, critterTarget(name));
      if (performance.now() - t0 < 100) return 'did not start (motion is reduced, or the card is open)';
    }, { title: `${ANIMATIONS[name].ms} ms` })),
    stop),
  accessoryName);
}

// ── 6 palette and theme ───────────────────────────────────────────────────────

let home = root.dataset.palette; // the palette the page chose for itself
let shown = null; // the id the lab last put on the page
let cycling = 0;
const swatches = h('span', { class: 'lab-sw', 'aria-hidden': 'true' });
const current = h('span', { class: 'lab-current' });
const sceneName = h('p', { class: 'lab-note' });
// one chip per palette: its primary colour, grouped by kind; the name is the tooltip and the label
const chips = new Map();
const picker = h('div', { class: 'lab-palettes' });
for (const [source, title] of [['holiday', 'Holidays'], ['mood', 'Moods'], ['day', 'Everyday']]) {
  const group = h('div', { class: 'lab-chips', role: 'group', 'aria-label': title });
  for (const id of PALETTE_IDS.filter((x) => paletteById(x).source === source)) {
    const chip = h('button', { type: 'button', class: 'lab-chip', title: paletteById(id).name, 'aria-label': paletteById(id).name, 'aria-pressed': 'false' });
    chip.addEventListener('click', () => { stopCycle(); choose(id); });
    chips.set(id, chip);
    group.append(chip);
  }
  picker.append(h('span', { class: 'lab-label' }, title), group);
}

function paintSwatches() {
  const p = paletteById(root.dataset.palette);
  const theme = root.dataset.theme === 'dark' ? 'dark' : 'light';
  for (const [id, chip] of chips) {
    chip.style.setProperty('--chip', paletteById(id)[theme].primary);
    chip.setAttribute('aria-pressed', String(!!p && id === p.id));
  }
  current.textContent = p ? p.name : '';
  const scene = sceneFor(root.dataset.palette);
  sceneName.textContent = `Scene ${scene.id}`;
  accessoryName.textContent = `Accessory: ${accessoryOf(root.dataset.palette)?.name ?? 'none'}`;
  swatches.replaceChildren(...(p ? p[theme].accents : []).map((c) => h('i', { style: `background:${c}` })));
}

const watch = new MutationObserver(() => {
  if (root.dataset.palette !== shown) home = root.dataset.palette;
  paintSwatches();
});
watch.observe(root, { attributes: true, attributeFilter: ['data-palette', 'data-theme'] });

function choose(id) {
  const p = paletteById(id);
  shown = p.id;
  showPalette(p);
  status.textContent = `Palette: ${p.name} (${p.source === 'day' ? 'everyday' : p.source})`;
  seq++;
}

function stopCycle() {
  clearInterval(cycling);
  cycling = 0;
  cycleBtn.setAttribute('aria-pressed', 'false');
  cycleBtn.textContent = 'Cycle all';
}

const cycleBtn = h('button', { type: 'button', class: 'lab-btn', 'aria-pressed': 'false' }, 'Cycle all');

function step(by) {
  stopCycle();
  choose(PALETTE_IDS[(PALETTE_IDS.indexOf(root.dataset.palette) + by + PALETTE_IDS.length) % PALETTE_IDS.length]);
}

// ── 7 scene ───────────────────────────────────────────────────────────────────

let typed = 0;

/** Tell the scene a game event through the engine, so the game, the timer and the critter's brain do not hear it. */
function tell(kind, detail, wait = 900) {
  return async () => { sceneReact(kind, detail?.()); await sleep(wait); };
}

function sceneSection() {
  const letter = () => String.fromCharCode(65 + ((typed * 7) % 26));
  const column = () => {
    const col = typed++ % 5;
    return $('board') ? { col, letter: letter() } : { x: (innerWidth * (col + 0.5)) / 5, letter: letter() };
  };
  const send = (text, kind, detail, wait) => action(text, `Scene: ${text}`, tell(kind, detail, wait));
  return section('Scene',
    sceneName,
    row(send('Type', 'type', column), send('Word across', 'word', () => ({ dir: 'A' })), send('Word down', 'word', () => ({ dir: 'D' })),
      send('Check', 'check'), send('Reveal', 'reveal')),
    row(send('Solve', 'solve', undefined, 2500), send('Pause', 'pause'), send('Resume', 'resume'), send('Reset', 'load')),
    row(action('‹ Previous scene', 'Previous scene', () => step(-1)), action('Next scene ›', 'Next scene', () => step(1))),
    row(...[true, false].map((on) => action(`Scene ${on ? 'on' : 'off'}`, `Scene ${on ? 'on' : 'off'}`, async () => { document.dispatchEvent(new CustomEvent('cam:scene', { detail: { on } })); await sleep(500); }))),
    h('p', { class: 'lab-note' }, 'These reach only the scene behind the header, not the game. `?t=<seconds>` starts the scene clock there.'));
}

function paletteSection() {
  const prev = action('‹', 'Previous palette', () => step(-1), { 'aria-label': 'Previous palette' });
  const next = action('›', 'Next palette', () => step(1), { 'aria-label': 'Next palette' });
  cycleBtn.addEventListener('click', () => {
    if (cycling) { stopCycle(); return; }
    let k = -1;
    const tick = () => { k = (k + 1) % PALETTE_IDS.length; choose(PALETTE_IDS[k]); };
    tick();
    cycling = setInterval(tick, CYCLE_MS);
    cycleBtn.setAttribute('aria-pressed', 'true');
    cycleBtn.textContent = 'Stop cycling';
  });
  paintSwatches();
  return section('Palette',
    h('div', { class: 'lab-pick' }, prev, current, swatches, next),
    picker,
    row(
      action('Palette of the day', 'Palette of the day', () => { stopCycle(); if (home) choose(home); }),
      cycleBtn,
      action('Light or dark', 'Light or dark', () => $('themeBtn').click())));
}

// ── the panel ─────────────────────────────────────────────────────────────────

const panel = h('aside', { class: 'lab', 'data-critter': '', role: 'region', 'aria-label': 'Animation lab' });
const head = h('div', { class: 'lab-head' }, h('span', { class: 'lab-title' }, 'Animation lab'));
const collapseBtn = h('button', { type: 'button', class: 'lab-btn' });
const closeBtn = h('button', { type: 'button', class: 'lab-btn' }, 'Close lab');
head.append(collapseBtn, closeBtn);
const body = h('div', { class: 'lab-body' }, status);
if (reduced()) body.append(h('p', { class: 'lab-note' }, 'Animations are off because this device asks for reduced motion.'));
body.append(transitions(), handOff());
if ($('pauseBtn')) body.append(pauseSection());
if ($('board')) body.append(celebration(), critterSection());
body.append(sceneSection(), paletteSection());
panel.append(head, body);

function place(x, y) {
  const left = Math.max(0, Math.min(x, innerWidth - panel.offsetWidth));
  const top = Math.max(0, Math.min(y, innerHeight - panel.offsetHeight));
  Object.assign(panel.style, { left: `${left}px`, top: `${top}px` });
  state.x = left;
  state.y = top;
}

function setCollapsed(on) {
  state.collapsed = on;
  panel.toggleAttribute('data-collapsed', on);
  collapseBtn.textContent = on ? 'Expand' : 'Collapse';
  collapseBtn.setAttribute('aria-expanded', String(!on));
  panel.style.height = on ? '' : `${state.h}px`;
  remember();
}

const w = Math.min(state.w || 340, innerWidth - 16);
const ht = Math.min(state.h || 560, innerHeight - 32);
Object.assign(state, { w, h: ht });
panel.style.width = `${w}px`;
document.body.append(panel);
setCollapsed(!!state.collapsed);
if (!isSheet()) place(state.x ?? innerWidth - w - 16, state.y ?? innerHeight - ht - 16);
remember();

head.addEventListener('pointerdown', (ev) => {
  if (ev.target.closest('button') || isSheet()) return;
  const r = panel.getBoundingClientRect();
  const dx = ev.clientX - r.left;
  const dy = ev.clientY - r.top;
  head.setPointerCapture(ev.pointerId);
  const move = (e) => place(e.clientX - dx, e.clientY - dy);
  const end = () => { head.removeEventListener('pointermove', move); head.removeEventListener('pointerup', end); head.removeEventListener('pointercancel', end); remember(); };
  head.addEventListener('pointermove', move);
  head.addEventListener('pointerup', end);
  head.addEventListener('pointercancel', end);
});

const fit = new ResizeObserver(() => {
  if (state.collapsed || isSheet()) return;
  state.w = panel.offsetWidth;
  state.h = panel.offsetHeight;
  place(panel.offsetLeft, panel.offsetTop);
  remember();
});
fit.observe(panel);
const refit = () => { if (!isSheet()) place(panel.offsetLeft, panel.offsetTop); };
addEventListener('resize', refit);

collapseBtn.addEventListener('click', () => setCollapsed(!state.collapsed));

// the game keeps its keys to itself, and a mouse click on a button leaves the game's focus alone
panel.addEventListener('keydown', (ev) => ev.stopPropagation());
panel.addEventListener('mousedown', (ev) => { if (ev.target.closest('button')) ev.preventDefault(); });

const track = (ev) => { if (!ev.target.closest('.lab')) pointer = { x: ev.clientX, y: ev.clientY }; };
document.addEventListener('pointerdown', track, true);
document.addEventListener('pointermove', track, true);

// every same-site link carries the flag, before the page's own click handling reads it
const carried = new Map(); // link → its own href, put back when the lab closes
const carry = (ev) => {
  const a = ev.target.closest && ev.target.closest('a[href]');
  if (!a) return;
  const url = new URL(a.getAttribute('href'), location.href);
  if (url.origin !== location.origin || url.searchParams.get('lab') === 'on') return;
  carried.set(a, a.getAttribute('href'));
  url.searchParams.set('lab', 'on');
  a.setAttribute('href', url.pathname + url.search + url.hash);
};
document.addEventListener('click', carry, true);

closeBtn.addEventListener('click', () => {
  stopCycle();
  if (bursting) document.removeEventListener('pointerdown', burstAt, true);
  watch.disconnect();
  fit.disconnect();
  removeEventListener('resize', refit);
  document.removeEventListener('pointerdown', track, true);
  document.removeEventListener('pointermove', track, true);
  document.removeEventListener('click', carry, true);
  carried.forEach((href, a) => a.setAttribute('href', href));
  if (shown && home && root.dataset.palette !== home) showPalette(paletteById(home));
  try { sessionStorage.removeItem(KEY); } catch { /* storage blocked */ }
  panel.remove();
  sheetLink.remove();
});
