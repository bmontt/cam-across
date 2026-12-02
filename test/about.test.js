// The About page states the generator's numbers and draws its patterns. The page cannot import
// scripts/, so its copies are checked against the generator here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/lib/bank.js';
import { PATTERNS } from '../scripts/lib/grid.js';
import { BATCH, COOLDOWN_DAYS, MAX_SHARED } from '../scripts/lib/puzzle.js';
import { LIMITS } from '../scripts/lib/quality.js';

const js = readFileSync(path.join(ROOT, 'public', 'js', 'about.js'), 'utf8');
const html = readFileSync(path.join(ROOT, 'public', 'about.html'), 'utf8');

test('about.js draws the generator\'s patterns and batch size', () => {
  const block = /const PATTERNS = (\{[\s\S]*?\n\});/.exec(js)[1];
  const copy = Function(`return (${block});`)();
  assert.deepEqual(copy, Object.fromEntries(PATTERNS.map((p) => [p.id, p.blocks])));
  assert.equal(+/const BATCH = (\d+);/.exec(js)[1], BATCH);
});

test('the About copy states the generator\'s numbers', () => {
  const says = (text) => assert.ok(html.includes(text), `about.html should say "${text}"`);
  says(`tries ${BATCH} candidates`);
  says(`one of ${PATTERNS.length} corner-block patterns`);
  says(`at most ${LIMITS.glue} name, abbreviation or foreign word`);
  says(`at most ${LIMITS.plurals} entries that end in S`);
  says(`does not come back for ${COOLDOWN_DAYS} days`);
  says(`no two puzzles share ${MAX_SHARED} answers`);
});
