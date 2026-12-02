// ── accessories ── what the little crossword guy wears on each palette's day ─────────────────────────
// One table: every palette id (PALETTE_IDS in palette.js) maps to a small accessory, a few cells of
// glyph art pinned to an anchor of the body (character.js, ANCHORS). The art is read like the body's:
// a digit is a solid cell of the colour that `colors` gives it, `.` `o` `*` `+` `-` `|` draw the glyphs
// · ∘ ◆ ┼ ╌ ╎ in their colour, a space is empty. A colour is a role: `a1` to `a4` are the accents of the
// day (--a1 to --a4), `fg`, `paper`, `block`, `white` and `ink` the page's. An accessory is at most
// ACCESSORY_MAX cells, never covers the eyes, and rows of one art have one width. Pure data.

/** The most cells an accessory may have: a quarter of the 64 cells of the figure with its arms and a hat. */
export const ACCESSORY_MAX = 16;

/**
 * A thing to wear.
 * @typedef {object} Accessory
 * @property {string} name  what it is, for the lab
 * @property {'top' | 'brow' | 'neck' | 'hand'} at  the anchor (character.js, ANCHORS)
 * @property {string[]} art  rows of equal width
 * @property {Record<string, string>} colors  the colour role of each character of the art
 * @property {number} [dx]  columns to shift it from its anchor (to the right when positive)
 */

/** @returns {Accessory} */
const wear = (name, at, art, colors, dx) => ({ name, at, art, colors, ...(dx ? { dx } : {}) });

/**
 * The accessory of each palette; `null` would be a bare head, with a reason in a comment beside it.
 * @type {Record<string, Accessory | null>}
 */
