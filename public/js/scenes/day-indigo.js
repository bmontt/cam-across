// ── day-indigo ── a night of aurora over mountains and a lake, seen from the side in six layers ──
// One place from the stars down to the reeds of the near bank. The sky holds stars at three strengths, the
// Milky Way as a pale band, constellations whose lines draw themselves in brass, and the aurora: curtains of
// thin rays in teal with a rose fringe that sway over minutes and shimmer; now and then a meteor crosses the
// whole page. Far back stands a range of indigo mountains with snow on the peaks. In front of it rise wooded
// hills with a fire tower and a far cabin with one lit window. Nearer lies the lake: the aurora hangs in it
// as wavering strokes, wooded islands stand in the water, and a rowboat with a lantern crosses it. Then the
// shore: tall pines of many shapes, an observatory dome with an open slit and a telescope, a log cabin with
// lit windows and smoke, a lookout tower and a tent with a lantern rise a third of the page. At the front,
// the bank: reeds, rocks, a campfire with people round it, a canoe, a stargazer at a telescope and an owl on
// a post. Every layer drifts sideways at its own speed, the far ones slowest, and wraps. A typed letter
// lights a star over its column and rings the water under it, a finished entry draws the lines of the next
// constellation and brightens the light on the lake, Check and Reveal make the aurora swell, and a solve
// sends a shower of meteors over the whole sky while the aurora flares from edge to edge; the windows, the
// dome and the fire stay brighter. Reduced motion shows the aurora night without drift.
import { cellRand } from '../ascii.js';
import { smooth, plot, baseRow, unit, wrapNoise, ridge, ground, scatter, stars, haze, erase, sprite, yOf } from './kit.js';

const INDIGO = 0.2, BRASS = 0.5, TEAL = 0.7, ROSE = 0.9; // the accents of the day
const TAU = Math.PI * 2;
const STAR_LIFE = 1.4, RING_LIFE = 1.5, DRAW_LIFE = 1.5, SWELL_LIFE = 3, METEOR_EVERY = 48; // seconds
const MAX_EMBERS = 36, SHOWER = 12;
const PERIOD = { peaks: 520, hills: 500, lake: 470, shore: 430, bank: 390 }; // the least width of each strip in cells
const SHAPES = [ // constellations as points in cells from their first star; the lines join them in order
  [[0, 0], [6, 1], [11, -1], [16, 1], [19, 5], [26, 5], [27, 1], [16, 1]],
  [[0, 0], [5, -3], [10, 0], [15, -3], [20, 0]],
  [[0, 0], [4, 3], [9, 2], [12, 6], [7, 8], [4, 3]],
  [[0, 0], [7, -2], [13, 1], [8, 4], [0, 0], [-4, 5]],
];
const CAMP = [ // the things and people on the bank
  ['  o       o  ', ' /▓\\  ^  /▓\\ ', ' /▓▓\\_^^_/▓▓\\', '     \\==/    '],
  ['__________________', '\\▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒▒/', ' \\______________/ '],
  ['    o   ', '   /▓\\=O', '    ▓ /|\\', '   / \\  |'],
  [' ___  ', '(___)_', '(_____)'],
  [' ,_, ', '(O,O)', '(▒▒▒)', ' -|- ', '  |  ', '  |  '],
  ['  _  ', ' (▒) ', ' |▒| ', ' / \\ '],
  ['   ____   ', ' _(____)_ ', '(________)'],
];

let seq = 0, spawned = 0, starAge = 9, starAt = { x: 0, r: 0 }, ringAge = 9, ringX = 0, drawAge = 9, seen = 0, swellAge = 9, swellTo = 1, meteorAt = 20, meteors = 0;
let rays = [new Int16Array(0), new Int16Array(0), new Int16Array(0), new Int16Array(0)], marks = [], homes = [], lookouts = [], glints = [], shoreLights = [], smokes = [], fires = [], lakeRow = 0, bankRow = 0;

