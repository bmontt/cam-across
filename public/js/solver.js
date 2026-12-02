// The solver page. Loads one precomputed puzzle by date; never generates anything.
// The rules live in game.js; this module owns the page, the saved state and the timer.
import { nyToday, longDate, fmtTime, neighbours, latestOpen, newPuzzle } from './dates.js';
import { store, previewMode, solvedMap, streak } from './store.js';
import { toast, fitText, announce } from './ui.js';
import { initPage, loadManifest } from './page.js';
import { usePalette } from './theme.js';
import { holidayFor } from './palette.js';
import { createRail } from './rail.js';
import { startAccount, noteChange, noteSolve } from './account.js';
import { assemble, dissolve, decode, reduced } from './ascii.js';
import { celebrate, openCard } from './celebrate.js';
import { WRONG, REVEALED, WAS_WRONG, buildModel, entryAt as entryIndex, turn, isFull, stepCell, nextEntry as nextIndex, landingCell, scopeCells, gridState, helpText, shareText, cellLabel, clueSpeech } from './game.js';

const $ = (id) => document.getElementById(id);

/**
 * Event bus for listeners outside the game (the easter-egg character). Events are fired on
 * window as CustomEvent 'cam:<name>' with a plain detail object. Listeners must never change
 * game state. Contract: docs/critter-contract.md.
 */
function emit(name, detail = {}) {
  window.dispatchEvent(new CustomEvent(`cam:${name}`, { detail }));
}

let P = null;          // puzzle JSON
let model = null;      // game.js model of P
let cells = [];        // model.cells, each with its elements: { …, el, ch }
let entries = [];      // model.entries, each with its elements: { …, li, clueEl, pat }
let letters = [];      // '' or 'A', per cell
let flags = [];        // WRONG | REVEALED | WAS_WRONG, per cell
let cursor = -1;
let dir = 'A';
let prog = null;       // { secs, solved, checks, reveals }
let paused = false, autoPaused = false, tick = null;
let palette = null;    // the palette of the day
let rail = null;       // the clue list's scroll indicator
let days = { prev: null, next: null }; // the open puzzles next to this one
let range = null;      // { first, last, preview }: the days that have a puzzle, and whether a preview opens them all
let limit = '';        // the latest open day, as of the last look at the date
let spoken = -1;       // the entry whose clue was announced last
let speaking = false;  // announcements start once the board is built
let cardFrom = null;   // what had focus before the result card opened
let edited = false;    // the person changed the grid since the page loaded: a sync does not replace it

initPage();
start().catch((err) => {
  console.error(err);
  $('dateline').textContent = 'This puzzle did not load. Check the connection, then load the page again.';
});

async function start() {
  const manifest = await loadManifest();
  const today = nyToday();
  const preview = previewMode();
  const asked = new URLSearchParams(location.search).get('date');
  range = { first: manifest.launch, last: manifest.last, preview };
  limit = latestOpen(today, range);
  // without a date in the address: today's puzzle, the first one before the puzzles start, the last one after they end
  const date = /^\d{4}-\d{2}-\d{2}$/.test(asked || '') ? asked : latestOpen(today, { ...range, preview: false });

  usePalette(date);
  if (date < range.first || date > range.last) {
    $('dateline').innerHTML = `No puzzle for this date. Puzzles run from ${longDate(range.first)} to ${longDate(range.last)}. <a href="/archive">Open the archive</a>`;
    return;
  }
  if (date > limit) return locked(date, 'This puzzle');

  const res = await fetch(`/puzzles/${date}.json`);
  if (!res.ok) throw new Error(`puzzle ${date} missing`);
  P = await res.json();
  days = neighbours(P.date, { first: range.first, last: limit });
  palette = usePalette(P.date, P.mood);
  build();
}

function locked(date, what) {
  $('dateline').innerHTML = `${what} comes out on <b>${longDate(date)}</b>. A new puzzle comes out each day at midnight, New York time. <a href="/archive">Open the archive</a>`;
}

// ── state ────────────────────────────────────────────────────────────────────
/** Take the letters, the marks and the progress from the saved state of this puzzle; a puzzle with none starts empty. */
function readSaved() {
  const saved = store.get(`p:${P.date}`, null);
  letters = cells.map(() => '');
  flags = cells.map(() => 0);
  prog = { secs: 0, solved: false, checks: 0, reveals: 0 };
  if (saved && saved.letters && saved.letters.length === cells.length) {
    letters = [...saved.letters].map((ch) => (/[A-Z]/.test(ch) ? ch : ''));
    flags = [...saved.flags].map(Number);
    prog = { secs: saved.secs || 0, solved: !!saved.solved, checks: saved.checks || 0, reveals: saved.reveals || 0 };
  }
}

