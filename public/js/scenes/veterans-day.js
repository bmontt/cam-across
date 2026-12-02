// ── veterans-day ── a memorial park on a hill at dusk, seen from a field of poppies, in six layers ──
// One hillside from the stars down to the poppies. The sky holds stars in clear, staggered ranks, like
// the field of a flag, over long flat bands of rose cloud at dusk; one star after another brightens in a
// slow roll through the ranks. Far back a city stands in fog with a domed capitol and an obelisk. In
// front of it roll the slopes of a cemetery: ranks of small pale headstones that follow the ground, round
// trees, and memorial colonnades with a flame that burns between the columns. Nearer runs the avenue of
// flags: flagpoles whose flags wave, long walls of names with wreaths at their feet, benches and lamp
// posts. Then the old park: great oaks in green and brass, ranks of large headstones with small flags,
// memorial columns with a star that rise a third of the page, and one great flagpole whose flag flies
// over half the margin. Along the bottom lies a field of poppies at three depths, with small flags,
// wreaths on stands and candles. Every layer drifts sideways at its own speed, the far ones slowest, and
// wraps. Poppy petals drift down the page. A typed letter wakes the star nearest to that column, a
// finished entry sends a quick roll along one rank, Check and Reveal send a gust through every flag, and
// a solve lights every star in a wave from left to right while the flags fly out and petals in three
// accents fall over the whole sky; afterwards the stars stay brighter and every flame and window burns.
// Every minute or so four aircraft cross the sky in formation, one place empty. Reduced motion shows the
// park without drift.
import { cellRand } from '../ascii.js';
import { clamp, plot, yOf, baseRow, unit, ridge, ground, skyline, scatter, sprite, treeline, wrapNoise } from './kit.js';

const BLUE = 0.2, BRASS = 0.5, ROSE = 0.7, GREEN = 0.9; // the accents of the day
const WAKE_LIFE = 1.4, ROLL_LIFE = 1.5, GUST_LIFE = 1.6, WAVE_LIFE = 2.8, FLIGHT_EVERY = 60, FLIGHT_SPAN = 30; // seconds
const RANK = 2, FILE = 6; // rows between two ranks of stars, and cells between two stars of a rank
const MAX_PETALS = 46;
const PERIOD = { far: 520, slopes: 480, avenue: 440, park: 420, field: 380 }; // the least width of each strip in cells
const CAPITOL = [
  '          +          ',
  '          |          ',
  '        .(▒).        ',
  '       /▒▒▒▒▒\\       ',
  '      (▒▒▒▒▒▒▒)      ',
  '      |=======|      ',
  '   ___|▒|▒|▒|▒|___   ',
  '  /===============\\  ',
  '__|▒|▒|▒|▒|▒|▒|▒|▒|__',
];
const HEADSTONE = [' .---. ', '|▒▒+▒▒|', '|▒▒▒▒▒|', '|▒▒▒▒▒|'];
const BENCH = ['|=====|', '+-----+', '|     |'];
const WREATH = [' .@*@. ', '@*   *@', '*     *', '@*   *@', ' \'@X@\' ', '  /|\\  ', ' / | \\ '];
const AIRCRAFT = ['  \\     ', '===+==>-', '  /     '];
const FORMATION = [[0, 0], [-12, -3], [-12, 3], [-24, 6]]; // the places of the four aircraft; the place at [-24, -6] is empty

let seq = 0, spawned = 0, wakeAge = 9, wakeAt = -1, rollAge = 9, rollRank = 0, rolls = 0, gustAge = 9, waveAge = 9, flightAt = 24, flightAge = 99, flights = 0;
let starCells = [], ranks = 1, farPanes = [], flames = [], flags = [[], []], lamps = [], candles = [], skyStrip = null;

// a flagpole with a ball on top; its flag (w by h cells, flying to the right) is drawn by the live layer over a pale body
function flagpole(strip, ctx, list, c, base, height, w, h) {
  const top = base - height;
  for (let r = top + 1; r <= base; r++) plot(strip, ctx, c, r, '|', 0.75, BRASS, 0.9);
  plot(strip, ctx, c, top, '●', 0.8, BRASS, 0.95, 0.2);
  strip.fill(c + 1, top + 1, c + w, top + h, 0.2, ROSE);
  list.push(strip.wrap(c), top + 1, w, h);
}

