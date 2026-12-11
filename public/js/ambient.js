// ── ambient ── the engine of the scene behind the page ───────────────────────────
// One canvas fixed behind the whole page (every page, every size) shows a scene made of glyph cells. This
// file is the engine: it owns the canvas and the renderer (WebGL in ambient-field.js, Canvas 2D in
// ambient-field-2d.js), the sizing and the resolution (the cell grid keeps the pitch of the logo's tiles,
// four cells to a square, is anchored at the top left, and steps down when frames run slow), the clock
// (60 fps for a scene with depth layers, which drifts all the time, and for a scene that reacts, 30 fps for
// another at rest; 30 fps on battery that is not charging or with data saving, and a step down to 30 and 20
// when a frame costs more than its budget; nothing while the page is hidden), the mask that keeps
// every cell clear of what a person reads or uses (the logo, the controls, the dateline, headings and
// text, the board, the clues, the dock, the archive and the About column; it is soft at the edges,
// computed again when the layout changes, in the scroll handler and when a menu opens, and its soft edge
// is fixed to each box, so it moves with the content and does not change shape while the page
// scrolls), the colours
// (the page's glyph ink and the four accents of the day, read live, with light and dark themes) and a
// capped glyph-particle system. A scene (scenes/) says what to show: it fills a layer of cells each frame,
// may spawn particles and react to the game.
//
// Two kinds of scene. A band scene (the default) sees only the header band and the soft edge below it and
// draws exactly as it always did. A scene with `fullPage: true` sees the whole viewport, a small layout
// contract (`page`, `ground`, `margins`, `content`, `spans`) and may keep its still parts in a static
// layer that the engine caches. A full-page scene may instead be made of depth layers (`layers`, see
// scenes/depth.js): each is painted once into a wide strip that wraps, and the renderers lay the strips
// under the scene's own cells, back to front, each drifting sideways at its own speed. The engine owns how
// loud the page is. By depth: full presence in the band,
// less beside and below the content, a soft vignette toward it. By contrast: below the band no glyph may
// stand out from the page by more than one ceiling, whatever its ink, accent, crest or glyph (the calm
// level, which relaxes toward the page's edges and the regions a scene lifts). A solve (and a finished
// entry, less) lifts the whole page to full presence for a moment and lifts the calm level with it.
//
// The scene follows `data-palette` on the root and switches live with a short fade; when the root has
// `data-crossfade="<ms>"`, the old scene instead fades out over that long while the new one fades in
// (the About page's seasons). Under reduced motion
// it draws one static frame and nothing drifts. The renderer is WebGL when the browser has it and Canvas 2D
// when it has not (or when the page URL says `?renderer=2d`, or a lost WebGL context does not come back
// within a second); `data-scene` on the root says which: `webgl`, `2d` or `off` (no canvas at all, or the
// scene switched off). The preference `scene` (`on` or `off`) and the event `cam:scene` on `document`
// (`detail.on`) switch the scene at once, through a fade of 300 ms; off, nothing is drawn and no scene
// module is loaded. `?t=<seconds>` starts the scene clock there. The canvas fires a
// `frame` event after each draw, so that another canvas can copy the pixels while they are still in the
// buffer (the About page).
import { PALETTE, reduced, cssVar } from './ascii.js';
import { createRenderer, glyphWeights, GLYPHS, LETTER_BASE, BLANK } from './ambient-field.js';
import { createRenderer2d } from './ambient-field-2d.js';
import { store } from './store.js';
import { makeDepth, bake, showLive, wipeStrip, EASE, UNEASE, DRIFT, MAX_LAYERS } from './scenes/depth.js';

/**
 * The cells of one frame, which a scene fills. The engine clears it before every `paint` (or copies the
 * static layer into it): heights 0, palette coordinate 0.5, no glyphs.
 * @typedef {object} Layer
 * @property {number} cols
 * @property {number} rows
 * @property {Float32Array} amp the height of each cell, 0 to 1; it picks the ramp glyph (· ∘ ╌ ┼ ◆) and the light
 * @property {Float32Array} hue the palette coordinate, 0 to 1: the accent of the cell. Flat bands with narrow joins at .4, .6 and .8: up to .4 the first accent (centre .2), to .6 the second (centre .5, the default), to .8 the third (centre .7), then the fourth (centre .9). `ctx.hues` holds the four centres
 * @property {Uint8Array} glyph a glyph slot that replaces the ramp glyph: 0 keeps the ramp, `ctx.glyph(ch)` a glyph, `ctx.letter(ch)` a letter, `ctx.BLANK` nothing
 * @property {Float32Array} ink alpha of an explicit glyph in the fog ink (the page's glyph colour), 0 to 1; the engine eases it, so .3 shows as .63 and .5 as .86
 * @property {Float32Array} tint how far the glyph goes from the fog ink to the full accent of its `hue`, 0 to 1 (1 is the plain accent, as the palette defines it for the theme); the engine eases it like ink, so .3 shows as .63 and .5 as .86; it also lights a ramp glyph and has no crest colour in it
 * @property {Float32Array} hot alpha of the crest colour and its glow, 0 to 1: white-hot in dark, a deep (darker, same hue) version of the cell's accent in light. It is the only channel that makes the crest, for ramp and explicit glyphs alike
 * @property {(c: number, r: number, glyph: number, ink: number, tint?: number, hot?: number) => void} put set one cell's explicit glyph
 */

/**
 * What a scene may read: one object, updated by the engine before each call.
 *
 * The layout for a full-page scene (`fullPage: true`) is `page`, `ground`, `margins`, `content`, `spans`
 * and `layout`. A band scene sees the band only: its `rows` and `height` end at the soft lower edge, its
 * `page` ends there, `ground` is `bottom`, `margins` and `content` are empty.
 * @typedef {object} SceneCtx
 * @property {number} cols the cell grid
 * @property {number} rows the rows of the layer the scene fills: the whole viewport for a full-page scene, the band and its soft edge for a band scene
 * @property {number} square cells to a lattice square on a side (4): the lattice lines are the columns and rows that are multiples of it
 * @property {number} cell one cell in css px
 * @property {number} width the canvas in css px
 * @property {number} height the canvas in css px: the viewport for a full-page scene, the band and its soft edge for a band scene
 * @property {number} band the header's height in css px
 * @property {number[]} lines css px of the first lattice line, x then y (they can be negative)
 * @property {number} top the first row that lies wholly inside the canvas (the rows above it are cut off by the lattice offset, `lines[1]` is negative)
 * @property {number} bottom the last row that lies wholly inside the band
 * @property {number} fade the first row where the band's lower edge may thin cells (a band scene); a full-page scene has no edge there, its page calms by depth instead
 * @property {Rect[]} free the largest rectangles of the band's rows `top` to `bottom` that no content covers (cells with `open` above .6), biggest first, at most three and not overlapping. The array and its rectangles are stable: they stay the same objects, so `ctx.free[0]` can be compared by identity, until the grid of cells changes (a resize) or content moves onto one of them by more than a cell (the toolbar appearing after the page loads); then they change once. Content that leaves (the pause button hiding on a solve), a change of a cell or two at an edge, the result card and the toast never change them. On a phone the biggest is the free left part, on a desktop the long strip under the controls, so a centrepiece placed in `free[0]` is seen on both. Empty only when the band is covered
 * @property {Rect} page the first and last row and column of the whole viewport that lie wholly inside the canvas (`r0` is `top`)
 * @property {number} ground a suggested ground line near the bottom of the viewport: a row, above the phone's dock where there is one, with room under it for a foreground
 * @property {{left: Rect, right: Rect}} margins the free columns left and right of the content over the rows from the first row clear of the header's controls to the last row above the dock: `left` runs from column 0, `right` ends at the last column; a margin with `c1 < c0` is empty (a phone has none)
 * @property {Rect[]} content the bounding rectangles of the masked content below the header (the board and clues, the dock, the text column, the months), nearby boxes merged, biggest first, at most eight, clipped to the viewport; the cells in them are cleared with `open` 0
 * @property {{at: Int32Array, c: Int32Array}} spans the runs of live cells (not hidden by content, and visible) in each row: row `r` has the runs `k` from `at[r]` to `at[r + 1] - 1`, each from column `c[2k]` to `c[2k + 1]`, both included. A full-page scene loops over these, not over all cells
 * @property {number} layout counts layout changes (the grid, the content, the margins, the ground); compare it with the value you saw to lay out again. It does not change while the page scrolls, only when the scrolling stops
 * @property {number[]} hues the palette coordinate that addresses each of the four accents exactly: [.2, .5, .7, .9]
 * @property {(c: number, r: number) => number} open how free a cell is: 0 over content, rising smoothly to 1 over the feather around it (about 36 px around content, 14 px around the header's controls, less on a phone; its edge wobbles). It is the smooth field, not the dithered cover: the engine thins the cells of the feather itself
 * @property {number} time scene seconds; they slow to near stillness while the game is paused, and never while the puzzle is solved
 * @property {number} dt seconds since the last frame (0 for a static frame); it is 4% of the real frame time while the page is paused, and the full frame time once the puzzle is solved, so a `solve` flourish is never slowed
 * @property {number} calm 0 to 1, how paused the page is (the engine already dims and slows; a solve clears it)
 * @property {number} solved 0 to 1, how solved the puzzle is (the engine already enriches the light)
 * @property {number} surge 0 to 1, how far the engine has lifted the page toward full presence for a reaction (a solve to 1 for about 2.5 s, a finished entry to .55); the engine applies it, so a scene only reads it
 * @property {boolean} dark the page is in its dark theme
 * @property {boolean} still this frame is the static one (reduced motion): show no motion and no particles
 * @property {string} palette the id of the palette of the day
 * @property {(ch: string) => number} glyph the slot of a character of the atlas (GLYPHS in ambient-field.js), 0 when it has none
 * @property {(ch: string) => number} letter the slot of a letter A to Z, drawn over the 3 x 3 cells inside a lattice square
 * @property {number} BLANK the slot of an empty cell
 * @property {(x: number, y: number) => number[]} toCell the [column, row] under a point in canvas css px
 * @property {(p: {x: number, y: number}) => void} emit add a particle, for a reaction: it is not held to the quality-scaled cap of `Particles.max` (that governs only the steady `rate`), only to a hard ceiling of 320 alive at once
 */

