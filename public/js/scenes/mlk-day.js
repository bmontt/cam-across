// ── mlk-day ── a mountain valley at dawn, seen from the side in six layers of depth ─────────────
// One valley, from the last stars down to the meadow at the viewer's feet. The sky goes from blue to brass
// to rose at the horizon, with thin bars of cloud. Far back stands a jagged range with one summit above the
// rest; the dawn light touches the summit first and travels down the faces that look east over minutes.
// In front of it lie forested foothills in two folds, firs and round crowns, with fields between hedges.
// Below them a town stands along a road: houses with pitched roofs, a church with a bell tower, a river in
// its cut and a steel arch bridge over it; a long line of walkers, some with placards, goes down the road
// and over the bridge, and the lamps in the windows go out as the light grows. Nearer rise wheat-coloured
// hills with broad oaks, every one of its own shape, a barn, bales and a rail fence. Along the bottom lies
// the meadow: grass, wild flowers in every accent, and pines whose trunks rise through half the page. Every
// layer is a body down to where the next one covers it and drifts sideways at its own speed, the far ones
// slowest, wrapping. Warm motes rise over the page, and now and then three doves cross it. A typed letter
// sends sparks of light up from the road under its column, a finished entry lights every window and runs a
// glint down the river, Check and Reveal swing the bell and send doves up from the tower, and a solve floods
// the range with sunrise, lights the town and lifts nine doves in a V through the sky over a shower of
// sparks; the valley stays lit afterwards. Reduced motion shows the valley with the light on the summit.
import { cellRand } from '../ascii.js';
import { smooth, plot, yOf, baseRow, unit, wrapNoise, ridge, ground, skyline, treeline, stars, haze, sprite, scatter, erase } from './kit.js';

const BLUE = 0.2, BRASS = 0.5, ROSE = 0.7, GREEN = 0.9; // the accents of the day
const HUES = [BLUE, BRASS, ROSE, GREEN];
const DAWN = 420, SWELL_LIFE = 1.6, BELL_LIFE = 2.4, SOLVE_LIFE = 3.2, FLIGHT_LIFE = 22, EVENT_EVERY = 52; // seconds
const MAX_MOTES = 70, WALKERS = 16, PACE = 1.1; // cells a second
const PERIOD = { range: 560, foothills: 480, town: 440, hills: 400, meadow: 360 }; // the least width of each strip in cells
const WINGS = [['\\', '/'], ['-', '-'], ['/', '\\'], ['-', '-']];

let seq = 0, spawned = 0, swellAge = 9, bellAge = 9, solveAge = 9, flightAge = 99, flightAt = 16, flightCount = 0, flightSize = 3, flightFrom = null;
let townStrip = null, roadRow = 0, groundRow = 0, panes = [], bell = null, river = null;

// a page without margins (a phone): only the band and a strip above the dock show
const narrow = (ctx) => Math.max(ctx.margins.left.c1 - ctx.margins.left.c0, ctx.margins.right.c1 - ctx.margins.right.c0) < 5;

// the base row of the three far layers: on a narrow page they stand just under the band, so that the band is the sky and the range
const stand = (ctx, depth) => (narrow(ctx) ? ctx.bottom + Math.round(1 + 12 * depth) : baseRow(ctx, depth));

// the rise of a crest in rows: `want` on a wide page, low on a narrow one
const rise = (ctx, want, cap = 5) => (narrow(ctx) ? Math.min(cap, want * unit(ctx)) : want * unit(ctx));

// how far the dawn light has come down the range, 0 to 1: it grows over minutes, and a solve brings all of it
const light = (ctx) => Math.max(0.22 + 0.6 * smooth(0, DAWN, ctx.time), ctx.solved);

function paintSky(strip, ctx) {
  const horizon = stand(ctx, 0.12) + 4;
  for (let r = ctx.top; r < horizon; r++) {
    const e = (r - ctx.top) / (horizon - ctx.top);
    for (let c = 0; c < strip.period; c++) if (cellRand(r * strip.period + c, 3) < 0.04 + 0.34 * e * e) { const i = r * strip.period + c; strip.amp[i] = 0.06 + 0.12 * e; strip.hue[i] = e > 0.75 ? ROSE : e > 0.45 ? BRASS : BLUE; strip.tint[i] = 0.55; }
  }
  stars(strip, ctx, { r0: ctx.top, r1: ctx.top + 8, density: 0.02, seed: 5, ink: 0.42, hue: BLUE });
  haze(strip, ctx, { r0: ctx.top + 4, r1: ctx.top + 10, density: 0.26, seed: 8, ink: 0.4, hue: BRASS, tint: 0.6, run: [12, 34] });
  haze(strip, ctx, { r0: ctx.top + 10, r1: ctx.top + 18, density: 0.34, seed: 9, ink: 0.4, hue: ROSE, tint: 0.6, run: [8, 26] });
}