function build() {
  model = buildModel(P);
  ({ cells, entries } = model);

  readSaved();

  render();
  syncTimerUi();
  select(entries[0].cells[0], 'A');
  if (!prog.solved) jumpToEmpty();
  rail.refresh();
  if (prog.solved) showDone(false);
  wire();
  runClock();
  speaking = true;
  fitAll();
  assemble(document.body, { ms: 1000, origin: [0.32, 0.45] }); // the page minus the header; takes over a page hand-off
  emit('load', { date: P.date, size: model.size, weekday: P.weekday, solved: prog.solved });
  startAccount(range, adoptSynced);
}

/** A sync changed saved puzzles: show the open one again, unless the person has changed it since the page loaded. */
function adoptSynced(dates) {
  if (!P || edited || !dates.includes(P.date)) return;
  readSaved();
  afterBulkChange();
  announce(prog.solved ? 'This puzzle was solved on another device' : 'This puzzle was updated from another device');
}

// ── one line of text everywhere ──────────────────────────────────────────────
function fitClueList() {
  const small = innerWidth < 1100;
  for (const e of entries) {
    const span = e.clueEl;
    if (!fitText(span, small ? 15 : 16, 12.5)) span.title = e.clue;
    else span.removeAttribute('title');
  }
}

function fitClueBar() {
  const wrap = $('cbWrap');
  const inner = wrap.firstElementChild;
  wrap.classList.remove('marquee');
  const room = () => wrap.clientWidth - 12;
  const fits = fitText(wrap, innerWidth < 900 ? 17 : 18, 14, () => inner.offsetWidth > room());
  if (!fits && !reduced()) {
    const shift = room() - inner.offsetWidth;
    wrap.style.setProperty('--mq-shift', `${shift}px`);
    wrap.style.setProperty('--mq-time', `${Math.max(4, -shift / 30).toFixed(1)}s`);
    wrap.classList.add('marquee');
  }
}

function fitAll() {
  fitText($('dateline'), innerWidth < 900 ? 14 : 15, 11);
  if (entries.length) { fitClueList(); fitClueBar(); }
}

/**
 * Save the open puzzle. `updated` moves only when the letters or the help changed (the clock saves
 * every second), and a puzzle that is still empty has none, so opening a puzzle never beats progress
 * made on another device.
 */
function save() {
  const state = {
    letters: letters.map((x) => x || '.').join(''),
    flags: flags.join(''),
    secs: prog.secs, solved: prog.solved, checks: prog.checks, reveals: prog.reveals,
  };
  const kept = store.get(`p:${P.date}`, null);
  const before = kept ?? { letters: '.'.repeat(cells.length), flags: '0'.repeat(cells.length), solved: false, checks: 0, reveals: 0 };
  const changed = ['letters', 'flags', 'solved', 'checks', 'reveals'].some((key) => before[key] !== state[key]);
  store.set(`p:${P.date}`, { ...state, updated: changed ? Date.now() : kept?.updated ?? 0 });
  if (!changed) return;
  edited = true;
  noteChange();
}

