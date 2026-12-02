// The calendar: which flavour a date gets.
import { weekday } from './dates.js';

/**
 * The flavour of each weekday (index 0 = Sunday). A flavour leans the fill toward words that
 * carry its bank tags; it is named on the page only when the finished grid really shows it.
 */
export const FLAVORS = [
  { id: 'bigworld', name: 'Big World', tags: ['travel', 'food', 'film', 'sport'] },
  { id: 'home', name: 'Home Base', tags: ['home'] },
  { id: 'puzzles', name: 'Wordplay', tags: ['puzzles'] },
  { id: 'world', name: 'Worldly', tags: ['world'] },
  { id: 'music', name: 'Music', tags: ['music'] },
  { id: 'mathcs', name: 'Math & CS', tags: ['mathcs'] },
  { id: 'science', name: 'Science', tags: ['science'] },
];

/**
 * The plan for a date.
 * @param {string} date YYYY-MM-DD
 * @returns {{ date: string, weekday: number, flavor: { id: string, name: string, tags: string[] } }}
 */
export function planFor(date) {
  const wd = weekday(date);
  return { date, weekday: wd, flavor: FLAVORS[wd] };
}