// the range: sharp crests from a ridged noise with one summit above the rest, a body, and the dawn light on the faces that look east
function paintRange(strip, ctx) {
  const base = stand(ctx, 0.12), P = strip.period, height = Math.min(rise(ctx, 30, 9), base - ctx.top - 2), crest = new Int16Array(P), summit = Math.round(ctx.cols * 0.42);
  for (let c = 0; c < P; c++) {
    const sharp = 1 - Math.abs(2 * wrapNoise(c, P, 12, 26) - 1), fine = 1 - Math.abs(2 * wrapNoise(c, P, 13, 9) - 1), d = Math.min(Math.abs(c - summit), P - Math.abs(c - summit)) / 20;
    crest[c] = Math.round(base - height * Math.min(1, 0.34 * wrapNoise(c, P, 11, 70) + 0.34 * sharp * sharp + 0.1 * fine + 0.42 * Math.exp(-d * d)));
  }
  const line = base - height - 1 + light(ctx) * (height + 8);
  for (let c = 0; c < P; c++) {
    const slope = crest[(c + 1) % P] - crest[(c + P - 1) % P], east = slope > 0, lit = crest[c] <= line;
    for (let r = Math.max(crest[c], 0); r < strip.rows; r++) {
      const k = Math.min(1, (r - crest[c]) / 34), i = r * P + c, deep = r - crest[c];
      strip.solid[i] = 0.15 * (1 - 0.6 * k); strip.hue[i] = BLUE;
      if (!deep) plot(strip, ctx, c, r, slope < -1 ? '/' : slope > 1 ? '\\' : slope ? '-' : '^', 0.5, lit ? BRASS : BLUE, 0.8, lit ? (ctx.dark ? 0.3 : 0.2) : 0);
      else if (east && r <= line && deep < 9 && (c + r) % 2 === 0) plot(strip, ctx, c, r, deep < 3 ? '\\' : '░', 0.45, deep < 4 ? BRASS : ROSE, 0.75);
      else if (cellRand(i, 19) < 0.4 * (1 - 0.6 * k)) plot(strip, ctx, c, r, east ? '.' : ':', 0.35, BLUE, 0.5);
    }
  }
}

function paintFoothills(strip, ctx) {
  const u = unit(ctx), base = stand(ctx, 0.3), glow = ctx.solved > 0.5;
  const crest = ridge(strip, ctx, { base, height: rise(ctx, 14), size: 30, seed: 21, ink: 0.42, hue: glow ? BRASS : GREEN, tint: 0.6, solid: 0.15, fade: 26, texture: 0.34, glyphs: '.·:' });
  treeline(strip, ctx, { base: crest, seed: 23, spacing: [3, 8], height: [Math.round(5 * u), Math.round(10 * u)], ink: 0.45, hue: GREEN, tint: 0.7, solid: 0.16 });
  treeline(strip, ctx, { base: crest, seed: 24, spacing: [6, 17], height: [Math.round(5 * u), Math.round(8 * u)], kind: 'round', ink: 0.45, hue: GREEN, tint: 0.7, solid: 0.16 });
  const fold = ridge(strip, ctx, { base: base + Math.round((stand(ctx, 0.52) - base) * 0.5), height: rise(ctx, 9), size: 48, seed: 27, ink: 0.45, hue: GREEN, tint: 0.6, solid: 0.17, fade: 22, texture: 0.4, floor: 0.5, glyphs: '.,·:' });
  scatter(strip, 28, 20, 48, (c, n, rnd) => {
    const w = 12 + Math.round(18 * rnd), rows = 2 + (n % 3);
    for (let k = 0; k < rows; k++) for (let j = k; j < w - k; j++) plot(strip, ctx, c + j, fold[strip.wrap(c + j)] + 3 + k, n % 2 ? '=' : ';', 0.42, n % 2 ? BRASS : GREEN, 0.7);
  });
  treeline(strip, ctx, { base: fold, seed: 29, spacing: [8, 30], height: [Math.round(8 * u), Math.round(14 * u)], kind: 'round', ink: 0.5, hue: GREEN, tint: 0.75, solid: 0.18 });
  treeline(strip, ctx, { base: fold, seed: 30, spacing: [14, 40], height: [Math.round(10 * u), Math.round(17 * u)], ink: 0.5, hue: GREEN, tint: 0.75, solid: 0.18 });
}

