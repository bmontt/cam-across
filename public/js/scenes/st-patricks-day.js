// ── st-patricks-day ── green country on the Irish coast after rain, seen from the side in six layers ──
// One valley, from the clouds down to the meadow. The sky holds banks of cloud, a pale gold sun and a wide
// rainbow in gold, olive and teal that stands behind the mountains and comes and goes over minutes. Far back
// runs a teal range of sea cliffs in mist. In front of it roll hills cut into a patchwork of fields by
// hedges, each field its own green or gold, with clumps of trees, watch towers and a ruined abbey whose gable
// window stands open to the sky. Nearer lies the village on a green slope: whitewashed cottages under
// thatch, each of its own width, with lit windows and chimney smoke, a pub with a green front, a hanging
// sign and a warm lit door, and stone-walled fields where small sheep graze. Then the pasture: a dry-stone
// wall along its crest, broad trees, gorse in flower, larger sheep, a stone bridge of two arches over a
// stream, a high cross and a round tower with a cone cap that rises a third of the page. Along the bottom
// runs the meadow: long grass, clover, gold flowers, fence posts, and a great oak that rises through half the
// page. Every layer is a solid body down to where the next one covers it, paler and softer the farther
// away, and drifts sideways at its own speed, the far ones slowest, wrapping. Clover leaves tumble over the
// page on the wind; now and then a hare runs along the meadow or a skein of geese crosses the sky. A typed
// letter lets a few clovers loose under its column, a finished entry brightens the rainbow and lights every
// window, Check and Reveal make gold glint in the fields, and a solve showers gold and clover over the
// whole sky under the full rainbow; the rainbow and the glints stay afterwards. Reduced motion shows the
// valley without drift.
import { cellRand } from '../ascii.js';
import { clamp, smooth, plot, yOf, baseRow, unit, wrapNoise, ridge, ground, treeline, haze, celestial, scatter, sprite } from './kit.js';

const GREEN = 0.2, GOLD = 0.5, TEAL = 0.7, OLIVE = 0.9; // the accents of the day
const LEAF_HUES = [GREEN, OLIVE, TEAL, GREEN, OLIVE, GOLD];
const BOW = [GOLD, OLIVE, TEAL]; // the bands of the rainbow, outside in
const BOW_LIFE = 1.6, GLINT_LIFE = 1.4, SOLVE_LIFE = 3, HARE_LIFE = 16, GEESE_LIFE = 30, EVENT_EVERY = 58; // seconds
const MAX_LEAVES = 80;
const PERIOD = { peaks: 560, hills: 500, village: 460, pasture: 420, meadow: 380 }; // the least width of each strip in cells
const WATCH = [' _^_ ', ' |■| ', ' | | ', ' |·| ', '_| |_'];
const CROSS = ['   []   ', ' _(||)_ ', '[_ ++ _]', '  (||)  ', '   ||   ', '   ||   ', '   ||   ', '   ||   ', '  _||_  ', ' [____] '];
const SHEEP = [
  [' ░░░░░  ', '░░░░░░░●', '░░░░░░░ ', ' |   |  '],
  ['  ░░░░░ ', '●░░░░░░░', ' ░░░░░░░', '  |   | '],
  [' ░░░░░░ ', '░░░░░░░░', '●░░░░░░ ', '  |  |  '],
];
const PUB_SIGN = ['  |==(O)', '  |  ░░░'];
const HARE = [["   ''", '~▒▒▒●', '/  \\ '], ["   ''", '~▒▒▒●', ' \\/  ']];

// a column in the visible part of a side margin, `f` of the way across it (0 at the content, 1 at the page edge), so that a landmark stands in view; `fallback` when the page has no margin. The right margin starts at the board's edge, so the visible part is taken to be as wide as the left one
const lane = (ctx, side, f, fallback) => {
  const { left, right } = ctx.margins, w = left.c1 - left.c0;
  return w < 6 ? fallback : side === 'left' ? Math.round(left.c0 + w * f) : Math.round(right.c1 - w * (1 - f));
};

// how much of its height a far layer keeps: a phone has no margins, so the far layers stand low in the band and leave the sky to show
const rise = (ctx) => (Math.max(ctx.margins.left.c1 - ctx.margins.left.c0, ctx.margins.right.c1 - ctx.margins.right.c0) < 5 ? 0.35 : 1);

let seq = 0, spawned = 0, bowAge = 9, glintAge = 9, solveAge = 9, eventAge = 99, eventAt = 20, eventCount = 0;
let panes = [], flues = [], spots = [], turf = null;

// a soft cloud: a few rows of dashes that swell in the middle, with a rounded outline
function cloud(strip, ctx, c, r, w, seed) {
  const rows = 2 + Math.round(cellRand(seed, 1) * 2);
  for (let k = 0; k < rows; k++) {
    const half = Math.round((w / 2) * (0.45 + 0.55 * Math.sin((Math.PI * (k + 1)) / (rows + 1))) * (0.8 + 0.4 * cellRand(seed + k, 2))), mid = c + Math.round((cellRand(seed + k, 3) - 0.5) * w * 0.3);
    for (let q = mid - half; q <= mid + half; q++) plot(strip, ctx, q, r + k, q === mid - half ? '(' : q === mid + half ? ')' : k === rows - 1 ? '_' : cellRand(q + k * 71, seed) < 0.3 ? '~' : '-', 0.34, TEAL, 0.5);
  }
}

