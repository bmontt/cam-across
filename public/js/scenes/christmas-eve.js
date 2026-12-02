// ── christmas eve ── a snowbound town under a pale moon, seen from the side in six layers of depth ──
// One town on the night before Christmas, from the stars down to the garden wall at the viewer's feet. The
// sky holds many stars, thin cloud and a large pale moon. Far back lie snow hills with small firs, a
// windmill and a chapel. In front of them runs the back street: narrow houses of many heights with snow on
// their roofs, smoking chimneys, and a church whose clock tower and spire reach into the band. Nearer
// stands the main street with larger houses and shops, wreaths on the doors and awnings over the windows;
// below it the gardens fall away in snow, with fences, small firs and a sledge run that children ride down.
// Then the market square: a great fir strung with lights under a star, stalls with striped awnings and
// lanterns, carol singers, lamp posts joined by garlands. Along the bottom runs a stone wall under snow
// with holly, snowmen, each one different, and tall iron lamp posts with wreaths. Every layer is a body
// down to where the next one covers it and drifts sideways at its own speed, the far ones slowest,
// wrapping. Windows come on one by one over minutes in gold and rose, smoke rises from the chimneys and a
// light snow falls over the page; now and then a bright star crosses the whole sky. A typed letter puffs
// smoke from the chimney nearest its column, a finished entry lights a street of windows at once, Check and
// Reveal make the lights of the great tree and the garlands glint, and a solve lights every window while
// the star crosses and sparks of every accent rise from the spire and the chimneys; the town stays lit.
// Reduced motion shows the town with about half its windows lit.
import { cellRand } from '../ascii.js';
import { clamp, smooth, plot, yOf, baseRow, unit, ridge, ground, skyline, treeline, stars, celestial, haze, sprite, scatter, erase } from './kit.js';

const TEAL = 0.2, GOLD = 0.5, BLUE = 0.7, ROSE = 0.9; // the accents of the day
const HUES = [TEAL, GOLD, BLUE, ROSE];
const LIGHT_SPAN = 300, GLINT_LIFE = 1.3, SOLVE_LIFE = 3, STAR_LIFE = 6, EVENT_EVERY = 64, SLEDGE_RUN = 13; // seconds
const MAX_FLAKES = 170;
const PERIOD = { hills: 560, back: 480, main: 440, square: 400, wall: 360 }; // the least width of each strip in cells
const MILL = ['\\   /', ' \\ / ', '  X  ', ' /|\\ ', '/ | \\', ' /_\\ ', ' | | ', ' |_| '];

let seq = 0, spawned = 0, boost = 0, glintAge = 9, solveAge = 9, starAge = 99, starAt = 22, starCount = 0;
let backStrip = null, mainStrip = null, groundRow = 0, spire = null, tree = null, sledge = null;
let panes = [[], []], chimneys = [[], []], baubles = [], garland = [], wallLamps = [];

// a page without margins (a phone): only the band and a strip above the dock show
const narrow = (ctx) => Math.max(ctx.margins.left.c1 - ctx.margins.left.c0, ctx.margins.right.c1 - ctx.margins.right.c0) < 5;

// the base row of the three far layers: on a narrow page they stand just under the band, so that the band is the sky and the streets
const stand = (ctx, depth) => (narrow(ctx) ? ctx.bottom + Math.round(1 + 12 * depth) : baseRow(ctx, depth));

// the first row of a column that holds a body: the roof of what stands there
function roofAt(strip, c) {
  const q = strip.wrap(c);
  for (let r = 0; r < strip.rows; r++) if (strip.solid[r * strip.period + q] > 0) return r;
  return strip.rows;
}

// snow on whatever stands in the columns c0 to c1: pale cells in the dark theme, a faint line on paper
function snowOn(strip, ctx, c0, c1) {
  for (let c = c0; c <= c1; c++) plot(strip, ctx, c, roofAt(strip, c) - 1, c % 3 ? '▒' : '░', ctx.dark ? 0.55 : 0.3, BLUE, 0.2, ctx.dark ? 0.3 : 0);
}

// a chimney on the roof at column c, with snow on it; it returns its mouth
function chimney(strip, ctx, c, hue) {
  const r = roofAt(strip, c);
  strip.fill(c, r - 2, c + 1, r - 1, 0.26, hue);
  for (const dc of [0, 1]) { plot(strip, ctx, c + dc, r - 1, '█', 0.6, hue, 0.8); plot(strip, ctx, c + dc, r - 2, '█', 0.6, hue, 0.8); plot(strip, ctx, c + dc, r - 3, '░', ctx.dark ? 0.55 : 0.3, BLUE, 0.2, ctx.dark ? 0.3 : 0); }
  return { c, r: r - 4 };
}

// the windows of a list that still show: those that nothing was drawn over
const shown = (strip, ctx, list) => list.filter((v, k) => strip.glyph[list[k | 1] * strip.period + list[k - (k % 2)]] === ctx.glyph('■'));

// how many of the windows are lit, 0 to 1: more with the minutes and with every finished entry, all of them once solved
const lit = (ctx) => (ctx.still ? 0.5 : Math.max(ctx.solved, clamp(0.16 + ctx.time / LIGHT_SPAN + boost, 0, 0.92)));

