// ── new year's day ── the first sunrise over a frozen lake, seen from the side in six layers of depth ──
// One winter valley, from the last stars down to the ice at the viewer's feet. The sky holds a few late
// stars, banks of rose and gold cloud above a band of dawn light, and a large sun that climbs out from
// behind the mountains over minutes, with long rays fanning from it in gold, then rose, then blue. Far back
// stands a blue range with rose light on its peaks. In front of it lie frosted hills with firs and a town
// that is waking: pink houses with lit windows and smoke from their chimneys. Below them a frozen lake
// carries the glitter of the sun's path; skaters glide on it between fishing huts, lamp posts along the
// shore and small islands of firs. Nearer rises a snow slope with tall bare trees, every one of its own
// shape, frost on the tips of their twigs, cabins whose chimneys smoke, and frosted bushes. Along the
// bottom runs the bank: drifts, dry reeds, a rail fence, bare trees that rise through half the page, and a
// string of pennants between two posts that carries the year of the date. Every layer is a body down to
// where the next one covers it, paler the farther away, and drifts sideways at its own speed, the far ones
// slowest, wrapping. Ice dust sinks slowly over the page, and now and then a flock of birds crosses the
// sky. A typed letter warms the sun and strikes glitter from the ice under its column, a finished entry
// sends a glint along the shore, Check and Reveal shake the frost from the nearest tall tree, and a solve
// lifts the sun clear of the mountains while its rays sweep the sky, sparks of every accent fly from it
// and a flock crosses; the sun stays high afterwards. Reduced motion shows the sun at the crest with its rays.
import { cellRand } from '../ascii.js';
import { clamp, smooth, plot, yOf, baseRow, unit, ridge, ground, skyline, treeline, stars, haze, sprite, scatter } from './kit.js';

const BLUE = 0.2, GOLD = 0.5, ROSE = 0.7, TEAL = 0.9; // the accents of the day
const HUES = [BLUE, GOLD, ROSE, TEAL];
const RISE_TIME = 420, WARM_LIFE = 1.1, GLINT_LIFE = 1.6, FROST_LIFE = 1.2, SOLVE_LIFE = 3, FLOCK_LIFE = 16, EVENT_EVERY = 62; // seconds
const RAYS = 11, MAX_DUST = 90;
const PERIOD = { range: 560, hills: 480, lake: 440, slope: 400, bank: 360 }; // the least width of each strip in cells
const HUT = ['  _^_  ', ' /   \\ ', '/_____\\', '|     |', '|_____|'];

// a column in the visible part of a side margin, `f` of the way across it (0 at the content, 1 at the page edge), so that a landmark stands in view; `fallback` when the page has no margin. The right margin starts at the board's edge, so the visible part is taken to be as wide as the left one
const lane = (ctx, side, f, fallback) => {
  const { left, right } = ctx.margins, w = left.c1 - left.c0;
  return w < 6 ? fallback : side === 'left' ? Math.round(left.c0 + w * f) : Math.round(right.c1 - w * (1 - f));
};

let seq = 0, spawned = 0, warmAge = 9, glintAge = 9, frostAge = 9, solveAge = 9, flockAge = 99, flockAt = 18, flockCount = 0, burstAt = 0;
let year = '', skyStrip = null, lakeStrip = null, slopeStrip = null, sunCol = 0, lakeRow = 0, lakeFoot = 0, groundRow = 0;
let skaters = [], chimneys = [], tall = [], panes = [], hamlet = [];

// a page without margins (a phone): only the band and a strip above the dock show
const narrow = (ctx) => Math.max(ctx.margins.left.c1 - ctx.margins.left.c0, ctx.margins.right.c1 - ctx.margins.right.c0) < 5;

// the base row of the three far layers: on a narrow page they stand just under the band, so that the band is the sky, the sun and the range
const stand = (ctx, depth) => (narrow(ctx) ? ctx.bottom + Math.round(1 + 12 * depth) : baseRow(ctx, depth));

// the rise of a crest in rows: `want` on a wide page, low on a narrow one
const rise = (ctx, want) => (narrow(ctx) ? Math.min(5, want * unit(ctx)) : want * unit(ctx));

const sunRadius = (ctx) => Math.max(2, Math.round(5.4 * unit(ctx)));