// the church: a nave with a pitched roof and a bell tower with a pointed cap; it returns the bell's cell
function church(strip, ctx, c, base, u) {
  const nave = Math.round(18 * u), wall = Math.round(7 * u), tower = Math.round(17 * u), tw = 5, tc = c + nave;
  erase(strip, c - 1, base - tower - tw - 3, tc + tw + 1, base);
  strip.fill(c, base - wall, tc, base, 0.26, ROSE);
  for (let r = base - wall; r <= base; r++) plot(strip, ctx, c, r, '|', 0.65, ROSE, 0.85);
  for (let k = 0; k < Math.round(nave / 3); k++) {
    const r = base - wall - 1 - k, eave = c + Math.round(k * 1.5);
    strip.fill(eave, r, tc, r, 0.26, ROSE);
    plot(strip, ctx, eave, r, '/', 0.65, ROSE, 0.85);
    for (let q = eave + 1; q < tc; q += 2) plot(strip, ctx, q, r, '=', 0.45, ROSE, 0.7);
  }
  for (let q = c + 3; q < tc - 1; q += 4) for (let k = 2; k < wall - 1; k++) plot(strip, ctx, q, base - k, k === wall - 2 ? '^' : '■', 0.7, BRASS, 0.95, ctx.dark ? 0.25 : 0.18);
  strip.fill(tc, base - tower, tc + tw - 1, base, 0.28, ROSE);
  for (let r = base - tower; r <= base; r++) { plot(strip, ctx, tc, r, '|', 0.7, ROSE, 0.9); plot(strip, ctx, tc + tw - 1, r, '|', 0.7, ROSE, 0.9); }
  for (let q = tc; q < tc + tw; q++) plot(strip, ctx, q, base - tower, '_', 0.7, ROSE, 0.9);
  for (let k = 0; k < tw; k++) {
    const half = Math.max(0, 2 - (k >> 1)), r = base - tower - 1 - k;
    if (!half) { plot(strip, ctx, tc + 2, r, k === tw - 1 ? '+' : '|', 0.75, BRASS, 0.95, 0.2); continue; }
    strip.fill(tc + 2 - half, r, tc + 2 + half, r, 0.28, ROSE);
    plot(strip, ctx, tc + 2 - half, r, '/', 0.7, ROSE, 0.9); plot(strip, ctx, tc + 2 + half, r, '\\', 0.7, ROSE, 0.9);
  }
  plot(strip, ctx, tc + 2, base - 2, '▒', 0.6, BRASS, 0.8); plot(strip, ctx, tc + 2, base - 1, '▒', 0.6, BRASS, 0.8);
  return { c: tc + 2, r: base - tower + 3 };
}

// the river in its cut and the steel arch bridge over it
function bridge(strip, ctx, c, base, u) {
  const w = Math.round(64 * u), deep = Math.round(11 * u), arch = Math.round(13 * u), c1 = c + w;
  erase(strip, c, base - arch - 2, c1, base + deep);
  for (let r = base + 1; r <= base + deep; r++) {
    const inset = Math.round((r - base) * 0.6);
    strip.fill(c, r, c1, r, 0.2, GREEN);
    strip.fill(c + inset, r, c1 - inset, r, r > base + deep * 0.45 ? 0.3 : 0.08, BLUE);
    plot(strip, ctx, c + inset, r, '\\', 0.55, GREEN, 0.8); plot(strip, ctx, c1 - inset, r, '/', 0.55, GREEN, 0.8);
    if (r > base + deep * 0.45) for (let q = c + inset + 1; q < c1 - inset; q++) if (cellRand(q * 37 + r, 33) < 0.4) plot(strip, ctx, q, r, cellRand(q + r, 34) < 0.5 ? '~' : '-', 0.5, BLUE, 0.8);
  }
  for (let q = c - 2; q <= c1 + 2; q++) { strip.fill(q, base, q, base, 0.3, BRASS); plot(strip, ctx, q, base, '=', 0.7, BRASS, 0.9); }
  for (let q = c + 2; q <= c1 - 2; q++) {
    const x = (q - c - 2) / (w - 4), top = base - 1 - Math.round(arch * Math.sin(Math.PI * x));
    plot(strip, ctx, q, top, x < 0.12 ? '/' : x > 0.88 ? '\\' : x < 0.3 ? '/' : x > 0.7 ? '\\' : '_', 0.7, BRASS, 0.9);
    if ((q - c) % 4 === 0) for (let r = top + 1; r < base; r++) plot(strip, ctx, q, r, '|', 0.45, BRASS, 0.75);
    else if ((q - c) % 4 === 2 && top < base - 3) for (let r = top + 1; r < base; r += 2) plot(strip, ctx, q, r, (q + r) % 4 ? '/' : '\\', 0.35, BRASS, 0.6);
  }
  for (const q of [c + Math.round(w * 0.3), c + Math.round(w * 0.7)]) for (let r = base + 1; r <= base + deep; r++) { strip.fill(q, r, q + 1, r, 0.3, BRASS); plot(strip, ctx, q, r, '█', 0.55, BRASS, 0.8); plot(strip, ctx, q + 1, r, '█', 0.55, BRASS, 0.8); }
  return { c0: c + Math.round(deep * 0.6) + 1, c1: c1 - Math.round(deep * 0.6) - 1, r0: base + Math.round(deep * 0.45) + 1, r1: base + deep };
}