function paintSky(strip, ctx) {
  const horizon = stand(ctx, 0.12) + 4, u = unit(ctx);
  for (let r = ctx.top; r < horizon; r++) {
    const e = (r - ctx.top) / (horizon - ctx.top);
    for (let c = 0; c < strip.period; c++) if (cellRand(r * strip.period + c, 3) < 0.05 + 0.3 * e * e) { const i = r * strip.period + c; strip.amp[i] = 0.06 + 0.1 * e; strip.hue[i] = BLUE; strip.tint[i] = 0.5; }
  }
  stars(strip, ctx, { r0: ctx.top, r1: horizon - 4, density: 0.045, seed: 5, ink: 0.48, hue: GOLD });
  haze(strip, ctx, { r0: ctx.top + 7, r1: ctx.top + 15, density: 0.3, seed: 9, ink: 0.36, hue: TEAL, run: [10, 30] });
  const mc = Math.round(ctx.cols * 0.24), mr = ctx.top + 6, R = Math.round(5.5 * u);
  celestial(strip, ctx, { c: mc, r: mr, radius: R, hue: BLUE, hot: ctx.dark ? 0.4 : 0.3, glyph: '●', halo: 7 });
  for (const [dc, dr] of [[-2, -1], [1, 1], [2, -2], [-1, 2], [0, -3]]) if (Math.hypot(dc / 1.6, dr) < R - 1) plot(strip, ctx, mc + dc * 2, mr + dr, '○', 0.5, BLUE, 0.6, ctx.dark ? 0.15 : 0.1);
}

function paintHills(strip, ctx) {
  const u = unit(ctx), base = stand(ctx, 0.12);
  const crest = ridge(strip, ctx, { base, height: narrow(ctx) ? 4 : 16 * u, size: 44, seed: 11, ink: 0.4, hue: BLUE, tint: 0.65, solid: 0.14, fade: 30, texture: 0.38, glyphs: ':.·' });
  treeline(strip, ctx, { base: crest, seed: 13, spacing: [5, 26], height: [Math.round(3 * u), Math.round(6 * u)], ink: 0.42, hue: TEAL, tint: 0.65, solid: 0.15, snow: true });
  scatter(strip, 15, 90, 170, (c, n) => {
    if (n % 2) sprite(strip, ctx, c, crest[c] - MILL.length + 1, MILL, { ink: 0.5, hue: ROSE, tint: 0.75, solid: 0.16 });
    else { sprite(strip, ctx, c, crest[c] - 6, ['  +  ', '  ^  ', ' /|\\ ', ' |■| ', '/___\\', '|■ ■|', '|___|'], { ink: 0.5, hue: ROSE, tint: 0.75, solid: 0.16 }); }
  });
}

// the church of the back street: a nave, a clock tower and a tall spire with a star
function church(strip, ctx, c, base, u) {
  const nave = Math.round(20 * u), wall = Math.round(9 * u), tw = 7, tower = Math.round(22 * u), cap = Math.round(12 * u), tc = c + (nave >> 1) - 3, mid = tc + 3;
  erase(strip, c - 1, base - tower - cap - 3, c + nave + 1, base);
  strip.fill(c, base - wall, c + nave, base, 0.24, TEAL);
  for (let r = base - wall; r <= base; r++) { plot(strip, ctx, c, r, '|', 0.6, TEAL, 0.85); plot(strip, ctx, c + nave, r, '|', 0.6, TEAL, 0.85); }
  for (let k = 0; k < Math.round(nave / 2.6); k++) {
    const half = Math.round(((nave + 2) / 2) * (1 - k / (nave / 2.6))), r = base - wall - 1 - k, m = c + (nave >> 1);
    strip.fill(m - half, r, m + half, r, 0.24, TEAL);
    plot(strip, ctx, m - half, r, '/', 0.6, TEAL, 0.85); plot(strip, ctx, m + half, r, '\\', 0.6, TEAL, 0.85);
  }
  strip.fill(tc, base - tower, tc + tw - 1, base, 0.26, TEAL);
  for (let r = base - tower; r <= base; r++) { plot(strip, ctx, tc, r, '|', 0.65, TEAL, 0.9); plot(strip, ctx, tc + tw - 1, r, '|', 0.65, TEAL, 0.9); }
  for (let k = 0; k < cap; k++) {
    const half = Math.round(3 * (1 - k / cap)), r = base - tower - 1 - k;
    strip.fill(mid - half, r, mid + half, r, 0.26, TEAL);
    if (!half) { plot(strip, ctx, mid, r, '|', 0.65, TEAL, 0.9); continue; }
    plot(strip, ctx, mid - half, r, '/', 0.65, TEAL, 0.9); plot(strip, ctx, mid + half, r, '\\', 0.65, TEAL, 0.9);
    if (k % 3 === 0) for (let q = mid - half + 1; q < mid + half; q++) plot(strip, ctx, q, r, '░', ctx.dark ? 0.5 : 0.3, BLUE, 0.2, ctx.dark ? 0.25 : 0);
  }
  plot(strip, ctx, mid, base - tower - cap - 1, '*', 0.85, GOLD, 1, ctx.dark ? 0.5 : 0.35);
  for (const [dc, dr, ch] of [[-1, 0, '('], [0, 0, 'O'], [1, 0, ')'], [0, -1, '_']]) plot(strip, ctx, mid + dc, base - tower + 4 + dr, ch, 0.8, GOLD, 0.95, ch === 'O' ? (ctx.dark ? 0.35 : 0.25) : 0);
  for (let r = base - tower + 8; r < base - 2; r += 4) plot(strip, ctx, mid, r, '■', 0.7, GOLD, 0.95, ctx.dark ? 0.25 : 0.2);
  for (let q = c + 2; q < c + nave - 1; q += 3) if (q < tc - 1 || q > tc + tw) for (let r = base - wall + 2; r < base - 1; r++) plot(strip, ctx, q, r, r === base - wall + 2 ? '^' : '■', 0.7, r % 2 ? GOLD : ROSE, 0.95, ctx.dark ? 0.22 : 0.16);
  return { c: mid, r: base - tower - cap - 1 };
}

