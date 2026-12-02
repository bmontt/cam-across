// The mini grid: its block patterns, and the entry slots of a pattern.

/** Grid width: every puzzle is a 5×5 mini. */
export const SIZE = 5;

/**
 * The block patterns. Each lists the black squares of its top half as [row, col]; the other
 * half follows from 180° symmetry. Blocks sit only in the corners, and every run of white
 * squares is at least 3 long.
 */
export const PATTERNS = [
  { id: 'open', blocks: [] },
  { id: 'nw1', blocks: [[0, 0]] },
  { id: 'ne1', blocks: [[0, 4]] },
  { id: 'four', blocks: [[0, 0], [0, 4]] },
  { id: 'nw2-across', blocks: [[0, 0], [0, 1]] },
  { id: 'nw2-down', blocks: [[0, 0], [1, 0]] },
  { id: 'ne2-across', blocks: [[0, 3], [0, 4]] },
  { id: 'ne2-down', blocks: [[0, 4], [1, 4]] },
  { id: 'nw3', blocks: [[0, 0], [0, 1], [1, 0]] },
  { id: 'ne3', blocks: [[0, 3], [0, 4], [1, 4]] },
];

/**
 * The black-square mask of a pattern.
 * @param {number} N grid width
 * @param {{ blocks: number[][] }} pattern one of PATTERNS
 * @returns {boolean[]} N×N flags, row by row; true = black
 */
export function blackMask(N, pattern) {
  const black = new Array(N * N).fill(false);
  for (const [r, c] of pattern.blocks) {
    black[r * N + c] = true;
    black[(N - 1 - r) * N + (N - 1 - c)] = true;
  }
  return black;
}

/**
 * Every across and down run of white squares.
 * @param {number} N grid width
 * @param {boolean[]} black mask from blackMask
 * @returns {{ dir: 'A'|'D', row: number, col: number, len: number, cells: number[] }[]} across first
 */
export function findSlots(N, black) {
  const slots = [];
  for (const dir of ['A', 'D']) {
    for (let line = 0; line < N; line++) {
      let run = [];
      for (let k = 0; k <= N; k++) {
        const i = dir === 'A' ? line * N + k : k * N + line;
        if (k < N && !black[i]) { run.push(i); continue; }
        if (run.length) slots.push({ dir, row: Math.floor(run[0] / N), col: run[0] % N, len: run.length, cells: run });
        run = [];
      }
    }
  }
  return slots;
}

/**
 * The slots with standard crossword numbers.
 * @param {number} N grid width
 * @param {boolean[]} black mask from blackMask
 * @returns {{ across: object[], down: object[] }} slots with `num`, each list in number order
 */
export function numberSlots(N, black) {
  const slots = findSlots(N, black);
  const starts = [...new Set(slots.map((s) => s.cells[0]))].sort((a, b) => a - b);
  const numAt = new Map(starts.map((cell, k) => [cell, k + 1]));
  for (const s of slots) s.num = numAt.get(s.cells[0]);
  const byNum = (a, b) => a.num - b.num;
  return { across: slots.filter((s) => s.dir === 'A').sort(byNum), down: slots.filter((s) => s.dir === 'D').sort(byNum) };
}
