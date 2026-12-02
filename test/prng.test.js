import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rngFor, shuffle } from '../scripts/lib/prng.js';
import { weekday, addDays, dateRange } from '../scripts/lib/dates.js';

const seq = (seed, n = 20) => { const r = rngFor(seed); return Array.from({ length: n }, () => r()); };

test('same seed gives the same sequence', () => {
  assert.deepEqual(seq('2027-01-01'), seq('2027-01-01'));
});

test('different dates give different sequences', () => {
  assert.notDeepEqual(seq('2027-01-01'), seq('2027-01-02'));
});

test('PRNG output is pinned (guards against an accidental algorithm change)', () => {
  const r = rngFor('cam-across');
  const got = [r(), r(), r()].map((x) => Math.floor(x * 1e9));
  assert.deepEqual(got, [893422682,903134791,878096380]);
});

test('seeded shuffle is stable and a permutation', () => {
  const a = Array.from({ length: 50 }, (_, i) => i);
  const s1 = shuffle(rngFor('x'), a), s2 = shuffle(rngFor('x'), a);
  assert.deepEqual(s1, s2);
  assert.deepEqual([...s1].sort((x, y) => x - y), a);
});

test('calendar arithmetic', () => {
  assert.equal(weekday('2026-12-25'), 5); // Friday
  assert.equal(weekday('2027-01-04'), 1); // Monday
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(dateRange('2026-12-25', 365).at(-1), '2027-12-24');
});