// the row of the sun's centre: half behind the range at first, clear of it after some minutes or a solve
function sunRow(ctx) {
  const low = stand(ctx, 0.12) - rise(ctx, 22) * (narrow(ctx) ? 1.2 : 0.5), high = Math.min(low, ctx.top + sunRadius(ctx) + 3);
  return low + (high - low) * Math.max(0.6 * smooth(0, RISE_TIME, ctx.time), ctx.solved);
}

// a limb of a bare tree: it grows `len` cells upward on a lean, then forks into shorter limbs, down to twigs with frost on their tips
function limb(strip, ctx, c, r, len, lean, seed, o) {
  let x = c;
  for (let k = 0; k < len; k++) {
    const nx = c + Math.round(lean * (k + 1));
    r--;
    plot(strip, ctx, nx, r, nx > x ? '/' : nx < x ? '\\' : '|', o.ink, o.hue, o.tint);
    x = nx;
  }
  if (len < 3) { plot(strip, ctx, x, r - 1, cellRand(seed, 70) < 0.5 ? '*' : '°', 0.6, cellRand(seed, 69) < 0.7 ? TEAL : GOLD, 0.8, o.frost); return; }
  const forks = len > 7 ? 3 : 2;
  for (let f = 0; f < forks; f++) {
    const s = seed * 3 + f + 1, spread = (f - (forks - 1) / 2) * 0.9 + (cellRand(s, 71) - 0.5) * 0.6;
    limb(strip, ctx, x, r, Math.round(len * (0.48 + 0.3 * cellRand(s, 72))), clamp(lean * 0.4 + spread, -1, 1), s, o);
  }
}

// a bare tree `h` rows tall on `base`: a trunk (two cells wide and opaque when the tree is big) and its limbs
function bareTree(strip, ctx, c, base, h, seed, o) {
  const trunk = Math.round(h * 0.4), thick = h > 28;
  for (let k = 0; k <= trunk; k++) {
    plot(strip, ctx, c, base - k, '|', o.ink, o.hue, o.tint);
    if (thick && k < trunk * 0.7) plot(strip, ctx, c + 1, base - k, '|', o.ink, o.hue, o.tint);
  }
  if (thick) { strip.fill(c, base - Math.round(trunk * 0.7), c + 1, base, 0.5, o.hue); plot(strip, ctx, c - 1, base, '/', o.ink, o.hue, o.tint); plot(strip, ctx, c + 2, base, '\\', o.ink, o.hue, o.tint); }
  limb(strip, ctx, c, base - trunk, Math.round(h * 0.26), (cellRand(seed, 73) - 0.5) * 0.5, seed, o);
  for (let k = Math.round(trunk * 0.55); k < trunk; k += 3) {
    const side = cellRand(seed + k, 74) < 0.5 ? -1 : 1;
    limb(strip, ctx, c + (side > 0 && thick && k < trunk * 0.7 ? 1 : 0), base - k, Math.round(h * (0.1 + 0.08 * cellRand(seed + k, 75))), side * (0.7 + 0.3 * cellRand(seed + k, 76)), seed * 5 + k, o);
  }
}

// a small fir: a cone with a body
function fir(strip, ctx, c, base, h, ink) {
  for (let k = 0; k < h; k++) {
    const r = base - h + k, half = Math.round(k * 0.45);
    strip.fill(c - half, r, c + half, r, 0.36, TEAL);
    if (!half) { plot(strip, ctx, c, r, '^', ink, TEAL, 0.8); continue; }
    for (let q = c - half + 1; q < c + half; q++) plot(strip, ctx, q, r, '░', ink * 0.8, TEAL, 0.6);
    plot(strip, ctx, c - half, r, '/', ink, TEAL, 0.8); plot(strip, ctx, c + half, r, '\\', ink, TEAL, 0.8);
  }
}

