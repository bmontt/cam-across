// ── kit ── the helpers that scenes share ────────────────────────────────────────
// Small functions that most scenes need: clamping and easing, plotting a glyph in one accent, drawing a
// picture from rows of text, walking the live cells of a full-page scene, and the conversion between
// canvas px and cells. The first group allocates nothing and is safe to call from `paint` on every frame.
// The second group draws the side view of a layered scene into a strip (scenes/depth.js): a noise that wraps
// at the period, the base row of a depth, ridges, skylines, tree lines, grounds, haze, stars and discs. They run
// when a layer is painted, not every frame, and every random choice is seeded, so a date always draws the
// same picture.
import { cellRand } from '../ascii.js';

/** `v` held between `a` and `b`. */
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** 0 below `a`, 1 above `b`, and an eased step between them. */
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/**
 * Put a character in one cell with its accent. Cells outside the layer are ignored; on a strip the column wraps.
 * @param {import('../ambient.js').Layer} layer
 * @param {import('../ambient.js').SceneCtx} ctx
 * @param {number} c column
 * @param {number} r row
 * @param {string} ch a character of the atlas (`GLYPHS`)
 * @param {number} ink alpha in the fog ink, 0 to 1
 * @param {number} hue palette coordinate, 0 to 1 (`ctx.hues` addresses the four accents)
 * @param {number} [tint] how far from the fog ink to the full accent, 0 to 1
 * @param {number} [hot] alpha of the crest colour and its glow, 0 to 1
 */
export function plot(layer, ctx, c, r, ch, ink, hue, tint = 0, hot = 0) {
  if (r < 0 || r >= layer.rows) return;
  if (c < 0 || c >= layer.cols) {
    if (!layer.period) return;
    c = layer.wrap(c);
  }
  layer.put(c, r, ctx.glyph(ch), ink, tint, hot);
  layer.hue[r * layer.cols + c] = hue;
}

/**
 * Draw rows of characters with their top left cell at (c0, r0), all in one accent. A space leaves the cell as it is.
 * @param {import('../ambient.js').Layer} layer
 * @param {import('../ambient.js').SceneCtx} ctx
 * @param {number} c0
 * @param {number} r0
 * @param {string[]} rows
 * @param {number} ink
 * @param {number} hue
 * @param {number} [tint]
 * @param {number} [hot]
 */
export function picture(layer, ctx, c0, r0, rows, ink, hue, tint = 0, hot = 0) {
  for (let k = 0; k < rows.length; k++) {
    const row = rows[k];
    for (let j = 0; j < row.length; j++) if (row[j] !== ' ') plot(layer, ctx, c0 + j, r0 + k, row[j], ink, hue, tint, hot);
  }
}

/**
 * Call `fn(c, r)` for every live cell of the rows r0 to r1 (both included): the cells that content does not
 * hide and that the calm page shows at all, from `ctx.spans`. Pass a function that lives outside `paint`
 * (it reads the layer from module variables), so that nothing is allocated.
 * @param {import('../ambient.js').SceneCtx} ctx
 * @param {number} r0
 * @param {number} r1
 * @param {(c: number, r: number) => void} fn
 */
export function eachLive(ctx, r0, r1, fn) {
  const { at, c } = ctx.spans;
  for (let r = Math.max(r0, 0); r <= Math.min(r1, at.length - 2); r++) {
    for (let k = at[r]; k < at[r + 1]; k++) for (let q = c[2 * k]; q <= c[2 * k + 1]; q++) fn(q, r);
  }
}

/** The canvas px of the centre of a column. */
export const xOf = (ctx, c) => ctx.lines[0] + c * ctx.cell;

/** The canvas px of the centre of a row. */
export const yOf = (ctx, r) => ctx.lines[1] + r * ctx.cell;

/** The column whose cell holds a canvas x in px. */
export const colAt = (ctx, x) => Math.round((x - ctx.lines[0]) / ctx.cell);

