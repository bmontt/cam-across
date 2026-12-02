// Independent check of a finished puzzle object. It works only from the puzzle JSON and the
// bank: it rebuilds the entries from the grid and applies the same gates and score as the
// generator (scripts/lib/quality.js).
import { SIZE } from './grid.js';
import { gateErrors, difficultyScore, difficultyLabel } from './quality.js';

/**
 * @param {object} p a puzzle object (a parsed puzzle file)
 * @param {{ words: object[] }} bank the bank the puzzle names
 * @returns {string[]} one message per problem; empty when the puzzle is valid
 */
export function validatePuzzle(p, bank) {
  const N = p.size;
  if (N !== SIZE) return [`bad size ${N}`];
  if (!Array.isArray(p.grid) || p.grid.length !== N || p.grid.some((r) => r.length !== N || !/^[A-Z#]+$/.test(r))) return ['bad grid shape'];
  const errors = [];
  const at = (r, c) => p.grid[r][c];
  const black = (r, c) => at(r, c) === '#';

  // 180° symmetry, and black squares only in corner clusters (each touches an edge)
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (black(r, c) !== black(N - 1 - r, N - 1 - c)) errors.push('not symmetric');
    if (black(r, c) && r > 0 && r < N - 1 && c > 0 && c < N - 1) errors.push(`black square inside the grid at ${r},${c}`);
  }

  // runs: every white square sits in an across run and a down run of 3 or more
  const runs = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (black(r, c)) continue;
    if (c === 0 || black(r, c - 1)) {
      const cells = [];
      for (let x = c; x < N && !black(r, x); x++) cells.push(r * N + x);
      runs.push({ dir: 'A', r, c, cells });
    }
    if (r === 0 || black(r - 1, c)) {
      const cells = [];
      for (let y = r; y < N && !black(y, c); y++) cells.push(y * N + c);
      runs.push({ dir: 'D', r, c, cells });
    }
  }
  for (const run of runs) run.a = run.cells.map((i) => at(Math.floor(i / N), i % N)).join('');
  if (runs.some((x) => x.a.length < 3)) errors.push('entry shorter than 3 or an unchecked letter');

  // connectivity
  const white = p.grid.join('').replace(/#/g, '').length;
  const start = p.grid.join('').search(/[A-Z]/);
  const seen = new Set([start]);
  const stack = [start];
  while (stack.length) {
    const i = stack.pop();
    const r = Math.floor(i / N), c = i % N;
    for (const [rr, cc] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]]) {
      if (rr < 0 || cc < 0 || rr >= N || cc >= N || black(rr, cc) || seen.has(rr * N + cc)) continue;
      seen.add(rr * N + cc);
      stack.push(rr * N + cc);
    }
  }
  if (seen.size !== white) errors.push('grid not connected');

  // the clue lists match the grid, the numbering is standard, every clue is the bank's harder one
  const listed = [...p.across.map((e) => ({ ...e, dir: 'A' })), ...p.down.map((e) => ({ ...e, dir: 'D' }))];
  if (listed.length !== runs.length) errors.push('clue count does not match the grid');
  const key = (x) => `${x.dir}${x.r},${x.c}`;
  const runAt = new Map(runs.map((x) => [key(x), x]));
  const numAt = new Map();
  let num = 0;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (runAt.has(`A${r},${c}`) || runAt.has(`D${r},${c}`)) numAt.set(`${r},${c}`, ++num);
  }
  const record = new Map(bank.words.map((w) => [w.a, w]));
  const entries = [];
  for (const e of listed) {
    const run = runAt.get(key(e));
    if (!run || run.a !== e.a || e.len !== e.a.length) { errors.push(`entry mismatch at ${key(e)}`); continue; }
    if (numAt.get(`${e.r},${e.c}`) !== e.n) errors.push(`bad number at ${key(e)}`);
    const w = record.get(e.a);
    if (!w) { errors.push(`${e.a} is not in the bank`); continue; }
    if (e.clue !== w.c[1]) errors.push(`clue for ${e.a} is not the bank's harder clue`);
    entries.push({ dir: e.dir, cells: run.cells, a: w.a, t: w.t, k: w.k, clue: e.clue });
  }
  if (errors.length) return [...new Set(errors)];

  errors.push(...gateErrors(entries));
  const score = difficultyScore(N, entries);
  if (p.difficulty?.score !== score) errors.push(`difficulty score ${p.difficulty?.score} should be ${score}`);
  if (p.difficulty?.label !== difficultyLabel(score)) errors.push(`difficulty label ${p.difficulty?.label} should be ${difficultyLabel(score)}`);
  if (p.stats?.words !== entries.length || p.stats?.blacks !== N * N - white) errors.push('stats do not match the grid');
  return errors;
}