function paintTown(strip, ctx) {
  const u = unit(ctx), base = stand(ctx, 0.52);
  townStrip = strip; roadRow = base;
  ground(strip, ctx, { row: base, bumps: 0, seed: 31, ink: 0.5, hue: GREEN, tint: 0.6, solid: 0.2, fade: 30, texture: 0.45, floor: 0.5, glyphs: '.,·:;', edge: '_' });
  haze(strip, ctx, { r0: base - 12, r1: base - 5, density: 0.3, seed: 37, ink: 0.4, hue: BLUE });
  const at = Math.round(strip.period * 0.2), span = Math.round(64 * u), kirk = Math.round(strip.period * 0.62);
  const town = skyline(strip, ctx, {
    base, seed: 35, width: [Math.round(9 * u), Math.round(16 * u)], height: [Math.round(5 * u), Math.round(10 * u)], gap: [2, 15], roofs: ['pitched', 'pitched', 'flat', 'pitched', 'stepped'], ink: 0.6, hue: ROSE, tint: 0.85, solid: 0.22,
    window: { hue: BRASS, lit: 0.55, hot: ctx.dark ? 0.25 : 0.2, pitch: 3 },
  });
  treeline(strip, ctx, { base: base + 1, seed: 36, spacing: [12, 36], height: [Math.round(8 * u), Math.round(13 * u)], kind: 'round', ink: 0.55, hue: GREEN, tint: 0.8, solid: 0.2 });
  bell = church(strip, ctx, kirk, base, u);
  river = bridge(strip, ctx, at, base, u);
  panes = [];
  for (let k = 0; k < town.windows.length; k += 2) {
    const c = town.windows[k];
    if ((c >= at - 3 && c <= at + span + 3) || (c >= kirk - 2 && c <= kirk + Math.round(18 * u) + 6)) continue;
    panes.push(c, town.windows[k + 1]);
  }
  for (let c = 0; c < strip.period; c += 3) if (c < at - 3 || c > at + span + 3) plot(strip, ctx, c, base + 2, '-', 0.5, BRASS, 0.7);
  // below the road: an orchard in two rows, the nearer one larger, and strips of field between them
  for (const [row, lo, hi, seed] of [[13, 6, 10, 38], [25, 10, 16, 39]]) {
    scatter(strip, seed, lo + 2, lo * 3, (c, n, rnd) => {
      if (c > at - 6 && c < at + span + 6 && row < 20) return;
      oak(strip, ctx, c, base + Math.round(row * u), Math.round((lo + (hi - lo) * rnd) * u), n * 5 + seed);
    });
  }
  scatter(strip, 40, 24, 60, (c, n, rnd) => {
    const w = 16 + Math.round(22 * rnd), r = base + Math.round((15 + 3 * (n % 3)) * u);
    for (let k = 0; k < 3; k++) for (let j = 0; j < w; j++) if (!strip.glyph[(r + k) * strip.period + strip.wrap(c + j)] || strip.ink[(r + k) * strip.period + strip.wrap(c + j)] < 0.4) plot(strip, ctx, c + j, r + k, n % 2 ? '=' : ';', 0.45, n % 2 ? BRASS : GREEN, 0.75);
  });
}

