// Build one self-contained HTML file of the puzzle page (CSS, modules and puzzles inline) for
// review or sharing. It needs no server, works from file://, and has no date lock.
//   node scripts/build-standalone.js [--days 14] [--out review/cam-across-first-14.html]
//
// Every module of public/js goes into an import map as a data: URL under a bare name
// ("ca/solver.js"), so the modules load unchanged; a small fetch shim serves the puzzle files.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { ROOT, loadConfig } from './lib/bank.js';
import { dateRange } from './lib/dates.js';

const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const days = +opt('--days', 14);
const out = path.resolve(ROOT, opt('--out', `review/cam-across-first-${days}.html`));
const pub = path.join(ROOT, 'public');
const config = loadConfig();
const read = (...p) => readFileSync(path.join(pub, ...p), 'utf8');

// the puzzles, and a manifest cut to the same dates
const dates = dateRange(config.launch, days);
const manifest = JSON.parse(read('puzzles', 'manifest.json'));
const files = { '/puzzles/manifest.json': { ...manifest, last: dates.at(-1), count: dates.length, puzzles: manifest.puzzles.filter((p) => dates.includes(p.date)) } };
for (const d of dates) files[`/puzzles/${d}.json`] = JSON.parse(read('puzzles', `${d}.json`));

// the modules: './x.js' and '/js/x.js' become the bare name 'ca/x.js'
const modules = readdirSync(path.join(pub, 'js')).filter((f) => f.endsWith('.js') && f !== 'boot.js' && f !== 'lab.js' && f !== 'about.js' && f !== 'archive.js');
const imports = {};
for (const f of modules) {
  const code = read('js', f).replace(/(from\s+|import\s*\(\s*)(['"])(?:\.\/|\/js\/)([\w-]+\.js)\2/g, '$1$2ca/$3$2');
  imports[`ca/${f}`] = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
}

const css = ['site.css', 'rail.css', 'transitions.css'].map((f) => read('css', f)).join('\n');
const options = dates.map((d) => `<option value="${d}">${d} · ${files[`/puzzles/${d}.json`].difficulty.label}</option>`).join('');
const head = `<script>
// review copy: the puzzles are inside this file, every included date is open, and the first one is the default
const FILES = ${JSON.stringify(files)};
window.fetch = async (url) => {
  const key = new URL(url, 'http://x').pathname;
  return key in FILES ? new Response(JSON.stringify(FILES[key]), { headers: { 'Content-Type': 'application/json' } }) : new Response('not found', { status: 404 });
};
try { localStorage.setItem('camacross:v1:preview', 'true'); } catch (e) {}
if (!new URLSearchParams(location.search).get('date')) history.replaceState(null, '', '?date=${dates[0]}');
</script>
<script>
${read('js', 'boot.js')}
</script>
<script type="importmap">${JSON.stringify({ imports })}</script>
<style>
${css}
.review-pick { position: fixed; right: 12px; bottom: 12px; z-index: 40; font: 14px var(--sans); padding: 6px 8px; border-radius: 6px; border: 1px solid var(--line); background: var(--bg); color: var(--fg); }
</style>`;
const tail = `<select class="review-pick" id="reviewPick" aria-label="Puzzle date">${options}</select>
<script type="module">
import 'ca/solver.js';
import('ca/critter-brain.js').then((m) => m.start()).catch(() => {});
const pick = document.getElementById('reviewPick');
pick.value = new URLSearchParams(location.search).get('date');
pick.addEventListener('change', () => { location.search = '?date=' + pick.value; });
</script>`;

let html = read('index.html');
const cut = (from, to, withText) => {
  const a = html.indexOf(from);
  const b = html.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error(`index.html changed: cannot find ${from}`);
  html = html.slice(0, a) + withText + html.slice(b + to.length);
};
cut('<script src="/js/boot.js">', '</script>', head);
cut('<script type="module" src="/js/solver.js">', '</body>', `${tail}\n</body>`);
html = html
  .replace(/<script type="speculationrules">.*?<\/script>\n?/s, '')
  .replace(/<link rel="(?:icon|stylesheet)"[^>]*>\n?/g, '')
  // the other pages are not in this file
  .replace(/<nav class="nav"[\s\S]*?<\/nav>/, (nav) => nav.replace(/<a class="icon"[\s\S]*?<\/a>\s*/g, ''))
  .replace('<a class="secondary" href="/archive">Archive</a>', '')
  .replace('<a class="name" href="/"', '<a class="name" href="#"');

mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`wrote ${path.relative(ROOT, out)} with ${dates.length} puzzles (${dates[0]} … ${dates.at(-1)}), ${(html.length / 1024).toFixed(0)} KB`);
