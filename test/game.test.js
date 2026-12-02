import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  WRONG, REVEALED, WAS_WRONG, buildModel, entryAt, turn, isFull, stepCell, nextEntry,
  landingCell, scopeCells, gridState, helpText, shareText, cellLabel, clueSpeech,
} from '../public/js/game.js';

// A 3×3 with a black centre:   C A T
//                              A # O
//                              R E D
const tiny = {
  size: 3,
  grid: ['CAT', 'A#O', 'RED'],
  across: [
    { n: 1, r: 0, c: 0, len: 3, a: 'CAT', clue: 'Pet' },
    { n: 3, r: 2, c: 0, len: 3, a: 'RED', clue: 'Colour' },
  ],
  down: [
    { n: 1, r: 0, c: 0, len: 3, a: 'CAR', clue: 'Ride' },
    { n: 2, r: 0, c: 2, len: 3, a: 'TOD', clue: 'Fox' },
  ],
};
const model = buildModel(tiny);
const solution = ['C', 'A', 'T', 'A', '', 'O', 'R', 'E', 'D'];
const empty = () => Array(9).fill('');

const puzzleFile = (date) => JSON.parse(readFileSync(new URL(`../public/puzzles/${date}.json`, import.meta.url), 'utf8'));
const config = JSON.parse(readFileSync(new URL('../data/config.json', import.meta.url), 'utf8'));
const real = puzzleFile(config.launch);
const realModel = buildModel(real);

test('buildModel lays out cells row by row and marks black squares', () => {
  assert.equal(model.size, 3);
  assert.equal(model.cells.length, 9);
  assert.deepEqual(model.cells.map((c) => c.black), [false, false, false, false, true, false, false, false, false]);
  assert.deepEqual(model.cells.map((c) => c.sol), ['C', 'A', 'T', 'A', '#', 'O', 'R', 'E', 'D']);
});

test('buildModel lists the across entries, then the down entries, with their cells', () => {
  assert.deepEqual(model.entries.map((e) => [e.dir, e.n, e.clue]), [
    ['A', 1, 'Pet'], ['A', 3, 'Colour'], ['D', 1, 'Ride'], ['D', 2, 'Fox'],
  ]);
  assert.deepEqual(model.entries.map((e) => e.cells), [[0, 1, 2], [6, 7, 8], [0, 3, 6], [2, 5, 8]]);
});

test('buildModel points each cell at its entries, and numbers only the first cell of an entry', () => {
  assert.deepEqual(model.cells.map((c) => c.across), [0, 0, 0, -1, -1, -1, 1, 1, 1]);
  assert.deepEqual(model.cells.map((c) => c.down), [2, -1, 3, 2, -1, 3, 2, -1, 3]);
  assert.deepEqual(model.cells.map((c) => c.num), [1, 0, 2, 0, 0, 0, 3, 0, 0]);
});

test('buildModel on a real puzzle matches the file: every answer reads back from the grid', () => {
  assert.equal(realModel.size, real.size);
  assert.equal(realModel.entries.length, real.across.length + real.down.length);
  realModel.entries.forEach((e, idx) => {
    const src = (e.dir === 'A' ? real.across : real.down)[idx - (e.dir === 'A' ? 0 : real.across.length)];
    assert.equal(e.cells.map((i) => realModel.cells[i].sol).join(''), src.a);
    assert.equal(e.clue, src.clue);
    assert.equal(realModel.cells[e.cells[0]].num, src.n);
  });
  real.grid.forEach((row, r) => [...row].forEach((ch, c) => {
    assert.equal(realModel.cells[r * real.size + c].black, ch === '#');
  }));
  for (const cell of realModel.cells) {
    assert.equal(cell.across === -1 && cell.down === -1, cell.black, 'only black squares lie outside every entry');
  }
});

test('entryAt returns the entry through a cell in a direction, or -1', () => {
  assert.equal(entryAt(model, 0, 'A'), 0);
  assert.equal(entryAt(model, 0, 'D'), 2);
  assert.equal(entryAt(model, 7, 'A'), 1);
  assert.equal(entryAt(model, 7, 'D'), -1);
  assert.equal(entryAt(model, 4, 'A'), -1);
});

test('turn flips the direction and is its own inverse', () => {
  assert.equal(turn('A'), 'D');
  assert.equal(turn('D'), 'A');
  assert.equal(turn(turn('A')), 'A');
});

test('isFull is true only when every cell of the entry has a letter', () => {
  const letters = empty();
  assert.equal(isFull(model.entries[0], letters), false);
  letters[0] = 'C'; letters[1] = 'A';
  assert.equal(isFull(model.entries[0], letters), false);
  letters[2] = 'T';
  assert.equal(isFull(model.entries[0], letters), true);
  assert.equal(isFull(model.entries[1], letters), false);
});