// the windows that go out as the light grows, the bell, the river's glint and the walkers on the road
function liveTown(live, ctx) {
  const t = ctx.time, lamp = Math.max(1 - light(ctx), ctx.solved, swellAge < SWELL_LIFE ? 1 : 0);
  for (let k = 0; k < panes.length; k += 2) {
    const c = panes[k], r = panes[k + 1];
    if (cellRand(c * 97 + r, 61) > 0.25 + 0.75 * lamp + 0.1 * Math.sin(t * 0.05 + c)) plot(live, ctx, c, r, '·', 0.4, ROSE, 0.4);
  }
  if (bell) {
    const swing = bellAge < BELL_LIFE ? Math.round(Math.sin(bellAge * 7) * (1 - bellAge / BELL_LIFE) * 1.4) : 0;
    plot(live, ctx, bell.c + swing, bell.r, swing ? (swing > 0 ? '\\' : '/') : 'O', 0.85, BRASS, 1, (ctx.dark ? 0.3 : 0.25) + (bellAge < BELL_LIFE ? 0.4 : 0));
  }
  if (river) {
    const run = swellAge < SWELL_LIFE ? swellAge / SWELL_LIFE : -1;
    for (let r = river.r0; r <= river.r1; r++) {
      for (let k = 0; k < 4; k++) {
        const c = river.c0 + Math.floor(((cellRand(r * 7 + k, 41) + t * 0.02 * (1 + k % 2)) % 1) * (river.c1 - river.c0));
        plot(live, ctx, c, r, '~', 0.65, BLUE, 0.9, (ctx.dark ? 0.2 : 0.1) + (run >= 0 ? 0.5 * Math.sin(Math.PI * run) : 0));
      }
    }
  }
  for (let k = 0; k < WALKERS; k++) {
    const c = Math.floor(t * PACE + k * 4 + 9 * cellRand(k, 43)) % live.period, hue = HUES[k % 3], stride = Math.floor(t * 2.2 + k) % 2 === 0;
    plot(live, ctx, c, roadRow - 3, 'o', 0.8, hue, 0.9);
    plot(live, ctx, c, roadRow - 2, '|', 0.8, hue, 0.9);
    plot(live, ctx, c, roadRow - 1, stride ? '|' : '/', 0.8, hue, 0.9);
    if (!stride) plot(live, ctx, c + 1, roadRow - 1, '\\', 0.8, hue, 0.9);
    if (k % 4 === 1) { plot(live, ctx, c + 1, roadRow - 4, '|', 0.7, BRASS, 0.85); plot(live, ctx, c + 1, roadRow - 5, '■', 0.8, BRASS, 0.95, ctx.dark ? 0.2 : 0.1); plot(live, ctx, c + 1, roadRow - 3, '/', 0.7, hue, 0.9); }
  }
}

// an oak: a short trunk and a broad crown of lobes, each tree from its seed
function oak(strip, ctx, c, base, h, seed) {
  const trunk = Math.round(h * 0.32), crown = h - trunk, rx = h * (0.3 + 0.16 * cellRand(seed, 81));
  for (let k = 0; k <= trunk; k++) { strip.fill(c, base - k, c + 1, base - k, 0.3, BRASS); plot(strip, ctx, c, base - k, '|', 0.65, BRASS, 0.85); plot(strip, ctx, c + 1, base - k, '|', 0.65, BRASS, 0.85); }
  plot(strip, ctx, c - 1, base - trunk + 1, '\\', 0.6, BRASS, 0.8); plot(strip, ctx, c + 2, base - trunk + 1, '/', 0.6, BRASS, 0.8);
  for (let k = 0; k < crown; k++) {
    const y = (k + 0.5) / crown, r = base - trunk - crown + k, round = Math.sqrt(1 - (2 * y - 1) ** 2);
    const left = Math.round(rx * round * (0.75 + 0.35 * cellRand(seed * 9 + (k >> 1), 82))), right = Math.round(rx * round * (0.75 + 0.35 * cellRand(seed * 9 + (k >> 1), 83)));
    strip.fill(c - left, r, c + 1 + right, r, 0.24, GREEN);
    for (let q = c - left + 1; q <= c + right; q++) { const v = cellRand(q * 53 + r, seed); plot(strip, ctx, q, r, v < 0.3 ? '%' : v < 0.55 ? '▒' : v < 0.62 ? '@' : '░', 0.55, v > 0.55 && v < 0.62 ? BRASS : GREEN, 0.8); }
    plot(strip, ctx, c - left, r, k < crown / 2 ? '(' : '\\', 0.65, GREEN, 0.9); plot(strip, ctx, c + 1 + right, r, k < crown / 2 ? ')' : '/', 0.65, GREEN, 0.9);
  }
}

