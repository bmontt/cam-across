import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyDoc, normalize, merge, same } from '../public/js/sync.js';
import { addDays } from '../public/js/dates.js';
import { store, progressDoc, applyProgress } from '../public/js/store.js';

const RANGE = { first: '2026-12-25', last: '2027-12-24', now: 1_800_000_000_000 };
const norm = (v) => normalize(v, RANGE);

/** A small seeded generator, so a failing case can be repeated. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const state = (over = {}) => ({ letters: 'ABCDE'.padEnd(25, '.'), flags: '0'.repeat(25), secs: 60, solved: false, checks: 0, reveals: 0, updated: 1000, ...over });
const docOf = (puzzles = {}, solved = {}, critter = null) => ({ v: 1, puzzles, solved, critter });

/** A random document over a few dates; few values per field, so ties and equal parts are common. */
function randomDoc(r) {
  const pick = (list) => list[Math.floor(r() * list.length)];
  const puzzles = {}, solved = {};
  for (let k = 0; k < 4; k++) {
    const date = addDays(RANGE.first, k);
    if (r() < 0.7) {
      const done = r() < 0.4;
      puzzles[date] = state({
        letters: pick(['ABCDE', 'ABCXE', 'QQQQQ', '.....']).padEnd(25, '.'), flags: pick(['0', '1', '2']).repeat(25),
        secs: pick([30, 60, 90]), solved: done, checks: pick([0, 1]), reveals: pick([0, 2]), updated: pick([0, 500, 1000, 2000]),
      });
    }
    if (r() < 0.5) solved[date] = { on: pick([date, addDays(date, 1), addDays(date, 3)]), secs: pick([40, 80]), clean: r() < 0.5 };
  }
  const critter = r() < 0.3 ? null : { visits: pick([1, 5, 9]), seen: Object.fromEntries(['bow', 'peek', 'nap'].filter(() => r() < 0.5).map((n) => [n, pick([1, 3])])), found: pick([0, 2]), firstDate: pick([null, '2026-12-25', '2027-01-03']) };
  return norm({ v: 1, puzzles, solved, critter });
}

test('merge is commutative, associative and idempotent over seeded random documents', () => {
  const r = rng(20261201);
  for (let i = 0; i < 600; i++) {
    const [a, b, c] = [randomDoc(r), randomDoc(r), randomDoc(r)];
    assert.ok(same(merge(a, a), a), `idempotent #${i}`);
    assert.ok(same(merge(a, b), merge(b, a)), `commutative #${i}`);
    assert.ok(same(merge(merge(a, b), c), merge(a, merge(b, c))), `associative #${i}`);
    assert.ok(same(merge(merge(a, b), b), merge(a, b)), `a repeated copy changes nothing #${i}`);
  }
});

test('the merge is closed: its result is a normal document, and the empty document is neutral', () => {
  const r = rng(7);
  for (let i = 0; i < 100; i++) {
    const m = merge(randomDoc(r), randomDoc(r));
    assert.ok(same(norm(m), m));
    assert.ok(same(merge(m, emptyDoc()), m));
  }
});

test('a solved state beats an unsolved one, whatever the times', () => {
  const solved = state({ solved: true, secs: 500, updated: 1 });
  const typing = state({ letters: 'ZZZZZ'.padEnd(25, '.'), secs: 5, updated: 9000 });
  const a = norm(docOf({ '2026-12-25': solved })), b = norm(docOf({ '2026-12-25': typing }));
  assert.equal(merge(a, b).puzzles['2026-12-25'].solved, true);
  assert.deepEqual(merge(a, b), merge(b, a));
});

test('two solved states: the quicker one stays', () => {
  const slow = state({ solved: true, secs: 300 }), quick = state({ solved: true, secs: 120, letters: 'EDCBA'.padEnd(25, '.') });
  const m = merge(norm(docOf({ '2026-12-25': slow })), norm(docOf({ '2026-12-25': quick })));
  assert.equal(m.puzzles['2026-12-25'].secs, 120);
});

test('two unsolved states: the later change wins as a whole, and letters are never mixed', () => {
  const older = state({ letters: 'ABC..'.padEnd(25, '.'), updated: 1000 });
  const newer = state({ letters: '..XYZ'.padEnd(25, '.'), updated: 2000 });
  const m = merge(norm(docOf({ '2026-12-25': older })), norm(docOf({ '2026-12-25': newer })));
  assert.equal(m.puzzles['2026-12-25'].letters, '..XYZ'.padEnd(25, '.'));
});

