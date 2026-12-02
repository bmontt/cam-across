/**
 * Per-day colour palettes.
 *
 * A date resolves in this order: a US holiday palette, the puzzle's mood
 * palette, then one of the everyday palettes. Every tone is a hand-tuned
 * literal; the tests hold each palette to the contrast rules in both themes.
 * Pure module: only `applyPalette` touches the DOM.
 */

/** @typedef {{ primary: string, onPrimary: string, accents: string[], cursor: string, entry: string, bar: string, success: string, onTint: string, ok: string }} Tones */
/** @typedef {{ id: string, name: string, source: 'holiday'|'mood'|'day', holiday: string|null, light: Tones, dark: Tones }} Palette */

/** Page surfaces and ink that every palette is checked against. */
export const PAGE = {
  light: { bg: '#fffdf8', cell: '#ffffff', ink: '#202124' },
  dark: { bg: '#1f1d1a', cell: '#2d2a26', ink: '#ede8df' },
};

const tones = ([primary, onPrimary, accents, cursor, entry, bar, success, onTint, ok]) =>
  ({ primary, onPrimary, accents, cursor, entry, bar, success, onTint, ok });
const p = (id, name, light, dark) => ({ id, name, light: tones(light), dark: tones(dark) });

/** Shared by the minor federal holidays. */
const CIVIC = [
  ['#43739d', '#ffffff', ['#43739d', '#a67d4e', '#b15964', '#639245'], '#cdddec', '#e6eef6', '#f5f8fb', '#cde8da', '#202124', '#22774d'],
  ['#7d9eba', '#1f1d1a', ['#7d9eba', '#ab875f', '#ba7d85', '#7dab5f'], '#364c5f', '#2f3f4d', '#27343e', '#2b493a', '#ede8df', '#59c08c'],
];