function paintSky(strip, ctx) {
  const horizon = baseRow(ctx, 0.12), u = unit(ctx);
  for (let r = ctx.top; r < horizon + 4; r++) {
    const e = (r - ctx.top) / (horizon + 4 - ctx.top);
    for (let c = 0; c < strip.period; c++) if (cellRand(r * strip.period + c, 3) < 0.04 + 0.22 * e * e) { const i = r * strip.period + c; strip.amp[i] = 0.06 + 0.08 * e; strip.hue[i] = TEAL; strip.tint[i] = 0.5; }
  }
  scatter(strip, 5, 22, 60, (c, n, rnd) => cloud(strip, ctx, c, ctx.top + 1 + Math.round(rnd * Math.max(6, horizon - ctx.top - 12)), Math.round((14 + 22 * cellRand(n, 6)) * Math.max(0.7, u)), n * 17 + 7));
  celestial(strip, ctx, { c: Math.round(ctx.cols * 0.74), r: ctx.top + 5, radius: Math.round(3.5 * u), hue: GOLD, hot: ctx.dark ? 0.22 : 0.3, glyph: '○', halo: 7 });
}

function paintPeaks(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.12);
  ridge(strip, ctx, { base: base + 3, height: 34 * u * rise(ctx), size: 30, seed: 11, ink: 0.55, hue: TEAL, tint: 0.8, solid: 0.3, fade: 34, texture: 0.4, glyphs: ':.·' });
  haze(strip, ctx, { r0: base - 6, r1: base + 2, density: 0.45, seed: 13, ink: 0.35, hue: TEAL, run: [8, 26] });
}

// the patchwork of a slope: hedges that follow the crest in `bands` steps and cross walls between them, each field its own green or gold as a wash of body with a crop glyph on it
function fields(strip, ctx, crest, o) {
  const P = strip.period, line = (k, c) => crest[strip.wrap(c)] + o.first + Math.round(k * o.step + 2.4 * wrapNoise(c, P, o.seed + 20 + k, 18));
  for (let k = 0; k < o.bands; k++) {
    const walls = [];
    scatter(strip, o.seed + k, o.min, o.max, (c) => walls.push(c));
    for (let c = 0, seg = 0; c < P; c++) {
      while (seg < walls.length && walls[seg] <= c) seg++;
      const top = line(k, c), next = k === o.bands - 1 ? top + o.step : line(k + 1, c), wall = walls[seg - 1] === c, id = k * 37 + seg;
      const hue = LEAF_HUES[Math.floor(cellRand(id, o.seed + 1) * LEAF_HUES.length)], crop = o.crops[Math.floor(cellRand(id, o.seed + 2) * o.crops.length)], sown = 0.3 + 0.3 * cellRand(id, o.seed + 4);
      plot(strip, ctx, c, top, wall ? '+' : cellRand(c, o.seed + k) < 0.12 ? 'o' : '-', o.ink, o.hedge, 0.85);
      strip.fill(c, top, c, top, o.wash, o.hedge);
      if (wall) spots.push(c, top, o.layer);
      for (let r = top + 1; r < next; r++) {
        if (wall) { strip.fill(c, r, c, r, o.wash, o.hedge); plot(strip, ctx, c, r, r % 2 ? '|' : ':', o.ink * 0.9, o.hedge, 0.7); } else {
          strip.fill(c, r, c, r, o.wash, hue);
          if (cellRand(r * P + c, o.seed + 3) < sown) plot(strip, ctx, c, r, crop, o.ink * 0.9, hue, 0.8);
        }
      }
    }
  }
}

