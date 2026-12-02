// ── columbus-day ── a coast at night, seen from a village on a bluff out over the sea, in six layers ──
// One coast from the stars down to the fires of a village. The sky holds stars that twinkle, a rose Milky
// Way, a brass crescent moon and one constellation drawn in brass with a long line to its pointer star. Far
// back a mountain coast stands in fog over the horizon of the sea, with a few small sails under it. Nearer
// lie forested islands of many sizes, some with a watch fire on the beach, and a small ship that sails
// between them. Then the open sea in long swells with the vessels of two worlds at anchor: a three-masted
// caravel, a voyaging canoe with a claw sail, a long canoe with paddlers and a fishing boat with a lantern,
// each with its light on the water. In front of the sea a forested slope falls to the shore: round crowns,
// firs, and great firs that rise a third of the page. Along the bottom lies the village on the bluff: dome
// lodges and longhouses with lit doorways, drying racks, canoes on trestles, rocks, reeds, cooking fires and
// tall beacon poles with a fire basket. Every layer drifts sideways at its own speed, the far ones slowest,
// and wraps. Phosphorescence glints in the swells and sparks rise from the fires. A typed letter sends a
// ring out over the sea under that column, a finished entry lights the stars of the constellation one after
// another, Check and Reveal flare every fire, and a solve sends meteors in three accents across the whole
// sky while the sea glitters with phosphorescence and the constellation shines; the glitter and the shine
// stay. Every minute or so a meteor crosses the sky. Reduced motion shows the coast without drift.
import { cellRand } from '../ascii.js';
import { clamp, plot, yOf, baseRow, unit, ridge, ground, scatter, stars, haze, sprite, treeline } from './kit.js';

const BLUE = 0.2, BRASS = 0.5, ROSE = 0.7, GREEN = 0.9; // the accents of the day
const HUES = [BLUE, BRASS, ROSE, GREEN];
const RING_LIFE = 1.5, TWINKLE_LIFE = 1.4, TWINKLE_STEP = 0.22, FLARE_LIFE = 1.2, GLITTER_LIFE = 4, SHOWER_LIFE = 2.8, METEOR_EVERY = 55; // seconds
const PERIOD = { far: 520, islands: 480, sea: 440, slope: 420, village: 380 }; // the least width of each strip in cells
// the constellation, in the free strip of the band: [share of its width, share of its height]; the last is the pointer star
const FIGURE = [[0.1, 0.7], [0.22, 0.3], [0.36, 0.55], [0.5, 0.15], [0.62, 0.6], [0.48, 0.9], [0.9, 0.25]];
const JOINS = [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [3, 6]];
const SHIPS = [
  [
    '       |>   |>         ',
    '      /|   /|     |>   ',
    '     /▒|  /▒|    /|    ',
    '    /▒▒| /▒▒|   /▒|    ',
    '   /▒▒▒|/▒▒▒|  /▒▒|    ',
    '  /▒▒▒▒|▒▒▒▒| /▒▒▒|  ● ',
    ' /_____|____|/____|  | ',
    '\\▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓/',
    ' \\▓o▓▓o▓▓o▓▓o▓▓o▓▓▓▓▓/ ',
  ],
  [
    '       |\\          ',
    '       |▒\\    /|   ',
    '       |▒▒\\  /▒|   ',
    '       |▒▒▒\\/▒▒|   ',
    '   ●   |▒▒▒/\\▒▒|   ',
    '   | o |  o    | o ',
    '\\==+===+=======+==/',
    ' \\_______________/ ',
  ],
  [
    '  ●                   ',
    '  |  o/ o/ o/ o/ o/   ',
    '\\_|__|__|__|__|__|___/',
  ],
  [
    '      ●       ',
    '      |  /|   ',
    '      | /▒|   ',
    '  ____|/▒▒|__ ',
    '\\▓▓▓▓▓▓▓▓▓▓▓▓/',
  ],
];
const DOME = ['   .-----.   ', '  /▒▒▒▒▒▒▒\\  ', ' /▒▒▒▒▒▒▒▒▒\\ ', '(▒▒▒▒/■\\▒▒▒▒)', '(▒▒▒▒|■|▒▒▒▒)'];
const LONGHOUSE = ['    _________________    ', '  /▒/▒/▒/▒/▒/▒/▒/▒/▒/▒\\  ', ' /▒/▒/▒/▒/▒/▒/▒/▒/▒/▒/▒\\ ', '|▒▒▒|■|▒▒▒▒▒▒▒▒▒▒▒|■|▒▒▒|', '|▒▒▒|■|▒▒▒▒▒▒▒▒▒▒▒|■|▒▒▒|'];
const RACK = ['+---+---+---+', '|;;;|;;;|;;;|', '|   |   |   |'];
const TRESTLE = ['\\_____________/', '  X         X  '];
const ROCKS = ['   ▒▓▒   ', ' ▒▓▓▓▓▒▒ ', '▒▓▓▓▓▓▓▓▒'];

