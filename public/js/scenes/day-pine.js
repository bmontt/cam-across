// ── day-pine ── a mountain forest at dawn above a lake, seen from the side in six layers of depth ──
// One valley from the dawn sky down to the water. The sky warms toward the horizon behind long clouds,
// with the last stars, a low sun and a hawk that circles. Far back stands a range of sharp peaks: snow
// above the snow line that takes the alpenglow on the faces toward the sun and lies blue in the shade,
// hatched rock below it. In front of the range a foothill ridge is dense with small firs, with a cliff
// where a waterfall drops and a fire lookout on stilts. Nearer lies the valley side: conifers of many
// builds, log cabins with a lit window and chimney smoke, boulders, log piles and signposts. Then the
// great pines: trunks with bark and broken stubs that rise half the page to tiers of drooping boughs
// hung with cones, old snags with a nest, boulders with lichen, ferns, fallen logs, a tent by a campfire
// that flickers, and a bear that ambles through. Along the bottom lies the lake: a bank, then water with
// ripples that crawl, the dark reflections of trunks, reeds and cattails, rocks, lily pads, jetties, a
// heron, and a canoe that is paddled slowly across; the sun lays a path of gold on the water. Mist hangs
// in bands between the layers. Every layer is a filled slope down to where the next one covers it, and
// drifts sideways at its own speed, the far ones slowest, wrapping. Motes of light rise from the water
// over the whole page, and now and then a skein of geese crosses it. A typed letter drops needles from
// the pines over its column and spreads a ring on the lake, a finished entry sends a bank of mist across
// the page, Check and Reveal send birds up from the trees, and a solve bursts the sun into rays, throws
// sparks in all four accents over the sky and raises glints from the whole lake; afterwards the mist is
// gone, the peaks blaze and the windows and the fire stay bright. Reduced motion shows the valley
// without drift.
import { cellRand } from '../ascii.js';
import { smooth, plot, picture, yOf, baseRow, unit, wrapNoise, ridge, ground, treeline, scatter, haze, stars, celestial, sprite, erase } from './kit.js';

const PINE = 0.2, BARK = 0.5, BLUE = 0.7, GOLD = 0.9; // the accents of the day: needles, wood and alpenglow, water, rock and mist, light
const HUES = [PINE, BARK, BLUE, GOLD];
const DEPTH = { peaks: 0.12, foothill: 0.32, valley: 0.56, pines: 0.8 };
const PERIOD = { peaks: 560, foothill: 520, valley: 480, pines: 440, lake: 380 }; // the least width of each strip in cells
const RING_LIFE = 1.2, MIST_LIFE = 1.5, RAYS_LIFE = 3.0, GEESE_LIFE = 26, GEESE_EVERY = 60; // seconds
const BEAR_SPEED = 0.7, CANOE_SPEED = 1.1; // cells a second
const MAX_MOTES = 70;
const BEAR = [['  ▒▓▓▓▓▓(●', ' ▓▓▓▓▓▓▓▓^', ' /|   |\\  '], ['  ▒▓▓▓▓▓(●', ' ▓▓▓▓▓▓▓▓^', ' |\\   /|  ']];
const CANOE = [['   o  \\  ', '\\__|___\\/'], ['   o /   ', '\\__|__/_/']];
const HERON = ['  _ ', ' (●>', '  ) ', ' /▒ ', '  | ', '  | '];

let seq = 0, spawned = 0, ringAge = 9, ringX = 0, mistAge = 9, raysAge = 9, burstAt = 0, geeseAge = 99, geeseAt = 28, geeseCount = 0;
let sun = { c: 0, r: 0 }, canopy = 0, shore = 0, pinesCrest = new Int16Array(0);
let falls = [], panes = [], smokes = [], fires = [];
let skyStrip = null, lakeStrip = null; // the painted strips of the sky and the lake: they turn a place on the screen into a layer column

// things that stand on the slope of a layer under its crest: `fn(c, r, n, rnd)` at seeded places, `from` to `to` rows below the crest
function strew(strip, crest, seed, min, max, from, to, fn) {
  scatter(strip, seed, min, max, (c, n, rnd) => fn(c, crest[c] + from + Math.round((to - from) * cellRand(n, seed + 1)), n, rnd));
}