// a conifer with its foot at (c, b): tiers of boughs whose width, step and bare trunk are seeded, so no two are alike
function conifer(strip, ctx, c, b, h, hue, n) {
  const spread = 0.24 + 0.2 * cellRand(n, 81), tier = 3 + Math.floor(cellRand(n, 82) * 3), bare = cellRand(n, 83) < 0.4 ? Math.round(h * (0.2 + 0.25 * cellRand(n, 84))) : 1, crown = h - bare;
  for (let k = 0; k < crown; k++) {
    const r = b - h + k, half = Math.round(((k + 1) / crown) * crown * spread * (0.55 + 0.45 * ((k % tier) / (tier - 1))) + 0.3);
    if (half < 1) { plot(strip, ctx, c, r, k === 0 ? '^' : '|', 0.7, hue, 0.85); continue; }
    strip.fill(c - half, r, c + half, r, 0.28, hue);
    for (let q = c - half + 1; q < c + half; q++) plot(strip, ctx, q, r, k % tier === tier - 1 ? '▒' : '░', 0.5, hue, 0.75);
    plot(strip, ctx, c - half, r, '/', 0.7, hue, 0.9); plot(strip, ctx, c + half, r, '\\', 0.7, hue, 0.9);
  }
  for (let r = b - bare; r <= b; r++) plot(strip, ctx, c, r, '|', 0.7, BRASS, 0.7);
}

// the sky: stars, the Milky Way, the stars of the constellations and the curtains of the aurora
function paintSky(strip, ctx) {
  const u = unit(ctx), horizon = baseRow(ctx, 0.12), span = strip.period, sway = ctx.still ? 0 : ctx.time * 0.5;
  stars(strip, ctx, { r0: ctx.top, r1: horizon - 2, density: 0.05, seed: 3, ink: 0.45, hue: INDIGO });
  stars(strip, ctx, { r0: ctx.top, r1: horizon - 6, density: 0.008, seed: 5, ink: 0.7, hue: BRASS, tint: 0.6 });
  for (let c = 0; c < span; c++) { // the Milky Way: a band of fine dots that climbs across the sky
    const mid = ctx.top + 2 + ((c * 0.11) % Math.max(6, horizon - ctx.top - 6));
    for (let k = -3; k <= 3; k++) if (cellRand(c * 17 + k, 7) < 0.34 - 0.08 * Math.abs(k)) plot(strip, ctx, c, Math.round(mid + k), cellRand(c + k, 8) < 0.2 ? '∘' : '·', 0.4, ROSE, 0.3);
  }
  marks = [];
  SHAPES.forEach((shape, n) => {
    const c0 = Math.round(span * (0.08 + 0.24 * n)), r0 = ctx.top + 5 + (n % 2) * 3;
    shape.forEach(([dc, dr]) => plot(strip, ctx, c0 + dc, r0 + dr, '+', 0.8, BRASS, 0.9, 0.4));
    marks.push({ c0, r0, shape });
  });
  if (rays[0].length !== span) rays = rays.map(() => new Int16Array(span));
  for (let j = 0; j < 2; j++) {
    for (let c = 0; c < span; c++) {
      const on = wrapNoise(c + sway * (j ? -1 : 1), span, 60 + j, 80), top = ctx.top + j * 5 * u + 6 * u * wrapNoise(c + sway, span, 40 + j, 54), len = on < 0.3 ? 0 : (5 + 11 * wrapNoise(c - sway, span, 50 + j, 17)) * Math.sqrt(u) * smooth(0.3, 0.55, on);
      rays[j * 2][c] = Math.round(top); rays[j * 2 + 1][c] = Math.round(len);
      for (let k = 0; k < Math.round(len); k++) {
        const e = (k + 1) / Math.round(len), r = Math.round(top) + k;
        if (r >= horizon - 2 || cellRand(c * 5 + k, 9) < 0.12) continue;
        plot(strip, ctx, c, r, e > 0.8 ? '|' : e > 0.45 ? '╎' : e > 0.2 ? ':' : '·', 0.45 + 0.4 * e, e < 0.3 ? ROSE : TEAL, 0.95, 0.22 * e);
      }
    }
  }
}

function paintPeaks(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.12);
  const crest = ridge(strip, ctx, { base: base + 2, height: 15 * u, size: 48, seed: 11, ink: 0.45, hue: INDIGO, tint: 0.65, solid: 0.18, fade: 30, texture: 0.4, glyphs: ':.·\'' });
  for (let c = 0; c < strip.period; c++) {
    const deep = base + 2 - crest[c] - Math.round(8 * u);
    for (let k = 1; k <= Math.min(deep, 6); k++) if (cellRand(c * 7 + k, 12) < 0.8 - k * 0.1) { if (ctx.dark) plot(strip, ctx, c, crest[c] + k, k === 1 ? '^' : '\'', 0.6, TEAL, 0.25, 0.3); else plot(strip, ctx, c, crest[c] + k, k === 1 ? '^' : '\'', 0.5, INDIGO, 0.8); }
  }
}