// a street of houses on a snow bank with chimneys and snow on the roofs; it keeps the windows and the chimneys of street `n`
function street(strip, ctx, n, o) {
  const town = skyline(strip, ctx, { ...o, window: { hue: GOLD, lit: 1, hot: ctx.dark ? 0.25 : 0.2, pitch: o.pitch } });
  chimneys[n] = [];
  town.buildings.forEach((b, k) => {
    if (b.c1 - b.c0 > 6 && k % 3 !== 2) chimneys[n].push(chimney(strip, ctx, b.c0 + 2 + (k % 2) * (b.c1 - b.c0 - 5), o.hue));
    snowOn(strip, ctx, b.c0, b.c1);
  });
  panes[n] = town.windows;
  return town.buildings;
}

function paintBack(strip, ctx) {
  const u = unit(ctx), base = stand(ctx, 0.3);
  backStrip = strip;
  const crest = ground(strip, ctx, { row: base, bumps: narrow(ctx) ? 1 : 4 * u, size: 50, seed: 21, ink: 0.42, hue: BLUE, tint: 0.6, solid: 0.16, fade: 28, texture: 0.36, glyphs: '.,·' });
  street(strip, ctx, 0, { base: crest, seed: 23, width: [Math.round(6 * u), Math.round(11 * u)], height: [Math.round(5 * u), Math.round(13 * u)], gap: [0, 3], roofs: ['pitched', 'stepped', 'pitched', 'flat', 'spire', 'pitched'], ink: 0.5, hue: TEAL, tint: 0.75, solid: 0.2, pitch: 2 });
  const at = Math.round(ctx.cols * 0.52);
  spire = church(strip, ctx, at, Math.max(crest[at], crest[at + 10], crest[at + 20]), u);
  panes[0] = shown(strip, ctx, panes[0]);
  haze(strip, ctx, { r0: base + 3, r1: base + 9, density: 0.4, seed: 27, ink: 0.4, hue: BLUE });
  treeline(strip, ctx, { base: base + Math.round(9 * u), seed: 29, spacing: [8, 30], height: [Math.round(6 * u), Math.round(11 * u)], ink: 0.45, hue: TEAL, tint: 0.7, solid: 0.18, snow: true });
}

// the windows of a street: those not yet lit are dim, and some of the lit ones are rose
function showPanes(live, ctx, list, wall) {
  const level = lit(ctx);
  for (let k = 0; k < list.length; k += 2) {
    const c = list[k], r = list[k + 1], v = cellRand(c * 97 + r, 61);
    if (v > level) plot(live, ctx, c, r, '·', 0.4, wall, 0.4);
    else if (cellRand(c * 31 + r, 62) < 0.3) plot(live, ctx, c, r, '■', 0.7, ROSE, 0.9, ctx.dark ? 0.25 : 0.2);
  }
}

function liveBack(live, ctx) {
  showPanes(live, ctx, panes[0], TEAL);
  if (spire) plot(live, ctx, spire.c, spire.r, '*', 0.9, GOLD, 1, (ctx.dark ? 0.45 : 0.3) + 0.2 * Math.sin(ctx.time * 0.9) + 0.3 * ctx.solved);
}

function paintMain(strip, ctx) {
  const u = unit(ctx), base = stand(ctx, 0.52);
  mainStrip = strip;
  const crest = ground(strip, ctx, { row: base, bumps: narrow(ctx) ? 1 : 3 * u, size: 46, seed: 31, ink: 0.48, hue: BLUE, tint: 0.6, solid: 0.19, fade: 30, texture: 0.45, floor: 0.5, glyphs: '.,·:' });
  const houses = street(strip, ctx, 1, { base: crest, seed: 33, width: [Math.round(12 * u), Math.round(21 * u)], height: [Math.round(8 * u), Math.round(15 * u)], gap: [1, 9], roofs: ['pitched', 'pitched', 'stepped', 'flat', 'pitched'], ink: 0.6, hue: ROSE, tint: 0.85, solid: 0.23, pitch: 3 });
  houses.forEach((b, k) => {
    const door = b.c0 + 3 + (k % 3) * 2, foot = Math.max(crest[strip.wrap(b.c0)], crest[strip.wrap(b.c1)]);
    for (const dr of [0, 1, 2]) for (const dc of [0, 1]) plot(strip, ctx, door + dc, foot - dr, '█', 0.6, k % 2 ? TEAL : BLUE, 0.8);
    plot(strip, ctx, door, foot - 3, 'O', 0.75, TEAL, 0.9); plot(strip, ctx, door + 1, foot - 3, '•', 0.75, ROSE, 0.95, ctx.dark ? 0.2 : 0.1);
    if (k % 3 === 0 && b.c1 - b.c0 > 12) for (let q = b.c0 + 7; q < b.c1 - 1; q++) plot(strip, ctx, q, foot - 4, '▼', 0.65, q % 2 ? GOLD : ROSE, 0.9);
  });
  panes[1] = shown(strip, ctx, panes[1]);
  // the gardens below the street: fences, small firs under snow, and the sledge run
  scatter(strip, 35, 9, 26, (c, n, rnd) => {
    const r = base + Math.round((7 + 20 * rnd) * u), h = Math.round((5 + 6 * cellRand(n, 36)) * u);
    if (n % 4 === 0) for (let j = 0; j < 12 + (n % 9); j++) { plot(strip, ctx, c + j, r, j % 3 ? '=' : '|', 0.5, TEAL, 0.75); if (j % 3 === 0) plot(strip, ctx, c + j, r - 1, '^', 0.5, TEAL, 0.75); }
    else for (let k = 0; k < h; k++) {
      const half = Math.round(k * 0.5 + (k % 3 === 2 ? 1 : 0)), rr = r - h + k;
      strip.fill(c - half, rr, c + half, rr, 0.22, TEAL);
      for (let q = c - half; q <= c + half; q++) plot(strip, ctx, q, rr, q === c - half ? '/' : q === c + half ? '\\' : k % 3 === 2 && ctx.dark ? '∘' : '░', 0.5, k % 3 === 2 && q > c - half && q < c + half ? BLUE : TEAL, 0.75, k % 3 === 2 && ctx.dark && q > c - half && q < c + half ? 0.2 : 0);
      if (!half) plot(strip, ctx, c, rr, '^', 0.55, TEAL, 0.8);
    }
  });
  const sc = Math.round(strip.period * 0.3), len = Math.round(46 * u);
  sledge = { c: sc, r: base + Math.round(5 * u), len, drop: Math.round(18 * u) };
  for (let q = 0; q < len; q += 2) plot(strip, ctx, sc + q, sledge.r + Math.round((sledge.drop * q) / len) + 1, '\\', 0.4, BLUE, 0.6);
}

