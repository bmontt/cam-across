// puzzle(date, bank, recent) -> puzzle object. A pure function: no clock, no unseeded randomness.
//
// A date gets a batch of candidate fills. Each candidate is a pure function of
// (date, bank, candidate number, recent answers): a block pattern, a seeded word preference that
// leans toward unfamiliar answers and the weekday's flavour, and a node-bounded fill. The puzzle
// is the candidate with the highest difficulty score among those that pass the quality gates.
// An answer used in the COOLDOWN_DAYS before a date is not available to it, and a puzzle shares
// fewer than MAX_SHARED answers with every earlier puzzle.
import { rngFor, shuffle } from './prng.js';
import { planFor } from './calendar.js';
import { SIZE, PATTERNS, blackMask, findSlots, numberSlots } from './grid.js';
import { buildIndex, fillGrid } from './fill.js';
import { LIMITS, gateErrors, difficultyScore, difficultyLabel } from './quality.js';

export const GENERATOR_VERSION = 2;

/** Candidates per date. */
export const BATCH = 64;
/** The search budget (fill nodes) of one candidate. */
const BUDGET = 4000;
/** An answer does not come back for this many days. */
export const COOLDOWN_DAYS = 120;
/** A puzzle shares fewer than this many answers with any one earlier puzzle. */
export const MAX_SHARED = 3;

/**
 * What the earlier puzzles rule out for a date.
 * @typedef {{ recent: Set<string>, past: string[][] }} History `recent` = the answers of the
 *   COOLDOWN_DAYS before the date; `past` = the answer list of every earlier puzzle
 */
const NO_HISTORY = { recent: new Set(), past: [] };
/** Entries that must share a tag before the grid has a mood, and a flavour before it is named. */
const MOOD_MIN = 3;
/** Bank tags, in the order that breaks a tie for the mood. */
const TAGS = ['home', 'puzzles', 'mathcs', 'music', 'science', 'world', 'food', 'film', 'sport', 'travel'];

/**
 * One candidate fill, or null when the pattern does not fill inside the budget or a gate fails.
 * @param {{ date: string, flavor: { tags: string[] } }} plan from planFor
 * @param {{ version: string, words: object[] }} bank a loaded bank
 * @param {number} candidate the candidate number, 0 … BATCH - 1
 * @param {History} [history] what the earlier puzzles rule out
 * @returns {{ candidate: number, pattern: string, black: boolean[], entries: object[], score: number, onFlavor: number } | null}
 */
export function buildCandidate(plan, bank, candidate, { recent, past } = NO_HISTORY) {
  const rng = rngFor(`cam-across:g${GENERATOR_VERSION}:${bank.version}:${plan.date}:candidate:${candidate}`);
  const order = shuffle(rngFor(`cam-across:g${GENERATOR_VERSION}:${plan.date}:patterns`), PATTERNS);
  const pattern = order[candidate % order.length];
  const black = blackMask(SIZE, pattern);
  const slots = findSlots(SIZE, black);

  // word preference: unfamiliar first, then on-flavour, names and abbreviations later, seeded jitter
  const flavorTags = new Set(plan.flavor.tags);
  const scored = [];
  for (const w of bank.words) {
    if (w.a.length > SIZE || w.k === 'junk' || recent.has(w.a)) continue;
    const glue = w.k !== 'word' && w.k !== 'phrase';
    const onFlavor = w.tags.some((t) => flavorTags.has(t));
    scored.push({ a: w.a, kind: w.k, score: w.t * 2 + (onFlavor ? 1.5 : 0) - (glue ? 1.5 : 0) + rng() * 6 });
  }
  scored.sort((x, y) => y.score - x.score || (x.a < y.a ? -1 : 1));
  const res = fillGrid(SIZE * SIZE, slots, buildIndex(scored), { junk: 0, glue: LIMITS.glue }, BUDGET);
  if (!res.answers) return null;

  const record = new Map(bank.words.map((w) => [w.a, w]));
  const entries = slots.map((s, i) => {
    const w = record.get(res.answers[i]);
    // every clue is the harder of the bank's two variants
    return { dir: s.dir, cells: s.cells, a: w.a, t: w.t, k: w.k, tags: w.tags, clue: w.c[1] };
  });
  if (gateErrors(entries).length) return null;
  const answers = new Set(res.answers);
  if (past.some((list) => list.filter((a) => answers.has(a)).length >= MAX_SHARED)) return null;
  return {
    candidate,
    pattern: pattern.id,
    black,
    entries,
    score: difficultyScore(SIZE, entries),
    onFlavor: entries.filter((e) => e.tags.some((t) => flavorTags.has(t))).length,
  };
}