// a conifer: a trunk `w` cells wide with bark, bare for a share of its height with broken stubs, then tiers of drooping boughs drawn as needles
// that slant away from the trunk; the share of bare trunk, the depth of a tier, the spread and the cones come from the seed
function conifer(strip, ctx, c, base, h, w, seed, o) {
  const bare = Math.round(h * (o.bare ?? 0.08 + 0.3 * cellRand(seed, 1))), tier = 3 + Math.floor(cellRand(seed, 2) * 4), wide = (0.16 + 0.14 * cellRand(seed, 3)) * (o.spread ?? 1), top = base - h, half0 = w >> 1;
  for (let k = 0; k < h - bare; k++) {
    const r = top + k, within = k % tier, half = Math.max(0, Math.round(k * wide * 0.8 + within * (0.5 + wide) - 0.4)) + (k > 2 ? half0 : 0);
    if (half === 0) { plot(strip, ctx, c, r, k === 0 ? '^' : '|', o.ink, PINE, o.tint); continue; }
    strip.fill(c - half, r, c + half, r, o.solid, PINE);
    for (let q = c - half + 1; q < c + half; q++) {
      const v = cellRand(q * 31 + r, seed + 4);
      if (q === c) plot(strip, ctx, q, r, '|', o.ink * 0.8, BARK, o.tint * 0.8);
      else if (within === tier - 1 ? v < 0.85 : v < 0.42) plot(strip, ctx, q, r, q < c ? '/' : '\\', o.ink * (within === tier - 1 ? 0.9 : 0.7), PINE, o.tint * 0.85);
    }
    plot(strip, ctx, c - half, r, '/', o.ink, PINE, o.tint); plot(strip, ctx, c + half, r, '\\', o.ink, PINE, o.tint);
    if (o.cones && within === tier - 1 && half > 3) { plot(strip, ctx, c - half + 1, r + 1, 'o', 0.7, BARK, 0.9); if (cellRand(r, seed + 5) < 0.6) plot(strip, ctx, c + half - 2, r + 1, 'o', 0.7, BARK, 0.9); }
  }
  for (let r = base - bare; r <= base + (w > 1 ? 2 : 0); r++) {
    const flare = w > 1 && base - r < 3 ? 3 - (base - r) : 0;
    strip.fill(c - half0 - flare, r, c + half0 + flare, r, 0.38, BARK);
    if (w === 1) { plot(strip, ctx, c, r, '|', 0.7, BARK, 0.85); continue; }
    for (let q = c - half0 + 1; q < c + half0; q++) if ((q + r) % 3 === 0 || cellRand(q * 7 + r, seed + 6) < 0.2) plot(strip, ctx, q, r, (q + r) % 2 ? ')' : '(', 0.55, BARK, 0.75);
    plot(strip, ctx, c - half0 - flare, r, flare ? '/' : '|', 0.75, BARK, 0.9); plot(strip, ctx, c + half0 + flare, r, flare ? '\\' : '|', 0.75, BARK, 0.9);
    if (!flare && cellRand(r, seed + 7) < 0.16) { const side = cellRand(r, seed + 8) < 0.5 ? -1 : 1; plot(strip, ctx, c + side * (half0 + 1), r, '-', 0.7, BARK, 0.85); plot(strip, ctx, c + side * (half0 + 2), r, side > 0 ? '\\' : '/', 0.6, BARK, 0.8); }
  }
}

// a snag: a dead trunk with bare limbs and a nest of sticks in its top
function snag(strip, ctx, c, base, h, w, seed) {
  const half = w >> 1;
  for (let r = base - h; r <= base + 2; r++) {
    const flare = base - r < 3 ? 3 - (base - r) : 0;
    strip.fill(c - half - flare, r, c + half + flare, r, 0.36, BLUE);
    plot(strip, ctx, c - half - flare, r, flare ? '/' : '|', 0.7, BLUE, 0.8); plot(strip, ctx, c + half + flare, r, flare ? '\\' : '|', 0.7, BLUE, 0.8);
    if (cellRand(r, seed) < 0.3) plot(strip, ctx, c, r, ':', 0.5, BLUE, 0.7);
  }
  for (let k = 0; k < 6; k++) {
    const dir = (k + seed) % 2 ? 1 : -1, r0 = base - Math.round(h * (0.3 + 0.11 * k)), len = 3 + Math.round(cellRand(seed + k, 1) * h * 0.14);
    for (let j = 1; j <= len; j++) plot(strip, ctx, c + dir * (half + j), r0 - Math.round(j * 0.6), j === len ? (dir > 0 ? '/' : '\\') : '-', 0.7, BLUE, 0.8);
  }
  picture(strip, ctx, c - 3, base - h - 2, [' v^v^v ', '\\=====/'], 0.75, BARK, 0.9);
}

// a boulder: a dome with an outline and a few marks, with lichen on its top
function boulder(strip, ctx, c, base, w, h) {
  for (let k = 0; k < h; k++) {
    const half = Math.max(1, Math.round((w / 2) * Math.sqrt(1 - ((h - 1 - k) / h) ** 2))), r = base - (h - 1 - k);
    strip.fill(c - half, r, c + half, r, 0.34, BLUE);
    for (let q = c - half + 1; q < c + half; q++) if (k === 0) plot(strip, ctx, q, r, cellRand(q, w) < 0.5 ? '"' : '_', 0.65, GOLD, 0.85); else if (cellRand(q * 13 + r, w) < 0.2) plot(strip, ctx, q, r, k % 2 ? '.' : '/', 0.5, BLUE, 0.7);
    plot(strip, ctx, c - half, r, '(', 0.7, BLUE, 0.85); plot(strip, ctx, c + half, r, ')', 0.7, BLUE, 0.85);
  }
}

// a fern: fronds that fan out from one foot and droop at their tips
function fern(strip, ctx, c, base, h, seed) {
  const n = 5 + (seed % 3);
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n - 0.5) * 2.3 + (cellRand(seed + k, 1) - 0.5) * 0.2, len = Math.max(2, Math.round(h * (0.7 + 0.3 * cellRand(seed + k, 2))));
    for (let j = 1; j <= len; j++) {
      const f = j / len;
      plot(strip, ctx, Math.round(c + Math.sin(a) * j * 1.2 + Math.sign(a) * f * f * len * 0.35), Math.round(base - Math.cos(a) * j + f * f * len * 0.3), j === len ? '\'' : Math.abs(a) < 0.25 ? '|' : a > 0 ? '/' : '\\', 0.7, PINE, 0.9);
    }
  }
}