// a barn with a gambrel roof and a double door, and a silo beside it
function barn(strip, ctx, c, base, u) {
  const w = Math.round(26 * u), wall = Math.round(8 * u), roof = Math.round(7 * u), mid = c + (w >> 1), silo = c + w + 1, tall = wall + roof + 2;
  erase(strip, c - 1, base - tall - 2, silo + 5, base);
  strip.fill(c, base - wall, c + w - 1, base, 0.28, ROSE);
  for (let r = base - wall; r <= base; r++) for (let q = c; q < c + w; q += 3) plot(strip, ctx, q, r, '|', q === c || q >= c + w - 3 ? 0.65 : 0.4, ROSE, 0.85);
  for (let k = 0; k < roof; k++) {
    const inset = k < roof / 2 ? Math.round(k * 0.5) : Math.round(roof * 0.25 + (k - roof / 2) * 1.7), r = base - wall - 1 - k;
    if (c + inset >= c + w - 1 - inset) break;
    strip.fill(c + inset, r, c + w - 1 - inset, r, 0.28, ROSE);
    for (let q = c + inset + 1; q < c + w - 1 - inset; q += 2) plot(strip, ctx, q, r, '=', 0.45, ROSE, 0.7);
    plot(strip, ctx, c + inset, r, '/', 0.65, ROSE, 0.9); plot(strip, ctx, c + w - 1 - inset, r, '\\', 0.65, ROSE, 0.9);
  }
  for (let r = base - Math.round(wall * 0.7); r <= base; r++) for (let q = mid - 2; q <= mid + 2; q++) plot(strip, ctx, q, r, q === mid ? '|' : 'X', 0.6, BRASS, 0.85);
  plot(strip, ctx, mid, base - wall - 2, '■', 0.75, BRASS, 0.95, ctx.dark ? 0.3 : 0.2);
  strip.fill(silo, base - tall, silo + 4, base, 0.28, BLUE);
  for (let r = base - tall; r <= base; r++) { plot(strip, ctx, silo, r, '|', 0.6, BLUE, 0.85); plot(strip, ctx, silo + 4, r, '|', 0.6, BLUE, 0.85); if ((base - r) % 3 === 2) for (let q = 1; q < 4; q++) plot(strip, ctx, silo + q, r, '=', 0.45, BLUE, 0.7); }
  for (let q = 1; q < 4; q++) plot(strip, ctx, silo + q, base - tall - 1, '_', 0.6, BLUE, 0.85);
}

function paintHills(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.8);
  const crest = ridge(strip, ctx, { base, height: rise(ctx, 11), size: 40, seed: 41, ink: 0.5, hue: BRASS, tint: 0.6, solid: 0.2, fade: 34, texture: 0.6, floor: 0.5, glyphs: '|;,:.' });
  haze(strip, ctx, { r0: base - 10, r1: base - 3, density: 0.34, seed: 47, ink: 0.42, hue: BLUE });
  const yard = Math.round(strip.period * 0.55), wide = Math.round(34 * u);
  scatter(strip, 43, 26, 58, (c, n, rnd) => {
    if (c > yard - 14 && c < yard + wide + 14) return;
    oak(strip, ctx, c, crest[c] + 1, Math.round((18 + 18 * rnd) * u), n * 7 + 43);
  });
  barn(strip, ctx, yard, Math.max(crest[yard], crest[yard + (wide >> 1)], crest[yard + wide]), u);
  for (let c = 0; c < strip.period; c += 7) {
    if (c > yard - 8 && c < yard + wide + 2) continue;
    plot(strip, ctx, c, crest[c] - 1, '|', 0.6, ROSE, 0.8); plot(strip, ctx, c, crest[c] - 2, '|', 0.6, ROSE, 0.8);
    for (let dc = 1; dc < 7; dc++) plot(strip, ctx, c + dc, crest[strip.wrap(c + dc)] - 2 + (dc > 3 && crest[strip.wrap(c + 7)] > crest[c] ? 1 : 0), '-', 0.5, ROSE, 0.7);
  }
  scatter(strip, 57, 7, 19, (c, n, rnd) => {
    const r = Math.min(ctx.ground - 4, crest[c] + 4 + Math.round(22 * u * rnd)), w = 3 + (n % 3);
    if (n % 3 === 1) sprite(strip, ctx, c, r - 2, [`.${'_'.repeat(w + 2)}.`, `(${'@'.repeat(w + 2)})`, `(${'@'.repeat(w + 2)})`], { ink: 0.6, hue: BRASS, tint: 0.85, solid: 0.28 });
    else if (n % 3) sprite(strip, ctx, c, r - 3, [' \\|/ ', ' \\|/ ', ' /|\\ ', '/_|_\\'], { ink: 0.6, hue: BRASS, tint: 0.85, solid: 0.26 });
    else for (let j = 0; j < 14; j++) plot(strip, ctx, c + j, r, '=', 0.5, n % 2 ? ROSE : BRASS, 0.8);
  });
}