const HOLIDAYS = [
  p('new-years-day', "New Year's Day",
    ['#476dae', '#ffffff', ['#476dae', '#9e813d', '#ba4f73', '#399381'], '#d2ddee', '#e8eef6', '#f7f8fc', '#cde7df', '#202124', '#22775b'],
    ['#859bc1', '#1f1d1a', ['#859bc1', '#b29757', '#c0778f', '#57b2a0'], '#3a4a67', '#323d52', '#2a3242', '#2b493f', '#ede8df', '#59c09d']),
  p('mlk-day', "Martin Luther King Jr. Day",
    CIVIC[0],
    CIVIC[1]),
  p('valentines-day', "Valentine's Day",
    ['#ba3b58', '#ffffff', ['#ba3b58', '#ba684f', '#ba4f9a', '#a27d3f'], '#efd5db', '#f7ebed', '#fcf7f9', '#cde8da', '#202124', '#22774d'],
    ['#cc8595', '#1f1d1a', ['#cc8595', '#bc7f6c', '#bf73a8', '#b29157'], '#6a3c47', '#55343b', '#452b31', '#2b493a', '#ede8df', '#59c08c']),
  p('presidents-day', "Presidents' Day",
    CIVIC[0],
    CIVIC[1]),
  p('st-patricks-day', "St. Patrick's Day",
    ['#257e4f', '#ffffff', ['#257e4f', '#9a813c', '#399387', '#618f38'], '#bbe5cf', '#def2e7', '#f2faf6', '#cde8da', '#202124', '#22774a'],
    ['#66c291', '#1f1d1a', ['#66c291', '#b29a57', '#57b2a6', '#82b257'], '#2d513e', '#284334', '#22362c', '#2b4939', '#ede8df', '#59c089']),
  p('easter', "Easter",
    ['#7851a4', '#ffffff', ['#7851a4', '#b1597c', '#459278', '#998348'], '#e1d8ec', '#f0ecf6', '#f9f7fb', '#cde8da', '#202124', '#22774d'],
    ['#a791c0', '#1f1d1a', ['#a791c0', '#b97993', '#5fab91', '#ab965f'], '#544268', '#443853', '#382e43', '#2b493a', '#ede8df', '#59c08c']),
  p('memorial-day', "Memorial Day",
    CIVIC[0],
    CIVIC[1]),
  p('juneteenth', "Juneteenth",
    ['#ba3b43', '#ffffff', ['#ba3b43', '#3d945d', '#9c8040', '#b17948'], '#efd5d7', '#f7ebeb', '#fcf7f8', '#cee8d8', '#202124', '#227741'],
    ['#cd888d', '#1f1d1a', ['#cd888d', '#59b179', '#b19659', '#b18259'], '#6b3d40', '#563436', '#452b2d', '#2b4936', '#ede8df', '#59c07e']),
  p('independence-day', "Independence Day",
    ['#3b69ba', '#ffffff', ['#3b69ba', '#b85851', '#518bb8', '#aa7b46'], '#d2ddee', '#e8eef6', '#f7f8fc', '#cde8da', '#202124', '#22774d'],
    ['#819cca', '#1f1d1a', ['#819cca', '#bf7d78', '#6392b6', '#b18859'], '#3a4a67', '#323d52', '#2a3242', '#2b493a', '#ede8df', '#59c08c']),
  p('labor-day', "Labor Day",
    CIVIC[0],
    CIVIC[1]),
  p('columbus-day', "Columbus / Indigenous Peoples' Day",
    CIVIC[0],
    CIVIC[1]),
  p('halloween', "Halloween",
    ['#b35414', '#ffffff', ['#b35414', '#8b55b4', '#6e8e3e', '#9c8244'], '#ebd8cb', '#f5ebe5', '#fbf8f5', '#d5e7cd', '#202124', '#3e7722'],
    ['#d68751', '#1f1d1a', ['#d68751', '#a27ebe', '#8dad5c', '#ad955c'], '#5d4534', '#4b3a2e', '#3d3027', '#35492b', '#ede8df', '#7bc059']),
  p('veterans-day', "Veterans Day",
    CIVIC[0],
    CIVIC[1]),
  p('thanksgiving', "Thanksgiving",
    ['#a65730', '#ffffff', ['#a65730', '#a47e3d', '#768d34', '#bd504c'], '#ecd7cd', '#f6ebe6', '#fbf8f6', '#dae6ca', '#202124', '#517321'],
    ['#c68d71', '#1f1d1a', ['#c68d71', '#b49155', '#9bb455', '#c27775'], '#5f4336', '#4d392e', '#3f2f28', '#3b472a', '#ede8df', '#95c059']),
  p('christmas-eve', "Christmas Eve",
    ['#347970', '#ffffff', ['#347970', '#988243', '#5578b4', '#b45565'], '#b9e4df', '#dbf2ef', '#f1faf9', '#cde8da', '#202124', '#22774d'],
    ['#73b5ac', '#1f1d1a', ['#73b5ac', '#ad975c', '#748db9', '#bc7b86'], '#2d504b', '#28433f', '#223634', '#2b493a', '#ede8df', '#59c08c']),
  p('christmas', "Christmas",
    ['#277c54', '#ffffff', ['#277c54', '#b65464', '#9a8142', '#508ab4'], '#bae5d1', '#ddf2e8', '#f2faf7', '#cde8da', '#202124', '#22774a'],
    ['#68c097', '#1f1d1a', ['#68c097', '#bd7a85', '#ae975b', '#6593b3'], '#2d5140', '#284336', '#22362d', '#2b4939', '#ede8df', '#59c089']),
  p('new-years-eve', "New Year's Eve",
    ['#4c4fa9', '#ffffff', ['#4c4fa9', '#988243', '#4b8daa', '#a855b4'], '#dadaee', '#ecedf7', '#f7f8fc', '#cde7e1', '#202124', '#227762'],
    ['#9597c6', '#1f1d1a', ['#9597c6', '#ad975c', '#5c95ad', '#b277bb'], '#44466f', '#393b58', '#303146', '#2b4941', '#ede8df', '#59c0a6']),
];

