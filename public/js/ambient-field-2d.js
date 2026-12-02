// ── ambient-field-2d ── the glyph-field renderer for browsers without WebGL ─────
// The same two byte textures as the WebGL renderer (ambient-field.js), drawn with Canvas 2D; a full-page scene
// is 45,000 cells, most of them dead or unchanged. A frame has
// two passes. The first works the shader's per-pixel colour model out once per cell on the CPU and boils
// the cell down to three integers: the colour bucket and alpha step of its glyph, which glyph of the atlas
// it is, and the colour bucket and alpha step of its crest. The second draws only the cells whose integers
// changed since the last frame (clearing each first), or the whole field when most of it changed. So a
// cell that shows nothing costs one byte test, a still part of a scene costs nothing to draw, and the
// cost of a frame follows what moves, not the size of the canvas. A glyph is white in the atlas and is
// coloured through a small cache of tinted copies of it, one per colour (5 bits a channel, least recently
// used out first); the alpha of a cell is the canvas's `globalAlpha`, in steps of 1/32, and the overall
// alpha of the frame is the canvas's CSS opacity, so a fade redraws nothing. Nothing is allocated in a
// frame (but the opacity string while a fade runs), and every blit is a whole-pixel copy of one cell.
// A layered scene (depth layers, scenes/depth.js) is drawn differently: each layer is rasterised once into an
// offscreen canvas of its own (when it is painted again, or when the colours or the calm level change), and a
// frame lays the layers over each other from the farthest, each shifted by its offset in whole device px with
// two copies for the wrap. A cell with a body first clears what is behind it. The cover of the page (the
// keep-clear mask and the presence) is applied to the finished layers at once, with a mask the size of the
// grid, and the cells of the screen's own layer (actors, particles) are drawn over them, with no memory of the
// last frame.
// What it keeps and what it simplifies, against the shader:
//   kept: the ramp from the height and its light, explicit glyphs, the 3 x 3 letters, the fog ink, the
//   accent bands of the palette coordinate, the crest colour (white-hot in dark, a deep accent in light),
//   the cover (keep-clear mask and dithered edge) and the overall alpha (as the canvas's opacity, which
//   a copy of the canvas's pixels, such as the About page's, does not see).
//   simplified: the fog ink and the accent are mixed into one colour per cell before the glyph is drawn
//   (the shader mixes them per pixel, which only differs on a glyph's anti-aliased edge); the halo of a
//   crest cell is one faint copy of its glyph, magnified 1.4 times and cut off at the cell's edge, instead
//   of four copies moved by one pixel; colours are quantised to 5 bits and alphas to 1/32.
import { GLYPHS, LETTER_BASE, BLANK, buildAtlas } from './ambient-field.js';

const BITS = 5, TOP = (1 << BITS) - 1; // colour buckets: 32 levels a channel
const MAX_TINTS = 96; // tinted atlas copies kept (a full-page scene uses up to about 65 colours); at about 0.25 MB each at a pixel ratio of 2
const STEPS = 32; // alpha steps
const HALO = 1.4; // the halo glyph's size against the cell
const EASE = Float32Array.from({ length: 256 }, (_, i) => 1 - (1 - i / 255) ** 2.8); // the shader's `ease`, by byte
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const level = (a) => (a < 0.05 ? 0 : a < 0.14 ? 1 : a < 0.28 ? 2 : a < 0.46 ? 3 : a < 0.65 ? 4 : 5);

/**
 * The Canvas 2D renderer of a glyph field on a canvas, or null when the canvas has no 2D context. The
 * same interface as `createRenderer` of ambient-field.js.
 * @param {HTMLCanvasElement} canvas
 * @returns {{ layout(l: import('./ambient-field.js').RenderLayout): void, planes(list: {cols: number, rows: number}[]): void, draw(f: import('./ambient-field.js').RenderFrame): void } | null}
 */