// the windows, and the children who ride the sledge run and climb back up
function liveMain(live, ctx) {
  showPanes(live, ctx, panes[1], ROSE);
  if (!sledge) return;
  for (let k = 0; k < 3; k++) {
    const u = ctx.still ? 0.3 + 0.25 * k : ((ctx.time + k * SLEDGE_RUN * 0.37) % SLEDGE_RUN) / SLEDGE_RUN, down = u < 0.45, p = down ? (u / 0.45) ** 1.6 : 1 - (u - 0.45) / 0.55;
    const c = sledge.c + Math.round(p * sledge.len), r = sledge.r + Math.round(p * sledge.drop), hue = HUES[k + 1];
    plot(live, ctx, c, r - 2, 'o', 0.85, hue, 0.95); plot(live, ctx, c, r - 1, down ? '\\' : '|', 0.85, hue, 0.95);
    plot(live, ctx, c + (down ? 0 : 1), r, '=', 0.8, GOLD, 0.9); plot(live, ctx, c + (down ? 1 : 2), r, down ? '>' : '=', 0.8, GOLD, 0.9);
    if (!down) plot(live, ctx, c, r, '|', 0.85, hue, 0.95);
  }
}

// the great fir of the square: saw-toothed tiers under snow, a trunk and a star; its lights are live
function greatFir(strip, ctx, c, base, h) {
  baubles = [];
  for (let k = 0; k < h - 3; k++) {
    const r = base - h + k, half = Math.round(((k + 1) / h) * h * 0.34 + (k % 5) * 0.9);
    strip.fill(c - half, r, c + half, r, 0.28, TEAL);
    for (let q = c - half + 1; q < c + half; q++) {
      const v = cellRand(q * 53 + r, 47), snow = k % 5 === 4 && v < 0.5;
      plot(strip, ctx, q, r, snow ? '▒' : v < 0.5 ? '░' : '▒', snow ? (ctx.dark ? 0.55 : 0.25) : 0.55, snow ? BLUE : TEAL, snow ? 0.2 : 0.8, snow && ctx.dark ? 0.3 : 0);
      if (!snow && v > 0.9 && k > 2) baubles.push(q, r);
    }
    plot(strip, ctx, c - half, r, half ? '/' : '^', 0.7, TEAL, 0.9); if (half) plot(strip, ctx, c + half, r, '\\', 0.7, TEAL, 0.9);
  }
  for (let r = base - 3; r <= base; r++) { strip.fill(c - 1, r, c + 1, r, 0.3, GOLD); for (const dc of [-1, 0, 1]) plot(strip, ctx, c + dc, r, '█', 0.6, GOLD, 0.8); }
  return { c, top: base - h - 1, base, h };
}