/** The row whose cell holds a canvas y in px. */
export const rowAt = (ctx, y) => Math.round((y - ctx.lines[1]) / ctx.cell);

const wrapAt = (c, p) => ((c % p) + p) % p;

/**
 * Smooth value noise at cell `x` that repeats exactly at `period`, 0 to 1. Its features are about `size` cells wide.
 * @param {number} x
 * @param {number} period
 * @param {number} seed
 * @param {number} size
 */
export function wrapNoise(x, period, seed, size) {
  const n = Math.max(1, Math.round(period / size)), u = (wrapAt(x, period) / period) * n, i = Math.floor(u), f = u - i, t = f * f * (3 - 2 * f);
  return cellRand(i % n, seed) * (1 - t) + cellRand((i + 1) % n, seed) * t;
}

/**
 * The row where a layer of this depth stands its base line, so that every layer shows in the margins: from
 * just under the band (far) to the ground line (near), closer together near the top as in a receding plane.
 * Where there are no margins (a phone) the far layers stand in the band and the near ones in the strip above the dock.
 * @param {import('../ambient.js').SceneCtx} ctx
 * @param {number} depth 0 far to 1 near
 */
export function baseRow(ctx, depth) {
  const { left, right } = ctx.margins, narrow = Math.max(left.c1 - left.c0, right.c1 - right.c0) < 5;
  if (narrow) return Math.round(depth < 0.55 ? ctx.bottom - 7 + 9 * depth : ctx.ground - 7 + 7 * ((depth - 0.55) / 0.45));
  const far = ctx.bottom + 4;
  return Math.round(far + (ctx.ground - far) * depth ** 1.3);
}

/**
 * How large a layered scene draws its features: 1 where the page is 128 rows from the band to the ground (a 2005 x 1100 window), less on
 * a short window or a phone, more on a very tall one. Multiply the heights and widths of things by it.
 * @param {import('../ambient.js').SceneCtx} ctx
 */
export const unit = (ctx) => clamp((ctx.ground - ctx.bottom) / 128, 0.55, 1.4);

/**
 * Call `fn(c, n, rnd)` along a strip at seeded spacings of `min` to `max` cells: the column, the running number and a seeded number 0 to 1.
 * @param {import('./depth.js').Strip} strip
 * @param {number} seed
 * @param {number} min
 * @param {number} max
 * @param {(c: number, n: number, rnd: number) => void} fn
 */
export function scatter(strip, seed, min, max, fn) {
  for (let c = Math.floor(cellRand(0, seed) * max), n = 0; c < strip.period + Math.floor(cellRand(0, seed) * max) && n < 4096; n++) {
    if (c < strip.period) fn(c, n, cellRand(n + 1, seed + 7));
    c += Math.max(1, Math.round(min + (max - min) * cellRand(n, seed + 3)));
  }
}

// a body and its crest line from a row of crest rows: the body fills each column from its crest down to the strip's last row, as a wash of
// the accent that is strongest at the crest and thins to `foot` of itself over `fade` rows, with a texture of glyphs that thins the same way
// to `floor` of its density (the ramp's lowest glyphs, or the characters of `glyphs`), so that a ground never shows an empty stretch
function body(strip, ctx, crest, o) {
  const fade = o.fade ?? 16, solid = o.solid ?? 0.14, foot = o.foot ?? 0.4, texture = o.texture ?? 0.3, floor = o.floor ?? 0.3, tint = o.tint ?? 0.5, glyphs = o.glyphs ?? '';
  for (let c = 0; c < strip.period; c++) {
    for (let r = Math.max(crest[c], 0); r < strip.rows; r++) {
      const k = Math.min(1, (r - crest[c]) / fade), i = r * strip.period + c;
      strip.solid[i] = solid * (1 - (1 - foot) * k); strip.hue[i] = o.hue;
      if (r === crest[c] || cellRand(i, o.seed + 9) >= texture * (1 - (1 - floor) * k)) continue;
      if (glyphs) plot(strip, ctx, c, r, glyphs[Math.floor(cellRand(i, o.seed + 10) * glyphs.length)], o.ink * (0.5 + 0.35 * (1 - k)), o.hue, tint * 0.8);
      else { strip.amp[i] = 0.06 + 0.09 * (1 - k); strip.tint[i] = tint; }
    }
    const slope = crest[wrapAt(c + 1, strip.period)] - crest[wrapAt(c - 1, strip.period)];
    plot(strip, ctx, c, crest[c], o.edge ?? (slope < -1 ? '/' : slope > 1 ? '\\' : '_'), o.ink, o.hue, tint);
  }
}