// ── render ───────────────────────────────────────────────────────────────────
function render() {
  document.title = `Cam Across — ${longDate(P.date, { month: 'short', day: 'numeric', year: 'numeric' })}`;
  // the date, then what marks the day (a holiday, or the flavour the grid shows), then the difficulty
  const note = holidayFor(P.date)?.name ?? P.flavor?.name;
  const dl = $('dateline');
  dl.textContent = '';
  const day = document.createElement('b');
  day.textContent = longDate(P.date);
  dl.append(day, ...(note ? [` · ${note}`] : []), ` · ${P.difficulty.label}`);
  for (const id of ['toolbar', 'cluebar', 'clues']) $(id).hidden = false;

  paintDays();

  const board = $('board');
  board.style.setProperty('--n', model.size);
  board.setAttribute('aria-rowcount', model.size);
  board.setAttribute('aria-colcount', model.size);
  board.textContent = '';
  let row = null;
  cells.forEach((cell, i) => {
    if (i % model.size === 0) {
      row = document.createElement('div');
      row.className = 'line';
      row.setAttribute('role', 'row');
      row.setAttribute('aria-rowindex', i / model.size + 1);
      board.append(row);
    }
    const el = document.createElement('div');
    el.className = 'cell' + (cell.black ? ' black' : '');
    el.dataset.i = i;
    if (cell.black) el.setAttribute('aria-hidden', 'true');
    else {
      el.id = `cell${i}`;
      el.setAttribute('role', 'gridcell');
      el.setAttribute('aria-colindex', (i % model.size) + 1);
      if (cell.num) { const n = document.createElement('span'); n.className = 'num'; n.textContent = cell.num; el.append(n); }
      const ch = document.createElement('span'); ch.className = 'ch'; el.append(ch);
      cell.ch = ch;
    }
    cell.el = el;
    row.append(el);
  });
  cells.forEach((_, i) => paint(i));

  for (const [id, d] of [['across', 'A'], ['down', 'D']]) {
    const ol = $(id);
    ol.textContent = '';
    entries.forEach((e, idx) => {
      if (e.dir !== d) return;
      const li = document.createElement('li');
      li.dataset.e = idx;
      const b = document.createElement('b');
      b.className = 'n';
      b.textContent = e.n;
      const s = document.createElement('span');
      s.className = 'clue';
      s.textContent = e.clue;
      // the answer's shape: one small box per letter, filled as the solver types
      const pat = document.createElement('span');
      pat.className = 'pat';
      pat.setAttribute('aria-hidden', 'true'); // the letters are in the grid
      e.pat = e.cells.map(() => { const x = document.createElement('i'); pat.append(x); return x; });
      li.append(b, s, pat);
      e.li = li;
      e.clueEl = s;
      ol.append(li);
    });
  }
  const scroller = $('clueScroll');
  scroller.addEventListener('scroll', () => {
    paintFades();
    emit('scroll', { list: 'A', top: scroller.scrollTop, max: scroller.scrollHeight - scroller.clientHeight });
  }, { passive: true });
  // The rail reads the day's accents itself. Its main notch rests beside the active clue, its
  // smaller sub-notch beside the clue that crosses the cursor.
  rail = createRail(scroller, $('rail'), {
    active: () => (cursor < 0 ? null : entries[entryAt(cursor)].li),
    cross: () => (cursor < 0 ? null : entries[entryAt(cursor, turn(dir))]?.li ?? null),
    rows: () => entries.map((e) => e.li),
    onPick: (li) => gotoEntry(+li.dataset.e),
  });
  entries.forEach((_, idx) => paintEntry(idx));
  $('made').textContent = `Seed ${P.seed}. Candidate ${P.candidate}, the hardest of ${P.passed} (${P.difficulty.score}/100).`;
  if (matchMedia('(pointer: coarse)').matches) { document.body.classList.add('touch'); buildKeyboard(); }
}

function paint(i) {
  const cell = cells[i];
  if (cell.black) return;
  clearTimeout(cell.ch._decode); // a decode still running must not write over the new letter
  cell.ch.textContent = letters[i];
  cell.ch.dataset.letter = letters[i];
  cell.el.classList.toggle('wrong', !!(flags[i] & WRONG));
  cell.el.classList.toggle('revealed', !!(flags[i] & REVEALED));
  cell.el.setAttribute('aria-label', cellLabel(model, i, letters[i], flags[i]));
}

/** The previous-day and next-day links (the toolbar's and the More menu's), and the short date between them. */
function paintDays() {
  const short = longDate(P.date, { weekday: 'short', month: 'short', day: 'numeric' });
  const [weekday, monthDay] = short.split(', ');
  const wd = document.createElement('span'); // a narrow phone shows the month and the day only
  wd.className = 'wd';
  wd.textContent = `${weekday}, `;
  $('dayShort').replaceChildren(wd, monthDay);
  $('menuDay').textContent = short;
  for (const [ids, to, label] of [[['prevDay', 'menuPrev'], days.prev, 'Previous day'], [['nextDay', 'menuNext'], days.next, 'Next day']]) {
    for (const a of ids.map($)) {
      a.removeAttribute('href');
      a.setAttribute('aria-disabled', String(!to));
      a.setAttribute('aria-label', to ? `${label}, ${longDate(to)}` : label);
      if (to) a.href = `?date=${to}`;
    }
  }
  $('doneNext').hidden = !days.next;
  if (days.next) $('doneNext').href = `?date=${days.next}`;
}

function paintEntry(idx) {
  const e = entries[idx];
  e.li.classList.toggle('done', isFull(e, letters));
  e.cells.forEach((i, k) => {
    const box = e.pat[k];
    if (box.textContent !== letters[i]) box.textContent = letters[i];
    box.classList.toggle('on', !!letters[i]);
  });
  paintProgress(e.dir);
}

