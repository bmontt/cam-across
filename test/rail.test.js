import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepSpring, bandAt, bumpProfile, softCap, mergeProfile, trailStyle, SPRINGS, SHAPES } from '../public/js/rail.js';

const NOTCH = SPRINGS.main;   // stiffness 700, damping 34: wn 26.5 rad/s, damping ratio 0.64
const SUB = SPRINGS.sub;      // stiffness 480, damping 30: wn 21.9 rad/s, damping ratio 0.68
const AMP = SPRINGS.amp;      // stiffness 520, damping 40: wn 22.8 rad/s, damping ratio 0.88
const POP = SPRINGS.pop;      // stiffness 900, damping 24: wn 30 rad/s, damping ratio 0.4
const STEP = 1 / 120;         // the rail's fixed integration step

/** Step a spring from rest at `from` toward `to` for `seconds`; returns the final state, the highest position seen and a sampler. */
function run({ from = 0, to = 1, seconds, dt = STEP, params = NOTCH }) {
  const state = { x: from, v: 0 };
  let peak = from;
  for (let i = 0, n = Math.round(seconds / dt); i < n; i++) {
    stepSpring(state, to, dt, params);
    peak = Math.max(peak, state.x);
  }
  return { state, peak };
}

/** The first time (s) a 0 to 1 spring reaches `level`, and the last time it is outside `level` of 1. */
function timing(params, { reach = 0.9, band = 0.02 } = {}) {
  const state = { x: 0, v: 0 };
  let reached = null;
  let settled = 0;
  for (let i = 1; i <= 240; i++) {
    stepSpring(state, 1, STEP, params);
    if (reached == null && state.x >= reach) reached = i * STEP;
    if (Math.abs(state.x - 1) > band) settled = i * STEP;
  }
  return { reached, settled };
}

test('stepSpring mutates and returns the state it was given', () => {
  const state = { x: 0, v: 0 };
  assert.equal(stepSpring(state, 1, STEP, NOTCH), state);
  assert.ok(state.v > 0 && state.x > 0, 'a step toward a higher target moves up');
});

test('stepSpring at the target with no velocity stays still', () => {
  const state = { x: 5, v: 0 };
  stepSpring(state, 5, STEP, NOTCH);
  assert.deepEqual(state, { x: 5, v: 0 });
});

test('stepSpring converges to the target and comes to rest', () => {
  const { state } = run({ seconds: 3 });
  assert.ok(Math.abs(state.x - 1) < 1e-6, `x = ${state.x}`);
  assert.ok(Math.abs(state.v) < 1e-6, `v = ${state.v}`);
});

test('stepSpring converges downward and from a far start too', () => {
  const down = run({ from: 100, to: -40, seconds: 4 }).state;
  assert.ok(Math.abs(down.x + 40) < 1e-4, `x = ${down.x}`);
});

test('stepSpring overshoots a little: the peak of a 0 to 1 step is between 1.04 and 1.10', () => {
  const { peak } = run({ seconds: 2 });
  assert.ok(peak > 1.04 && peak < 1.10, `peak = ${peak}`);
});

test('stepSpring overshoot scales with the step size, so the peak is the same on a 0 to 100 step', () => {
  const unit = run({ seconds: 2 }).peak;
  const big = run({ to: 100, seconds: 2 }).peak;
  assert.ok(Math.abs(big / 100 - unit) < 1e-9);
});

test('the amplitude spring is nearly critically damped: it overshoots far less than the notch', () => {
  const notch = run({ seconds: 2 }).peak;
  const amp = run({ seconds: 2, params: AMP }).peak;
  assert.ok(amp < notch, `amp ${amp} vs notch ${notch}`);
  assert.ok(amp < 1.005, `amp peak ${amp}`);
});

test('stepSpring is deterministic at one fixed dt: two runs match exactly', () => {
  const a = run({ seconds: 0.7 }).state;
  const b = run({ seconds: 0.7 }).state;
  assert.deepEqual(a, b);
});

test('stepSpring gives the same motion at 120 and 60 steps a second, to within a pixel in a thousand', () => {
  const fine = run({ seconds: 0.5, dt: 1 / 120 }).state;
  const coarse = run({ seconds: 0.5, dt: 1 / 60 }).state;
  assert.ok(Math.abs(fine.x - coarse.x) < 0.005, `${fine.x} vs ${coarse.x}`);
});

