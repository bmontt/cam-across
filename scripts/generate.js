// Build-time generator: writes public/puzzles/<date>.json and manifest.json.
//
//   node scripts/generate.js              make the missing dates in date order, then write the manifest
//   node scripts/generate.js --full       make every date again, from the first
//   node scripts/generate.js --verify     rebuild every date and fail if a committed file differs by one byte
//   options: --jobs N (verify on N processes)  --out DIR  --from DATE  --days N  --quiet
//
// A date's puzzle depends on its date, its bank and the puzzles before it (no answer comes back
// within 120 days, and no two puzzles share 3 answers), so dates are made in order. A search is bounded by node counts, never by time: the
// result does not depend on the machine or its speed.
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ROOT, loadBank, loadConfig, sha256 } from './lib/bank.js';
import { dateRange } from './lib/dates.js';
import { generatePuzzle, serialize, answersOf, COOLDOWN_DAYS, MAX_SHARED } from './lib/puzzle.js';
import { historyFor } from './lib/history.js';
import { validatePuzzle } from './lib/validate.js';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);

const config = loadConfig();
const outDir = path.resolve(opt('--out', path.join(ROOT, 'public', 'puzzles')));
const dates = dateRange(opt('--from', config.launch), +opt('--days', config.days));
const verify = flag('--verify');
const full = flag('--full');
const quiet = flag('--quiet');
const jobs = +opt('--jobs', 1);
const worker = opt('--worker', null); // "i/n": internal, one share of the dates to verify

// Dates already in the manifest keep the bank they shipped with.
const manifestPath = path.join(outDir, 'manifest.json');
const previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null;
const shippedBank = new Map((previous?.puzzles || []).map((e) => [e.date, e.bank]));
const bankFor = (date) => loadBank(shippedBank.get(date) || config.bankVersion);
const fileFor = (date) => path.join(outDir, `${date}.json`);
mkdirSync(outDir, { recursive: true });

const parsed = new Map();
/** The puzzle object of a date from its file, or null. */
function read(date) {
  if (!parsed.has(date)) parsed.set(date, existsSync(fileFor(date)) ? JSON.parse(readFileSync(fileFor(date), 'utf8')) : null);
  return parsed.get(date);
}

function fail(failures) {
  console.error(`\n${failures.length} FAILED:\n  ${failures.join('\n  ')}`);
  process.exit(1);
}

// ── make ─────────────────────────────────────────────────────────────────────
if (!verify) {
  const failures = [];
  dates.forEach((date, index) => {
    if (!full && existsSync(fileFor(date))) return;
    try {
      const bank = bankFor(date);
      const puzzle = generatePuzzle(date, bank, historyFor(dates, index, read));
      const errors = validatePuzzle(puzzle, bank);
      if (errors.length) throw new Error(errors.join('; '));
      writeFileSync(fileFor(date) + '.tmp', serialize(puzzle));
      renameSync(fileFor(date) + '.tmp', fileFor(date));
      parsed.set(date, puzzle);
      if (!quiet) console.log(`${date} ${puzzle.pattern.padEnd(10)} score ${puzzle.difficulty.score} candidate ${String(puzzle.candidate).padStart(2)} of ${puzzle.passed} passed  ${puzzle.grid.join('/')}`);
    } catch (err) {
      failures.push(`${date}: ${err.message}`);
    }
  });
  if (failures.length) fail(failures);
}

// ── check every file ─────────────────────────────────────────────────────────
/** The problems of one date's file; with --verify also a byte comparison with a fresh generation. */
function check(date, index) {
  if (!existsSync(fileFor(date))) return ['no puzzle file'];
  const text = readFileSync(fileFor(date), 'utf8');
  const puzzle = read(date);
  const bank = bankFor(date);
  if (puzzle.date !== date || puzzle.bank !== bank.version) return ['wrong date or bank in file'];
  const errors = validatePuzzle(puzzle, bank);
  const history = historyFor(dates, index, read);
  const answers = answersOf(puzzle);
  for (const a of answers) if (history.recent.has(a)) errors.push(`${a} was used in the ${COOLDOWN_DAYS} days before`);
  if (history.past.some((list) => list.filter((a) => answers.includes(a)).length >= MAX_SHARED)) errors.push(`shares ${MAX_SHARED} or more answers with an earlier puzzle`);
  if (verify && !errors.length) {
    try {
      if (serialize(generatePuzzle(date, bank, history)) !== text) errors.push('committed file differs from a fresh generation');
    } catch (err) {
      errors.push(err.message);
    }
  }
  return errors;
}

if (worker) {
  const [i, n] = worker.split('/').map(Number);
  let bad = 0;
  dates.forEach((date, index) => {
    if (index % n !== i) return;
    for (const e of check(date, index)) { bad++; console.error(`  ${date}: ${e}`); }
  });
  process.exit(bad ? 1 : 0);
}

const failures = [];
if (verify && jobs > 1) {
  const self = fileURLToPath(import.meta.url);
  const pass = args.filter((a, k) => a !== '--jobs' && args[k - 1] !== '--jobs');
  const codes = await Promise.all(Array.from({ length: jobs }, (_, i) => new Promise((resolve) => {
    spawn(process.execPath, [self, ...pass, '--worker', `${i}/${jobs}`], { stdio: 'inherit' }).on('exit', resolve);
  })));
  if (codes.some((c) => c !== 0)) failures.push('a verify worker reported the problems above');
} else {
  dates.forEach((date, index) => { for (const e of check(date, index)) failures.push(`${date}: ${e}`); });
}

// ── the manifest ─────────────────────────────────────────────────────────────
const entries = [];
const gridsSeen = new Map();
for (const date of dates) {
  const puzzle = read(date);
  if (!puzzle) continue;
  const gridKey = puzzle.grid.join('');
  if (gridsSeen.has(gridKey)) failures.push(`${date}: same grid as ${gridsSeen.get(gridKey)}`);
  gridsSeen.set(gridKey, date);
  entries.push({
    date,
    bank: puzzle.bank,
    seed: puzzle.seed,
    candidate: puzzle.candidate,
    size: puzzle.size,
    score: puzzle.difficulty.score,
    label: puzzle.difficulty.label,
    mood: puzzle.mood,
    flavor: puzzle.flavor ? puzzle.flavor.name : null,
    sha256: sha256(readFileSync(fileFor(date), 'utf8')),
  });
}
if (failures.length) fail(failures);
const manifest = { launch: dates[0], last: dates[dates.length - 1], count: entries.length, timezone: config.timezone, puzzles: entries };
const manifestText = JSON.stringify(manifest).replace(/\},\{/g, '},\n{') + '\n';
if (!verify) writeFileSync(manifestPath, manifestText);
else if (!previous || readFileSync(manifestPath, 'utf8') !== manifestText) fail(['manifest.json differs from a fresh generation']);
console.log(`${verify ? 'verified' : 'wrote'} ${entries.length} puzzles (${dates[0]} … ${dates[dates.length - 1]})`);