test('a state with no timestamp is older than any state with one', () => {
  const legacy = state({ letters: 'LLLLL'.padEnd(25, '.') });
  delete legacy.updated;
  const dated = state({ letters: 'DDDDD'.padEnd(25, '.'), updated: 1 });
  const m = merge(norm(docOf({ '2026-12-25': legacy })), norm(docOf({ '2026-12-25': dated })));
  assert.equal(m.puzzles['2026-12-25'].letters, 'DDDDD'.padEnd(25, '.'));
});

test('on a tie in the change time, the longer time stays, so the clock never goes back', () => {
  const m = merge(norm(docOf({ '2026-12-25': state({ secs: 40 }) })), norm(docOf({ '2026-12-25': state({ secs: 90 }) })));
  assert.equal(m.puzzles['2026-12-25'].secs, 90);
});

test('the solved map keeps the earlier solve, and a helped solve is never upgraded to a clean one', () => {
  const date = '2026-12-25';
  const solved = (...rows) => norm(docOf({}, { [date]: rows[0] })), pair = (x, y) => merge(solved(x), solved(y));
  assert.deepEqual(pair({ on: '2026-12-26', secs: 50, clean: true }, { on: date, secs: 400, clean: false }).solved[date], { on: date, secs: 400, clean: false });
  assert.deepEqual(pair({ on: date, secs: 50, clean: true }, { on: date, secs: 400, clean: false }).solved[date], { on: date, secs: 400, clean: false });
  assert.deepEqual(pair({ on: date, secs: 50, clean: true }, { on: date, secs: 70, clean: true }).solved[date], { on: date, secs: 50, clean: true });
});

test('the discovery log joins: larger counts, the union of the animations, the earlier first day', () => {
  const a = { visits: 3, seen: { bow: 2, nap: 1 }, found: 1, firstDate: '2027-01-03' };
  const b = { visits: 8, seen: { bow: 1, peek: 4 }, found: 0, firstDate: '2026-12-25' };
  assert.deepEqual(merge(norm(docOf({}, {}, a)), norm(docOf({}, {}, b))).critter, { visits: 8, seen: { bow: 2, nap: 1, peek: 4 }, found: 1, firstDate: '2026-12-25' });
  assert.deepEqual(merge(norm(docOf({}, {}, a)), emptyDoc()).critter, norm(docOf({}, {}, a)).critter);
});

test('normalize keeps only what a document may hold', () => {
  const good = state();
  const doc = norm({
    v: 99, extra: 'x', email: 'a@b.c',
    puzzles: {
      '2026-12-25': { ...good, name: 'kept out' },
      '2026-12-24': good,                      // before the first puzzle
      '2027-12-25': good,                      // after the last
      '2027-02-30': good,                      // not a date
      'today': good,
      '__proto__': good,
      '2026-12-26': { ...good, letters: 'abcde'.padEnd(25, '.') },  // lower case
      '2026-12-27': { ...good, flags: '9'.repeat(25) },
      '2026-12-28': { ...good, flags: '0' },   // a different length
      '2026-12-29': { ...good, letters: 'A'.repeat(65), flags: '0'.repeat(65) },
      '2026-12-30': 'text',
      '2026-12-31': { ...good, secs: 'many', checks: -4, reveals: 1e12, updated: 1e18, solved: 'yes' },
    },
    solved: { '2026-12-25': { on: '2026-12-25', secs: 9, clean: 1, extra: 1 }, '2026-12-26': { on: 'soon', secs: 9, clean: true }, junk: { on: '2026-12-25' } },
    critter: { visits: 2, seen: { bow: 1, 'Bad Name': 3, nap: -1 }, found: 'x', firstDate: 'never', secret: 1 },
  });
  assert.deepEqual(Object.keys(doc).sort(), ['critter', 'puzzles', 'solved', 'v']);
  assert.equal(doc.v, 1);
  assert.deepEqual(Object.keys(doc.puzzles), ['2026-12-25', '2026-12-31']);
  assert.deepEqual(Object.keys(doc.puzzles['2026-12-25']).sort(), ['checks', 'flags', 'letters', 'reveals', 'secs', 'solved', 'updated']);
  assert.deepEqual(doc.puzzles['2026-12-31'], { letters: good.letters, flags: good.flags, secs: 0, solved: false, checks: 0, reveals: 10000, updated: RANGE.now + 24 * 3600 * 1000 });
  assert.deepEqual(doc.solved, { '2026-12-25': { on: '2026-12-25', secs: 9, clean: false } });
  assert.deepEqual(doc.critter, { visits: 2, seen: { bow: 1 }, found: 0, firstDate: null });
});