// a market stall: a striped awning with a fringe on two posts, a shelf of goods, a counter and a lantern
function stall(strip, ctx, c, base, w, h, n) {
  const hue = n % 2 ? ROSE : GOLD, top = base - h + 1, mid = c + (w >> 1);
  strip.fill(c + 1, top + 3, c + w - 2, base, 0.26, TEAL);
  for (let k = 0; k < 3; k++) {
    strip.fill(c + 2 - k, top + k, c + w - 3 + k, top + k, 0.28, hue);
    for (let q = c + 3 - k; q < c + w - 3 + k; q++) plot(strip, ctx, q, top + k, ((q - c) >> 1) % 2 ? '▒' : '░', 0.62, ((q - c) >> 1) % 2 ? hue : BLUE, 0.88);
    plot(strip, ctx, c + 2 - k, top + k, '/', 0.68, hue, 0.9); plot(strip, ctx, c + w - 3 + k, top + k, '\\', 0.68, hue, 0.9);
  }
  for (let q = c; q < c + w; q++) { plot(strip, ctx, q, top + 3, '▼', 0.68, HUES[(q + n) & 3], 0.9); plot(strip, ctx, q, base - 2, '=', 0.62, hue, 0.88); if (q > c && q < c + w - 1) { plot(strip, ctx, q, base - 1, '#', 0.5, TEAL, 0.75); plot(strip, ctx, q, base, '#', 0.5, TEAL, 0.75); } }
  for (let r = top + 4; r <= base; r++) { plot(strip, ctx, c + 1, r, '|', 0.65, hue, 0.88); plot(strip, ctx, c + w - 2, r, '|', 0.65, hue, 0.88); }
  for (let q = c + 3; q < c + w - 3; q += 2) plot(strip, ctx, q, base - 3, 'o@*0'[(q + n) & 3], 0.7, HUES[(q >> 1) & 3], 0.92, ctx.dark ? 0.12 : 0.06);
  plot(strip, ctx, mid, top + 4, '|', 0.6, GOLD, 0.85); plot(strip, ctx, mid, top + 5, '*', 0.85, GOLD, 1, ctx.dark ? 0.4 : 0.28);
  snowOn(strip, ctx, c + 2, c + w - 3);
}

// a stack of gifts: boxes in the accents, each with a ribbon and a bow
function gifts(strip, ctx, c, base, n) {
  let r = base, left = c, w = 6 + (n % 4);
  for (let k = 0; k < 2 + (n % 2) && w > 2; k++) {
    const h = 3 + ((n + k) % 2), hue = HUES[(n + k) % 4], mid = left + (w >> 1);
    strip.fill(left, r - h + 1, left + w - 1, r, 0.3, hue);
    for (let q = left; q < left + w; q++) { plot(strip, ctx, q, r - h + 1, '_', 0.68, hue, 0.9); plot(strip, ctx, q, r, '_', 0.68, hue, 0.9); }
    for (let rr = r - h + 2; rr <= r; rr++) { plot(strip, ctx, left, rr, '|', 0.68, hue, 0.9); plot(strip, ctx, left + w - 1, rr, '|', 0.68, hue, 0.9); plot(strip, ctx, mid, rr, '+', 0.75, hue === GOLD ? ROSE : GOLD, 0.95); }
    r -= h; left += 1 + (k % 2); w -= 2 + (k % 2);
    if (k === 1 + (n % 2) - 0 || w <= 2) plot(strip, ctx, mid, r, '&', 0.8, hue === GOLD ? ROSE : GOLD, 0.95, ctx.dark ? 0.2 : 0.1);
  }
}

function paintSquare(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.8), P = strip.period;
  const crest = ground(strip, ctx, { row: base, bumps: narrow(ctx) ? 1 : 2.4 * u, size: 40, seed: 41, ink: 0.5, hue: BLUE, tint: 0.55, solid: 0.21, fade: 32, texture: 0.55, floor: 0.45, glyphs: '.,·:' });
  haze(strip, ctx, { r0: base - 8, r1: base - 2, density: 0.36, seed: 47, ink: 0.42, hue: BLUE });
  const at = Math.round(P * 0.36);
  scatter(strip, 43, 34, 66, (c, n, rnd) => {
    const w = Math.round((16 + 9 * rnd) * u);
    if (c + w > at - 24 * u && c < at + 40 * u) return;
    stall(strip, ctx, c, Math.max(crest[c], crest[strip.wrap(c + w)]), w, Math.round((10 + 3 * cellRand(n, 44)) * u), n);
  });
  tree = greatFir(strip, ctx, at, crest[at] + 1, Math.round(44 * u));
  for (let k = 0; k < 5; k++) {
    const c = at + Math.round(19 * u) + k * 4, b = crest[strip.wrap(c)], hue = HUES[(k + 1) % 4], tall = 5 + (k % 3);
    plot(strip, ctx, c, b - tall - 1, k % 2 ? '^' : '_', 0.75, ROSE, 0.9); plot(strip, ctx, c, b - tall, 'O', 0.85, hue, 0.92);
    for (let dr = 1; dr < tall; dr++) { strip.fill(c - 1, b - dr, c + 1, b - dr, 0.3, hue); for (const dc of [-1, 0, 1]) plot(strip, ctx, c + dc, b - dr, dc ? (dr > tall - 3 ? (dc < 0 ? '/' : '\\') : '|') : '█', 0.72, hue, 0.88); }
    plot(strip, ctx, c + 1, b - tall + 2, k % 2 ? '■' : '*', 0.85, GOLD, 1, ctx.dark ? 0.35 : 0.25);
  }
  garland = [];
  let last = -1, lastTop = 0;
  const post = Math.round(15 * u);
  scatter(strip, 45, 28, 50, (c) => {
    if (Math.abs(c - at) < 18 * u) { last = -1; return; }
    const top = crest[c] - post;
    for (let r = top; r <= crest[c]; r++) plot(strip, ctx, c, r, '|', 0.68, TEAL, 0.88);
    plot(strip, ctx, c - 1, top, '(', 0.6, TEAL, 0.85); plot(strip, ctx, c + 1, top, ')', 0.6, TEAL, 0.85);
    garland.push(c, top - 1, -1);
    if (last >= 0) for (let q = 1; q < c - last; q++) { const r = Math.round(lastTop + 2 + ((top - lastTop) * q) / (c - last) + 3 * Math.sin((Math.PI * q) / (c - last))); if (q % 4 === 2) garland.push(last + q, r, q >> 2); else plot(strip, ctx, last + q, r, '~', 0.5, TEAL, 0.75); }
    last = c; lastTop = top;
  });
  scatter(strip, 49, 9, 24, (c, n, rnd) => {
    const r = Math.min(ctx.ground - 4, crest[c] + 5 + Math.round(22 * u * rnd)), w = 3 + (n % 5);
    if (n % 3 === 1) gifts(strip, ctx, c, r, n);
    else if (n % 3) sprite(strip, ctx, c, r - 1, [`.${'░'.repeat(w)}.`, `(${'%'.repeat(w)})`], { ink: 0.5, hue: n % 2 ? TEAL : BLUE, tint: 0.75, solid: 0.24 });
    else for (let j = 0; j < 10 + w; j++) plot(strip, ctx, c + j, r, j % 5 === 2 ? '~' : '-', 0.42, BLUE, 0.6);
  });
}