// the flag of a pole: a blue canton with stars and rose stripes, in a wave that runs out from the pole
function fly(live, ctx, c, r, w, h, k) {
  const gust = gustAge < GUST_LIFE ? Math.sin((Math.PI * gustAge) / GUST_LIFE) : 0, wind = 0.6 + 0.9 * Math.max(gust, waveAge < WAVE_LIFE ? 1 : 0);
  for (let j = 0; j < w; j++) {
    const dy = Math.round(wind * (h / 5) * (j / w) * Math.sin(ctx.time * (1.6 + 1.2 * gust) - j * (4.4 / w) + k));
    for (let i = 0; i < h; i++) {
      const canton = j < Math.ceil(w * 0.42) && i < Math.ceil(h / 2);
      if (canton) plot(live, ctx, c + 1 + j, r + i + dy, (i + j) % 2 ? '*' : '▒', 0.75, BLUE, 0.9, (i + j) % 2 ? 0.2 : 0);
      else plot(live, ctx, c + 1 + j, r + i + dy, i % 2 ? '=' : '█', i % 2 ? 0.45 : 0.7, ROSE, i % 2 ? 0.2 : 0.9);
    }
  }
}

// a round tree: a crown of leaf clusters in two accents over a trunk that forks
function oak(strip, ctx, c, base, h, seed) {
  const crown = Math.round(h * 0.68), half = Math.round(h * 0.52), top = base - h, trunk = Math.max(1, Math.round(h / 14));
  for (let r = top + crown - 2; r <= base; r++) {
    strip.fill(c - trunk, r, c + trunk, r, 0.3, BRASS);
    for (let q = c - trunk; q <= c + trunk; q++) plot(strip, ctx, q, r, q === c - trunk || q === c + trunk ? '|' : '▒', 0.65, BRASS, 0.8);
  }
  for (let k = 0; k < crown; k++) {
    const y = (k + 0.5) / crown * 2 - 1, r = top + k, wide = Math.round(half * Math.sqrt(1 - y * y) * (0.82 + 0.3 * cellRand(seed * 31 + (k >> 1), 91)));
    if (wide < 1) continue;
    strip.fill(c - wide, r, c + wide, r, 0.28, GREEN);
    for (let q = c - wide; q <= c + wide; q++) {
      const lump = cellRand((q >> 2) * 57 + (r >> 1) * 13 + seed, 92), edge = q === c - wide || q === c + wide;
      if (edge) plot(strip, ctx, q, r, q < c ? '(' : ')', 0.7, GREEN, 0.85);
      else if (cellRand(q * 53 + r, 93 + seed) < 0.72) plot(strip, ctx, q, r, lump < 0.3 ? '▒' : lump < 0.6 ? '░' : lump < 0.8 ? '%' : '@', 0.6, lump > 0.62 ? BRASS : lump < 0.04 ? ROSE : GREEN, 0.8);
    }
  }
}

// a memorial colonnade: columns under an entablature and a pediment; the flame between the middle columns is live
function colonnade(strip, ctx, c, base, bays, h) {
  const w = bays * 4 + 1, top = base - h, mid = c + (w >> 1);
  strip.fill(c - 1, top, c + w, base, 0.24, BLUE);
  for (let b = 0; b <= bays; b++) for (let r = top + 1; r <= base; r++) { plot(strip, ctx, c + b * 4, r, '|', 0.7, BRASS, 0.3); if (b < bays && b !== bays >> 1) plot(strip, ctx, c + b * 4 + 2, r, ':', 0.4, BLUE, 0.6); }
  for (let q = c - 1; q <= c + w; q++) { plot(strip, ctx, q, top, '=', 0.7, BRASS, 0.5); plot(strip, ctx, q, base, '_', 0.6, BRASS, 0.5); }
  for (let k = 1; k <= w >> 3; k++) {
    const a = c - 1 + k * 4, b = c + w - k * 4;
    if (a >= b) break;
    strip.fill(a, top - k, b, top - k, 0.24, BLUE);
    for (let q = a; q <= b; q++) plot(strip, ctx, q, top - k, q === a ? '/' : q === b ? '\\' : '_', 0.65, BRASS, 0.5);
  }
  flames.push(strip.wrap(mid), base - 1);
  plot(strip, ctx, mid, base - 1, '▲', 0.8, ROSE, 0.95, 0.3);
}

