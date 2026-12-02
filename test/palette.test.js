import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PAGE, PALETTE_IDS, holidayFor, paletteFor, paletteById, paletteCss, applyPalette, contrast,
} from '../public/js/palette.js';

const MOODS = ['home', 'puzzles', 'mathcs', 'music', 'science', 'world', 'food', 'film', 'sport', 'travel'];
const GOOGLE = ['#ea4335', '#fbbc05', '#34a853', '#4285f4'];

const holidayDates = (year) => {
  const found = {};
  for (let t = Date.UTC(year, 0, 1); new Date(t).getUTCFullYear() === year; t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10);
    const h = holidayFor(date);
    if (h) found[h.id] = date;
  }
  return found;
};

const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

test('holiday dates for 2026', () => {
  assert.deepEqual(holidayDates(2026), {
    'new-years-day': '2026-01-01', 'mlk-day': '2026-01-19', 'valentines-day': '2026-02-14',
    'presidents-day': '2026-02-16', 'st-patricks-day': '2026-03-17', easter: '2026-04-05',
    'memorial-day': '2026-05-25', juneteenth: '2026-06-19', 'independence-day': '2026-07-04',
    'labor-day': '2026-09-07', 'columbus-day': '2026-10-12', halloween: '2026-10-31',
    'veterans-day': '2026-11-11', thanksgiving: '2026-11-26', 'christmas-eve': '2026-12-24',
    christmas: '2026-12-25', 'new-years-eve': '2026-12-31',
  });
});

test('holiday dates for 2027', () => {
  assert.deepEqual(holidayDates(2027), {
    'new-years-day': '2027-01-01', 'mlk-day': '2027-01-18', 'valentines-day': '2027-02-14',
    'presidents-day': '2027-02-15', 'st-patricks-day': '2027-03-17', easter: '2027-03-28',
    'memorial-day': '2027-05-31', juneteenth: '2027-06-19', 'independence-day': '2027-07-04',
    'labor-day': '2027-09-06', 'columbus-day': '2027-10-11', halloween: '2027-10-31',
    'veterans-day': '2027-11-11', thanksgiving: '2027-11-25', 'christmas-eve': '2027-12-24',
    christmas: '2027-12-25', 'new-years-eve': '2027-12-31',
  });
});

test('holiday dates for 2028', () => {
  assert.deepEqual(holidayDates(2028), {
    'new-years-day': '2028-01-01', 'mlk-day': '2028-01-17', 'valentines-day': '2028-02-14',
    'presidents-day': '2028-02-21', 'st-patricks-day': '2028-03-17', easter: '2028-04-16',
    'memorial-day': '2028-05-29', juneteenth: '2028-06-19', 'independence-day': '2028-07-04',
    'labor-day': '2028-09-04', 'columbus-day': '2028-10-09', halloween: '2028-10-31',
    'veterans-day': '2028-11-11', thanksgiving: '2028-11-23', 'christmas-eve': '2028-12-24',
    christmas: '2028-12-25', 'new-years-eve': '2028-12-31',
  });
});

test('holidayFor returns id and name, or null', () => {
  assert.deepEqual(holidayFor('2027-11-25'), { id: 'thanksgiving', name: 'Thanksgiving' });
  assert.equal(holidayFor('2027-11-24'), null);
  assert.equal(holidayFor('2027-07-05'), null);
});

test('Christmas wins whatever the mood', () => {
  for (const mood of [null, ...MOODS]) assert.equal(paletteFor('2026-12-25', mood).id, 'christmas');
});

test('a holiday beats a mood, a mood beats the everyday pick', () => {
  const holiday = paletteFor('2027-11-25', 'food');
  assert.equal(holiday.id, 'thanksgiving');
  assert.equal(holiday.source, 'holiday');
  assert.equal(holiday.holiday, 'thanksgiving');
  const mood = paletteFor('2027-03-02', 'food');
  assert.equal(mood.id, 'mood-food');
  assert.equal(mood.source, 'mood');
  assert.equal(mood.holiday, null);
  const day = paletteFor('2027-03-02', null);
  assert.equal(day.source, 'day');
  assert.equal(day.holiday, null);
  assert.notEqual(day.id, mood.id);
});

