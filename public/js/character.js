// ── character ── the one little crossword-shaped guy: his anatomy on the glyph grid ───────────────
// A numbered crossword square that came alive. He is a grid of glyph cells (see docs/critter-contract.md
// §3): a lit body of 7 columns whose rim is drawn with the site's crossing glyphs (┼ at the corners,
// ╌ along the top and bottom, ╎ down the sides), a clue number in his top left corner, two black squares
// for feet, and a face of cells that the engine draws live (eyes, a mouth, cheeks). His shape never
// changes: the palette of the day only gives him colour, and an accessory (accessories.js) gives him
// something to wear. Pure data and pure functions: no DOM, nothing imported.

/** Height of a cell in cell widths. */
export const CELL_ASPECT = 1.2;

/** Columns of the body. Column 0 is its left rim and column 6 its right rim. */
export const BODY_COLS = 7;

/** The glyph that each letter of a cell map or of an accessory's art draws. */
export const GLYPH = { X: '┼', '+': '┼', '-': '╌', '|': '╎', '.': '·', o: '∘', '*': '◆' };

/**
 * The places an accessory can be pinned to. `col` and `row` are body cells (row 0 is the top rim, -1 the
 * cell above it, `rim` the row of the bottom rim of the pose, `arm` the row of the right arm); `pin` says
 * which cell of the accessory's art sits on that cell. The hand is the cell beside the right arm, so a
 * held thing rises with the arm.
 * @type {Record<string, { col: number, row: number | 'rim' | 'arm', pin: 'bottom-centre' | 'centre' | 'top-centre' | 'bottom-left' }>}
 */
export const ANCHORS = {
  top: { col: 3, row: -1, pin: 'bottom-centre' },
  brow: { col: 3, row: 1, pin: 'centre' },
  neck: { col: 3, row: 'rim', pin: 'top-centre' },
  hand: { col: 8, row: 'arm', pin: 'bottom-left' },
};

/**
 * One cell of the body.
 * @typedef {object} Cell
 * @property {number} c  column (0 to 6)
 * @property {number} r  row (0 is the top rim of the body)
 * @property {string} k  `X` ┼ · `-` ╌ · `|` ╎ · `.` a lit cell with a dot · `,` a plain lit cell · `K` a black square
 */

/**
 * A pose of the body.
 * @typedef {object} Pose
 * @property {Cell[]} cells  the body and the feet
 * @property {number} rows  rows from the top rim to the bottom of the feet
 * @property {number} rim  the row of the bottom rim
 * @property {number} arm  the row where the arms rest
 * @property {{ eyes: number[][], mouth: number[], num: number[], plate: number[] }} face  [col, row] of each part of the face (plate: the top left cell of the 3 × 2 plate that carries a letter)
 */

/** A body with `n` rows between the top rim and the bottom rim (counted with both), then the feet. */
function stand(n) {
  const rows = ['X-----X'];
  for (let r = 1; r < n - 1; r++) rows.push('|' + [...'.....'].map((_, c) => ((r + c) % 2 ? ',' : '.')).join('') + '|');
  rows.push('X-----X', ' KK KK ');
  const cells = [];
  rows.forEach((row, r) => [...row].forEach((k, c) => { if (k !== ' ') cells.push({ c, r, k }); }));
  const eyeRow = n >= 7 ? 3 : 2;
  return {
    cells, rows: n + 1, rim: n - 1, arm: n >= 6 ? 3 : 2,
    face: { eyes: [[2, eyeRow], [4, eyeRow]], mouth: [3, n - 2], num: [1, 1], plate: [2, n - 3] },
  };
}

/**
 * Every pose of the body, as the engine picks them from the squash of a hop: `squash` (one row less),
 * `idle` and `stretch` (one row more in the air).
 * @type {{ squash: Pose, idle: Pose, stretch: Pose }}
 */
export const POSES = { squash: stand(5), idle: stand(6), stretch: stand(7) };

/**
 * The pose that goes with the squash of a frame: `sy` is the vertical scale of the hop. While he wears
 * a letter on his face (`plated`) the plate needs the rows of the idle pose, so he never takes the squash.
 * @param {number} sy
 * @param {boolean} [plated]
 * @returns {Pose}
 */
export function poseFor(sy, plated = false) {
  if (sy > 1.07) return POSES.stretch;
  return sy < 0.93 && !plated ? POSES.squash : POSES.idle;
}

/**
 * The cells of an accessory in a pose, in body coordinates: where its art lands when it is pinned to its
 * anchor. A held thing sits one row higher when the arm is `raised`.
 * @param {import('./accessories.js').Accessory | null} acc
 * @param {Pose} pose
 * @param {boolean} [raised]
 * @returns {{ c: number, r: number, k: string, role: string }[]}
 */
export function wearCells(acc, pose, raised = false) {
  if (!acc) return [];
  const a = ANCHORS[acc.at];
  const h = acc.art.length, w = acc.art[0].length;
  const pin = { 'bottom-centre': [(w - 1) >> 1, h - 1], centre: [(w - 1) >> 1, h >> 1], 'top-centre': [(w - 1) >> 1, 0], 'bottom-left': [0, h - 1] }[a.pin];
  const row = (a.row === 'rim' ? pose.rim : a.row === 'arm' ? pose.arm - (raised ? 1 : 0) : a.row) - pin[1];
  const col = a.col + (acc.dx ?? 0) - pin[0];
  const out = [];
  acc.art.forEach((line, j) => [...line].forEach((k, i) => {
    if (k !== ' ') out.push({ c: col + i, r: row + j, k, role: acc.colors[k] ?? 'ink' });
  }));
  return out;
}