const MOODS = [
  p('mood-home', "Home",
    ['#a35943', '#ffffff', ['#a35943', '#67914b', '#9b8250', '#558aa5'], '#edd7d0', '#f6ebe7', '#fcf8f6', '#d1e8cd', '#202124', '#307722'],
    ['#c09082', '#1f1d1a', ['#c09082', '#7ea664', '#a69064', '#6792a8'], '#624137', '#503730', '#412e29', '#30492b', '#ede8df', '#6ac059']),
  p('mood-puzzles', "Puzzles",
    ['#584ca9', '#ffffff', ['#584ca9', '#9c8149', '#b15985', '#459285'], '#dcd8f0', '#edecf8', '#f8f7fc', '#cde7df', '#202124', '#22775b'],
    ['#9b95c6', '#1f1d1a', ['#9b95c6', '#ab915f', '#b97999', '#5fab9e'], '#4a4376', '#3d385e', '#332f4a', '#2b493f', '#ede8df', '#59c09d']),
  p('mood-mathcs', "Math & CS",
    ['#405fb5', '#ffffff', ['#405fb5', '#45927b', '#8d59b1', '#9c8149'], '#d4dbef', '#eaedf7', '#f7f8fc', '#cde7df', '#202124', '#22775b'],
    ['#8899c8', '#1f1d1a', ['#8899c8', '#5fab94', '#a27dba', '#ab915f'], '#3c496b', '#333d55', '#2b3245', '#2b493f', '#ede8df', '#59c09d']),
  p('mood-music', "Music",
    ['#9c53a2', '#ffffff', ['#9c53a2', '#9a804c', '#ae5b77', '#5b7aae'], '#edd4ef', '#f6eaf7', '#fbf6fc', '#cde8da', '#202124', '#22774d'],
    ['#b78cba', '#1f1d1a', ['#b78cba', '#a89061', '#b77b8f', '#788eb5'], '#653a68', '#513254', '#422b43', '#2b493a', '#ede8df', '#59c08c']),
  p('mood-science', "Science",
    ['#237b78', '#ffffff', ['#237b78', '#4d8ab3', '#3f926b', '#ab7a49'], '#b7e4e2', '#dbf2f1', '#f1fafa', '#cde8da', '#202124', '#22774d'],
    ['#65c3c0', '#1f1d1a', ['#65c3c0', '#6292b2', '#5bae87', '#ae855b'], '#2d504e', '#284241', '#223636', '#2b493a', '#ede8df', '#59c08c']),
  p('mood-world', "World",
    ['#36739b', '#ffffff', ['#36739b', '#b37856', '#639041', '#978444'], '#cbdfeb', '#e5eff5', '#f5f9fb', '#cfe9d3', '#202124', '#247b32'],
    ['#73a1bf', '#1f1d1a', ['#73a1bf', '#b18268', '#7fac5d', '#ac995d'], '#344c5d', '#2e3f4b', '#27353e', '#2c4a31', '#ede8df', '#59c06a']),
  p('mood-food', "Coffee",
    ['#94633d', '#ffffff', ['#94633d', '#a77b39', '#c15949', '#7d8d30'], '#ebd9ca', '#f5ece4', '#fbf7f5', '#d6e7cb', '#202124', '#457722'],
    ['#b99274', '#1f1d1a', ['#b99274', '#b88f51', '#c47a6e', '#a7b851'], '#5c4534', '#4b3a2d', '#3c3026', '#37492b', '#ede8df', '#84c059']),
  p('mood-film', "Film",
    ['#b34255', '#ffffff', ['#b34255', '#998048', '#597fb1', '#b17659'], '#efd5da', '#f7ebed', '#fcf7f8', '#cde8da', '#202124', '#22774d'],
    ['#c88993', '#1f1d1a', ['#c88993', '#ab945f', '#738fb5', '#b2836c'], '#6a3c44', '#553439', '#452b30', '#2b493a', '#ede8df', '#59c08c']),
  p('mood-sport', "Sport",
    ['#327b4b', '#ffffff', ['#327b4b', '#b87351', '#517eb8', '#94863d'], '#bce5ca', '#def3e5', '#f3faf5', '#cee8d7', '#202124', '#22773e'],
    ['#71b788', '#1f1d1a', ['#71b788', '#b78166', '#6d8fba', '#b1a259'], '#2e5139', '#284331', '#223729', '#2b4935', '#ede8df', '#59c07b']),
  p('mood-travel', "Travel",
    ['#b94c31', '#ffffff', ['#b94c31', '#488ea8', '#9d8243', '#7854b6'], '#edd7d1', '#f6ebe8', '#fcf7f6', '#cde8da', '#202124', '#22774d'],
    ['#cd8a7a', '#1f1d1a', ['#cd8a7a', '#5b98ae', '#ae955b', '#9881c1'], '#634138', '#513731', '#412e29', '#2b493a', '#ede8df', '#59c08c']),
];