// a ruined abbey: a tall gable wall with a pointed window open to the sky, a nave wall whose top is broken, arches along it and a free-standing column
function abbey(strip, ctx, c, base, u) {
  const w = Math.round(14 * u) + 8, h = Math.round(20 * u) + 6, win = (w >> 1) | 1, mid = c + (w >> 1), nave = Math.round(22 * u) + 10, edge = { ink: 0.7, hue: TEAL, tint: 0.85 };
  strip.fill(c, base - h, c + w - 1, base, 0.44, TEAL);
  for (let r = base - h; r <= base; r++) { plot(strip, ctx, c, r, '|', edge.ink, edge.hue, edge.tint); plot(strip, ctx, c + w - 1, r, '|', edge.ink, edge.hue, edge.tint); for (let q = c + 1; q < c + w - 1; q++) if (cellRand(q * 41 + r, 72) < 0.3) plot(strip, ctx, q, r, r % 3 ? ':' : '-', 0.5, TEAL, 0.7); }
  for (let k = 0; k < (w >> 1) + 1; k++) { // the gable
    const half = (w >> 1) - k, r = base - h - 1 - k;
    if (half < 0) break;
    strip.fill(mid - half, r, mid + half, r, 0.44, TEAL);
    plot(strip, ctx, mid - half, r, half ? '/' : '^', edge.ink, edge.hue, edge.tint); if (half) plot(strip, ctx, mid + half, r, '\\', edge.ink, edge.hue, edge.tint);
  }
  const top = base - h + 3, wh = Math.round(h * 0.62);
  for (let k = 0; k < wh; k++) { // the window: an open pointed arch, so that the sky behind shows through
    const arch = k < win ? Math.round((win / 2) * Math.sqrt(1 - (1 - (k + 1) / win) ** 2)) : win >> 1, r = top + k;
    strip.solid[r * strip.period + strip.wrap(mid)] = 0;
    for (let q = mid - arch; q <= mid + arch; q++) { const i = r * strip.period + strip.wrap(q); strip.solid[i] = 0; strip.glyph[i] = 0; strip.ink[i] = 0; strip.amp[i] = 0; }
    plot(strip, ctx, mid - arch - 1, r, '(', 0.75, TEAL, 0.9); plot(strip, ctx, mid + arch + 1, r, ')', 0.75, TEAL, 0.9);
  }
  plot(strip, ctx, mid, top + (wh >> 1), '+', 0.7, TEAL, 0.9);
  for (let q = 0; q < nave; q++) { // the broken nave wall to the right
    const x = c + w + q, rise = Math.round(h * 0.5 * (0.5 + 0.5 * wrapNoise(x, strip.period, 74, 5)) * (1 - 0.5 * q / nave)), t = base - rise;
    strip.fill(x, t, x, base, 0.4, TEAL);
    plot(strip, ctx, x, t, q % 7 === 3 ? '^' : '_', edge.ink, edge.hue, edge.tint);
    if (q % 7 === 4) for (let r = t + 2; r < Math.min(base - 1, t + 5); r++) plot(strip, ctx, x, r, r === t + 2 ? 'o' : ':', 0.6, TEAL, 0.5);
    else if (cellRand(x * 3 + q, 75) < 0.28) plot(strip, ctx, x, t + 1 + (q % 3), '-', 0.5, TEAL, 0.7);
  }
  const col = c - Math.round(7 * u) - 3;
  for (let r = base - Math.round(h * 0.7); r <= base; r++) { strip.fill(col, r, col + 1, r, 0.4, TEAL); plot(strip, ctx, col, r, '|', edge.ink, edge.hue, edge.tint); plot(strip, ctx, col + 1, r, r % 2 ? ':' : '|', 0.6, TEAL, 0.7); }
}

function paintHills(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.3);
  spots = spots.filter((v, k) => spots[k - (k % 3) + 2] !== 0);
  const crest = ridge(strip, ctx, { base: base + 3, height: 18 * u * rise(ctx), size: 46, seed: 21, ink: 0.5, hue: OLIVE, tint: 0.75, solid: 0.34, fade: 30, texture: 0.12, glyphs: '.·' });
  fields(strip, ctx, crest, { first: 3, step: Math.max(3, Math.round(5 * u)), bands: 6, min: 9, max: 26, seed: 23, ink: 0.5, hedge: GREEN, wash: 0.34, crops: ',.:\'"', layer: 0 });
  treeline(strip, ctx, { base: crest, seed: 25, spacing: [5, 34], height: [Math.round(3 * u) + 1, Math.round(7 * u) + 1], kind: 'round', ink: 0.55, hue: GREEN, tint: 0.8, solid: 0.32 });
  for (const f of [0.64, 0.87]) {
    const c = Math.round(strip.period * f);
    sprite(strip, ctx, c, Math.max(crest[c], crest[c + 4]) - WATCH.length + 2, WATCH, { ink: 0.6, hue: TEAL, tint: 0.7, solid: 0.38 });
  }
  const at = lane(ctx, 'left', 0.5, Math.round(strip.period * 0.22));
  abbey(strip, ctx, at, Math.max(crest[at], crest[at + 12]) + 2, u);
}

// a whitewashed cottage under a thatched roof, with a chimney, a door and windows; it adds its windows and its chimney to the lists
function cottage(strip, ctx, c, base, w, h, seed) {
  const top = base - h, c1 = c + w - 1, roof = Math.max(2, Math.round(h * 0.6 + cellRand(seed, 5) * 2)), flue = cellRand(seed, 1) < 0.5 ? c + 2 : c1 - 3, door = c + 2 + Math.floor(cellRand(seed, 2) * (w - 6));
  strip.fill(c, top, c1, base, 0.4, GOLD);
  for (let r = top; r <= base; r++) { plot(strip, ctx, c, r, '|', 0.6, GOLD, 0.5); plot(strip, ctx, c1, r, '|', 0.6, GOLD, 0.5); }
  for (let k = 0; k < roof; k++) {
    const x0 = c - 1 + k, x1 = c1 + 1 - k, r = top - 1 - k;
    if (x1 - x0 < 3) break;
    strip.fill(x0, r, x1, r, 0.46, OLIVE);
    for (let q = x0; q <= x1; q++) plot(strip, ctx, q, r, q === x0 ? '/' : q === x1 ? '\\' : k === roof - 1 ? '_' : (q + k) % 3 ? '~' : '=', 0.6, OLIVE, 0.85);
  }
  strip.fill(flue, top - roof - 1, flue + 1, top - roof, 0.42, TEAL);
  plot(strip, ctx, flue, top - roof - 1, '[', 0.6, TEAL, 0.7); plot(strip, ctx, flue + 1, top - roof - 1, ']', 0.6, TEAL, 0.7);
  flues.push(flue, top - roof - 2);
  for (let r = Math.max(top + 1, base - 2); r <= base; r++) { plot(strip, ctx, door, r, '▓', 0.6, GREEN, 0.9); plot(strip, ctx, door + 1, r, '▓', 0.6, GREEN, 0.9); }
  for (let q = c + 2; q <= c1 - 2; q += 4) {
    if (q >= door - 1 && q <= door + 2) continue;
    panes.push(strip.wrap(q), top + 1);
    plot(strip, ctx, q, top + 1, '■', 0.75, GOLD, 0.95, ctx.dark ? 0.3 : 0.2);
  }
}