test('stepCell moves one white cell and jumps over a black square', () => {
  assert.equal(stepCell(model, 0, 'A', 1), 1);
  assert.equal(stepCell(model, 3, 'A', 1), 5, 'across from the left edge skips the black centre');
  assert.equal(stepCell(model, 5, 'A', -1), 3, 'and back again');
  assert.equal(stepCell(model, 1, 'D', 1), 7, 'down from the top skips the black centre');
  assert.equal(stepCell(model, 7, 'D', -1), 1);
});

test('stepCell stays put at the edges of the grid, in all four directions', () => {
  assert.equal(stepCell(model, 0, 'A', -1), 0);
  assert.equal(stepCell(model, 2, 'A', 1), 2);
  assert.equal(stepCell(model, 0, 'D', -1), 0);
  assert.equal(stepCell(model, 8, 'D', 1), 8);
  assert.equal(stepCell(model, 3, 'A', -1), 3);
});

test('nextEntry follows list order, across then down, and wraps both ways', () => {
  const letters = empty();
  assert.equal(nextEntry(model, letters, 0, 1), 1);
  assert.equal(nextEntry(model, letters, 1, 1), 2, 'the last across is followed by the first down');
  assert.equal(nextEntry(model, letters, 3, 1), 0, 'wraps forward');
  assert.equal(nextEntry(model, letters, 0, -1), 3, 'wraps backward');
  assert.equal(nextEntry(model, letters, 2, -1), 1);
});

test('nextEntry with needEmpty skips full entries', () => {
  const letters = empty();
  for (const i of model.entries[1].cells) letters[i] = 'X';
  assert.equal(nextEntry(model, letters, 0, 1, true), 2, 'entry 1 is full, so go on to 2');
  assert.equal(nextEntry(model, letters, 2, -1, true), 0, 'backwards skips it too');
});

test('nextEntry with needEmpty returns -1 when every entry is full, and can come back to itself', () => {
  const letters = solution.map((ch) => ch || '');
  letters[4] = '';
  assert.equal(nextEntry(model, letters, 0, 1, true), -1);
  letters[1] = '';
  assert.equal(nextEntry(model, letters, 0, 1, true), 0, 'entry 0 is the only one with room');
  assert.equal(nextEntry(model, letters, 3, 1, true), 0);
});

test('landingCell prefers the first empty cell, else the first cell', () => {
  const entry = model.entries[0];
  const letters = empty();
  assert.equal(landingCell(entry, letters), 0);
  letters[0] = 'C';
  assert.equal(landingCell(entry, letters), 1);
  letters[1] = 'A'; letters[2] = 'T';
  assert.equal(landingCell(entry, letters), 0, 'a full entry lands on its first cell');
  letters[1] = '';
  assert.equal(landingCell(entry, letters, false), 0, 'preferEmpty off ignores the gap');
});

test('scopeCells covers the cursor, the current entry, or every white cell', () => {
  assert.deepEqual(scopeCells(model, 'letter', 7, 'A'), [7]);
  assert.deepEqual(scopeCells(model, 'word', 7, 'A'), [6, 7, 8]);
  assert.deepEqual(scopeCells(model, 'word', 5, 'D'), [2, 5, 8]);
  assert.deepEqual(scopeCells(model, 'puzzle', 0, 'A'), [0, 1, 2, 3, 5, 6, 7, 8]);
});

test('scopeCells puzzle never includes a black square, on a real puzzle', () => {
  const all = scopeCells(realModel, 'puzzle', 0, 'A');
  assert.equal(all.length, realModel.cells.filter((c) => !c.black).length);
  assert.ok(all.every((i) => !realModel.cells[i].black));
});

test('gridState is open while a white cell is empty, whatever else is wrong', () => {
  assert.equal(gridState(model, empty()), 'open');
  const letters = solution.slice();
  letters[8] = '';
  letters[0] = 'Z';
  assert.equal(gridState(model, letters), 'open');
});

test('gridState is wrong for a full grid with a wrong letter, and solved when all match', () => {
  const letters = solution.slice();
  assert.equal(gridState(model, letters), 'solved');
  letters[5] = 'Z';
  assert.equal(gridState(model, letters), 'wrong');
});

test('gridState solves a real puzzle from its own answers', () => {
  const letters = realModel.cells.map((c) => (c.black ? '' : c.sol));
  assert.equal(gridState(realModel, letters), 'solved');
  const i = realModel.cells.findIndex((c) => !c.black);
  letters[i] = letters[i] === 'Q' ? 'Z' : 'Q';
  assert.equal(gridState(realModel, letters), 'wrong');
});

test('helpText names the most help used', () => {
  assert.equal(helpText({ checks: 0, reveals: 0 }), 'no help');
  assert.equal(helpText({ checks: 2, reveals: 0 }), 'with checks');
  assert.equal(helpText({ checks: 0, reveals: 1 }), 'with reveals');
  assert.equal(helpText({ checks: 3, reveals: 1 }), 'with reveals');
});

