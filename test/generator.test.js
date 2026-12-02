// The generator's parts: grid patterns, quality gates, difficulty score, candidate selection.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadBank, loadConfig } from '../scripts/lib/bank.js';
import { planFor, FLAVORS } from '../scripts/lib/calendar.js';
import { SIZE, PATTERNS, blackMask, findSlots, numberSlots } from '../scripts/lib/grid.js';
import { gateErrors, difficultyScore, difficultyLabel, isObscure, stem, LIMITS } from '../scripts/lib/quality.js';
import { BATCH, MAX_SHARED, buildCandidate, selectCandidate, generatePuzzle, answersOf } from '../scripts/lib/puzzle.js';
import { historyFor } from '../scripts/lib/history.js';
import { validatePuzzle } from '../scripts/lib/validate.js';

const bank = loadBank(loadConfig().bankVersion);

/** A 5×5 with no black squares from five across words; clues and tiers can be overridden per answer. */
function openGrid(rows, over = {}) {
  const entries = [];
  const make = (dir, cells) => {
    const a = cells.map((i) => rows[Math.floor(i / 5)][i % 5]).join('');
    entries.push({ dir, cells, a, t: 1, k: 'word', clue: `Clue ${entries.length}`, ...over[a] });
  };
  for (let r = 0; r < 5; r++) make('A', [0, 1, 2, 3, 4].map((c) => r * 5 + c));
  for (let c = 0; c < 5; c++) make('D', [0, 1, 2, 3, 4].map((r) => r * 5 + c));
  return entries;
}
const CLEAN = ['ECLAT', 'THEME', 'HIVES', 'EVENT', 'REEDS'];

test('patterns: symmetric, blocks in the corners, every run 3 or longer, connected, unique', () => {
  assert.equal(new Set(PATTERNS.map((p) => p.id)).size, PATTERNS.length);
  const masks = new Set();
  for (const pattern of PATTERNS) {
    const black = blackMask(SIZE, pattern);
    masks.add(black.join());
    black.forEach((b, i) => {
      assert.equal(b, black[SIZE * SIZE - 1 - i], `${pattern.id} symmetry`);
      const r = Math.floor(i / SIZE), c = i % SIZE;
      if (b) assert.ok(r === 0 || c === 0 || r === SIZE - 1 || c === SIZE - 1, `${pattern.id} block off the edge`);
    });
    const slots = findSlots(SIZE, black);
    assert.ok(slots.every((s) => s.len >= 3), `${pattern.id} short run`);
    const covered = new Map();
    for (const s of slots) for (const cell of s.cells) covered.set(cell, (covered.get(cell) || 0) + 1);
    black.forEach((b, i) => assert.equal(covered.get(i) || 0, b ? 0 : 2, `${pattern.id} cell ${i} is checked twice`));
  }
  assert.equal(masks.size, PATTERNS.length, 'two patterns give the same grid');
});

test('numbering is the standard crossword numbering', () => {
  const { across, down } = numberSlots(SIZE, blackMask(SIZE, PATTERNS.find((p) => p.id === 'nw1')));
  assert.deepEqual(across.map((s) => s.num), [1, 5, 6, 7, 8]);
  assert.deepEqual(down.map((s) => s.num), [1, 2, 3, 4, 5]);
  assert.deepEqual(across[0].cells, [1, 2, 3, 4]);
  assert.deepEqual(down[4].cells, [5, 10, 15, 20]);
});

test('gates: a clean fill passes', () => {
  assert.deepEqual(gateErrors(openGrid(CLEAN)), []);
});

test('gates: junk, duplicates, word forms, clue leaks, glue and plural limits', () => {
  const has = (entries, re) => assert.ok(gateErrors(entries).some((m) => re.test(m)), `expected ${re}, got ${gateErrors(entries)}`);
  has(openGrid(CLEAN, { ECLAT: { k: 'junk' } }), /junk fill ECLAT/);
  has(openGrid(CLEAN, { THEME: { clue: 'Subject of an EVENT' } }), /clue for THEME contains the answer EVENT/);
  has(openGrid(CLEAN, { ECLAT: { k: 'proper' }, THEME: { k: 'abbr' } }), /2 names, abbreviations or foreign words/);
  const entries = openGrid(CLEAN);
  entries[1].a = entries[0].a;
  has(entries, /duplicate answer ECLAT/);
  entries[1].a = 'ACHE'; entries[2].a = 'ACHES';
  has(entries, /two forms of one word: ACHE, ACHES/);
  has(entries, /ACHE is the start of ACHES/);
  assert.equal(openGrid(CLEAN).filter((e) => e.a.endsWith('S')).length, LIMITS.plurals, 'the clean grid sits at the limit');
  const plural = openGrid(CLEAN);
  plural[0].a = 'LASTS';
  has(plural, new RegExp(`${LIMITS.plurals + 1} entries end in S \\(limit ${LIMITS.plurals}\\)`));
});

test('gates: two obscure entries may not cross, but may run side by side', () => {
  const hard = { t: 4 };
  assert.deepEqual(gateErrors(openGrid(CLEAN, { ECLAT: hard, HIVES: hard })), [], 'parallel entries do not cross');
  const crossing = gateErrors(openGrid(CLEAN, { ECLAT: hard, ETHER: hard }));
  assert.deepEqual(crossing, ['unfair crossing: ECLAT / ETHER']);
  assert.equal(isObscure({ t: 3, k: 'word' }), false);
  assert.equal(isObscure({ t: 2, k: 'proper' }), true);
});