let seq = 0, spawned = 0, ringAge = 9, ringX = 0, twinkle = 9, flareAge = 9, glitter = 0, showerAge = 9, showerAt = 0, meteorAt = 25, meteors = 0;
let figure = [], twinklers = [], fires = [[], []], lamps = [], beacons = [], seaStrip = null, villageStrip = null, seaRow = 0, slopeRow = 0, islandRow = 0;

// a straight run of strokes from one cell to another, the stroke chosen by the slope
function line(strip, ctx, c0, r0, c1, r1, ch, ink, hue, tint) {
  const n = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0), 1);
  for (let k = 1; k < n; k++) plot(strip, ctx, Math.round(c0 + ((c1 - c0) * k) / n), Math.round(r0 + ((r1 - r0) * k) / n), ch, ink, hue, tint);
}

// a fir: tiers of boughs with a body, `h` rows tall on `base`
function fir(strip, ctx, c, base, h, hue) {
  for (let k = 0; k < h; k++) {
    const r = base - h + k, half = k ? Math.round((k / h) * h * 0.34 + (k % 3 === 2 ? 1 : 0)) : 0;
    if (!half) { plot(strip, ctx, c, r, '^', 0.6, hue, 0.8); continue; }
    strip.fill(c - half, r, c + half, r, 0.22, hue);
    for (let q = c - half + 1; q < c + half; q++) plot(strip, ctx, q, r, k % 3 === 2 ? '▒' : '░', 0.5, hue, 0.6);
    plot(strip, ctx, c - half, r, '/', 0.6, hue, 0.8); plot(strip, ctx, c + half, r, '\\', 0.6, hue, 0.8);
  }
}

// a fire: a flame and a spark over it; the live layer makes it flicker
function fire(strip, ctx, list, c, r) {
  list.push(strip.wrap(c), r);
  plot(strip, ctx, c, r, '▲', 0.8, ROSE, 0.95, 0.3); plot(strip, ctx, c, r - 1, '*', 0.6, BRASS, 0.9, 0.2);
}

function paintSky(strip, ctx) {
  const P = strip.period, horizon = baseRow(ctx, 0.12), u = unit(ctx);
  twinklers = stars(strip, ctx, { r0: ctx.top, r1: horizon - 1, density: 0.03, seed: 5, ink: 0.45, hue: BLUE });
  for (let c = 0; c < P; c++) {
    const mid = ctx.top + 6 + 4 * Math.sin((12.566 * c) / P), wide = 2.5 + 2 * u;
    for (let r = ctx.top; r < horizon; r++) {
      const d = Math.abs(r - mid) / wide, i = r * P + c;
      if (d < 1 && !strip.glyph[i] && cellRand(i, 6) < 0.5 * (1 - d)) { strip.amp[i] = 0.07 + 0.09 * (1 - d); strip.hue[i] = ROSE; strip.tint[i] = 0.6; }
    }
  }
  const R = Math.max(2, Math.round(5 * u)), mc = Math.round(ctx.cols * 0.7), mr = ctx.top + R + 1;
  for (let r = mr - R; r <= mr + R; r++) {
    for (let c = mc - 2 * R; c <= mc + 2 * R; c++) {
      if (Math.hypot((c - mc) / 1.6, r - mr) <= R && Math.hypot((c - mc - R * 1.1) / 1.6, r - mr + R * 0.25) > R * 0.95) plot(strip, ctx, c, r, '●', 0.7, BRASS, 0.9, ctx.dark ? 0.35 : 0.4);
    }
  }
  const f = ctx.free[0] ?? { c0: 0, c1: ctx.cols - 1 }, wide = Math.min(f.c1 - f.c0, 96), c0 = f.c0 + Math.round((f.c1 - f.c0 - wide) * 0.4), r0 = ctx.top + 1, tall = Math.max(4, horizon - 3 - r0);
  figure = FIGURE.map(([x, y]) => [c0 + Math.round(x * wide), r0 + Math.round(y * tall)]);
  for (const [a, b] of JOINS) line(strip, ctx, figure[a][0], figure[a][1], figure[b][0], figure[b][1], (figure[a][0] + figure[a][1]) % 2 ? '.' : '·', 0.7, BRASS, 0.95);
  figure.forEach(([c, r], k) => plot(strip, ctx, c, r, k === figure.length - 1 ? '◆' : '*', 0.8, BRASS, 0.95, 0.35));
}