function paintHills(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.34);
  const crest = ridge(strip, ctx, { base: base + 1, height: 15 * u, size: 40, seed: 21, ink: 0.5, hue: INDIGO, tint: 0.65, solid: 0.22, fade: 34, texture: 0.5, floor: 0.4, glyphs: '.,·:\'' });
  scatter(strip, 23, 3, 9, (c, n, rnd) => conifer(strip, ctx, c, crest[c] + 1, Math.round((5 + 8 * rnd) * u), n % 4 ? TEAL : INDIGO, n));
  homes = []; lookouts = [];
  scatter(strip, 25, 120, 200, (c, n) => {
    const b = crest[c] + 1;
    if (n % 2) { // a far cabin with one lit window
      erase(strip, c - 1, b - 6, c + 9, b);
      sprite(strip, ctx, c, b - 5, ['  /▒▒▒\\  ', ' /▒▒▒▒▒\\ ', '|=======|', '|== ====|', '|=======|'], { ink: 0.65, hue: BRASS, tint: 0.7, solid: 0.26 });
      homes.push(strip.wrap(c + 3), b - 2);
    } else { // a fire tower: a cab on four legs
      const tall = Math.round(14 * u);
      for (let k = 0; k < tall; k++) { plot(strip, ctx, c - 1, b - k, '|', 0.65, BRASS, 0.75); plot(strip, ctx, c + 1, b - k, '|', 0.65, BRASS, 0.75); if (k % 3 === 1) plot(strip, ctx, c, b - k, 'x', 0.5, BRASS, 0.7); }
      sprite(strip, ctx, c - 2, b - tall - 2, [' /▒\\ ', '|▒ ▒|'], { ink: 0.7, hue: BRASS, tint: 0.8, solid: 0.26 });
      lookouts.push(strip.wrap(c), b - tall - 1);
    }
  });
}

function paintLake(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.5), span = strip.period;
  lakeRow = base;
  const crest = ground(strip, ctx, { row: base, bumps: 0.6, size: 50, seed: 31, ink: 0.55, hue: INDIGO, tint: 0.7, solid: 0.3, fade: 40, texture: 0.5, floor: 0.6, glyphs: '~-·.', edge: '~' });
  haze(strip, ctx, { r0: base + 2, r1: base + Math.round(40 * u), density: 0.5, seed: 43, ink: 0.5, hue: TEAL, tint: 0.8, run: [3, 10] });
  haze(strip, ctx, { r0: base + 3, r1: base + Math.round(30 * u), density: 0.3, seed: 44, ink: 0.5, hue: ROSE, tint: 0.8, run: [2, 7] });
  glints = [];
  scatter(strip, 33, 3, 8, (c, n, rnd) => glints.push(c, crest[c] + 1 + Math.round(34 * u * rnd), n));
  // wooded islands: low mounds in the water, each with its own stand of trees
  scatter(strip, 35, Math.round(70 * u), Math.round(120 * u), (c0, n, rnd) => {
    const w = Math.round((30 + 40 * rnd) * u), high = 2 + Math.round(4 * cellRand(n, 36) * u);
    for (let q = 0; q < w; q++) {
      const top = base - Math.round(high * Math.sin((Math.PI * (q + 0.5)) / w) ** 0.6);
      for (let r = top; r <= base + 1; r++) { strip.fill(c0 + q, r, c0 + q, r, 0.28, TEAL); plot(strip, ctx, c0 + q, r, r === top ? '_' : cellRand(q * 7 + r, 37) < 0.5 ? '.' : ',', r === top ? 0.65 : 0.45, TEAL, 0.75); }
    }
    for (let q = 2 + Math.round(3 * cellRand(n, 38)), k = 0; q < w - 2; q += 3 + Math.round(5 * cellRand(n * 31 + k, 39)), k++) {
      conifer(strip, ctx, c0 + q, base - Math.round(high * Math.sin((Math.PI * (q + 0.5)) / w) ** 0.6), Math.round((16 + 20 * cellRand(n * 17 + k, 40)) * u * (0.6 + 0.4 * Math.sin((Math.PI * q) / w))), k % 3 ? TEAL : INDIGO, n * 13 + k);
    }
    for (let q = 0; q < w; q += 2) plot(strip, ctx, c0 + q, base + 2, '~', 0.5, TEAL, 0.7);
  });
  haze(strip, ctx, { r0: base - 3, r1: base + 1, density: 0.3, seed: 34, ink: 0.35, hue: ROSE, run: [6, 20] });
  for (let c = 0; c < span; c += 2) if (cellRand(c, 41) < 0.2) for (let k = 0; k < 3 + Math.round(3 * cellRand(c, 42)); k++) plot(strip, ctx, c, crest[c] + Math.round(26 * u) - k, k > 2 ? 'o' : '|', 0.55, TEAL, 0.75);
}