function paintSky(strip, ctx) {
  const P = strip.period, horizon = baseRow(ctx, 0.12), u = unit(ctx);
  skyStrip = strip; starCells = []; ranks = 0;
  for (let r = ctx.top + 1; r < horizon - 3; r += RANK, ranks++) {
    for (let c = (ranks % 2) * (FILE / 2); c < P - 1; c += FILE) {
      starCells.push(c, r);
      plot(strip, ctx, c, r, '*', 0.5, BLUE, 0.75);
    }
  }
  for (let b = 0; b < 4; b++) {
    const r = Math.max(ctx.top + 1, horizon - Math.round(9 * u) - b * Math.max(2, Math.round(3 * u)));
    for (let c = 0; c < P; c++) {
      const n = wrapNoise(c, P, 6 + b, 46);
      if (n < 0.34) continue;
      for (let k = 0; k < 2; k++) { const i = (r + k) * P + c; if (k === 0 || n > 0.5) { strip.glyph[i] = 0; strip.amp[i] = 0.1 + 0.12 * (n - 0.34); strip.hue[i] = b % 2 ? BRASS : ROSE; strip.tint[i] = 0.7; } }
      plot(strip, ctx, c, r, '=', 0.5, b % 2 ? BRASS : ROSE, 0.8);
    }
  }
}

function paintFar(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.12), room = base - ctx.top - 1;
  const hill = ridge(strip, ctx, { base: base + 2, height: 4 * u, size: 40, seed: 11, ink: 0.42, hue: BLUE, tint: 0.6, solid: 0.16, fade: 30, texture: 0.4, glyphs: ':.·\'' });
  farPanes = skyline(strip, ctx, { base: hill, seed: 13, width: [5, 12], height: [Math.min(Math.round(3 * u) + 1, room >> 1), Math.min(Math.round(8 * u) + 1, room)], gap: [0, 4], roofs: ['flat', 'pitched', 'flat', 'stepped'], ink: 0.45, hue: BLUE, tint: 0.65, solid: 0.16, window: { hue: BRASS, lit: 0.2, hot: 0.12, pitch: 2 } }).windows;
  scatter(strip, 15, 150, 230, (c, n) => {
    const b = hill[c] + 1;
    if (n % 2) {
      sprite(strip, ctx, c, b - CAPITOL.length + 1, CAPITOL, { ink: 0.5, hue: BLUE, tint: 0.7, solid: 0.18 });
      return;
    }
    const h = Math.min(Math.round(16 * u) + 4, room);
    for (let k = 0; k <= h; k++) { const half = k > h * 0.6 ? 2 : 1; strip.fill(c - half, b - h + k, c + half, b - h + k, 0.18, BLUE); plot(strip, ctx, c - half, b - h + k, k ? '|' : '/', 0.5, BLUE, 0.7); plot(strip, ctx, c + half, b - h + k, k ? '|' : '\\', 0.5, BLUE, 0.7); }
    plot(strip, ctx, c, b - h - 1, '^', 0.55, BRASS, 0.8, 0.2);
  });
}

function paintSlopes(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.34), P = strip.period;
  flames = [];
  const crest = ridge(strip, ctx, { base: base + 3, height: 9 * u, size: 64, seed: 21, ink: 0.5, hue: GREEN, tint: 0.6, solid: 0.2, fade: 34, texture: 0.3, floor: 0.4, glyphs: '.,·\'' });
  for (let c = 0; c < P; c++) {
    if (wrapNoise(c, P, 23, 60) < 0.3) continue;
    for (let k = 0; k < 9; k++) {
      if (c % 4 === (k % 2) * 2) plot(strip, ctx, c, crest[c] + 2 + k * 2, '■', 0.55 + 0.03 * k, BRASS, 0.05);
    }
  }
  treeline(strip, ctx, { base: crest, seed: 25, spacing: [16, 46], height: [Math.round(5 * u) + 2, Math.round(11 * u) + 2], kind: 'round', ink: 0.55, hue: GREEN, tint: 0.75, solid: 0.22 });
  scatter(strip, 27, 120, 200, (c, n, rnd) => {
    let b = 0;
    const bays = 5 + 2 * (n % 2);
    for (let q = c - 1; q <= c + bays * 4 + 1; q++) b = Math.max(b, crest[strip.wrap(q)]);
    colonnade(strip, ctx, c, b, bays, Math.round((6 + 4 * rnd) * u) + 2);
  });
}