test('every spring stays finite and settles from a large displacement and a hard shove', () => {
  for (const params of [NOTCH, SUB, AMP, POP]) {
    const state = { x: 1000, v: -8000 };
    for (let i = 0; i < 120 * 10; i++) stepSpring(state, 0, STEP, params);
    assert.ok(Math.abs(state.x) < 1e-6 && Math.abs(state.v) < 1e-4, `${JSON.stringify(state)}`);
  }
});

test('the main notch is quick: 90 % of the way in about 100 ms, within 2 % of the target by 250 ms', () => {
  const { reached, settled } = timing(NOTCH);
  assert.ok(reached >= 0.08 && reached <= 0.16, `reached ${reached}`);
  assert.ok(settled <= 0.25, `settled ${settled}`);
});

test('the sub-notch is related but softer: it arrives later, overshoots less and settles within 320 ms', () => {
  const main = timing(NOTCH);
  const sub = timing(SUB);
  assert.ok(sub.reached > main.reached, `${sub.reached} vs ${main.reached}`);
  assert.ok(sub.settled <= 0.32, `settled ${sub.settled}`);
  const peak = run({ seconds: 2, params: SUB }).peak;
  assert.ok(peak > 1.02 && peak < run({ seconds: 2 }).peak, `sub peak ${peak}`);
});

test('the pop spring rings a little and is quiet again within 300 ms', () => {
  const { settled } = timing(POP);
  assert.ok(settled <= 0.3, `settled ${settled}`);
  assert.ok(run({ seconds: 2, params: POP }).peak > 1.05, 'it overshoots, which is the pop');
});

test('retargeting mid-flight adds no energy: a fast back-and-forth never leaves the span of its targets by more than the overshoot', () => {
  const state = { x: 0, v: 0 };
  let top = 0;
  let bottom = 0;
  for (let i = 0; i < 120 * 3; i++) {
    stepSpring(state, Math.floor(i / 12) % 2 ? 0 : 100, STEP, NOTCH);
    top = Math.max(top, state.x);
    bottom = Math.min(bottom, state.x);
  }
  assert.ok(top < 112 && bottom > -12, `${bottom} … ${top}`);
});

test('bandAt maps 0 to 1 onto the bands in order', () => {
  const bands = [0, 0.1, 0.24, 0.25, 0.49, 0.5, 0.74, 0.75, 0.99].map((p) => bandAt(p, 4));
  assert.deepEqual(bands, [0, 0, 0, 1, 1, 2, 2, 3, 3]);
});

test('bandAt puts an exact band edge in the band that starts there', () => {
  assert.equal(bandAt(0.25, 4), 1);
  assert.equal(bandAt(0.5, 4), 2);
  assert.equal(bandAt(0.75, 4), 3);
  assert.equal(bandAt(0.5, 2), 1);
});

test('bandAt clamps at both ends', () => {
  assert.equal(bandAt(-0.5, 4), 0);
  assert.equal(bandAt(-Infinity, 4), 0);
  assert.equal(bandAt(1, 4), 3, 'exactly 1 is the last band, not one past it');
  assert.equal(bandAt(7, 4), 3);
  assert.equal(bandAt(Infinity, 4), 3);
});

test('bandAt with one band is always 0, and every band is reachable for any count', () => {
  for (const p of [-1, 0, 0.5, 1, 2]) assert.equal(bandAt(p, 1), 0);
  for (const n of [2, 3, 4, 7]) {
    const seen = new Set();
    for (let k = 0; k <= 1000; k++) seen.add(bandAt(k / 1000, n));
    assert.deepEqual([...seen].sort((a, b) => a - b), [...Array(n).keys()]);
  }
});

test('the sub-notch is about half the main notch in height and bulge, and the cap sits above the main bulge', () => {
  assert.equal(SHAPES.sub.height * 2, SHAPES.main.height);
  assert.equal(SHAPES.sub.bulge * 2, SHAPES.main.bulge);
  assert.ok(SHAPES.cap > SHAPES.main.bulge && SHAPES.cap < SHAPES.main.bulge + SHAPES.sub.bulge);
});

test('bumpProfile peaks at the centre, is flat there and is zero outside the half height', () => {
  assert.equal(bumpProfile(0, 18, 18, 6), 6);
  assert.equal(bumpProfile(18, 18, 18, 6), 0);
  assert.equal(bumpProfile(-30, 18, 18, 6), 0);
  assert.ok(Math.abs(bumpProfile(0.1, 18, 18, 6) - 6) < 1e-3, 'flat at the peak');
  assert.ok(bumpProfile(17.9, 18, 18, 6) < 1e-3, 'flat at the feet');
});