// the sky: a haze of dots that thickens and warms toward the horizon, the last stars, and banks of cloud
function paintSky(strip, ctx) {
  const horizon = stand(ctx, 0.12) + 4;
  skyStrip = strip; sunCol = narrow(ctx) && ctx.free[0] ? ctx.free[0].c1 : Math.round(ctx.cols * 0.62);
  for (let r = ctx.top; r < horizon; r++) {
    const e = (r - ctx.top) / (horizon - ctx.top);
    for (let c = 0; c < strip.period; c++) if (cellRand(r * strip.period + c, 3) < 0.04 + 0.3 * e * e) { const i = r * strip.period + c; strip.amp[i] = 0.06 + 0.1 * e; strip.hue[i] = e > 0.55 ? ROSE : BLUE; strip.tint[i] = 0.5; }
  }
  for (let r = Math.max(ctx.top, horizon - 16); r < horizon; r++) { const e = (r - horizon + 16) / 16; strip.fill(0, r, strip.period - 1, r, 0.04 + 0.2 * e * e, e > 0.55 ? GOLD : ROSE); } // the glow of the dawn along the horizon
  stars(strip, ctx, { r0: ctx.top, r1: ctx.top + 6, density: 0.012, seed: 5, ink: 0.5, hue: BLUE });
  haze(strip, ctx, { r0: ctx.top + 3, r1: ctx.top + 10, density: 0.5, seed: 8, ink: 0.55, hue: ROSE, tint: 0.85, run: [12, 36] });
  haze(strip, ctx, { r0: Math.max(ctx.top + 8, horizon - 14), r1: horizon - 2, density: 0.6, seed: 9, ink: 0.6, hue: GOLD, tint: 0.9, run: [10, 30] });
}

// the sun, its halo and its rays: they climb with the minutes, warm with a typed letter and sweep with a solve
function liveSky(live, ctx) {
  const R = sunRadius(ctx), sr = Math.round(sunRow(ctx)), t = ctx.time, warm = warmAge < WARM_LIFE ? 1 - warmAge / WARM_LIFE : 0;
  const sweep = solveAge < SOLVE_LIFE ? (solveAge / SOLVE_LIFE) * (RAYS + 4) - 2 : -9, reach = (26 + 30 * ctx.solved) * unit(ctx);
  for (let j = 0; j < RAYS; j++) {
    const a = (Math.PI * (j + 0.5)) / RAYS, dx = Math.cos(a), dy = Math.sin(a), lit = Math.max(0, 1 - Math.abs(j - sweep) / 2);
    const ch = Math.abs(dx) > 0.92 ? '-' : Math.abs(dx) < 0.38 ? '|' : dx > 0 ? '/' : '\\', len = reach * (0.7 + 0.5 * cellRand(j, 31)) * (1 + 0.5 * lit);
    for (let q = R + 2; q < len; q += 2) {
      const far = q / len;
      plot(live, ctx, sunCol + Math.round(q * dx), sr - Math.round(q * dy), ch, (0.5 - 0.3 * far) * (0.8 + 0.2 * Math.sin(t * 0.3 + j)) + 0.3 * lit, far < 0.35 ? GOLD : far < 0.7 ? ROSE : BLUE, 0.8, 0.5 * lit * (1 - far));
    }
  }
  for (let dr = -R - 2; dr <= R + 2; dr++) {
    for (let dc = -R - 2; dc <= R + 2; dc++) {
      const d = Math.hypot(dc, dr);
      if (d <= R) plot(live, ctx, sunCol + dc, sr + dr, '●', 0.7, GOLD, 0.95, (ctx.dark ? 0.3 : 0.4) + 0.4 * warm + 0.2 * ctx.solved);
      else if (d <= R + 2.3 && (dc + dr) % 2 === 0) plot(live, ctx, sunCol + dc, sr + dr, d < R + 1.2 ? '∘' : '·', 0.45 + 0.3 * warm, GOLD, 0.8, 0.3 * warm);
    }
  }
}

function paintRange(strip, ctx) {
  const base = stand(ctx, 0.12), height = rise(ctx, 22);
  const crest = ridge(strip, ctx, { base, height, size: 34, seed: 11, ink: 0.55, hue: BLUE, tint: 0.85, solid: 0.32, fade: 34, texture: 0.4, glyphs: ':.·' });
  for (let c = 0; c < strip.period; c++) {
    if (crest[c] > base - 0.6 * height) continue;
    for (let k = 1; k <= 3; k++) plot(strip, ctx, c, crest[c] + k, k === 1 ? '▒' : k === 2 ? '∘' : '·', 0.6, ROSE, 0.85);
  }
}