function paintAvenue(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.6);
  flags[0] = []; lamps = [];
  const crest = ground(strip, ctx, { row: base, bumps: 2, size: 36, seed: 31, ink: 0.55, hue: GREEN, tint: 0.6, solid: 0.22, fade: 34, texture: 0.5, floor: 0.45, glyphs: '.,·:\'"' });
  scatter(strip, 33, 14, 30, (c, n, rnd) => flagpole(strip, ctx, flags[0], c, crest[c], Math.round((12 + 7 * rnd) * u) + 4, 6 + (n % 3), 3 + (n % 2)));
  scatter(strip, 35, 60, 110, (c, n, rnd) => {
    const w = 26 + Math.round(30 * rnd), r = crest[c] + 4 + (n % 3) * 3, tall = 3 + (n % 2);
    strip.fill(c, r - tall, c + w, r, 0.3, BLUE);
    for (let q = c; q <= c + w; q++) {
      plot(strip, ctx, q, r - tall, '_', 0.65, BLUE, 0.85);
      for (let k = 0; k < tall; k++) plot(strip, ctx, q, r - k, q === c || q === c + w ? '|' : cellRand(q * 7 + k, 36) < 0.7 ? ':' : '·', 0.55, q === c || q === c + w ? BLUE : BRASS, 0.7);
    }
    for (let q = c + 4; q < c + w - 3; q += 9) { plot(strip, ctx, q, r + 1, '(', 0.7, GREEN, 0.9); plot(strip, ctx, q + 1, r + 1, '@', 0.75, ROSE, 0.95); plot(strip, ctx, q + 2, r + 1, ')', 0.7, GREEN, 0.9); }
  });
  scatter(strip, 37, 34, 70, (c, n) => {
    const r = crest[c] + 8 + (n % 4) * 3;
    if (n % 2) { sprite(strip, ctx, c, r - 2, BENCH, { ink: 0.6, hue: BRASS, tint: 0.8, solid: 0.2 }); return; }
    const h = Math.round(10 * u) + 3;
    for (let k = 1; k < h; k++) plot(strip, ctx, c, r - k, '|', 0.65, BRASS, 0.85);
    plot(strip, ctx, c - 1, r - h, '(', 0.65, BRASS, 0.85); plot(strip, ctx, c + 1, r - h, ')', 0.65, BRASS, 0.85); plot(strip, ctx, c, r - h, '●', 0.85, BRASS, 1, 0.3);
    lamps.push(strip.wrap(c), r - h);
  });
}