// the lights of the great fir, the star on it, and the lamps and bulbs of the garlands
function liveSquare(live, ctx) {
  const t = ctx.time, glint = glintAge < GLINT_LIFE ? Math.sin(Math.PI * glintAge / GLINT_LIFE) : 0, base = (ctx.dark ? 0.18 : 0.1) + 0.35 * ctx.solved + 0.5 * glint;
  for (let k = 0; k < baubles.length; k += 2) plot(live, ctx, baubles[k], baubles[k + 1], '●', 0.8, HUES[(k >> 1) & 3], 0.95, base * (0.55 + 0.45 * Math.sin(t * 0.9 + k * 1.7)));
  if (tree) { plot(live, ctx, tree.c, tree.top, '*', 0.9, GOLD, 1, 0.4 + 0.2 * Math.sin(t * 1.1) + 0.3 * glint); plot(live, ctx, tree.c - 1, tree.top, '-', 0.6, GOLD, 0.9, 0.2); plot(live, ctx, tree.c + 1, tree.top, '-', 0.6, GOLD, 0.9, 0.2); plot(live, ctx, tree.c, tree.top - 1, '|', 0.6, GOLD, 0.9, 0.2); }
  for (let k = 0; k < garland.length; k += 3) {
    const lamp = garland[k + 2] < 0;
    plot(live, ctx, garland[k], garland[k + 1], '●', lamp ? 0.85 : 0.7, lamp ? GOLD : HUES[(garland[k + 2] & 1) * 3], lamp ? 1 : 0.9, lamp ? (ctx.dark ? 0.3 : 0.25) * (0.8 + 0.2 * Math.sin(t * 0.7 + k)) + base : base * 0.7);
  }
}

// a snowman, each from its seed: three balls or two, a hat, a scarf, a carrot nose, coal buttons and stick arms
function snowman(strip, ctx, c, base, n, u) {
  const radii = (n % 3 ? [4.4, 3.2, 2.2] : [4, 2.6]).map((v) => Math.max(1.6, v * Math.max(0.7, u))), ink = ctx.dark ? 0.75 : 0.6, hot = ctx.dark ? 0.25 : 0;
  let foot = base, head = 0, neck = 0;
  radii.forEach((R, k) => {
    const cy = foot - R;
    for (let r = Math.round(cy - R); r <= Math.round(cy + R); r++) {
      const half = Math.round(Math.sqrt(Math.max(0, R * R - (r - cy) ** 2)) * 1.25);
      strip.fill(c - half, r, c + half, r, 0.32, BLUE);
      for (let q = c - half; q <= c + half; q++) plot(strip, ctx, q, r, q === c - half ? '(' : q === c + half ? ')' : cellRand(q * 31 + r, n) < 0.3 ? '·' : '░', q === c - half || q === c + half ? ink : ink * 0.6, BLUE, 0.25, hot);
    }
    if (k === radii.length - 1) head = Math.round(cy); else { if (k === radii.length - 2) neck = Math.round(cy - R); plot(strip, ctx, c, Math.round(cy), '•', 0.8, TEAL, 0.9); }
    foot = Math.round(cy - R * 0.8);
  });
  const top = head - Math.round(radii[radii.length - 1]);
  for (const dc of [-1, 1]) plot(strip, ctx, c + dc, head - 1, '•', 0.85, TEAL, 0.9);
  plot(strip, ctx, c + 1, head, '>', 0.85, GOLD, 1, ctx.dark ? 0.2 : 0.1);
  for (let q = -3; q <= 3; q++) plot(strip, ctx, c + q, neck, '=', 0.8, ROSE, 0.95);
  plot(strip, ctx, c + 3, neck + 1, '|', 0.8, ROSE, 0.95); plot(strip, ctx, c + 3, neck + 2, '|', 0.8, ROSE, 0.95);
  if (n % 2) { for (let q = -3; q <= 3; q++) plot(strip, ctx, c + q, top, '_', 0.8, TEAL, 0.92); for (const dr of [1, 2, 3]) { strip.fill(c - 2, top - dr, c + 2, top - dr, 0.32, TEAL); for (let q = -2; q <= 2; q++) plot(strip, ctx, c + q, top - dr, dr === 1 ? '=' : '█', 0.75, dr === 1 ? ROSE : TEAL, 0.92); } }
  else for (let k = 0; k < 3; k++) for (let q = -2 + k; q <= 2 - k; q++) plot(strip, ctx, c + q, top - k, q === -2 + k ? '/' : q === 2 - k ? '\\' : '▒', 0.75, ROSE, 0.92);
  for (const d of [-1, 1]) for (let k = 1; k <= 4; k++) plot(strip, ctx, c + d * (Math.round(radii[radii.length - 2] * 1.25) + k), neck + 3 - (n % 2 ? k : (k >> 1)), d * (n % 2 ? 1 : 1) > 0 ? '/' : '\\', 0.75, GOLD, 0.9);
}