/**
 * The best candidate of a date's batch: the highest difficulty score; ties go to the candidate
 * with more on-flavour entries, then to the lower candidate number.
 * @param {object} plan from planFor
 * @param {object} bank a loaded bank
 * @param {History} [history] what the earlier puzzles rule out
 * @returns {{ best: object | null, passed: number }} `passed` = candidates that passed the gates
 */
export function selectCandidate(plan, bank, history = NO_HISTORY) {
  let best = null;
  let passed = 0;
  for (let candidate = 0; candidate < BATCH; candidate++) {
    const c = buildCandidate(plan, bank, candidate, history);
    if (!c) continue;
    passed++;
    if (!best || c.score > best.score || (c.score === best.score && c.onFlavor > best.onFlavor)) best = c;
  }
  return { best, passed };
}

/**
 * The puzzle for a date.
 * @param {string} date YYYY-MM-DD
 * @param {{ version: string, words: object[] }} bank a loaded bank
 * @param {History} [history] what the earlier puzzles rule out
 * @returns {object} the puzzle object that serialize() writes
 */
export function generatePuzzle(date, bank, history = NO_HISTORY) {
  const plan = planFor(date);
  const { best, passed } = selectCandidate(plan, bank, history);
  if (!best) throw new Error(`FILL FAILED for ${date}: no candidate of ${BATCH} passed the gates`);

  const { black, entries } = best;
  const letters = new Array(SIZE * SIZE).fill('#');
  for (const e of entries) e.cells.forEach((cell, p) => { letters[cell] = e.a[p]; });
  const grid = [];
  for (let r = 0; r < SIZE; r++) grid.push(letters.slice(r * SIZE, r * SIZE + SIZE).join(''));

  const byStart = new Map(entries.map((e) => [`${e.dir}${e.cells[0]}`, e]));
  const { across, down } = numberSlots(SIZE, black);
  const listed = (s) => {
    const e = byStart.get(`${s.dir}${s.cells[0]}`);
    return { n: s.num, r: s.row, c: s.col, len: s.len, a: e.a, clue: e.clue };
  };

  const tally = new Map();
  for (const e of entries) for (const t of e.tags) tally.set(t, (tally.get(t) || 0) + 1);
  const top = TAGS.reduce((lead, t) => ((tally.get(t) || 0) > (tally.get(lead) || 0) ? t : lead), TAGS[0]);

  return {
    v: GENERATOR_VERSION,
    date,
    bank: bank.version,
    seed: `cam-across:g${GENERATOR_VERSION}:${bank.version}:${date}`,
    candidate: best.candidate,
    passed,
    weekday: plan.weekday,
    size: SIZE,
    pattern: best.pattern,
    difficulty: { score: best.score, label: difficultyLabel(best.score) },
    // the tag most of the answers share, or null; the page takes the day's colours from it
    mood: (tally.get(top) || 0) >= MOOD_MIN ? top : null,
    // the weekday's flavour, named only when the grid shows it
    flavor: best.onFlavor >= MOOD_MIN ? { id: plan.flavor.id, name: plan.flavor.name } : null,
    grid,
    across: across.map(listed),
    down: down.map(listed),
    stats: { words: entries.length, blacks: letters.filter((x) => x === '#').length },
  };
}

/** Every answer of a puzzle object. */
export function answersOf(puzzle) {
  return [...puzzle.across, ...puzzle.down].map((e) => e.a);
}

/** The bytes of a puzzle file. */
export function serialize(puzzle) {
  return JSON.stringify(puzzle) + '\n';
}