test('stem joins the forms of one word and keeps 3 letters', () => {
  assert.deepEqual(['ACHES', 'ACHED', 'ACHE', 'BAKER', 'BAKE', 'TESTING', 'TESTS', 'BUS', 'SING', 'RED'].map(stem), ['ACH', 'ACH', 'ACH', 'BAK', 'BAK', 'TEST', 'TEST', 'BUS', 'SING', 'RED']);
});

test('difficulty: rises with the tiers and with an open grid; labels follow the cuts', () => {
  const easy = openGrid(CLEAN);
  const hard = openGrid(CLEAN, Object.fromEntries(CLEAN.map((a) => [a, { t: 4 }])));
  assert.equal(difficultyScore(5, easy), 20, 'tier 1 everywhere, no black squares: only the open part');
  assert.ok(difficultyScore(5, hard) > difficultyScore(5, easy));
  assert.equal(difficultyScore(5, openGrid(CLEAN, Object.fromEntries(openGrid(CLEAN).map((e) => [e.a, { t: 5 }])))), 100);
  const blocked = easy.filter((e) => !e.cells.includes(0)).concat([{ dir: 'A', cells: [1, 2, 3, 4], a: 'CLAT', t: 1, k: 'word', clue: 'x' }, { dir: 'D', cells: [5, 10, 15, 20], a: 'THER', t: 1, k: 'word', clue: 'y' }]);
  assert.ok(difficultyScore(5, blocked) < 20, 'a black square lowers the open part');
  assert.deepEqual([36, 37, 41, 42].map(difficultyLabel), ['Tricky', 'Hard', 'Hard', 'Fiendish']);
});

test('calendar: one flavour per weekday', () => {
  assert.equal(planFor('2026-12-25').flavor.id, 'mathcs'); // a Friday
  assert.equal(planFor('2026-12-27').flavor.id, 'bigworld'); // a Sunday
  assert.equal(new Set(FLAVORS.map((f) => f.id)).size, 7);
});

test('a candidate is a pure function of (date, bank, number, recent answers)', () => {
  const plan = planFor('2027-03-10');
  let found = 0;
  for (let c = 0; c < 12; c++) {
    const a = buildCandidate(plan, bank, c);
    assert.deepEqual(buildCandidate(plan, bank, c), a, `candidate ${c} differs between runs`);
    if (!a) continue;
    found++;
    assert.deepEqual(gateErrors(a.entries), [], `candidate ${c} passes the gates`);
    assert.equal(a.score, difficultyScore(SIZE, a.entries));
  }
  assert.ok(found >= 3, 'some of the first 12 candidates fill');
});

test('selection: the chosen candidate has the highest score of the batch; ties go to flavour, then order', () => {
  const plan = planFor('2027-05-05');
  const all = [];
  for (let c = 0; c < BATCH; c++) { const x = buildCandidate(plan, bank, c); if (x) all.push(x); }
  const { best, passed } = selectCandidate(plan, bank);
  assert.equal(passed, all.length);
  const top = Math.max(...all.map((x) => x.score));
  assert.equal(best.score, top);
  const tied = all.filter((x) => x.score === top);
  const flavorTop = Math.max(...tied.map((x) => x.onFlavor));
  assert.equal(best.candidate, tied.find((x) => x.onFlavor === flavorTop).candidate);
  const p = generatePuzzle(plan.date, bank);
  assert.equal(p.candidate, best.candidate);
  assert.equal(p.passed, passed);
  assert.equal(p.difficulty.score, top);
  assert.deepEqual(validatePuzzle(p, bank), []);
});

test('history: recent answers are not used; a puzzle shares fewer than MAX_SHARED answers with a past one', () => {
  const date = '2027-05-05';
  const first = generatePuzzle(date, bank);
  const second = generatePuzzle(date, bank, { recent: new Set(answersOf(first)), past: [] });
  for (const a of answersOf(second)) assert.ok(!answersOf(first).includes(a), `${a} came back`);
  const third = generatePuzzle(date, bank, { recent: new Set(), past: [answersOf(first)] });
  assert.ok(answersOf(third).filter((a) => answersOf(first).includes(a)).length < MAX_SHARED);
});

test('history: the window is the 120 days before; past is every earlier puzzle', () => {
  const dates = Array.from({ length: 130 }, (_, k) => `d${k}`);
  const read = (d) => (d === 'd3' ? null : { across: [{ a: d.toUpperCase() }], down: [] });
  const { recent, past } = historyFor(dates, 125, read);
  assert.equal(recent.size, 120);
  assert.ok(recent.has('D5') && recent.has('D124') && !recent.has('D4') && !recent.has('D125'));
  assert.equal(past.length, 124, 'a date with no puzzle adds nothing');
  assert.equal(historyFor(dates, 10, read).recent.size, 9);
});

test('validator: catches a changed letter, clue, score and an inside block', () => {
  const p = generatePuzzle('2027-06-01', bank);
  const copy = () => JSON.parse(JSON.stringify(p));
  let q = copy(); q.across[1].clue = 'Something else';
  assert.ok(validatePuzzle(q, bank).some((m) => /harder clue/.test(m)));
  q = copy(); q.difficulty.score += 1;
  assert.ok(validatePuzzle(q, bank).some((m) => /difficulty score/.test(m)));
  q = copy(); q.grid[2] = q.grid[2].slice(0, 2) + '#' + q.grid[2].slice(3);
  assert.ok(validatePuzzle(q, bank).some((m) => /inside the grid/.test(m)));
  q = copy(); q.grid[2] = q.grid[2].slice(0, 2) + (q.grid[2][2] === 'Q' ? 'Z' : 'Q') + q.grid[2].slice(3);
  assert.ok(validatePuzzle(q, bank).length > 0);
});
