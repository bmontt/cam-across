import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, decide, serialize, beginVisit, unlockedTiers, chanceFor, CONFIG, TIERS, ALL_NAMES } from '../public/js/critter-brain.js';

// mulberry32 seeded PRNG
const prng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const never = () => 0.999999; // random roll never succeeds
const S = 1000;

// A ready state: loaded, warmed up (so only the thing under test gates).
function ready({ visits = 5, active = 600, saved = null, firstDay = false } = {}) {
  const st = createState(saved || { visits: 0, firstDate: firstDay ? '2027-01-01' : '2026-12-01' });
  beginVisit(st, '2027-01-01');
  st.visits = visits;
  st.activeMs = active * S;
  decide(st, { type: 'cam:load', detail: { solved: false } }, 0, never);
  return st;
}
const ev = (type, detail = {}, flags) => ({ type, detail, flags });

test('importing the module in node does not throw and exports the API', () => {
  assert.equal(typeof decide, 'function');
  assert.ok(ALL_NAMES.includes('bow'));
});

test('no appearance before 40 s of play on the first day, then possible', () => {
  const st = createState(null);
  beginVisit(st, '2027-01-01');
  decide(st, ev('cam:load', { solved: false }), 0, never);
  const always = () => 0; // roll always succeeds
  let first = null;
  for (let t = 1; t <= 300 && !first; t++) {
    const d = decide(st, ev('tick'), t * S, always);
    if (d) first = t;
  }
  assert.ok(first >= 40, `first appearance at ${first}s`);
  assert.ok(first <= 45);
});

test('on later days the first appearance can come after 15 s of play', () => {
  const st = createState({ visits: 1, firstDate: '2026-12-01' });
  beginVisit(st, '2027-01-01');
  decide(st, ev('cam:load', { solved: false }), 0, never);
  let first = null;
  for (let t = 1; t <= 100 && !first; t++) if (decide(st, ev('tick'), t * S, () => 0)) first = t;
  assert.ok(first >= 15, `first appearance at ${first}s`);
  assert.ok(first <= 20);
});

test('a combo cannot beat the first-day gate either', () => {
  const st = createState(null);
  beginVisit(st, '2027-01-01');
  decide(st, ev('cam:load', { solved: false }), 0, never);
  let d = null;
  for (let i = 0; i < 5; i++) d = decide(st, ev('cam:erase', { cell: i }), (10 + i) * S, never);
  assert.equal(d, null);
});

test('the chance of a random appearance during one mini stays low', () => {
  // a visitor on a later day, a 60 s solve: 15 s warm-up, then 45 ticks at the per-tick chance
  const st = ready({ visits: 10, active: 60 });
  const perTick = chanceFor(st);
  const perMini = 1 - (1 - perTick) ** 45;
  assert.ok(perMini > 0.1 && perMini < 0.3, `chance per mini ${perMini.toFixed(3)}`);
  const first = ready({ visits: 1, active: 60, firstDay: true });
  first.today = first.firstDate;
  const onFirst = 1 - (1 - chanceFor(first)) ** 20;
  assert.ok(onFirst < perMini && onFirst < 0.1, `first-day chance ${onFirst.toFixed(3)}`);
});

test('appearances are at least 60 s apart over a long seeded session', () => {
  const rand = prng(42);
  const st = ready({ visits: 10, active: 0 });
  const times = [];
  for (let t = 1; t <= 4000; t++) {
    const d = decide(st, ev('tick'), t * S, rand);
    if (d) times.push(t);
  }
  assert.ok(times.length > 5, 'critter appears now and then');
  for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] >= 60);
});

