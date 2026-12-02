// Merge the raw, human-reviewable shards in data/raw/ into one versioned bank.
// Usage: node scripts/bank/build-bank.js [--freeze]
import { readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { ROOT, bankDir, loadConfig, sha256 } from '../lib/bank.js';

const KINDS = new Set(['word', 'phrase', 'proper', 'abbr', 'foreign', 'junk']);
const TAGS = new Set(['home', 'puzzles', 'world', 'music', 'mathcs', 'science', 'food', 'film', 'sport', 'travel']);
const POOLS = new Set(['home', 'puzzles', 'world', 'music', 'mathcs', 'misc', 'bigworld', 'nj', 'acpt', 'hunt', 'capitals']);

const version = loadConfig().bankVersion;
const outDir = bankDir(version);
const freeze = process.argv.includes('--freeze');
if (existsSync(path.join(outDir, 'bank.lock.json'))) {
  console.error(`bank ${version} is frozen. Bump bankVersion in data/config.json to change content.`);
  process.exit(1);
}

const norm = (s) => s.toUpperCase().replace(/[^A-Z]/g, '');
function clueLeaks(answer, clue) {
  const flat = norm(clue);
  if (answer.length >= 4 && flat.includes(answer)) return true;
  return clue.toUpperCase().split(/[^A-Z]+/).includes(answer);
}

const rawDir = path.join(ROOT, 'data', 'raw');
const words = new Map();
const themes = {};
const rejects = [];
let lines = 0;

for (const shard of readdirSync(rawDir).sort()) {
  const dir = path.join(rawDir, shard);
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.jsonl')).sort()) {
    const text = readFileSync(path.join(dir, file), 'utf8');
    text.split('\n').forEach((line, i) => {
      line = line.trim();
      if (!line) return;
      lines++;
      const where = `${shard}/${file}:${i + 1}`;
      let e;
      try { e = JSON.parse(line); } catch { rejects.push(`${where} bad JSON`); return; }
      const a = e.a;
      if (typeof a !== 'string' || !/^[A-Z]{3,21}$/.test(a)) { rejects.push(`${where} bad answer ${a}`); return; }
      if (!Number.isInteger(e.t) || e.t < 1 || e.t > 5) { rejects.push(`${where} ${a} bad tier`); return; }
      if (!KINDS.has(e.k)) { rejects.push(`${where} ${a} bad kind ${e.k}`); return; }
      if (!Array.isArray(e.c) || e.c.length < 2 || e.c.some((c) => typeof c !== 'string' || c.trim().length < 2)) {
        rejects.push(`${where} ${a} needs two clues`); return;
      }
      const c = e.c.slice(0, 2).map((s) => s.trim());
      if (c[0].toLowerCase() === c[1].toLowerCase()) { rejects.push(`${where} ${a} duplicate clues`); return; }
      if (c.some((cl) => clueLeaks(a, cl))) { rejects.push(`${where} ${a} clue contains answer`); return; }
      const tags = (e.tags || []).filter((t) => TAGS.has(t)).sort();
      if (e.theme) {
        if (!POOLS.has(e.theme)) { rejects.push(`${where} ${a} bad pool ${e.theme}`); return; }
        if (a.length < 8) { rejects.push(`${where} ${a} theme entry under 8 letters`); return; }
        const pool = (themes[e.theme] ||= new Map());
        if (!pool.has(a)) pool.set(a, { a, t: e.t, k: e.k, c });
        return;
      }
      if (a.length > 15) { rejects.push(`${where} ${a} too long`); return; }
      if (!words.has(a)) words.set(a, { a, t: e.t, k: e.k, c, tags });
    });
  }
}

const byAnswer = (x, y) => (x.a < y.a ? -1 : x.a > y.a ? 1 : 0);
const wordList = [...words.values()].sort(byAnswer);
const themeOut = {};
for (const id of Object.keys(themes).sort()) themeOut[id] = [...themes[id].values()].sort(byAnswer);

mkdirSync(outDir, { recursive: true });
const wordsJson = '[\n' + wordList.map((w) => JSON.stringify(w)).join(',\n') + '\n]\n';
const themesJson = JSON.stringify(themeOut, null, 1) + '\n';
writeFileSync(path.join(outDir, 'words.json'), wordsJson);
writeFileSync(path.join(outDir, 'themes.json'), themesJson);
if (freeze) {
  writeFileSync(
    path.join(outDir, 'bank.lock.json'),
    JSON.stringify({ version, words: sha256(wordsJson), themes: sha256(themesJson) }, null, 1) + '\n',
  );
}

const byLen = {};
const byKind = {};
for (const w of wordList) {
  byLen[w.a.length] = (byLen[w.a.length] || 0) + 1;
  byKind[w.k] = (byKind[w.k] || 0) + 1;
}
console.log(`bank ${version}: ${lines} lines read, ${wordList.length} words, ${rejects.length} rejected${freeze ? ', FROZEN' : ''}`);
console.log('by length', JSON.stringify(byLen));
console.log('by kind', JSON.stringify(byKind));
for (const id of Object.keys(themeOut)) {
  const lens = {};
  for (const w of themeOut[id]) lens[w.a.length] = (lens[w.a.length] || 0) + 1;
  console.log(`pool ${id}: ${themeOut[id].length}`, JSON.stringify(lens));
}
if (rejects.length) {
  writeFileSync(path.join(ROOT, 'data', 'raw-rejects.txt'), rejects.join('\n') + '\n');
  console.log(`rejects listed in data/raw-rejects.txt (first 10):\n  ${rejects.slice(0, 10).join('\n  ')}`);
}
