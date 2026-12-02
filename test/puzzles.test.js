// Property, reproducibility and bank-version tests over the generated puzzles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, cpSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ROOT, loadBank, loadConfig, bankDir, sha256 } from '../scripts/lib/bank.js';
import { dateRange } from '../scripts/lib/dates.js';
import { rngFor, shuffle } from '../scripts/lib/prng.js';
import { generatePuzzle, serialize, answersOf, COOLDOWN_DAYS, MAX_SHARED, GENERATOR_VERSION } from '../scripts/lib/puzzle.js';
import { historyFor } from '../scripts/lib/history.js';
import { validatePuzzle } from '../scripts/lib/validate.js';

const config = loadConfig();
const dates = dateRange(config.launch, config.days);
const dir = path.join(ROOT, 'public', 'puzzles');
const manifest = JSON.parse(readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
const text = (d) => readFileSync(path.join(dir, `${d}.json`), 'utf8');
const puzzles = new Map(dates.map((d) => [d, JSON.parse(text(d))]));
const read = (d) => puzzles.get(d) ?? null;

test('365 puzzles, one per day, none missing', () => {
  assert.ok(dates.length >= 365);
  assert.equal(manifest.count, dates.length);
  assert.deepEqual(manifest.puzzles.map((p) => p.date), dates);
  for (const d of dates) assert.ok(existsSync(path.join(dir, `${d}.json`)), `missing ${d}`);
});

test('every puzzle is a valid 5×5 mini; no duplicate grid; checksums and manifest fields match', () => {
  const grids = new Set();
  for (const entry of manifest.puzzles) {
    assert.equal(sha256(text(entry.date)), entry.sha256, `checksum ${entry.date}`);
    const p = read(entry.date);
    assert.deepEqual(validatePuzzle(p, loadBank(p.bank)), [], `rules ${entry.date}`);
    assert.equal(p.v, GENERATOR_VERSION);
    assert.equal(p.size, 5);
    assert.equal(entry.score, p.difficulty.score, `manifest score ${entry.date}`);
    assert.equal(entry.label, p.difficulty.label, `manifest label ${entry.date}`);
    assert.equal(entry.mood, p.mood, `manifest mood ${entry.date}`);
    const key = p.grid.join('');
    assert.ok(!grids.has(key), `duplicate grid ${entry.date}`);
    grids.add(key);
  }
});

test(`no answer comes back within ${COOLDOWN_DAYS} days`, () => {
  const last = new Map();
  dates.forEach((d, k) => {
    for (const a of answersOf(read(d))) {
      if (last.has(a)) assert.ok(k - last.get(a) > COOLDOWN_DAYS, `${a} on ${d} and ${dates[last.get(a)]}`);
      last.set(a, k);
    }
  });
});

test(`no two puzzles share ${MAX_SHARED} answers`, () => {
  const lists = dates.map((d) => new Set(answersOf(read(d))));
  for (let i = 0; i < lists.length; i++) for (let j = 0; j < i; j++) {
    let shared = 0;
    for (const a of lists[i]) if (lists[j].has(a)) shared++;
    assert.ok(shared < MAX_SHARED, `${dates[i]} and ${dates[j]} share ${shared}`);
  }
});

test('determinism: 12 sampled dates regenerate byte for byte, twice', () => {
  const sample = shuffle(rngFor('ci-sample'), dates.map((_, k) => k)).slice(0, 12);
  for (const k of sample) {
    const d = dates[k];
    const bank = loadBank(read(d).bank);
    const history = historyFor(dates, k, read);
    const a = serialize(generatePuzzle(d, bank, history));
    const b = serialize(generatePuzzle(d, bank, history));
    assert.equal(a, b, `two runs differ for ${d}`);
    assert.equal(a, text(d), `committed file differs for ${d}`);
  }
});

test('bank version: a new bank does not change shipped puzzles', () => {
  // a throwaway "next" bank with different content gives a different puzzle for a date, while
  // the date generated with the bank its manifest entry names is unchanged
  const k = 3, d = dates[k];
  const entry = manifest.puzzles.find((p) => p.date === d);
  const history = historyFor(dates, k, read);
  const tmp = mkdtempSync(path.join(tmpdir(), 'cam-bank-'));
  try {
    cpSync(bankDir(entry.bank), tmp, { recursive: true });
    const words = JSON.parse(readFileSync(path.join(tmp, 'words.json'), 'utf8')).filter((w) => !answersOf(read(d)).includes(w.a));
    writeFileSync(path.join(tmp, 'words.json'), JSON.stringify(words));
    const withNext = serialize(generatePuzzle(d, { version: 'cam-bank-next', words }, history));
    assert.notEqual(withNext, text(d), 'a different bank should give a different puzzle');
    assert.equal(serialize(generatePuzzle(d, loadBank(entry.bank), history)), text(d), 'shipped puzzle changed');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('shipped banks are frozen', () => {
  for (const v of new Set(manifest.puzzles.map((p) => p.bank))) {
    assert.ok(existsSync(path.join(bankDir(v), 'bank.lock.json')), `bank ${v} has no lock`);
  }
});