/**
 * A ridge of hills or mountains: a body from a wrapping seeded noise, with a crest line and a few rows of texture under it.
 * @param {import('./depth.js').Strip} strip
 * @param {import('../ambient.js').SceneCtx} ctx
 * @param {{base: number, height: number, size: number, seed: number, ink: number, hue: number, tint?: number, solid?: number, foot?: number, fade?: number, texture?: number, floor?: number, glyphs?: string, edge?: string}} o `base` the mean crest row, `height` the rise of the crest in rows, `size` the width of a feature in cells, `solid` the body's wash at the crest and `foot` the share of it left `fade` rows lower, `texture` the density of glyphs under the crest and `floor` the share left `fade` rows lower, `glyphs` the characters of the texture (default the ramp's low glyphs)
 * @returns {Int16Array} the crest row of every column, for placing things on the ridge
 */
export function ridge(strip, ctx, o) {
  const crest = new Int16Array(strip.period);
  for (let c = 0; c < strip.period; c++) {
    const n = wrapNoise(c, strip.period, o.seed, o.size) * 0.62 + wrapNoise(c, strip.period, o.seed + 1, o.size / 2.7) * 0.28 + wrapNoise(c, strip.period, o.seed + 2, o.size / 7) * 0.1;
    crest[c] = Math.round(o.base - o.height * n);
  }
  body(strip, ctx, crest, o);
  return crest;
}

/**
 * A ground: a nearly level body with a crest line and sparse texture glyphs on it.
 * @param {import('./depth.js').Strip} strip
 * @param {import('../ambient.js').SceneCtx} ctx
 * @param {{row: number, bumps?: number, size?: number, seed: number, ink: number, hue: number, tint?: number, solid?: number, foot?: number, fade?: number, texture?: number, floor?: number, glyphs?: string, edge?: string}} o as for `ridge`, with `row` for the mean crest row and `bumps` for the rise
 * @returns {Int16Array} the crest row of every column
 */
export function ground(strip, ctx, o) {
  return ridge(strip, ctx, { ...o, base: o.row, height: o.bumps ?? 1.6, size: o.size ?? 16 });
}

/**
 * Buildings side by side with roofs, antennas and windows. Unlit windows are dim dots; the lit ones are drawn
 * lit, and their cells come back for a layer's `live` function, which may switch them.
 * @param {import('./depth.js').Strip} strip
 * @param {import('../ambient.js').SceneCtx} ctx
 * @param {{base: number | Int16Array, seed: number, width: number[], height: number[], gap?: number[], roofs?: string[], ink: number, hue: number, tint?: number, solid?: number, window?: {hue: number, lit?: number, hot?: number, pitch?: number}, antenna?: number, down?: boolean}} o `base` the row (or a row for each column) the buildings stand on (with `down` their bodies go on to the bottom of the strip, so that they hide the layers behind them), `roofs` of 'flat', 'pitched', 'spire', 'stepped'
 * @returns {{windows: number[], buildings: {c0: number, c1: number, top: number}[]}} the lit windows as column, row pairs, and the buildings
 */