/** The meter in a list's heading: one glyph per clue, ◆ filled, ┼ the next one, · open. */
function paintProgress(d) {
  const el = $(d === 'A' ? 'progA' : 'progD');
  const list = entries.filter((e) => e.dir === d);
  const done = list.filter((e) => isFull(e, letters)).length;
  const prev = Number(el.dataset.done ?? done);
  el.dataset.done = done;
  el.textContent = '';
  const meter = document.createElement('span');
  meter.className = 'meter';
  meter.setAttribute('aria-hidden', 'true');
  list.forEach((_, k) => {
    const g = document.createElement('i');
    g.textContent = k < done ? '◆' : k === done ? '┼' : '·';
    if (k < done) g.className = 'on';
    else if (k === done) g.className = 'edge';
    if (done > prev && k >= prev && k < done) g.classList.add('pop');
    meter.append(g);
  });
  el.append(meter, ` ${done}/${list.length}`);
}

/** Soft fades at the edges of the clue list that have more content. */
function paintFades() {
  const sc = $('clueScroll');
  $('clues').classList.toggle('more-top', sc.scrollTop > 4);
  $('clues').classList.toggle('more-bottom', sc.scrollTop + sc.clientHeight < sc.scrollHeight - 4);
}

function entryAt(i, d = dir) {
  return entryIndex(model, i, d);
}

function select(i, d = dir) {
  if (i < 0 || cells[i].black) return;
  cursor = i;
  dir = d;
  const cur = entryAt(i, dir);
  const cross = entryAt(i, turn(dir));
  const inWord = new Set(entries[cur].cells);
  cells.forEach((cell, k) => {
    if (cell.black) return;
    cell.el.classList.toggle('word', inWord.has(k) && k !== i);
    cell.el.classList.toggle('cur', k === i);
    cell.el.setAttribute('aria-selected', String(k === i));
  });
  $('board').setAttribute('aria-activedescendant', cells[i].el.id);
  entries.forEach((e, idx) => {
    e.li.classList.toggle('active', idx === cur);
    e.li.classList.toggle('cross', idx === cross);
    if (idx === cur) e.li.setAttribute('aria-current', 'true');
    else e.li.removeAttribute('aria-current');
  });
  const sc = $('clueScroll');
  if (sc.scrollHeight > sc.clientHeight) {
    const li = entries[cur].li;
    const top = li.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
    if (top < sc.scrollTop || top + li.offsetHeight > sc.scrollTop + sc.clientHeight) {
      sc.scrollTo({ top: top - sc.clientHeight / 3, behavior: reduced() ? 'auto' : 'smooth' });
    }
  }
  paintFades();
  rail?.refresh();
  const e = entries[cur];
  $('cbNum').textContent = `${e.n}${e.dir === 'A' ? 'A' : 'D'}`;
  $('cbText').textContent = e.clue;
  emit('select', { entry: cur, dir: e.dir, n: e.n, cell: i });
  if (cur !== spoken) { spoken = cur; if (speaking) announce(clueSpeech(e)); } // a new clue; the squares of one entry speak for themselves
  if (e.li.parentElement && $('cbWrap').clientWidth) fitClueBar();
  // the crossing clue, in one quiet line (shown in the phone dock)
  const x = entries[cross];
  const line = $('crossline');
  if (x && line && !line.hidden) {
    line.textContent = `${x.n}${x.dir} ${x.clue}`;
    fitText(line, 13, 11);
  }
}

// ── movement and input ───────────────────────────────────────────────────────
function gotoEntry(idx, preferEmpty = true) {
  select(landingCell(entries[idx], letters, preferEmpty), entries[idx].dir);
}

function nextEntry(delta, needEmpty = false) {
  const idx = nextIndex(model, letters, entryAt(cursor), delta, needEmpty);
  if (idx >= 0) gotoEntry(idx);
}

function jumpToEmpty() {
  const idx = entries.findIndex((e) => !isFull(e, letters));
  if (idx >= 0) gotoEntry(idx);
}

function setLetter(i, ch) {
  if (flags[i] & REVEALED) return;
  letters[i] = ch;
  flags[i] &= ~WRONG;
  paint(i);
  paintEntry(cells[i].across);
  paintEntry(cells[i].down);
}