const EVERYDAY = [
  p('day-harbor', "Harbor",
    ['#397593', '#ffffff', ['#397593', '#a87d57', '#4b916e', '#785dac'], '#c8dfea', '#e3eff5', '#f4f9fb', '#cde8da', '#202124', '#22774d'],
    ['#6fa0b8', '#1f1d1a', ['#6fa0b8', '#a88567', '#64a685', '#9584b8'], '#334d5b', '#2c404a', '#26353c', '#2b493a', '#ede8df', '#59c08c']),
  p('day-moss', "Moss",
    ['#427b44', '#ffffff', ['#427b44', '#9e7d51', '#558aa5', '#ac5d78'], '#bce6be', '#def3df', '#f3faf3', '#cfe9cf', '#202124', '#247b24'],
    ['#7bad7d', '#1f1d1a', ['#7bad7d', '#a68964', '#6792a8', '#b57d90'], '#2e522f', '#29442a', '#233724', '#2c4a2c', '#ede8df', '#59c059']),
  p('day-clay', "Clay",
    ['#a35c43', '#ffffff', ['#a35c43', '#508e9b', '#97844e', '#62914b'], '#edd7cf', '#f6ebe6', '#fcf7f6', '#cfe9d3', '#202124', '#247b32'],
    ['#be8f7e', '#1f1d1a', ['#be8f7e', '#649ba6', '#a69464', '#7aa664'], '#624237', '#503830', '#402e28', '#2c4a31', '#ede8df', '#59c06a']),
  p('day-plum', "Plum",
    ['#9c548d', '#ffffff', ['#9c548d', '#97844e', '#498d8d', '#5d6aac'], '#efd4e9', '#f7eaf4', '#fcf6fb', '#cde8da', '#202124', '#22774d'],
    ['#b88eb0', '#1f1d1a', ['#b88eb0', '#a69464', '#64a6a6', '#818ab6'], '#683a5e', '#54324d', '#432b3e', '#2b493a', '#ede8df', '#59c08c']),
  p('day-indigo', "Indigo",
    ['#4956ab', '#ffffff', ['#4956ab', '#a1804f', '#48937a', '#ae5b69'], '#d7daf0', '#ebecf7', '#f7f8fc', '#cde7df', '#202124', '#22775b'],
    ['#9198c5', '#1f1d1a', ['#9198c5', '#a88c61', '#61a890', '#b77b85'], '#404671', '#373b5b', '#2e3148', '#2b493f', '#ede8df', '#59c09d']),
  p('day-ochre', "Ochre",
    ['#8d6725', '#ffffff', ['#8d6725', '#558aa5', '#ac5d6a', '#4c944c'], '#e8d9c1', '#f3ece1', '#faf8f3', '#cfe9d3', '#202124', '#247b32'],
    ['#c4a164', '#1f1d1a', ['#c4a164', '#6792a8', '#b57d87', '#64a664'], '#554830', '#463c2a', '#393124', '#2c4a31', '#ede8df', '#59c06a']),
  p('day-sage', "Sage",
    ['#3e796b', '#ffffff', ['#3e796b', '#ac6a5d', '#97844e', '#6a5dac'], '#b9e4da', '#dcf2ec', '#f2faf8', '#cde8da', '#202124', '#22774d'],
    ['#79afa2', '#1f1d1a', ['#79afa2', '#b18177', '#a69464', '#9087ba'], '#2d5148', '#28433c', '#223632', '#2b493a', '#ede8df', '#59c08c']),
  p('day-rose', "Rose",
    ['#a94c6e', '#ffffff', ['#a94c6e', '#4b9185', '#9b8250', '#5d78ac'], '#efd4de', '#f7eaee', '#fcf7f9', '#cde8da', '#202124', '#22774d'],
    ['#c18b9f', '#1f1d1a', ['#c18b9f', '#64a69b', '#a69064', '#7a8db3'], '#6a3b4c', '#553340', '#452b35', '#2b493a', '#ede8df', '#59c08c']),
  p('day-copper', "Copper",
    ['#9b6231', '#ffffff', ['#9b6231', '#538da2', '#62914b', '#ac5d85'], '#ead9c9', '#f5ebe4', '#fbf7f4', '#cfe9cf', '#202124', '#247b24'],
    ['#c09168', '#1f1d1a', ['#c09168', '#6494a6', '#7aa664', '#b57d99'], '#5b4533', '#4a3a2d', '#3c3026', '#2c4a2c', '#ede8df', '#59c059']),
  p('day-lavender', "Lavender",
    ['#71589d', '#ffffff', ['#71589d', '#4b9179', '#9e8051', '#ac5d78'], '#e0d7f0', '#f0ecf8', '#f9f7fc', '#cde7dc', '#202124', '#227754'],
    ['#a395bb', '#1f1d1a', ['#a395bb', '#64a690', '#a68b64', '#b57d90'], '#534072', '#44375a', '#372e48', '#2b493d', '#ede8df', '#59c095']),
  p('day-pine', "Pine",
    ['#377b60', '#ffffff', ['#377b60', '#ad7a58', '#5b7fae', '#938448'], '#b9e5d3', '#ddf2e9', '#f2faf7', '#cde8d8', '#202124', '#227745'],
    ['#74b49a', '#1f1d1a', ['#74b49a', '#ac8368', '#7590b3', '#a89a61'], '#2d5142', '#284338', '#22362e', '#2b4938', '#ede8df', '#59c084']),
];