// the pub: a long green front under a slate roof with a hanging sign, many lit windows and a warm door
function pub(strip, ctx, c, base, u) {
  const w = Math.round(26 * u) + 10, h = Math.round(7 * u) + 4, c1 = c + w - 1, top = base - h, door = c + (w >> 1) - 1, roof = Math.round(h * 0.7) + 1;
  strip.fill(c, top, c1, base, 0.48, GREEN);
  for (let r = top; r <= base; r++) { plot(strip, ctx, c, r, '|', 0.75, GREEN, 0.9); plot(strip, ctx, c1, r, '|', 0.75, GREEN, 0.9); }
  for (let k = 0; k < roof; k++) {
    const x0 = c - 1 + k, x1 = c1 + 1 - k, r = top - 1 - k;
    if (x1 - x0 < 3) break;
    strip.fill(x0, r, x1, r, 0.5, TEAL);
    for (let q = x0; q <= x1; q++) plot(strip, ctx, q, r, q === x0 ? '/' : q === x1 ? '\\' : k === roof - 1 ? '_' : (q + k) % 4 ? '▒' : '▓', 0.7, TEAL, 0.85);
  }
  for (const f of [c + 3, c1 - 5]) { strip.fill(f, top - roof - 2, f + 1, top - roof - 1, 0.46, TEAL); plot(strip, ctx, f, top - roof - 2, '[', 0.7, TEAL, 0.8); plot(strip, ctx, f + 1, top - roof - 2, ']', 0.7, TEAL, 0.8); flues.push(f, top - roof - 3); }
  for (let q = c + 2; q <= c1 - 2; q += 4) {
    if (q >= door - 2 && q <= door + 3) continue;
    for (let r = top + 1; r <= Math.min(base - 2, top + 3); r++) { plot(strip, ctx, q, r, '■', 0.8, GOLD, 0.95, r === top + 2 ? (ctx.dark ? 0.35 : 0.25) : 0.1); if (r === top + 1) panes.push(strip.wrap(q), r); }
  }
  for (let r = base - 3; r <= base; r++) for (let q = door; q <= door + 2; q++) plot(strip, ctx, q, r, r === base - 3 ? '^' : '■', 0.85, GOLD, 0.95, ctx.dark ? 0.4 : 0.28);
  sprite(strip, ctx, c1 + 1, top, PUB_SIGN, { ink: 0.8, hue: GOLD, tint: 0.95, solid: 0.5 });
}

function paintVillage(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.55);
  panes = []; flues = [];
  spots = spots.filter((v, k) => spots[k - (k % 3) + 2] !== 1);
  const crest = ground(strip, ctx, { row: base, bumps: 8 * u, size: 52, seed: 31, ink: 0.6, hue: GREEN, tint: 0.75, solid: 0.4, fade: 32, texture: 0.14, glyphs: '.,' });
  fields(strip, ctx, crest, { first: 4, step: Math.max(4, Math.round(8 * u)), bands: 4, min: 16, max: 44, seed: 33, ink: 0.6, hedge: TEAL, wash: 0.42, crops: ',;"\':', layer: 1 });
  haze(strip, ctx, { r0: base - 7 * u, r1: base + 1, density: 0.4, seed: 34, ink: 0.4, hue: TEAL, run: [6, 22] });
  const inn = lane(ctx, 'right', 0.3, Math.round(strip.period * 0.6));
  scatter(strip, 35, 20, 52, (c, n, rnd) => {
    if (Math.abs(c - inn) < 34 * u + 14) return;
    const w = Math.round((10 + 9 * rnd) * Math.max(0.75, u)), h = Math.round((4 + 2 * cellRand(n, 36)) * Math.max(0.8, u));
    let low = 0;
    for (let q = c; q < c + w; q++) low = Math.max(low, crest[strip.wrap(q)]);
    if (n % 5 === 4) treeline(strip, ctx, { base: low + 1, seed: 40 + n, spacing: [strip.period, strip.period], height: [Math.round(9 * u) + 2, Math.round(14 * u) + 2], kind: 'round', ink: 0.5, hue: OLIVE, tint: 0.85, solid: 0.4 });
    else cottage(strip, ctx, c, low, w, h, n);
  });
  scatter(strip, 37, 9, 30, (c, n, rnd) => {
    const r = crest[c] + 3 + Math.round(rnd * 16 * u), left = n % 2;
    sprite(strip, ctx, c, r, [left ? '●░░░' : '░░░●', left ? " ' '" : "' ' "], { ink: 0.65, hue: GOLD, tint: 0.25, solid: 0.4 });
  });
  let low = 0;
  for (let q = inn; q < inn + 40; q++) low = Math.max(low, crest[strip.wrap(q)]);
  pub(strip, ctx, inn, low, u);
}