test('legendary is locked in early sessions and reachable later', () => {
  assert.ok(!unlockedTiers(ready({ visits: 1, active: 600 })).includes('legendary'));
  assert.ok(!unlockedTiers(ready({ visits: 2, active: 100 })).includes('rare'));
  assert.ok(!unlockedTiers(ready({ visits: 3, active: 20 })).includes('rare'));
  assert.ok(unlockedTiers(ready({ visits: 3, active: 30 })).includes('rare'));
  assert.ok(!unlockedTiers(ready({ visits: 1, active: 20 })).includes('uncommon'));
  assert.ok(unlockedTiers(ready({ visits: 1, active: 45 })).includes('uncommon'));
  assert.ok(unlockedTiers(ready({ visits: 2, active: 0 })).includes('uncommon'));
  assert.ok(!unlockedTiers(ready({ visits: 5, active: 600 })).includes('legendary'));
  assert.ok(!unlockedTiers(ready({ visits: 6, active: 600 })).includes('legendary'), 'needs four animations seen');
  const early = ready({ visits: 2, active: 0 });
  const rand = prng(7);
  const names = new Set();
  for (let t = 1; t <= 20000; t++) { const d = decide(early, ev('tick'), t * S, rand); if (d) names.add(d.name); }
  assert.ok(!names.has('conga'));
  assert.ok(!names.has('bow'));

  const late = ready({ visits: 12, active: 600, saved: { visits: 12, seen: { peek: 1, wave: 1, boop: 1, juggle: 1 }, firstDate: '2026-01-01' } });
  late.visits = 12; late.activeMs = 600 * S;
  assert.ok(unlockedTiers(late).includes('legendary'));
  const got = new Set();
  const r2 = prng(99);
  for (let t = 1; t <= 200000; t++) { const d = decide(late, ev('tick'), t * S, r2); if (d) got.add(d.name); }
  assert.ok(got.has('conga'), 'conga reachable');
  assert.ok(!got.has('bow'), 'bow only from a solve');
  for (const n of got) assert.ok(ALL_NAMES.includes(n));
});

test('the body draws every animation of the pool and nothing else', async () => {
  const { ANIMATIONS } = await import('../public/js/critter.js');
  assert.deepEqual(Object.keys(ANIMATIONS).sort(), [...ALL_NAMES].sort());
});

test('pool only uses contract animation names', () => {
  assert.deepEqual(Object.values(TIERS).flatMap((t) => t.names).sort(),
    ['bow', 'boop', 'conga', 'stamp_block', 'juggle', 'nap', 'peek', 'scroll_tease', 'steal_letter', 'tickle_rail', 'wave'].sort());
});

test('combo: 4 words within 12 s -> juggle; slower does not', () => {
  const st = ready();
  const w = (n, t) => decide(st, ev('cam:word', { entry: n, dir: 'A', n, cells: [] }), t * S, never);
  assert.equal(w(1, 100), null);
  assert.equal(w(2, 104), null);
  assert.equal(w(3, 108), null);
  assert.equal(w(4, 112)?.name, 'juggle');
  // cooldown 120 s (and spacing)
  assert.equal(w(5, 114), null);
  assert.equal(w(6, 116), null);
  assert.equal(w(7, 118), null);
  // too slow: the first entry falls out of the window before the fourth is full
  const slow = ready();
  const s2 = (n, t) => decide(slow, ev('cam:word', { entry: n, dir: 'D', n, cells: [] }), t * S, never);
  s2(1, 100); s2(2, 105); s2(3, 110);
  assert.equal(s2(4, 113), null);
  // the same entry filled again does not count twice
  const again = ready();
  const s3 = (n, t) => decide(again, ev('cam:word', { entry: n, dir: 'A', n, cells: [] }), t * S, never);
  s3(1, 100); s3(1, 102); s3(2, 104);
  assert.equal(s3(3, 106), null);
});

test('combo: 5 erases within 6 s -> steal_letter with the last cell', () => {
  const st = ready();
  let d = null;
  for (let i = 0; i < 4; i++) { d = decide(st, ev('cam:erase', { cell: 10 + i }), (100 + i) * S, never); assert.equal(d, null); }
  d = decide(st, ev('cam:erase', { cell: 14 }), 104 * S, never);
  assert.deepEqual(d, { name: 'steal_letter', target: { cell: 14 } });
  // five erases spread over more than 6 s do not count
  const slow = ready();
  for (let i = 0; i < 4; i++) decide(slow, ev('cam:erase', { cell: i }), (100 + i * 2) * S, never);
  assert.equal(decide(slow, ev('cam:erase', { cell: 4 }), 109 * S, never), null);
  // a typed letter in between breaks the streak
  const st2 = ready();
  for (let i = 0; i < 4; i++) decide(st2, ev('cam:erase', { cell: i }), (100 + i) * S, never);
  decide(st2, ev('cam:type', { cell: 3, letter: 'X', row: 0, col: 3 }), 104 * S, never);
  assert.equal(decide(st2, ev('cam:erase', { cell: 3 }), 105 * S, never), null);
});