// a pine: a long bare trunk and flat boughs of uneven reach near the top, each tree from its seed
function pine(strip, ctx, c, base, h, seed) {
  const bare = Math.round(h * (0.4 + 0.15 * cellRand(seed, 85)));
  for (let k = 0; k <= h - 2; k++) { strip.fill(c, base - k, c + (k < bare ? 1 : 0), base - k, 0.32, BRASS); plot(strip, ctx, c, base - k, '|', 0.7, BRASS, 0.9); if (k < bare) plot(strip, ctx, c + 1, base - k, '|', 0.7, BRASS, 0.9); }
  plot(strip, ctx, c - 1, base, '/', 0.65, BRASS, 0.85); plot(strip, ctx, c + 2, base, '\\', 0.65, BRASS, 0.85);
  for (let k = bare, tier = 0; k < h; k += 2 + (tier % 2), tier++) {
    const y = (k - bare) / (h - bare), r = base - k, reach = Math.round((1 - 0.75 * y) * h * 0.2 * (0.7 + 0.6 * cellRand(seed + tier, 86))) + 1, lean = cellRand(seed + tier, 87) < 0.5 ? 0 : 1;
    for (let d = -1; d <= 1; d += 2) {
      const len = Math.max(1, reach - (d > 0 ? lean : 1 - lean) * 2);
      strip.fill(d > 0 ? c + 1 : c - len, r - 1, d > 0 ? c + len : c - 1, r, 0.28, GREEN);
      for (let q = 1; q <= len; q++) {
        plot(strip, ctx, c + d * q, r, q === len ? (d > 0 ? '\\' : '/') : '▒', 0.65, GREEN, 0.9);
        if (q < len) plot(strip, ctx, c + d * q, r - 1, q === len - 1 ? (d > 0 ? '\\' : '/') : '░', 0.6, GREEN, 0.85);
      }
    }
  }
  plot(strip, ctx, c, base - h + 1, '^', 0.7, GREEN, 0.9);
}

function paintMeadow(strip, ctx) {
  const u = unit(ctx);
  groundRow = ctx.ground;
  const crest = ground(strip, ctx, { row: groundRow, bumps: 3, size: 16, seed: 51, ink: 0.6, hue: GREEN, tint: 0.65, solid: 0.28, fade: 14, texture: 0.85, floor: 0.6, glyphs: '.,;:\'"' });
  scatter(strip, 55, 64, 130, (c, n, rnd) => pine(strip, ctx, c, groundRow + 3, Math.round((44 + 20 * rnd) * u), n * 11 + 55));
  scatter(strip, 53, 2, 6, (c, n, rnd) => {
    const h = 1 + Math.round(3 * rnd), b = n % 3 ? crest[c] - 1 : groundRow + 2 + Math.round(6 * cellRand(n, 54)), hue = HUES[n % 3];
    for (let k = 0; k < h; k++) plot(strip, ctx, c, b - k, k === h - 1 ? (n % 4 === 0 ? '@' : n % 4 === 1 ? '*' : 'o') : '|', 0.7, k === h - 1 ? hue : GREEN, 0.9, k === h - 1 ? (ctx.dark ? 0.2 : 0.1) : 0);
    if (h > 2) plot(strip, ctx, c + 1, b - 1, '/', 0.6, GREEN, 0.8);
  });
  scatter(strip, 58, 5, 14, (c, n) => {
    for (const [dc, ch] of [[-1, '\\'], [0, '|'], [1, '/']]) plot(strip, ctx, c + dc, crest[strip.wrap(c + dc)] - 1, ch, 0.65, GREEN, 0.85);
    if (n % 2) plot(strip, ctx, c, crest[c] - 2, '|', 0.6, GREEN, 0.8);
  });
}

// a dove: a body with two beating wings and a tail
function dove(layer, ctx, c, r, frame, alpha) {
  const w = WINGS[frame & 3], hot = ctx.dark ? 0.6 : 0.35;
  plot(layer, ctx, c - 1, r, w[0], 0.8 * alpha, BLUE, 0.3, hot * alpha); plot(layer, ctx, c + 1, r, w[1], 0.8 * alpha, BLUE, 0.3, hot * alpha);
  plot(layer, ctx, c, r, '●', 0.8 * alpha, BLUE, 0.3, hot * alpha); plot(layer, ctx, c - 2, r, '~', 0.6 * alpha, BLUE, 0.3, hot * 0.6 * alpha);
}