function paintHills(strip, ctx) {
  const u = unit(ctx), base = stand(ctx, 0.3);
  const crest = ridge(strip, ctx, { base, height: rise(ctx, 12), size: 30, seed: 21, ink: 0.55, hue: TEAL, tint: 0.75, solid: 0.34, fade: 26, texture: 0.34, glyphs: '.·:' });
  const homes = skyline(strip, ctx, {
    base: crest, seed: 25, width: [Math.round(8 * u) + 2, Math.round(14 * u) + 2], height: [Math.round(4 * u) + 1, Math.round(7 * u) + 1], gap: [3, 22], roofs: ['pitched', 'flat', 'pitched'], ink: 0.62, hue: ROSE, tint: 0.85, solid: 0.42,
    window: { hue: GOLD, lit: 0.6, hot: ctx.dark ? 0.2 : 0.15, pitch: 2 },
  });
  panes = homes.windows; hamlet = homes.buildings;
  treeline(strip, ctx, { base: crest, seed: 23, spacing: [3, 9], height: [Math.round(5 * u), Math.round(10 * u)], ink: 0.55, hue: TEAL, tint: 0.8, solid: 0.3, snow: true });
  const fold = ridge(strip, ctx, { base: base + Math.round((stand(ctx, 0.52) - base) * 0.55), height: rise(ctx, 8), size: 46, seed: 27, ink: 0.55, hue: TEAL, tint: 0.7, solid: 0.36, fade: 22, texture: 0.42, floor: 0.5, glyphs: '.,·:' });
  scatter(strip, 28, 14, 40, (c, n, rnd) => {
    const len = 8 + Math.round(16 * rnd);
    for (let j = 0; j < len; j++) plot(strip, ctx, c + j, fold[strip.wrap(c + j)] + 3 + (n % 3) * 2, j % 5 === 4 ? '|' : '%', 0.45, j % 5 === 4 ? ROSE : TEAL, 0.7);
  });
  treeline(strip, ctx, { base: fold, seed: 29, spacing: [7, 26], height: [Math.round(9 * u), Math.round(16 * u)], ink: 0.62, hue: TEAL, tint: 0.85, solid: 0.38, snow: true });
}

function liveHills(live, ctx) {
  for (let k = 0; k < hamlet.length; k += 2) {
    const b = hamlet[k], c = (b.c0 + b.c1) >> 1;
    for (let j = 1; j <= 5; j++) plot(live, ctx, c + Math.round(Math.sin(ctx.time * 0.4 + j * 0.9 + k) * j * 0.3 + j * 0.3), b.top - j, j < 3 ? '°' : '∘', 0.55 - 0.07 * j, BLUE, 0.6);
  }
  for (let k = 0; k < panes.length; k += 2) {
    const c = panes[k], r = panes[k + 1];
    if (ctx.solved < 0.5 && Math.sin(ctx.time * 0.04 + cellRand(c * 97 + r, 61) * 6.28) < -0.3) plot(live, ctx, c, r, '·', 0.4, ROSE, 0.4);
  }
}

