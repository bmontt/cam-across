import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LABELS, currentStreak, longestStreak, summarize } from '../public/js/stats.js';
import { streak } from '../public/js/store.js';

/** A solved map: each date solved on the day itself, unless `on` says otherwise. */
const solved = (dates, extra = {}) => Object.fromEntries(dates.map((d) => [d, { on: d, secs: 100, clean: true, ...extra[d] }]));

test('the current streak counts days in a row ending today, or yesterday', () => {
  assert.equal(currentStreak(solved(['2026-12-25', '2026-12-26', '2026-12-27']), '2026-12-27'), 3);
  assert.equal(currentStreak(solved(['2026-12-25', '2026-12-26']), '2026-12-27'), 2);
  assert.equal(currentStreak(solved(['2026-12-24', '2026-12-25']), '2026-12-27'), 0);
  assert.equal(currentStreak({}, '2026-12-27'), 0);
});

test('the current streak stops at a gap', () => {
  assert.equal(currentStreak(solved(['2026-12-23', '2026-12-24', '2026-12-26', '2026-12-27']), '2026-12-27'), 2);
});

test('a puzzle solved on a later day is solved but breaks the streak, as store.streak says', () => {
  const map = solved(['2026-12-25', '2026-12-27']);
  map['2026-12-26'] = { on: '2026-12-28', secs: 100, clean: true };
  assert.equal(currentStreak(map, '2026-12-28'), 1);
  assert.equal(longestStreak(map), 1);
  assert.equal(summarize(map, { today: '2026-12-28', open: 4, labels: {} }).solved, 3);
  for (const today of ['2026-12-27', '2026-12-28']) assert.equal(streak(today, map), currentStreak(map, today));
});

test('the longest streak is the best run anywhere in the history', () => {
  const map = solved(['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-29', '2026-12-30', '2027-01-04']);
  assert.equal(longestStreak(map), 3);
  assert.equal(currentStreak(map, '2027-01-05'), 1);
});

test('the longest streak crosses month and year ends and ignores the order of the keys', () => {
  assert.equal(longestStreak(solved(['2027-01-01', '2026-12-30', '2026-12-31', '2027-01-02'])), 4);
  assert.equal(longestStreak({}), 0);
  assert.equal(longestStreak(solved(['2026-12-25'])), 1);
});

test('summarize with nothing solved reports zeros and no times', () => {
  const s = summarize({}, { today: '2026-12-27', open: 3, labels: {} });
  assert.deepEqual(s, { solved: 0, open: 3, clean: 0, current: 0, longest: 0, fastest: null, average: null, byLabel: [] });
});

test('one solve is its own fastest time and average', () => {
  const map = { '2026-12-25': { on: '2026-12-25', secs: 187, clean: true } };
  const s = summarize(map, { today: '2026-12-25', open: 1, labels: { '2026-12-25': 'Hard' } });
  assert.equal(s.solved, 1);
  assert.equal(s.fastest, 187);
  assert.equal(s.average, 187);
  assert.deepEqual(s.byLabel, [{ label: 'Hard', n: 1, average: 187 }]);
});

test('times count only puzzles solved without help, but every solve counts as solved', () => {
  const map = solved(['2026-12-25', '2026-12-26', '2026-12-27'], {
    '2026-12-25': { secs: 200 }, '2026-12-26': { secs: 400 }, '2026-12-27': { secs: 9, clean: false },
  });
  const s = summarize(map, { today: '2026-12-27', open: 3, labels: {} });
  assert.equal(s.solved, 3);
  assert.equal(s.clean, 2);
  assert.equal(s.fastest, 200);
  assert.equal(s.average, 300);
});

test('with only helped solves there is no time to show', () => {
  const s = summarize(solved(['2026-12-25'], { '2026-12-25': { clean: false } }), { today: '2026-12-25', open: 1, labels: {} });
  assert.equal(s.fastest, null);
  assert.equal(s.average, null);
});

test('a time that is missing or zero is not a time', () => {
  const map = solved(['2026-12-25', '2026-12-26'], { '2026-12-25': { secs: 0 }, '2026-12-26': { secs: undefined } });
  assert.equal(summarize(map, { today: '2026-12-26', open: 2, labels: {} }).fastest, null);
});

test('the average rounds to whole seconds', () => {
  const map = solved(['2026-12-25', '2026-12-26'], { '2026-12-25': { secs: 100 }, '2026-12-26': { secs: 101 } });
  assert.equal(summarize(map, { today: '2026-12-26', open: 2, labels: {} }).average, 101);
});

test('the average by difficulty lists only the labels that have a solve, easiest first', () => {
  const labels = { '2026-12-25': 'Fiendish', '2026-12-26': 'Tricky', '2026-12-27': 'Fiendish', '2026-12-28': 'Hard' };
  const map = solved(Object.keys(labels), { '2026-12-25': { secs: 600 }, '2026-12-26': { secs: 120 }, '2026-12-27': { secs: 400 } });
  const s = summarize({ ...map, '2026-12-28': { on: '2026-12-28', secs: 50, clean: false } }, { today: '2026-12-28', open: 4, labels });
  assert.deepEqual(s.byLabel, [{ label: 'Tricky', n: 1, average: 120 }, { label: 'Fiendish', n: 2, average: 500 }]);
  assert.deepEqual(LABELS, ['Tricky', 'Hard', 'Fiendish']);
});