function type(ch) {
  if (prog.solved || paused) return;
  const at = cursor;
  const before = [cells[at].across, cells[at].down].map((idx) => isFull(entries[idx], letters));
  setLetter(at, ch);
  emit('type', { cell: at, letter: ch, row: Math.floor(at / model.size), col: at % model.size });
  if (!(flags[at] & REVEALED)) {
    decode(cells[at].ch, ch, 2, 24);
    cells[at].el.classList.remove('pop');
    void cells[at].el.offsetWidth;
    cells[at].el.classList.add('pop');
  }
  // an entry that just became full gets a short ripple
  [cells[at].across, cells[at].down].forEach((idx, k) => {
    if (before[k] || !isFull(entries[idx], letters)) return;
    ripple(entries[idx].cells);
    emit('word', { entry: idx, dir: entries[idx].dir, n: entries[idx].n, cells: entries[idx].cells });
  });
  const e = entries[entryAt(cursor)];
  const pos = e.cells.indexOf(cursor);
  if (pos < e.cells.length - 1) select(e.cells[pos + 1]);
  else if (isFull(e, letters)) nextEntry(1, true);
  save();
  checkDone();
}

function erase() {
  if (prog.solved || paused) return;
  emit('erase', { cell: cursor });
  if (letters[cursor] && !(flags[cursor] & REVEALED)) setLetter(cursor, '');
  else {
    const e = entries[entryAt(cursor)];
    const pos = e.cells.indexOf(cursor);
    if (pos > 0) { select(e.cells[pos - 1]); setLetter(cursor, ''); }
  }
  save();
}

/** Open the previous or the next day through its link, as a click does (the page transition plays); nothing at an end. */
function openDay(id) {
  const a = $(id);
  if (a.hasAttribute('href')) a.click();
}

/** Escape moves focus from the grid to the first control of the toolbar, and back. */
function toggleControls(from) {
  if (from.closest('.bar')) return $('board').focus({ preventScroll: true });
  $('toolbar').querySelector('button:not([hidden]), a[href]')?.focus();
}

function arrow(d, delta) {
  if (d !== dir) return select(cursor, d);
  select(stepCell(model, cursor, d, delta));
}

/**
 * Keys for the game. The Tab key belongs to the game (the next clue) while focus is on the page,
 * the grid or the clue bar; on any other control it is the browser's. A key that a menu handled,
 * or that a menu is open for, is not the game's. While the result card is open it takes the keys.
 */