function paintLake(strip, ctx) {
  const u = unit(ctx);
  lakeStrip = strip; lakeRow = stand(ctx, 0.52); lakeFoot = baseRow(ctx, 0.74) - Math.round(rise(ctx, 16) * 0.6);
  ground(strip, ctx, { row: lakeRow, bumps: 0, seed: 31, ink: 0.6, hue: BLUE, tint: 0.85, solid: 0.46, foot: 0.7, fade: 30, texture: 0.42, floor: 0.6, glyphs: '-_=·-.', edge: '=' });
  scatter(strip, 37, 2, 9, (c, n, rnd) => {
    const h = 1 + Math.round(2 * rnd);
    for (let k = 1; k <= h; k++) plot(strip, ctx, c, lakeRow - k, k === h && n % 3 === 0 ? 'o' : '|', 0.5, GOLD, 0.7);
  });
  scatter(strip, 33, 60, 120, (c, n, rnd) => {
    const r = lakeRow + 2 + Math.round(5 * u * rnd), w = 9 + Math.round(8 * cellRand(n, 34));
    sprite(strip, ctx, c, r, [`.${'_'.repeat(w)}.`], { ink: 0.6, hue: TEAL, tint: 0.8, solid: 0.4 });
    for (let k = 0; k < 2 + (n % 3); k++) fir(strip, ctx, c + 2 + Math.round((w - 3) * cellRand(n * 7 + k, 36)), r + 1, Math.round((4 + 4 * cellRand(n * 7 + k, 38)) * Math.max(0.7, u)), 0.6);
  });
  scatter(strip, 39, 26, 58, (c, n, rnd) => {
    const r = lakeRow + 5 + Math.round(9 * u * rnd);
    sprite(strip, ctx, c, r - 4, HUT, { ink: 0.7, hue: n % 2 ? ROSE : TEAL, tint: 0.9, solid: 0.46 });
    plot(strip, ctx, c + 3, r - 1, '■', 0.7, GOLD, 0.95, ctx.dark ? 0.3 : 0.2);
    plot(strip, ctx, c + 10, r, 'O', 0.5, BLUE, 0.7);
    for (let k = 1; k <= 4; k++) plot(strip, ctx, c + 10 - (k > 2 ? k - 2 : 0), r - k, k > 2 ? '\\' : '|', 0.5, GOLD, 0.7);
  });
  scatter(strip, 41, 12, 28, (c, n, rnd) => { // lamp posts along the shore
    const h = 3 + Math.round(2 * rnd);
    for (let k = 1; k <= h; k++) plot(strip, ctx, c, lakeRow - k, '|', 0.7, ROSE, 0.9);
    plot(strip, ctx, c, lakeRow - h - 1, '●', 0.85, GOLD, 0.95, ctx.dark ? 0.45 : 0.32);
  });
  skaters = [];
  scatter(strip, 35, 11, 26, (c, n, rnd) => skaters.push({ c, r: lakeRow + 4 + Math.round(10 * u * rnd), reach: 5 + 9 * cellRand(n, 40), pace: 0.25 + 0.3 * cellRand(n, 41), hue: HUES[n & 3] }));
}

// the glitter of the sun's path on the ice, the glint of a finished entry along the shore, and the skaters
function liveLake(live, ctx) {
  const t = ctx.time, mid = lakeStrip.col(skyStrip.x(sunCol)), strength = 0.5 + 0.5 * ctx.solved;
  for (let r = lakeRow + 1; r < Math.max(lakeFoot, lakeRow + 4); r++) {
    const half = 2 + Math.round((r - lakeRow) * 0.55);
    for (let dc = -half; dc <= half; dc++) {
      const v = Math.sin(t * 0.9 + cellRand(dc * 31 + r, 5) * 6.28);
      if (v > 0.6) plot(live, ctx, mid + dc, r, v > 0.9 ? '*' : '-', 0.6, GOLD, 0.9, (v - 0.5) * strength);
    }
  }
  if (glintAge < GLINT_LIFE) {
    const front = Math.round((glintAge / GLINT_LIFE) * (ctx.cols + 20)) - 10, from = lakeStrip.col(lakeStrip.origin);
    for (let dc = -7; dc <= 7; dc++) plot(live, ctx, from + front + dc, lakeRow, Math.abs(dc) < 2 ? '*' : '=', 0.7, GOLD, 0.9, 0.7 * (1 - Math.abs(dc) / 8));
  }
  for (const s of skaters) {
    const swing = t * s.pace + s.c, c = s.c + Math.round(s.reach * Math.sin(swing)), right = Math.cos(swing) > 0;
    const d = right ? 1 : -1;
    plot(live, ctx, c, s.r - 3, 'O', 0.8, s.hue, 0.95); plot(live, ctx, c, s.r - 2, '|', 0.8, s.hue, 0.9); plot(live, ctx, c + d, s.r - 2, '-', 0.7, s.hue, 0.9);
    plot(live, ctx, c, s.r - 1, '|', 0.8, s.hue, 0.9); plot(live, ctx, c - d, s.r - 1, right ? '/' : '\\', 0.8, s.hue, 0.9);
    plot(live, ctx, c + d, s.r, '_', 0.6, s.hue, 0.8); plot(live, ctx, c - 2 * d, s.r, '_', 0.6, s.hue, 0.8);
  }
}

