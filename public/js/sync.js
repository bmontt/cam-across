// The progress document that signed-in devices share, and the merge of two copies of it.
// Pure: no DOM, no storage, no network. The browser (store.js, account.js) and the function
// (api/) import this one file, so a copy is read the same way on both sides.
//
// A document is { v, puzzles, solved, critter }:
//   puzzles  one saved state per puzzle date: { letters, flags, secs, solved, checks, reveals, updated }
//   solved   the solved map of stats.js: { [date]: { on, secs, clean } }
//   critter  the discovery log of the easter egg (visits, seen, found, firstDate), or null
// Theme, scene, preview and the lab are personal to a device and are not part of it.
import { addDays } from './dates.js';

/** The version of the document's shape. */
export const VERSION = 1;

const MAX_SECS = 360000;     // 100 hours on one puzzle
const MAX_COUNT = 10000;     // checks, reveals, visits, sightings
const MAX_CELLS = 64;        // a saved grid is at most 8×8
const MAX_SEEN = 64;         // animations of the discovery log
const FUTURE_MS = 24 * 3600 * 1000; // a clock may run a day ahead; a timestamp beyond that is cut back

/**
 * @typedef {{ letters: string, flags: string, secs: number, solved: boolean, checks: number, reveals: number, updated: number }} PuzzleState
 *   `letters` is A–Z or `.` per cell, `flags` a digit 0–7 per cell, `updated` the time (ms) of the last change to the letters or the help (0 when unknown)
 * @typedef {{ on: string, secs: number, clean: boolean }} Solve
 * @typedef {{ visits: number, seen: Record<string, number>, found: number, firstDate: string|null }} Critter
 * @typedef {{ v: number, puzzles: Record<string, PuzzleState>, solved: Record<string, Solve>, critter: Critter|null }} Doc
 */

/** @returns {Doc} a document with no progress */
export function emptyDoc() {
  return { v: VERSION, puzzles: {}, solved: {}, critter: null };
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && addDays(s, 0) === s;
const whole = (v, max) => (Number.isInteger(v) ? Math.min(Math.max(v, 0), max) : 0);
const byKey = ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0);

function puzzleState(s, now) {
  if (!isObject(s) || typeof s.letters !== 'string' || typeof s.flags !== 'string') return null;
  if (!new RegExp(`^[A-Z.]{1,${MAX_CELLS}}$`).test(s.letters) || !/^[0-7]+$/.test(s.flags) || s.flags.length !== s.letters.length) return null;
  return {
    letters: s.letters, flags: s.flags,
    secs: whole(s.secs, MAX_SECS), solved: s.solved === true,
    checks: whole(s.checks, MAX_COUNT), reveals: whole(s.reveals, MAX_COUNT),
    updated: whole(s.updated, now + FUTURE_MS),
  };
}

function solve(s) {
  if (!isObject(s) || !isDate(s.on)) return null;
  return { on: s.on, secs: whole(s.secs, MAX_SECS), clean: s.clean === true };
}

function critter(c) {
  if (!isObject(c)) return null;
  const seen = {};
  const named = isObject(c.seen) ? Object.entries(c.seen).filter(([name, n]) => /^[a-z0-9_]{1,32}$/.test(name) && whole(n, MAX_COUNT) > 0) : [];
  for (const [name, n] of named.sort(byKey).slice(0, MAX_SEEN)) seen[name] = whole(n, MAX_COUNT);
  return { visits: whole(c.visits, MAX_COUNT), seen, found: whole(c.found, MAX_COUNT), firstDate: isDate(c.firstDate) ? c.firstDate : null };
}

/**
 * Read any value as a document: known keys only, dates inside the puzzle range, letters A–Z,
 * numbers bounded. Whatever does not fit is dropped. Equal progress always gives equal JSON
 * (keys sorted), so two documents are compared as text.
 * @param {unknown} value
 * @param {{ first: string, last: string, now: number }} context the first and the last puzzle date; `now` the time in ms, which bounds `updated`
 * @returns {Doc}
 */
export function normalize(value, { first, last, now }) {
  const doc = emptyDoc();
  if (!isObject(value)) return doc;
  const inRange = (date) => isDate(date) && date >= first && date <= last;
  const rows = (map, read) => (isObject(map) ? Object.entries(map).filter(([date]) => inRange(date)).sort(byKey).map(([date, v]) => [date, read(v)]).filter(([, v]) => v) : []);
  doc.puzzles = Object.fromEntries(rows(value.puzzles, (s) => puzzleState(s, now)));
  doc.solved = Object.fromEntries(rows(value.solved, solve));
  doc.critter = critter(value.critter);
  return doc;
}

/** The order of two values of one date: negative when `a` is the one to keep. A tie that cannot be told apart by progress ends in the text of the two. */
const text = (v) => JSON.stringify(v);
const tie = (a, b) => (text(a) < text(b) ? -1 : text(a) > text(b) ? 1 : 0);

/**
 * A solved state beats an unsolved one. Two solved states: the quicker. Two unsolved states: the
 * later change, then the longer time. Whole states only, so letters are never mixed.
 */
function stateOrder(a, b) {
  if (a.solved !== b.solved) return a.solved ? -1 : 1;
  if (a.solved) return a.secs - b.secs || tie(a, b);
  return b.updated - a.updated || b.secs - a.secs || tie(a, b);
}

/** The earlier solve; on one day the helped solve (so help is never forgotten), then the quicker one. */
function solveOrder(a, b) {
  if (a.on !== b.on) return a.on < b.on ? -1 : 1;
  if (a.clean !== b.clean) return a.clean ? 1 : -1;
  return a.secs - b.secs || tie(a, b);
}

function union(a, b, order) {
  const out = {};
  for (const date of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    out[date] = !a[date] ? b[date] : !b[date] ? a[date] : order(a[date], b[date]) <= 0 ? a[date] : b[date];
  }
  return out;
}

function mergeCritter(a, b) {
  if (!a || !b) return a ?? b;
  const seen = {};
  for (const name of [...new Set([...Object.keys(a.seen), ...Object.keys(b.seen)])].sort()) seen[name] = Math.max(a.seen[name] ?? 0, b.seen[name] ?? 0);
  const firstDate = [a.firstDate, b.firstDate].filter(Boolean).sort()[0] ?? null;
  return { visits: Math.max(a.visits, b.visits), seen, found: Math.max(a.found, b.found), firstDate };
}

/**
 * Join two documents (both from normalize). Per puzzle date the better whole state wins; the solved
 * map keeps the earlier solve; the discovery log takes the larger counts and the earlier first day.
 * The join is commutative, associative and idempotent, so devices reach the same document in any order.
 * @param {Doc} a
 * @param {Doc} b
 * @returns {Doc}
 */
export function merge(a, b) {
  return { v: VERSION, puzzles: union(a.puzzles, b.puzzles, stateOrder), solved: union(a.solved, b.solved, solveOrder), critter: mergeCritter(a.critter, b.critter) };
}

/**
 * Whether two documents (both from normalize or merge) hold the same progress.
 * @param {Doc} a
 * @param {Doc} b
 * @returns {boolean}
 */
export function same(a, b) {
  return text(a) === text(b);
}