// a log cabin under a pitched roof with a stone chimney, a door and a window; the window goes to `panes`, the chimney top to `smokes`
function cabin(strip, ctx, c, base, w, h, seed) {
  const top = base - h, c1 = c + w - 1, rh = Math.max(2, Math.round(w / 3.6)), mid = c + (w >> 1);
  erase(strip, c - 2, top - rh - 2, c1 + 2, base);
  strip.fill(c, top, c1, base, 0.36, BARK);
  for (let r = top; r <= base; r++) { for (let q = c + 1; q < c1; q++) plot(strip, ctx, q, r, '=', 0.6, BARK, 0.8); plot(strip, ctx, c, r, 'o', 0.7, BARK, 0.9); plot(strip, ctx, c1, r, 'o', 0.7, BARK, 0.9); }
  for (let k = 0; k <= rh; k++) {
    const half = Math.round(((w + 4) / 2) * (1 - k / (rh + 0.7))), r = top - 1 - k;
    strip.fill(mid - half, r, mid + half, r, 0.38, PINE);
    for (let q = mid - half + 1; q < mid + half; q++) plot(strip, ctx, q, r, (q + k) % 2 ? '▒' : '░', 0.6, PINE, 0.8);
    plot(strip, ctx, mid - half, r, '/', 0.75, BARK, 0.9); plot(strip, ctx, mid + half, r, '\\', 0.75, BARK, 0.9);
  }
  const flue = c + (seed % 2 ? w - 3 : 2);
  for (let r = top - rh - 2; r < top - 1; r++) { plot(strip, ctx, flue, r, '▓', 0.7, BLUE, 0.85); }
  smokes.push(strip.wrap(flue), top - rh - 3);
  const win = c + (seed % 2 ? 2 : w - 4);
  plot(strip, ctx, win, top + Math.max(1, (h >> 1) - 1), '■', 0.6, BLUE, 0.7); plot(strip, ctx, win + 1, top + Math.max(1, (h >> 1) - 1), '■', 0.6, BLUE, 0.7);
  panes.push(strip.wrap(win), top + Math.max(1, (h >> 1) - 1), strip.wrap(win + 1), top + Math.max(1, (h >> 1) - 1));
  for (let r = base - Math.min(h - 1, 3); r <= base; r++) plot(strip, ctx, mid, r, '▓', 0.7, PINE, 0.85);
}

function paintSky(strip, ctx) {
  const horizon = baseRow(ctx, DEPTH.peaks) + 2;
  skyStrip = strip;
  stars(strip, ctx, { r0: ctx.top, r1: ctx.top + 5, density: ctx.dark ? 0.02 : 0.008, seed: 2, ink: 0.4, hue: BLUE });
  for (let r = ctx.top; r < horizon; r++) {
    const e = (r - ctx.top) / (horizon - ctx.top);
    for (let c = 0; c < strip.period; c++) if (cellRand(r * strip.period + c, 3) < 0.04 + 0.34 * e * e) { const i = r * strip.period + c; strip.amp[i] = 0.06 + 0.12 * e; strip.hue[i] = e > 0.7 ? GOLD : e > 0.4 ? BARK : BLUE; strip.tint[i] = 0.55; }
  }
  for (let k = 0; k < 11; k++) {
    const c = Math.round(strip.period * (k + cellRand(k, 5) * 0.7) / 11), r = ctx.top + 1 + Math.round(cellRand(k, 6) * Math.max(2, horizon - ctx.top - 8)), n = 18 + Math.round(cellRand(k, 7) * 34);
    for (let q = 0; q < n; q++) { plot(strip, ctx, c + q, r, q % 5 === 4 ? '~' : '-', 0.5 * Math.sin((Math.PI * (q + 0.5)) / n) + 0.14, k % 3 ? BARK : GOLD, 0.8); if (q > n * 0.3 && q < n * 0.75 && q % 2) plot(strip, ctx, c + q, r + 1, '-', 0.32, BARK, 0.7); }
  }
  sun = { c: Math.round(ctx.cols * 0.66), r: ctx.top + 7 };
  celestial(strip, ctx, { c: sun.c, r: sun.r, radius: Math.round(4 * unit(ctx)), hue: GOLD, hot: (ctx.dark ? 0.35 : 0.45) + 0.2 * ctx.solved, halo: 8 });
}

function paintPeaks(strip, ctx) {
  const u = unit(ctx), P = strip.period, base = baseRow(ctx, DEPTH.peaks) + 3, H = Math.min(27 * u, base - ctx.top + 5), clear = ctx.solved > 0.5;
  const ridged = (c, seed, size) => 1 - Math.abs(2 * wrapNoise(c, P, seed, size) - 1);
  const crest = new Int16Array(P);
  for (let c = 0; c < P; c++) crest[c] = Math.round(base - H * (0.64 * ridged(c, 11, 88) ** 1.4 + 0.27 * ridged(c, 12, 30) + 0.09 * wrapNoise(c, P, 13, 7)));
  for (let c = 0; c < P; c++) {
    const lit = crest[strip.wrap(c + 2)] > crest[strip.wrap(c - 2)], line = base - H * (0.4 + 0.14 * wrapNoise(c, P, 14, 11));
    for (let r = Math.max(0, crest[c]); r < strip.rows; r++) {
      const i = r * P + c, v = cellRand(i, 15), k = Math.min(1, (r - crest[c]) / 30);
      if (r < line) { // snow: alpenglow on the faces toward the sun, blue in the shade
        strip.solid[i] = ctx.dark ? (lit ? 0.5 : 0.26) : (lit ? 0.16 : 0.26); strip.hue[i] = lit ? BARK : BLUE;
        if (lit ? v < 0.5 : v < 0.3) plot(strip, ctx, c, r, lit ? (v < 0.2 ? '▒' : '░') : '/', lit ? 0.6 : 0.5, lit ? BARK : BLUE, 0.85, lit ? (clear ? 0.5 : 0.22) : 0);
      } else {
        strip.solid[i] = 0.26 * (1 - 0.4 * k); strip.hue[i] = BLUE;
        if (v < 0.34 * (1 - 0.5 * k)) plot(strip, ctx, c, r, r - line < 2 ? '▒' : lit ? '\\' : '/', 0.5, BLUE, 0.7);
      }
    }
    const rise = crest[strip.wrap(c + 1)] - crest[strip.wrap(c - 1)];
    plot(strip, ctx, c, crest[c], rise < 0 ? '/' : rise > 0 ? '\\' : '^', 0.6, lit ? BARK : BLUE, 0.85, lit ? 0.2 : 0);
  }
  if (!clear) haze(strip, ctx, { r0: base + 2, r1: base + 8, density: 0.5, seed: 16, ink: 0.4, hue: BLUE, run: [10, 28] });
}

