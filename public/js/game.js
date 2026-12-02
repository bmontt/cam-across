// The game's rules as pure functions over a puzzle model: no DOM, no storage, no clock.
// solver.js owns the page and the state; everything it decides, it decides here.

/** Cell flags, combined as bits. WAS_WRONG stays after the letter is fixed (for the share grid). */
export const WRONG = 1, REVEALED = 2, WAS_WRONG = 4;

/**
 * The model of a puzzle file.
 * @param {object} puzzle a parsed puzzle JSON
 * @returns {{ size: number, cells: { black: boolean, sol: string, across: number, down: number, num: number }[],
 *   entries: { dir: 'A'|'D', n: number, clue: string, cells: number[] }[] }} cells row by row; `across` and
 *   `down` are entry indices (-1 on a black square); entries are the across list, then the down list
 */
export function buildModel(puzzle) {
  const size = puzzle.size;
  const cells = [];
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
    const ch = puzzle.grid[r][c];
    cells.push({ black: ch === '#', sol: ch, across: -1, down: -1, num: 0 });
  }
  const entries = [];
  for (const [dir, list] of [['A', puzzle.across], ['D', puzzle.down]]) {
    for (const e of list) {
      const index = entries.length;
      const run = [];
      for (let k = 0; k < e.len; k++) {
        const i = dir === 'A' ? e.r * size + e.c + k : (e.r + k) * size + e.c;
        run.push(i);
        cells[i][dir === 'A' ? 'across' : 'down'] = index;
      }
      cells[run[0]].num = e.n;
      entries.push({ dir, n: e.n, clue: e.clue, cells: run });
    }
  }
  return { size, cells, entries };
}

/** The index of the entry that runs through cell `i` in direction `dir`. */
export function entryAt(model, i, dir) {
  return model.cells[i][dir === 'A' ? 'across' : 'down'];
}

/** The other direction. */
export const turn = (dir) => (dir === 'A' ? 'D' : 'A');

/** True when every cell of the entry has a letter. */
export function isFull(entry, letters) {
  return entry.cells.every((i) => letters[i]);
}

/**
 * The next white cell from `i` in direction `dir` (`delta` = 1 forward, -1 back), jumping over
 * black squares. Returns `i` at the edge of the grid.
 */
export function stepCell(model, i, dir, delta) {
  const { size, cells } = model;
  const dr = dir === 'D' ? delta : 0, dc = dir === 'A' ? delta : 0;
  let r = Math.floor(i / size) + dr, c = (i % size) + dc;
  while (r >= 0 && r < size && c >= 0 && c < size) {
    if (!cells[r * size + c].black) return r * size + c;
    r += dr; c += dc;
  }
  return i;
}

/**
 * The entry `delta` steps after entry `from` in list order (across, then down, wrapping round).
 * With `needEmpty`, the first such entry that still has an empty cell; -1 if there is none.
 */
export function nextEntry(model, letters, from, delta, needEmpty = false) {
  const n = model.entries.length;
  for (let k = 1; k <= n; k++) {
    const index = (((from + delta * k) % n) + n) % n;
    if (!needEmpty || !isFull(model.entries[index], letters)) return index;
  }
  return -1;
}

/** The cell to land on in an entry: its first empty cell (with `preferEmpty`), else its first cell. */
export function landingCell(entry, letters, preferEmpty = true) {
  const empty = preferEmpty ? entry.cells.find((i) => !letters[i]) : undefined;
  return empty === undefined ? entry.cells[0] : empty;
}

/** The cells a Check or Reveal covers: 'letter' (the cursor), 'word' (the current entry) or 'puzzle'. */
export function scopeCells(model, kind, cursor, dir) {
  if (kind === 'letter') return [cursor];
  if (kind === 'word') return model.entries[entryAt(model, cursor, dir)].cells;
  return model.cells.map((c, i) => (c.black ? -1 : i)).filter((i) => i >= 0);
}

/** 'open' while a cell is empty, 'wrong' when the grid is full with a wrong letter, else 'solved'. */
export function gridState(model, letters) {
  let wrong = false;
  for (let i = 0; i < model.cells.length; i++) {
    const cell = model.cells[i];
    if (cell.black) continue;
    if (!letters[i]) return 'open';
    if (letters[i] !== cell.sol) wrong = true;
  }
  return wrong ? 'wrong' : 'solved';
}

/** How much help a solve used, in words. */
export function helpText({ checks, reveals }) {
  if (reveals) return 'with reveals';
  if (checks) return 'with checks';
  return 'no help';
}

/**
 * The text that Share copies. It shows the shape of the solve and never an answer.
 * @param {{ model: object, letters: string[], flags: number[], prog: { secs: number, solved: boolean, checks: number, reveals: number },
 *   heading: string, time: string, streak: number, url: string }} s
 */
export function shareText({ model, letters, flags, prog, heading, time, streak, url }) {
  const { size, cells } = model;
  const rows = [];
  for (let r = 0; r < size; r++) {
    let row = '';
    for (let c = 0; c < size; c++) {
      const i = r * size + c;
      if (cells[i].black) row += '⬛';
      else if (flags[i] & REVEALED) row += '🟦';
      else if (flags[i] & WAS_WRONG) row += '🟨';
      else row += letters[i] && prog.solved ? '🟩' : '⬜';
    }
    rows.push(row);
  }
  const bits = [prog.solved ? 'Solved' : 'In progress'];
  if (prog.secs) bits.push(time);
  bits.push(helpText(prog));
  if (streak) bits.push(`streak ${streak}`);
  return `${heading}\n${bits.join(' · ')}\n${rows.join('\n')}\n${url}`;
}

const DIR_NAME = { A: 'Across', D: 'Down' };

/**
 * A square's name for a screen reader: its letter (or "empty", and whether it is marked wrong or
 * revealed), then its place in the entry across and the entry down.
 * @param {object} model from buildModel
 * @param {number} i cell index (a white square)
 * @param {string} letter '' or 'A'
 * @param {number} flag WRONG | REVEALED | WAS_WRONG
 * @returns {string} for example "R. 1 Across, letter 2 of 5. 2 Down, letter 1 of 4."
 */
export function cellLabel(model, i, letter, flag) {
  const { across, down } = model.cells[i];
  const state = !letter ? 'empty' : flag & REVEALED ? `${letter}, revealed` : flag & WRONG ? `${letter}, marked wrong` : letter;
  const places = [across, down].map((idx) => model.entries[idx]).filter(Boolean)
    .map((e) => `${e.n} ${DIR_NAME[e.dir]}, letter ${e.cells.indexOf(i) + 1} of ${e.cells.length}`);
  return [state, ...places].join('. ') + '.';
}

/** An entry as a screen reader announces it when the cursor moves to it, for example "1 Across, Clue text, 5 letters". */
export function clueSpeech(entry) {
  return `${entry.n} ${DIR_NAME[entry.dir]}, ${entry.clue}, ${entry.cells.length} letters`;
}
