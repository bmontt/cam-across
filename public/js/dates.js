// Dates in the puzzle timezone, and time formats.

/** The timezone a puzzle day follows. */
export const TZ = 'America/New_York';

/** Today's date (YYYY-MM-DD) in New York, whatever the device timezone is. */
export function nyToday() {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const get = (t) => parts.find((p) => p.type === t).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** The date `k` days after `date` (YYYY-MM-DD). */
export function addDays(date, k) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + k)).toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(date) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** A date in words; `opts` are Intl.DateTimeFormat options. */
export function longDate(date, opts = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) {
  const [y, m, d] = date.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', { ...opts, timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Seconds as m:ss (or h:mm:ss). */
export function fmtTime(secs) {
  const h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60), s = secs % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(s).padStart(2, '0')}`;
}

/**
 * The days next to `date` that have an open puzzle.
 * @param {string} date YYYY-MM-DD
 * @param {{ first: string, last: string }} range the first and the last day with an open puzzle
 * @returns {{ prev: string|null, next: string|null }} null where the range ends
 */
export function neighbours(date, { first, last }) {
  const prev = addDays(date, -1), next = addDays(date, 1);
  return { prev: prev >= first ? prev : null, next: next <= last ? next : null };
}

/**
 * The latest day whose puzzle is open.
 * @param {string} today YYYY-MM-DD, from nyToday()
 * @param {{ first: string, last: string, preview?: boolean }} range the first and the last day that has a puzzle; `preview` opens them all
 * @returns {string} today; `first` before the puzzles start (the first puzzle is open early); `last` when they end sooner or preview is on
 */
export function latestOpen(today, { first, last, preview = false }) {
  if (preview || last < today) return last;
  return today < first ? first : today;
}

/**
 * The puzzle to offer to a page after the open days moved on: only a page that shows the latest
 * open puzzle is offered a newer one (a page that shows an older puzzle already has a next day).
 * @param {string} open the day of the puzzle on the page
 * @param {string} was the latest open day when the page last looked
 * @param {string} now the latest open day now
 * @returns {string|null} `now` when the page shows `was` and `now` is later, else null
 */
export function newPuzzle(open, was, now) {
  return open === was && now > was ? now : null;
}
