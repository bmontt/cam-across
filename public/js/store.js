// What this browser remembers: one JSON value per key in localStorage, under one prefix.
import { nyToday, addDays } from './dates.js';
import { currentStreak } from './stats.js';
import { normalize, same } from './sync.js';

const NS = 'camacross:v1:';

/** Read and write JSON values; a browser that blocks storage plays without saving. */
export const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(NS + key);
      return v == null ? fallback : JSON.parse(v);
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(NS + key, JSON.stringify(value)); } catch { /* private mode */ }
  },
};

/** What this tab remembers until it closes: one JSON value per key in sessionStorage, under the same prefix. */
export const session = {
  get(key, fallback) {
    try {
      const v = sessionStorage.getItem(NS + key);
      return v == null ? fallback : JSON.parse(v);
    } catch { return fallback; }
  },
  set(key, value) {
    try { sessionStorage.setItem(NS + key, JSON.stringify(value)); } catch { /* private mode */ }
  },
};

/** Future puzzles stay locked. ?preview=on opens them on this device; ?preview=off locks them again. */
export function previewMode() {
  const q = new URLSearchParams(location.search).get('preview');
  if (q === 'on') store.set('preview', true);
  if (q === 'off') store.set('preview', false);
  return !!store.get('preview', false);
}

/** The solved puzzles: { [date]: { on: the New York date of the solve, secs, clean } }. */
export function solvedMap() { return store.get('solved', {}); }

/**
 * Days in a row solved on their own day, ending today or yesterday.
 * @param {string} [today] YYYY-MM-DD
 * @param {object} [solved] a solved map (default: the stored one)
 */
export function streak(today = nyToday(), solved = solvedMap()) {
  return currentStreak(solved, today);
}

/**
 * This device's progress as a sync document (sync.js): the saved puzzle states, the solved map and
 * the discovery log. Theme, scene, preview and the lab stay on the device.
 * @param {{ first: string, last: string }} range the first and the last puzzle date
 * @returns {import('./sync.js').Doc}
 */
export function progressDoc({ first, last }) {
  const puzzles = {};
  for (let date = first; date <= last; date = addDays(date, 1)) {
    const saved = store.get(`p:${date}`, null);
    if (saved) puzzles[date] = saved;
  }
  return normalize({ puzzles, solved: solvedMap(), critter: store.get('critter', null) }, { first, last, now: Date.now() });
}

/**
 * Write a merged document over this device's progress; only what differs from `local` is written.
 * The fastest clean time follows the solved map when a solve there beats it.
 * @param {import('./sync.js').Doc} merged
 * @param {import('./sync.js').Doc} local what progressDoc returned just before, with nothing saved since
 * @returns {string[]} the puzzle dates whose saved state or solve changed
 */
export function applyProgress(merged, local) {
  const changed = [];
  for (const [date, state] of Object.entries(merged.puzzles)) {
    if (same(state, local.puzzles[date])) continue;
    store.set(`p:${date}`, state);
    changed.push(date);
  }
  for (const [date, solve] of Object.entries(merged.solved)) if (!same(solve, local.solved[date]) && !changed.includes(date)) changed.push(date);
  if (!same(merged.solved, local.solved)) store.set('solved', merged.solved);
  if (merged.critter && !same(merged.critter, local.critter)) store.set('critter', { v: 1, ...merged.critter });
  const times = Object.values(merged.solved).filter((s) => s.clean && s.secs > 0).map((s) => s.secs);
  const best = store.get('best', null);
  if (times.length && (best === null || Math.min(...times) < best)) store.set('best', Math.min(...times));
  return changed;
}