// an observatory: a round wall with a door under a dome whose slit stands open, and the telescope in it
function observatory(strip, ctx, c, b, w, h) {
  const mid = c + (w >> 1), wall = Math.round(h * 0.4), top = b - wall, rise = h - wall;
  strip.fill(c, top, c + w - 1, b, 0.3, INDIGO);
  for (let r = top; r <= b; r++) { plot(strip, ctx, c, r, '|', 0.75, INDIGO, 0.9); plot(strip, ctx, c + w - 1, r, '|', 0.75, INDIGO, 0.9); if (r > top && (r - top) % 2) for (let q = c + 2; q < c + w - 2; q += 3) plot(strip, ctx, q, r, '-', 0.4, INDIGO, 0.7); }
  for (let k = 0; k <= rise; k++) {
    const half = Math.round((w / 2) * Math.sqrt(Math.max(0, 1 - (k / (rise + 0.5)) ** 2))), r = top - k;
    strip.fill(mid - half, r, mid + half, r, 0.3, TEAL);
    for (let q = mid - half + 1; q < mid + half; q++) if (Math.abs(q - mid - 2) <= 1) { plot(strip, ctx, q, r, '▒', 0.7, BRASS, 0.9, 0.2); shoreLights.push(strip.wrap(q), r, 2); } else if ((q - mid) % 4 === 0) plot(strip, ctx, q, r, '|', 0.4, TEAL, 0.65);
    plot(strip, ctx, mid - half, r, k === rise ? '_' : '(', 0.75, TEAL, 0.9); plot(strip, ctx, mid + half, r, k === rise ? '_' : ')', 0.75, TEAL, 0.9);
  }
  for (let q = 0; q < Math.round(rise * 0.9); q++) plot(strip, ctx, mid + 3 + q, top - Math.round(rise * 0.7) - Math.round(q * 0.8), '/', 0.85, BRASS, 0.95, 0.15);
  for (let q = c - 1; q <= c + w; q++) plot(strip, ctx, q, top, '=', 0.7, INDIGO, 0.9);
  sprite(strip, ctx, mid - 6, b - 4, ['_____', '|▒|▒|', '|▒|▒|', '|▒|▒|', '|_|_|'], { ink: 0.7, hue: BRASS, tint: 0.85, solid: 0.3 });
}

// a log cabin: a wall of logs with lit windows and a door under a pitched roof with a chimney
function cabin(strip, ctx, c, b, w, h) {
  const c1 = c + w - 1, mid = c + (w >> 1), top = b - h, rise = Math.max(3, Math.round(w / 3.2));
  strip.fill(c, top, c1, b, 0.3, BRASS);
  for (let r = top; r <= b; r++) for (let q = c; q <= c1; q++) plot(strip, ctx, q, r, q === c || q === c1 ? '|' : (r - top) % 2 ? '=' : '-', q === c || q === c1 ? 0.75 : 0.5, BRASS, 0.8);
  for (let k = 0; k < rise; k++) {
    const half = Math.round((w / 2 + 2) * (1 - k / rise)), r = top - 1 - k;
    strip.fill(mid - half, r, mid + half, r, 0.3, ROSE);
    for (let q = mid - half + 1; q < mid + half; q++) plot(strip, ctx, q, r, (q + k) % 2 ? '▒' : '░', 0.5, ROSE, 0.8);
    plot(strip, ctx, mid - half, r, '/', 0.75, ROSE, 0.9); plot(strip, ctx, mid + half, r, '\\', 0.75, ROSE, 0.9);
  }
  for (let k = 0; k < rise + 2; k++) { strip.fill(c1 - 5, top - k, c1 - 3, top - k, 0.3, INDIGO); plot(strip, ctx, c1 - 5, top - k, '|', 0.7, INDIGO, 0.9); plot(strip, ctx, c1 - 3, top - k, '|', 0.7, INDIGO, 0.9); }
  smokes.push(strip.wrap(c1 - 4), top - rise - 3);
  for (let q = c + 3; q < c1 - 3; q += 7) if (Math.abs(q + 1 - mid) > 3) for (let r = top + 2; r < top + 5; r++) for (let j = 0; j < 3; j++) { plot(strip, ctx, q + j, r, '■', 0.75, BRASS, 0.95, 0.2); shoreLights.push(strip.wrap(q + j), r, 0); }
  for (let r = b - 5; r <= b; r++) for (let q = mid - 2; q <= mid + 2; q++) plot(strip, ctx, q, r, Math.abs(q - mid) === 2 ? '|' : r === b - 5 ? '_' : '░', 0.7, ROSE, 0.85);
}