/**
 * A rectangle of cells, both ends included.
 * @typedef {object} Rect
 * @property {number} c0 first column
 * @property {number} c1 last column
 * @property {number} r0 first row
 * @property {number} r1 last row
 */

/**
 * Glyph sprites with simple physics. The engine spawns `rate` a second up to `max` (less when frames
 * run slow), calls `step` each frame and draws the sprite in the cell under (x, y), when that cell is live.
 * @typedef {object} Particles
 * @property {number} max most alive at once
 * @property {number} rate spawned a second; 0 for only `ctx.emit`
 * @property {(ctx: SceneCtx) => {x: number, y: number}} spawn a new particle: a position in canvas css px plus any state
 * @property {(p: object, dt: number, ctx: SceneCtx) => boolean} step move it; false when it is gone
 * @property {(p: object, ctx: SceneCtx) => [string, number, number?, number?, number?]} sprite its [character, ink, tint, hot, hue]: the hue (a palette coordinate, see `Layer.hue`) colours only the cell under the particle, so confetti, sparks and petals can each have an accent of their own
 */

/**
 * A region of the page that a scene moves toward another presence than the calm page has: up, for example
 * for a strip of foreground along the bottom, or down for a region that should be fainter still. The edge
 * is feathered over three cells. A region that is lifted up also relaxes the calm level (see the header).
 * @typedef {object} Lift
 * @property {number} [c0] first column (default 0)
 * @property {number} [c1] last column (default the last)
 * @property {number} r0 first row
 * @property {number} r1 last row
 * @property {number} to the presence to reach, 0 to 1; the engine holds it between .1 and .85
 */

/**
 * A scene: declarative parts plus small functions the engine calls. Only `id` and `paint` are required.
 * @typedef {object} Scene
 * @property {string} id
 * @property {boolean} [fullPage] the scene fills the whole viewport: its layer, `ctx.rows` and `ctx.height` cover the page, and the layout of `SceneCtx` is meant for it. Without it the scene draws the band and its soft lower edge only, as a scene always did
 * @property {import('./scenes/depth.js').LayerSpec[]} [layers] 4 to 6 depth layers, back to front, of a full-page scene (see scenes/depth.js and docs/scenes.md): each is painted once into a wide strip that wraps and drifts sideways at its own speed; `paint`, `particles` and the rest then draw only what lives on the screen itself
 * @property {(ctx: SceneCtx) => void} [init] the layout changed (a resize, a step of quality, content that moves into the band): allocate state sized to it. It does not run when the page re-lays out below the band or around it without the cells, the band or the canvas changing, and the live particles survive it unless the grid size changed
 * @property {(date: string, ctx: SceneCtx) => void} [date] the date being shown, 'YYYY-MM-DD'
 * @property {(layer: Layer, ctx: SceneCtx) => void} [paintStatic] full-page scenes only: paint what does not move into a layer that the engine keeps. It runs again when `ctx.layout`, `ctx.dark` or the date changes, when the puzzle loads or is solved, each time `ctx.solved` has moved by a quarter, and every `staticEvery` seconds, and `paint` then starts from a copy of it. `ctx.solved` is current inside it. It reads no other reaction state, and `ctx.time` only for what changes over minutes
 * @property {number} [staticEvery] seconds after which the static layer is painted again (a slow tick); without it, only a change of layout, theme or date repaints it
 * @property {(layer: Layer, ctx: SceneCtx) => void} paint fill the layer for this frame: the surface (amp, hue), structures and sprites (put); with `paintStatic` only the parts that move
 * @property {(layer: Layer, ctx: SceneCtx) => void} [still] the static frame; without it `paint` runs with `ctx.still` set
 * @property {(ctx: SceneCtx) => Lift[]} [lift] full-page scenes only: the regions that show stronger than the calm page, asked again when the layout changes
 * @property {(ctx: SceneCtx) => {angle: number, strength?: number, relief?: number}} [light] the wandering light: its direction on the screen in radians, its strength (default .55) and how steep slopes read (default 35)
 * @property {Particles} [particles]
 * @property {(kind: string, detail: object, ctx: SceneCtx) => void} [react] a game event, to answer as a modulation. Kinds: load, type (detail.x is the canvas px of the typed column, detail.letter the letter the player typed, 'A' to 'Z': the player's own keystroke, never an answer), word (detail.dir is 'A' or 'D'), check, reveal, pause, resume, solve, critter (detail.phase is 'enter' or 'leave'; detail.x and detail.y are canvas px)
 * @property {() => boolean} [busy] true while a reaction animates, so the engine draws at up to 60 fps
 */

let registry = null; // the scene modules, loaded when the first scene is wanted: a page whose scene is off never loads them
const loadScenes = () => (registry ||= import('./scenes/index.js'));

const SQUARE = 4;
// what the scene keeps clear of: the header's tiles and controls, the boards, lists and docks, and the text below
const CLEAR_BOXES = '.logo > b:not(.k), .nav .icon, .toolbar .timer, .toolbar button, .toolbar .days, .stats, .lost-links, .policy, .boardwrap, .clues, .cluebar, .kbd, .months, .archive-key, .ab-text, .ab-stage';
const CLEAR_TEXT = '.dateline, main :is(h1, h2, h3, p, li):not(.clues *)';
const CLEAR_PAD = 4; // px around an element where cells are gone (over half a cell)
// the feather: past the clear pad the cells dissolve back in over this many px (desktop, phone), by an ordered dither with alpha and size rising together; around the header's controls it is narrower, so the band keeps its scene between them
const FEATHER = [36, 20], BAND_FEATHER = [14, 10], FEATHER_JITTER = 0.35, NOISE_PX = 24; // a contour wobbles by up to FEATHER_JITTER of its width, in a noise of about NOISE_PX
const DITHER_GAIN = 1, ALPHA_MIN = 0.3, SIZE_MIN = 0.5; // a cell stays while the dither threshold is under GAIN x its openness; its alpha and its ramp height start at these shares
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16); // 4x4 ordered-dither thresholds, as in ascii.js
const MERGE_GAP = 24; // px between two boxes of content that make them one rectangle of `ctx.content`
const FREE_OPEN = 0.6; // a cell this open counts as free room
const FREE_SLACK = 1; // cells at the edge of a free rectangle that content may take without the rectangle changing
const KEEP_OUT = '.modal, .toast'; // overlays that never count as content: they are opaque and sit above the page
const MAX_FREE = 3, MAX_CONTENT = 8; // rectangles in `ctx.free` and `ctx.content`
const HARD_CAP = 320; // particles alive at once, whatever the quality
const SCALES = [1, 0.75, 0.55]; // resolution steps, from full down
const PARTICLE_SHARE = [1, 0.6, 0.35]; // the share of a scene's particle cap at each step
const FADE_MS = 400, SWAP_MS = 250, POWER_MS = 300; // the fade in, the swap of one scene for another, and the switch of the whole scene on or off
// the frame rate: the shortest gap (ms) between two frames at each step, 60, 30 and 20 fps. A scene with depth layers drifts all the time, so it draws at the
// step's rate; another scene draws at 30 fps at rest and at the step's rate while it reacts. A device on battery that is not charging, or one that asks to save data,
// starts at step 1; a step down follows when the mean cost of a frame stays over its budget (ms, WebGL and Canvas 2D) for two windows of COST_FRAMES frames, and a step
// back up when it stays under half of it for four
const RATE_GAP = [14, 30, 48], REST_GAP = 30, COST_BUDGET = [2, 4], COST_FRAMES = 60, COST_OVER = 1.25, COST_SPARE = 0.5, COST_DOWN = 2, COST_UP = 4;
const LOST_MS = 1000; // a lost WebGL context that has not come back after this long is given up
const SCROLL_MS = 150; // quiet time after the last scroll before the layout counts as changed
const LIVE = 0.03; // a cell this covered counts as live
// the page calms by depth: full presence in the band, PAGE_BASE beside and below the content, and a vignette toward it
const PAGE_BASE = 0.6, VIGNETTE_MIN = 0.78, VIGNETTE_PX = 72, BAND_BLEND_PX = 110; // the vignette starts inside the feather and ends VIGNETTE_PX past it
const LIFT_CAP = 0.85, LIFT_FLOOR = 0.1, LIFT_FEATHER = 3; // the most and the least presence a scene may ask for a region, and the cells of its soft edge
// the calm level: below the band no glyph stands out from the page by more than a ceiling on the ratio of contrast of its solid pixels
// (light, dark). A cell under the ceiling is left as the scene drew it; one over it is lowered to it, and its accent, crest and light
// are thinned by the share that it was over. Heavy glyphs are held lower (the ceiling goes with the glyph's inked share above
// GLYPH_REF, to the power of GLYPH_POWER); the level eases off by CALM_EDGE toward the page's edges over CALM_EDGE_PX, and by
// LIFT_RELAX where a scene lifts a region up
const CALM_RATIO = [3.3, 10], CALM_TINT = 0.4, CALM_HOT = 0.5, CALM_LIGHT = 0.3, GLYPH_REF = 0.3, GLYPH_POWER = 0.35, LETTER_WEIGHT = 0.4;
const CALM_EDGE = 0.4, CALM_EDGE_PX = 240, LIFT_RELAX = 0.75, CALM_MIN = 0.02;
const STEPS_SOLVED = 4; // the static layer is painted again each time `ctx.solved` moves by 1 / STEPS_SOLVED
const SURGE_SOLVE = [1, 2.5], SURGE_WORD = [0.55, 0.5]; // the lift of a reaction: strength, and seconds held before it falls over one more second
const SLOTS = new Map([...GLYPHS].map((ch, i) => [ch, i + 1]));