test('combo: clue list top->bottom->top within 6 s -> scroll_tease', () => {
  const st = ready();
  const sc = (top, t) => decide(st, ev('cam:scroll', { list: 'A', top, max: 400 }), t, never);
  assert.equal(sc(0, 100 * S), null);
  assert.equal(sc(200, 101 * S), null);
  assert.equal(sc(400, 102 * S), null);
  assert.deepEqual(sc(0, 104 * S), { name: 'scroll_tease', target: {} });
  // too slow
  const slow = ready();
  const s2 = (top, t) => decide(slow, ev('cam:scroll', { list: 'A', top, max: 400 }), t, never);
  s2(0, 100 * S); s2(400, 104 * S);
  assert.equal(s2(0, 108 * S), null);
});

test('combo: 20 s idle with the puzzle unsolved -> nap, once per cooldown', () => {
  const st = ready();
  decide(st, ev('cam:type', { cell: 1, letter: 'A', row: 0, col: 1 }), 100 * S, never);
  assert.equal(decide(st, ev('tick'), 119 * S, never), null);
  assert.equal(decide(st, ev('tick'), 120 * S, never)?.name, 'nap');
  assert.equal(decide(st, ev('tick'), 121 * S, never), null);
  assert.equal(decide(st, ev('tick'), 200 * S, never), null); // spacing ok, nap on cooldown (120 s from 120)
  assert.equal(decide(st, ev('tick'), 240 * S, never)?.name, 'nap');
  const solved = ready();
  solved.solved = true;
  decide(solved, ev('cam:type', { cell: 1, letter: 'A', row: 0, col: 1 }), 100 * S, never);
  assert.equal(decide(solved, ev('tick'), 200 * S, never), null);
});

test('combo: C, A, M in consecutive cells -> wave and found counter', () => {
  const st = ready();
  const ty = (letter, col, t, row = 2) => decide(st, ev('cam:type', { cell: row * 5 + col, letter, row, col }), t * S, never);
  assert.equal(ty('C', 0, 100), null);
  assert.equal(ty('A', 1, 101), null);
  assert.deepEqual(ty('M', 2, 102), { name: 'wave', target: { cell: 2 * 5 + 2 } });
  assert.equal(st.found, 1);
  // not consecutive cells: no
  const st2 = ready();
  const t2 = (letter, col, t) => decide(st2, ev('cam:type', { cell: col, letter, row: 0, col }), t * S, never);
  t2('C', 0, 100); t2('A', 2, 101); t2('M', 3, 102);
  assert.equal(st2.found, 0);
  // found counts even while the spacing blocks the animation
  ty('C', 0, 110, 4); ty('A', 1, 111, 4);
  assert.equal(ty('M', 2, 112, 4), null);
  assert.equal(st.found, 2);
});

test('combo: clean solve -> bow (priority); clean solve under 60 s on a streak of 3 -> conga; unclean -> nothing', () => {
  const st = ready();
  st.lastAppear = 99 * S; // spacing would block a normal combo
  assert.equal(decide(st, ev('cam:solve', { secs: 400, clean: true, streak: 1 }), 100 * S, never)?.name, 'bow');
  const fast = ready();
  assert.equal(decide(fast, ev('cam:solve', { secs: 59, clean: true, streak: 3 }), 100 * S, never)?.name, 'conga');
  const notFastEnough = ready();
  assert.equal(decide(notFastEnough, ev('cam:solve', { secs: 60, clean: true, streak: 3 }), 100 * S, never)?.name, 'bow');
  const slowStreak = ready();
  assert.equal(decide(slowStreak, ev('cam:solve', { secs: 40, clean: true, streak: 2 }), 100 * S, never)?.name, 'bow');
  const dirty = ready();
  assert.equal(decide(dirty, ev('cam:solve', { secs: 40, clean: false, streak: 5 }), 100 * S, never), null);
});