function onKey(ev) {
  if (!P || ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const k = ev.key;
  if (!$('doneModal').hidden) return cardKey(ev);
  if (ev.target.closest('.menu.open')) return;
  if (k === '[' || k === ']') {
    if (!ev.repeat) openDay(k === '[' ? 'prevDay' : 'nextDay');
    return ev.preventDefault();
  }
  if (ev.target.closest('button, a, input') && !/^Arrow/.test(k) && !/^[a-zA-Z]$/.test(k) && !(k === 'Tab' && ev.target.closest('#cluebar'))) return;
  if (/^[a-zA-Z]$/.test(k)) type(k.toUpperCase());
  else if (k === 'Backspace') erase();
  else if (k === 'Delete') { if (!prog.solved) { setLetter(cursor, ''); save(); } }
  else if (k === 'ArrowLeft') arrow('A', -1);
  else if (k === 'ArrowRight') arrow('A', 1);
  else if (k === 'ArrowUp') arrow('D', -1);
  else if (k === 'ArrowDown') arrow('D', 1);
  else if (k === ' ' || k === 'Enter') select(cursor, turn(dir));
  else if (k === 'Tab') nextEntry(ev.shiftKey ? -1 : 1);
  else if (k === 'Escape') toggleControls(ev.target);
  else return;
  ev.preventDefault();
}

// ── check / reveal / reset ───────────────────────────────────────────────────
const scope = (kind) => scopeCells(model, kind, cursor, dir);

function check(kind) {
  if (prog.solved) return;
  let wrong = 0;
  for (const i of scope(kind)) {
    if (letters[i] && letters[i] !== cells[i].sol) { flags[i] |= WRONG | WAS_WRONG; wrong++; paint(i); }
  }
  prog.checks++;
  emit('check', { kind, wrong });
  save();
  toast(wrong ? `${wrong} wrong letter${wrong > 1 ? 's' : ''} marked` : 'No wrong letters there');
}

function reveal(kind) {
  if (prog.solved) return;
  for (const i of scope(kind)) {
    if (letters[i] === cells[i].sol) continue;
    letters[i] = cells[i].sol;
    flags[i] = (flags[i] & ~WRONG) | REVEALED;
    paint(i);
    decode(cells[i].ch, cells[i].sol, 3, 30);
  }
  entries.forEach((_, idx) => paintEntry(idx));
  prog.reveals++;
  emit('reveal', { kind });
  announce(`${kind === 'puzzle' ? 'Puzzle' : kind === 'word' ? 'Word' : 'Letter'} revealed`);
  save();
  checkDone();
}

function reset() {
  const snapshot = { letters: letters.slice(), flags: flags.slice(), prog: { ...prog } };
  letters = cells.map(() => '');
  flags = cells.map(() => 0);
  prog = { secs: 0, solved: false, checks: 0, reveals: 0 };
  afterBulkChange();
  toast('Puzzle reset', {
    label: 'Undo',
    run() {
      ({ letters, flags } = snapshot);
      prog = snapshot.prog;
      afterBulkChange();
      if (prog.solved) showDone(false);
    },
  });
}

function afterBulkChange() {
  cells.forEach((_, i) => paint(i));
  entries.forEach((_, idx) => paintEntry(idx));
  $('solver').classList.toggle('solved', prog.solved);
  closeCard();
  save();
  syncTimerUi();
  runClock();
}

// ── completion, share ────────────────────────────────────────────────────────
function checkDone() {
  if (prog.solved) return;
  const state = gridState(model, letters);
  if (state === 'open') return;
  if (state === 'wrong') { toast('The grid is full, but one or more letters are wrong'); return; }
  prog.solved = true;
  save();
  const clean = !prog.checks && !prog.reveals;
  const solved = solvedMap();
  if (!solved[P.date]) {
    solved[P.date] = { on: nyToday(), secs: prog.secs, clean };
    store.set('solved', solved);
  }
  noteSolve();
  // the fastest solve with no help; the card says when this one beats it
  const best = store.get('best', null);
  newBest = clean && best !== null && prog.secs < best;
  if (clean && (best === null || prog.secs < best)) store.set('best', prog.secs);
  emit('solve', { secs: prog.secs, clean, streak: streak() });
  $('solver').classList.add('solved');
  syncTimerUi();
  celebrate($('board')).then(() => showDone(true));
}
let newBest = false;

function ripple(list) {
  if (reduced()) return;
  list.forEach((i, k) => setTimeout(() => {
    const el = cells[i].el;
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }, k * 35));
}

function showDone(fresh) {
  $('solver').classList.add('solved');
  syncTimerUi();
  if (!fresh) return; // a puzzle solved earlier just shows its finished grid
  const bits = [helpText(prog)];
  const st = streak();
  if (st) bits.push(`${st}-day streak`);
  cardFrom = document.activeElement;
  openCard({ time: fmtTime(prog.secs), info: bits.join(' · '), best: newBest });
  setBackdrop(true);
  $('doneModal').querySelector('.card').focus({ preventScroll: true }); // the dialog is read out: its title, the time, the help
}

/** The page behind the result card is out of reach (inert) while the card is open. */
function setBackdrop(on) {
  for (const el of document.querySelectorAll('.bar, #solver, #kbd')) el.inert = on;
}

function closeCard() {
  const modal = $('doneModal');
  if (modal.hidden) return;
  modal.hidden = true;
  setBackdrop(false);
  const back = cardFrom?.isConnected && cardFrom !== document.body ? cardFrom : $('board');
  cardFrom = null;
  back.focus({ preventScroll: true });
}

/** Keys while the card is open: Escape closes it, Tab stays on its controls. */
function cardKey(ev) {
  if (ev.key === 'Escape') { ev.preventDefault(); return closeCard(); }
  if (ev.key !== 'Tab') return;
  const card = $('doneModal').querySelector('.card');
  const stops = [...card.querySelectorAll('button, a[href]')].filter((el) => !el.closest('[hidden]'));
  const at = document.activeElement;
  const [first, last] = [stops[0], stops[stops.length - 1]];
  if (ev.shiftKey && (at === first || at === card)) { last.focus(); ev.preventDefault(); }
  else if (!ev.shiftKey && at === last) { first.focus(); ev.preventDefault(); }
}

function shareNow() {
  return shareText({
    model, letters, flags, prog,
    heading: `Cam Across · ${longDate(P.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}`,
    time: fmtTime(prog.secs),
    streak: streak(),
    url: `${location.origin}/?date=${P.date}`,
  });
}

async function shareResult() {
  const text = shareNow();
  try {
    if (navigator.share && document.body.classList.contains('touch')) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); toast('Result copied. It has no answers in it.'); }
  } catch {
    toast('This browser did not allow the copy');
  }
}

// ── timer ────────────────────────────────────────────────────────────────────
function syncTimerUi() {
  $('timer').textContent = fmtTime(prog.secs);
  $('pauseBtn').hidden = prog.solved;
  const hold = paused && !prog.solved;
  const held = document.body.classList.contains('paused');
  const inPause = $('pause').contains(document.activeElement);
  $('pause').hidden = !hold;
  document.body.classList.toggle('paused', hold); // the clues hide with the board
  for (const id of ['board', 'clues', 'cluebar', 'crossline']) $(id).inert = hold; // and from assistive technology
  if (hold && !held && !autoPaused) $('resumeBtn').focus({ preventScroll: true });
  else if (!hold && held && inPause) $('board').focus({ preventScroll: true });
}