function paintPark(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.82), P = strip.period;
  flags[1] = [];
  const crest = ground(strip, ctx, { row: base, bumps: 3, size: 40, seed: 41, ink: 0.55, hue: GREEN, tint: 0.65, solid: 0.26, fade: 26, texture: 0.55, floor: 0.5, glyphs: '.,·:;\'' });
  scatter(strip, 43, 34, 66, (c, n, rnd) => oak(strip, ctx, c, crest[c] + 1, Math.round((20 + 22 * rnd) * u) + 3, n * 7 + 1));
  scatter(strip, 45, 64, 118, (c, n, rnd) => {
    const b = crest[c] + 2;
    if (n % 2) { flagpole(strip, ctx, flags[1], c, b, Math.round((50 + 12 * rnd) * u), Math.round(20 * u) + 4, Math.round(9 * u) + 3); for (let q = -2; q <= 2; q++) plot(strip, ctx, c + q, b, q ? '=' : '+', 0.7, BRASS, 0.9); return; }
    const h = Math.round((36 + 10 * rnd) * u);
    for (let s = 0; s < 3; s++) { strip.fill(c - 6 + s * 2, b - s, c + 6 - s * 2, b - s, 0.32, BLUE); for (let q = c - 6 + s * 2; q <= c + 6 - s * 2; q++) plot(strip, ctx, q, b - s, s === 2 ? '=' : '▓', 0.7, BLUE, 0.85); }
    for (let r = b - h; r < b - 2; r++) { strip.fill(c - 1, r, c + 1, r, 0.32, BLUE); plot(strip, ctx, c - 1, r, '|', 0.75, BLUE, 0.9); plot(strip, ctx, c, r, (b - r) % 4 ? '▒' : '=', 0.6, BLUE, 0.8); plot(strip, ctx, c + 1, r, '|', 0.75, BLUE, 0.9); }
    for (let q = -3; q <= 3; q++) plot(strip, ctx, c + q, b - h - 1, q ? '=' : '+', 0.75, BRASS, 0.9);
    plot(strip, ctx, c, b - h - 2, '|', 0.75, BRASS, 0.9); plot(strip, ctx, c, b - h - 3, '*', 0.9, BRASS, 1, 0.4);
    plot(strip, ctx, c - 1, b - h - 3, '-', 0.6, BRASS, 0.9); plot(strip, ctx, c + 1, b - h - 3, '-', 0.6, BRASS, 0.9);
  });
  for (let k = 0; k < 3; k++) {
    for (let c = k * 4; c < P; c += 11) {
      if (wrapNoise(c, P, 47 + k, 50) < 0.4) continue;
      const r = crest[strip.wrap(c + 3)] + 7 + k * 6;
      sprite(strip, ctx, c, r - 3, HEADSTONE, { ink: 0.7, hue: BRASS, tint: 0.1, solid: 0.3 });
      if ((c + k) % 3 === 0) { for (let j = 0; j < 4; j++) plot(strip, ctx, c + 8, r - j, '|', 0.6, BRASS, 0.8); plot(strip, ctx, c + 9, r - 3, '▒', 0.7, BLUE, 0.9); plot(strip, ctx, c + 10, r - 3, '=', 0.7, ROSE, 0.9); plot(strip, ctx, c + 9, r - 2, '=', 0.7, ROSE, 0.9); plot(strip, ctx, c + 10, r - 2, '=', 0.7, ROSE, 0.9); }
    }
  }
}

function paintField(strip, ctx) {
  const u = unit(ctx), P = strip.period, g = ctx.ground, low = u < 0.6 ? 5 : 0; // a phone shows only the rows under the ground line
  candles = [];
  ground(strip, ctx, { row: g, bumps: 1.2, size: 22, seed: 61, ink: 0.6, hue: GREEN, tint: 0.65, solid: 0.3, fade: 12, texture: 0.7, floor: 0.6, glyphs: '.,·:;\'"' });
  for (let d = 0; d < 3; d++) {
    for (let c = 0; c < P; c++) {
      if (cellRand(c, 63 + d) > 0.2 + 0.08 * d || wrapNoise(c, P, 66 + d, 24) < 0.25) continue;
      const tall = 1 + d + Math.floor(cellRand(c, 69 + d) * (2 + d)), r = g - 1 + d * 3 + low;
      for (let k = 0; k < tall; k++) plot(strip, ctx, c, r - k, k === tall - 2 && d ? '/' : '|', 0.6, GREEN, 0.85);
      plot(strip, ctx, c, r - tall, d === 2 ? '@' : d ? 'O' : 'o', 0.8, ROSE, 0.95, d === 2 ? 0.15 : 0);
      if (d === 2 && c % 2) plot(strip, ctx, c + 1, r - tall, '●', 0.8, ROSE, 0.95, 0.15);
    }
  }
  scatter(strip, 73, 22, 44, (c, n, rnd) => {
    const r = g + 4 + Math.round(3 * rnd) + low;
    if (n % 3 === 0) {
      sprite(strip, ctx, c, r - 6, WREATH, { ink: 0.75, hue: GREEN, tint: 0.9, solid: 0.26 });
      WREATH.forEach((row, k) => { for (let j = 0; j < row.length; j++) if (row[j] === '*' || row[j] === 'X') { strip.hue[(r - 6 + k) * P + strip.wrap(c + j)] = row[j] === 'X' ? BRASS : ROSE; } else if (k > 4 && row[j] !== ' ') strip.hue[(r - 6 + k) * P + strip.wrap(c + j)] = BRASS; });
    } else if (n % 3 === 1) {
      for (let j = 0; j < 6; j++) plot(strip, ctx, c, r - j, '|', 0.7, BRASS, 0.9);
      for (let j = 0; j < 3; j++) for (let q = 1; q <= 5; q++) plot(strip, ctx, c + q, r - 5 + j, q < 3 && j < 2 ? '▒' : j % 2 ? '=' : '█', 0.7, q < 3 && j < 2 ? BLUE : ROSE, j % 2 && q > 2 ? 0.2 : 0.9);
    } else for (let q = 0; q < 3; q++) { candles.push(strip.wrap(c + q * 3), r - 2 - (q & 1)); plot(strip, ctx, c + q * 3, r - 1 - (q & 1), '|', 0.7, BRASS, 0.5); plot(strip, ctx, c + q * 3, r, '▓', 0.7, BRASS, 0.5); plot(strip, ctx, c + q * 3, r - 2 - (q & 1), '▲', 0.8, BRASS, 1, 0.3); }
  });
}