// a lookout tower: a braced lattice with a cab and a roof at the top
function lookout(strip, ctx, c, b, h) {
  for (let k = 0; k < h; k++) {
    const half = 2 + Math.round(3 * (1 - k / h)), r = b - k;
    plot(strip, ctx, c - half, r, '/', 0.75, BRASS, 0.85); plot(strip, ctx, c + half, r, '\\', 0.75, BRASS, 0.85);
    if (k % 5 === 2) for (let q = c - half + 1; q < c + half; q++) plot(strip, ctx, q, r, q === c ? 'X' : '-', 0.5, BRASS, 0.75);
  }
  sprite(strip, ctx, c - 5, b - h - 5, ['   /▒▒▒\\   ', ' /▒▒▒▒▒▒▒\\ ', '|■■|■■■|■■|', '|__|___|__|', '==========='], { ink: 0.75, hue: INDIGO, tint: 0.9, solid: 0.3 });
  shoreLights.push(strip.wrap(c), b - h - 3, 1);
}

function paintShore(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.82);
  const crest = ground(strip, ctx, { row: base, bumps: 2.4, size: 26, seed: 45, ink: 0.55, hue: TEAL, tint: 0.6, solid: 0.26, fade: 24, texture: 0.55, floor: 0.5, glyphs: '.,·:\'' });
  shoreLights = []; smokes = [];
  scatter(strip, 47, Math.round(64 * u), Math.round(96 * u), (c, n, rnd) => {
    const b = crest[c], h = Math.round((36 + 10 * rnd) * u), kind = n % 4;
    if (kind === 0) observatory(strip, ctx, c, b, Math.round(28 * u), Math.round(22 * u));
    else if (kind === 1) cabin(strip, ctx, c, b, Math.round((26 + 6 * rnd) * u), Math.round(9 * u));
    else if (kind === 2) lookout(strip, ctx, c, b, Math.round(h * 0.8));
    else { // a tent with a lantern at its door
      const w = Math.round(18 * u), tall = Math.round(w * 0.6);
      for (let k = 0; k < tall; k++) { const half = Math.round((w / 2) * (1 - k / tall)), r = b - k; strip.fill(c - half, r, c + half, r, 0.3, ROSE); plot(strip, ctx, c - half, r, '/', 0.75, ROSE, 0.9); plot(strip, ctx, c + half, r, '\\', 0.75, ROSE, 0.9); if (half > 1 && k < tall * 0.6) plot(strip, ctx, c, r, '|', 0.5, ROSE, 0.7); }
      shoreLights.push(strip.wrap(c + (w >> 1) + 2), b - 1, 1);
    }
  });
  // the pines of the shore: no two alike, some in pairs, tallest a third of the page
  scatter(strip, 49, Math.round(16 * u), Math.round(46 * u), (c, n, rnd) => conifer(strip, ctx, c, crest[c] + 1 + (n & 1), Math.round((16 + 34 * rnd * rnd) * u), n % 3 ? INDIGO : TEAL, 500 + n));
  scatter(strip, 53, 8, 20, (c, n, rnd) => sprite(strip, ctx, c, crest[c] + 6 + Math.round(15 * u * rnd), n % 3 ? ['(__)'] : [' /\\ ', '/▒▒\\'], { ink: 0.6, hue: n % 3 ? INDIGO : TEAL, tint: 0.8, solid: 0.3 }));
}