export function createRenderer2d(canvas) {
  const g = canvas.getContext('2d');
  if (!g) return null;
  let current = null, atlas = null, tints = [], frameNo = 0, lastAlpha = -1, lastTo = null, shown = -1, sets = [], cover = null;
  // per cell: ink = colour bucket << 6 | alpha step (0 for no glyph); src = atlas row << 12 | atlas column; crest like ink
  const makeSigs = (n) => ({ ink: new Int32Array(n), src: new Int32Array(n), crest: new Int32Array(n) });
  let cur = makeSigs(0), prev = makeSigs(0), dirty = new Int32Array(0);
  const byKey = new Array(1 << (3 * BITS)).fill(null);
  const accent = new Float32Array(3), crest = new Float32Array(3);

  // the tinted copy of the atlas for a colour bucket, painted again over the least recently used one when it is missing
  const tinted = (key) => {
    let e = byKey[key];
    if (!e) {
      if (tints.length < MAX_TINTS) {
        const c = document.createElement('canvas');
        c.width = atlas.width; c.height = atlas.height;
        e = { key, used: 0, canvas: c, g: c.getContext('2d') };
        tints.push(e);
      } else {
        e = tints[0];
        for (let i = 1; i < tints.length; i++) if (tints[i].used < e.used) e = tints[i];
        byKey[e.key] = null;
      }
      e.key = key; byKey[key] = e;
      const t = e.g, to255 = (v) => Math.round((v * 255) / TOP);
      t.globalCompositeOperation = 'copy';
      t.drawImage(atlas, 0, 0);
      t.globalCompositeOperation = 'source-in';
      t.fillStyle = `rgb(${to255(key >> (2 * BITS))},${to255((key >> BITS) & TOP)},${to255(key & TOP)})`;
      t.fillRect(0, 0, atlas.width, atlas.height);
    }
    e.used = frameNo;
    return e.canvas;
  };
  const bucket = (r, gr, b) => (Math.round(r * TOP) << (2 * BITS)) | (Math.round(gr * TOP) << BITS) | Math.round(b * TOP);
  const setAlpha = (to, a) => { if (to !== lastTo || a !== lastAlpha) { to.globalAlpha = a; lastAlpha = a; lastTo = to; } };

  // the accent of a palette coordinate: flat bands with narrow joins at .4, .6 and .8
  const accentAt = (v, acc) => {
    accent.set(acc[0]);
    for (let i = 1; i < 4; i++) {
      const t = smooth(0.38 + 0.2 * (i - 1), 0.42 + 0.2 * (i - 1), v);
      if (t <= 0) break;
      for (let k = 0; k < 3; k++) accent[k] += (acc[i][k] - accent[k]) * t;
    }
  };

  // draws a cell, whose top-left corner is (x, y), from its integers, on the canvas `to`
  const blit = (to, ink, tip, src, x, y) => {
    const { cell: s } = current;
    const sx = (src & 4095) * s, sy = (src >> 12) * s;
    if (ink) { setAlpha(to, (ink & 63) / STEPS); to.drawImage(tinted(ink >> 6), sx, sy, s, s, x, y, s, s); }
    if (!tip) return;
    const c = tinted(tip >> 6), a = (tip & 63) / STEPS;
    if (!sy) { // a halo around a glyph; letters have none
      const inner = s / HALO, edge = (s - inner) / 2;
      setAlpha(to, 0.2 * a);
      to.drawImage(c, sx + edge, edge, inner, inner, x, y, s, s);
    }
    setAlpha(to, 0.75 * a);
    to.drawImage(c, sx, sy, s, s, x, y, s, s);
  };

  // the integers of cell i for this frame, in `cur`; true when it shows something
  let data0 = null, data1 = null, ink = null, hot = null, acc = null, dark = false, gain = 0, inkKey = 0;
  const shade = (i) => {
    cur.ink[i] = cur.src[i] = cur.crest[i] = 0;
    const o = i * 4, cover = data0[o + 3];
    if (!cover) return false;
    const k = cover / 255, slot = data1[o];
    if (slot === BLANK) return false;
    let src, baseA, lit = data1[o + 2] / 255, light = 0;
    if (slot >= LETTER_BASE) {
      const lx = (i % current.cols) & 3, ly = ((i / current.cols) | 0) & 3;
      if (!lx || !ly || slot > LETTER_BASE + 25) return false;
      src = (ly << 12) | ((slot - LETTER_BASE) * 3 + lx - 1);
      baseA = EASE[data1[o + 1]];
    } else if (slot) {
      if (slot > GLYPHS.length) return false;
      src = slot - 1;
      baseA = EASE[data1[o + 1]];
    } else {
      const lvl = level(data0[o] / 255);
      if (!lvl) return false;
      src = lvl - 1;
      baseA = 0.24 + 0.08 * lvl;
      if (lvl >= 3) { const facing = data0[o + 1] / 255; light = facing * facing * gain; if (light > lit) lit = light; }
    }
    accentAt(data0[o + 2] / 255, acc);
    const a1 = baseA * k, a2 = EASE[Math.round(clamp01(lit) * 255)] * k, a = a1 + a2 - a1 * a2, step = Math.round(a * STEPS);
    if (step) {
      // the fog ink under the accent, as one colour
      const w = a2 / a;
      cur.ink[i] = ((a2 < 0.004 ? inkKey : bucket(ink[0] + (accent[0] - ink[0]) * w, ink[1] + (accent[1] - ink[1]) * w, ink[2] + (accent[2] - ink[2]) * w)) << 6) | step;
    }
    const glow = Math.max(smooth(0.6, 1, light), data1[o + 3] / 255), tip = Math.round(glow * k * STEPS);
    if (tip) {
      for (let c = 0; c < 3; c++) crest[c] = dark ? accent[c] + (hot[c] - accent[c]) * 0.8 : accent[c] * 0.55;
      cur.crest[i] = (bucket(crest[0], crest[1], crest[2]) << 6) | tip;
    }
    if (!step && !tip) return false;
    cur.src[i] = src;
    return true;
  };


  // ── depth layers ──
  // the integers of a layer's cell (offset `o` of its planes, column `c`, row `r`) in `out`: colour bucket and alpha step of the glyph, atlas place, colour bucket and alpha step of the crest; false when it shows no glyph
  const out = new Int32Array(3), wash = new Float32Array(3);
  const shadePlane = (d0, d1, o, c, r, f, taken) => {
    const slot = d1[o];
    if (!slot || slot === BLANK) return false;
    let src;
    if (slot >= LETTER_BASE) {
      const lx = c & 3, ly = r & 3;
      if (!lx || !ly || slot > LETTER_BASE + 25) return false;
      src = (ly << 12) | ((slot - LETTER_BASE) * 3 + lx - 1);
    } else if (slot <= GLYPHS.length) src = slot - 1;
    else return false;
    const m = 1 - taken;
    accentAt(d0[o + 1] / 255, f.acc);
    const a1 = EASE[d1[o + 1]] * m, a2 = EASE[d1[o + 2]] * (1 - f.calm[0] * taken) * m, a = a1 + a2 - a1 * a2, step = Math.round(a * STEPS);
    out[0] = out[1] = out[2] = 0;
    if (step) {
      const w = a2 / a;
      out[0] = (bucket(f.ink[0] + (accent[0] - f.ink[0]) * w, f.ink[1] + (accent[1] - f.ink[1]) * w, f.ink[2] + (accent[2] - f.ink[2]) * w) << 6) | step;
    }
    const tip = Math.round((d1[o + 3] / 255) * (1 - f.calm[1] * taken) * m * STEPS);
    if (tip) {
      for (let k = 0; k < 3; k++) crest[k] = f.dark ? accent[k] + (f.hot[k] - accent[k]) * 0.8 : accent[k] * 0.55;
      out[2] = (bucket(crest[0], crest[1], crest[2]) << 6) | tip;
    }
    if (!step && !tip) return false;
    out[1] = src;
    return true;
  };

  // a layer's offscreen canvas, painted again: the body washes first, then the glyphs
  const rasterise = (p, set, f, step) => {
    const { cell: s } = current, [r0, last] = p.span, r1 = Math.min(last, p.limit - 1), taken = (o) => (p.base0[o + 2] / 255) * (1 - step / 4);
    set.rows = r1 - r0 + 1; set.first = r0;
    if (set.rows < 1) { set.art = null; return; }
    if (!set.art) { set.art = document.createElement('canvas'); set.g = set.art.getContext('2d'); }
    const t = set.g;
    if (set.art.width !== p.cols * s || set.art.height !== set.rows * s) { set.art.width = p.cols * s; set.art.height = set.rows * s; } else t.clearRect(0, 0, set.art.width, set.art.height);
    lastTo = null;
    const d0 = p.base0, d1 = p.base1;
    for (let r = r0; r <= r1; r++) {
      let from = -1, key = '';
      for (let c = 0; c <= p.cols; c++) {
        const o = (r * p.cols + c) * 4, body = c < p.cols && d0[o] ? d0[o] / 255 * (1 - taken(o)) : 0;
        accentAt(c < p.cols ? d0[o + 1] / 255 : 0, f.acc);
        const next = body > 0 ? `rgba(${Math.round(accent[0] * 255)},${Math.round(accent[1] * 255)},${Math.round(accent[2] * 255)},${body.toFixed(3)})` : '';
        if (next !== key) {
          if (key) { t.fillStyle = key; t.fillRect(from * s, (r - r0) * s, (c - from) * s, s); }
          key = next; from = c;
        }
      }
      for (let c = 0; c < p.cols; c++) {
        const o = (r * p.cols + c) * 4;
        if (shadePlane(d0, d1, o, c, r, f, taken(o))) blit(t, out[0], out[2], out[1], c * s, (r - r0) * s);
      }
    }
  };

  // the cells of a layer that a body covers, as rectangles (columns c0 to c1, rows r0 to r1), made from the runs of its rows
  const blockRects = (runs, limit) => {
    const rects = [], open = new Map();
    for (let k = 0; k < runs.length; k += 3) {
      const row = runs[k + 1];
      if (row >= limit) break;
      const key = `${runs[k]},${runs[k + 2]}`, up = open.get(key);
      if (up && up.r1 === row - 1) up.r1 = row; else { const rect = { c0: runs[k], c1: runs[k + 2], r0: row, r1: row }; rects.push(rect); open.set(key, rect); }
    }
    return rects;
  };

  // the wash of a body cell as a CSS colour, by palette coordinate and alpha byte
  const washes = new Map();
  let washKey = '';
  const washOf = (hue, a, f) => {
    const key = (hue << 8) | a;
    let v = washes.get(key);
    if (!v) { accentAt(hue / 255, f.acc); v = `rgba(${Math.round(accent[0] * 255)},${Math.round(accent[1] * 255)},${Math.round(accent[2] * 255)},${(a / 255).toFixed(3)})`; washes.set(key, v); }
    return v;
  };

  // the live cells of a layer: each clears its cell, shows the body under it and its glyph; a cell wholly over cover that is gone is not drawn
  const drawLive = (p, f, x0, ox, oy, span) => {
    const { cell: s, cols, rows } = current, taken = f.surge, cov = f.data0;
    for (let n = 0; n < p.liveN; n++) {
      const i = p.liveIdx[n], c = i % p.cols, r = (i / p.cols) | 0, o = i * 4, y = oy + r * s, row = r;
      if (r >= p.limit) continue;
      const x = ox + (((c * s - x0) % span) + span) % span;
      for (const px of [x, x - span]) {
        if (px + s <= 0 || px >= g.canvas.width) continue;
        const left = Math.floor((px - ox) / s), right = Math.floor((px + s - 1 - ox) / s);
        if (row < 0 || row >= rows || ((left < 0 || left >= cols || !cov[(row * cols + left) * 4 + 3]) && (right < 0 || right >= cols || !cov[(row * cols + right) * 4 + 3]))) continue;
        g.clearRect(px, y, s, s);
        if (p.cur0[o]) {
          setAlpha(g, 1);
          g.fillStyle = washOf(p.cur0[o + 1], Math.round(p.cur0[o] * (1 - (p.cur0[o + 2] / 255) * (1 - taken))), f);
          g.fillRect(px, y, s, s);
        }
        if (shadePlane(p.cur0, p.cur1, o, c, r, f, (p.cur0[o + 2] / 255) * (1 - taken))) { lastTo = null; blit(g, out[0], out[2], out[1], px, y); }
      }
    }
  };

  // one frame of a layered scene
  const drawLayers = (f) => {
    const { cols, rows, cell: s, origin: [ox, oy] } = current, width = canvas.width, step = Math.round(f.surge * 4);
    ({ data0, data1, ink, hot, acc, dark } = f);
    if (washKey !== f.key) { washes.clear(); washKey = f.key; }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; lastTo = null;
    g.clearRect(0, 0, width, canvas.height);
    // the rows that a layer need not draw: from where a nearer layer has a body in every column
    let limit = rows;
    for (let k = f.planes.length - 1; k >= 0; k--) { f.planes[k].limit = limit; limit = Math.min(limit, f.planes[k].full); }
    f.planes.forEach((p, k) => {
      const set = sets[k], span = p.cols * s;
      if (set.version !== p.version || set.step !== step || set.key !== f.key || set.limit !== p.limit) { rasterise(p, set, f, step); set.version = p.version; set.step = step; set.key = f.key; set.limit = p.limit; set.rects = blockRects(p.blocks, p.limit); }
      for (const rect of set.rects) {
        const w = (rect.c1 - rect.c0 + 1) * s, x = ox + ((((rect.c0 * s - p.offset) % span) + span) % span) - span;
        for (let t = x; t < width; t += span) if (t + w > 0) g.clearRect(t, oy + rect.r0 * s, w, (rect.r1 - rect.r0 + 1) * s);
      }
      setAlpha(g, 1); // the live cells of the layer before left the canvas at their own alpha
      if (set.art) for (let t = ox - p.offset - span; t < width; t += span) if (t + span > 0) g.drawImage(set.art, t, oy + set.first * s);
      if (p.liveN) drawLive(p, f, p.offset, ox, oy, span);
    });
    // the cover of the page: what is not wholly open thins the layers, cell by cell
    cover.data.fill(0);
    for (let i = 0, n = cols * rows; i < n; i++) cover.data[i * 4 + 3] = f.data0[i * 4 + 3];
    cover.g.putImageData(cover.image, 0, 0);
    setAlpha(g, 1); // the cover keeps its cells at full strength: `destination-in` scales what it keeps by the canvas's alpha
    g.globalCompositeOperation = 'destination-in';
    g.imageSmoothingEnabled = false;
    g.drawImage(cover.canvas, ox, oy, cols * s, rows * s);
    g.globalCompositeOperation = 'source-over';
    gain = f.lit * (1.45 + 0.4 * f.solved + 0.45 * (f.dark ? 1 : 0));
    inkKey = bucket(f.ink[0], f.ink[1], f.ink[2]);
    for (let row = 0, i = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++, i++) if (shade(i)) blit(g, cur.ink[i], cur.crest[i], cur.src[i], ox + col * s, oy + row * s);
    }
  };

  // a new canvas bitmap is empty: nothing counts as drawn
  const forget = () => prev.ink.fill(-1);
  canvas.addEventListener('contextrestored', forget);

  return {
    layout(l) {
      current = l;
      atlas = buildAtlas(l);
      tints = [];
      byKey.fill(null);
      const n = l.cols * l.rows;
      cur = makeSigs(n); prev = makeSigs(n); dirty = new Int32Array(n);
      const mask = document.createElement('canvas');
      mask.width = l.cols; mask.height = l.rows;
      const mg = mask.getContext('2d'), image = mg.createImageData(l.cols, l.rows);
      cover = { canvas: mask, g: mg, image, data: image.data };
      sets = sets.map(() => ({ version: -1, step: -1, key: null, limit: -1, art: null }));
      forget();
    },
    planes(list) {
      sets = list.map(() => ({ version: -1, step: -1, key: null, limit: -1, art: null }));
      if (!list.length) forget();
    },
    draw(f) {
      if (!current) return;
      if (f.alpha <= 0) { g.clearRect(0, 0, canvas.width, canvas.height); forget(); canvas.style.opacity = shown = 0; return; }
      frameNo++;
      const { cols, rows, cell: s, origin: [ox, oy] } = current;
      if (f.planes?.length) {
        const shownAlpha = Math.round(f.alpha * 100) / 100;
        if (shownAlpha !== shown) canvas.style.opacity = shown = shownAlpha;
        drawLayers(f);
        return;
      }
      ({ data0, data1, ink, hot, acc, dark } = f);
      gain = f.lit * (1.45 + 0.4 * f.solved + 0.45 * (f.dark ? 1 : 0));
      inkKey = bucket(f.ink[0], f.ink[1], f.ink[2]);
      // the overall alpha is the canvas's own opacity, so a fade changes no cell
      const opacity = Math.round(f.alpha * 100) / 100;
      if (opacity !== shown) canvas.style.opacity = shown = opacity;
      let live = 0, changed = 0;
      for (let i = 0, n = cols * rows; i < n; i++) {
        if (shade(i)) live++;
        if (cur.ink[i] !== prev.ink[i] || cur.src[i] !== prev.src[i] || cur.crest[i] !== prev.crest[i]) dirty[changed++] = i;
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
      lastAlpha = -1; lastTo = null;
      if (changed * 2 > live) {
        // most of the field moved: clear it and draw every live cell
        g.clearRect(0, 0, canvas.width, canvas.height);
        for (let row = 0, i = 0; row < rows; row++) {
          for (let col = 0; col < cols; col++, i++) if (cur.ink[i] || cur.crest[i]) blit(g, cur.ink[i], cur.crest[i], cur.src[i], ox + col * s, oy + row * s);
        }
      } else {
        for (let k = 0; k < changed; k++) {
          const i = dirty[k], x = ox + (i % cols) * s, y = oy + ((i / cols) | 0) * s;
          if (prev.ink[i] || prev.crest[i]) g.clearRect(x, y, s, s);
          if (cur.ink[i] || cur.crest[i]) blit(g, cur.ink[i], cur.crest[i], cur.src[i], x, y);
        }
      }
      const last = cur; cur = prev; prev = last;
    },
  };
}