function paintFar(strip, ctx) {
  const u = unit(ctx), sea = baseRow(ctx, 0.12) + 2, P = strip.period;
  ridge(strip, ctx, { base: sea, height: Math.min(20 * u, sea - ctx.top - 3), size: 34, seed: 11, ink: 0.42, hue: BLUE, tint: 0.6, solid: 0.16, fade: 12, texture: 0.4, glyphs: ':.·\'' });
  for (let c = 0; c < P; c++) {
    for (let r = sea; r < strip.rows; r++) {
      const i = r * P + c, k = Math.min(1, (r - sea) / 30);
      strip.solid[i] = 0.17 * (1 - 0.5 * k); strip.hue[i] = BLUE; strip.amp[i] = 0; strip.glyph[i] = 0;
      if (r === sea) plot(strip, ctx, c, r, '~', 0.45, BLUE, 0.65);
      else if (cellRand(i, 12) < 0.42 * (1 - 0.5 * k)) plot(strip, ctx, c, r, '~-·-'[Math.floor(cellRand(i, 13) * 4)], 0.36, cellRand(i, 14) < 0.2 ? GREEN : BLUE, 0.6);
    }
  }
  scatter(strip, 15, 40, 90, (c, n) => {
    const r = sea + 1 + (n % 3);
    plot(strip, ctx, c, r - 2, '|', 0.5, BRASS, 0.8); plot(strip, ctx, c + 1, r - 2, '\\', 0.5, BRASS, 0.8);
    plot(strip, ctx, c, r - 1, '|', 0.5, BRASS, 0.8); plot(strip, ctx, c + 1, r - 1, '▒', 0.5, BRASS, 0.8); plot(strip, ctx, c + 2, r - 1, '\\', 0.5, BRASS, 0.8);
    for (let q = -1; q <= 3; q++) plot(strip, ctx, c + q, r, q === -1 ? '\\' : q === 3 ? '/' : '_', 0.5, ROSE, 0.8);
  });
}

function paintIslands(strip, ctx) {
  const u = unit(ctx), W = baseRow(ctx, 0.34);
  islandRow = W; fires[0] = [];
  ground(strip, ctx, { row: W, bumps: 0.6, size: 24, seed: 21, ink: 0.5, hue: BLUE, tint: 0.65, solid: 0.2, fade: 34, texture: 0.6, floor: 0.45, glyphs: '~-·~=', edge: '~' });
  scatter(strip, 23, 30, 64, (c, n, rnd) => {
    const w = Math.round((16 + 34 * rnd) * u), h = Math.round((3 + 10 * cellRand(n, 24)) * u) + 2, mid = c + (w >> 1);
    const top = (q) => W - Math.round(h * Math.sqrt(Math.max(0, 1 - ((q - mid) / (w / 2 + 0.5)) ** 2)) * (0.7 + 0.3 * cellRand((q >> 2) + n * 31, 25)));
    for (let q = c; q <= c + w; q++) {
      const t = top(q), slope = top(q + 1) - top(q - 1);
      strip.fill(q, t, q, W + 1, 0.22, GREEN);
      for (let r = t + 1; r < W; r++) if (cellRand(q * 53 + r, 26) < 0.4) plot(strip, ctx, q, r, r - t < 2 ? '░' : ':', 0.45, GREEN, 0.6);
      plot(strip, ctx, q, t, slope < -1 ? '/' : slope > 1 ? '\\' : '_', 0.55, GREEN, 0.75);
      plot(strip, ctx, q, W, '.', 0.5, BRASS, 0.7); plot(strip, ctx, q, W + 1, '~', 0.5, BLUE, 0.7);
    }
    for (let q = c + 2, k = 0; q < c + w - 1; q += 3 + Math.round(4 * cellRand(q, 27)), k++) fir(strip, ctx, q, top(q) + 1, Math.round((3 + 6 * cellRand(q, 28)) * u) + 2, (k + n) % 5 === 4 ? BLUE : GREEN);
    if (n % 2 === 0) fire(strip, ctx, fires[0], c + (n % 4 ? 1 : w - 1), W - 1);
    if (n % 3 === 1) sprite(strip, ctx, c + w + 3, W, ['\\____/'], { ink: 0.55, hue: ROSE, tint: 0.8, solid: 0.22 });
  });
  scatter(strip, 29, 30, 70, (c, n, rnd) => {
    const h = 1 + Math.round(2 * rnd * u);
    if (strip.solid[(W - 1) * strip.period + c] > 0) return;
    for (let k = 0; k <= h; k++) for (let q = c - (h - k); q <= c + (h - k); q++) { strip.fill(q, W - k, q, W, 0.22, BLUE); plot(strip, ctx, q, W - k, k === h ? '^' : '▒', 0.5, BLUE, 0.7); }
  });
}

