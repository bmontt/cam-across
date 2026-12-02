// Headless smoke test: load, type, solve and navigate the real site in Chrome.
//   node scripts/browser/smoke.js [--keep] [--require-chrome]
// It starts its own static server on a free port and a fresh Chrome profile per run, so it never
// touches the dev server or any saved state. Exit code 1 on any failed check.
//   --keep            on a failure, write a screenshot to a temp folder and print its path
//   --require-chrome  fail instead of skipping when Chrome is not installed (CI uses this)
import { spawn } from 'node:child_process';
import { readFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome, openPage } from './chrome.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const KEEP = process.argv.includes('--keep');
const REQUIRE_CHROME = process.argv.includes('--require-chrome');

const config = JSON.parse(readFileSync(path.join(ROOT, 'data', 'config.json'), 'utf8'));
const DATE = config.launch;
const puzzle = JSON.parse(readFileSync(path.join(ROOT, 'public', 'puzzles', `${DATE}.json`), 'utf8'));
const SIZE = puzzle.size;
const STORE = 'camacross:v1:';

const DESKTOP = { name: 'desktop 1280×800', view: { width: 1280, height: 800 }, phone: false };
const PHONE = { name: 'phone 375×812', view: { width: 375, height: 812, scale: 2, mobile: true }, phone: true };
const NO_WEBGL = { name: 'no WebGL 1280×800', view: { width: 1280, height: 800, webgl: false }, phone: false };
const REDUCED = { name: 'reduced motion 1280×800', view: { width: 1280, height: 800, reducedMotion: true }, phone: false };

// ── server ───────────────────────────────────────────────────────────────────

/** A free TCP port: bind port 0, read the number the system chose, release it. */
function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

/**
 * Start scripts/dev-server.js on a free port and wait until it answers.
 * @returns {Promise<{ origin: string, stop: () => void }>}
 */
async function startServer() {
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(ROOT, 'scripts', 'dev-server.js')], {
    env: { ...process.env, PORT: String(port) }, stdio: 'ignore',
  });
  const origin = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error('the static server stopped at start');
    try { if ((await fetch(origin + '/')).ok) return { origin, stop: () => child.kill() }; } catch { /* not listening yet */ }
    await new Promise((r) => setTimeout(r, 50));
  }
  child.kill();
  throw new Error('the static server did not start');
}

// ── reporting ────────────────────────────────────────────────────────────────

let failures = 0;
let shotDir = null;

/**
 * Run one named check, then require that the page has logged no console problem so far.
 * Prints one line; on a failure it prints the reason, saves a screenshot with --keep, and rethrows
 * so the rest of that run (which depends on this step) is skipped.
 * @param {{ page: object, scenario: object }} run
 * @param {string} name what the check proves
 * @param {() => Promise<void>} fn throws (or an assert fails) when the check is not met
 */
async function step(run, name, fn) {
  const label = `[${run.scenario.name}] ${name}`;
  try {
    await fn();
    if (run.page.problems.length) throw new Error(`console problems: ${run.page.problems.join(' | ')}`);
    console.log(`  ✓ ${label}`);
  } catch (err) {
    failures++;
    err.reported = true;
    console.log(`  ✗ ${label}\n      ${err.message}`);
    if (KEEP) {
      shotDir ??= mkdtempSync(path.join(tmpdir(), 'cam-smoke-'));
      const file = path.join(shotDir, `${run.scenario.name.replace(/\W+/g, '-')}-${failures}.png`);
      try { mkdirSync(shotDir, { recursive: true }); writeFileSync(file, await run.page.screenshot()); console.log(`      screenshot: ${file}`); } catch { /* the page is gone */ }
    }
    throw err;
  }
}

/** Throw with `message` unless `condition` holds. */
function expect(condition, message) {
  if (!condition) throw new Error(message);
}