export function skyline(strip, ctx, o) {
  const out = { windows: [], buildings: [] }, roofs = o.roofs ?? ['flat'], w = o.window, pitch = w?.pitch ?? 2;
  const [gmin, gmax] = o.gap ?? [0, 2];
  let c = 0, n = 0;
  while (c < strip.period && n < 2048) {
    const bw = Math.round(o.width[0] + (o.width[1] - o.width[0]) * cellRand(n, o.seed)), bh = Math.round(o.height[0] + (o.height[1] - o.height[0]) * cellRand(n, o.seed + 1));
    const c1 = c + bw - 1, mid = c + (bw >> 1);
    let base = typeof o.base === 'number' ? o.base : -1;
    if (base < 0) for (let q = c; q <= c1; q++) base = Math.max(base, o.base[wrapAt(q, strip.period)]);
    const top = base - bh;
    const roof = roofs[Math.floor(cellRand(n, o.seed + 2) * roofs.length)];
    strip.fill(c, top, c1, o.down ? strip.rows - 1 : base, o.solid ?? 0.1, o.hue);
    for (let r = top; r <= base; r++) { plot(strip, ctx, c, r, '|', o.ink, o.hue, o.tint ?? 0.4); plot(strip, ctx, c1, r, '|', o.ink, o.hue, o.tint ?? 0.4); }
    let peak = top;
    if (roof === 'flat') for (let q = c; q <= c1; q++) plot(strip, ctx, q, top, '_', o.ink, o.hue, o.tint ?? 0.4);
    else if (roof === 'stepped') {
      const inset = Math.max(1, bw >> 2), step = Math.max(2, bh >> 2);
      strip.fill(c + inset, top - step, c1 - inset, top - 1, o.solid ?? 0.1, o.hue);
      for (let q = c + inset; q <= c1 - inset; q++) plot(strip, ctx, q, top - step, '_', o.ink, o.hue, o.tint ?? 0.4);
      for (let r = top - step; r < top; r++) { plot(strip, ctx, c + inset, r, '|', o.ink, o.hue, o.tint ?? 0.4); plot(strip, ctx, c1 - inset, r, '|', o.ink, o.hue, o.tint ?? 0.4); }
      peak = top - step;
    } else {
      const rh = roof === 'spire' ? Math.max(4, bw) : Math.max(2, Math.round(bw / 2.6));
      for (let k = 0; k < rh; k++) {
        const half = roof === 'spire' ? Math.max(0, Math.round((bw / 2) * (1 - (k + 1) / rh))) : Math.round(((bw + 1) / 2) * (1 - k / rh)), r = top - 1 - k;
        if (half <= 0) { plot(strip, ctx, mid, r, k === rh - 1 ? '^' : '|', o.ink, o.hue, o.tint ?? 0.4); continue; }
        strip.fill(mid - half, r, mid + half, r, o.solid ?? 0.1, o.hue);
        plot(strip, ctx, mid - half, r, '/', o.ink, o.hue, o.tint ?? 0.4); plot(strip, ctx, mid + half, r, '\\', o.ink, o.hue, o.tint ?? 0.4);
      }
      peak = top - rh;
    }
    if (o.antenna && cellRand(n, o.seed + 4) < o.antenna) {
      const ah = 2 + Math.round(3 * cellRand(n, o.seed + 5));
      for (let k = 1; k <= ah; k++) plot(strip, ctx, mid, peak - k, k === ah ? '·' : '|', o.ink, o.hue, o.tint ?? 0.4, k === ah ? 0.4 : 0);
    }
    if (w) {
      for (let r = top + 2; r <= base - 1; r += pitch) {
        for (let q = c + 2; q <= c1 - 2; q += pitch) {
          const lit = cellRand(q * 131 + r, o.seed + 6) < (w.lit ?? 0.35);
          if (lit) { out.windows.push(wrapAt(q, strip.period), r); plot(strip, ctx, q, r, '■', 0.7, w.hue, 0.9, w.hot ?? 0.3); } else plot(strip, ctx, q, r, '·', 0.4, o.hue, o.tint ?? 0.4);
        }
      }
    }
    out.buildings.push({ c0: c, c1, top: peak });
    c = c1 + 1 + Math.round(gmin + (gmax - gmin) * cellRand(n, o.seed + 8));
    n++;
  }
  return out;
}