// a vessel at anchor: its hull in one accent, its sails in another, a lantern for the live layer and its light on the water
function ship(strip, ctx, c, base, art, hull, sail) {
  const top = base - art.length + 1, w = art.reduce((m, row) => Math.max(m, row.length), 0);
  sprite(strip, ctx, c, top, art, { ink: 0.65, hue: hull, tint: 0.85, solid: 0.26 });
  art.forEach((row, k) => {
    for (let j = 0; j < row.length; j++) {
      const i = (top + k) * strip.period + strip.wrap(c + j);
      if (row[j] === '▒' || row[j] === '>') strip.hue[i] = sail;
      else if (row[j] === '●') { lamps.push(strip.wrap(c + j), top + k); plot(strip, ctx, c + j, top + k, '●', 0.85, BRASS, 1, 0.3); }
    }
  });
  for (let k = 1; k < 5; k++) for (let j = 2; j < w - 2; j++) if (cellRand(j * 7 + k + c, 34) < 0.42 - 0.07 * k) plot(strip, ctx, c + j, base + k, '=', 0.5, k < 3 ? hull : BRASS, 0.75, k === 1 ? 0.1 : 0);
}

function paintSea(strip, ctx) {
  const u = unit(ctx);
  seaStrip = strip; seaRow = baseRow(ctx, 0.6); lamps = [];
  ground(strip, ctx, { row: seaRow, bumps: 0.6, size: 30, seed: 31, ink: 0.55, hue: BLUE, tint: 0.7, solid: 0.22, fade: 40, texture: 0.7, floor: 0.6, glyphs: '~-~·=-', edge: '~' });
  haze(strip, ctx, { r0: seaRow + 2, r1: seaRow + Math.round(34 * u), density: 0.7, seed: 32, ink: 0.55, hue: GREEN, tint: 0.75, run: [5, 18] });
  haze(strip, ctx, { r0: seaRow + 1, r1: seaRow + Math.round(20 * u), density: 0.5, seed: 33, ink: 0.5, hue: BLUE, tint: 0.8, run: [8, 26] });
  scatter(strip, 35, 38, 72, (c, n, rnd) => ship(strip, ctx, c, seaRow + 1 + Math.round((2 + 13 * rnd) * u), SHIPS[n % 4], n % 2 ? ROSE : BRASS, n % 3 ? BRASS : ROSE));
}

function paintSlope(strip, ctx) {
  const u = unit(ctx);
  slopeRow = baseRow(ctx, 0.82);
  const crest = ridge(strip, ctx, { base: slopeRow + 2, height: 18 * u, size: 70, seed: 41, ink: 0.55, hue: GREEN, tint: 0.65, solid: 0.26, fade: 30, texture: 0.6, floor: 0.5, glyphs: '░.,:;' });
  treeline(strip, ctx, { base: crest, seed: 43, spacing: [8, 22], height: [Math.round(5 * u) + 2, Math.round(10 * u) + 2], kind: 'round', ink: 0.6, hue: BLUE, tint: 0.75, solid: 0.26 });
  treeline(strip, ctx, { base: crest, seed: 45, spacing: [6, 17], height: [Math.round(9 * u) + 2, Math.round(22 * u) + 2], ink: 0.65, hue: GREEN, tint: 0.8, solid: 0.28 });
  treeline(strip, ctx, { base: crest, seed: 47, spacing: [58, 120], height: [Math.round(30 * u), Math.round(48 * u)], ink: 0.7, hue: GREEN, tint: 0.9, solid: 0.3 });
  scatter(strip, 49, 9, 24, (c, n, rnd) => {
    const r = crest[c] + 5 + Math.round(18 * u * rnd);
    if (n % 3 === 0) fir(strip, ctx, c, r, Math.round((6 + 8 * cellRand(n, 50)) * u) + 2, n % 2 ? GREEN : BLUE);
    else for (let k = 0; k < 3; k++) plot(strip, ctx, c + k * 2, r - (k & 1), n % 3 === 1 ? '"' : '▒', 0.55, n % 3 === 1 ? BRASS : BLUE, 0.75);
  });
}