test('every mood tag has its own palette; an unknown tag falls back to the everyday pick', () => {
  const ids = MOODS.map((m) => paletteFor('2027-03-02', m).id);
  assert.equal(new Set(ids).size, MOODS.length);
  assert.equal(paletteFor('2027-03-02', 'nonsense').id, paletteFor('2027-03-02').id);
});

test('palette choice is deterministic', () => {
  for (const [date, mood] of [['2027-03-02', null], ['2027-03-02', 'music'], ['2027-12-25', null]]) {
    assert.equal(paletteFor(date, mood), paletteFor(date, mood));
    assert.deepEqual(paletteFor(date, mood), paletteFor(date, mood));
  }
});

test('the pick does not depend on the order of lookups', () => {
  const forward = [], backward = [];
  for (let i = 0; i < 40; i++) forward.push(paletteFor(addDays('2030-05-01', i)).id);
  for (let i = 39; i >= 0; i--) backward.unshift(paletteFor(addDays('2030-05-01', i)).id);
  assert.deepEqual(forward, backward);
});

test('consecutive plain dates never share an everyday palette from 2026-12-25 to 2027-12-24', () => {
  const used = new Set();
  let prev = null;
  for (let date = '2026-12-25'; date <= '2027-12-24'; date = addDays(date, 1)) {
    const id = paletteFor(date).id;
    if (prev !== null && !holidayFor(date) && !holidayFor(addDays(date, -1))) {
      assert.notEqual(id, prev, `${date} repeats ${prev}`);
    }
    if (!holidayFor(date)) used.add(id);
    prev = id;
  }
  assert.ok(used.size >= 8, `only ${used.size} everyday palettes used`);
});

test('the everyday pool has at least 8 palettes and all of them get used', () => {
  const pool = PALETTE_IDS.filter((id) => paletteById(id).source === 'day');
  assert.ok(pool.length >= 8);
  const seen = new Set();
  for (let i = 0; i < 365; i++) seen.add(paletteFor(addDays('2027-01-01', i)).id);
  for (const id of pool) assert.ok(seen.has(id), `${id} never picked`);
});