test('normalize reads anything as a document, and reading twice changes nothing', () => {
  for (const junk of [null, undefined, 5, 'x', [], [1], { puzzles: [] }, { puzzles: 'x', solved: 4 }]) assert.deepEqual(norm(junk), emptyDoc());
  const r = rng(99);
  for (let i = 0; i < 50; i++) { const d = randomDoc(r); assert.ok(same(norm(d), d)); }
});

test('a year of full states fits well under the 256 KB limit', () => {
  const puzzles = {}, solved = {};
  for (let k = 0; k < 365; k++) {
    const date = addDays(RANGE.first, k);
    puzzles[date] = state({ letters: 'ABCDEFGHIJKLMNOPQRSTUVWXY', flags: '1247'.repeat(7).slice(0, 25), secs: 359999, checks: 9999, reveals: 9999, solved: true, updated: 1_799_999_999_999 });
    solved[date] = { on: date, secs: 359999, clean: false };
  }
  const doc = norm({ puzzles, solved, critter: { visits: 9999, seen: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`anim_${i}`, 9999])), found: 9999, firstDate: '2026-12-25' } });
  assert.equal(Object.keys(doc.puzzles).length, 365);
  const bytes = Buffer.byteLength(JSON.stringify(doc));
  console.log(`# 365 full puzzle states, 365 solves, a full discovery log: ${bytes} bytes`);
  assert.ok(bytes < 128 * 1024, `${bytes} bytes`);
});

// ── this device's side: store.js reads a document and writes a merge back ──

/** A localStorage in memory for the length of one test. */
function withStorage(run) {
  const data = new Map();
  globalThis.localStorage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) };
  try { return run(data); } finally { delete globalThis.localStorage; }
}

test('progressDoc reads the puzzle states, the solved map and the discovery log, and nothing personal to the device', () => withStorage((data) => {
  store.set('p:2026-12-25', state('ABC'));
  store.set('p:2026-12-26', { letters: 'broken' });
  store.set('solved', { '2026-12-25': { on: '2026-12-25', secs: 70, clean: true } });
  store.set('critter', { v: 1, visits: 3, seen: { bow: 1 }, found: 0, firstDate: '2026-12-25' });
  for (const key of ['theme', 'scene', 'preview', 'palette', 'best', 'account']) store.set(key, 'x');
  const doc = progressDoc({ first: RANGE.first, last: RANGE.last });
  assert.deepEqual(Object.keys(doc.puzzles), ['2026-12-25']);
  assert.deepEqual(Object.keys(doc.solved), ['2026-12-25']);
  assert.equal(doc.critter.visits, 3);
  assert.ok(!JSON.stringify(doc).includes('"x"'));
  assert.ok([...data.keys()].every((k) => k.startsWith('camacross:v1:')));
}));

test('applyProgress writes only what changed, lists the puzzle dates, and keeps the best time in step', () => withStorage(() => {
  const range = { first: RANGE.first, last: RANGE.last };
  store.set('p:2026-12-25', state('ABC'));
  store.set('best', 200);
  const local = progressDoc(range);
  const remote = norm(docOf({ '2026-12-25': state('ABC'), '2026-12-26': state('QQ', { solved: true, secs: 99 }) }, { '2026-12-26': { on: '2026-12-26', secs: 99, clean: true } }));
  const writes = [];
  const set = store.set;
  store.set = (key, value) => { writes.push(key); set(key, value); };
  try {
    assert.deepEqual(applyProgress(merge(local, remote), local), ['2026-12-26']);
  } finally { store.set = set; }
  assert.deepEqual(writes.sort(), ['best', 'p:2026-12-26', 'solved']);
  assert.equal(store.get('best', null), 99);
  assert.deepEqual(progressDoc(range), merge(local, remote));
  const again = progressDoc(range);
  assert.deepEqual(applyProgress(merge(again, remote), again), [], 'nothing left to write');
}));