test('bumpProfile with unequal halves stays continuous and peaks at the centre', () => {
  assert.equal(bumpProfile(0, 24, 14, 6), 6);
  assert.ok(Math.abs(bumpProfile(-1e-9, 24, 14, 6) - bumpProfile(1e-9, 24, 14, 6)) < 1e-9);
  assert.equal(bumpProfile(-24, 24, 14, 6), 0);
  assert.equal(bumpProfile(14, 24, 14, 6), 0);
  assert.equal(bumpProfile(5, 0, 0, 6), 0, 'a zero half height is no bump');
});

test('softCap passes values through up to the knee, with the same slope after it, and never reaches the cap', () => {
  assert.equal(softCap(3, 6, 8), 3);
  assert.equal(softCap(6, 6, 8), 6);
  const slope = (a, b) => (softCap(b, 6, 8) - softCap(a, 6, 8)) / (b - a);
  assert.ok(Math.abs(slope(5.99, 6) - slope(6, 6.01)) < 0.01);
  assert.ok(softCap(100, 6, 8) <= 8 && softCap(100, 6, 8) > 7.99);
  let prev = -Infinity;
  for (let s = 0; s <= 20; s += 0.25) {
    const v = softCap(s, 6, 8);
    assert.ok(v >= prev && v < 8.0000001, `monotonic and under the cap at ${s}`);
    prev = v;
  }
});

/** The merged bulge of a main and a sub-notch whose centres are `gap` px apart, sampled every px. */
function merged(gap, { main = SHAPES.main, sub = SHAPES.sub } = {}) {
  const out = [];
  for (let y = -40; y <= gap + 40; y += 0.5) {
    out.push(mergeProfile(bumpProfile(y, main.height / 2, main.height / 2, main.bulge), bumpProfile(y - gap, sub.height / 2, sub.height / 2, sub.bulge)));
  }
  return out;
}

test('mergeProfile never exceeds the cap, for any spacing of the two notches', () => {
  for (const gap of [0, 4, 10, 18, 24, 27, 30, 40, 60]) {
    assert.ok(Math.max(...merged(gap)) <= SHAPES.cap, `gap ${gap}`);
  }
});

test('mergeProfile of two notches far apart is just the two bumps, untouched', () => {
  const lone = merged(80);
  assert.ok(Math.abs(Math.max(...lone) - SHAPES.main.bulge) < 1e-6);
  assert.ok(lone.every((v) => v >= 0));
});

test('mergeProfile is smooth where the notches meet: no kink at any spacing', () => {
  for (let gap = 0; gap <= 60; gap += 3) {
    const v = merged(gap);
    let worst = 0;
    for (let i = 1; i < v.length - 1; i++) worst = Math.max(worst, Math.abs(v[i + 1] - 2 * v[i] + v[i - 1]));
    assert.ok(worst < 0.2, `gap ${gap}: second difference ${worst}`);
  }
});

test('mergeProfile of notches within a few px is one bulge: it has a single peak', () => {
  for (const gap of [0, 3, 6]) {
    const v = merged(gap);
    let turns = 0;
    for (let i = 1; i < v.length - 1; i++) if (v[i] > v[i - 1] + 1e-9 && v[i] > v[i + 1] + 1e-9) turns++;
    assert.ok(turns <= 1, `gap ${gap}: ${turns} peaks`);
  }
});

test('trailStyle: holiday ids draw glyphs, mood ids a comet, everyday ids echoes', () => {
  for (const id of ['christmas', 'halloween', 'new-years-day', 'thanksgiving']) assert.equal(trailStyle(id), 'glyphs', id);
  for (const id of ['mood-food', 'mood-sea']) assert.equal(trailStyle(id), 'comet', id);
  for (const id of ['day-harbor', 'day-ember']) assert.equal(trailStyle(id), 'echo', id);
});

test('trailStyle: a missing id draws echoes, and only a leading prefix counts', () => {
  assert.equal(trailStyle(undefined), 'echo');
  assert.equal(trailStyle(''), 'echo');
  assert.equal(trailStyle('summer-mood-day-x'), 'glyphs');
});