export const ACCESSORIES = {
  // holidays
  'new-years-day': wear('fireworks', 'top', ['*  |  *', '  *-*  ', ' *+++* ', '  *|*  '], { '*': 'a3', '|': 'a2', '-': 'a2', '+': 'a1' }),
  'mlk-day': wear('peak', 'top', ['  2  ', ' 212 ', '11111'], { 1: 'a1', 2: 'white' }),
  'valentines-day': wear('heart', 'top', ['11 11', '11111', ' 111 ', '  1  '], { 1: 'a1' }),
  'presidents-day': wear('stovepipe hat', 'top', [' 111 ', ' 111 ', ' 222 ', '11111'], { 1: 'block', 2: 'a1' }),
  'st-patricks-day': wear('green hat', 'top', ['  111  ', ' 12321 ', '1111111'], { 1: 'a1', 2: 'block', 3: 'a2' }),
  'easter': wear('bunny ears', 'top', ['1   1', '2   2', '1   1'], { 1: 'white', 2: 'a2' }),
  'memorial-day': wear('poppy', 'top', ['111', '131', ' 2 '], { 1: 'a3', 2: 'a4', 3: 'block' }, 2),
  'juneteenth': wear('star', 'top', ['  1  ', ' 111 ', '11111', ' 111 ', '  1  '], { 1: 'a3' }),
  'independence-day': wear('flag', 'hand', ['1233', '1444', '1   ', '1   '], { 1: 'block', 2: 'a1', 3: 'white', 4: 'a2' }),
  'labor-day': wear('hard hat', 'top', ['  121  ', '1111111'], { 1: 'a2', 2: 'a1' }),
  'columbus-day': wear('spyglass', 'hand', ['  21', ' 11 ', '12  '], { 1: 'a2', 2: 'block' }),
  'halloween': wear('witch hat', 'top', ['   1   ', '  111  ', '  121  ', '1111111'], { 1: 'a2', 2: 'a1' }),
  'veterans-day': wear('service cap', 'top', [' 11111 ', '1112111'], { 1: 'a1', 2: 'a2' }),
  'thanksgiving': wear('pumpkin', 'top', ['  2  ', ' 111 ', '11111', ' 111 '], { 1: 'a1', 2: 'a3' }),
  'christmas-eve': wear('scarf', 'neck', ['1212121', '      2'], { 1: 'a1', 2: 'a2' }),
  'christmas': wear('Santa hat', 'top', ['  2  ', ' 111 ', '11111', '22222'], { 1: 'a2', 2: 'white' }),
  'new-years-eve': wear('party hat', 'top', ['  *  ', '  1  ', ' 121 ', '12121'], { 1: 'a1', 2: 'a4', '*': 'a2' }),
  // moods
  'mood-home': wear('roof', 'top', ['   1 2 ', '  1112 ', ' 11111 '], { 1: 'a1', 2: 'block' }),
  'mood-puzzles': wear('pencil', 'top', ['1', '2', '3', '3', '4'], { 1: 'a3', 2: 'white', 3: 'a2', 4: 'block' }, 2),
  'mood-mathcs': wear('sigma', 'top', ['111', '1  ', ' 1 ', '1  ', '111'], { 1: 'a1' }),
  'mood-music': wear('headphones', 'brow', ['  11111  ', ' 1     1 ', '22     22', '22     22'], { 1: 'block', 2: 'a1' }),
  'mood-science': wear('flask', 'hand', [' o ', ' 1 ', '222', '222'], { o: 'a1', 1: 'white', 2: 'a1' }),
  'mood-world': wear('globe', 'hand', [' 111 ', '12221', '12221', ' 111 '], { 1: 'a1', 2: 'a4' }),
  'mood-food': wear('coffee', 'hand', [' o  ', '2221', '1111'], { o: 'ink', 1: 'white', 2: 'a1' }),
  'mood-film': wear('popcorn', 'top', [' 3 3 ', '33333', '12121', ' 121 '], { 1: 'white', 2: 'a1', 3: 'a2' }),
  'mood-sport': wear('trophy', 'hand', [' 111 ', '11111', ' 111 ', '  1  ', ' 111 '], { 1: 'a2' }),
  'mood-travel': wear('suitcase', 'hand', [' 11 ', '2222', '2332'], { 1: 'block', 2: 'a1', 3: 'a2' }),
  // everyday
  'day-harbor': wear('sailor cap', 'top', [' 111 ', '11111', '22222'], { 1: 'white', 2: 'a1' }),
  'day-moss': wear('mushroom', 'top', ['  121  ', ' 11121 ', '1121111'], { 1: 'a4', 2: 'white' }),
  'day-clay': wear('cactus', 'top', ['  2  ', '1 1 1', '11111', '  1  '], { 1: 'a4', 2: 'a1' }),
  'day-plum': wear('plum', 'top', [' 34 ', '1111', '1211', '1111'], { 1: 'a1', 2: 'a2', 3: 'fg', 4: 'a3' }),
  'day-indigo': wear('moon', 'top', [' 11', '1  ', '1 *', ' 11'], { 1: 'a2', '*': 'a3' }, 2),
  'day-ochre': wear('straw hat', 'top', ['   111   ', '   222   ', '111111111'], { 1: 'a1', 2: 'a3' }),
  'day-sage': wear('sprout', 'top', ['11 11', ' 111 ', '  2  '], { 1: 'a1', 2: 'a3' }),
  'day-rose': wear('bow', 'top', ['11 11', '11211', '11 11'], { 1: 'a1', 2: 'a3' }),
  'day-copper': wear('pocket watch', 'top', ['  2  ', ' 111 ', '13 31', '1 3 1', ' 111 '], { 1: 'a1', 2: 'a2', 3: 'white' }),
  'day-lavender': wear('lavender', 'top', [' 1 ', '1 1', ' 1 ', ' 2 ', ' 2 '], { 1: 'a1', 2: 'a2' }, 2),
  'day-pine': wear('fir', 'top', ['  1  ', ' 111 ', '11111', '  2  '], { 1: 'a1', 2: 'a2' }),
};

/**
 * The accessory of a palette.
 * @param {string | undefined} id a palette id
 * @returns {Accessory | null} null for an unknown id or a bare head
 */
export function accessoryOf(id) {
  return ACCESSORIES[id] ?? null;
}
