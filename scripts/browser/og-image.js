// Draw the link-preview image and the app icons into public/ with headless Chrome.
//   node scripts/browser/og-image.js      (needs no server; writes og.png and icons/*.png)
// The image is a view made for the purpose, in the site's own tokens and logo markup. It shows no
// puzzle: the board is empty. The icons come from favicon.svg.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openPage } from './chrome.js';

const PUBLIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'public');
const read = (file) => readFileSync(path.join(PUBLIC, file), 'utf8');

const TAGLINE = 'A 5×5 crossword a day';
const BLOCKS = new Set(['0,4', '2,2', '4,0']); // a 5×5 pattern with half-turn symmetry
const WORD_ROW = 1;

/** The logo exactly as the pages draw it: the markup of the header's first link. */
const logo = () => /<span class="xw logo"[\s\S]*?<\/span>(?=<\/a>)/.exec(read('archive.html'))[0];

/** An empty 5×5 board: black squares, the numbers of the entries, one entry and one square lit. */
function board() {
  const open = (r, c) => r >= 0 && c >= 0 && r < 5 && c < 5 && !BLOCKS.has(`${r},${c}`);
  let n = 0;
  const cells = [];
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      if (!open(r, c)) { cells.push('<i class="cell black"></i>'); continue; }
      const starts = !open(r, c - 1) || !open(r - 1, c);
      const cls = r === WORD_ROW ? (c === 2 ? 'cell cur' : 'cell word') : 'cell';
      cells.push(`<i class="${cls}">${starts ? `<b>${++n}</b>` : ''}</i>`);
    }
  }
  return `<div class="board">${cells.join('')}</div>`;
}

const ogView = () => `<!doctype html><meta charset="utf-8"><style>${read('css/site.css')}
html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: var(--bg); }
.og { position: relative; width: 1200px; height: 630px; display: grid; grid-template-columns: 1fr auto; align-items: center; padding: 0 76px 0 84px; column-gap: 44px; box-sizing: border-box; }
.og .xw { --t: 62px; --g: 4px; display: inline-grid; margin-bottom: 44px; }
.og h1 { margin: 0; font: 800 90px/1 var(--sans); letter-spacing: -0.02em; white-space: nowrap; color: var(--fg); }
.og p { margin: 20px 0 0; font: 500 41px/1.2 var(--sans); color: var(--muted); white-space: nowrap; }
.board { display: grid; grid-template-columns: repeat(5, 92px); grid-template-rows: repeat(5, 92px); gap: 8px; }
.cell { position: relative; border-radius: 9px; background: var(--paper); box-shadow: inset 0 0 0 2px var(--tline); }
.cell.black { background: var(--block); box-shadow: none; }
.cell.word { background: var(--hl-word); box-shadow: none; }
.cell.cur { background: var(--hl-cell); box-shadow: inset 0 0 0 5px var(--accent); }
.cell b { position: absolute; left: 9px; top: 6px; font: 650 21px/1 var(--sans); color: var(--ink); opacity: 0.75; }
</style><div class="og"><div>${logo()}<h1>Cam Across</h1><p>${TAGLINE}</p></div>${board()}</div>`;

/** The favicon filling a square, with `inset` of the square kept free around it (a maskable icon needs a margin). */
const iconView = (size, inset) => `<!doctype html><meta charset="utf-8"><style>
html, body { margin: 0; width: ${size}px; height: ${size}px; overflow: hidden; background: #24211d; }
svg { position: absolute; inset: ${inset}px; width: ${size - 2 * inset}px; height: ${size - 2 * inset}px; }
</style>${read('favicon.svg')}`;

const ICONS = [
  { file: 'icons/icon-192.png', size: 192, inset: 0 },
  { file: 'icons/icon-512.png', size: 512, inset: 0 },
  { file: 'icons/icon-maskable-512.png', size: 512, inset: 102 }, // the safe zone is the middle 60%
  { file: 'icons/apple-touch-icon.png', size: 180, inset: 0 },
];

/** Render one HTML view in a window of its own size and save the capture. */
async function render(file, html, size) {
  const page = await openPage({ width: size.width, height: size.height, scale: 1 });
  try {
    await page.goto(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    await page.sleep(300);
    mkdirSync(path.dirname(path.join(PUBLIC, file)), { recursive: true });
    const png = await page.screenshot();
    writeFileSync(path.join(PUBLIC, file), png);
    console.log(`public/${file}  ${size.width}x${size.height}  ${(png.length / 1024).toFixed(1)} KB${page.problems.length ? `\n  console problems: ${page.problems.join('; ')}` : ''}`);
  } finally {
    page.close();
  }
}

await render('og.png', ogView(), { width: 1200, height: 630 });
for (const { file, size, inset } of ICONS) await render(file, iconView(size, inset), { width: size, height: size });
