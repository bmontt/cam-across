// Calendar of every puzzle: solved state, and future dates locked with their date shown.
import { nyToday, longDate, fmtTime, latestOpen } from './dates.js';
import { store, previewMode, solvedMap } from './store.js';
import { initPage, loadManifest } from './page.js';
import { usePalette } from './theme.js';
import { holidayFor, paletteFor } from './palette.js';
import { assemble } from './ascii.js';
import { summarize } from './stats.js';
import { startAccount, accountRow } from './account.js';

initPage();
const el = document.getElementById('months');
const card = document.getElementById('stats');

/** A node with a class and text. */
function node(tag, className, text) {
  const n = document.createElement(tag);
  n.className = className;
  if (text !== undefined) n.textContent = text;
  return n;
}

/** The card above the calendar: the numbers of this device, or one line while nothing is solved. */
function showStats(solved, context) {
  const s = summarize(solved, context);
  card.textContent = '';
  card.classList.toggle('empty', !s.solved);
  if (!s.solved) {
    const p = node('p', 'stats-empty', 'Solve ');
    const a = node('a', '', 'today\u2019s puzzle');
    a.href = '/';
    p.append(a, ' and your numbers start here.');
    card.append(p, accountRow());
    return;
  }
  const time = (secs) => (secs === null ? '\u2013' : fmtTime(secs));
  const tiles = node('ul', 'stat-tiles');
  for (const [value, label] of [
    [s.current, 'Current streak'], [s.longest, 'Longest streak'], [s.solved, `Solved of ${s.open}`],
    [s.clean, 'Without help'], [time(s.fastest), 'Fastest'], [time(s.average), 'Average'],
  ]) {
    const li = node('li', 'stat');
    li.append(node('p', 'stat-v', value), node('p', 'stat-l', label));
    tiles.append(li);
  }
  card.append(tiles);
  if (s.byLabel.length > 1) {
    const slowest = Math.max(...s.byLabel.map((r) => r.average));
    const rows = node('ul', 'stat-rows');
    for (const r of s.byLabel) {
      const li = node('li', 'stat-row');
      li.title = `${r.n} ${r.n === 1 ? 'puzzle' : 'puzzles'} without help`;
      const track = node('span', 'stat-track');
      const fill = node('i', '');
      fill.style.width = `${Math.round((100 * r.average) / slowest)}%`;
      track.append(fill);
      li.append(node('p', 'stat-l', r.label), track, node('p', 'stat-t', fmtTime(r.average)));
      rows.append(li);
    }
    const by = node('div', 'stat-by');
    by.append(node('p', 'stat-h', 'Average time by difficulty'), rows);
    card.append(by);
  }
  card.append(accountRow());
}

/** A day's mark: solved, started (it has a saved state) or open, and the title that says so. */
function paintDay(cell, solved) {
  const done = !!solved[cell.dataset.date];
  const started = !done && !!store.get(`p:${cell.dataset.date}`, null);
  cell.classList.toggle('solved', done);
  cell.classList.toggle('started', started);
  cell.title = cell.dataset.label + (done ? ' \u00b7 solved' : started ? ' \u00b7 started' : '');
}

loadManifest().then((manifest) => {
  const today = nyToday();
  const limit = latestOpen(today, { first: manifest.launch, last: manifest.last, preview: previewMode() }); // the last open day
  const dark = document.documentElement.dataset.theme === 'dark';
  const solved = solvedMap();
  const byDate = new Map(manifest.puzzles.map((p) => [p.date, p]));
  usePalette(today, byDate.get(today)?.mood ?? null);
  const context = {
    today,
    open: manifest.puzzles.filter((p) => p.date <= limit).length,
    labels: Object.fromEntries(manifest.puzzles.map((p) => [p.date, p.label])),
  };
  showStats(solved, context);
  card.hidden = false;
  el.textContent = '';
  let [y, m] = manifest.launch.split('-').map(Number);
  const [ly, lm] = manifest.last.split('-').map(Number);
  while (y < ly || (y === ly && m <= lm)) {
    const sec = document.createElement('section');
    sec.className = 'month';
    const h = document.createElement('h2');
    h.textContent = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)));
    const cal = document.createElement('div');
    cal.className = 'cal';
    for (const d of 'SMTWTFS') { const s = document.createElement('span'); s.className = 'dow'; s.textContent = d; cal.append(s); }
    const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    for (let i = 0; i < first; i++) cal.append(document.createElement('span'));
    for (let d = 1; d <= days; d++) {
      const date = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const p = byDate.get(date);
      const open = p && date <= limit;
      const cell = document.createElement(open ? 'a' : 'span');
      cell.className = 'day';
      cell.textContent = d;
      if (!p) cell.classList.add('none');
      else {
        const holiday = holidayFor(date);
        const label = [longDate(date), holiday?.name ?? p.flavor, p.label].filter(Boolean).join(' · ');
        if (holiday) {
          // a holiday carries a dot in its own palette's colour
          cell.classList.add('holiday');
          cell.style.setProperty('--dot', paletteFor(date)[dark ? 'dark' : 'light'].primary);
        }
        if (open) {
          cell.href = `/?date=${date}`;
          cell.dataset.date = date;
          cell.dataset.label = label;
          paintDay(cell, solved);
        } else {
          cell.classList.add('locked');
          cell.title = `Comes out on ${longDate(date)}`;
          cell.setAttribute('aria-label', cell.title);
        }
        if (date === today) cell.classList.add('today');
      }
      cal.append(cell);
    }
    sec.append(h, cal);
    el.append(sec);
    if (++m > 12) { m = 1; y++; }
  }
  assemble(document.body, { ms: 950, origin: [0.5, 0.2] }); // the page minus the header; takes over a page hand-off
  // a sync that brought progress from another device: the numbers and the marks follow it
  startAccount({ first: manifest.launch, last: manifest.last }, () => {
    const now = solvedMap();
    showStats(now, context);
    for (const cell of el.querySelectorAll('.day[data-date]')) paintDay(cell, now);
  });
}).catch(() => { el.textContent = 'The archive did not load. Check the connection, then load the page again.'; });