// how bright a flame is now: its own flicker, more once the puzzle is solved
const flame = (ctx, k) => (ctx.dark ? 0.3 : 0.22) * (0.7 + 0.3 * Math.sin(ctx.time * 1.8 + k * 1.3)) + 0.3 * ctx.solved;

// the stars: a slow roll through the ranks, the star a typed letter wakes, the quick roll of a finished entry, the wave of a solve, and the flight
function liveSky(live, ctx) {
  const t = ctx.time, n = starCells.length / 2, P = live.period, lit = ctx.dark ? 0.45 : 0.35;
  if (!n) return;
  const star = (i, glow) => plot(live, ctx, starCells[2 * i], starCells[2 * i + 1], '*', 0.5 + 0.4 * glow, glow > 0.3 ? BRASS : BLUE, 0.75 + 0.25 * glow, lit * glow * 1.6);
  if (waveAge < WAVE_LIFE || ctx.solved > 0.5) {
    const front = waveAge < WAVE_LIFE ? (waveAge / WAVE_LIFE) * 1.3 * ctx.width : 1e9;
    for (let i = 0; i < n; i++) {
      const d = (front - skyStrip.x(starCells[2 * i])) / (ctx.width * 0.16);
      if (d > 0) star(i, Math.max(d < 1 ? Math.sin(Math.PI * d) : 0, 0.3 * ctx.solved + 0.12 * Math.sin(t * 0.5 + i)));
    }
  }
  if (!ctx.still) for (let k = 0; k < 4; k++) star((Math.floor(t * 1.5) - k + 4 * n) % n, 1 - k / 4);
  if (wakeAt >= 0 && wakeAge < WAKE_LIFE) star(wakeAt, Math.sin((Math.PI * wakeAge) / WAKE_LIFE));
  if (rollAge < ROLL_LIFE) for (let i = 0; i < n; i++) if (Math.round((starCells[2 * i + 1] - starCells[1]) / RANK) === rollRank) { const d = rollAge / ROLL_LIFE * 1.2 - starCells[2 * i] / P; if (d > 0 && d < 0.2) star(i, Math.sin((Math.PI * d) / 0.2)); }
  if (ctx.still || flightAge >= FLIGHT_SPAN) return;
  const head = Math.round(-10 + (flightAge / FLIGHT_SPAN) * (P * 0.75)) + skyStrip.col(0), row = ctx.top + 3 + Math.round(0.3 * ctx.bottom);
  for (const [dc, dr] of FORMATION) AIRCRAFT.forEach((art, j) => { for (let q = 0; q < art.length; q++) if (art[q] !== ' ') plot(live, ctx, head + dc + q, row + dr + j - 1, art[q], 0.8, art[q] === '>' ? ROSE : BRASS, 0.9, art[q] === '+' ? 0.3 : 0); });
}

function liveFar(live, ctx) {
  for (let k = 0; k < farPanes.length; k += 2) if (ctx.solved < 0.5 && Math.sin(ctx.time * 0.04 + cellRand(farPanes[k] * 31 + farPanes[k + 1], 71) * 6.28) < -0.2) plot(live, ctx, farPanes[k], farPanes[k + 1], '·', 0.3, BLUE, 0.4);
}

function liveSlopes(live, ctx) {
  for (let k = 0; k < flames.length; k += 2) {
    plot(live, ctx, flames[k], flames[k + 1], '▲', 0.85, ROSE, 1, flame(ctx, k));
    plot(live, ctx, flames[k], flames[k + 1] - 1, !ctx.still && Math.sin(ctx.time * 2.2 + k) > 0 ? '*' : '^', 0.7, BRASS, 0.95, 0.7 * flame(ctx, k));
  }
}