// a broad-leaved tree: a trunk and a crown whose outline is a row of lumps from its seed, so that no two are alike
function tree(strip, ctx, c, base, h, seed, o) {
  const crown = Math.round(h * 0.7), top = base - h, wide = h * (0.36 + 0.18 * cellRand(seed, 1)), lean = (cellRand(seed, 2) - 0.5) * h * 0.24, girth = h > 30 ? 1 : 0;
  for (let r = top + crown - 3; r <= base; r++) {
    strip.fill(c - girth, r, c + girth, r, o.solid, o.hue);
    for (let q = c - girth; q <= c + girth; q++) plot(strip, ctx, q, r, q === c && girth ? ':' : '|', o.ink, o.trunk, 0.7);
  }
  for (let k = 0; k < crown; k++) {
    const v = (k + 0.5) / crown, r = top + k, arc = v < 0.6 ? Math.sqrt(1 - (1 - v / 0.6) ** 2) : Math.sqrt(1 - 0.8 * ((v - 0.6) / 0.4) ** 2);
    const lump = seed * 13 + (k >> 1), x0 = c + Math.round(lean * (1 - v) - wide * arc * (0.74 + 0.42 * cellRand(lump, 3))), x1 = c + Math.round(lean * (1 - v) + wide * arc * (0.74 + 0.42 * cellRand(lump, 4)));
    strip.fill(x0, r, x1, r, o.solid, o.hue);
    for (let q = x0; q <= x1; q++) {
      const rnd = cellRand(q * 57 + r, seed + 5);
      if (q === x0 || q === x1) plot(strip, ctx, q, r, k === 0 ? '_' : q === x0 ? '(' : ')', o.ink, o.hue, 0.85);
      else if (rnd < o.bloom) plot(strip, ctx, q, r, rnd < o.bloom / 2 ? '*' : '°', o.ink, o.blossom, 0.9, 0.1);
      else if (rnd < 0.62) plot(strip, ctx, q, r, k === 0 ? '_' : o.leaves[Math.floor(cellRand(q + r * 31, seed + 6) * o.leaves.length)], o.ink * 0.8, cellRand(q >> 2, seed + r) < 0.25 ? o.shade : o.hue, 0.75);
    }
  }
}

// a round tower of stone with a cone cap, a raised door and slit windows
function roundTower(strip, ctx, c, base, w, h) {
  const top = base - h, c1 = c + w - 1, mid = c + (w >> 1), cap = Math.round(w * 0.9);
  strip.fill(c, top, c1, base, 0.46, TEAL);
  for (let r = top; r <= base; r++) {
    plot(strip, ctx, c, r, '|', 0.7, TEAL, 0.85); plot(strip, ctx, c1, r, '|', 0.65, TEAL, 0.8);
    for (let q = c + 1; q < c1; q++) if (cellRand(q * 41 + r, 71) < 0.3) plot(strip, ctx, q, r, r % 3 ? ':' : '-', 0.45, TEAL, 0.6);
  }
  for (let k = 0; k < cap; k++) {
    const half = Math.round((w / 2 + 0.5) * (1 - k / cap)), r = top - 1 - k;
    strip.fill(mid - half, r, mid + half, r, 0.48, TEAL);
    plot(strip, ctx, mid - half, r, half ? '/' : '^', 0.7, TEAL, 0.9);
    if (half) plot(strip, ctx, mid + half, r, '\\', 0.65, TEAL, 0.85);
  }
  for (let q = c; q <= c1; q++) plot(strip, ctx, q, top, '=', 0.65, TEAL, 0.85);
  for (let r = top + 3; r < base - 6; r += Math.max(5, h >> 2)) plot(strip, ctx, mid + ((r >> 1) % 2 ? 1 : -1), r, '■', 0.7, GOLD, 0.9, ctx.dark ? 0.2 : 0.12);
  for (let r = base - 5; r <= base - 3; r++) plot(strip, ctx, mid, r, '▓', 0.6, GREEN, 0.8);
}

// a stone bridge of two arches over a stream: a deck with a parapet, the piers and the water under the arches
function bridge(strip, ctx, c, base, u) {
  const span = Math.round(11 * u) + 6, pier = 3, w = 2 * span + 3 * pier, deck = Math.round(7 * u) + 4, top = base - deck, mid = c + pier + span + (pier >> 1);
  for (let q = c - 6; q < c + w + 6; q++) { // the stream
    for (let r = base - 1; r <= base + 3; r++) { strip.fill(q, r, q, r, 0.36, TEAL); plot(strip, ctx, q, r, r === base - 1 ? '~' : '~-'[(q + r) % 2], 0.6, TEAL, 0.85); }
  }
  strip.fill(c, top, c + w - 1, base, 0.46, TEAL);
  for (let q = c; q < c + w; q++) { plot(strip, ctx, q, top, '=', 0.75, TEAL, 0.9); plot(strip, ctx, q, top - 1, q % 4 === 0 ? '|' : '_', 0.7, TEAL, 0.85); }
  for (let q = c; q < c + w; q++) for (let r = top + 1; r < base; r++) if (cellRand(q * 31 + r, 76) < 0.3) plot(strip, ctx, q, r, r % 2 ? 'o' : '-', 0.5, TEAL, 0.7);
  for (const a0 of [c + pier, c + 2 * pier + span]) { // the two arches, open to the stream
    for (let q = 0; q < span; q++) {
      const lift = Math.round((deck - 3) * Math.sqrt(Math.max(0, 1 - ((q - (span - 1) / 2) / (span / 2)) ** 2)));
      for (let r = base - lift; r <= base; r++) { const i = r * strip.period + strip.wrap(a0 + q); strip.solid[i] = 0.18; strip.glyph[i] = 0; strip.ink[i] = 0; strip.amp[i] = 0; }
      plot(strip, ctx, a0 + q, base - lift - 1, lift ? '▒' : '_', 0.7, TEAL, 0.9);
    }
  }
  plot(strip, ctx, mid, top - 2, '*', 0.8, GOLD, 0.95, 0.2);
}