function runClock() {
  clearInterval(tick);
  tick = setInterval(() => {
    if (paused || prog.solved || document.hidden) return;
    prog.secs++;
    $('timer').textContent = fmtTime(prog.secs);
    save();
  }, 1000);
}

let pauseFx = 0;
function setPaused(p, auto = false) {
  if (prog.solved) { paused = false; return syncTimerUi(); }
  if (p === paused) return;
  paused = p;
  autoPaused = p && auto;
  emit(p ? 'pause' : 'resume', { auto });
  save();
  const run = ++pauseFx;
  const wrap = document.querySelector('.boardwrap');
  if (auto || reduced()) { syncTimerUi(); return; }
  // Pause: the grid is drawn into the centre of the board, and the paused screen forms out of
  // those glyphs (0.9 s). Resume: the paused screen goes back into the centre, and the grid
  // radiates out of it (1 s). The second segment takes over the first one's glyphs before it
  // removes them, so there is no gap between them.
  const centre = { origin: [0.5, 0.5], gather: true };
  const [out, into, outMs, inMs] = p ? [wrap, $('pause'), 430, 460] : [$('pause'), wrap, 320, 680];
  dissolve(out, { ...centre, ms: outMs, keep: true }).then((h) => {
    if (run !== pauseFx) { h.remove(); return; }
    syncTimerUi();
    assemble(into, { ...centre, ms: inMs, from: h });
  });
}

// ── wiring ───────────────────────────────────────────────────────────────────
/** Close every open menu; `restore` puts focus back on the menu's button. */
function closeMenus(restore = false) {
  for (const m of document.querySelectorAll('.menu.open')) {
    m.classList.remove('open');
    m.firstElementChild.setAttribute('aria-expanded', 'false');
    if (restore) m.firstElementChild.focus();
  }
}

const menuItems = (m) => [...m.querySelectorAll('[role^="menuitem"]:not([aria-disabled="true"])')];

/** Open a menu; from the keyboard (`at` 'first' or 'last') focus goes to an item. */
function openMenu(m, at = null) {
  closeMenus();
  m.classList.add('open');
  m.firstElementChild.setAttribute('aria-expanded', 'true');
  const items = menuItems(m);
  if (at) items[at === 'first' ? 0 : items.length - 1]?.focus();
}

/** Arrow keys, Home and End move between a menu's items; Escape closes it and Tab leaves it. */
function menuKey(m, ev) {
  const trigger = m.firstElementChild;
  if (!m.classList.contains('open')) {
    if (ev.target === trigger && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')) { openMenu(m, ev.key === 'ArrowDown' ? 'first' : 'last'); ev.preventDefault(); }
    return;
  }
  const items = menuItems(m);
  const at = items.indexOf(document.activeElement);
  const to = { ArrowDown: (at + 1) % items.length, ArrowUp: (at <= 0 ? items.length : at) - 1, Home: 0, End: items.length - 1 }[ev.key];
  if (to !== undefined) { items[to].focus(); ev.preventDefault(); }
  else if (ev.key === 'Escape') { closeMenus(true); ev.preventDefault(); }
  else if (ev.key === 'Tab') { trigger.focus(); closeMenus(); }
}

/** The scene switch: the choice is kept, and the page says so on `document` (cam:scene) for the engine. */
function setScene(on, persist = true) {
  const b = $('sceneBtn');
  b.setAttribute('aria-checked', String(on));
  b.textContent = `Scene: ${on ? 'on' : 'off'}`;
  if (!persist) return;
  store.set('scene', on ? 'on' : 'off');
  document.dispatchEvent(new CustomEvent('cam:scene', { detail: { on } }));
}

function buildKeyboard() {
  const kbd = $('kbd');
  if (kbd.childElementCount) return;
  // one dock at the bottom: crossing clue, current clue, keys
  const cross = $('crossline');
  cross.hidden = false;
  kbd.append(cross, $('cluebar'));
  // swipe the clue bar left / right for the next / previous clue
  let sx = 0, sy = 0;
  $('cluebar').addEventListener('touchstart', (ev) => { sx = ev.touches[0].clientX; sy = ev.touches[0].clientY; }, { passive: true });
  $('cluebar').addEventListener('touchend', (ev) => {
    const dx = ev.changedTouches[0].clientX - sx, dy = ev.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) { nextEntry(dx < 0 ? 1 : -1); ev.preventDefault(); }
  });
  for (const rowKeys of ['QWERTYUIOP', 'ASDFGHJKL', '↔ZXCVBNM⌫']) {
    const row = document.createElement('div');
    row.className = 'row';
    for (const k of rowKeys) {
      const b = document.createElement('button');
      b.textContent = k === '↔' ? 'turn' : k;
      b.dataset.k = k;
      if (k === '↔' || k === '⌫') b.classList.add('wide');
      if (k === '⌫') b.setAttribute('aria-label', 'Delete letter');
      if (k === '↔') b.setAttribute('aria-label', 'Change direction');
      row.append(b);
    }
    kbd.append(row);
  }
  kbd.addEventListener('click', (ev) => {
    const k = ev.target.dataset && ev.target.dataset.k;
    if (!k) return;
    if (navigator.vibrate && navigator.userActivation?.hasBeenActive && ev.isTrusted) navigator.vibrate(6);
    if (k === '⌫') erase();
    else if (k === '↔') select(cursor, turn(dir));
    else type(k);
  });
}

