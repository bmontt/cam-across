// ── depth ── the model of a scene made of depth layers ──────────────────────────
// A layered scene is a stack of 4 to 6 depth layers seen from the side. Each layer is painted once into its
// own wide strip of cells that wraps at a period wider than the screen, and the renderers lay the strips over
// each other every frame, back to front, each shifted sideways by its own offset in whole device pixels
// (the drift). This module owns what is shared by the engine and the renderers: the strip a layer paints
// into, the depth cues (how pale and how colourless a far layer is), the bake that turns a painted strip
// into the two byte planes that a renderer reads, and the live cells a layer shows on top of its strip
// (actors, lights that go on and off) without painting it again.
import { BLANK } from '../ambient-field.js';

/** Most depth layers a scene may have. */
export const MAX_LAYERS = 6;
/** Css px a second that a layer of speed 1 (the foreground) drifts. */
export const DRIFT = 18;
/** How much wider than the screen a strip is by default (its period). */
export const PERIOD_FACTOR = 1.5;
/** The eased alpha of an alpha byte, as the shader's `ease`, and its inverse. */
export const EASE = Float32Array.from({ length: 256 }, (_, i) => 1 - (1 - i / 255) ** 2.8);
export const UNEASE = Float32Array.from({ length: 256 }, (_, i) => 1 - (1 - i / 255) ** (1 / 2.8));

const RAMP_ALPHA = [0, 0.32, 0.4, 0.48, 0.56, 0.64]; // the eased alpha of a ramp glyph by level, as the shader's 0.24 + 0.08 * level
const LIVE_CAP = 8192; // live cells a layer may show at once
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const byte = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));
const level = (a) => (a < 0.05 ? 0 : a < 0.14 ? 1 : a < 0.28 ? 2 : a < 0.46 ? 3 : a < 0.65 ? 4 : 5);
const wrapAt = (c, p) => ((c % p) + p) % p;

/**
 * One depth layer of a scene.
 * @typedef {object} LayerSpec
 * @property {string} id
 * @property {number} depth 0 (far) to 1 (nearest): it sets the drift speed and the depth cues (far is pale, small in contrast and fog-tinted, near is the full accent)
 * @property {number} [speed] drift speed against the foreground (1): by default from the depth, from .02 at 0 to 1 at 1
 * @property {number} [period] the least cells before the strip repeats: one and a half screens at the most, and a multiple of 4
 * @property {number} [every] seconds after which the strip is painted again (a slow tick); without it only a change of layout, theme, date or solve step paints it again
 * @property {(strip: Strip, ctx: import('../ambient.js').SceneCtx) => void} paint paint the whole strip once: it is empty first
 * @property {(live: Strip, ctx: import('../ambient.js').SceneCtx) => void} [live] every frame: put the cells that move or change (an actor, a window that lights), in the strip's own cell coordinates; they replace the glyph of the strip's cell and leave its body
 */

/**
 * A strip: the cells of one layer, in the layer's own coordinates. It is a `Layer` whose `cols` is the
 * period, whose `put` wraps the column, and that has a body channel. A cell with a body hides what lies
 * behind it; its `solid` is how strongly the body shows (a wash of the cell's accent), 0 to 1. `offset` (css px, the layer's drift), `cell` (css px) and `origin` (the canvas px of the first cell's centre) are set by the engine every frame and place a layer cell on the screen.
 * @typedef {import('../ambient.js').Layer & { period: number, depth: number, id: string, solid: Float32Array, wrap(c: number): number, fill(c0: number, r0: number, c1: number, r1: number, solid: number, hue: number): void, offset: number, cell: number, origin: number, x(c: number): number, col(x: number): number }} Strip
 */

/**
 * The strength of the depth cues for a layer: how much of its ink, accent, crest and body a cell keeps.
 * @param {number} depth 0 far to 1 near
 * @returns {{ink: number, tint: number, hot: number, solid: number}}
 */
export function cue(depth) {
  const near = clamp(depth, 0, 1), ink = 0.42 + 0.58 * near;
  return { ink, tint: 1 - 0.75 * (1 - near) ** 1.4, hot: ink * ink, solid: 0.55 + 0.45 * near };
}

/**
 * The drift speed of a layer against the foreground: 1 at the foreground, .02 at the farthest.
 * @param {number} depth
 */