function paintFoothill(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.foothill), clear = ctx.solved > 0.5;
  const crest = ridge(strip, ctx, { base: base + 2, height: 14 * u, size: 48, seed: 21, ink: 0.5, hue: PINE, tint: 0.7, solid: 0.24, fade: 30, texture: 0.5, floor: 0.5, glyphs: '/\\^\'.' });
  falls = [];
  scatter(strip, 22, 170, 260, (c) => { // a cliff with a waterfall down its face
    const w = Math.round(14 * u) + 4, h = Math.round(13 * u) + 3, b = crest[c] + Math.round(8 * u);
    for (let k = 0; k < h; k++) { const half = Math.round((w / 2) * (0.6 + 0.4 * (k / h))), r = b - h + k; strip.fill(c - half, r, c + half, r, 0.3, BLUE); for (let q = c - half; q <= c + half; q++) if (q === c - half || q === c + half) plot(strip, ctx, q, r, '|', 0.6, BLUE, 0.8); else if (k === 0) plot(strip, ctx, q, r, '_', 0.6, BLUE, 0.8); else if (cellRand(q * 5 + r, 23) < 0.3) plot(strip, ctx, q, r, k % 3 ? '|' : '-', 0.5, BLUE, 0.7); }
    falls.push({ c, r0: b - h + 1, r1: b });
  });
  treeline(strip, ctx, { base: crest, seed: 24, spacing: [2, 5], height: [Math.round(4 * u) + 1, Math.round(9 * u) + 1], ink: 0.55, hue: PINE, tint: 0.75, solid: 0.24 });
  scatter(strip, 25, 6, 15, (c, n, rnd) => conifer(strip, ctx, c, crest[c] + 3 + Math.round(cellRand(n, 26) * 9 * u), Math.round((9 + 6 * rnd) * u) + 1, 1, n * 7 + 1, { ink: 0.55, tint: 0.75, solid: 0.26 }));
  scatter(strip, 27, 210, 320, (c) => { // a fire lookout on stilts
    const b = crest[c] + 1, tall = Math.round(9 * u) + 3;
    for (let r = b - tall; r <= b; r++) { plot(strip, ctx, c, r, r % 2 ? '|' : 'x', 0.6, BARK, 0.8); plot(strip, ctx, c + 4, r, r % 2 ? '|' : 'x', 0.6, BARK, 0.8); }
    sprite(strip, ctx, c - 2, b - tall - 3, [' /^^^^^\\ ', '[■■■■■■■]', '[=======]'], { ink: 0.65, hue: BARK, tint: 0.85, solid: 0.3 });
  });
  if (!clear) haze(strip, ctx, { r0: base + 6, r1: base + 15, density: 0.5, seed: 28, ink: 0.4, hue: BLUE, run: [8, 26] });
}

function paintValley(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.valley), clear = ctx.solved > 0.5, tree = { ink: 0.65, tint: 0.85, solid: 0.3 };
  const crest = ridge(strip, ctx, { base: base + 1, height: 12 * u, size: 44, seed: 31, ink: 0.6, hue: PINE, tint: 0.75, solid: 0.26, fade: 34, texture: 0.5, floor: 0.5, glyphs: '.,:\'"^' });
  panes = []; smokes = [];
  const homes = [];
  scatter(strip, 32, 120, 210, (c, n) => { const w = Math.round((13 + (n % 3) * 3) * u) + 3; homes.push(c + (w >> 1)); cabin(strip, ctx, c, crest[strip.wrap(c + (w >> 1))] + 2, w, Math.round(4 * u) + 2, n); });
  scatter(strip, 33, 9, 21, (c, n, rnd) => {
    if (homes.some((x) => Math.abs(x - c) < 16)) return;
    conifer(strip, ctx, c, crest[c] + 1, Math.round((17 + 14 * rnd) * u), 1, n * 11 + 5, { ...tree, spread: 0.8 + 0.5 * cellRand(n, 34) });
  });
  strew(strip, crest, 35, 6, 15, 4, Math.round(24 * u), (c, r, n, rnd) => {
    switch (n % 6) {
      case 0: boulder(strip, ctx, c, r, 5 + (n % 4), 3 + (n % 2)); break;
      case 1: sprite(strip, ctx, c, r - 2, [' oo', 'oooo', 'o'.repeat(5 + (n % 3))], { ink: 0.65, hue: BARK, tint: 0.85, solid: 0.3 }); break;
      case 2: picture(strip, ctx, c, r - 4, ['[==>', ' |  ', ' |  ', ' |  '], 0.7, BARK, 0.9); break;
      case 3: fern(strip, ctx, c, r, Math.round(4 * u) + 2, n); break;
      default: conifer(strip, ctx, c, r, Math.round((8 + 6 * rnd) * u) + 2, 1, n * 3 + 2, tree);
    }
  });
  if (!clear) haze(strip, ctx, { r0: base + 8, r1: base + 18, density: 0.45, seed: 38, ink: 0.45, hue: BLUE, run: [8, 24] });
}