test('combo: checking the same word twice -> peek; fifth entry filled -> boop; reveal -> stamp_block', () => {
  const st = ready();
  decide(st, ev('cam:select', { entry: 4, dir: 'A', n: 4, cell: 8 }), 100 * S, never);
  assert.equal(decide(st, ev('cam:check', { kind: 'word', wrong: 1 }), 101 * S, never), null);
  assert.equal(decide(st, ev('cam:check', { kind: 'word', wrong: 1 }), 105 * S, never)?.name, 'peek');

  const half = ready();
  const w = (n, dir, t) => decide(half, ev('cam:word', { entry: n, dir, n, cells: [] }), t * S, never);
  decide(half, ev('cam:type', { cell: 13, letter: 'Q', row: 2, col: 3 }), 100 * S, never);
  assert.equal(w(1, 'A', 101), null);
  assert.equal(w(5, 'A', 120), null);
  assert.equal(w(1, 'A', 130), null); // the same entry again is not a new one
  assert.equal(w(6, 'A', 140), null);
  assert.equal(w(1, 'D', 150), null);
  assert.deepEqual(w(2, 'D', 160), { name: 'boop', target: { cell: 13 } });
  assert.equal(w(3, 'D', 230), null); // the sixth entry is past the halfway mark
  // the same count on a later puzzle load counts again
  decide(half, ev('cam:load', { solved: false }), 500 * S, never);
  for (let i = 1; i < 5; i++) assert.equal(w(i, 'A', 510 + i * 10), null);
  assert.equal(w(9, 'D', 560)?.name, 'boop'); // cooldown (300 s) is over

  const rv = ready();
  assert.equal(decide(rv, ev('cam:reveal', { kind: 'letter' }), 100 * S, never)?.name, 'stamp_block');
});

test('spacing: a combo right after an appearance is held back', () => {
  const st = ready();
  for (let i = 0; i < 5; i++) decide(st, ev('cam:erase', { cell: i }), (100 + i) * S, never);
  // steal_letter fired at 104; 5 more erases 30 s later must not fire again
  let d = null;
  for (let i = 0; i < 5; i++) d = decide(st, ev('cam:erase', { cell: i }), (134 + i) * S, never);
  assert.equal(d, null);
});

test('flags suppress everything: reduced, paused, overlay, card', () => {
  for (const flags of [{ reduced: true }, { overlay: true }, { card: true }, { paused: true }]) {
    const st = ready();
    let d = null;
    for (let i = 0; i < 5; i++) d = decide(st, ev('cam:erase', { cell: i }, flags), (100 + i) * S, never);
    assert.equal(d, null, JSON.stringify(flags));
    assert.equal(decide(st, ev('tick', {}, flags), 200 * S, () => 0), null);
    assert.equal(decide(st, ev('cam:solve', { secs: 100, clean: true, streak: 1 }, flags), 210 * S, never), null);
  }
  const p = ready();
  decide(p, ev('cam:pause', { auto: false }), 100 * S, never);
  assert.equal(decide(p, ev('tick'), 101 * S, () => 0), null);
  for (let i = 0; i < 5; i++) assert.equal(decide(p, ev('cam:erase', { cell: i }), (102 + i) * S, never), null);
  decide(p, ev('cam:resume', { auto: false }), 110 * S, never);
  assert.notEqual(decide(p, ev('tick'), 111 * S, () => 0), null);
});

test('paused time does not count as play time', () => {
  const st = createState(null);
  beginVisit(st, '2027-01-01');
  decide(st, ev('cam:load', { solved: false }), 0, never);
  decide(st, ev('cam:pause', {}), 1 * S, never);
  for (let t = 2; t <= 200; t++) decide(st, ev('tick'), t * S, () => 0);
  assert.ok(st.activeMs < 5 * S);
});

test('serialize -> createState round-trips the discovery log', () => {
  const st = ready();
  decide(st, ev('cam:reveal', { kind: 'letter' }), 100 * S, never);
  st.found = 2;
  const json = JSON.parse(JSON.stringify(serialize(st)));
  const back = createState(json);
  assert.deepEqual(back.seen, st.seen);
  assert.equal(back.seen.stamp_block, 1);
  assert.equal(back.found, 2);
  assert.equal(back.visits, st.visits);
  assert.equal(back.firstDate, st.firstDate);
  assert.deepEqual(serialize(back), serialize(st));
  // garbage input is tolerated
  assert.deepEqual(createState('nope').seen, {});
  assert.deepEqual(createState({ seen: { bogus: 3, peek: 2 } }).seen, { peek: 2 });
  // a name from an earlier design is dropped, the others stay
  assert.deepEqual(createState({ seen: { ink_doodle: 4, boop: 1 } }).seen, { boop: 1 });
});

test('chance rises with time on page and visits', async () => {
  const { chanceFor } = await import('../public/js/critter-brain.js');
  const a = ready({ visits: 1, active: 0 }), b = ready({ visits: 1, active: 900 }), c = ready({ visits: 15, active: 900 });
  assert.ok(chanceFor(a) < chanceFor(b) && chanceFor(b) < chanceFor(c));
  assert.equal(CONFIG.spacingMs, 60 * S);
});
