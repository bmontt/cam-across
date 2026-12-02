// Quality gates and the difficulty score of a filled mini. Pure functions over plain entries:
// { dir, cells, a (answer), t (tier 1–5), k (kind), clue }. Used by the generator to choose a
// candidate and by the validator to check a finished puzzle, so both apply the same rules.

/** Fill limits of one grid: names, abbreviations and foreign words together; entries that end in S. */
export const LIMITS = { glue: 1, plurals: 3 };

const GLUE = new Set(['abbr', 'foreign', 'proper']);

/** An entry a solver may not know: a low-familiarity word, a name, an abbreviation or a foreign word. */
export function isObscure(entry) {
  return entry.t >= 4 || GLUE.has(entry.k);
}

/**
 * The stem used to catch two forms of one word in a grid (ACHE, ACHED, ACHES): the answer
 * without a plural S, then without ED, ER or ING, then without a final E. A stem keeps 3 letters.
 */
export function stem(answer) {
  let s = answer;
  const strip = (ending) => { if (s.endsWith(ending) && s.length - ending.length >= 3) s = s.slice(0, -ending.length); };
  strip('S');
  if (s.endsWith('ING')) strip('ING');
  else if (s.endsWith('ED')) strip('ED');
  else strip('ER');
  strip('E');
  return s;
}

const wordsOf = (clue) => clue.toUpperCase().split(/[^A-Z]+/).filter(Boolean);

/**
 * The quality gates. An empty list means the fill passes.
 * @param {object[]} entries every across and down entry
 * @returns {string[]} one message per broken rule
 */
export function gateErrors(entries) {
  const errors = [];
  const seen = new Set();
  const stems = new Map();
  for (const e of entries) {
    if (e.k === 'junk') errors.push(`junk fill ${e.a}`);
    if (seen.has(e.a)) errors.push(`duplicate answer ${e.a}`);
    seen.add(e.a);
    const s = stem(e.a);
    if (stems.has(s) && stems.get(s) !== e.a) errors.push(`two forms of one word: ${stems.get(s)}, ${e.a}`);
    stems.set(s, e.a);
  }
  for (const a of seen) {
    for (const b of seen) if (a !== b && b.length > a.length && b.startsWith(a)) errors.push(`${a} is the start of ${b}`);
  }
  // a clue may not give away another answer of the same grid
  for (const e of entries) {
    for (const w of wordsOf(e.clue)) if (w.length >= 3 && w !== e.a && seen.has(w)) errors.push(`clue for ${e.a} contains the answer ${w}`);
  }
  const glue = entries.filter((e) => GLUE.has(e.k)).length;
  if (glue > LIMITS.glue) errors.push(`${glue} names, abbreviations or foreign words (limit ${LIMITS.glue})`);
  const plurals = entries.filter((e) => e.a.endsWith('S')).length;
  if (plurals > LIMITS.plurals) errors.push(`${plurals} entries end in S (limit ${LIMITS.plurals})`);
  // fair crossings: where two entries cross, at least one is an entry the solver can know
  const owner = new Map();
  for (const e of entries) {
    if (!isObscure(e)) continue;
    for (const c of e.cells) {
      if (owner.has(c)) errors.push(`unfair crossing: ${owner.get(c)} / ${e.a}`);
      owner.set(c, e.a);
    }
  }
  return [...new Set(errors)];
}

/**
 * The difficulty of a fill, 0–100. Four fifths is how unfamiliar the answers are (the mean
 * tier, each answer counted by its length; tier 1 = 0, tier 4 or above = full). One fifth is how
 * open the grid is (no black squares = full, a quarter of the grid black = 0).
 * @param {number} N grid width
 * @param {object[]} entries every across and down entry
 * @returns {number} an integer score
 */
export function difficultyScore(N, entries) {
  const letters = entries.reduce((sum, e) => sum + e.a.length, 0);
  const meanTier = entries.reduce((sum, e) => sum + e.a.length * e.t, 0) / letters;
  const white = new Set(entries.flatMap((e) => e.cells)).size;
  const tierPart = Math.min(1, (meanTier - 1) / 3);
  const openPart = Math.max(0, 1 - (N * N - white) / (N * N * 0.25));
  return Math.round(100 * (0.8 * tierPart + 0.2 * openPart));
}

/** The word for a score on the page. The cuts are the thirds of the first year's scores. */
export function difficultyLabel(score) {
  if (score >= 42) return 'Fiendish';
  if (score >= 37) return 'Hard';
  return 'Tricky';
}