function paintPasture(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.8);
  const crest = ridge(strip, ctx, { base, height: 9 * u, size: 44, seed: 41, ink: 0.62, hue: GREEN, tint: 0.75, solid: 0.5, fade: 34, texture: 0.5, floor: 0.5, glyphs: ',.;"\'' });
  for (let c = 0; c < strip.period; c++) {
    if (wrapNoise(c, strip.period, 42, 30) > 0.78) continue; // a gap in the wall
    for (let k = 1; k <= 2; k++) { strip.fill(c, crest[c] - k, c, crest[c] - k, 0.42, TEAL); plot(strip, ctx, c, crest[c] - k, 'oO0()o'[Math.floor(cellRand(c * 3 + k, 43) * 6)], 0.65, TEAL, 0.6); }
  }
  const tall = lane(ctx, 'left', 0.4, Math.round(strip.period * 0.3)), high = lane(ctx, 'right', 0.15, Math.round(strip.period * 0.71)), span = lane(ctx, 'right', 0.5, Math.round(strip.period * 0.5));
  scatter(strip, 45, 34, 80, (c, n, rnd) => {
    if (Math.abs(c - tall) < 26 || Math.abs(c - high) < 16 || Math.abs(c - span) < 30 * u + 14) return;
    tree(strip, ctx, c, crest[c] + 1, Math.round((22 + 18 * rnd) * u), n + 3, { ink: 0.62, hue: n % 3 ? GREEN : OLIVE, shade: TEAL, trunk: GOLD, solid: 0.5, leaves: '░▒%&', bloom: 0, blossom: GOLD });
  });
  roundTower(strip, ctx, tall, crest[tall] + 1, Math.max(5, Math.round(8 * u)), Math.round(42 * u));
  sprite(strip, ctx, high, crest[high] - CROSS.length + 2, CROSS, { ink: 0.7, hue: TEAL, tint: 0.8, solid: 0.46 });
  bridge(strip, ctx, span, crest[span] + 5, u);
  scatter(strip, 47, 7, 26, (c, n, rnd) => { // gorse in flower
    const r = crest[c] + 4 + Math.round(rnd * 22 * u), w = 3 + (n % 4);
    if (c > span - 8 && c < span + 30 * u + 14 && r < crest[span] + 10) return;
    for (let k = 0; k < 2; k++) { strip.fill(c + k, r + k - 1, c + w - k, r + k - 1, 0.4, OLIVE); for (let q = c + k; q <= c + w - k; q++) plot(strip, ctx, q, r + k - 1, cellRand(q + k, n) < 0.45 ? '*' : '&', 0.65, cellRand(q + k, n) < 0.45 ? GOLD : OLIVE, 0.9, 0.08); }
  });
  scatter(strip, 49, 18, 46, (c, n, rnd) => sprite(strip, ctx, c, crest[c] + 5 + Math.round(rnd * 18 * u), SHEEP[n % 3], { ink: 0.7, hue: GOLD, tint: 0.25, solid: 0.42 }));
}