// the doves in flight: three that cross the page, three that leave the bell tower, or the nine of a solve in a V
function flight(layer, ctx) {
  if (ctx.still) { for (let j = 0; j < 3; j++) dove(layer, ctx, Math.round(ctx.cols * 0.3) + j * 6, ctx.top + 4 + (j & 1) * 2, j, 1); return; }
  if (flightAge >= FLIGHT_LIFE) return;
  const u = flightAge / FLIGHT_LIFE, env = smooth(0, 0.05, u) * smooth(1, 0.9, u), t = ctx.time;
  for (let j = 0; j < flightSize; j++) {
    const n = Math.ceil(j / 2), side = j % 2 ? 1 : -1;
    let c, r;
    if (flightFrom) { c = flightFrom.c + u * (40 + j * 22) * (j % 2 ? 1 : 1.4); r = flightFrom.r - u * (flightFrom.r - ctx.top + 6) * (0.8 + 0.2 * j) + Math.sin(t + j); }
    else if (flightSize > 3) { c = u * (ctx.cols + 60) - 30 - n * 5; r = ctx.top + 6 + 14 * (1 - u) + side * n * 1.6 + Math.sin(t * 0.9 + j); }
    else { c = u * (ctx.cols + 40) - 20 - j * 6; r = ctx.top + 5 + (ctx.ground - ctx.top) * 0.5 * cellRand(flightCount, 5) + (j & 1) * 2 + 2 * Math.sin(t * 0.7 + j); }
    dove(layer, ctx, Math.round(c), Math.round(r), Math.floor(t * 3 + j), env);
  }
}

/**
 * The scene of Martin Luther King Jr. Day.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'mlk-day',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky },
    { id: 'range', depth: 0.12, period: PERIOD.range, every: 20, paint: paintRange },
    { id: 'foothills', depth: 0.3, period: PERIOD.foothills, paint: paintFoothills },
    { id: 'town', depth: 0.52, period: PERIOD.town, paint: paintTown, live: liveTown },
    { id: 'hills', depth: 0.8, period: PERIOD.hills, paint: paintHills },
    { id: 'meadow', depth: 1, period: PERIOD.meadow, paint: paintMeadow },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') {
      for (let i = 0; i < 4; i++) { const k = ++seq; ctx.emit({ x: (Number.isFinite(d.x) ? d.x : ctx.width / 2) + (cellRand(k, 1) - 0.5) * ctx.cell * 5, y: yOf(ctx, roadRow - 2), vx: (cellRand(k, 2) - 0.5) * 14, vy: -(40 + 40 * cellRand(k, 3)), hue: BRASS, life: 0, spark: true }); }
    } else if (kind === 'word') swellAge = 0;
    else if (kind === 'check' || kind === 'reveal') {
      bellAge = 0;
      if (bell && flightAge >= FLIGHT_LIFE) { flightAge = 0; flightSize = 3; flightCount++; flightFrom = { c: Math.round((townStrip.x(bell.c) - ctx.lines[0]) / ctx.cell), r: bell.r - 4 }; }
    } else if (kind === 'solve') { solveAge = 0; bellAge = 0; flightAge = 0; flightSize = 9; flightFrom = null; flightCount++; }
  },

  busy: () => swellAge < SWELL_LIFE || bellAge < BELL_LIFE || solveAge < SOLVE_LIFE || flightAge < FLIGHT_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time;
    swellAge += dt; bellAge += dt; solveAge += dt; flightAge += dt;
    if (!ctx.still && flightAge > FLIGHT_LIFE && t >= flightAt) { flightAge = 0; flightSize = 3; flightFrom = null; flightCount++; flightAt = t + EVENT_EVERY * (0.7 + 0.6 * cellRand(flightCount, 9)); }
    if (solveAge < SOLVE_LIFE - 0.8 && Math.floor(solveAge / 0.25) !== Math.floor((solveAge - dt) / 0.25)) {
      for (let i = 0; i < 22; i++) { const k = ++seq; ctx.emit({ x: cellRand(k, 1) * ctx.width, y: yOf(ctx, ctx.top + 2 + 16 * cellRand(k, 2)), vx: (cellRand(k, 3) - 0.5) * 30, vy: 10 + 30 * cellRand(k, 4), hue: HUES[k & 3], life: 0, spark: true }); }
    }
    flight(layer, ctx);
  },

  particles: {
    max: MAX_MOTES,
    rate: 3,
    spawn(ctx) {
      const k = ++seq, first = spawned++ < MAX_MOTES;
      return { x: cellRand(k, 1) * ctx.width, y: first ? cellRand(k, 2) * ctx.height : yOf(ctx, groundRow), vy: -(5 + 6 * cellRand(k, 3)), ph: cellRand(k, 4) * 6.28, hue: k % 3 ? BRASS : ROSE, life: 0 };
    },
    step(p, dt) {
      p.life += dt;
      if (p.spark) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 26 * dt; return p.life < 1.8; }
      p.x += Math.sin(p.y * 0.03 + p.ph) * 5 * dt; p.y += p.vy * dt;
      return p.y > -8;
    },
    sprite(p, ctx) {
      if (p.spark) return [p.life < 1 ? '*' : '·', 0.7 * (1 - p.life / 1.8), 0.9, ctx.dark ? 0.5 : 0.3, p.hue];
      return ['·', 0.42, 0.8, ctx.dark ? 0.15 : 0, p.hue];
    },
  },
};