function paintPines(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.pines), tree = { ink: 0.75, tint: 0.95, solid: 0.38, cones: true };
  pinesCrest = ground(strip, ctx, { row: base + 1, bumps: 3 * u, size: 30, seed: 41, ink: 0.6, hue: BARK, tint: 0.7, solid: 0.3, fade: 30, texture: 0.65, floor: 0.5, glyphs: '.,:;-"\'' });
  const crest = pinesCrest;
  fires = []; canopy = base;
  scatter(strip, 43, 30, 62, (c, n, rnd) => {
    const b = crest[c], h = Math.round((44 + 20 * rnd) * u), w = Math.max(3, Math.round((3.6 + 2.6 * cellRand(n, 44)) * u)) | 1;
    canopy = Math.min(canopy, b - h);
    if (n % 6 === 4) snag(strip, ctx, c, b, Math.round(h * 0.7), w, n); else conifer(strip, ctx, c, b, h, w, n * 7 + 2, { ...tree, bare: 0.22 + 0.34 * cellRand(n, 45), spread: 0.75 + 0.6 * cellRand(n, 46) });
  });
  strew(strip, crest, 47, 7, 16, 3, Math.round(21 * u), (c, r, n, rnd) => {
    switch (n % 7) {
      case 0: boulder(strip, ctx, c, r, 8 + (n % 5), 3 + (n % 3)); break;
      case 1: fern(strip, ctx, c, r, Math.round((6 + 3 * rnd) * u) + 1, n); break;
      case 2: { const w = Math.round((10 + 9 * rnd) * u) + 3; sprite(strip, ctx, c, r - 1, [`(${'='.repeat(w)}@`, `(${'-'.repeat(w)}@`], { ink: 0.7, hue: BARK, tint: 0.85, solid: 0.34 }); plot(strip, ctx, c + (w >> 1), r - 2, '"', 0.65, PINE, 0.9); break; }
      case 3: if (n % 14 === 3) { // a tent by a campfire
        sprite(strip, ctx, c, r - 4, ['    /\\    ', '   /▒▒\\   ', '  /▒▒▒▒\\  ', ' /▒▒/\\▒▒\\ ', '/▒▒/  \\▒▒\\'], { ink: 0.75, hue: GOLD, tint: 0.9, solid: 0.34 });
        picture(strip, ctx, c + 13, r, ['\\x/'], 0.7, BARK, 0.9); fires.push(strip.wrap(c + 14), r - 1);
      } else conifer(strip, ctx, c, r, Math.round((10 + 6 * rnd) * u) + 2, 1, n * 5 + 4, tree);
        break;
      case 4: sprite(strip, ctx, c, r - 2, ['.---.', '|(@)|', '|___|'], { ink: 0.7, hue: BARK, tint: 0.85, solid: 0.36 }); break;
      case 5: for (let q = 0, w = 5 + Math.round(7 * rnd); q < w; q++) for (let k = 0; k <= Math.round(1.8 * Math.sin((Math.PI * (q + 0.5)) / w)); k++) plot(strip, ctx, c + q, r - k, (q * 3 + k) % 5 === 0 ? '*' : '%&'[(q + k) % 2], 0.7, (q * 3 + k) % 5 === 0 ? GOLD : PINE, 0.9); break;
      default: conifer(strip, ctx, c, r, Math.round((12 + 7 * rnd) * u) + 2, 1, n * 9 + 1, tree);
    }
  });
  if (ctx.solved <= 0.5) haze(strip, ctx, { r0: base - Math.round(12 * u), r1: base - Math.round(4 * u), density: 0.35, seed: 48, ink: 0.45, hue: BLUE, run: [10, 30] });
}