function paintMeadow(strip, ctx) {
  const u = unit(ctx);
  turf = ground(strip, ctx, { row: ctx.ground, bumps: 2.6, size: 18, seed: 51, ink: 0.65, hue: OLIVE, tint: 0.75, solid: 0.55, fade: 12, texture: 0.8, floor: 0.6, glyphs: ',;"\'|.' });
  const oak = lane(ctx, 'left', 0.55, Math.round(strip.period * 0.3));
  tree(strip, ctx, oak, ctx.ground + 2, Math.round(66 * u), 83, { ink: 0.72, hue: GREEN, shade: OLIVE, trunk: GOLD, solid: 0.5, leaves: '░▒&%', bloom: 0.08, blossom: GOLD });
  const clear = lane(ctx, 'right', 0.5, Math.round(strip.period * 0.7));
  scatter(strip, 55, 120, 190, (c, n, rnd) => { if (Math.abs(c - oak) > 60 * u + 10 && Math.abs(c - clear) > 44 * u + 6) tree(strip, ctx, c, ctx.ground + 2, Math.round((46 + 14 * rnd) * u), n + 61, { ink: 0.68, hue: GREEN, shade: OLIVE, trunk: GOLD, solid: 0.5, leaves: '░▒&%', bloom: 0.1, blossom: GOLD }); });
  for (let c = 0; c < strip.period; c++) { // long grass
    const h = 1 + Math.floor(3.5 * wrapNoise(c, strip.period, 52, 5) * cellRand(c, 53) + cellRand(c, 54));
    for (let k = 1; k <= h; k++) plot(strip, ctx, c, turf[c] - k, k === h ? '/|\\'[c % 3] : '|', 0.62, k % 2 ? GREEN : OLIVE, 0.85);
  }
  for (let c = 6; c < strip.period; c += 11) { // a fence of posts and one wire
    for (let k = 1; k <= 4; k++) plot(strip, ctx, c, turf[c] - k, k === 4 ? '^' : '|', 0.7, GOLD, 0.8);
    for (let q = 1; q < 11; q++) plot(strip, ctx, c + q, turf[c] - 3 + (q > 3 && q < 8 ? 1 : 0), '-', 0.45, GOLD, 0.6);
  }
  scatter(strip, 57, 5, 15, (c, n, rnd) => {
    const r = turf[c] - 2 - Math.round(rnd * 3) + (n % 3 === 0 ? 5 : 0);
    if (n % 4 === 3) { plot(strip, ctx, c, r, '*', 0.75, GOLD, 0.95, 0.2); plot(strip, ctx, c, r + 1, '|', 0.6, GREEN, 0.8); return; }
    sprite(strip, ctx, c, r, [' ● ', '●●●', ' | '], { ink: 0.7, hue: n % 2 ? GREEN : TEAL, tint: 0.9, solid: 0.3 });
  });
}

// the rainbow: three bands behind the mountains, faint or clear by the minute, full after a finished entry and after a solve
function liveSky(live, ctx) {
  const lit = bowAge < BOW_LIFE ? Math.sin((Math.PI * bowAge) / BOW_LIFE) : 0, s = clamp((ctx.still ? 0.6 : 0.45 + 0.3 * Math.sin(ctx.time * 0.021)) + 0.5 * lit + 0.5 * ctx.solved, 0, 1);
  if (s < 0.08) return;
  const cy = Math.max(baseRow(ctx, 0.12) + 2, ctx.bottom - 1), ry = Math.max(7, cy - ctx.top - 2), rx = ry * 1.8, cx = Math.round(ctx.cols * 0.42), n = Math.round(rx * 3.4);
  for (let b = 0; b < 6; b++) {
    const f = 1 - (b >> 1) * 0.08 - (b & 1) * 0.034;
    for (let k = 0; k <= n; k++) {
      const a = (Math.PI * k) / n;
      plot(live, ctx, Math.round(cx + rx * f * Math.cos(a)), Math.round(cy - ry * f * Math.sin(a)), b & 1 ? '·' : '∘', 0.55 * s, BOW[b >> 1], 0.95 * s, (ctx.dark ? 0.12 : 0.2) * s * s);
    }
  }
}

// gold glints at the corners of the fields of one layer: while Check or Reveal plays, and a few for good once the puzzle is solved
function glints(live, ctx, layer) {
  const flash = glintAge < GLINT_LIFE ? Math.sin((Math.PI * glintAge) / GLINT_LIFE) : 0;
  if (flash <= 0 && ctx.solved < 0.5) return;
  for (let k = 0; k < spots.length; k += 3) {
    if (spots[k + 2] !== layer) continue;
    const on = flash > 0 ? cellRand(k, 81) < 0.6 : Math.sin(ctx.time * 0.5 + k) > 0.55;
    if (on) plot(live, ctx, spots[k], spots[k + 1], '*', 0.7, GOLD, 1, 0.3 + 0.5 * flash);
  }
}

function liveHills(live, ctx) { glints(live, ctx, 0); }

// windows that go dark and light again one by one, and the smoke of the chimneys
function liveVillage(live, ctx) {
  const t = ctx.time, all = ctx.solved > 0.5 || bowAge < BOW_LIFE;
  for (let k = 0; k < panes.length; k += 2) {
    if (!all && Math.sin(t * 0.045 + cellRand(panes[k] * 97 + panes[k + 1], 61) * 6.28) < -0.1) plot(live, ctx, panes[k], panes[k + 1], '·', 0.4, GOLD, 0.4);
  }
  for (let k = 0; k < flues.length; k += 2) {
    for (let j = 0; j < 6; j++) plot(live, ctx, flues[k] + Math.round(Math.sin(t * 0.5 + j * 0.8 + flues[k]) * j * 0.45 + j * 0.5), flues[k + 1] - j, j < 2 ? '°' : j < 4 ? '∘' : '·', 0.5 - j * 0.06, TEAL, 0.2);
  }
  glints(live, ctx, 1);
}

// the hare that runs along the meadow from the left edge of the screen to the right
function liveMeadow(live, ctx) {
  if (ctx.still || eventAge >= HARE_LIFE || eventCount % 2 !== 1) return;
  const u = eventAge / HARE_LIFE, c = live.col(-30 + (ctx.width + 60) * u), art = HARE[Math.floor(eventAge * 6) % 2], hop = Math.floor(eventAge * 6) % 2;
  art.forEach((row, k) => { for (let j = 0; j < row.length; j++) if (row[j] !== ' ') plot(live, ctx, c + j, turf[live.wrap(c)] - 5 - hop + k, row[j], 0.8, GOLD, 0.5, row[j] === '●' ? 0.3 : 0); });
}