function paintSlope(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.78);
  slopeStrip = strip;
  const crest = ridge(strip, ctx, { base, height: rise(ctx, 18), size: 36, seed: 41, ink: 0.6, hue: TEAL, tint: 0.7, solid: 0.44, fade: 34, texture: 0.55, floor: 0.45, glyphs: '.,·:' });
  haze(strip, ctx, { r0: base - 9, r1: base - 2, density: 0.4, seed: 47, ink: 0.45, hue: BLUE });
  const cabins = skyline(strip, ctx, {
    base: crest, seed: 45, width: [Math.round(16 * u), Math.round(22 * u)], height: [Math.round(7 * u), Math.round(10 * u)], gap: [48, 100], roofs: ['pitched'], ink: 0.75, hue: ROSE, tint: 0.95, solid: 0.5,
    window: { hue: GOLD, lit: 0.7, hot: ctx.dark ? 0.3 : 0.22, pitch: 3 },
  }).buildings;
  chimneys = cabins.map((b) => ({ c: ((b.c0 + b.c1) >> 1) + 3, r: b.top }));
  for (const ch of chimneys) for (let k = 1; k <= 3; k++) plot(strip, ctx, ch.c, ch.r + k, '█', 0.65, ROSE, 0.85);
  const mast = lane(ctx, 'right', 0.5, Math.round(strip.period * 0.6));
  tall = [];
  bareTree(strip, ctx, mast, crest[mast] + 1, Math.round(44 * u), 41, { ink: 0.7, hue: ROSE, tint: 0.95, frost: ctx.dark ? 0.35 : 0.25 });
  tall.push({ c: mast, base: crest[mast] + 1, h: Math.round(44 * u) });
  scatter(strip, 43, 13, 32, (c, n, rnd) => {
    if (cabins.some((b) => c > b.c0 - 4 && c < b.c1 + 4) || Math.abs(c - mast) < 14) return;
    const h = Math.round((20 + 20 * rnd) * u), tree = { c, base: crest[c] + 1, h };
    tall.push(tree);
    bareTree(strip, ctx, c, tree.base, h, n * 17 + 43, { ink: 0.7, hue: ROSE, tint: 0.9, frost: ctx.dark ? 0.3 : 0.2 });
  });
  scatter(strip, 57, 5, 13, (c, n, rnd) => {
    const r = Math.min(ctx.ground - 4, crest[c] + 4 + Math.round(22 * u * rnd)), w = 2 + (n % 4);
    sprite(strip, ctx, c, r - 1, [`.${'%'.repeat(w)}.`, `(${'%'.repeat(w)})`], { ink: 0.6, hue: n % 5 ? TEAL : BLUE, tint: 0.85, solid: 0.42 });
    if (n % 3 === 0) plot(strip, ctx, c + 1 + (n % w), r - 2, '*', 0.6, GOLD, 0.8, ctx.dark ? 0.25 : 0.15);
  });
}

// smoke from the cabins' chimneys
function liveSlope(live, ctx) {
  for (const ch of chimneys) {
    for (let k = 1; k <= 8; k++) plot(live, ctx, ch.c + Math.round(1.6 * Math.sin(ctx.time * 0.5 + k * 0.8) + k * 0.4), ch.r - k, k < 3 ? '°' : k < 6 ? 'o' : '∘', 0.55 - 0.05 * k, BLUE, 0.5);
  }
}