function paintVillage(strip, ctx) {
  const g = ctx.ground, low = unit(ctx) < 0.6 ? 5 : 0; // a phone shows only the rows under the ground line
  villageStrip = strip; fires[1] = []; beacons = [];
  ground(strip, ctx, { row: g, bumps: 1.2, size: 22, seed: 61, ink: 0.6, hue: BRASS, tint: 0.6, solid: 0.3, fade: 12, texture: 0.8, floor: 0.6, glyphs: '.,·:;\'' });
  scatter(strip, 63, 17, 32, (c, n, rnd) => {
    const kind = n % 5, r = g + 1 + Math.round(3 * rnd) + low, hue = [ROSE, BLUE, GREEN][n % 3];
    if (kind === 0 || kind === 3) {
      const art = kind ? LONGHOUSE : DOME;
      sprite(strip, ctx, c, r - art.length + 1, art, { ink: 0.7, hue, tint: 0.9, solid: 0.32 });
      art.forEach((row, k) => { for (let j = 0; j < row.length; j++) if (row[j] === '■') plot(strip, ctx, c + j, r - art.length + 1 + k, '■', 0.8, BRASS, 0.95, ctx.dark ? 0.3 : 0.22); });
      fire(strip, ctx, fires[1], c + art[0].length + 3, r);
    } else if (kind === 1) sprite(strip, ctx, c, r - 2, RACK, { ink: 0.65, hue: BRASS, tint: 0.85, solid: 0.2 });
    else if (kind === 2) { sprite(strip, ctx, c, r - 1, TRESTLE, { ink: 0.7, hue: ROSE, tint: 0.9, solid: 0.3 }); for (let q = 2; q < 13; q += 3) plot(strip, ctx, c + q, r - 2, '=', 0.6, hue, 0.85); }
    else { sprite(strip, ctx, c, r - 2, ROCKS, { ink: 0.6, hue: BLUE, tint: 0.8, solid: 0.32 }); for (let k = 0; k < 6; k++) for (let j = 0; j < 2 + (k % 3); j++) plot(strip, ctx, c + 11 + k * 2, r - j, j === 1 + (k % 3) ? '\'' : '|', 0.65, GREEN, 0.85); }
  });
  scatter(strip, 65, 54, 96, (c, n, rnd) => {
    const h = Math.round((30 + 10 * rnd) * unit(ctx)), top = g - h;
    for (let r = top + 2; r <= g; r++) { plot(strip, ctx, c - 1, r, '|', 0.75, BRASS, 0.9); plot(strip, ctx, c + 1, r, '|', 0.75, BRASS, 0.9); if (r % 3 === 0) plot(strip, ctx, c, r, '=', 0.6, BRASS, 0.85); }
    for (let k = 1; k <= Math.round(h * 0.3); k++) { plot(strip, ctx, c - k, top + 3 + 3 * k, '/', 0.5, BRASS, 0.75); plot(strip, ctx, c + k, top + 3 + 3 * k, '\\', 0.5, BRASS, 0.75); }
    for (let q = -3; q <= 3; q++) plot(strip, ctx, c + q, top + 1, q ? '=' : '+', 0.7, ROSE, 0.9);
    plot(strip, ctx, c - 3, top, '\\', 0.7, ROSE, 0.9); plot(strip, ctx, c + 3, top, '/', 0.7, ROSE, 0.9); plot(strip, ctx, c - 1, top, '▒', 0.7, ROSE, 0.9); plot(strip, ctx, c + 1, top, '▒', 0.7, ROSE, 0.9);
    plot(strip, ctx, c, top, '●', 0.85, BRASS, 1, 0.3); plot(strip, ctx, c, top - 1, '*', 0.7, ROSE, 0.95, 0.2);
    beacons.push(strip.wrap(c), top);
  });
}