export const speedOf = (depth) => 0.02 + 0.98 * clamp(depth, 0, 1) ** 2;

/**
 * The period of a strip: cells before it repeats, a multiple of 4, never under one and a half screens.
 * @param {number} cols the grid's columns
 * @param {number} [want] the least period the layer asks for
 */
export const periodOf = (cols, want = 0) => 4 * Math.ceil(Math.max(want, cols * PERIOD_FACTOR, cols + 24) / 4);

function makeStrip(spec, period, rows, record) {
  const n = period * rows;
  const strip = {
    id: spec.id, depth: spec.depth, cols: period, rows, period,
    amp: new Float32Array(n), hue: new Float32Array(n), glyph: new Uint8Array(n),
    ink: new Float32Array(n), tint: new Float32Array(n), hot: new Float32Array(n), solid: new Float32Array(n),
    offset: 0, cell: 7, origin: 0,
    wrap: (c) => wrapAt(c, period),
    put(c, r, glyph, ink, tint = 0, hot = 0) {
      if (r < 0 || r >= rows) return;
      const i = r * period + wrapAt(c, period);
      this.glyph[i] = glyph; this.ink[i] = ink; this.tint[i] = tint; this.hot[i] = hot;
      record?.(i);
    },
    fill(c0, r0, c1, r1, solid, hue) {
      for (let r = Math.max(r0, 0); r <= Math.min(r1, rows - 1); r++) {
        for (let c = c0; c <= c1; c++) { const i = r * period + wrapAt(c, period); this.solid[i] = solid; this.hue[i] = hue; }
      }
    },
    // the canvas px of the centre of layer cell `c`, as it is now on the screen (the occurrence nearest the left edge)
    x(c) { const span = period * this.cell; return this.origin + (((c * this.cell - this.offset + this.cell) % span) + span) % span - this.cell; },
    // the layer cell under canvas px `x`
    col(x) { return wrapAt(Math.round((x - this.origin + this.offset) / this.cell), period); },
  };
  return strip;
}

/** Back to an empty strip: no heights, no glyphs, no body, palette coordinate .5. */
export function wipeStrip(strip) {
  strip.amp.fill(0); strip.hue.fill(0.5); strip.glyph.fill(0); strip.ink.fill(0); strip.tint.fill(0); strip.hot.fill(0); strip.solid.fill(0);
}

/**
 * The strip and the byte planes of a layer, for a grid.
 * @param {LayerSpec} spec
 * @param {number} cols the grid's columns
 * @param {number} rows the grid's rows
 */
export function makeDepth(spec, cols, rows) {
  const period = periodOf(cols, spec.period), strip = makeStrip(spec, period, rows), n = period * rows * 4;
  const cues = cue(spec.depth);
  const base0 = new Uint8Array(n), base1 = new Uint8Array(n);
  const plane = {
    cols: period, rows, cues, base0, base1, cur0: spec.live ? new Uint8Array(n) : base0, cur1: spec.live ? new Uint8Array(n) : base1,
    version: 0, offset: 0, span: [rows, -1], dirty: [rows, -1], blocks: [], painted: false, full: rows, limit: rows,
    liveIdx: spec.live ? new Int32Array(LIVE_CAP) : null, liveN: 0,
  };
  const live = spec.live ? makeStrip(spec, period, rows, (i) => { if (plane.liveN < LIVE_CAP) plane.liveIdx[plane.liveN++] = i; }) : null;
  return { spec, strip, live, plane, key: '', speed: spec.speed ?? speedOf(spec.depth) };
}

/**
 * Bake a painted strip into its two planes. Plane 0 holds per cell the body (r), the palette coordinate (g)
 * and the share of its contrast that the calm level takes off (b); plane 1 the glyph slot (r), the ink, the
 * accent and the crest (g, b, a). A ramp height becomes its ramp glyph, and the depth cues are applied.
 * @param {{strip: Strip, plane: object}} depth
 * @param {(slot: number, lvl: number, a1: number, tint: number, hot: number, hue: number, row: number) => number} calm the share (0 to 1) of a cell's contrast that the calm level takes off, given its glyph slot (0 for a ramp glyph) and ramp level, its eased ink alpha, accent, crest, palette coordinate and row
 */