function paintLake(strip, ctx) {
  const u = Math.max(0.75, unit(ctx)), P = strip.period;
  shore = ctx.ground; lakeStrip = strip;
  for (let c = 0; c < P; c++) { // the bank, then the water: ripples in long dashes that thin toward the foot
    const b = shore - 1 + Math.round(1.2 * wrapNoise(c, P, 51, 18));
    for (let r = b; r < strip.rows; r++) {
      const i = r * P + c, water = r > shore, v = cellRand(i, 52);
      strip.solid[i] = water ? 0.36 - 0.012 * Math.min(10, r - shore) : 0.34; strip.hue[i] = water ? BLUE : BARK;
      if (!water) plot(strip, ctx, c, r, r === b ? '_' : v < 0.5 ? '.' : ':', 0.65, BARK, 0.8);
      else if (cellRand(Math.floor((c + r * 5) / (4 + (r % 3) * 2)) + r * 131, 53) < 0.55) plot(strip, ctx, c, r, v < 0.2 ? '~' : r % 2 ? '-' : '=', 0.6, BLUE, 0.85);
    }
  }
  scatter(strip, 54, 9, 26, (c, n, rnd) => { // the dark reflections of trunks
    for (let k = 1, len = 3 + Math.round(6 * rnd); k <= len; k++) if ((k + n) % 3) plot(strip, ctx, c + (k % 4 === 0 ? 1 : 0), shore + k, k % 2 ? '|' : ':', 0.6 - 0.04 * k, PINE, 0.85);
  });
  scatter(strip, 55, 10, 24, (c, n, rnd) => {
    switch (n % 9) {
      case 0: case 4: case 7: // reeds and cattails
        for (let q = 0, w = 4 + Math.round(8 * rnd); q < w; q += 1 + (q % 2)) { const tall = 3 + Math.round(cellRand(c + q, 56) * 6 * u); for (let j = 0; j < tall; j++) plot(strip, ctx, c + q, shore + 1 - j, j === tall - 1 && q % 3 === 0 ? '•' : cellRand(c + q, 57) < 0.3 && j > tall / 2 ? '/' : '|', 0.7, j === tall - 1 && q % 3 === 0 ? BARK : PINE, 0.9); }
        break;
      case 1: boulder(strip, ctx, c, shore + 2, 7 + (n % 5), 3 + (n % 2)); break;
      case 2: for (let q = 0; q < 9; q += 2 + (q % 3)) { plot(strip, ctx, c + q, shore + 3 + (q % 3), q % 4 ? 'o' : 'O', 0.75, PINE, 0.95); if (q % 4 === 0) plot(strip, ctx, c + q + 1, shore + 3 + (q % 3), '*', 0.8, GOLD, 1, 0.15); } break;
      case 3: { // a jetty on posts
        const w = Math.round((16 + 10 * rnd) * u);
        for (let q = 0; q < w; q++) { plot(strip, ctx, c + q, shore, '=', 0.8, BARK, 0.95); if (q % 5 === 2) for (let r = shore + 1; r <= shore + 4; r++) plot(strip, ctx, c + q, r, '|', 0.75, BARK, 0.9); }
        strip.fill(c, shore, c + w - 1, shore, 0.4, BARK);
        plot(strip, ctx, c + w - 1, shore - 1, '|', 0.75, BARK, 0.9); plot(strip, ctx, c + w - 1, shore - 2, 'o', 0.8, GOLD, 0.95, 0.15);
        break;
      }
      case 5: if (n % 18 === 5) sprite(strip, ctx, c, shore - 3, HERON, { ink: 0.8, hue: BLUE, tint: 0.9, solid: 0.3 }); else { const w = 8 + Math.round(8 * rnd); sprite(strip, ctx, c, shore + 1, [`(${'='.repeat(w)}@`], { ink: 0.7, hue: BARK, tint: 0.85, solid: 0.34 }); plot(strip, ctx, c + 3, shore, '/', 0.7, BARK, 0.85); }
        break;
      case 6: fern(strip, ctx, c, shore, Math.round(5 * u) + 1, n); break;
      default: for (let q = 0; q < 5; q++) plot(strip, ctx, c + q, shore - (q === 2 ? 1 : 0), '%&#&%'[q], 0.7, PINE, 0.9);
    }
  });
}

// the hawk, and the rays of the sun that burst at a solve
function liveSky(live, ctx) {
  const t = ctx.time;
  if (!ctx.still) picture(live, ctx, skyStrip.col(ctx.width * 0.28) + Math.round(Math.cos(t * 0.21) * 20), ctx.top + 5 + Math.round(Math.sin(t * 0.21) * 3), [['\\v/'], ['-v-'], ['/^\\']][Math.floor(t * 0.7) % 3], 0.75, BARK, 0.85);
  if (raysAge >= RAYS_LIFE) return;
  const u = raysAge / RAYS_LIFE, reach = 7 + 30 * smooth(0, 0.45, u), env = smooth(0, 0.1, u) * smooth(1, 0.6, u);
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * 6.283 + u * 0.5;
    for (let j = 7; j < reach; j += 2) plot(live, ctx, sun.c + Math.round(Math.cos(a) * j * 1.6), sun.r + Math.round(Math.sin(a) * j), j % 4 ? '·' : '+', 0.75 * env, k % 2 ? GOLD : BARK, 0.95, 0.5 * env);
  }
}

// the waterfalls: falling strokes and spray at the foot
function liveFoothill(live, ctx) {
  if (ctx.still) return;
  const step = Math.floor(ctx.time * 6);
  for (const f of falls) {
    for (let r = f.r0; r <= f.r1; r++) for (let j = 0; j < 2; j++) plot(live, ctx, f.c + j, r, (r - step + j * 2) % 4 === 0 ? '|' : (r - step + j) % 2 ? ':' : '·', 0.8, BLUE, 0.95, (r - step + j * 2) % 4 === 0 ? 0.3 : 0.1);
    for (let k = 0; k < 5; k++) plot(live, ctx, f.c + Math.round(Math.sin(ctx.time * 2 + k * 1.3) * 4), f.r1 + 1 - ((step + k) % 3), '°', 0.6, BLUE, 0.9, 0.15);
  }
}

// the windows of the cabins glow, brighter after a solve, and their chimneys smoke
function liveValley(live, ctx) {
  const t = ctx.time;
  for (let k = 0; k < panes.length; k += 2) plot(live, ctx, panes[k], panes[k + 1], '■', 0.8, GOLD, 1, (ctx.dark ? 0.35 : 0.25) * (0.8 + 0.2 * Math.sin(t * 0.7 + k)) + 0.3 * ctx.solved);
  if (!ctx.still) for (let k = 0; k < smokes.length; k += 2) {
    for (let j = 0; j < 8; j++) { const f = (t * 0.4 + j / 8) % 1; plot(live, ctx, smokes[k] + Math.round(f * f * 8 + Math.sin(t + j * 2) * 0.8), smokes[k + 1] - Math.round(f * 10), f < 0.5 ? 'o' : '°', 0.6 * (1 - f), BLUE, 0.6); }
  }
}