// how bright a fire is now: its own flicker, more for Check and Reveal and once the puzzle is solved
const glow = (ctx, k) => (ctx.dark ? 0.3 : 0.22) * (0.7 + 0.3 * Math.sin(ctx.time * 1.7 + k * 1.3)) + (flareAge < FLARE_LIFE ? 0.6 * Math.sin((Math.PI * flareAge) / FLARE_LIFE) : 0) + 0.25 * ctx.solved;

function liveFires(live, ctx, list) {
  for (let k = 0; k < list.length; k += 2) {
    const tall = !ctx.still && Math.sin(ctx.time * 2.3 + k) > 0;
    plot(live, ctx, list[k], list[k + 1], '▲', 0.8, ROSE, 0.95, glow(ctx, k));
    plot(live, ctx, list[k], list[k + 1] - 1, tall ? '*' : '·', 0.6, BRASS, 0.9, 0.7 * glow(ctx, k));
  }
}

// the stars twinkle, and the constellation lights star by star for a finished entry
function liveSky(live, ctx) {
  const t = ctx.time;
  if (!ctx.still) for (let k = 0; k < twinklers.length; k += 2) if (Math.sin(t * 0.6 + k * 2.4) > 0.93) plot(live, ctx, twinklers[k], twinklers[k + 1], '+', 0.6, BRASS, 0.8, 0.3);
  figure.forEach(([c, r], k) => {
    const s = twinkle < 6 * TWINKLE_STEP + TWINKLE_LIFE ? Math.sin(Math.PI * clamp((twinkle - k * TWINKLE_STEP) / TWINKLE_LIFE, 0, 1)) : 0;
    plot(live, ctx, c, r, k === figure.length - 1 ? '◆' : '*', 0.85, BRASS, 1, 0.35 + 0.6 * Math.max(s, 0.6 * ctx.solved));
  });
}

// the watch fires of the islands, and one small ship that sails between them
function liveIslands(live, ctx) {
  liveFires(live, ctx, fires[0]);
  if (ctx.still) return;
  const c = live.period - Math.floor(ctx.time * 0.5) % live.period, r = islandRow + 3 + Math.round(0.6 * Math.sin(ctx.time * 0.5));
  ['  |\\ ', '  |▒\\', ' _|__\\', '\\____/'].forEach((row, j) => { for (let q = 0; q < row.length; q++) if (row[q] !== ' ') plot(live, ctx, c + q, r - 3 + j, row[q], 0.7, j < 2 ? BRASS : ROSE, 0.9); });
}

// phosphorescence in the swells, the lanterns of the vessels, and the ring of a typed letter
function liveSea(live, ctx) {
  const t = ctx.time, P = live.period, u = unit(ctx), deep = Math.round(30 * u), glit = Math.max(ctx.solved, glitter);
  for (let k = 0; k < lamps.length; k += 2) plot(live, ctx, lamps[k], lamps[k + 1], '●', 0.85, BRASS, 1, glow(ctx, k));
  if (ctx.still) return;
  const tick = Math.floor(t * 1.5), n = 40 + Math.round(260 * glit);
  for (let k = 0; k < n; k++) {
    const s = k + (k % 3 === 0 ? tick : 0) * 97, c = Math.floor(cellRand(s, 81) * P + t * 0.3), r = seaRow + 1 + Math.floor(cellRand(s, 82) * deep), shine = Math.sin(t * 0.8 + k);
    if (shine > 0) plot(live, ctx, c, r, k % 4 ? '·' : '~', 0.65, k % 3 ? GREEN : BLUE, 0.9, (0.25 + 0.45 * glit) * shine);
  }
  if (ringAge >= RING_LIFE) return;
  const e = ringAge / RING_LIFE, c0 = seaStrip.col(ringX), fade = Math.sin(Math.PI * e);
  for (let j = 0; j < deep; j += 2) {
    const reach = Math.round((4 + 46 * e) * (0.5 + j / deep));
    for (const dir of [-1, 1]) for (let q = 0; q < 3; q++) plot(live, ctx, c0 + dir * (reach + q), seaRow + 1 + j, '~', 0.8 * fade, GREEN, 0.95, 0.5 * fade);
  }
}