/** Throw unless `actual` and `expected` are equal as JSON. */
function expectEqual(actual, expected, what) {
  expect(JSON.stringify(actual) === JSON.stringify(expected), `${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

// ── page helpers ─────────────────────────────────────────────────────────────

const cellSelector = (i) => `#board .cell[data-i="${i}"]`;
const cellOf = (e) => e.r * SIZE + e.c;
const cellsOf = (e) => Array.from({ length: e.len }, (_, k) => cellOf(e) + k);

/**
 * Wait until the given cells show exactly these letters ('' for empty). A typed letter first
 * scrambles through glyphs, so the letters are polled until they settle.
 * @param {object} page
 * @param {number[]} cells board indices
 * @param {string[]} letters one expected letter per cell
 */
async function expectLetters(page, cells, letters) {
  const read = `(${JSON.stringify(cells)}).map((i) => document.querySelector('#board .cell[data-i="' + i + '"] .ch')?.textContent ?? '')`;
  await page.waitFor(`JSON.stringify(${read}) === ${JSON.stringify(JSON.stringify(letters))}`, { timeout: 2500, what: `cells ${cells.join(',')} to show ${JSON.stringify(letters)}` })
    .catch(async (err) => { throw new Error(`${err.message}; they show ${JSON.stringify(await page.evaluate(read))}`); });
}

/** The board index of the cursor, or -1. */
const cursorAt = (page) => page.evaluate(`(() => { const c = document.querySelector('#board .cell.cur'); return c ? +c.dataset.i : -1; })()`);
/** The current clue's label, like "1A" or "2D". */
const clueLabel = (page) => page.evaluate(`document.getElementById('cbNum').textContent.trim()`);
/** The saved JSON at a storage key (under the site's prefix), or null. */
const saved = (page, key) => page.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(STORE + key)}))`);

/**
 * Enter text the way this run's device does: key events on a desktop, the on-screen keys on a phone.
 * @param {{ page: object, scenario: object }} run
 * @param {string} text capital letters
 */
async function enter(run, text) {
  if (!run.scenario.phone) return run.page.type(text);
  for (const ch of text) await run.page.click(`.kbd .row button[data-k="${ch}"]`);
}

/** Delete one letter: Backspace on a desktop, the delete key on a phone. */
async function backspace(run) {
  if (run.scenario.phone) await run.page.click('.kbd .row button[data-k="⌫"]');
  else await run.page.press('Backspace');
}

/** Click the first cell of an across entry and make sure the cursor runs across. */
async function focusAcross(run, entry) {
  const { page } = run;
  await page.click(cellSelector(cellOf(entry)));
  if ((await clueLabel(page)) !== `${entry.n}A`) await page.type(' ');
  expectEqual(await clueLabel(page), `${entry.n}A`, 'clue after focusing the entry');
  expectEqual(await cursorAt(page), cellOf(entry), 'cursor after focusing the entry');
}

/** Wait for the solver to draw the board, with the page assembled and the clock started. */
async function waitForBoard(page) {
  await page.waitFor(`document.querySelectorAll('#board .cell').length === ${SIZE * SIZE}`, { what: 'the board' });
  await page.waitFor(`!document.querySelector('.ascii-overlay')`, { what: 'the page to assemble', timeout: 6000 });
}

// ── steps ────────────────────────────────────────────────────────────────────

/** Load the puzzle: a full board, every clue, a running timer, a quiet console. */
async function load(run, origin) {
  const { page } = run;
  await step(run, `loads /?date=${DATE}&preview=on with a ${SIZE}×${SIZE} board`, async () => {
    await page.goto(`${origin}/?date=${DATE}&preview=on`);
    await waitForBoard(page);
    const black = await page.evaluate(`document.querySelectorAll('#board .cell.black').length`);
    expectEqual(black, puzzle.grid.join('').split('#').length - 1, 'black squares');
    expectEqual(await page.evaluate(`document.querySelectorAll('#board .cell').length`), SIZE * SIZE, 'cells');
  });
  await step(run, `lists ${puzzle.across.length + puzzle.down.length} clues`, async () => {
    expectEqual(await page.evaluate(`document.querySelectorAll('#across li').length`), puzzle.across.length, 'across clues');
    expectEqual(await page.evaluate(`document.querySelectorAll('#down li').length`), puzzle.down.length, 'down clues');
    const first = await page.evaluate(`document.querySelector('#across li .clue').textContent`);
    expectEqual(first, puzzle.across[0].clue, 'first across clue');
  });
  await step(run, 'starts the cursor on 1 across', async () => {
    expectEqual(await clueLabel(page), `${puzzle.across[0].n}A`, 'clue label');
    expectEqual(await cursorAt(page), cellOf(puzzle.across[0]), 'cursor');
  });
  await step(run, 'runs the timer', async () => {
    const t0 = await page.evaluate(`document.getElementById('timer').textContent`);
    await page.waitFor(`document.getElementById('timer').textContent !== ${JSON.stringify(t0)}`, { timeout: 2500, what: `the timer to move past ${t0}` });
  });
}

/** The short date between the day chevrons: shown on a touch screen (the date line is hidden there), on one line and clear of its neighbours. */
async function dayLabel(run) {
  const { page } = run;
  await step(run, run.scenario.phone ? 'the day chevrons hold the short date, clear of the timer and the icons' : 'the date line shows the date, so the chevrons hold none', async () => {
    const box = (sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, over: e.scrollWidth > e.clientWidth, shown: getComputedStyle(e).display !== 'none' }; })()`);
    const label = await box('#dayShort');
    if (!run.scenario.phone) return expect(!label.shown, 'the short date shows beside the date line');
    const want = new Date(`${DATE}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
    expectEqual(await page.evaluate(`document.getElementById('dayShort').textContent`), want, 'short date');
    expect(label.shown && !label.over, 'the date is cut off');
    const [prev, next] = [await box('#prevDay'), await box('#nextDay')];
    expect(prev.r <= label.l + 0.5 && label.r <= next.l + 0.5, 'the date sits between the chevrons');
    for (const sel of ['#timer', '#pauseBtn', '.nav', '.name']) {
      const o = await box(sel);
      expect(label.r <= o.l || o.r <= label.l || label.b <= o.t || o.b <= label.t, `the date overlaps ${sel}`);
    }
    const width = await page.evaluate('innerWidth');
    expect(next.r <= width && prev.l >= 0, 'the chevrons leave the screen');
  });
}

/** Type: letters land and the cursor follows, Backspace, arrows and Space (a desktop has all of them). */
async function typing(run) {
  const { page } = run;
  const [first, second] = puzzle.across;
  const head = first.a.slice(0, 2);
  await step(run, `types the start of 1 across (${head}) and the cursor follows`, async () => {
    await focusAcross(run, first);
    await enter(run, head);
    await expectLetters(page, cellsOf(first).slice(0, 2), [...head]);
    expectEqual(await cursorAt(page), cellOf(first) + 2, 'cursor');
  });
  await step(run, 'Backspace steps back and clears one letter', async () => {
    await backspace(run);
    await expectLetters(page, cellsOf(first).slice(0, 2), [head[0], '']);
    expectEqual(await cursorAt(page), cellOf(first) + 1, 'cursor');
  });
  await step(run, `finishes 1 across (${first.a}) and moves on to 5 across`, async () => {
    await enter(run, first.a.slice(1));
    await expectLetters(page, cellsOf(first), [...first.a]);
    expectEqual(await clueLabel(page), `${second.n}A`, 'clue after a full entry');
    expectEqual(await cursorAt(page), cellOf(second), 'cursor');
  });
  await step(run, 'the turn key switches direction in place', async () => {
    const at = await cursorAt(page);
    if (run.scenario.phone) await page.click('.kbd .row button[data-k="↔"]');
    else await page.type(' ');
    expectEqual(await cursorAt(page), at, 'cursor stays');
    expect((await clueLabel(page)).endsWith('D'), `the clue turned down, got ${await clueLabel(page)}`);
    if (run.scenario.phone) await page.click('.kbd .row button[data-k="↔"]');
    else await page.type(' ');
    expect((await clueLabel(page)).endsWith('A'), 'and back across');
  });
  if (run.scenario.phone) return;
  await step(run, 'arrow keys move the cursor, and turn the direction first', async () => {
    const at = cellOf(second);
    await page.press('ArrowRight');
    expectEqual(await cursorAt(page), at + 1, 'right moves one cell');
    await page.press('ArrowLeft');
    expectEqual(await cursorAt(page), at, 'left moves back');
    await page.press('ArrowDown');
    expectEqual(await cursorAt(page), at, 'down turns the direction first');
    expect((await clueLabel(page)).endsWith('D'), 'now running down');
    await page.press('ArrowDown');
    expectEqual(await cursorAt(page), at + SIZE, 'down again moves one row');
    await page.press('ArrowUp');
    expectEqual(await cursorAt(page), at, 'up moves back');
  });
}

/** Solve: every across answer; the board, the result card and the saved state agree. */
async function solve(run) {
  const { page } = run;
  await step(run, 'typing every across answer solves the puzzle', async () => {
    // The top-left letter goes in last, with no pause before the celebration starts on that
    // same cell: its letter must survive the two effects running together.
    const [first, ...rest] = puzzle.across;
    await focusAcross(run, first);
    await enter(run, first.a);
    await focusAcross(run, first);
    await backspace(run);
    await expectLetters(page, [cellOf(first)], ['']);
    for (const entry of rest) {
      await focusAcross(run, entry);
      await enter(run, entry.a);
      await expectLetters(page, cellsOf(entry), [...entry.a]);
    }
    await page.click(cellSelector(cellOf(first)));
    await enter(run, first.a[0]);
    await page.waitFor(`document.getElementById('solver').classList.contains('solved')`, { timeout: 4000, what: '#solver.solved' });
  });
  await step(run, 'shows the result card with a time', async () => {
    await page.waitFor(`!document.getElementById('doneModal').hidden`, { timeout: 4000, what: 'the result card' });
    const time = await page.evaluate(`document.getElementById('doneTime').textContent.trim()`);
    expect(/^\d+:\d{2}(:\d{2})?$/.test(time), `time in #doneTime: ${JSON.stringify(time)}`);
    // the celebration plays over the letters; they are back once the card is up
    await expectLetters(page, [...puzzle.grid.join('').matchAll(/[^#]/g)].map((m) => m.index), [...puzzle.grid.join('').replaceAll('#', '')]);
  });
  await step(run, 'saves the solve in localStorage', async () => {
    const day = await saved(page, `p:${DATE}`);
    expect(day && day.solved === true, `${STORE}p:${DATE}.solved is ${JSON.stringify(day?.solved)}`);
    const solved = await saved(page, 'solved');
    expect(solved && DATE in solved, `${STORE}solved has no ${DATE}`);
  });
}

/** Navigate: card, Archive, the solved day, back to the puzzle, About. */
async function navigate(run) {
  const { page } = run;
  await step(run, 'closes the result card', async () => {
    await page.click('#doneClose');
    await page.waitFor(`document.getElementById('doneModal').hidden`, { what: 'the card to close' });
  });
  await step(run, 'the Archive link opens /archive with the solved day marked', async () => {
    await page.click('.nav a[href="/archive"]');
    await page.waitFor(`location.pathname === '/archive' && document.querySelectorAll('a.day').length > 0`, { timeout: 10000, what: '/archive and its days' });
    const solvedDays = await page.evaluate(`[...document.querySelectorAll('a.day.solved')].map((a) => a.getAttribute('href'))`);
    expectEqual(solvedDays, [`/?date=${DATE}`], 'solved days in the archive');
  });
  await step(run, 'a day link returns to that puzzle, solved', async () => {
    await page.click(`a.day[href="/?date=${DATE}"]`);
    await page.waitFor(`location.pathname === '/' && location.search.includes(${JSON.stringify(DATE)}) && document.querySelectorAll('#board .cell').length === ${SIZE * SIZE}`, { timeout: 10000, what: 'the puzzle page' });
    await page.waitFor(`document.getElementById('solver').classList.contains('solved')`, { what: 'the saved solve to show' });
  });
  await step(run, 'a later visit still shows the palette of the day', async () => {
    // by now js/boot.js painted with the remembered palette: the day's colours must still win
    const shown = await page.evaluate(`getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()`);
    const wanted = await page.evaluate(`import('/js/palette.js').then((m) => m.paletteFor(${JSON.stringify(DATE)}).light.primary)`);
    expectEqual(shown, wanted, '--accent on the page');
  });
  await step(run, 'the About link opens /about with a heading', async () => {
    await page.click('.nav a[href="/about"]');
    await page.waitFor(`location.pathname === '/about' && !!document.querySelector('h1')`, { timeout: 10000, what: '/about and its h1' });
    expect((await page.evaluate(`document.querySelector('h1').textContent.trim()`)).length > 0, 'the h1 is empty');
  });
}

/** The day keys: ] and [ open the next and the previous day, through the chevrons; nothing at the first day or while a menu is open. */
async function dayKeys(run, origin) {
  const { page } = run;
  const next = new Date(Date.parse(DATE) + 864e5).toISOString().slice(0, 10);
  await step(run, `the ] and [ keys open ${next} and ${DATE}; [ does nothing on the first day`, async () => {
    await page.goto(`${origin}/?date=${DATE}&preview=on`);
    await waitForBoard(page);
    await page.type('[');
    await page.sleep(400);
    expect((await page.evaluate('location.search')).includes(DATE), '[ left the first day');
    await page.click('.menu > button');
    await page.type(']');
    await page.sleep(400);
    expect((await page.evaluate('location.search')).includes(DATE), '] worked while a menu was open');
    await page.press('Escape');
    await page.type(']');
    await page.waitFor(`location.search.includes(${JSON.stringify(next)}) && document.querySelectorAll('#board .cell').length === ${SIZE * SIZE}`, { timeout: 10000, what: `the page of ${next}` });
    await waitForBoard(page);
    await page.type('[');
    await page.waitFor(`location.search.includes(${JSON.stringify(DATE)}) && document.querySelectorAll('#board .cell').length === ${SIZE * SIZE}`, { timeout: 10000, what: `the page of ${DATE}` });
  });
}

/** Reduced motion: the board is there at once and nothing animates over the page. */
async function reducedMotion(run, origin) {
  const { page } = run;
  await step(run, 'shows the board at once, with no ascii overlay', async () => {
    await page.goto(`${origin}/?date=${DATE}&preview=on`);
    await page.waitFor(`document.querySelectorAll('#board .cell').length === ${SIZE * SIZE}`, { timeout: 2500, what: 'the board' });
    expectEqual(await page.evaluate(`document.querySelectorAll('.ascii-overlay').length`), 0, 'ascii overlays');
    await page.sleep(500);
    expectEqual(await page.evaluate(`document.querySelectorAll('.ascii-overlay').length`), 0, 'ascii overlays after a moment');
  });
}

/** No WebGL: the scene still shows, drawn with Canvas 2D. */
async function withoutWebgl(run, origin) {
  const { page } = run;
  await step(run, 'draws the scene in Canvas 2D', async () => {
    expectEqual(await page.evaluate(`document.createElement('canvas').getContext('webgl')`), null, 'a WebGL context in this Chrome');
    await page.goto(`${origin}/?date=${DATE}&preview=on`);
    await waitForBoard(page);
    expectEqual(await page.evaluate(`document.documentElement.dataset.scene`), '2d', 'data-scene');
    // the scene fades in; count the pixels that are not transparent once it has
    const inked = `(() => {
      const c = document.querySelector('canvas.ascii-ambient');
      if (!c || !c.width) return 0;
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
      return n;
    })()`;
    await page.waitFor(`${inked} > 400`, { timeout: 4000, what: 'drawn pixels in the scene canvas' });
  });
}

// ── runs ─────────────────────────────────────────────────────────────────────

/**
 * Run one scenario in its own Chrome. A failed step ends that scenario only.
 * @param {{ name: string, view: object, phone: boolean }} scenario
 * @param {(run: { page: object, scenario: object }) => Promise<void>} body
 */
async function scenario(scenario, body) {
  console.log(scenario.name);
  const page = await openPage(scenario.view);
  try {
    await body({ page, scenario });
  } catch (err) {
    if (!err.reported) { failures++; console.log(`  ✗ ${scenario.name}: ${err.message}`); }
  } finally {
    page.close();
  }
}

const chrome = findChrome();
if (!chrome) {
  console.log(REQUIRE_CHROME ? 'failed: Chrome not found (--require-chrome)' : 'skipped: Chrome not found');
  process.exit(REQUIRE_CHROME ? 1 : 0);
}

const started = Date.now();
const server = await startServer();
try {
  for (const device of [DESKTOP, PHONE]) {
    await scenario(device, async (run) => {
      await load(run, server.origin);
      await dayLabel(run);
      await typing(run);
      await solve(run);
      await navigate(run);
      if (!run.scenario.phone) await dayKeys(run, server.origin);
    });
  }
  await scenario(REDUCED, (run) => reducedMotion(run, server.origin));
  await scenario(NO_WEBGL, (run) => withoutWebgl(run, server.origin));
} finally {
  server.stop();
}

const secs = ((Date.now() - started) / 1000).toFixed(1);
console.log(failures ? `\nsmoke test failed: ${failures} check${failures > 1 ? 's' : ''} (${secs} s)` : `\nsmoke test passed (${secs} s)`);
process.exit(failures ? 1 : 0);
