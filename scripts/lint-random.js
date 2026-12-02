// Build gate: the generation path must not use unseeded randomness or the clock.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/bank.js';

const banned = [/Math\.random/, /Date\.now/, /new Date\(\s*\)/, /performance\.now/, /crypto\.getRandomValues/, /randomUUID/];
const files = [path.join(ROOT, 'scripts', 'generate.js'), ...readdirSync(path.join(ROOT, 'scripts', 'lib')).map((f) => path.join(ROOT, 'scripts', 'lib', f))];
let bad = 0;
for (const file of files) {
  readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    const code = line.replace(/\/\/.*$/, '');
    for (const re of banned) if (re.test(code)) { console.error(`${path.relative(ROOT, file)}:${i + 1} uses ${re.source}`); bad++; }
  });
}
if (bad) { console.error('unseeded randomness or clock in generator code'); process.exit(1); }
console.log(`lint:random ok (${files.length} files)`);