function liveVillage(live, ctx) {
  liveFires(live, ctx, fires[1]);
  for (let k = 0; k < beacons.length; k += 2) {
    plot(live, ctx, beacons[k], beacons[k + 1], '●', 0.85, BRASS, 1, glow(ctx, k + 3));
    plot(live, ctx, beacons[k], beacons[k + 1] - 1, !ctx.still && Math.sin(ctx.time * 2 + k) > 0 ? '*' : '^', 0.7, ROSE, 0.95, 0.6 * glow(ctx, k));
  }
}

// a meteor: a head and a tail of sparks on one slant
function meteor(ctx, x, y, vx, vy, hue, n) {
  for (let i = 0; i < n; i++) ctx.emit({ x: x - i * vx * 0.022, y: y - i * vy * 0.022, vx, vy, i, n, age: 0, hue, meteor: true });
}

/**
 * The scene of Columbus Day and Indigenous Peoples' Day.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'columbus-day',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'far', depth: 0.12, period: PERIOD.far, paint: paintFar },
    { id: 'islands', depth: 0.34, period: PERIOD.islands, paint: paintIslands, live: liveIslands },
    { id: 'sea', depth: 0.6, period: PERIOD.sea, paint: paintSea, live: liveSea },
    { id: 'slope', depth: 0.82, period: PERIOD.slope, paint: paintSlope },
    { id: 'village', depth: 1, period: PERIOD.village, paint: paintVillage, live: liveVillage },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') { ringAge = 0; ringX = Number.isFinite(d.x) ? d.x : ctx.width / 2; }
    else if (kind === 'word') twinkle = 0;
    else if (kind === 'check' || kind === 'reveal') flareAge = 0;
    else if (kind === 'solve') {
      twinkle = 0; flareAge = 0; glitter = 1; showerAge = 0; showerAt = 0;
    }
  },

  busy: () => ringAge < RING_LIFE || twinkle < 6 * TWINKLE_STEP + TWINKLE_LIFE || flareAge < FLARE_LIFE || glitter > 0 || showerAge < SHOWER_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt;
    ringAge += dt; twinkle += dt; flareAge += dt; showerAge += dt; glitter = Math.max(0, glitter - dt / GLITTER_LIFE);
    if (showerAge < SHOWER_LIFE && showerAge >= showerAt) {
      showerAt = showerAge + 0.16;
      const k = ++seq;
      meteor(ctx, ctx.width * (1.1 * cellRand(k, 1) - 0.2), yOf(ctx, ctx.top) + ctx.band * 0.6 * cellRand(k, 2), 300 + 120 * cellRand(k, 3), 90 + 70 * cellRand(k, 4), HUES[k & 3], 14);
    }
    if (ctx.still || ctx.time < meteorAt) return;
    meteorAt = ctx.time + METEOR_EVERY * (0.7 + 0.6 * cellRand(++meteors, 7));
    meteor(ctx, ctx.width * (0.05 + 0.5 * cellRand(meteors, 8)), yOf(ctx, ctx.top), 280, 70 + 50 * cellRand(meteors, 9), BRASS, 8);
  },

  particles: {
    max: 40,
    rate: 4,
    // a spark that rises from a cooking fire of the village
    spawn(ctx) {
      const n = ++spawned, list = fires[1], k = list.length ? 2 * (n % (list.length / 2)) : -1;
      if (k < 0 || !villageStrip) return { x: -9, y: -9, age: 9, span: 1 };
      return { x: villageStrip.x(list[k]) + (cellRand(n, 1) - 0.5) * ctx.cell * 2, y: yOf(ctx, list[k + 1] - 2), vy: -(9 + 8 * cellRand(n, 2)), ph: cellRand(n, 3) * 6.28, age: 0, span: 2 + 2 * cellRand(n, 4) };
    },
    step(p, dt, ctx) {
      p.age += dt;
      if (p.meteor) { p.x += p.vx * dt; p.y += p.vy * dt; return p.x < ctx.width + 60 && p.y < ctx.height * 0.8 && p.age < 9; }
      p.y += p.vy * dt; p.x += Math.sin(p.age * 2 + p.ph) * 5 * dt;
      return p.age < p.span;
    },
    sprite(p, ctx) {
      if (p.meteor) return p.i === 0 ? ['*', 0.95, 1, 1, p.hue] : ['·', 0.8 * (1 - p.i / p.n), 0.85, 0.6 * (1 - p.i / p.n), p.hue];
      return ['·', 0.6 * (1 - p.age / p.span), 0.9, ctx.dark ? 0.4 : 0.2, p.age < p.span * 0.5 ? BRASS : ROSE];
    },
  },
};
