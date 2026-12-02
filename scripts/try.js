// Developer tool: generate one date and print it, without writing a file.
//   node scripts/try.js 2026-12-25
// Its history is read from the puzzle files of the dates before it.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { ROOT, loadBank, loadConfig } from './lib/bank.js';
import { dateRange } from './lib/dates.js';
import { generatePuzzle } from './lib/puzzle.js';
import { historyFor } from './lib/history.js';
import { validatePuzzle } from './lib/validate.js';

const date = process.argv[2];
const config = loadConfig();
const bank = loadBank(config.bankVersion);
const dates = dateRange(config.launch, config.days);
const file = (d) => path.join(ROOT, 'public', 'puzzles', `${d}.json`);
const read = (d) => (existsSync(file(d)) ? JSON.parse(readFileSync(file(d), 'utf8')) : null);
const p = generatePuzzle(date, bank, historyFor(dates, Math.max(0, dates.indexOf(date)), read));
console.log(`${date}  ${p.pattern}  difficulty ${p.difficulty.score} (${p.difficulty.label})  candidate ${p.candidate}, ${p.passed} passed  mood ${p.mood ?? 'none'}`);
console.log(p.grid.join('\n'));
for (const [name, list] of [['Across', p.across], ['Down', p.down]]) {
  console.log(name);
  for (const e of list) console.log(`  ${String(e.n).padStart(2)}  ${e.a.padEnd(5)}  ${e.clue}`);
}
console.log(validatePuzzle(p, bank).join('; ') || 'valid');