function paintBank(strip, ctx) {
  bankRow = ctx.ground;
  const crest = ground(strip, ctx, { row: bankRow, bumps: 1.4, size: 22, seed: 61, ink: 0.6, hue: BRASS, tint: 0.55, solid: 0.3, fade: 12, texture: 0.75, floor: 0.6, glyphs: '.,·:\'' });
  // clumps of reeds, each stem of its own height, some with a head
  scatter(strip, 63, 2, 6, (c, n, rnd) => {
    const tall = 3 + Math.round(10 * rnd * rnd), lean = n % 5 === 0 ? 1 : 0;
    for (let k = 0; k < tall; k++) plot(strip, ctx, c + (k > tall * 0.6 ? lean : 0), crest[c] - k, k === tall - 1 && n % 3 === 0 ? 'o' : lean && k > tall * 0.6 ? '/' : '|', 0.75, n % 4 ? TEAL : INDIGO, 0.9);
  });
  fires = [];
  scatter(strip, 67, 14, 30, (c, n, rnd) => {
    const kind = Math.floor(cellRand(n, 68) * CAMP.length), art = CAMP[kind], r0 = bankRow + 3 + Math.round(2 * rnd) - art.length;
    sprite(strip, ctx, c, r0, art, { ink: 0.8, hue: kind === 0 ? ROSE : [INDIGO, TEAL, ROSE, BRASS][n % 4], tint: 0.9, solid: 0.32 });
    if (kind === 0) fires.push(strip.wrap(c + 6), r0 + 1);
  });
}

function liveHills(live, ctx) {
  for (let k = 0; k < homes.length; k += 2) plot(live, ctx, homes[k], homes[k + 1], '■', 0.75, BRASS, 0.95, 0.2 + 0.2 * ctx.solved);
  for (let k = 0; k < lookouts.length; k += 2) plot(live, ctx, lookouts[k], lookouts[k + 1], '•', 0.8, ROSE, 1, ctx.still ? 0.3 : 0.2 + 0.25 * Math.max(0, Math.sin(ctx.time * 0.8 + k)));
}

// the lake: the aurora as strokes on the water, the ring under a typed letter, and a rowboat with a lantern
function liveLake(live, ctx) {
  const t = ctx.time, bright = drawAge < DRAW_LIFE ? Math.sin((Math.PI * drawAge) / DRAW_LIFE) : 0, flare = swellAge < SWELL_LIFE ? swellTo * Math.sin((Math.PI * swellAge) / SWELL_LIFE) : 0;
  for (let k = 0; k < glints.length; k += 3) {
    const e = ctx.still ? 0.6 : Math.sin(t * 0.45 + glints[k + 2] * 1.3);
    if (e > 0.1) plot(live, ctx, glints[k] + (ctx.still ? 0 : Math.round(1.5 * Math.sin(t * 0.3 + glints[k + 2]))), glints[k + 1], e > 0.7 ? '=' : '~', 0.5 + 0.3 * Math.max(bright, flare), glints[k + 2] % 3 ? TEAL : ROSE, 0.85, 0.3 * Math.max(bright, flare) + (e > 0.85 ? 0.12 : 0));
  }
  if (ringAge < RING_LIFE) {
    const c = live.col(ringX), u = ringAge / RING_LIFE;
    for (let j = 0; j < 2; j++) { const rad = Math.round((2 + 12 * u) * (1 - 0.4 * j)); plot(live, ctx, c - rad, lakeRow + 4 + j, '(', 0.8 * (1 - u), BRASS, 1, 0.5 * (1 - u)); plot(live, ctx, c + rad, lakeRow + 4 + j, ')', 0.8 * (1 - u), BRASS, 1, 0.5 * (1 - u)); for (let q = -rad + 2; q < rad - 1; q += 3) plot(live, ctx, c + q, lakeRow + 3 + 3 * j, '~', 0.6 * (1 - u), BRASS, 0.9); }
  }
  if (ctx.still) return;
  const c = Math.floor(t * 1.6) % live.period, boat = ['   o  •', '\\__▓__|_/', ' \\_____/ '];
  for (let k = 0; k < 3; k++) for (let j = 0; j < boat[k].length; j++) if (boat[k][j] !== ' ') plot(live, ctx, c + j, lakeRow + 5 + k, boat[k][j], 0.8, boat[k][j] === '•' ? BRASS : ROSE, 0.95, boat[k][j] === '•' ? 0.5 : 0);
  for (let q = 1; q < 7; q++) plot(live, ctx, c + 6 + (q % 2), lakeRow + 8 + q, '~', 0.6 - q * 0.07, BRASS, 0.9, 0.15);
}