const HUES = [0.2, 0.5, 0.7, 0.9];
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = (c) => 0.2126 * linear(c[0]) + 0.7152 * linear(c[1]) + 0.0722 * linear(c[2]);
const level = (a) => (a < 0.05 ? 0 : a < 0.14 ? 1 : a < 0.28 ? 2 : a < 0.46 ? 3 : a < 0.65 ? 4 : 5); // the ramp level of a height, as in the shader
const rgbCache = new Map();
let probe;
// any CSS colour as [r, g, b] in 0 to 1
function toRgb(css) {
  let v = rgbCache.get(css);
  if (v) return v;
  probe ||= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  probe.canvas.width = probe.canvas.height = 1;
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = '#808080';
  probe.fillStyle = css;
  probe.fillRect(0, 0, 1, 1);
  const px = probe.getImageData(0, 0, 1, 1).data;
  v = [px[0] / 255, px[1] / 255, px[2] / 255];
  rgbCache.set(css, v);
  return v;
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const byte = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));
const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
const hash = (i) => { let x = Math.imul(i + 1, 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return (x >>> 0) / 4294967296; };

// smooth value noise at (x, y) px, from -1 to 1, two octaves
function noise(x, y) {
  const octave = (size, seed) => {
    const u = x / size, v = y / size, ix = Math.floor(u), iy = Math.floor(v), fx = u - ix, fy = v - iy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const at = (a, b) => hash(Math.imul(ix + a, 73856093) ^ Math.imul(iy + b, 19349663) ^ seed);
    return (at(0, 0) * (1 - sx) + at(1, 0) * sx) * (1 - sy) + (at(0, 1) * (1 - sx) + at(1, 1) * sx) * sy;
  };
  return (octave(NOISE_PX, 11) * 0.7 + octave(NOISE_PX / 2.3, 29) * 0.3) * 2 - 1;
}

// the largest rectangle of set cells within rows r0 to r1 (a histogram sweep), or null
function largestRect(ok, cols, r0, r1) {
  const height = new Int16Array(cols);
  let best = null, area = 0;
  for (let r = r0; r <= r1; r++) {
    const stack = [];
    for (let c = 0; c <= cols; c++) {
      if (c < cols) height[c] = ok[r * cols + c] ? height[c] + 1 : 0;
      const h = c < cols ? height[c] : 0;
      let from = c;
      while (stack.length && stack[stack.length - 1].h >= h) {
        const top = stack.pop();
        if (top.h * (c - top.from) > area) { area = top.h * (c - top.from); best = { c0: top.from, c1: c - 1, r0: r - top.h + 1, r1: r }; }
        from = top.from;
      }
      stack.push({ from, h });
    }
  }
  return best;
}

// boxes [x0, y0, x1, y1] merged while two lie within `gap` of each other; the union of every group
function mergeBoxes(boxes, gap) {
  const out = boxes.map((b) => b.slice());
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < out.length && !again; i++) {
      for (let j = i + 1; j < out.length && !again; j++) {
        const a = out[i], b = out[j];
        if (a[0] > b[2] + gap || b[0] > a[2] + gap || a[1] > b[3] + gap || b[1] > a[3] + gap) continue;
        a[0] = Math.min(a[0], b[0]); a[1] = Math.min(a[1], b[1]); a[2] = Math.max(a[2], b[2]); a[3] = Math.max(a[3], b[3]);
        out.splice(j, 1);
        again = true;
      }
    }
  }
  return out;
}

function makeLayer(cols, rows) {
  const n = cols * rows;
  return {
    cols, rows, amp: new Float32Array(n), hue: new Float32Array(n), glyph: new Uint8Array(n),
    ink: new Float32Array(n), tint: new Float32Array(n), hot: new Float32Array(n),
    put(c, r, glyph, ink, tint = 0, hot = 0) {
      if (c < 0 || r < 0 || c >= cols || r >= rows) return;
      const i = r * cols + c;
      this.glyph[i] = glyph; this.ink[i] = ink; this.tint[i] = tint; this.hot[i] = hot;
    },
  };
}

// a layer back to its empty state: heights 0, palette coordinate .5, no glyphs
function wipe(layer) {
  layer.amp.fill(0); layer.hue.fill(0.5); layer.glyph.fill(0); layer.ink.fill(0); layer.tint.fill(0); layer.hot.fill(0);
}

function makeCanvas() {
  const c = document.createElement('canvas');
  c.className = 'ascii-ambient';
  c.setAttribute('aria-hidden', 'true');
  return c;
}

let inject = null; // the running engine's way to tell its scene of a game event; null before it starts and under reduced motion

/**
 * Tell the scene a game event as if the game had sent it, without a `cam:*` event on the window: so the
 * easter-egg brain and the rest of the page do not hear it. It answers like the event does: `solve` also
 * brings on the solved state, `pause` and `resume` the calm one, `load` clears both. For a preview or
 * debugging tool. The engine does nothing under reduced motion or when the page has no canvas.
 * @param {'load' | 'type' | 'word' | 'check' | 'reveal' | 'pause' | 'resume' | 'solve'} kind
 * @param {{ x?: number, col?: number, letter?: string, dir?: string }} [detail] for `type`, `x` is the canvas px of the column, or `col` the board column; `letter` the typed letter
 */
export function sceneReact(kind, detail = {}) {
  inject?.(kind, detail);
}

/**
 * Show the scene of the day behind the whole page, drawn with WebGL, or with Canvas 2D where WebGL is
 * missing (the URL parameter `renderer=2d` forces that). The root's `data-scene` is `webgl`, `2d` or, with
 * no canvas at all, `off`, and then nothing is shown. The canvas is fixed to the viewport and does not
 * take pointer events.
 * @param {HTMLElement | null} host the header (`.bar`): the canvas is prepended to it, its height is the band, and its padding places the lattice
 */