// the campfires flicker, and the bear ambles along the foot of the pines
function livePines(live, ctx) {
  const t = ctx.time;
  for (let k = 0; k < fires.length; k += 2) {
    const tall = ctx.still ? 2 : 1 + Math.floor((Math.sin(t * 7 + k) + 1) * 1.4);
    for (let j = 0; j < tall; j++) plot(live, ctx, fires[k] + (j === 2 ? Math.round(Math.sin(t * 5)) : 0), fires[k + 1] - j, j === tall - 1 ? '^' : '▲', 0.85, j ? GOLD : BARK, 1, (ctx.dark ? 0.45 : 0.3) + 0.2 * ctx.solved);
  }
  if (pinesCrest.length !== live.period) return;
  const c = ctx.still ? Math.round(live.period * 0.18) : Math.floor(t * BEAR_SPEED) % live.period;
  sprite(live, ctx, c, pinesCrest[live.wrap(c + 5)] + Math.round(8 * unit(ctx)) - 2, BEAR[ctx.still ? 0 : Math.floor(t * 2) % 2], { ink: 0.85, hue: BARK, tint: 0.9, solid: 0.3 });
}

// the lake: ripples that crawl, the path of gold under the sun, the ring a typed letter spreads, and the canoe
function liveLake(live, ctx) {
  const t = ctx.time, rows = live.rows, glow = (ctx.dark ? 0.3 : 0.25) + 0.3 * ctx.solved;
  if (!ctx.still) for (let r = shore + 2; r < rows; r += 2) {
    for (let k = 0; k < 14; k++) { const c = Math.floor(cellRand(k, r) * live.period + t * (0.6 + 0.3 * cellRand(k, r + 1)) * (k % 2 ? 1 : -1)); for (let j = 0; j < 4; j++) plot(live, ctx, c + j, r, j === 1 ? '~' : '-', 0.7, BLUE, 0.95, 0.12); }
  }
  const under = lakeStrip.col(skyStrip.x(sun.c));
  for (let r = shore + 1; r < rows; r++) {
    const wide = 2 + Math.round((r - shore) * 0.9);
    for (let q = -wide; q <= wide; q++) if (cellRand(q * 17 + r + (ctx.still ? 0 : Math.floor(t * 2.2 + q * 0.3)), 61) < 0.42) plot(live, ctx, under + q, r, q % 2 ? '=' : '~', 0.75, GOLD, 0.95, glow * (1 - Math.abs(q) / (wide + 1)));
  }
  if (ringAge < RING_LIFE) {
    const u = ringAge / RING_LIFE, at = lakeStrip.col(ringX), rad = 2 + u * 13, env = 1 - u;
    for (let a = 0; a < 28; a++) { const r = shore + 5 + Math.round(Math.sin(a * 0.2244) * rad * 0.3); if (r > shore) plot(live, ctx, at + Math.round(Math.cos(a * 0.2244) * rad), r, a % 14 < 7 ? '~' : '-', 0.8 * env, GOLD, 0.95, 0.4 * env); }
  }
  const c = ctx.still ? Math.round(live.period * 0.3) : Math.floor(t * CANOE_SPEED) % live.period, stroke = ctx.still ? 0 : Math.floor(t * 1.2) % 2;
  sprite(live, ctx, c, shore + 2, CANOE[stroke], { ink: 0.85, hue: BARK, tint: 0.95, solid: 0.3 });
  if (!ctx.still) for (let k = 1; k < 6; k++) plot(live, ctx, c - k * 2, shore + 4, k % 2 ? '~' : '-', 0.7 - 0.1 * k, GOLD, 0.9, 0.1);
}