// ── midnight ─────────────────────────────────────────────────────────────────
/**
 * Look at the date. When a new puzzle has opened: the next-day links open, and a page that shows
 * the latest puzzle is offered the new one, once, in a quiet note (an older puzzle from the
 * archive is not, because it already has a next day).
 */
function checkDay() {
  if (!P || document.hidden) return;
  const now = latestOpen(nyToday(), range);
  if (now === limit) return;
  const offer = newPuzzle(P.date, limit, now);
  limit = now;
  days = neighbours(P.date, { first: range.first, last: limit });
  paintDays();
  if (!offer) return;
  $('freshLink').href = `?date=${offer}`;
  $('fresh').hidden = false;
  announce('A new puzzle is out');
}

let wired = false;
function wire() {
  if (wired) return;
  wired = true;
  document.addEventListener('keydown', onKey);
  $('board').addEventListener('click', (ev) => {
    const el = ev.target.closest('.cell');
    if (!el || el.classList.contains('black')) return;
    const i = +el.dataset.i;
    select(i, i === cursor ? turn(dir) : dir);
    $('board').focus({ preventScroll: true });
  });
  $('clueScroll').addEventListener('click', (ev) => {
    const li = ev.target.closest('li');
    if (li) gotoEntry(+li.dataset.e);
  });
  $('cluebar').addEventListener('click', (ev) => {
    if (ev.target.id === 'prevClue') nextEntry(-1);
    else if (ev.target.id === 'nextClue') nextEntry(1);
    else select(cursor, turn(dir));
  });
  document.querySelectorAll('.menu').forEach((m) => {
    m.addEventListener('keydown', (ev) => menuKey(m, ev));
    m.firstElementChild.addEventListener('click', (ev) => {
      const open = m.classList.contains('open');
      closeMenus();
      if (!open) openMenu(m, ev.detail === 0 ? 'first' : null); // detail 0: opened from the keyboard
      ev.stopPropagation();
    });
  });
  // a click closes the menus; one made with the keyboard on an item hands focus back to the button
  document.addEventListener('click', (ev) => closeMenus(ev.detail === 0 && !!ev.target.closest('.menu')));
  setScene(store.get('scene', 'on') !== 'off', false);
  $('sceneBtn').addEventListener('click', () => setScene($('sceneBtn').getAttribute('aria-checked') !== 'true'));
  document.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
    const [act, kind] = b.dataset.act.split('-');
    (act === 'check' ? check : reveal)(kind);
  }));
  $('resetBtn').addEventListener('click', reset);
  $('shareBtn').addEventListener('click', shareResult);
  $('printBtn').addEventListener('click', () => window.print());
  $('pauseBtn').addEventListener('click', () => setPaused(true));
  $('resumeBtn').addEventListener('click', () => setPaused(false));
  $('doneClose').addEventListener('click', closeCard);
  $('doneModal').addEventListener('click', (ev) => { if (ev.target.id === 'doneModal') closeCard(); });
  $('freshClose').addEventListener('click', () => { $('fresh').hidden = true; });
  $('doneShare').addEventListener('click', shareResult);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (!paused) setPaused(true, true); save(); } else { if (paused && autoPaused) setPaused(false); checkDay(); }
  });
  setInterval(checkDay, 30000); // the date is compared, not counted: a sleeping device catches up at the next look
  window.addEventListener('pagehide', save);
  let rt = 0;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { fitAll(); paintFades(); rail.refresh(); }, 150); });
}
