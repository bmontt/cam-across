// What the archive's statistics card says, worked out from the solved map. Pure: no DOM, no storage.
import { addDays } from './dates.js';

/** The difficulty labels of the puzzles, easiest first (the `label` of each puzzle in puzzles/manifest.json). */
export const LABELS = ['Tricky', 'Hard', 'Fiendish'];

/**
 * @typedef {{ on: string, secs: number, clean: boolean }} Solve one solved puzzle: the New York date it was solved on, its time, and whether it was solved without checks or reveals
 * @typedef {Record<string, Solve>} SolvedMap solves by puzzle date (YYYY-MM-DD)
 */

/** A puzzle counts for a streak only when it was solved on its own day. */
const onTime = (solved) => Object.keys(solved).filter((date) => solved[date].on === date).sort();

/**
 * Days in a row solved on their own day, ending today or yesterday.
 * @param {SolvedMap} solved
 * @param {string} today YYYY-MM-DD
 * @returns {number}
 */
export function currentStreak(solved, today) {
  const onDay = (d) => solved[d]?.on === d;
  let d = onDay(today) ? today : addDays(today, -1);
  let n = 0;
  while (onDay(d)) { n++; d = addDays(d, -1); }
  return n;
}

/**
 * The longest run of days solved on their own day, at any time.
 * @param {SolvedMap} solved
 * @returns {number}
 */
export function longestStreak(solved) {
  let best = 0, run = 0, prev = null;
  for (const date of onTime(solved)) {
    run = prev !== null && addDays(prev, 1) === date ? run + 1 : 1;
    best = Math.max(best, run);
    prev = date;
  }
  return best;
}

const mean = (list) => Math.round(list.reduce((a, b) => a + b, 0) / list.length);

/**
 * The numbers on the card. Times count only puzzles solved without help (the rule of the result
 * card's best time), so a revealed grid cannot set a record.
 * @param {SolvedMap} solved
 * @param {{ today: string, open: number, labels: Record<string, string> }} context `open`: how many puzzles are open today; `labels`: the difficulty label by puzzle date
 * @returns {{ solved: number, open: number, clean: number, current: number, longest: number, fastest: number|null, average: number|null, byLabel: { label: string, n: number, average: number }[] }}
 *   `fastest` and `average` are null with no timed solve; `byLabel` lists the labels (in LABELS order) that have a timed solve
 */
export function summarize(solved, { today, open, labels }) {
  const entries = Object.entries(solved);
  const timed = entries.filter(([, s]) => s.clean && Number.isFinite(s.secs) && s.secs > 0);
  const times = timed.map(([, s]) => s.secs);
  const byLabel = LABELS.map((label) => {
    const own = timed.filter(([date]) => labels[date] === label).map(([, s]) => s.secs);
    return { label, n: own.length, average: own.length ? mean(own) : 0 };
  }).filter((row) => row.n > 0);
  return {
    solved: entries.length,
    open,
    clean: entries.filter(([, s]) => s.clean).length,
    current: currentStreak(solved, today),
    longest: longestStreak(solved),
    fastest: times.length ? Math.min(...times) : null,
    average: times.length ? mean(times) : null,
    byLabel,
  };
}
