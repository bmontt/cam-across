// What the earlier puzzles rule out for a date: the cooldown window and the answer lists.
import { COOLDOWN_DAYS, answersOf } from './puzzle.js';

/**
 * The history of `dates[index]`, read from the puzzles before it.
 * @param {string[]} dates the run of dates, in order
 * @param {number} index the position of the date in `dates`
 * @param {(date: string) => object | null} read returns the puzzle object of an earlier date, or null if it has none
 * @returns {import('./puzzle.js').History}
 */
export function historyFor(dates, index, read) {
  const recent = new Set();
  const past = [];
  for (let k = 0; k < index; k++) {
    const puzzle = read(dates[k]);
    if (!puzzle) continue;
    const answers = answersOf(puzzle);
    past.push(answers);
    if (k >= index - COOLDOWN_DAYS) for (const a of answers) recent.add(a);
  }
  return { recent, past };
}