const withSource = (list, source) =>
  list.map((x) => ({ ...x, source, holiday: source === 'holiday' ? x.id : null }));

const HOLIDAY_PALETTES = withSource(HOLIDAYS, 'holiday');
const MOOD_PALETTES = withSource(MOODS, 'mood');
const DAY_PALETTES = withSource(EVERYDAY, 'day');
const ALL = [...HOLIDAY_PALETTES, ...MOOD_PALETTES, ...DAY_PALETTES];
const BY_ID = new Map(ALL.map((x) => [x.id, x]));

/** Every palette id: holidays first, then moods, then everyday. */
export const PALETTE_IDS = ALL.map((x) => x.id);

const pad = (n) => String(n).padStart(2, '0');
const toIso = (ms) => new Date(ms).toISOString().slice(0, 10);
const dayNumber = (date) => {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
};

/** Day of month of the nth (1-based) given weekday (0 = Sunday) in a month (1-based). */
function nthWeekday(year, month, weekday, n) {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
}

/** Day of month of the last given weekday in a month. */
function lastWeekday(year, month, weekday) {
  const last = new Date(Date.UTC(year, month, 0));
  return last.getUTCDate() - ((last.getUTCDay() - weekday + 7) % 7);
}

/** Easter Sunday as [month, day] (anonymous Gregorian computus). */
function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  return [month, ((h + l - 7 * m + 114) % 31) + 1];
}

const MON = 1, THU = 4;

/** Holidays in table order: id, display name, and the [month, day] it falls on in a year. */
const HOLIDAY_DATES = [
  ['new-years-day', "New Year's Day", () => [1, 1]],
  ['mlk-day', 'Martin Luther King Jr. Day', (y) => [1, nthWeekday(y, 1, MON, 3)]],
  ['valentines-day', "Valentine's Day", () => [2, 14]],
  ['presidents-day', "Presidents' Day", (y) => [2, nthWeekday(y, 2, MON, 3)]],
  ['st-patricks-day', "St. Patrick's Day", () => [3, 17]],
  ['easter', 'Easter', easter],
  ['memorial-day', 'Memorial Day', (y) => [5, lastWeekday(y, 5, MON)]],
  ['juneteenth', 'Juneteenth', () => [6, 19]],
  ['independence-day', 'Independence Day', () => [7, 4]],
  ['labor-day', 'Labor Day', (y) => [9, nthWeekday(y, 9, MON, 1)]],
  ['columbus-day', "Columbus / Indigenous Peoples' Day", (y) => [10, nthWeekday(y, 10, MON, 2)]],
  ['halloween', 'Halloween', () => [10, 31]],
  ['veterans-day', 'Veterans Day', () => [11, 11]],
  ['thanksgiving', 'Thanksgiving', (y) => [11, nthWeekday(y, 11, THU, 4)]],
  ['christmas-eve', 'Christmas Eve', () => [12, 24]],
  ['christmas', 'Christmas', () => [12, 25]],
  ['new-years-eve', "New Year's Eve", () => [12, 31]],
];