function paintBank(strip, ctx) {
  const u = unit(ctx);
  groundRow = ctx.ground;
  const crest = ground(strip, ctx, { row: groundRow, bumps: 3.4, size: 14, seed: 51, ink: 0.65, hue: BLUE, tint: 0.8, solid: 0.5, fade: 14, texture: 0.85, floor: 0.6, glyphs: '.,·:~' });
  scatter(strip, 55, 70, 140, (c, n, rnd) => bareTree(strip, ctx, c, groundRow + 3, Math.round((46 + 18 * rnd) * u), n * 13 + 55, { ink: 0.7, hue: ROSE, tint: 0.9, frost: ctx.dark ? 0.35 : 0.25 }));
  for (let c = 0; c < strip.period; c += 9) {
    for (const dr of [1, 2, 3]) plot(strip, ctx, c, crest[c] - dr, '|', 0.65, ROSE, 0.8);
    for (let dc = 1; dc < 9; dc++) { plot(strip, ctx, c + dc, crest[c] - 3, '-', 0.5, ROSE, 0.7); plot(strip, ctx, c + dc, crest[c] - 1, '_', 0.5, ROSE, 0.7); }
  }
  scatter(strip, 53, 3, 11, (c, n, rnd) => {
    const h = 2 + Math.round(4 * rnd), b = crest[c] - 1;
    for (let k = 0; k < h; k++) plot(strip, ctx, c, b - k, k === h - 1 && n % 2 ? 'o' : '|', 0.7, GOLD, 0.85);
    for (let k = 0; k < h - 1; k++) { plot(strip, ctx, c - 1, b - k, k === h - 2 ? '\\' : '|', 0.6, GOLD, 0.8); if (n % 3) plot(strip, ctx, c + 1, b - k, k === h - 2 ? '/' : '|', 0.6, GOLD, 0.8); }
  });
  scatter(strip, 59, 4, 12, (c, n, rnd) => {
    const h = 2 + Math.round(2 * rnd), b = groundRow + 3 + Math.round(5 * cellRand(n, 60));
    for (let k = 0; k < h; k++) { plot(strip, ctx, c, b - k, '|', 0.7, GOLD, 0.85); plot(strip, ctx, c + (n % 2 ? 1 : -1), b - k, k === h - 1 ? (n % 2 ? '/' : '\\') : '|', 0.6, GOLD, 0.8); }
    if (n % 4 === 0) plot(strip, ctx, c, b - h, '*', 0.7, TEAL, 0.8, ctx.dark ? 0.3 : 0.2);
  });
  const at = Math.round(strip.period * 0.3), post = Math.round(13 * u), span = 4 + 4 * year.length, top = groundRow - post;
  for (const c of [at, at + span]) for (let r = top; r < groundRow + 1; r++) plot(strip, ctx, c, r, '|', 0.75, ROSE, 0.9);
  for (let c = at + 1; c < at + span; c++) {
    const sag = Math.round(1.4 * Math.sin((Math.PI * (c - at)) / span)), k = c - at - 1;
    plot(strip, ctx, c, top + sag, '-', 0.6, ROSE, 0.8);
    if (k % 4 === 3 && year[k >> 2]) plot(strip, ctx, c, top + sag + 2, year[k >> 2], 0.85, GOLD, 1, ctx.dark ? 0.35 : 0.3);
    else if (k % 2 === 1) plot(strip, ctx, c, top + sag + 1, '▼', 0.7, HUES[(k >> 1) & 3], 0.9);
  }
}

// a flock of birds in a V across the sky
function flock(layer, ctx) {
  if (flockAge >= FLOCK_LIFE) return;
  const u = flockAge / FLOCK_LIFE, env = smooth(0, 0.08, u) * smooth(1, 0.92, u), dir = flockCount % 2 ? -1 : 1, t = ctx.time;
  const hc = dir > 0 ? u * (ctx.cols + 40) - 20 : ctx.cols + 20 - u * (ctx.cols + 40), hr = ctx.top + 5 + 3 * Math.sin(u * 5);
  for (let k = 0; k < 9; k++) {
    const n = Math.ceil(k / 2), c = Math.round(hc - dir * n * 4), r = Math.round(hr + (k % 2 ? 1 : -1) * n * 1.3 + Math.sin(t * 1.3 + k)), up = Math.sin(t * 5 + k * 1.7) > 0;
    plot(layer, ctx, c - 1, r, up ? '\\' : '-', 0.65 * env, BLUE, 0.5); plot(layer, ctx, c + 1, r, up ? '/' : '-', 0.65 * env, BLUE, 0.5);
    plot(layer, ctx, c, r, up ? '.' : '^', 0.65 * env, BLUE, 0.5);
  }
}

// sparks from the sun in every accent
function burst(ctx, n) {
  const x = skyStrip.x(sunCol), y = yOf(ctx, Math.round(sunRow(ctx)));
  for (let i = 0; i < n; i++) {
    const k = ++seq, a = Math.PI * (1 + cellRand(k, 1)), v = 40 + 70 * cellRand(k, 2);
    ctx.emit({ x: x + (cellRand(k, 3) - 0.5) * ctx.width * 0.5, y, vx: Math.cos(a) * v * 1.6, vy: Math.sin(a) * v, hue: HUES[k & 3], life: 0, spark: true });
  }
}