export function ambient(host) {
  if (!host) return;
  const root = document.documentElement;
  let c = makeCanvas(), renderer = new URLSearchParams(location.search).get('renderer') === '2d' ? null : createRenderer(c);
  if (renderer) root.dataset.scene = 'webgl';
  else {
    // a canvas that WebGL has touched cannot give a 2D context, so Canvas 2D starts on a new one
    c = makeCanvas();
    renderer = createRenderer2d(c);
    root.dataset.scene = renderer ? '2d' : 'off';
  }
  if (!renderer) return;
  host.prepend(c);
  const kind = root.dataset.scene;
  let enabled = store.get('scene', 'on') !== 'off', booted = false, power = enabled ? 1 : 0, powerGoal = power, wake = () => {};
  if (!enabled) { root.dataset.scene = 'off'; c.style.display = 'none'; }
  const still = reduced();
  const frameEvent = new Event('frame');
  const now0 = new Date();
  let date = `${now0.getFullYear()}-${String(now0.getMonth() + 1).padStart(2, '0')}-${String(now0.getDate()).padStart(2, '0')}`;

  const clock0 = Math.max(0, parseFloat(new URLSearchParams(location.search).get('t')) || 0); // `?t=<seconds>`: start the scene clock there
  /** @type {SceneCtx} */
  const ctx = {
    cols: 0, rows: 0, square: SQUARE, cell: 7, width: 0, height: 0, band: 0, lines: [0, 0], top: 0, bottom: 0, fade: 0, free: [], hues: HUES,
    page: { c0: 0, c1: 0, r0: 0, r1: 0 }, ground: 0, margins: { left: { c0: 0, c1: -1, r0: 0, r1: 0 }, right: { c0: 0, c1: -1, r0: 0, r1: 0 } },
    content: [], spans: { at: new Int32Array(1), c: new Int32Array(0) }, layout: 0,
    open: () => 1, time: clock0, dt: 0, calm: 0, solved: 0, surge: 0, dark: false, still, palette: '', BLANK,
    glyph: (ch) => SLOTS.get(ch) ?? 0,
    letter: (ch) => LETTER_BASE + ch.toUpperCase().charCodeAt(0) - 65,
    toCell: (x, y) => [Math.floor((x * dpr - origin[0]) / cellD), Math.floor((y * dpr - origin[1]) / cellD)],
    emit: (p) => { if (particles.length < HARD_CAP) particles.push(p); },
  };
  let W = 0, H = 0, band = 0, drop = 0, cols = 0, rows = 0, bandRows = 0, cellD = 7, dpr = 1, origin = [0, 0];
  let feather = FEATHER[0], bandFeather = BAND_FEATHER[0], letterGain = 1;
  let quality = 0, clear = new Float32Array(0), seen = '', gridKey = '', latticeKey = '', cellsKey = '', published = '', colors = null, boardCols = 5;
  let guard = null, calmGain = null, full = null, edge = null, stat = null, data0 = null, data1 = null, mask = null, room = null, phase = null, scaleUp = null, near = null, press = null, cover = null, coverFull = null, coverEdge = null, spanBuf = null;
  let geo = null, layer = null, scene = null, sceneFor = null, pending = null, fade = 0, fadeGoal = 1;
  let staticScene = null, staticLayout = -1, staticDark = false, staticAt = 0, staticSolved = 0;
  let stack = null, rowPress = null, rowGuard = null, calmSig = ''; // a layered scene's depth layers, and the presence and calm level of each row
  const held = { tint: 0, hot: 0, facing: 0 }; // what `quieten` leaves of a cell's accent, crest and light
  let particles = [], spawnDebt = 0, calmGoal = 0, solvedGoal = 0, surge = 0, surgeHold = 0;
  let scrolling = false, scrollTimer = 0;
  // the cross-fade of the About page's seasons: the old scene's last picture (`shot`, drawn with nothing kept clear) shows in `ghost`, cleared
  // again wherever the live scene is clear, and fades out over `ghostMs` while the new scene fades in over the same time
  let crossMs = 0, swapIn = FADE_MS, ghost = null, shot = null, veilCells = null, ghostLeft = 0, ghostMs = 0;
  const cap = () => Math.ceil((scene?.particles?.max ?? 0) * PARTICLE_SHARE[quality]);

  // ── what the scene keeps clear of: boxes [x0, y0, x1, y1, kind] in canvas px, kind 0 the header's, 1 content, 2 the dock ──
  const collect = () => {
    const o = c.getBoundingClientRect(), list = [];
    const add = (r, el) => {
      const x0 = r.left - o.left - CLEAR_PAD, y0 = r.top - o.top - CLEAR_PAD, x1 = r.right - o.left + CLEAR_PAD, y1 = r.bottom - o.top + CLEAR_PAD;
      if (r.width < 1 || r.height < 1 || x1 < -feather || y1 < -feather || x0 > o.width + feather || y0 > o.height + feather) return;
      list.push(x0, y0, x1, y1, el.closest('.bar') ? 0 : el.matches('.kbd') ? 2 : 1);
    };
    document.querySelectorAll(CLEAR_BOXES).forEach((el) => { if (!el.closest(KEEP_OUT)) add(el.getBoundingClientRect(), el); });
    const range = document.createRange();
    document.querySelectorAll(CLEAR_TEXT).forEach((el) => {
      const box = el.getBoundingClientRect();
      if (el.closest(KEEP_OUT) || box.width < 2 || box.height < 2) return; // a clipped (screen-reader only) line has a text range as wide as its text and no box
      range.selectNodeContents(el);
      add(range.getBoundingClientRect(), el);
    });
    clear = Float32Array.from(list);
    return clear.map(Math.round).join();
  };

  // ── size, resolution and lattice: the lattice has the pitch of the logo's tiles, with its lines in the gaps between them ──
  // true when the grid of cells is new
  const measure = () => {
    const r = c.getBoundingClientRect(), hr = host.getBoundingClientRect(), cs = getComputedStyle(host);
    feather = FEATHER[+(innerWidth < 700)]; bandFeather = BAND_FEATHER[+(innerWidth < 700)];
    W = r.width; H = r.height; band = hr.height; drop = parseFloat(cssVar('--bar-drop')) || 0;
    const pitch = parseFloat(cssVar('--t')) + parseFloat(cssVar('--g')) || 28;
    const raw = Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.5 : 2) * SCALES[quality];
    cellD = Math.max(4, Math.round((pitch * raw) / SQUARE));
    dpr = (cellD * SQUARE) / pitch; // exact: a square is a whole number of device px
    if (c.width !== Math.round(W * dpr)) c.width = Math.round(W * dpr);
    if (c.height !== Math.round(H * dpr)) c.height = Math.round(H * dpr);
    const shift = (line) => { const o = line * dpr - cellD / 2, span = SQUARE * cellD; return Math.round(o - span * Math.ceil(o / span)); };
    origin = [shift((parseFloat(cs.paddingLeft) || 0) - 1), shift((parseFloat(cs.paddingTop) || 0) - 1)];
    cols = Math.ceil((c.width - origin[0]) / cellD); rows = Math.ceil((c.height - origin[1]) / cellD);
    bandRows = Math.min(rows, Math.ceil((Math.round((band + drop) * dpr) - origin[1]) / cellD));
    const grid = [cols, rows, cellD, W, H, band, drop].join(), lattice = `${grid},${origin}`;
    const regrid = grid !== gridKey, shifted = lattice !== latticeKey;
    if (cols !== full?.cols || rows !== full?.rows) particles = [];
    if (regrid) {
      full = makeLayer(cols, rows); edge = makeLayer(cols, bandRows); stat = null; staticScene = null;
      rowPress = new Float32Array(rows); rowGuard = new Float32Array(rows);
      data0 = new Uint8Array(cols * rows * 4); data1 = new Uint8Array(cols * rows * 4);
      guard = new Float32Array(cols * rows); mask = new Float32Array(cols * rows); room = new Float32Array(cols * rows); phase = new Uint8Array(cols * rows); scaleUp = new Float32Array(cols * rows); near = new Float32Array(cols * rows); press = new Float32Array(cols * rows);
      coverFull = new Float32Array(cols * rows); coverEdge = new Float32Array(cols * bandRows);
      spanBuf = new Int32Array(rows * (cols + 1));
    }
    if (shifted) {
      stack = null;
      const look = { cols, rows, cell: cellD, origin, mono: cssVar('--mono') || 'monospace' };
      renderer.layout(look);
      const share = (v) => Math.max(1, v / GLYPH_REF) ** GLYPH_POWER;
      calmGain = Float32Array.from(glyphWeights(look), share);
      letterGain = share(LETTER_WEIGHT);
    }
    gridKey = grid; latticeKey = lattice;
    return regrid;
  };

  // px of a cell's centre
  const xOfCol = (col) => (origin[0] + (col + 0.5) * cellD) / dpr;
  const yOfRow = (row) => (origin[1] + (row + 0.5) * cellD) / dpr;
  // the cells whose centres lie in a box of canvas px, as a Rect clipped to the grid
  const cellsOf = (b) => ({
    c0: Math.max(0, Math.ceil((b[0] * dpr - origin[0]) / cellD - 0.5)), c1: Math.min(cols - 1, Math.floor((b[2] * dpr - origin[0]) / cellD - 0.5)),
    r0: Math.max(0, Math.ceil((b[1] * dpr - origin[1]) / cellD - 0.5)), r1: Math.min(rows - 1, Math.floor((b[3] * dpr - origin[1]) / cellD - 0.5)),
  });

  // ── layout: the mask of the content, the band, the free room, and the page's contract for a scene ──
  const layoutPage = () => {
    seen = collect();
    // per cell: how open it is (0 on a cleared box, rising smoothly over the feather, whose width wobbles with the noise), and how far content is (for the vignette)
    room.fill(1); near.fill(feather + VIGNETTE_PX);
    const xs = Float32Array.from({ length: cols }, (_, q) => xOfCol(q)), h = cellD / dpr;
    for (let k = 0; k < clear.length; k += 5) {
      // a box is moved onto the lattice (by half a cell at most) and grown by half a cell at its top and bottom, so it still holds its element, and its
      // soft edge (the wobble of the contour and the dither that thins it) is reckoned from its own top row: while the page scrolls the edge moves
      // with the box, a whole cell at a time, and keeps its shape. The wobble of a box also takes its size, so two boxes do not share one contour
      const u = (clear[k + 1] * dpr - origin[1]) / cellD, anchor = Math.round(u), shift = (anchor - u) * h;
      const x0 = clear[k], y0 = clear[k + 1] + shift - h / 2, x1 = clear[k + 2], y1 = clear[k + 3] + shift + h / 2, content = clear[k + 4] > 0, width = content ? feather : bandFeather;
      const reach = content ? feather + VIGNETTE_PX : width * (1 + FEATHER_JITTER), seed = (Math.round(x1 - x0) * 7 + Math.round(y1 - y0) * 13) % 997, most = width * (1 + FEATHER_JITTER);
      const c0 = Math.max(0, Math.floor(((x0 - reach) * dpr - origin[0]) / cellD)), c1 = Math.min(cols - 1, Math.ceil(((x1 + reach) * dpr - origin[0]) / cellD));
      const r0 = Math.max(0, Math.floor(((y0 - reach) * dpr - origin[1]) / cellD)), r1 = Math.min(rows - 1, Math.ceil(((y1 + reach) * dpr - origin[1]) / cellD));
      for (let r = r0; r <= r1; r++) {
        const y = yOfRow(r), dy = Math.max(y0 - y, 0, y - y1), rel = r - anchor;
        for (let q = c0; q <= c1; q++) {
          const x = xs[q], dx = Math.max(x0 - x, 0, x - x1), d = Math.sqrt(dx * dx + dy * dy), i = r * cols + q;
          if (content && d < near[i]) near[i] = d;
          if (d >= most || room[i] === 0) continue;
          const open = d <= 0 ? 0 : smooth(0, 1, d / (width * (1 + FEATHER_JITTER * noise(x + seed, rel * h))));
          if (open < room[i]) { room[i] = open; phase[i] = rel & 3; }
        }
      }
    }
    // the cover: where a cell is not wholly open, an ordered dither thins the cells, and those that stay are fainter and lower
    for (let r = 0, i = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++, i++) {
        const open = room[i];
        if (open >= 1) { mask[i] = scaleUp[i] = 1; continue; }
        const stays = open > 0 && open * DITHER_GAIN > bayer(q, phase[i]);
        mask[i] = stays ? ALPHA_MIN + (1 - ALPHA_MIN) * open : 0;
        scaleUp[i] = SIZE_MIN + (1 - SIZE_MIN) * open;
      }
    }
    // while the page scrolls only the mask follows: the free rectangles and the margins wait for it to stop
    if (!scrolling || !geo) {
      // the rows that lie wholly in the band, and the biggest stretches of them that nothing covers
      const lower = (band * dpr - origin[1]) / cellD, top = Math.ceil(-origin[1] / cellD), bottom = Math.min(Math.floor(lower) - 1, rows - 1);
      const last = Math.floor((H * dpr - origin[1]) / cellD) - 1;
      const spare = Uint8Array.from(room.subarray(0, bandRows * cols), (v) => (v >= FREE_OPEN ? 1 : 0)), free = [];
      while (free.length < MAX_FREE) {
        const rect = largestRect(spare, cols, top, bottom);
        if (!rect || (rect.c1 - rect.c0 + 1) * (rect.r1 - rect.r0 + 1) < 6) break;
        free.push(rect);
        for (let q = rect.r0; q <= rect.r1; q++) spare.fill(0, q * cols + rect.c0, q * cols + rect.c1 + 1);
      }
      // the rectangles scenes compose into keep their identity until the grid moves or content lands on one
      const taken = (rect) => {
        for (let q = rect.r0 + FREE_SLACK; q <= rect.r1 - FREE_SLACK; q++) for (let k = rect.c0 + FREE_SLACK; k <= rect.c1 - FREE_SLACK; k++) if (room[q * cols + k] < FREE_OPEN) return true;
        return false;
      };
      const cells = [cols, rows, top, bottom].join(); // a step of resolution moves the lattice by device px and leaves the cells where they are
      const settled = cells !== cellsKey || !ctx.free.length || ctx.free.some(taken) ? free : ctx.free;
      cellsKey = cells;
      // the content below the header, merged into a few rectangles; the dock's top says where the ground may be
      const boxes = [];
      let dock = Infinity;
      for (let k = 0; k < clear.length; k += 5) {
        if (!clear[k + 4]) continue;
        boxes.push([clear[k], clear[k + 1], clear[k + 2], clear[k + 3]]);
        if (clear[k + 4] === 2) dock = Math.min(dock, clear[k + 1]);
      }
      const content = mergeBoxes(boxes, MERGE_GAP).map(cellsOf).filter((b) => b.c1 >= b.c0 && b.r1 >= b.r0)
        .sort((a, b) => (b.c1 - b.c0 + 1) * (b.r1 - b.r0 + 1) - (a.c1 - a.c0 + 1) * (a.r1 - a.r0 + 1)).slice(0, MAX_CONTENT);
      const lim = dock < Infinity ? Math.min(last, Math.floor((dock * dpr - origin[1]) / cellD) - 2) : last;
      const ground = lim - clamp(Math.round(rows * 0.075), 5, 11);
      const below = Math.max(bottom + 1, Math.ceil(((band + CLEAR_PAD + bandFeather) * dpr - origin[1]) / cellD - 0.5)); // the first row clear of the header's controls
      let left = cols, right = cols;
      for (let r = below; r <= lim; r++) {
        let a = 0, b = 0;
        while (a < cols && room[r * cols + a] >= FREE_OPEN) a++;
        if (a === cols) continue; // a wholly free row limits nothing
        while (room[r * cols + cols - 1 - b] >= FREE_OPEN) b++;
        left = Math.min(left, a); right = Math.min(right, b);
      }
      if (left + right >= cols) left = right = Math.floor(cols / 2);
      geo = {
        top, bottom, fade: Math.ceil(lower - 0.5), free: settled, last, ground, content, dock,
        margins: { left: { c0: 0, c1: left - 1, r0: below, r1: lim }, right: { c0: cols - right, c1: cols - 1, r0: below, r1: lim } },
      };
    }
    // a count that scenes compare: it moves with the layout, and waits for a scroll to stop
    const key = [gridKey, seen].join('|');
    if (key !== published && !scrolling) { ctx.layout++; published = key; }
    Object.assign(ctx, {
      cols, cell: cellD / dpr, width: W, band, lines: [(origin[0] + cellD / 2) / dpr, (origin[1] + cellD / 2) / dpr],
      top: geo.top, bottom: geo.bottom, fade: geo.fade, free: geo.free,
      open: (col, row) => (col < 0 || row < 0 || col >= cols || row >= rows ? 0 : room[row * cols + col]),
    });
  };

  // ── what a scene sees: a band scene the band and its edge, a full-page scene the whole page ──
  const seeing = () => {
    const wide = !!scene?.fullPage;
    layer = wide ? full : edge; cover = wide ? coverFull : coverEdge;
    const n = layer.rows;
    Object.assign(ctx, {
      rows: n, height: wide ? H : band + drop,
      page: { c0: 0, c1: cols - 1, r0: geo.top, r1: wide ? geo.last : n - 1 },
      ground: wide ? geo.ground : geo.bottom,
      margins: wide ? geo.margins : { left: { c0: 0, c1: -1, r0: 0, r1: 0 }, right: { c0: cols, c1: cols - 1, r0: 0, r1: 0 } },
      content: wide ? geo.content : [],
    });
  };

  // the presence of every cell for the scene in view, its live runs, and a clean slate for the textures
  const settle = () => {
    const n = layer.rows;
    if (scene?.fullPage) {
      for (let r = 0; r < n; r++) {
        const y = yOfRow(r), calm = smooth(band, band + BAND_BLEND_PX, y);
        for (let q = 0, i = r * cols; q < cols; q++, i++) {
          const v = VIGNETTE_MIN + (1 - VIGNETTE_MIN) * smooth(feather * 0.5, feather + VIGNETTE_PX, near[i]);
          press[i] = 1 - calm * (1 - PAGE_BASE * v);
          // the calm level: whole below the band, easing off toward the left, right and bottom edges of the page
          const x = xOfCol(q);
          guard[i] = calm * (1 - CALM_EDGE * (1 - smooth(0, CALM_EDGE_PX, Math.min(x, W - x, H - y))));
        }
      }
      for (const { c0 = 0, c1 = cols - 1, r0, r1, to } of scene.lift?.(ctx) ?? []) {
        const goal = clamp(to, LIFT_FLOOR, LIFT_CAP);
        for (let r = Math.max(0, r0 - LIFT_FEATHER); r <= Math.min(n - 1, r1 + LIFT_FEATHER); r++) {
          const fy = smooth(r0 - LIFT_FEATHER, r0, r) * (1 - smooth(r1, r1 + LIFT_FEATHER, r));
          for (let q = Math.max(0, c0 - LIFT_FEATHER); q <= Math.min(cols - 1, c1 + LIFT_FEATHER); q++) {
            const i = r * cols + q, f = fy * smooth(c0 - LIFT_FEATHER, c0, q) * (1 - smooth(c1, c1 + LIFT_FEATHER, q)), by = goal - press[i];
            press[i] += by * f;
            if (by > 0) guard[i] *= 1 - LIFT_RELAX * f * smooth(0, 0.2, by);
          }
        }
      }
      for (let i = 0, m = n * cols; i < m; i++) cover[i] = mask[i] * press[i];
      if (scene.layers) {
        // a depth layer cannot know where on the screen a cell will be: it takes the presence and the calm level of the open page in its row
        for (let r = 0; r < n; r++) {
          let p = 0, g = 0;
          for (let q = 0, i = r * cols; q < cols; q++, i++) { if (press[i] > p) p = press[i]; if (guard[i] > g) g = guard[i]; }
          rowPress[r] = p; rowGuard[r] = g;
        }
        const sig = `${Array.from(rowPress, (v) => Math.round(v * 50)).join()}|${Array.from(rowGuard, (v) => Math.round(v * 50)).join()}`;
        if (stack && sig !== calmSig) stack.rebake = true;
        calmSig = sig;
      }
    } else {
      guard.fill(0);
      // the band's lower edge: it starts at the band's bottom and is spent within the strip below it
      const strip = Math.max(drop, 1);
      for (let row = 0; row < n; row++) {
        const y = yOfRow(row);
        for (let col = 0; col < cols; col++) {
          const x = xOfCol(col), i = row * cols + col;
          const reach = band + strip * (0.35 + 0.65 * (0.5 + 0.5 * (Math.sin(x * 0.021 + 1.3) * 0.5 + Math.sin(x * 0.053 + 4.1) * 0.3 + Math.sin(x * 0.0087 + 0.7) * 0.2)));
          const presence = 1 - smooth(band, reach, y);
          cover[i] = hash(i) <= presence * 1.08 + 0.02 ? mask[i] * presence : 0;
        }
      }
    }
    const at = new Int32Array(n + 1);
    let k = 0;
    for (let r = 0; r < n; r++) {
      at[r] = k;
      for (let q = 0, i = r * cols; q < cols; q++, i++) {
        if (cover[i] <= LIVE) continue;
        const from = q;
        while (q + 1 < cols && cover[i + 1] > LIVE) { q++; i++; }
        spanBuf[2 * k] = from; spanBuf[2 * k + 1] = q; k++;
      }
    }
    at[n] = k;
    ctx.spans = { at, c: spanBuf };
    data0.fill(0); data1.fill(0);
  };

  const fit = () => {
    const regrid = measure();
    layoutPage();
    seeing();
    if (regrid && scene) scene.init?.(ctx);
    settle();
    if (ghostLeft > 0) { if (regrid) dropGhost(); else veil(); }
  };

  // the old scene's picture in the cross-fade, cleared again where the live scene is clear now (the content may have moved under it)
  let veilImg = null;
  const veil = () => {
    if (!ghost) { ghost = makeCanvas(); ghost.classList.add('ascii-ghost'); }
    if (ghost.previousSibling !== c) c.after(ghost);
    if (ghost.width !== shot.width || ghost.height !== shot.height) { ghost.width = shot.width; ghost.height = shot.height; }
    veilCells ||= document.createElement('canvas');
    if (veilCells.width !== cols || veilCells.height !== rows) { veilCells.width = cols; veilCells.height = rows; veilImg = null; }
    const v = veilCells.getContext('2d');
    veilImg ||= v.createImageData(cols, rows);
    for (let i = 0, m = cols * rows, px = veilImg.data; i < m; i++) px[i * 4 + 3] = byte(mask[i]);
    v.putImageData(veilImg, 0, 0);
    const g = ghost.getContext('2d');
    g.globalCompositeOperation = 'copy';
    g.drawImage(shot, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    g.imageSmoothingEnabled = false;
    g.drawImage(veilCells, origin[0], origin[1], cols * cellD, rows * cellD);
    g.globalCompositeOperation = 'source-over';
  };
  const dropGhost = () => { ghostLeft = 0; if (ghost) ghost.style.display = 'none'; };

  // ── colours: from the page's variables and the palette of the day ──
  const readColors = () => {
    const dark = root.dataset.theme === 'dark';
    const ink = toRgb(cssVar('--glyph') || '#999'), acc = PALETTE.map(toRgb), hot = [1, 0.96, 0.9];
    // the luminance of what a glyph is drawn in, and how far from the page's (in luminance, plus the .05 of the contrast ratio) the calm level lets a solid pixel go
    const crest = acc.map((a) => luminance(dark ? a.map((v, k) => v + (hot[k] - v) * 0.8) : a.map((v) => v * 0.55)));
    const page = luminance(toRgb(cssVar('--bg') || '#fff')), ratio = CALM_RATIO[+dark], room = page + 0.05;
    colors = {
      key: `${dark}${cssVar('--glyph')}${cssVar('--bg')}${PALETTE.join()}`,
      dark, ink, acc, hot,
      lum: { page, ink: luminance(ink), acc: acc.map(luminance), crest },
      up: (ratio - 1) * room, down: (1 - 1 / ratio) * room,
    };
    ctx.dark = dark;
    ctx.palette = root.dataset.palette || '';
  };

  // ── scenes: the one of the palette of the day, swapped through a short fade ──
  const activate = (next) => {
    scene = next;
    particles = []; spawnDebt = 0; staticScene = null; stack = null;
    seeing();
    scene.init?.(ctx);
    settle();
    scene.date?.(date, ctx);
  };
  const follow = () => {
    if (!enabled) return;
    if (!sceneFor) { loadScenes().then((m) => { sceneFor = m.sceneFor; follow(); }); return; }
    const next = sceneFor(root.dataset.palette);
    if (next === (pending || scene)) return;
    if (still || !scene) { activate(next); fadeGoal = 1; if (still) draw(performance.now(), 0, true); return; }
    const ms = +root.dataset.crossfade || 0;
    pending = next;
    if (ms > 0 && fade > 0) crossMs = ms; else fadeGoal = 0;
  };

  // the start of a cross-fade: the old scene is drawn once more with nothing kept clear and kept as a picture, and the new scene comes in at no strength
  const cross = (now, started) => {
    const ms = crossMs;
    crossMs = 0;
    mask.fill(1); scaleUp.fill(1); settle();
    draw(now, started, false, true);
    shot ||= document.createElement('canvas');
    shot.width = c.width; shot.height = c.height;
    shot.getContext('2d').drawImage(c, 0, 0);
    layoutPage();
    activate(pending);
    pending = null;
    fade = 0; fadeGoal = 1; swapIn = ghostMs = ms; ghostLeft = 1;
    veil();
    ghost.style.opacity = power; ghost.style.display = '';
  };

  // raise the page toward full presence for a reaction: `[strength, seconds held]`
  const raise = ([level, hold]) => { if (level >= surge) { surge = level; surgeHold = hold; } };

  // the static layer of a full-page scene, painted again when its layout, theme or slow clock says so
  const frozen = () => {
    stat ||= makeLayer(cols, rows);
    const every = scene.staticEvery;
    const solved = ctx.solved > 0.995 ? STEPS_SOLVED + 1 : Math.floor(ctx.solved * STEPS_SOLVED);
    if (staticScene !== scene || staticLayout !== ctx.layout || staticDark !== ctx.dark || staticSolved !== solved || (every && ctx.time - staticAt >= every)) {
      wipe(stat);
      scene.paintStatic(stat, ctx);
      staticScene = scene; staticLayout = ctx.layout; staticDark = ctx.dark; staticSolved = solved; staticAt = ctx.time;
    }
    return stat;
  };

  // how far a glyph's solid pixels stand from the page, in luminance: its eased ink alpha `a1`, its accent alpha `a2` in accent band `band`, its crest `glow`, all scaled by `weight`
  const contrastOf = (a1, a2, glow, band, weight) => {
    const { lum } = colors, p = lum.page;
    return ((a1 * (1 - a2) * (lum.ink - p) + a2 * (lum.acc[band] - p)) * (1 - glow) + glow * (lum.crest[band] - p)) * weight;
  };
  // the highest cover that a glyph of contrast `d` may have: the ceiling over it, or `k` when it has none
  const reachOf = (d, k) => (d > 1e-4 ? colors.up / d : d < -1e-4 ? colors.down / -d : k);
  // the weight of a glyph slot (0: a ramp glyph of level `lvl`) in the calm level: heavy glyphs are held lower
  const weightOf = (slot, lvl) => (!slot ? calmGain[lvl] : slot >= LETTER_BASE ? letterGain : calmGain[slot] ?? 1);

  // ── the calm level: hold one cell of the page below the band to the contrast ceiling ──
  // `g` is how far the calm level holds the cell (0 to 1), `k` its cover, `lvl` the ramp level of its height, `facing` its light (0 to 1), `gain` the
  // strength of the light. It works out how far the cell's solid pixels would stand from the page (in luminance, for the glyph's own accent and
  // crest, scaled by how much of its cell the glyph inks). A cell over the ceiling gets a lower cover, and a thinner accent, crest and light by
  // the share that it was over; a cell under it is returned as it is. It returns the cover and leaves the accent, crest and light in `held`.
  const quieten = (i, g, k, lvl, facing, gain) => {
    const slot = layer.glyph[i], hueAt = layer.hue[i], band = hueAt < 0.4 ? 0 : hueAt < 0.6 ? 1 : hueAt < 0.8 ? 2 : 3;
    const tn = layer.tint[i], ht = layer.hot[i];
    held.tint = tn; held.hot = ht; held.facing = facing;
    const a1 = slot ? EASE[byte(layer.ink[i])] : 0.24 + 0.08 * lvl, weight = weightOf(slot, lvl);
    const light = lvl >= 3 && !slot ? facing * facing * gain : 0, a2 = EASE[byte(tn > light ? tn : light)];
    const glow = Math.min(Math.max(smooth(0.6, 1, light), ht), 1) * 0.75;
    const most = reachOf(contrastOf(a1, a2, glow, band, weight), k);
    if (k <= most) return k;
    const over = g * (1 - most / k);
    if (tn > 0) held.tint = UNEASE[Math.round(EASE[byte(tn)] * (1 - CALM_TINT * over) * 255)];
    held.hot = ht * (1 - CALM_HOT * over); held.facing = facing * (1 - CALM_LIGHT * over);
    return k - g * (k - most);
  };

  // ── depth layers: the strips of a layered scene, painted when they must be, and their drift ──
  // the share of a layer cell's contrast that the calm level takes off
  const calmOf = (slot, lvl, a1, tn, ht, hueAt, row) => {
    const g = rowGuard[row], k = rowPress[row];
    if (g <= CALM_MIN) return 0;
    const band = hueAt < 0.4 ? 0 : hueAt < 0.6 ? 1 : hueAt < 0.8 ? 2 : 3;
    const most = reachOf(contrastOf(a1, EASE[byte(tn)], Math.min(ht, 1) * 0.75, band, weightOf(slot, lvl)), k);
    return k <= most ? 0 : g * (1 - most / k);
  };
  const planesOf = () => stack.depths.map((d) => d.plane);
  const layersOf = () => {
    if (stack?.scene === scene) return stack;
    const specs = [...scene.layers].sort((a, b) => a.depth - b.depth).slice(0, MAX_LAYERS);
    stack = { scene, depths: specs.map((spec) => makeDepth(spec, cols, rows)), rebake: false, colors: '' };
    renderer.planes(stack.depths.map((d) => ({ cols: d.plane.cols, rows: d.plane.rows })));
    return stack;
  };
  // paint the layers whose picture is out of date, bake them, run their live cells, and move each by its drift
  const stir = () => {
    const st = layersOf(), solved = ctx.solved > 0.995 ? STEPS_SOLVED + 1 : Math.floor(ctx.solved * STEPS_SOLVED);
    // a margin that comes or goes (the page of a desktop and of a phone, or content that arrives after the first paint) lays the layers out again: `baseRow` stands them differently
    const { left, right } = geo.margins, narrow = Math.max(left.c1 - left.c0, right.c1 - right.c0) < 5;
    const base = [cols, rows, cellD, geo.top, geo.bottom, geo.ground, geo.last, narrow, ctx.dark, date, solved].join();
    st.depths.forEach((d, k) => {
      const every = d.spec.every, key = `${base}|${every ? Math.floor((ctx.time + (k * every) / st.depths.length) / every) : 0}`;
      const { strip, plane } = d;
      strip.cell = cellD / dpr; strip.origin = ctx.lines[0];
      if (d.key !== key) { wipeStrip(strip); d.spec.paint(strip, ctx); bake(d, calmOf); d.key = key; } else if (st.rebake) bake(d, calmOf);
      if (colors.key !== st.colors) plane.version++;
      if (d.live) showLive(d, ctx, calmOf);
      const span = plane.cols * cellD, shift = Math.floor(ctx.time * DRIFT * d.speed * dpr) % span;
      plane.offset = shift; strip.offset = shift / dpr;
    });
    st.rebake = false; st.colors = colors.key;
    return st;
  };

  // ── one frame of the scene as bytes ──
  const compose = (frameStill) => {
    ctx.still = frameStill;
    const { amp, hue, glyph, ink, tint, hot } = layer;
    if (scene.layers) stir();
    if (scene.fullPage && scene.paintStatic) {
      const s = frozen();
      amp.set(s.amp); hue.set(s.hue); glyph.set(s.glyph); ink.set(s.ink); tint.set(s.tint); hot.set(s.hot);
    } else wipe(layer);
    if (frameStill && scene.still) scene.still(layer, ctx); else scene.paint?.(layer, ctx);
    const p = scene.particles;
    if (p && !frameStill) {
      const lastRow = layer.rows;
      for (let i = particles.length - 1; i >= 0; i--) {
        const s = particles[i];
        if (!p.step(s, ctx.dt, ctx)) { particles.splice(i, 1); continue; }
        const col = Math.floor((s.x * dpr - origin[0]) / cellD), row = Math.floor((s.y * dpr - origin[1]) / cellD);
        if (col < 0 || row < 0 || col >= cols || row >= lastRow) continue;
        const at = row * cols + col;
        if (cover[at] <= LIVE) continue;
        const [ch, pInk, pTint = 0, pHot = 0, pHue] = p.sprite(s, ctx);
        if (pHue !== undefined) hue[at] = pHue;
        glyph[at] = ctx.glyph(ch); ink[at] = Math.max(ink[at], pInk);
        tint[at] = Math.max(tint[at], pTint); hot[at] = Math.max(hot[at], pHot);
      }
    }
    const { angle, strength, relief } = { angle: 0.9, strength: 0.55, relief: 35, ...scene.light?.(ctx) };
    const lx = Math.cos(angle), ly = Math.sin(angle), lz = 0.7, ln = Math.hypot(lx, ly, lz), step = relief / (2 * ctx.cell);
    const wide = !!scene.fullPage, surgeNow = wide ? ctx.surge : 0, { at: from, c: runs } = ctx.spans, n = layer.rows;
    const gain = strength * (1.45 + 0.4 * ctx.solved + 0.45 * (colors.dark ? 1 : 0));
    for (let r = 0; r < n; r++) {
      for (let k = from[r]; k < from[r + 1]; k++) {
        for (let q = runs[2 * k], end = runs[2 * k + 1]; q <= end; q++) {
          const i = r * cols + q, o = i * 4, a = amp[i], height = byte(a * scaleUp[i]);
          let facing = 0, cv = cover[i] + (mask[i] - cover[i]) * surgeNow, tn = tint[i], ht = hot[i];
          if (a >= 0.28) { // the light reads only on the ramp's upper levels
            const gx = (amp[q + 1 < cols ? i + 1 : i] - amp[q > 0 ? i - 1 : i]) * step;
            const gy = (amp[r + 1 < n ? i + cols : i] - amp[r > 0 ? i - cols : i]) * step;
            facing = ((-gx * lx - gy * ly + lz) / (Math.hypot(gx, gy, 1) * ln) - lz / ln) * 3;
          }
          const g = wide ? guard[i] * (1 - surgeNow) : 0, slot = glyph[i], lvl = level(height / 255);
          if (g > CALM_MIN && cv > LIVE && slot !== BLANK && (slot || lvl)) {
            cv = quieten(i, g, cv, lvl, clamp(facing, 0, 1), gain);
            tn = held.tint; ht = held.hot; facing = held.facing;
          }
          data0[o] = height; data0[o + 1] = byte(facing); data0[o + 2] = byte(hue[i]); data0[o + 3] = byte(cv);
          data1[o] = slot; data1[o + 1] = byte(ink[i]); data1[o + 2] = byte(tn); data1[o + 3] = byte(ht);
        }
      }
    }
    return strength;
  };

  const draw = (now, started, frameStill, quiet = false) => {
    if (!scene) return;
    if (!colors) readColors();
    const lit = compose(frameStill);
    const alpha = (still ? 0.85 : Math.min((now - started) / FADE_MS, 1) * fade * (1 - 0.5 * ctx.calm)) * power;
    const planes = scene.layers ? { planes: planesOf(), calm: [CALM_TINT, CALM_HOT], surge: ctx.surge, key: colors.key } : {};
    renderer.draw({ data0, data1, alpha, solved: ctx.solved, lit, dark: colors.dark, ink: colors.ink, hot: colors.hot, acc: colors.acc, ...planes });
    if (!quiet) c.dispatchEvent(frameEvent);
  };

  // a WebGL context that is lost and stays lost is replaced by a Canvas 2D canvas; the lattice is laid out again on it
  if (root.dataset.scene === 'webgl') {
    let lost = 0;
    const giveUp = () => {
      const next = makeCanvas(), plain = createRenderer2d(next);
      if (!plain) return;
      c.replaceWith(next);
      c = next; renderer = plain; root.dataset.scene = '2d'; latticeKey = '';
      fit();
      if (still) draw(performance.now(), 0, true);
    };
    c.addEventListener('webglcontextlost', () => { lost = setTimeout(giveUp, LOST_MS); });
    c.addEventListener('webglcontextrestored', () => clearTimeout(lost));
  }

  // everything that runs once the scene is on: the first draw, the listeners and the loop
  const boot = () => {
    booted = true;
    fit();
    readColors();
    follow();
    fade = 1;
    const sizeUp = () => { fit(); if (still) draw(performance.now(), 0, true); };
    let resizing = 0;
    addEventListener('resize', () => { if (!enabled) return; cancelAnimationFrame(resizing); resizing = requestAnimationFrame(sizeUp); });
    // the content moves under a fixed canvas, so the cells that were clear of it are not any more. A scroll event lays the mask out again at
    // once, before the next paint, and draws. Nothing grows or settles back: each box's soft edge moves with it and keeps its shape. The free
    // rectangles, the margins and the layout counter wait until the scrolling stops
    let drawNow = () => {};
    addEventListener('scroll', () => {
      if (!enabled) return;
      scrolling = true;
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => { scrolling = false; sizeUp(); }, SCROLL_MS);
      fit();
      drawNow();
    }, { passive: true });

    if (still) {
      // one static frame, redrawn when the theme, the palette or the layout changes
      const paint = () => { colors = null; readColors(); follow(); draw(performance.now(), 0, true); };
      drawNow = () => draw(performance.now(), 0, true);
      paint();
      new MutationObserver(paint).observe(root, { attributes: true, attributeFilter: ['data-palette', 'data-theme', 'style'] });
      setInterval(() => {
        if (!enabled) return;
        const was = colors.key;
        readColors();
        if (collect() !== seen) sizeUp();
        else if (colors.key !== was) paint();
      }, 500);
      return;
    }

    // ── play: the game's events, which this only listens to; `extra` adds to what the scene is told, or is null to tell it nothing ──
    const canvasPoint = (x, y) => { const r = c.getBoundingClientRect(); return [x - r.left, y - r.top]; };
    const extras = new Map();
    const tell = (name, d) => {
      const more = extras.get(name)?.(d);
      if (more !== null) scene?.react?.(name, more ? { ...d, ...more } : d, ctx);
    };
    const listen = (name, extra) => {
      extras.set(name, extra);
      addEventListener(`cam:${name}`, (e) => tell(name, e.detail || {}));
    };
    listen('load', (d) => {
      boardCols = d.size || boardCols;
      if (d.date) { date = d.date; scene?.date?.(date, ctx); }
      staticScene = null; // the static layer is painted again with the puzzle's state
      calmGoal = 0; solvedGoal = ctx.solved = d.solved ? 1 : 0;
    });
    listen('type', (d) => {
      const letter = /^[a-z]$/i.test(d.letter) ? d.letter.toUpperCase() : '';
      if (Number.isFinite(d.x)) return { letter };
      const b = document.getElementById('board')?.getBoundingClientRect();
      return b && d.col != null ? { x: canvasPoint(b.left + ((d.col + 0.5) / boardCols) * b.width, 0)[0], letter } : null;
    });
    listen('critter', (d) => {
      if (!Number.isFinite(d.x) || !Number.isFinite(d.y)) return null;
      const [x, y] = canvasPoint(d.x, d.y);
      return { x, y };
    });
    listen('pause', () => { calmGoal = 1; });
    listen('resume', () => { calmGoal = 0; });
    listen('solve', () => { solvedGoal = 1; calmGoal = 0; staticScene = null; raise(SURGE_SOLVE); });
    listen('word', () => { raise(SURGE_WORD); });
    for (const name of ['check', 'reveal']) listen(name);
    inject = (kind, detail) => { if (extras.has(kind)) tell(kind, detail); };
    new MutationObserver(() => {
      const dark = ctx.dark;
      colors = null;
      requestAnimationFrame(() => { readColors(); if (ctx.dark !== dark) dropGhost(); follow(); }); // the old scene's picture has the old theme's colours
    }).observe(root, { attributes: true, attributeFilter: ['data-palette', 'data-theme'] });

    // ── the loop: the rate follows the scene, the power and the cost; nothing while hidden or off ──
    const started = performance.now();
    drawNow = () => { const dt = ctx.dt; ctx.dt = 0; draw(performance.now(), started, false); ctx.dt = dt; };
    let saver = false, battery = null; // a device on battery that is not charging, or that asks to save data
    const judge = () => { saver = !!navigator.connection?.saveData || (!!battery && !battery.charging); };
    navigator.getBattery?.().then((b) => { battery = b; b.addEventListener('chargingchange', judge); judge(); }).catch(() => {});
    navigator.connection?.addEventListener?.('change', judge);
    judge();
    let costSum = 0, costN = 0, costStep = 0, over = 0, spare = 0;
    // the mean cost of a window of frames sets the step: down after COST_DOWN windows over the budget, up after COST_UP windows under half of it
    const watch = (ms) => {
      costSum += ms;
      if (++costN < COST_FRAMES) return;
      const mean = costSum / costN, budget = COST_BUDGET[+(root.dataset.scene === '2d')];
      costSum = costN = 0;
      over = mean > budget * COST_OVER ? over + 1 : 0;
      spare = mean < budget * COST_SPARE ? spare + 1 : 0;
      if (over >= COST_DOWN && costStep < RATE_GAP.length - 1) { costStep++; over = 0; } else if (spare >= COST_UP && costStep > 0) { costStep--; spare = 0; }
    };
    let last = 0, sinceColors = 0, slow = 0, drawn = 0, alive = true;
    const frame = (now) => {
      if (!enabled && power <= 0) { c.style.display = 'none'; root.dataset.scene = 'off'; dropGhost(); alive = false; return; }
      requestAnimationFrame(frame);
      if (document.hidden) { last = 0; return; }
      if (!scene) return;
      const moving = ghostLeft > 0 || Math.abs(calmGoal - ctx.calm) > 0.01 || Math.abs(solvedGoal - ctx.solved) > 0.01 || surge > 0 || fade < 1 || pending || power !== powerGoal;
      const busy = moving || scene.busy?.(), gap = last ? now - last : 0, pace = RATE_GAP[Math.max(saver ? 1 : 0, costStep)];
      const wanted = scene.layers || busy ? pace : Math.max(REST_GAP, pace);
      if (last && gap < wanted) return;
      last = now;
      if (gap > 0 && gap < 500) {
        slow += gap > wanted * 1.7 ? 1 : 0;
        if (++drawn >= 40) {
          if (slow > 16 && quality < SCALES.length - 1) { quality++; fit(); }
          slow = drawn = 0;
        }
      }
      if ((sinceColors += gap) > 250) { sinceColors = 0; readColors(); if (collect() !== seen) fit(); }
      const dt = Math.min(gap / 1000, 0.1), ease = (tau) => 1 - Math.exp(-dt / tau);
      ctx.calm += (calmGoal - ctx.calm) * ease(0.35);
      ctx.solved += (solvedGoal - ctx.solved) * ease(1.2);
      ctx.dt = dt * (1 - 0.96 * ctx.calm * (1 - solvedGoal)); ctx.time += ctx.dt;
      if (surgeHold > 0) surgeHold -= dt; else surge = Math.max(0, surge - dt);
      ctx.surge = surge;
      if (pending && crossMs) cross(now, started);
      fade = clamp(fade + ((dt * 1000) / (fadeGoal ? swapIn : SWAP_MS)) * (fadeGoal ? 1 : -1), 0, 1);
      if (fade === 1) swapIn = FADE_MS;
      if (ghostLeft > 0) {
        ghostLeft = Math.max(0, ghostLeft - (dt * 1000) / ghostMs);
        if (ghostLeft > 0) ghost.style.opacity = ghostLeft * power; else dropGhost();
      }
      power = powerGoal > power ? Math.min(powerGoal, power + (dt * 1000) / POWER_MS) : Math.max(powerGoal, power - (dt * 1000) / POWER_MS);
      if (pending && fade === 0) { activate(pending); pending = null; fadeGoal = 1; }
      const p = scene.particles;
      if (p) {
        spawnDebt += p.rate * ctx.dt;
        for (; spawnDebt >= 1; spawnDebt--) if (particles.length < cap()) particles.push(p.spawn(ctx));
      }
      const t0 = performance.now();
      draw(now, started, false);
      watch(performance.now() - t0);
    };
    wake = () => { if (!alive) { alive = true; last = 0; requestAnimationFrame(frame); } };
    requestAnimationFrame(frame);
  };

  // the scene switch: `cam:scene` with `detail.on` turns the scene on or off at once, through a fade of POWER_MS (none under reduced motion);
  // off, the canvas is hidden and the loop stops, so the page draws nothing
  const switchTo = (on) => {
    if (on === enabled) return;
    enabled = on; powerGoal = on ? 1 : 0;
    if (on) {
      c.style.display = ''; root.dataset.scene = kind;
      if (!booted) boot(); else { colors = null; fit(); follow(); wake(); }
    }
    if (still && booted) {
      power = powerGoal;
      draw(performance.now(), 0, true);
      if (!on) { c.style.display = 'none'; root.dataset.scene = 'off'; }
    }
  };
  document.addEventListener('cam:scene', (e) => switchTo(!!e.detail?.on));
  if (enabled) boot();
}