// the shore: the lit windows, the slit of the dome, the lanterns, and the smoke of the cabins
function liveShore(live, ctx) {
  const t = ctx.time;
  for (let k = 0; k < shoreLights.length; k += 3) {
    const kind = shoreLights[k + 2], glow = (ctx.dark ? 0.24 : 0.18) + 0.3 * ctx.solved;
    plot(live, ctx, shoreLights[k], shoreLights[k + 1], kind === 0 ? '■' : kind === 1 ? '●' : '▒', 0.8, BRASS, 0.95, kind === 1 && !ctx.still ? glow * (0.8 + 0.2 * Math.sin(t * 1.3 + k)) : glow);
  }
  if (ctx.still) return;
  for (let k = 0; k < smokes.length; k += 2) for (let j = 0; j < 8; j++) {
    const age = ((t * 0.4 + j / 8 + k) % 1) * 9;
    plot(live, ctx, smokes[k] + Math.round(age * 0.8 + Math.sin(age + k) * 1.3), smokes[k + 1] - Math.round(age), age < 3 ? 'o' : age < 6 ? '∘' : '·', 0.55 - age * 0.045, INDIGO, 0.3);
  }
}

// the bank: the flames of the campfires
function liveBank(live, ctx) {
  const t = ctx.time;
  for (let k = 0; k < fires.length; k += 2) for (let j = -1; j <= 1; j++) {
    const lick = ctx.still ? 1 : Math.round(1.5 + 1.5 * Math.sin(t * 5 + j * 2 + k));
    for (let q = 0; q <= lick; q++) plot(live, ctx, fires[k] + j, fires[k + 1] - q + 1, q === lick ? '^' : '*', 0.9, q === lick ? ROSE : BRASS, 1, 0.35 + 0.3 * ctx.solved);
  }
}

// the sky: the shimmer and the flare of the aurora, the lines of the constellations, and the star of a typed letter
function liveSky(live, ctx) {
  const t = ctx.time, span = live.period, flare = swellAge < SWELL_LIFE ? swellTo * Math.sin((Math.PI * swellAge) / SWELL_LIFE) : 0;
  if (rays[0].length === span && (!ctx.still || flare > 0)) {
    for (let j = 0; j < 2; j++) {
      const top = rays[j * 2], len = rays[j * 2 + 1];
      for (let c = flare > 0.05 ? 0 : (j & 1); c < span; c += flare > 0.05 ? 1 : 2) {
        if (len[c] < 2) continue;
        if (flare > 0.05) for (let k = -Math.round(3 * flare); k < len[c] + Math.round(4 * flare); k += 2) plot(live, ctx, c, top[c] + k, k > len[c] * 0.5 ? '|' : '╎', 0.5 + 0.4 * flare, k < len[c] * 0.3 ? ROSE : TEAL, 1, 0.4 * flare * Math.max(0.2, (k + 3) / (len[c] + 3)));
        else plot(live, ctx, c, top[c] + Math.round((len[c] - 1) * (0.5 + 0.5 * Math.sin(t * 0.6 + c * 0.23 + j))), '|', 0.75, TEAL, 1, 0.3);
      }
    }
  }
  marks.forEach((m, n) => {
    const done = n < seen - 1 || (n === seen - 1 && drawAge >= DRAW_LIFE) || ctx.solved > 0.5 ? 1 : n === seen - 1 ? drawAge / DRAW_LIFE : 0;
    if (!done) return;
    const total = m.shape.length - 1;
    for (let s = 0; s < total; s++) {
      const part = Math.min(1, Math.max(0, done * total - s)), [c0, r0] = m.shape[s], [c1, r1] = m.shape[s + 1], steps = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0));
      for (let q = 1; q < Math.round(steps * part); q++) plot(live, ctx, m.c0 + Math.round(c0 + ((c1 - c0) * q) / steps), m.r0 + Math.round(r0 + ((r1 - r0) * q) / steps), '·', 0.7, BRASS, 0.95, 0.15);
    }
  });
  if (starAge < STAR_LIFE) {
    const c = live.col(starAt.x), e = Math.sin((Math.PI * starAge) / STAR_LIFE);
    plot(live, ctx, c, starAt.r, '*', 0.9, BRASS, 1, 0.8 * e);
    for (const [dc, dr, ch] of [[-1, 0, '-'], [1, 0, '-'], [0, -1, '|'], [0, 1, '|']]) plot(live, ctx, c + dc, starAt.r + dr, ch, 0.8 * e, BRASS, 1, 0.5 * e);
  }
}

