// Capture the README's screenshots into docs/img/ with headless Chrome.
//   node scripts/browser/readme-shots.js      (the dev server must run; BASE selects another address)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openPage } from './chrome.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const base = process.env.BASE || 'http://localhost:4173';
const out = path.join(ROOT, 'docs', 'img');
const DESKTOP = { width: 1280, height: 800, scale: 2 };
const PHONE = { width: 375, height: 812, scale: 3, mobile: true };
const across = (date) => JSON.parse(readFileSync(path.join(ROOT, 'public', 'puzzles', `${date}.json`), 'utf8')).across.map((e) => e.a);

/**
 * One screenshot: open a page, optionally act on it, wait for it to settle, save it.
 * @param {string} name file name in docs/img
 * @param {object} view openPage options
 * @param {string} urlPath the page
 * @param {(page: object) => Promise<void>} [act] what to do before the capture
 */
async function shot(name, view, urlPath, act) {
  const page = await openPage(view);
  try {
    await page.goto(base + urlPath);
    await page.sleep(2200);
    if (act) await act(page);
    await page.sleep(900);
    writeFileSync(path.join(out, name), await page.screenshot());
    console.log(`${name}${page.problems.length ? `  console problems: ${page.problems.join('; ')}` : ''}`);
  } finally {
    page.close();
  }
}

/** Type the first `count` across answers with real keys. */
const typeAcross = (date, count) => async (page) => {
  for (const answer of across(date).slice(0, count)) { await page.type(answer.toLowerCase()); await page.sleep(120); }
};

mkdirSync(out, { recursive: true });
await shot('puzzle-light.png', DESKTOP, '/?date=2026-12-25&preview=on', typeAcross('2026-12-25', 2));
await shot('puzzle-dark.png', { ...DESKTOP, dark: true }, '/?date=2027-10-31&preview=on', typeAcross('2027-10-31', 2));
await shot('puzzle-phone.png', PHONE, '/?date=2027-02-14&preview=on', async (page) => {
  for (const ch of across('2027-02-14')[0]) await page.click(`.kbd .row button[data-k="${ch}"]`);
});
await shot('solved-light.png', DESKTOP, '/?date=2027-03-17&preview=on', async (page) => {
  await typeAcross('2027-03-17', 5)(page);
  await page.waitFor(`!document.getElementById('doneModal').hidden`);
  await page.sleep(1600);
});
await shot('scene-dark.png', { width: 1280, height: 260, scale: 2, dark: true }, '/?date=2026-12-28&preview=on&palette=christmas', (page) => page.sleep(4000));
await shot('archive-dark.png', { ...DESKTOP, dark: true }, '/archive?preview=on');
await shot('about-phone.png', PHONE, '/about', async (page) => {
  await page.evaluate(`document.querySelectorAll('.ab-chapters section')[2].scrollIntoView({ block: 'center' })`);
  await page.sleep(2600);
});