/**
 * The scene of Pine.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'day-pine',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'peaks', depth: DEPTH.peaks, period: PERIOD.peaks, paint: paintPeaks },
    { id: 'foothill', depth: DEPTH.foothill, period: PERIOD.foothill, paint: paintFoothill, live: liveFoothill },
    { id: 'valley', depth: DEPTH.valley, period: PERIOD.valley, paint: paintValley, live: liveValley },
    { id: 'pines', depth: DEPTH.pines, period: PERIOD.pines, paint: paintPines, live: livePines },
    { id: 'lake', depth: 1, period: PERIOD.lake, paint: paintLake, live: liveLake },
  ],

  lift: (ctx) => [{ r0: ctx.ground - 2, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') {
      ringAge = 0; ringX = Number.isFinite(d.x) ? d.x : ctx.width / 2;
      for (let i = 0; i < 6; i++) { const k = ++seq; ctx.emit({ x: ringX + (cellRand(k, 1) - 0.5) * ctx.cell * 14, y: yOf(ctx, canopy + 6 + Math.round(cellRand(k, 2) * 14)), vy: 20 + 14 * cellRand(k, 3), ph: cellRand(k, 4) * 6.28, hue: PINE, life: 0, needle: true }); }
    } else if (kind === 'word') {
      mistAge = 0;
      const dir = d.dir === 'D' ? -1 : 1;
      for (let i = 0; i < 90; i++) { const k = ++seq, row = cellRand(k, 2); ctx.emit({ x: (dir > 0 ? -0.35 : 1) * ctx.width + cellRand(k, 1) * ctx.width * 0.35, y: ctx.height * (0.3 + 0.22 * row + 0.1 * Math.sin(k)), vx: dir * ctx.width * (0.95 + 0.25 * cellRand(k, 3)), hue: BLUE, life: 0, mist: true }); }
    } else if (kind === 'check' || kind === 'reveal') {
      for (let i = 0; i < 18; i++) { const k = ++seq; ctx.emit({ x: ctx.width * (0.06 + 0.88 * cellRand(k, 1)), y: yOf(ctx, canopy + Math.round(cellRand(k, 2) * 12)), vx: (cellRand(k, 3) - 0.3) * 60, vy: -(28 + 30 * cellRand(k, 4)), ph: cellRand(k, 5) * 6.28, hue: BARK, life: 0, bird: true }); }
    } else if (kind === 'solve') {
      raysAge = 0; burstAt = 0;
      for (let i = 0; i < 90; i++) { const k = ++seq; ctx.emit({ x: ctx.width * cellRand(k, 1), y: yOf(ctx, shore + 1) + cellRand(k, 2) * ctx.cell * 8, vy: -(26 + 60 * cellRand(k, 3)), ph: cellRand(k, 4) * 6.28, hue: HUES[i & 3], life: 0, span: 2.4 + 1.6 * cellRand(k, 5), glint: true }); }
    }
  },

  busy: () => ringAge < RING_LIFE || mistAge < MIST_LIFE || raysAge < RAYS_LIFE || geeseAge < GEESE_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time;
    ringAge += dt; mistAge += dt; raysAge += dt; geeseAge += dt;
    if (ctx.still) return;
    if (geeseAge > GEESE_LIFE && t >= geeseAt) { geeseAge = 0; geeseCount++; geeseAt = t + GEESE_LIFE + GEESE_EVERY * (0.7 + 0.6 * cellRand(geeseCount, 9)); }
    if (geeseAge < GEESE_LIFE) { // a skein of geese in a V, down across the page
      const u = geeseAge / GEESE_LIFE, env = smooth(0, 0.05, u) * smooth(1, 0.95, u), dir = geeseCount % 2 ? 1 : -1;
      const hc = Math.round((dir > 0 ? u : 1 - u) * (ctx.cols + 50)) - 25, hr = ctx.top + 3 + (ctx.ground - ctx.top) * 0.32 * u;
      for (let k = 0; k < 9; k++) {
        const arm = (k + 1) >> 1, side = k % 2 ? 1 : -1, flap = Math.sin(t * 5 + k) > 0;
        picture(layer, ctx, hc - dir * arm * 4, Math.round(hr + side * arm * 1.3 + Math.sin(t * 0.8 + k) * 0.6), [flap ? '\\v/' : '-v-'], 0.8 * env, BARK, 0.9 * env);
      }
    }
    if (raysAge < RAYS_LIFE && raysAge >= burstAt) {
      burstAt = raysAge + 0.2;
      const k = ++seq, x = ctx.width * (0.08 + 0.84 * cellRand(k, 1)), y = yOf(ctx, ctx.top + 3 + Math.round(9 * cellRand(k, 2)));
      for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283, v = 32 + 34 * cellRand(k + i, 3); ctx.emit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, hue: HUES[(i + k) & 3], life: 0, spark: true }); }
    }
  },

  particles: {
    max: MAX_MOTES,
    rate: 4,
    spawn(ctx) {
      const n = ++spawned, first = spawned <= MAX_MOTES;
      return { x: cellRand(n, 1) * ctx.width, y: first ? ctx.height * (0.1 + 0.88 * cellRand(n, 2)) : yOf(ctx, shore + 2), vy: -(4 + 6 * cellRand(n, 3)), ph: cellRand(n, 4) * 6.28, hue: n % 3 ? GOLD : BLUE, life: 0, span: 18 + 14 * cellRand(n, 5) };
    },
    step(p, dt, ctx) {
      p.life += dt;
      if (p.spark) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 22 * dt; return p.life < 1.6; }
      if (p.needle) { p.y += p.vy * dt; p.x += Math.sin(p.life * 5 + p.ph) * 8 * dt; return p.life < 4 && p.y < yOf(ctx, shore); }
      if (p.mist) { p.x += p.vx * dt; return p.life < MIST_LIFE; }
      if (p.bird) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy *= 1 - 0.4 * dt; return p.life < 3 && p.y > -8; }
      p.y += p.vy * dt; p.x += Math.sin(p.life * 0.9 + p.ph) * 5 * dt;
      return p.life < p.span && p.y > -8;
    },
    sprite(p, ctx) {
      if (p.spark) return [p.life < 0.9 ? '●' : '·', 0.7 * (1 - p.life / 1.6), 0.9, ctx.dark ? 0.5 : 0.3, p.hue];
      if (p.needle) return [Math.sin(p.life * 6 + p.ph) > 0 ? '/' : '\\', 0.7 * (1 - p.life / 4), 0.9, 0, p.hue];
      if (p.mist) return [Math.sin(p.x * 0.05) > 0 ? '~' : '-', 0.6 * Math.sin(Math.PI * p.life / MIST_LIFE), 0.7, 0, p.hue];
      if (p.bird) return [Math.sin(p.life * 16 + p.ph) > 0 ? '^' : 'v', 0.75 * (1 - p.life / 3), 0.85, 0, p.hue];
      const env = Math.sin(Math.PI * p.life / p.span);
      if (p.glint) return [p.life % 0.5 < 0.25 ? '*' : '+', 0.85 * env, 1, (ctx.dark ? 0.35 : 0.25) * env, p.hue];
      return [env > 0.6 ? '•' : '·', 0.3 + 0.35 * env, 0.85 * env, ctx.dark ? 0.4 * env : 0, p.hue];
    },
  },
};