const share = (over = {}) => shareText({
  model,
  letters: solution.slice(),
  flags: Array(9).fill(0),
  prog: { secs: 125, solved: true, checks: 0, reveals: 0 },
  heading: 'Cam Across · Dec 25',
  time: '2:05',
  streak: 0,
  url: 'https://example.test/2026-12-25',
  ...over,
});

test('shareText draws one row per grid row, each as wide as the grid, with black squares', () => {
  const lines = share().split('\n');
  assert.equal(lines[0], 'Cam Across · Dec 25');
  const rows = lines.slice(2, 5);
  assert.deepEqual(rows, ['🟩🟩🟩', '🟩⬛🟩', '🟩🟩🟩']);
  for (const row of rows) assert.equal([...row].length, 3);
  assert.equal(lines.at(-1), 'https://example.test/2026-12-25');
  assert.equal(lines.length, 6);
});

test('shareText summary line: state, time, help and streak', () => {
  assert.equal(share().split('\n')[1], 'Solved · 2:05 · no help');
  assert.equal(share({ streak: 4 }).split('\n')[1], 'Solved · 2:05 · no help · streak 4');
  const checked = share({ prog: { secs: 90, solved: true, checks: 1, reveals: 0 } });
  assert.equal(checked.split('\n')[1], 'Solved · 2:05 · with checks');
  const noTime = share({ prog: { secs: 0, solved: true, checks: 0, reveals: 0 } });
  assert.equal(noTime.split('\n')[1], 'Solved · no help', 'no time line at zero seconds');
});

test('shareText marks revealed, was-wrong and plain cells', () => {
  const flags = Array(9).fill(0);
  flags[0] = REVEALED;
  flags[1] = WAS_WRONG;
  flags[2] = WRONG | WAS_WRONG;
  flags[3] = REVEALED | WAS_WRONG;
  const rows = share({ flags }).split('\n').slice(2, 5);
  assert.deepEqual(rows, ['🟦🟨🟨', '🟦⬛🟩', '🟩🟩🟩'], 'revealed beats was-wrong');
});

test('shareText for an unfinished solve shows progress without green', () => {
  const letters = empty();
  letters[0] = 'C';
  const text = share({ letters, prog: { secs: 30, solved: false, checks: 0, reveals: 0 }, time: '0:30' });
  const lines = text.split('\n');
  assert.equal(lines[1], 'In progress · 0:30 · no help');
  assert.deepEqual(lines.slice(2, 5), ['⬜⬜⬜', '⬜⬛⬜', '⬜⬜⬜']);
});

test('shareText never contains an answer or a clue, on tiny and real puzzles', () => {
  const answers = [...tiny.across, ...tiny.down].map((e) => e.a);
  const text = share({ flags: Array(9).fill(REVEALED) });
  for (const a of answers) assert.ok(!text.includes(a), `leaked ${a}`);
  for (const e of [...tiny.across, ...tiny.down]) assert.ok(!text.includes(e.clue));

  const letters = realModel.cells.map((c) => (c.black ? '' : c.sol));
  const out = shareText({
    model: realModel, letters, flags: realModel.cells.map(() => 0),
    prog: { secs: 61, solved: true, checks: 0, reveals: 0 },
    heading: 'Cam Across · Dec 25', time: '1:01', streak: 2, url: 'https://example.test/x',
  });
  for (const e of [...real.across, ...real.down]) {
    assert.ok(!out.includes(e.a), `leaked ${e.a}`);
    assert.ok(!out.includes(e.clue));
  }
  const grid = out.split('\n').slice(2, 2 + real.size);
  assert.equal(grid.length, real.size);
  grid.forEach((row, r) => {
    assert.equal([...row].length, real.size);
    [...row].forEach((ch, c) => assert.equal(ch, real.grid[r][c] === '#' ? '⬛' : '🟩'));
  });
});

test('cellLabel names the letter and the place in both entries', () => {
  assert.equal(cellLabel(model, 0, 'C', 0), 'C. 1 Across, letter 1 of 3. 1 Down, letter 1 of 3.');
  assert.equal(cellLabel(model, 8, 'D', 0), 'D. 3 Across, letter 3 of 3. 2 Down, letter 3 of 3.');
});

test('cellLabel leaves out an entry that a square is not in', () => {
  assert.equal(cellLabel(model, 1, 'A', 0), 'A. 1 Across, letter 2 of 3.');
  assert.equal(cellLabel(model, 5, '', 0), 'empty. 2 Down, letter 2 of 3.');
});

test('cellLabel says wrong and revealed', () => {
  assert.match(cellLabel(model, 0, 'C', WRONG), /^C, marked wrong\. /);
  assert.match(cellLabel(model, 0, 'C', REVEALED), /^C, revealed\. /);
  assert.match(cellLabel(model, 0, 'C', WAS_WRONG), /^C\. /);
});

test('clueSpeech gives the number, direction, clue and length', () => {
  assert.equal(clueSpeech(model.entries[2]), '1 Down, Ride, 3 letters');
  assert.equal(clueSpeech(model.entries[1]), '3 Across, Colour, 3 letters');
});