/**
 * The scene of New Year's Day.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'new-years-day',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'range', depth: 0.12, period: PERIOD.range, paint: paintRange },
    { id: 'hills', depth: 0.3, period: PERIOD.hills, paint: paintHills, live: liveHills },
    { id: 'lake', depth: 0.52, period: PERIOD.lake, paint: paintLake, live: liveLake },
    { id: 'slope', depth: 0.8, period: PERIOD.slope, paint: paintSlope, live: liveSlope },
    { id: 'bank', depth: 1, period: PERIOD.bank, paint: paintBank },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  date(date) { year = date.slice(0, 4); },

  react(kind, d, ctx) {
    if (kind === 'type') {
      warmAge = 0;
      for (let i = 0; i < 4; i++) { const k = ++seq; ctx.emit({ x: (Number.isFinite(d.x) ? d.x : ctx.width / 2) + (cellRand(k, 1) - 0.5) * ctx.cell * 6, y: yOf(ctx, lakeRow + 2), vx: (cellRand(k, 2) - 0.5) * 20, vy: -(14 + 18 * cellRand(k, 3)), hue: GOLD, life: 0.6, spark: true }); }
    } else if (kind === 'word') glintAge = 0;
    else if (kind === 'check' || kind === 'reveal') {
      let best = null;
      for (const t of tall) if (!best || Math.abs(slopeStrip.x(t.c) - ctx.width / 2) < Math.abs(slopeStrip.x(best.c) - ctx.width / 2)) best = t;
      if (!best) return;
      frostAge = 0;
      for (let i = 0; i < 12; i++) { const k = ++seq; ctx.emit({ x: slopeStrip.x(best.c) + (cellRand(k, 1) - 0.5) * ctx.cell * best.h * 0.6, y: yOf(ctx, best.base - best.h * (0.4 + 0.5 * cellRand(k, 2))), vx: (cellRand(k, 3) - 0.5) * 18, vy: 10 + 14 * cellRand(k, 4), hue: TEAL, life: 0, frost: true }); }
    } else if (kind === 'solve') { solveAge = 0; burstAt = 0; flockAge = 0; flockCount++; }
  },

  busy: () => warmAge < WARM_LIFE || glintAge < GLINT_LIFE || frostAge < FROST_LIFE || solveAge < SOLVE_LIFE || flockAge < FLOCK_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time;
    warmAge += dt; glintAge += dt; frostAge += dt; solveAge += dt; flockAge += dt;
    if (!ctx.still && flockAge > FLOCK_LIFE && t >= flockAt) { flockAge = 0; flockCount++; flockAt = t + EVENT_EVERY * (0.7 + 0.6 * cellRand(flockCount, 9)); }
    if (solveAge < SOLVE_LIFE - 0.6 && solveAge >= burstAt) { burstAt = solveAge + 0.3; burst(ctx, 26); }
    flock(layer, ctx);
  },

  particles: {
    max: MAX_DUST,
    rate: 5,
    spawn(ctx) {
      const k = ++seq, first = spawned++ < MAX_DUST;
      return { x: cellRand(k, 1) * ctx.width, y: first ? cellRand(k, 2) * ctx.height : -4, vy: 5 + 6 * cellRand(k, 3), ph: cellRand(k, 4) * 6.28, hue: HUES[k & 3], life: 0 };
    },
    step(p, dt, ctx) {
      p.life += dt;
      if (p.spark) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 30 * dt; return p.life < 2; }
      if (p.frost) { p.x += p.vx * dt; p.y += p.vy * dt; return p.life < 2.4; }
      p.x += Math.sin(p.y * 0.04 + p.ph) * 4 * dt; p.y += p.vy * dt;
      return p.y < yOf(ctx, groundRow + 4);
    },
    sprite(p, ctx) {
      if (p.spark) return [p.life < 1.1 ? '*' : '·', 0.7 * (1 - p.life / 2), 0.9, ctx.dark ? 0.5 : 0.3, p.hue];
      if (p.frost) return ['°', 0.6 * (1 - p.life / 2.4), 0.7, ctx.dark ? 0.3 : 0.1, p.hue];
      return [Math.sin(p.life * 0.7 + p.ph) > 0.6 ? '*' : '·', 0.4, 0.7, ctx.dark ? 0.15 : 0, p.hue];
    },
  },
};