/**
 * A line of trees on a ridge or a ground: firs (tiered cones) or round crowns, each a body with edge strokes.
 * @param {import('./depth.js').Strip} strip
 * @param {import('../ambient.js').SceneCtx} ctx
 * @param {{base: number | Int16Array, seed: number, spacing: number[], height: number[], kind?: 'fir' | 'round', ink: number, hue: number, tint?: number, solid?: number, snow?: boolean}} o `base` the row (or a row for each column) the trees stand on; with `snow` the boughs show bare paper in the light theme and pale cells in the dark one
 * @returns {{c: number, base: number, h: number}[]} the trees
 */
export function treeline(strip, ctx, o) {
  const trees = [], tint = o.tint ?? 0.6;
  scatter(strip, o.seed, o.spacing[0], o.spacing[1], (c, n, rnd) => {
    const h = Math.round(o.height[0] + (o.height[1] - o.height[0]) * rnd), base = typeof o.base === 'number' ? o.base : o.base[wrapAt(c, strip.period)] + 1, top = base - h;
    trees.push({ c, base, h });
    for (let k = 0; k < h; k++) {
      const r = top + k, half = o.kind === 'round' ? Math.max(0, Math.round((h / 2.2) * Math.sin(Math.PI * Math.min(1, (k + 1) / (h * 0.8))))) : Math.round(((k + 1) / h) * (h * 0.36) + (k % 3 === 2 ? 1 : 0));
      if (k < h - 1) strip.fill(c - half, r, c + half, r, o.solid ?? 0.1, o.hue);
      if (half === 0) { plot(strip, ctx, c, r, k === 0 ? '^' : '|', o.ink, o.hue, tint); continue; }
      for (let q = c - half + 1; q < c + half; q++) {
        if (o.snow && k % 3 === 2 && cellRand(q + r * 53, o.seed + 2) < 0.4) { if (ctx.dark) plot(strip, ctx, q, r, '∘', 0.5, 0.2, 0, 0.25); else strip.put(q, r, ctx.BLANK, 0); } else plot(strip, ctx, q, r, k % 3 === 2 ? '▒' : '░', o.ink * 0.8, o.hue, tint * 0.7);
      }
      plot(strip, ctx, c - half, r, '/', o.ink, o.hue, tint); plot(strip, ctx, c + half, r, '\\', o.ink, o.hue, tint);
    }
    plot(strip, ctx, c, base, '|', o.ink, o.hue, tint);
  });
  return trees;
}

/**
 * Wisps of mist: short runs of dash glyphs in the rows r0 to r1, densest in the middle row, to soften where a layer meets the one behind it.
 * @param {import('./depth.js').Strip} strip
 * @param {import('../ambient.js').SceneCtx} ctx
 * @param {{r0: number, r1: number, density: number, seed: number, ink: number, hue: number, tint?: number, run?: number[]}} o `run` the length of a wisp in cells, [min, max]
 */
export function haze(strip, ctx, o) {
  const [lo, hi] = o.run ?? [4, 14], mid = (o.r0 + o.r1) / 2, half = Math.max(1, (o.r1 - o.r0) / 2);
  for (let r = o.r0; r <= o.r1; r++) {
    const e = 1 - Math.abs(r - mid) / half;
    scatter(strip, o.seed + r * 5, 3, 20, (c, n, rnd) => {
      if (rnd > o.density * e) return;
      const len = Math.round(lo + (hi - lo) * cellRand(n, o.seed + r));
      for (let j = 0; j < len; j++) plot(strip, ctx, c + j, r, j % 4 === 3 ? '~' : '-', o.ink * (0.6 + 0.4 * Math.sin((Math.PI * (j + 0.5)) / len)), o.hue, o.tint ?? 0.4);
    });
  }
}

