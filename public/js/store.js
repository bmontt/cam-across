// What this browser remembers: one JSON value per key in localStorage, under one prefix.
import { nyToday } from './dates.js';
import { currentStreak } from './stats.js';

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
