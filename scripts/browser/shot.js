// Capture pages with headless Chrome.
//   node scripts/browser/shot.js <out.png> <url-path> [--phone] [--dark] [--wait MS] [--eval JS] [--size WxH] [--scale N] [--no-webgl]
// The dev server must run (npm run dev); set BASE to use another address.
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { openPage } from './chrome.js';

const args = process.argv.slice(2);
const [out, urlPath] = args;
const flag = (n) => args.includes(n);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const base = process.env.BASE || 'http://localhost:4173';
const phone = flag('--phone');
const [width, height] = opt('--size', phone ? '375x812' : '1280x800').split('x').map(Number);

const page = await openPage({ width, height, scale: +opt('--scale', phone ? 3 : 2), mobile: phone, dark: flag('--dark'), webgl: !flag('--no-webgl') });
try {
  await page.goto(base + urlPath);
  await page.sleep(+opt('--wait', 1800));
  const js = opt('--eval', '');
  if (js) { const v = await page.evaluate(js); if (v !== undefined) console.log(JSON.stringify(v)); await page.sleep(400); }
  mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  writeFileSync(out, await page.screenshot());
  console.log(`${out}${page.problems.length ? `\nconsole problems:\n  ${page.problems.join('\n  ')}` : ''}`);
} finally {
  page.close();
}