/**
 * Stars as sparse dots in the rows r0 to r1, a few brighter.
 * @param {import('./depth.js').Strip} strip
 * @param {import('../ambient.js').SceneCtx} ctx
 * @param {{r0: number, r1: number, density: number, seed: number, ink: number, hue: number, tint?: number}} o
 * @returns {number[]} the stars as column, row pairs
 */
export function stars(strip, ctx, o) {
  const list = [];
  for (let r = o.r0; r <= o.r1; r++) {
    for (let c = 0; c < strip.period; c++) {
      const v = cellRand(r * strip.period + c, o.seed);
      if (v >= o.density) continue;
      list.push(c, r);
      plot(strip, ctx, c, r, v < o.density * 0.12 ? '+' : '·', o.ink, o.hue, o.tint ?? 0.3, v < o.density * 0.06 ? 0.4 : 0);
    }
  }
  return list;
}

/**
 * A sun or moon: a disc of glyphs with a halo of soft heights around it.
 * @param {import('./depth.js').Strip} strip
 * @param {import('../ambient.js').SceneCtx} ctx
 * @param {{c: number, r: number, radius: number, hue: number, hot: number, glyph?: string, halo?: number}} o
 */
export function celestial(strip, ctx, o) {
  const reach = o.radius + (o.halo ?? 3.5);
  for (let r = Math.floor(o.r - reach); r <= o.r + reach; r++) {
    for (let c = Math.floor(o.c - reach * 1.6); c <= o.c + reach * 1.6; c++) {
      const d = Math.hypot((c - o.c) / 1.6, r - o.r);
      if (d <= o.radius) plot(strip, ctx, c, r, o.glyph ?? '●', 0.6, o.hue, 0.9, o.hot);
      else if (d < reach && r >= 0 && r < strip.rows) {
        const i = r * strip.period + strip.wrap(c), e = 1 - (d - o.radius) / (o.halo ?? 3.5);
        strip.amp[i] = Math.max(strip.amp[i], 0.12 * e); strip.tint[i] = 0.6 * e; strip.hue[i] = o.hue;
      }
    }
  }
}

/**
 * Clear a rectangle of a strip (body, glyphs, heights), for a shape that is drawn over what is under it.
 * @param {import('./depth.js').Strip} strip
 * @param {number} c0
 * @param {number} r0
 * @param {number} c1
 * @param {number} r1
 */
export function erase(strip, c0, r0, c1, r1) {
  for (let r = Math.max(r0, 0); r <= Math.min(r1, strip.rows - 1); r++) {
    for (let c = c0; c <= c1; c++) { const i = r * strip.period + strip.wrap(c); strip.amp[i] = strip.glyph[i] = strip.ink[i] = strip.tint[i] = strip.hot[i] = strip.solid[i] = 0; }
  }
}

/**
 * Draw rows of characters with their top left cell at (c0, r0) and a body under each row from its first to its last
 * glyph, so that the shape hides what is behind it. A space leaves the cell as it is (and a space between glyphs is body).
 * @param {import('./depth.js').Strip} strip
 * @param {import('../ambient.js').SceneCtx} ctx
 * @param {number} c0
 * @param {number} r0
 * @param {string[]} rows
 * @param {{ink: number, hue: number, tint?: number, hot?: number, solid?: number}} o
 */
export function sprite(strip, ctx, c0, r0, rows, o) {
  rows.forEach((row, k) => {
    const first = row.search(/\S/);
    if (first < 0) return;
    const last = row.length - 1 - [...row].reverse().findIndex((ch) => ch !== ' ');
    strip.fill(c0 + first, r0 + k, c0 + last, r0 + k, o.solid ?? 0.12, o.hue);
    for (let j = first; j <= last; j++) if (row[j] !== ' ') plot(strip, ctx, c0 + j, r0 + k, row[j], o.ink, o.hue, o.tint ?? 0.6, o.hot ?? 0);
  });
}