export function bake({ strip, plane }, calm) {
  const { glyph, amp, ink, tint, hot, hue, solid, period, rows } = strip, { base0: d0, base1: d1, cues } = plane;
  d0.fill(0); d1.fill(0);
  let first = rows, last = -1;
  const blocks = [];
  for (let r = 0; r < rows; r++) {
    let run = -1;
    for (let c = 0; c < period; c++) {
      const i = r * period + c, o = i * 4;
      let slot = glyph[i], lvl = 0;
      if (slot === BLANK) slot = 0;
      else if (!slot) lvl = level(amp[i]);
      const sol = solid[i] * cues.solid;
      if (sol > 0) { d0[o] = Math.max(1, byte(sol)); if (run < 0) run = c; } else if (run >= 0) { blocks.push(run, r, c - 1); run = -1; }
      if (!slot && !lvl && sol <= 0) continue;
      d0[o + 1] = byte(hue[i]);
      if (slot || lvl) {
        const ea = (slot ? EASE[byte(ink[i])] : RAMP_ALPHA[lvl]) * cues.ink, tn = tint[i] * cues.tint, ht = hot[i] * cues.hot;
        d0[o + 2] = byte(calm(slot, lvl, ea, tn, ht, hue[i], r));
        d1[o] = slot || lvl; d1[o + 1] = byte(UNEASE[byte(ea)]); d1[o + 2] = byte(tn); d1[o + 3] = byte(ht);
      }
      if (r < first) first = r;
      last = r;
    }
    if (run >= 0) blocks.push(run, r, period - 1);
  }
  plane.span[0] = first; plane.span[1] = last;
  // the first row from which every column has a body down to the foot: what lies behind it is out of sight
  let full = 0;
  for (let c = 0; c < period; c++) {
    let r = rows;
    while (r > 0 && d0[((r - 1) * period + c) * 4]) r--;
    if (r > full) full = r;
  }
  plane.full = full;
  plane.blocks = blocks;
  if (plane.cur0 !== d0) { plane.cur0.set(d0); plane.cur1.set(d1); }
  plane.dirty[0] = 0; plane.dirty[1] = rows - 1;
  plane.version++; plane.painted = true;
}

/**
 * Run a layer's `live` function and write its cells over the baked planes: the cells of the last frame go
 * back to the strip's own, the new ones replace the glyph (and keep the body). The rows to upload are left in `plane.dirty`.
 * @param {{live: Strip, plane: object, spec: LayerSpec}} depth
 * @param {import('../ambient.js').SceneCtx} ctx
 * @param {(slot: number, lvl: number, a1: number, tint: number, hot: number, hue: number, row: number) => number} calm as for `bake`
 */
export function showLive({ live, plane, spec }, ctx, calm) {
  const { cols: period, rows, base0, base1, cur0, cur1, liveIdx } = plane;
  let from = rows, to = -1;
  const mark = (i) => { const r = (i / period) | 0; if (r < from) from = r; if (r > to) to = r; };
  for (let k = 0; k < plane.liveN; k++) {
    const i = liveIdx[k], o = i * 4;
    for (let j = 0; j < 4; j++) { cur0[o + j] = base0[o + j]; cur1[o + j] = base1[o + j]; }
    live.glyph[i] = 0; live.ink[i] = live.tint[i] = live.hot[i] = 0; live.hue[i] = 0.5;
    mark(i);
  }
  plane.liveN = 0;
  spec.live(live, ctx);
  const { cues } = plane;
  for (let k = 0; k < plane.liveN; k++) {
    const i = liveIdx[k], o = i * 4, r = (i / period) | 0, slot = live.glyph[i] === BLANK ? 0 : live.glyph[i];
    mark(i);
    if (!slot) { cur1[o] = cur1[o + 1] = cur1[o + 2] = cur1[o + 3] = 0; continue; }
    const ea = EASE[byte(live.ink[i])] * cues.ink, tn = live.tint[i] * cues.tint, ht = live.hot[i] * cues.hot;
    cur0[o + 1] = byte(live.hue[i]); cur0[o + 2] = byte(calm(slot, 0, ea, tn, ht, live.hue[i], r));
    cur1[o] = slot; cur1[o + 1] = byte(UNEASE[byte(ea)]); cur1[o + 2] = byte(tn); cur1[o + 3] = byte(ht);
  }
  plane.dirty[0] = from; plane.dirty[1] = to;
}