/**
 * The US holiday that falls on a date (the day itself, never the observed day).
 * @param {string} date 'YYYY-MM-DD'
 * @returns {{ id: string, name: string } | null}
 */
export function holidayFor(date) {
  const year = Number(date.slice(0, 4));
  const key = date.slice(5);
  for (const [id, name, on] of HOLIDAY_DATES) {
    const [month, day] = on(year);
    if (`${pad(month)}-${pad(day)}` === key) return { id, name };
  }
  return null;
}

/** FNV-1a hash of a string, as an unsigned 32-bit integer. */
function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

const WALK_START = dayNumber('2026-01-01');
const walk = [];

/**
 * Index of the everyday palette for a day. Each day steps from the previous
 * day's index by a hashed, non-zero amount, so neighbours never match.
 */
function dayIndex(date) {
  const n = dayNumber(date) - WALK_START;
  if (!(n >= 0) || n > 60000) return hash(date) % DAY_PALETTES.length;
  const count = DAY_PALETTES.length;
  for (let i = walk.length; i <= n; i++) {
    const step = 1 + (hash(toIso((WALK_START + i) * 86400000)) % (count - 1));
    walk[i] = i === 0 ? hash('2026-01-01') % count : (walk[i - 1] + step) % count;
  }
  return walk[n];
}

/**
 * The palette for a date: holiday, else the puzzle's mood, else an everyday pick.
 * @param {string} date 'YYYY-MM-DD'
 * @param {string | null} [mood] a bank tag such as 'food', or null
 * @returns {Palette}
 */
export function paletteFor(date, mood = null) {
  const holiday = holidayFor(date);
  if (holiday) return BY_ID.get(holiday.id);
  const byMood = mood && BY_ID.get(`mood-${mood}`);
  return byMood || DAY_PALETTES[dayIndex(date)];
}

/**
 * Look a palette up by id, for a preview tool.
 * @param {string} id
 * @returns {Palette | undefined}
 */
export function paletteById(id) {
  return BY_ID.get(id);
}

const block = (t) => [
  ['--accent', t.primary], ['--on-accent', t.onPrimary],
  ...t.accents.map((c, i) => [`--a${i + 1}`, c]),
  ['--hl-cell', t.cursor], ['--hl-word', t.entry], ['--hl-bar', t.bar], ['--hl-done', t.success],
  ['--on-hl', t.onTint], ['--ok', t.ok], ['--go', t.primary], ['--on-go', t.onPrimary],
].map(([k, v]) => `${k}:${v}`).join(';');

/**
 * CSS custom properties for both themes.
 * @param {Palette} palette
 * @returns {string} `:root{...}:root[data-theme="dark"]{...}`
 */
export function paletteCss(palette) {
  return `:root{${block(palette.light)}}:root[data-theme="dark"]{${block(palette.dark)}}`;
}

/**
 * Put the palette's CSS into `<style id="ca-palette">` in the head and mark the root element.
 * @param {Palette} palette
 * @param {Document} [doc]
 * @returns {Palette}
 */
export function applyPalette(palette, doc = document) {
  let style = doc.getElementById('ca-palette');
  if (!style) {
    style = doc.createElement('style');
    style.id = 'ca-palette';
    doc.head.appendChild(style);
  }
  style.textContent = paletteCss(palette);
  doc.documentElement.dataset.palette = palette.id;
  return palette;
}

const channel = (hex, i) => {
  const v = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex) => 0.2126 * channel(hex, 0) + 0.7152 * channel(hex, 1) + 0.0722 * channel(hex, 2);

/**
 * WCAG 2 contrast ratio between two 6-digit hex colours.
 * @param {string} hexA
 * @param {string} hexB
 * @returns {number}
 */
export function contrast(hexA, hexB) {
  const a = luminance(hexA), b = luminance(hexB);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