function liveAvenue(live, ctx) {
  const list = flags[0];
  for (let k = 0; k < list.length; k += 4) fly(live, ctx, list[k], list[k + 1], list[k + 2], list[k + 3], k);
  for (let k = 0; k < lamps.length; k += 2) plot(live, ctx, lamps[k], lamps[k + 1], '●', 0.85, BRASS, 1, flame(ctx, k + 5));
}

function livePark(live, ctx) {
  const list = flags[1];
  for (let k = 0; k < list.length; k += 4) fly(live, ctx, list[k], list[k + 1], list[k + 2], list[k + 3], k + 2);
}

function liveField(live, ctx) {
  for (let k = 0; k < candles.length; k += 2) plot(live, ctx, candles[k], candles[k + 1], !ctx.still && Math.sin(ctx.time * 2.6 + k) > 0.3 ? '^' : '▲', 0.85, BRASS, 1, flame(ctx, k + 9));
}

/**
 * The scene of Veterans Day.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'veterans-day',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'far', depth: 0.12, period: PERIOD.far, paint: paintFar, live: liveFar },
    { id: 'slopes', depth: 0.34, period: PERIOD.slopes, paint: paintSlopes, live: liveSlopes },
    { id: 'avenue', depth: 0.6, period: PERIOD.avenue, paint: paintAvenue, live: liveAvenue },
    { id: 'park', depth: 0.82, period: PERIOD.park, paint: paintPark, live: livePark },
    { id: 'field', depth: 1, period: PERIOD.field, paint: paintField, live: liveField },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type' && skyStrip && starCells.length) {
      const c = skyStrip.col(Number.isFinite(d.x) ? d.x : ctx.width / 2), rank = ranks >> 1;
      let best = -1;
      for (let i = 0; i < starCells.length / 2; i++) if (Math.round((starCells[2 * i + 1] - starCells[1]) / RANK) === rank && (best < 0 || Math.abs(starCells[2 * i] - c) < Math.abs(starCells[2 * best] - c))) best = i;
      wakeAt = best; wakeAge = 0;
    } else if (kind === 'word') { rollAge = 0; rollRank = (++rolls * 3) % Math.max(1, ranks); }
    else if (kind === 'check' || kind === 'reveal') gustAge = 0;
    else if (kind === 'solve') {
      waveAge = 0; gustAge = 0;
      for (let i = 0; i < 150; i++) { const k = ++seq; ctx.emit({ x: ctx.width * cellRand(k, 1), y: -ctx.band * 2 * cellRand(k, 2), vy: 34 + 40 * cellRand(k, 3), ph: cellRand(k, 4) * 6.28, age: 0, span: 4 + 2 * cellRand(k, 5), hue: [ROSE, BLUE, BRASS][k % 3] }); }
    }
  },

  busy: () => wakeAge < WAKE_LIFE || rollAge < ROLL_LIFE || gustAge < GUST_LIFE || waveAge < WAVE_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt;
    wakeAge += dt; rollAge += dt; gustAge += dt; waveAge += dt; flightAge += dt;
    if (!ctx.still && flightAge > FLIGHT_SPAN && ctx.time >= flightAt) { flightAge = 0; flightAt = ctx.time + FLIGHT_EVERY * (0.8 + 0.5 * cellRand(++flights, 9)); }
  },

  particles: {
    max: MAX_PETALS,
    rate: 2.5,
    // a poppy petal that drifts down the page
    spawn(ctx) {
      const n = ++spawned, first = n <= MAX_PETALS;
      return { x: cellRand(n, 1) * ctx.width, y: first ? cellRand(n, 2) * ctx.height : -6, vy: 9 + 9 * cellRand(n, 3), ph: cellRand(n, 4) * 6.28, age: 0, span: 90, hue: ROSE };
    },
    step(p, dt, ctx) {
      p.age += dt; p.y += p.vy * dt; p.x += Math.sin(p.age * 0.9 + p.ph) * 9 * dt;
      return p.age < p.span && p.y < ctx.height + 8;
    },
    sprite: (p, ctx) => [Math.sin(p.age * 1.3 + p.ph) > 0 ? 'o' : '°', 0.6 * clamp(p.span - p.age, 0, 1), 0.85, p.vy > 20 && ctx.dark ? 0.2 : 0, p.hue],
  },
};
