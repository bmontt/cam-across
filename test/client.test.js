import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TZ, nyToday, addDays, weekdayOf, longDate, fmtTime, neighbours, latestOpen, newPuzzle } from '../public/js/dates.js';
import { streak } from '../public/js/store.js';

test('addDays moves across month, year and leap-day boundaries', () => {
  assert.equal(addDays('2026-12-25', 1), '2026-12-26');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-01-01', -1), '2026-12-31');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
  assert.equal(addDays('2026-03-31', -31), '2026-02-28');
});

test('addDays by zero, and by a whole year, is exact', () => {
  assert.equal(addDays('2026-12-25', 0), '2026-12-25');
  assert.equal(addDays('2026-12-25', 365), '2027-12-25');
  assert.equal(addDays('2026-12-25', -365), '2025-12-25');
});

test('addDays ignores daylight saving: a day is always a calendar day', () => {
  assert.equal(addDays('2026-03-07', 1), '2026-03-08');
  assert.equal(addDays('2026-03-08', 1), '2026-03-09');
  assert.equal(addDays('2026-11-01', 1), '2026-11-02');
});

test('weekdayOf counts 0 for Sunday to 6 for Saturday', () => {
  assert.equal(weekdayOf('2026-12-27'), 0);
  assert.equal(weekdayOf('2026-12-28'), 1);
  assert.equal(weekdayOf('2026-12-25'), 5);
  assert.equal(weekdayOf('2026-12-26'), 6);
  assert.equal(weekdayOf('2000-01-01'), 6);
});

test('weekdayOf agrees with addDays over a week', () => {
  for (let k = 0; k < 14; k++) assert.equal(weekdayOf(addDays('2026-12-27', k)), k % 7);
});

test('longDate writes the weekday, month, day and year', () => {
  assert.equal(longDate('2026-12-25'), 'Friday, December 25, 2026');
  assert.equal(longDate('2028-02-29'), 'Tuesday, February 29, 2028');
});

test('longDate takes Intl options, and does not shift with the machine timezone', () => {
  assert.equal(longDate('2026-12-25', { month: 'short', day: 'numeric' }), 'Dec 25');
  assert.equal(longDate('2026-01-01', { month: 'long' }), 'January');
  assert.equal(longDate('2026-12-25', { weekday: 'short' }), 'Fri');
});

test('fmtTime writes m:ss, and h:mm:ss from an hour', () => {
  assert.equal(fmtTime(0), '0:00');
  assert.equal(fmtTime(5), '0:05');
  assert.equal(fmtTime(59), '0:59');
  assert.equal(fmtTime(60), '1:00');
  assert.equal(fmtTime(125), '2:05');
  assert.equal(fmtTime(3599), '59:59');
  assert.equal(fmtTime(3600), '1:00:00');
  assert.equal(fmtTime(3725), '1:02:05');
  assert.equal(fmtTime(36000 + 61), '10:01:01');
});

test('nyToday has the shape YYYY-MM-DD, is a real date, and is today in New York to within a day of UTC', () => {
  const today = nyToday();
  assert.match(today, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(addDays(today, 0), today, 'a valid calendar date round-trips');
  const utc = new Date().toISOString().slice(0, 10);
  assert.ok([addDays(utc, -1), utc].includes(today), `${today} vs UTC ${utc}`);
  assert.equal(TZ, 'America/New_York');
});

/** A solved map where each date was solved on `on` (default: its own day). */
const solvedOn = (dates, on = (d) => d) => Object.fromEntries(dates.map((d) => [d, { on: on(d), secs: 60, clean: true }]));

test('streak is 0 with nothing solved', () => {
  assert.equal(streak('2026-12-27', {}), 0);
});

test('streak counts a puzzle solved today', () => {
  assert.equal(streak('2026-12-27', solvedOn(['2026-12-27'])), 1);
});

test('streak counts consecutive days ending today', () => {
  assert.equal(streak('2026-12-27', solvedOn(['2026-12-25', '2026-12-26', '2026-12-27'])), 3);
});

test('streak still counts when yesterday was solved but today is not yet', () => {
  assert.equal(streak('2026-12-27', solvedOn(['2026-12-25', '2026-12-26'])), 2);
  assert.equal(streak('2026-12-27', solvedOn(['2026-12-26'])), 1);
});

test('streak is 0 when the last solve was two days ago', () => {
  assert.equal(streak('2026-12-27', solvedOn(['2026-12-24', '2026-12-25'])), 0);
});

test('streak stops at a gap', () => {
  assert.equal(streak('2026-12-27', solvedOn(['2026-12-23', '2026-12-24', '2026-12-26', '2026-12-27'])), 2);
});

test('streak crosses month and year ends', () => {
  assert.equal(streak('2027-01-02', solvedOn(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])), 4);
});

test('streak ignores a puzzle solved on a later day than its own', () => {
  const solved = solvedOn(['2026-12-25', '2026-12-26', '2026-12-27'], (d) => (d === '2026-12-26' ? '2026-12-29' : d));
  assert.equal(streak('2026-12-27', solved), 1, 'the 26th was solved late, so it breaks the run');
  assert.equal(streak('2026-12-27', solvedOn(['2026-12-27'], () => '2026-12-28')), 0, 'solved after its own day, never today');
});

test('streak counts only the run that ends at today or yesterday, not an older one', () => {
  assert.equal(streak('2026-12-27', solvedOn(['2026-12-20', '2026-12-21', '2026-12-22'])), 0);
});

test('the days next to a date stop at the first and the last open puzzle', () => {
  const range = { first: '2026-12-25', last: '2027-01-02' };
  assert.deepEqual(neighbours('2026-12-31', range), { prev: '2026-12-30', next: '2027-01-01' });
  assert.deepEqual(neighbours('2026-12-25', range), { prev: null, next: '2026-12-26' });
  assert.deepEqual(neighbours('2027-01-02', range), { prev: '2027-01-01', next: null });
});

test('latestOpen is today; the first puzzle before the start; the last one after the end or in preview', () => {
  const range = { first: '2026-12-25', last: '2027-12-24' };
  assert.equal(latestOpen('2026-12-27', range), '2026-12-27');
  assert.equal(latestOpen('2026-12-01', range), '2026-12-25');
  assert.equal(latestOpen('2028-01-01', range), '2027-12-24');
  assert.equal(latestOpen('2026-12-27', { ...range, preview: true }), '2027-12-24');
});

test('newPuzzle offers the new day only to a page that shows the latest puzzle', () => {
  assert.equal(newPuzzle('2026-12-27', '2026-12-27', '2026-12-28'), '2026-12-28');
  assert.equal(newPuzzle('2026-12-27', '2026-12-27', '2026-12-30'), '2026-12-30', 'a sleep over several days offers the latest');
  assert.equal(newPuzzle('2026-12-27', '2026-12-27', '2026-12-27'), null, 'the same day');
  assert.equal(newPuzzle('2026-12-20', '2026-12-27', '2026-12-28'), null, 'an older puzzle from the archive');
  assert.equal(newPuzzle('2026-12-28', '2026-12-28', '2026-12-28'), null, 'a puzzle that is still the latest');
});