// a skein of geese in a V across the sky, over everything
function geese(layer, ctx) {
  if (eventAge >= GEESE_LIFE || eventCount % 2 !== 0 || eventCount === 0) return;
  const u = eventAge / GEESE_LIFE, env = smooth(0, 0.05, u) * smooth(1, 0.95, u), hc = Math.round(-16 + (ctx.cols + 32) * u), hr = ctx.top + 4 + Math.round(5 * u + Math.sin(u * 7));
  for (let k = 0; k < 7; k++) {
    const wing = Math.floor(eventAge * 3 + k * 0.4) % 2 ? '^' : '~';
    plot(layer, ctx, hc - k * 2, hr - k, wing, 0.6 * env, GOLD, 0.2);
    if (k) plot(layer, ctx, hc - k * 2, hr + k, wing, 0.6 * env, GOLD, 0.2);
  }
}

// clover leaves from a place on the page, flung up and sideways
function fling(ctx, x, y, n) {
  for (let i = 0; i < n; i++) { const k = ++seq; ctx.emit({ x: x + (cellRand(k, 1) - 0.5) * ctx.cell * 4, y, vx: (cellRand(k, 2) - 0.3) * 40, vy: -(30 + cellRand(k, 3) * 40), ph: cellRand(k, 4) * 6.28, hue: LEAF_HUES[k % 6], life: 0, flung: true }); }
}

/**
 * The scene of St. Patrick's Day.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'st-patricks-day',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'peaks', depth: 0.12, period: PERIOD.peaks, paint: paintPeaks },
    { id: 'hills', depth: 0.3, period: PERIOD.hills, paint: paintHills, live: liveHills },
    { id: 'village', depth: 0.55, period: PERIOD.village, paint: paintVillage, live: liveVillage },
    { id: 'pasture', depth: 0.8, period: PERIOD.pasture, paint: paintPasture },
    { id: 'meadow', depth: 1, period: PERIOD.meadow, paint: paintMeadow, live: liveMeadow },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') fling(ctx, Number.isFinite(d.x) ? d.x : ctx.width / 2, yOf(ctx, ctx.ground - 3), 4);
    else if (kind === 'word') { bowAge = 0; for (const f of [0.2, 0.5, 0.8]) fling(ctx, ctx.width * f, yOf(ctx, ctx.ground - 3), 5); }
    else if (kind === 'check' || kind === 'reveal') glintAge = 0;
    else if (kind === 'solve') {
      solveAge = 0; bowAge = 0; glintAge = 0;
      for (let i = 0; i < 130; i++) { const k = ++seq, coin = i % 3 === 0; ctx.emit({ x: cellRand(k, 1) * ctx.width, y: -cellRand(k, 2) * ctx.height * 0.5, vx: (cellRand(k, 3) - 0.5) * 16, vy: 70 + cellRand(k, 4) * 80, ph: cellRand(k, 5) * 6.28, hue: coin ? GOLD : LEAF_HUES[k % 6], life: 0, coin, shower: true }); }
    }
  },

  busy: () => bowAge < BOW_LIFE || glintAge < GLINT_LIFE || solveAge < SOLVE_LIFE || eventAge < (eventCount % 2 ? HARE_LIFE : GEESE_LIFE),

  paint(layer, ctx) {
    const dt = ctx.dt;
    bowAge += dt; glintAge += dt; solveAge += dt; eventAge += dt;
    if (!ctx.still && eventAge > (eventCount % 2 ? HARE_LIFE : GEESE_LIFE) && ctx.time >= eventAt) { eventCount++; eventAge = 0; eventAt = ctx.time + EVENT_EVERY * (0.7 + 0.6 * cellRand(eventCount, 9)); }
    geese(layer, ctx);
  },

  particles: {
    max: MAX_LEAVES,
    rate: 4,
    spawn(ctx) {
      const k = ++seq, first = spawned++ < MAX_LEAVES;
      return { x: first ? cellRand(k, 1) * ctx.width : -6 + cellRand(k, 1) * ctx.width * 0.8, y: first ? cellRand(k, 2) * ctx.height : -4, vx: 9 + cellRand(k, 3) * 10, vy: 6 + cellRand(k, 4) * 7, ph: cellRand(k, 5) * 6.28, hue: LEAF_HUES[k % 6], life: 0 };
    },
    step(p, dt, ctx) {
      p.life += dt;
      if (p.flung) p.vy += 50 * dt;
      p.x += (p.vx + Math.sin(p.life * 1.3 + p.ph) * 8) * dt; p.y += p.vy * dt;
      return p.y < yOf(ctx, ctx.ground + 4) && p.x < ctx.width + 8 && p.life < 60;
    },
    sprite(p, ctx) {
      if (p.coin) return [p.life % 0.5 < 0.25 ? '●' : 'o', 0.75, 1, ctx.dark ? 0.5 : 0.3, GOLD];
      return [Math.floor(p.life * 2 + p.ph) % 2 ? '&' : '%', p.shower || p.flung ? 0.7 : 0.45, 0.85, 0, p.hue];
    },
  },
};