function paintWall(strip, ctx) {
  const u = unit(ctx);
  groundRow = ctx.ground;
  const crest = ground(strip, ctx, { row: groundRow, bumps: 3.2, size: 15, seed: 51, ink: 0.6, hue: BLUE, tint: 0.6, solid: 0.28, fade: 14, texture: 0.85, floor: 0.6, glyphs: '.,·:~' });
  for (let c = 0; c < strip.period; c++) {
    if (c % 46 > 39) continue;
    const b = crest[c - (c % 4)];
    for (let k = 1; k <= 3; k++) { strip.fill(c, b - k, c, b - k, 0.3, TEAL); plot(strip, ctx, c, b - k, (c + k * 2) % 4 ? '_' : '|', 0.62, TEAL, 0.82); }
    plot(strip, ctx, c, b - 4, c % 3 ? '▒' : '░', ctx.dark ? 0.6 : 0.3, BLUE, 0.2, ctx.dark ? 0.3 : 0);
  }
  scatter(strip, 53, 6, 17, (c, n, rnd) => {
    const b = n % 3 ? crest[c] - 4 : groundRow + 3 + Math.round(5 * rnd), w = 3 + (n % 3);
    sprite(strip, ctx, c, b - 1, [`(${'%'.repeat(w)})`, `(${'%'.repeat(w)})`], { ink: 0.65, hue: TEAL, tint: 0.88, solid: 0.3 });
    for (let j = 1; j <= w; j += 2) plot(strip, ctx, c + j, b - (j % 4 === 1 ? 1 : 0), '•', 0.85, ROSE, 1, ctx.dark ? 0.25 : 0.15);
  });
  scatter(strip, 57, 54, 110, (c, n) => snowman(strip, ctx, c, groundRow + 3, n, u));
  wallLamps = [];
  scatter(strip, 55, 46, 82, (c, n, rnd) => {
    const h = Math.round((31 + 7 * rnd) * u), top = groundRow - h;
    for (let r = top; r <= groundRow + 1; r++) plot(strip, ctx, c, r, '|', 0.78, TEAL, 0.92);
    for (const d of [-1, 1]) { plot(strip, ctx, c + d, top + 2, '_', 0.7, TEAL, 0.9); plot(strip, ctx, c + 2 * d, top + 2, d < 0 ? '(' : ')', 0.7, TEAL, 0.9); wallLamps.push(c + 2 * d, top + 1); }
    plot(strip, ctx, c, top - 1, '^', 0.75, TEAL, 0.9);
    for (const [dc, dr, ch] of [[-1, 6, '('], [1, 6, ')'], [0, 5, '_'], [0, 7, '•']]) plot(strip, ctx, c + dc, top + dr, ch, 0.8, ch === '•' ? ROSE : TEAL, 0.95, ch === '•' ? 0.2 : 0);
    plot(strip, ctx, c - 1, groundRow + 1, '/', 0.7, TEAL, 0.9); plot(strip, ctx, c + 1, groundRow + 1, '\\', 0.7, TEAL, 0.9);
    if (n % 2) for (let k = 0; k < 4; k++) plot(strip, ctx, c + 1 + (k & 1), top + 9 + k, k % 2 ? '\\' : '/', 0.7, ROSE, 0.9);
  });
}

function liveWall(live, ctx) {
  const flare = solveAge < SOLVE_LIFE ? Math.sin(Math.PI * solveAge / SOLVE_LIFE) : 0;
  for (let k = 0; k < wallLamps.length; k += 2) plot(live, ctx, wallLamps[k], wallLamps[k + 1], '●', 0.85, GOLD, 1, (ctx.dark ? 0.3 : 0.25) * (0.8 + 0.2 * Math.sin(ctx.time * 0.7 + k)) + 0.3 * ctx.solved + 0.5 * flare);
}

// the bright star across the whole sky, with a long tail
function star(layer, ctx) {
  if (starAge >= STAR_LIFE) return;
  const u = starAge / STAR_LIFE, env = smooth(0, 0.08, u) * smooth(1, 0.88, u), dir = starCount % 2 ? -1 : 1;
  const hc = Math.round(dir > 0 ? u * (ctx.cols + 40) - 20 : ctx.cols + 20 - u * (ctx.cols + 40)), hr = Math.round(ctx.top + 3 + 9 * Math.sin(Math.PI * u) * (0.4 + 0.6 * cellRand(starCount, 4)));
  for (const [dc, dr, ch] of [[0, 0, '*'], [-1, 0, '-'], [1, 0, '-'], [0, -1, '|'], [0, 1, '|']]) plot(layer, ctx, hc + dc, hr + dr, ch, 0.85 * env, GOLD, 1, (ch === '*' ? 0.9 : 0.4) * env);
  for (let k = 2; k <= 16; k++) plot(layer, ctx, hc - dir * k, hr + Math.round(k * 0.12 * (0.5 - u) * 4), k % 3 ? '·' : '∘', (0.7 - 0.04 * k) * env, k < 8 ? GOLD : ROSE, 0.9 * env, (0.5 - 0.03 * k) * env);
}