test('PALETTE_IDS are unique and ordered holidays, moods, everyday', () => {
  assert.equal(new Set(PALETTE_IDS).size, PALETTE_IDS.length);
  const sources = PALETTE_IDS.map((id) => paletteById(id).source);
  const order = ['holiday', 'mood', 'day'];
  assert.deepEqual(sources, [...sources].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
  for (const s of order) assert.ok(sources.includes(s));
  assert.equal(paletteById('no-such-palette'), undefined);
});

const HEX = /^#[0-9a-f]{6}$/;

for (const id of PALETTE_IDS) {
  test(`palette ${id}: shape and contrast in both themes`, () => {
    const palette = paletteById(id);
    assert.equal(palette.id, id);
    assert.ok(palette.name);
    for (const theme of ['light', 'dark']) {
      const t = palette[theme];
      const page = PAGE[theme];
      const at = (what) => `${id} ${theme} ${what}`;
      const min = (a, b, floor, what) => assert.ok(contrast(a, b) >= floor, `${at(what)}: ${contrast(a, b).toFixed(2)} < ${floor}`);
      const max = (a, b, ceil, what) => assert.ok(contrast(a, b) <= ceil, `${at(what)}: ${contrast(a, b).toFixed(2)} > ${ceil}`);

      assert.equal(t.accents.length, 4);
      const all = [t.primary, t.onPrimary, ...t.accents, t.cursor, t.entry, t.bar, t.success, t.onTint, t.ok];
      for (const c of all) assert.match(c, HEX, at(c));
      for (const c of all) assert.ok(!GOOGLE.includes(c), at(`uses Google colour ${c}`));
      assert.ok(new Set(t.accents).size >= 3, at('accents are not distinct enough'));

      min(t.onPrimary, t.primary, 4.5, 'onPrimary on primary');
      min(t.primary, page.bg, 3, 'primary on page');
      for (const a of t.accents) {
        min(a, page.bg, 3, `accent ${a} on page`);
        min(a, page.cell, 3, `accent ${a} on cell`);
      }
      for (const tint of ['cursor', 'entry', 'bar', 'success']) min(t.onTint, t[tint], 4.5, `onTint on ${tint}`);
      min(t.ok, page.bg, 4.5, 'ok on page');

      min(t.cursor, page.cell, 1.25, 'cursor vs cell');
      min(t.cursor, t.entry, 1.12, 'cursor vs entry');
      max(t.cursor, page.cell, theme === 'light' ? 2.2 : 2.4, 'cursor vs cell (soft)');
    }
  });
}

test('paletteCss has every custom property in both blocks', () => {
  const props = ['--accent', '--on-accent', '--a1', '--a2', '--a3', '--a4', '--hl-cell', '--hl-word',
    '--hl-bar', '--hl-done', '--on-hl', '--ok', '--go', '--on-go'];
  for (const id of PALETTE_IDS) {
    const palette = paletteById(id);
    const css = paletteCss(palette);
    assert.ok(css.startsWith(':root{'));
    const [light, dark] = css.split(':root[data-theme="dark"]');
    assert.ok(dark, 'dark block present');
    for (const prop of props) {
      assert.ok(light.includes(`${prop}:#`), `${id} light ${prop}`);
      assert.ok(dark.includes(`${prop}:#`), `${id} dark ${prop}`);
    }
    for (const [block, t] of [[light, palette.light], [dark, palette.dark]]) {
      assert.ok(block.includes(`--accent:${t.primary}`));
      assert.ok(block.includes(`--go:${t.primary}`));
      assert.ok(block.includes(`--on-go:${t.onPrimary}`));
      assert.ok(block.includes(`--hl-cell:${t.cursor}`));
      t.accents.forEach((c, i) => assert.ok(block.includes(`--a${i + 1}:${c}`)));
    }
  }
});

test('contrast matches known WCAG values', () => {
  assert.equal(contrast('#000000', '#ffffff'), 21);
  assert.equal(contrast('#ffffff', '#ffffff'), 1);
  assert.ok(Math.abs(contrast('#777777', '#ffffff') - 4.48) < 0.01);
  assert.equal(contrast('#123456', '#abcdef'), contrast('#abcdef', '#123456'));
});

test('applyPalette creates then replaces one style element and marks the root', () => {
  const style = { id: '', textContent: '' };
  const doc = {
    styles: [],
    head: { appendChild(el) { doc.styles.push(el); } },
    documentElement: { dataset: {} },
    createElement: () => style,
    getElementById: (id) => doc.styles.find((s) => s.id === id) ?? null,
  };
  const a = paletteById('christmas');
  const b = paletteById('halloween');
  assert.equal(applyPalette(a, doc), a);
  assert.equal(style.id, 'ca-palette');
  assert.equal(style.textContent, paletteCss(a));
  assert.equal(doc.documentElement.dataset.palette, 'christmas');
  applyPalette(b, doc);
  assert.equal(doc.styles.length, 1);
  assert.equal(style.textContent, paletteCss(b));
  assert.equal(doc.documentElement.dataset.palette, 'halloween');
});

test('the module imports and runs without a document', async () => {
  assert.equal(typeof globalThis.document, 'undefined');
  const m = await import('../public/js/palette.js');
  assert.equal(typeof m.paletteFor('2027-03-02').id, 'string');
  assert.ok(m.paletteCss(m.paletteFor('2027-03-02')).length > 100);
});