// a meteor: a streak of particles that crosses the page on a slant
function meteor(ctx, delay, n) {
  const x = ctx.width * (0.05 + 0.9 * cellRand(n, 91)), y = yOf(ctx, ctx.top) + ctx.height * 0.25 * cellRand(n, 92), dir = cellRand(n, 93) < 0.5 ? -1 : 1, v = 330 + 140 * cellRand(n, 94);
  for (let k = 0; k < 9; k++) ctx.emit({ meteor: true, x: x - dir * k * 6, y: y - k * 3.4, vx: dir * v, vy: v * 0.56, life: -delay, span: 2.2, k });
}

/**
 * The scene of Indigo.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'day-indigo',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, every: 5, paint: paintSky, live: liveSky },
    { id: 'peaks', depth: 0.12, period: PERIOD.peaks, paint: paintPeaks },
    { id: 'hills', depth: 0.34, period: PERIOD.hills, paint: paintHills, live: liveHills },
    { id: 'lake', depth: 0.5, period: PERIOD.lake, paint: paintLake, live: liveLake },
    { id: 'shore', depth: 0.82, period: PERIOD.shore, paint: paintShore, live: liveShore },
    { id: 'bank', depth: 1, period: PERIOD.bank, paint: paintBank, live: liveBank },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') {
      const x = Number.isFinite(d.x) ? d.x : ctx.width / 2;
      starAge = 0; starAt = { x, r: ctx.top + 1 + Math.floor(cellRand(++seq, 21) * Math.max(3, ctx.bottom - ctx.top - 2)) };
      ringAge = 0; ringX = x;
    } else if (kind === 'word') { seen = Math.min(SHAPES.length, seen + 1); drawAge = 0; }
    else if (kind === 'check' || kind === 'reveal') { swellAge = 0; swellTo = 0.5; }
    else if (kind === 'solve') { swellAge = 0; swellTo = 1; for (let i = 0; i < SHOWER; i++) meteor(ctx, i * 0.22 + 0.2 * cellRand(i, 45), 300 + i + meteors); }
  },

  busy: () => starAge < STAR_LIFE || ringAge < RING_LIFE || drawAge < DRAW_LIFE || swellAge < SWELL_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt;
    starAge += dt; ringAge += dt; drawAge += dt; swellAge += dt;
    if (!ctx.still && ctx.time >= meteorAt) { meteor(ctx, 0, ++meteors); meteorAt = ctx.time + METEOR_EVERY * (0.7 + 0.6 * cellRand(meteors, 9)); }
  },

  particles: {
    max: MAX_EMBERS,
    rate: 1.5,
    spawn(ctx) {
      const n = ++spawned, first = spawned <= MAX_EMBERS;
      return { x: cellRand(n, 1) * ctx.width, y: yOf(ctx, bankRow) - (first ? cellRand(n, 2) * ctx.height * 0.3 : 0), vy: -(7 + cellRand(n, 3) * 8), ph: cellRand(n, 4) * TAU, life: 0, span: 16 + 10 * cellRand(n, 5) };
    },
    step(p, dt, ctx) {
      p.life += dt;
      if (p.meteor) { if (p.life > 0) { p.x += p.vx * dt; p.y += p.vy * dt; } return p.life < p.span && p.y < ctx.height + 20 && p.x > -40 && p.x < ctx.width + 40; }
      p.x += Math.sin(p.life * 0.9 + p.ph) * 6 * dt; p.y += p.vy * dt;
      return p.life < p.span;
    },
    sprite(p, ctx) {
      if (p.meteor) return p.life < 0 ? ['·', 0] : [p.k === 0 ? '*' : p.k < 4 ? '\'' : '·', 0.9 - p.k * 0.08, 0.6, (ctx.dark ? 0.8 : 0.5) * (1 - p.k / 9), p.k < 3 ? BRASS : TEAL];
      const f = p.life / p.span;
      return [f < 0.5 ? '·' : '\'', 0.6 * (1 - f), 0.9, ctx.dark ? 0.3 * (1 - f) : 0, f < 0.4 ? BRASS : ROSE];
    },
  },
};