// smoke from the chimney of street `n` nearest canvas px x
function puff(ctx, n, x, count) {
  const strip = n ? mainStrip : backStrip;
  let best = null;
  for (const ch of chimneys[n]) if (!best || Math.abs(strip.x(ch.c) - x) < Math.abs(strip.x(best.c) - x)) best = ch;
  if (!best) return;
  for (let i = 0; i < count; i++) { const k = ++seq; ctx.emit({ x: strip.x(best.c) + (cellRand(k, 1) - 0.5) * ctx.cell * 2, y: yOf(ctx, best.r) - i * 3, vx: (cellRand(k, 2) - 0.3) * 8, vy: -(9 + 9 * cellRand(k, 3)), ph: cellRand(k, 4) * 6.28, life: 0, smoke: true }); }
}

/**
 * The scene of Christmas Eve.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'christmas-eve',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky },
    { id: 'hills', depth: 0.12, period: PERIOD.hills, paint: paintHills },
    { id: 'back', depth: 0.3, period: PERIOD.back, paint: paintBack, live: liveBack },
    { id: 'main', depth: 0.52, period: PERIOD.main, paint: paintMain, live: liveMain },
    { id: 'square', depth: 0.8, period: PERIOD.square, paint: paintSquare, live: liveSquare },
    { id: 'wall', depth: 1, period: PERIOD.wall, paint: paintWall, live: liveWall },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') puff(ctx, 1, Number.isFinite(d.x) ? d.x : ctx.width / 2, 6);
    else if (kind === 'word') boost = Math.min(0.6, boost + 0.1);
    else if (kind === 'check' || kind === 'reveal') glintAge = 0;
    else if (kind === 'load') boost = 0;
    else if (kind === 'solve') {
      solveAge = 0; glintAge = 0; starAge = 0; starCount++;
      for (let i = 0; i < 120; i++) {
        const k = ++seq, n = i % 3 ? 1 : 0, list = chimneys[n], strip = n ? mainStrip : backStrip, from = i % 5 === 0 && spire ? spire : list[k % Math.max(1, list.length)];
        if (from) ctx.emit({ x: (i % 5 === 0 ? backStrip : strip).x(from.c), y: yOf(ctx, from.r), vx: (cellRand(k, 1) - 0.5) * 50, vy: -(40 + 80 * cellRand(k, 2)), hue: HUES[k & 3], life: -cellRand(k, 3) * 0.7, spark: true });
      }
    }
  },

  busy: () => glintAge < GLINT_LIFE || solveAge < SOLVE_LIFE || starAge < STAR_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time;
    glintAge += dt; solveAge += dt; starAge += dt;
    if (!ctx.still && starAge > STAR_LIFE && t >= starAt) { starAge = 0; starCount++; starAt = t + EVENT_EVERY * (0.7 + 0.6 * cellRand(starCount, 9)); }
    star(layer, ctx);
    if (solveAge < STAR_LIFE * 0.8 && starAge < STAR_LIFE) {
      const u = starAge / STAR_LIFE, dir = starCount % 2 ? -1 : 1, k = ++seq;
      ctx.emit({ x: (dir > 0 ? u : 1 - u) * (ctx.width + 280) - 140, y: yOf(ctx, ctx.top + 3 + 9 * Math.sin(Math.PI * u) * (0.4 + 0.6 * cellRand(starCount, 4))), vx: (cellRand(k, 1) - 0.5) * 30, vy: 4 + 26 * cellRand(k, 2), hue: HUES[k & 3], life: 0.2, spark: true });
    }
  },

  particles: {
    max: MAX_FLAKES,
    rate: 13,
    spawn(ctx) {
      const k = ++seq, first = spawned++ < MAX_FLAKES - 20, n = k & 1, list = chimneys[n];
      if (!first && k % 5 === 0 && list.length) { const ch = list[(k >> 3) % list.length]; return { x: (n ? mainStrip : backStrip).x(ch.c), y: yOf(ctx, ch.r), vx: 3 + 4 * cellRand(k, 2), vy: -(6 + 5 * cellRand(k, 3)), ph: cellRand(k, 4) * 6.28, life: 0, smoke: true }; }
      const near = cellRand(k, 5) < 0.3;
      return { x: cellRand(k, 1) * ctx.width, y: first ? cellRand(k, 8) * ctx.height : -4, vy: near ? 16 + cellRand(k, 2) * 9 : 7 + cellRand(k, 2) * 5, ph: cellRand(k, 3) * 6.28, near, life: 0 };
    },
    step(p, dt, ctx) {
      p.life += dt;
      if (p.spark) { if (p.life < 0) return true; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 34 * dt; return p.life < 2.2; }
      if (p.smoke) { p.x += (p.vx + Math.sin(p.life * 1.3 + p.ph) * 5) * dt; p.y += p.vy * dt; return p.life < 5; }
      p.x += Math.sin(p.y * 0.05 + p.ph) * (p.near ? 7 : 3) * dt; p.y += p.vy * dt;
      return p.y < yOf(ctx, groundRow + 5);
    },
    sprite(p, ctx) {
      if (p.spark) return p.life < 0 ? [' ', 0] : [p.life < 1.2 ? '*' : '·', 0.8 * (1 - p.life / 2.2), 0.95, ctx.dark ? 0.5 : 0.3, p.hue];
      if (p.smoke) return [p.life < 1.5 ? '°' : p.life < 3 ? 'o' : '∘', 0.5 * (1 - p.life / 5), 0.5, 0, BLUE];
      return p.near ? ['*', 0.55, 0, ctx.dark ? 0.2 : 0] : ['·', 0.4];
    },
  },
};
