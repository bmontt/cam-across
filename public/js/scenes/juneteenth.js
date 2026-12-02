// ── juneteenth ── a celebration ground on the plain at sunrise, seen from the side in six layers ─
// One morning from the sky down to the sunflowers at the fence. The sky is the dawn: a copper glow along
// the horizon, thin gold clouds, and high in it a large five-point star in gold with a white-hot core
// inside a burst of red rays that slowly breathe, the star and the nova of the day's flag. Far back lies a
// low town: small houses with lit windows, a church with a steeple, a water tower and clumps of trees. In
// front of it roll the cane fields: long rows of green cane with furrows between them, a red barn, a wind
// pump whose wheel turns, and scarecrows. Nearer is the fairground: a large bandstand under a red roof, a
// broad stall with a striped awning, smaller stalls, a smoker with its smoke, and strings of pennants
// between tall poles that carry lanterns. Then the green: live oaks with broad crowns, each its own outline,
// with lanterns hung in them, a great oak at the edge of the page, families of people in coats and long
// dresses, and a tall pole that rises more than a third of the page with a gold star on top and
// streamers of pennants in all four accents. Along the bottom stand sunflowers and red paintbrush in long
// grass behind a rail fence with a string of lanterns. Every layer is a solid body down to where the next
// one covers it and drifts sideways at its own speed, the far ones slowest, wrapping. Fireflies drift over
// the page, and now and then a hot-air balloon crosses the sky. A typed letter makes the lanterns near its
// column flare and sends up a few fireflies, a finished entry makes every ray reach further and every
// lantern glow, Check and Reveal make the lanterns flicker, and a solve opens the burst: beams in every
// accent sweep round the star over the whole sky while a band of light crosses the page and fireflies
// rise everywhere; the rays stay long and the lanterns bright afterwards. Reduced motion shows the
// ground without drift.
import { cellRand } from '../ascii.js';
import { clamp, smooth, plot, xOf, yOf, colAt, baseRow, unit, wrapNoise, ridge, ground, skyline, haze, scatter, sprite } from './kit.js';

const RED = 0.2, GREEN = 0.5, GOLD = 0.7, COPPER = 0.9; // the accents of the day
const ACCENTS = [RED, GOLD, GREEN, COPPER];
const RAYS = 26, INNER = 0.45, TAU = Math.PI * 2; // the rays of the burst, and the star's inner radius as a share of the outer
const FLARE_LIFE = 1.2, PULSE_LIFE = 1.5, FLICKER_LIFE = 1.2, SWEEP_LIFE = 3.2, BALLOON_LIFE = 70, EVENT_EVERY = 60; // seconds
const MAX_FLIES = 80;
const PERIOD = { town: 560, cane: 500, fair: 460, green: 420, fence: 380 }; // the least width of each strip in cells
const CHURCH = ['   +     ', '   |     ', '  /^\\    ', ' /_o_\\___', ' | ^ |//\\', ' | O |__|', '_|_█_|_■|'];
const TANK = [' _____ ', '(_____)', ' \\___/ ', '  |X|  ', '  |X|  ', '  |X|  ', ' _|_|_ '];
const BARN = ['    ______    ', '   /▓▓▓▓▓▓\\   ', '  /▓▓▓▓▓▓▓▓\\  ', ' /▓▓▓▓▓▓▓▓▓▓\\ ', ' |▒▒▒▒▒▒▒▒▒▒| ', ' |▒▒▒|XX|▒▒▒| ', ' |▒▒▒|XX|▒▒▒| '];
const SCARECROW = [' ▲ ', '-o-', ' | '];
const SMOKER = [' _____  |', '(▓▓▓▓▓)=|', ' /   \\   '];
const FOLK = [ // each stands on its last row
  [' ● ', '/█\\', ' █ ', '/ \\'],
  [' ● ', '\\█/', ' █ ', '/ \\'],
  [' ●  ', '/▓\\ ', '/▓▓\\', ' || '],
  ['●', '█', '^'],
];
const PEOPLE = [ // taller people for the near green: a man, a woman in a long dress, two children holding hands, a man with a hat
  [' ● ', '/▓\\', '/▓\\', ' ▓ ', '/ \\', '| |'],
  [' ● ', '/█\\', '/▓▓\\', '▓▓▓▓', ' || '],
  ['●  ●', '█\\/█', '█  █', '^  ^'],
  ['_●_', '/▓\\', ' ▓ ', '/ \\', '| |'],
];
const TOPSTAR = ['   ◆   ', '  ◆◆◆  ', '◆◆◆◆◆◆◆', ' ◆◆◆◆◆ ', ' ◆◆ ◆◆ ', ' ◆   ◆ '];
const TABLE = ['=======', ' /   \\ '];
const SUNFLOWER = [' *** ', '*(●)*', ' *** '];
const BALLOON = [' .----. ', '(▓▒▓▒▓▒)', '(▒▓▒▓▒▓)', '(▓▒▓▒▓▒)', ' \\▒▓▒▓/ ', '  \\  /  ', '  [■■]  '];

let seq = 0, spawned = 0, flareAge = 9, flareX = 0, pulseAge = 9, flickerAge = 9, sweepAge = 9, balloonAge = 99, balloonAt = 34, balloonCount = 0;
let sky = null, star = { c: 0, r: 0, R: 4 }, pump = null, vent = null;
const lamps = [[], [], []]; // the lanterns of the fairground, the green and the fence: column, row, accent

// whether the page has no margins (a phone): the far layers then stand low in the band, under the sky, and rise less
const narrow = (ctx) => Math.max(ctx.margins.left.c1 - ctx.margins.left.c0, ctx.margins.right.c1 - ctx.margins.right.c0) < 5;
// the row where a far layer stands, and how much of its height it keeps
const stand = (ctx, depth) => (narrow(ctx) ? ctx.bottom + 3 + Math.round(10 * depth) : baseRow(ctx, depth));
const rise = (ctx) => (narrow(ctx) ? 0.3 : 1);
// a column in the visible part of a side margin, `f` of the way across it (0 at the content, 1 at the page edge), so that a landmark stands in view; `fallback` when the page has no margin. The right margin starts at the board's edge, so the visible part is taken to be as wide as the left one
const lane = (ctx, side, f, fallback) => {
  const { left, right } = ctx.margins, w = left.c1 - left.c0;
  return w < 6 ? fallback : side === 'left' ? Math.round(left.c0 + w * f) : Math.round(right.c1 - w * (1 - f));
};

// the radius of the star's outline in the direction (dx, dy): five points, the first one up
function starRadius(dx, dy, R) {
  const turn = (((Math.atan2(dy, dx) + Math.PI / 2) % TAU) + TAU) % TAU, k = Math.floor(turn / (TAU / 10));
  const a0 = -Math.PI / 2 + (k * TAU) / 10, a1 = a0 + TAU / 10, r0 = k % 2 ? R * INNER : R, r1 = k % 2 ? R : R * INNER;
  const px = r0 * Math.cos(a0), py = r0 * Math.sin(a0), sx = r1 * Math.cos(a1) - px, sy = r1 * Math.sin(a1) - py;
  const d = Math.hypot(dx, dy) || 1;
  return (px * sy - py * sx) / ((dx / d) * sy - (dy / d) * sx);
}

function paintSky(strip, ctx) {
  const horizon = stand(ctx, 0.12), u = unit(ctx), P = strip.period, free = ctx.free[0], tight = narrow(ctx) && free;
  sky = strip;
  star = { c: Math.round(free ? (free.c0 + free.c1) / 2 : ctx.cols / 2), r: tight ? (free.r0 + free.r1) >> 1 : ctx.top + Math.round(5 * u) + 2, R: Math.round(4.5 * u) + 1 };
  for (let r = ctx.top; r < horizon + 4; r++) {
    const e = (r - ctx.top) / (horizon + 4 - ctx.top);
    for (let c = 0; c < P; c++) {
      const i = r * P + c;
      if (cellRand(i, 3) < 0.04 + 0.42 * e * e * e) { strip.amp[i] = 0.06 + 0.16 * e * e; strip.hue[i] = cellRand(i, 4) < e ? COPPER : RED; strip.tint[i] = 0.5 + 0.3 * e; }
    }
  }
  haze(strip, ctx, { r0: ctx.top + 2, r1: Math.max(ctx.top + 7, horizon - 8), density: 0.3, seed: 5, ink: 0.36, hue: GOLD, tint: 0.5, run: [12, 40] });
  for (let r = star.r - star.R; r <= star.r + star.R; r++) {
    for (let c = star.c - star.R; c <= star.c + star.R; c++) {
      const dx = c - star.c, dy = r - star.r, d = Math.hypot(dx, dy);
      if (d <= starRadius(dx, dy, star.R) + 0.3) plot(strip, ctx, c, r, d < star.R * 0.3 ? '█' : '◆', 0.9, GOLD, 1, d < star.R * 0.3 ? 0.9 : ctx.dark ? 0.3 : 0.4);
    }
  }
}

// the burst round the star: red rays that breathe, reach further after a finished entry and stay long once the puzzle is solved
function liveSky(live, ctx) {
  const t = ctx.time, u = unit(ctx), pulse = pulseAge < PULSE_LIFE ? Math.sin((Math.PI * pulseAge) / PULSE_LIFE) : 0;
  for (let k = 0; k < RAYS; k++) {
    const a = (TAU * k) / RAYS, long = k % 2 === 0, len = ((long ? 16 : 9) * (0.8 + (ctx.still ? 0 : 0.2 * Math.sin(t * 0.4 + k * 1.9))) + 9 * pulse + 7 * ctx.solved) * u;
    for (let q = star.R + 2; q < star.R + 2 + len; q += long ? 1 : 2) {
      const tip = q >= star.R + len;
      plot(live, ctx, star.c + Math.round(q * Math.cos(a)), star.r + Math.round(q * Math.sin(a)), tip ? '+' : q % 3 ? '·' : '∘', 0.65 - 0.25 * ((q - star.R) / (len + 2)), k % 4 === 1 ? GOLD : RED, 0.9, tip ? 0.3 + 0.4 * pulse : 0.1 * pulse);
    }
  }
}

// a tree with a broad crown: a trunk and the outline of a few overlapping lumps from its seed, so that no two are alike; `spread` sets how wide it grows
function oak(strip, ctx, c, base, h, seed, o) {
  const crown = Math.max(2, Math.round(h * 0.62)), top = base - h, lumps = h < 8 ? 1 : 3 + Math.floor(cellRand(seed, 1) * 3), wide = h * o.spread * (0.85 + 0.3 * cellRand(seed, 2)), girth = h > 26 ? 1 : 0;
  for (let r = top + crown - 2; r <= base; r++) {
    strip.fill(c - girth, r, c + girth, r, o.solid, GREEN);
    for (let q = c - girth; q <= c + girth; q++) plot(strip, ctx, q, r, q === c && girth ? ':' : '|', o.ink, COPPER, 0.8);
  }
  let low = top;
  for (let k = 0; k < crown; k++) {
    const y = (k + 0.5) / crown, r = top + k;
    let x0 = -wide * 0.62 * Math.sqrt(1 - (2 * y - 1) ** 2), x1 = -x0;
    for (let b = 1; b < lumps; b++) {
      const id = seed * 7 + b, d = (y - 0.3 - 0.5 * cellRand(id, 3)) / (0.2 + 0.2 * cellRand(id, 4));
      if (Math.abs(d) >= 1) continue;
      const mid = (cellRand(id, 5) - 0.5) * wide * 1.4, half = wide * (0.4 + 0.3 * cellRand(id, 6)) * Math.sqrt(1 - d * d);
      x0 = Math.min(x0, mid - half); x1 = Math.max(x1, mid + half);
    }
    const a = c + Math.round(x0), z = c + Math.round(x1);
    strip.fill(a, r, z, r, o.solid, GREEN);
    for (let q = a; q <= z; q++) {
      const rnd = cellRand(q * 57 + r, seed + 5);
      if (h < 7) plot(strip, ctx, q, r, rnd < 0.5 ? '▒' : '░', o.ink, GREEN, 0.8);
      else if (q === a || q === z) plot(strip, ctx, q, r, k === 0 ? '_' : q === a ? '(' : ')', o.ink, GREEN, 0.85);
      else if (rnd < 0.66) plot(strip, ctx, q, r, k === 0 ? '_' : '░▒&%'[Math.floor(cellRand(q + r * 31, seed + 6) * 4)], o.ink * 0.8, cellRand(q >> 2, seed + (r >> 1)) < 0.22 ? o.shade : GREEN, 0.75);
    }
    low = r;
  }
  return { low, wide: Math.round(wide * 0.6) };
}

// a lantern at a cell, lit: it goes to the list of its layer so that it can glow, flare and flicker
function lantern(strip, ctx, list, c, r, n) {
  list.push(strip.wrap(c), r, ACCENTS[n & 3]);
  plot(strip, ctx, c, r, '●', 0.8, ACCENTS[n & 3], 1, ctx.dark ? 0.25 : 0.15);
}

function paintTown(strip, ctx) {
  const u = unit(ctx), base = stand(ctx, 0.12), P = strip.period;
  const crest = ground(strip, ctx, { row: base, bumps: 4 * u * rise(ctx), size: 60, seed: 11, ink: 0.55, hue: COPPER, tint: 0.8, solid: 0.32, fade: 30, texture: 0.4, glyphs: ':.·' });
  skyline(strip, ctx, { base: crest, seed: 13, width: [4, 9], height: [2, Math.round(4 * u) + 1], gap: [2, 16], roofs: ['pitched', 'pitched', 'flat'], ink: 0.58, hue: COPPER, tint: 0.85, solid: 0.38, window: { hue: GOLD, lit: 0.5, hot: 0.15, pitch: 2 } });
  scatter(strip, 15, 5, 26, (c, n, rnd) => oak(strip, ctx, c, crest[c] + 1, 3 + Math.round(rnd * 3 * u), n + 700, { ink: 0.55, solid: 0.34, shade: GOLD, spread: 0.5 }));
  for (const [f, art] of [[0.27, CHURCH], [0.66, TANK]]) {
    const c = Math.round(P * f);
    sprite(strip, ctx, c, Math.max(crest[c], crest[c + art[0].length - 1]) - art.length + 2, art, { ink: 0.6, hue: RED, tint: 0.75, solid: 0.42 });
  }
  haze(strip, ctx, { r0: base - 2, r1: base + 4, density: 0.4, seed: 17, ink: 0.35, hue: GOLD, run: [8, 26] });
}

// a wind pump: a lattice tower with a vane; its wheel is drawn while it turns
function windpump(strip, ctx, c, base, h) {
  for (let k = 0; k < h; k++) {
    const half = Math.round((2.5 * k) / h), r = base - h + k;
    plot(strip, ctx, c - half - 1, r, '/', 0.55, COPPER, 0.8); plot(strip, ctx, c + half + 1, r, '\\', 0.55, COPPER, 0.8);
    if (k % 3 === 2) for (let q = c - half; q <= c + half; q++) plot(strip, ctx, q, r, q === c ? 'X' : '-', 0.45, COPPER, 0.7);
  }
  for (let q = 1; q <= 4; q++) plot(strip, ctx, c + q, base - h - 1, q === 4 ? '>' : '=', 0.55, RED, 0.8);
  pump = { c, r: base - h - 1 };
}

function paintCane(strip, ctx) {
  const u = unit(ctx), base = stand(ctx, 0.3), P = strip.period, step = Math.max(3, Math.round(4 * u));
  const crest = ridge(strip, ctx, { base, height: 18 * u * rise(ctx), size: 54, seed: 21, ink: 0.55, hue: GREEN, tint: 0.8, solid: 0.38, fade: 30, texture: 0.14, glyphs: '.,' });
  for (let k = 0; k < 10; k++) { // rows of cane with a furrow under each, in fields that end at seeded lanes
    for (let c = 0; c < P; c++) {
      if (wrapNoise(c + k * 3, P, 22, 26) > 0.8) continue;
      const r = crest[c] + 1 + k * step + Math.round(1.5 * wrapNoise(c, P, 23 + k, 24)), tall = 1 + (cellRand(c * 3 + k, 24) < 0.5 ? 1 : 0), gold = wrapNoise(c, P, 25 + k, 34) > 0.66;
      for (let j = 0; j <= tall; j++) plot(strip, ctx, c, r + j, j === 0 ? '\'"/\\'[Math.floor(cellRand(c + k * 71, 26) * 4)] : '|', 0.5, gold ? GOLD : GREEN, 0.8);
      plot(strip, ctx, c, r + tall + 1, '_', 0.4, COPPER, 0.6);
    }
  }
  const barn = Math.round(P * 0.42), mill = Math.round(P * 0.8);
  sprite(strip, ctx, barn, Math.max(crest[barn], crest[barn + 13]) - BARN.length + 2, BARN, { ink: 0.65, hue: RED, tint: 0.9, solid: 0.46 });
  windpump(strip, ctx, mill, crest[mill] + 1, Math.round(10 * u) + 4);
  scatter(strip, 27, 26, 70, (c, n, rnd) => sprite(strip, ctx, c, crest[c] + Math.round(rnd * 14 * u), SCARECROW, { ink: 0.6, hue: COPPER, tint: 0.8, solid: 0.36 }));
}

// the wheel of the wind pump: its blades step round
function liveCane(live, ctx) {
  if (!pump) return;
  const turn = ctx.still ? 0 : Math.floor(ctx.time * 3) % 2;
  for (let k = 0; k < 8; k++) {
    const a = (TAU * (k + 0.5 * turn)) / 8;
    for (let q = 1; q <= 3; q++) plot(live, ctx, pump.c + Math.round(q * Math.cos(a)), pump.r + Math.round(q * Math.sin(a)), q === 3 ? '*' : '·', 0.6, q === 3 ? GOLD : COPPER, 0.85);
  }
  plot(live, ctx, pump.c, pump.r, 'o', 0.7, RED, 0.9);
}

// the bandstand: a red roof with a gold finial on posts over a stage, with a lantern under the eaves at each post
function bandstand(strip, ctx, c, base, w, h) {
  const mid = c + (w >> 1), roof = Math.round(h * 0.45), top = base - h;
  for (let k = 0; k < roof; k++) {
    const half = Math.round(((w / 2 + 2) * (k + 1)) / roof), r = top + k;
    strip.fill(mid - half, r, mid + half, r, 0.48, RED);
    for (let q = mid - half; q <= mid + half; q++) plot(strip, ctx, q, r, q === mid - half ? '/' : q === mid + half ? '\\' : k === roof - 1 ? '=' : (q + k) % 2 ? '▓' : '▒', 0.6, RED, 0.9);
  }
  plot(strip, ctx, mid, top - 1, '◆', 0.8, GOLD, 1, 0.2); plot(strip, ctx, mid, top - 2, '|', 0.6, GOLD, 0.9);
  strip.fill(c, base - 2, c + w, base, 0.46, COPPER);
  for (let q = c; q <= c + w; q++) { plot(strip, ctx, q, base - 2, '=', 0.6, COPPER, 0.85); plot(strip, ctx, q, base - 1, '▒', 0.5, COPPER, 0.7); plot(strip, ctx, q, base - 3, q % 2 ? '#' : '+', 0.4, GOLD, 0.7); }
  const gap = Math.max(4, Math.round(w / 5));
  for (let q = c + 1, n = 0; q <= c + w - 1; q += gap, n++) {
    for (let r = top + roof; r < base - 2; r++) plot(strip, ctx, q, r, '|', 0.6, COPPER, 0.85);
    lantern(strip, ctx, lamps[0], q + 1, top + roof, n);
  }
}

// a stall: a striped awning in two accents on posts over a counter, with a lantern
function stall(strip, ctx, c, base, w, n) {
  const a = ACCENTS[n & 3], b = ACCENTS[(n + 1) & 3], top = base - (w > 16 ? 11 : 7);
  for (let q = -1; q <= w + 1; q++) {
    const hue = ((q + 8) >> 1) % 2 ? a : b;
    strip.fill(c + q, top, c + q, top + 1, 0.46, hue);
    plot(strip, ctx, c + q, top, '▓', 0.75, hue, 0.95); plot(strip, ctx, c + q, top + 1, (q + 8) % 2 ? '▼' : '▒', 0.7, hue, 0.95);
  }
  for (let r = top + 2; r <= base; r++) { plot(strip, ctx, c, r, '|', 0.6, COPPER, 0.85); plot(strip, ctx, c + w, r, '|', 0.6, COPPER, 0.85); }
  strip.fill(c + 1, base - 2, c + w - 1, base, 0.42, COPPER);
  for (let q = c + 1; q < c + w; q++) { plot(strip, ctx, q, base - 2, '=', 0.6, COPPER, 0.85); if (q % 3 === 0) plot(strip, ctx, q, base - 3, 'oO0'[(q + n) % 3], 0.6, ACCENTS[(q + n) & 3], 0.9); }
  lantern(strip, ctx, lamps[0], c + (w >> 1), top + 2, n + 2);
}

function paintFair(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.55), P = strip.period;
  lamps[0] = [];
  const crest = ground(strip, ctx, { row: base, bumps: 5 * u, size: 56, seed: 31, ink: 0.6, hue: COPPER, tint: 0.75, solid: 0.42, fade: 32, texture: 0.4, glyphs: '.,·:\'' });
  scatter(strip, 32, 8, 26, (c, n, rnd) => { // wildflowers on the slope under the fair
    const r = crest[c] + 5 + Math.round(rnd * 28 * u), w = 2 + (n % 5);
    for (let q = 0; q <= w; q++) { plot(strip, ctx, c + q, r - (q % 2), '*', 0.6, ACCENTS[(n + (q >> 1)) % 3], 0.95, 0.05); plot(strip, ctx, c + q, r + 1 - (q % 2), '|', 0.5, GREEN, 0.8); }
  });
  scatter(strip, 36, 10, 34, (c, n, rnd) => { // picnic tables and small figures on the slope
    const r = crest[c] + 7 + Math.round(rnd * 26 * u);
    if (n % 3 === 0) sprite(strip, ctx, c, r, TABLE, { ink: 0.6, hue: COPPER, tint: 0.85, solid: 0.26 });
    for (let k = 0; k < 1 + (n % 3); k++) {
      const x = c + (n % 3 === 0 ? 8 : 0) + k * 2;
      plot(strip, ctx, x, r - 1, 'o', 0.7, COPPER, 0.6); strip.fill(x, r, x, r + 1, 0.3, ACCENTS[(n + k) % 3]); plot(strip, ctx, x, r, '█', 0.7, ACCENTS[(n + k) % 3], 0.9); plot(strip, ctx, x, r + 1, '^', 0.6, ACCENTS[(n + k) % 3], 0.9);
    }
  });
  const stand = lane(ctx, 'left', 0.2, Math.round(P * 0.24)), grill = Math.round(P * 0.58), shop = lane(ctx, 'right', 0.12, Math.round(P * 0.8)), pole = Math.round(18 * u) + 5, wide = Math.round(30 * u) + 8;
  for (let c = 4, n = 0; c < P - 8; c += 24 + Math.round(8 * cellRand(n, 33)), n++) { // poles with a lantern, and a string of pennants to the next one
    const next = 24 + Math.round(8 * cellRand(n, 33)), b = crest[c];
    for (let r = b - pole + 1; r < b; r++) plot(strip, ctx, c, r, '|', 0.6, COPPER, 0.85);
    lantern(strip, ctx, lamps[0], c, b - pole, n);
    for (let q = 1; q < next; q++) {
      const r = b - pole + 1 + Math.round(3.5 * Math.sin((Math.PI * q) / next));
      plot(strip, ctx, c + q, r, '-', 0.45, COPPER, 0.6);
      if (q % 2 === 0) plot(strip, ctx, c + q, r + 1, '▼', 0.7, ACCENTS[(q >> 1) & 3], 0.95);
    }
  }
  scatter(strip, 35, 24, 46, (c, n, rnd) => {
    if (c > stand - 18 && c < stand + wide + 6 || Math.abs(c - grill) < 16 || Math.abs(c - shop - 10) < 22) return;
    stall(strip, ctx, c, crest[c] + 1, Math.round((9 + 6 * rnd) * Math.max(0.8, u)), n);
  });
  bandstand(strip, ctx, stand, crest[stand] + 2, wide, Math.round(20 * u) + 6);
  stall(strip, ctx, shop, crest[shop] + 3, Math.round(18 * u) + 8, 1);
  sprite(strip, ctx, grill, crest[grill] - 1, SMOKER, { ink: 0.6, hue: COPPER, tint: 0.5, solid: 0.26 });
  vent = { c: grill + 8, r: crest[grill] - 2 };
}

// the glow of the lanterns of one layer: they breathe, flare near a typed column, glow after a finished entry, flicker for Check and Reveal and stay bright once the puzzle is solved
function glow(live, ctx, list) {
  const t = ctx.time, pulse = pulseAge < PULSE_LIFE ? Math.sin((Math.PI * pulseAge) / PULSE_LIFE) : 0, flick = flickerAge < FLICKER_LIFE, at = flareAge < FLARE_LIFE ? live.col(flareX) : -1, P = live.period;
  for (let k = 0; k < list.length; k += 3) {
    const near = at < 0 ? 0 : clamp(1 - Math.abs(((list[k] - at + P * 1.5) % P) - P / 2) / 14, 0, 1) * (1 - flareAge / FLARE_LIFE);
    if (flick && Math.sin(t * 31 + k * 2.3) < -0.2) { plot(live, ctx, list[k], list[k + 1], '○', 0.6, list[k + 2], 0.8); continue; }
    plot(live, ctx, list[k], list[k + 1], '●', 0.85, list[k + 2], 1, (ctx.dark ? 0.2 : 0.12) * (0.7 + (ctx.still ? 0 : 0.3 * Math.sin(t * 0.9 + k))) + 0.5 * pulse + 0.6 * near + 0.3 * ctx.solved);
  }
}

// the lanterns of the fair, and the smoke of the smoker
function liveFair(live, ctx) {
  glow(live, ctx, lamps[0]);
  if (!vent || ctx.still) return;
  for (let j = 0; j < 8; j++) plot(live, ctx, vent.c + Math.round(Math.sin(ctx.time * 0.5 + j * 0.8) * j * 0.4 + j * 0.6), vent.r - j, j < 3 ? '°' : j < 5 ? '∘' : '·', 0.5 - j * 0.05, GOLD, 0.2);
}

// the tall pole of the green: a gold star on top and four streamers of pennants down to the ground
function starPole(strip, ctx, c, base, h) {
  const top = base - h;
  for (let r = top + 5; r <= base; r++) plot(strip, ctx, c, r, '|', 0.75, COPPER, 0.8);
  sprite(strip, ctx, c - 3, top, TOPSTAR, { ink: 0.9, hue: GOLD, tint: 1, hot: ctx.dark ? 0.3 : 0.2, solid: 0.5 });
  [-0.5, -0.24, 0.24, 0.5].forEach((lean, s) => {
    for (let q = 0; q < h - 7; q++) {
      const x = c + Math.round(lean * h * (q / (h - 7)) ** 0.8), r = top + 6 + q;
      plot(strip, ctx, x, r, q % 3 === 1 ? '▼' : lean < 0 ? '/' : '\\', q % 3 === 1 ? 0.8 : 0.5, ACCENTS[s], 0.95);
    }
  });
}

function paintGreen(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.8), P = strip.period;
  lamps[1] = [];
  const crest = ridge(strip, ctx, { base, height: 6 * u, size: 46, seed: 41, ink: 0.62, hue: GREEN, tint: 0.75, solid: 0.5, fade: 34, texture: 0.5, floor: 0.5, glyphs: ',.;"\'' });
  const mast = lane(ctx, 'left', 0.7, Math.round(P * 0.33)), great = lane(ctx, 'right', 0.82, Math.round(P * 0.7));
  scatter(strip, 45, 44, 92, (c, n, rnd) => {
    if (Math.abs(c - mast) < 30 * u + 6 || Math.abs(c - great) < 34 * u + 6) return;
    const tree = oak(strip, ctx, c, crest[c] + 1, Math.round((18 + 16 * rnd) * u) + 3, n + 3, { ink: 0.65, solid: 0.5, shade: n % 2 ? GOLD : COPPER, spread: 0.62 });
    for (let j = -1; j <= 1; j++) { // lanterns hung under the crown
      const x = c + Math.round(j * tree.wide * 0.7) + (j ? 0 : 3), drop = 2 + ((n + j + 3) % 3);
      for (let k = 1; k < drop; k++) plot(strip, ctx, x, tree.low + k, '|', 0.5, COPPER, 0.7);
      lantern(strip, ctx, lamps[1], x, tree.low + drop, n + j + 1);
    }
  });
  starPole(strip, ctx, mast, crest[mast] + 3, Math.round(50 * u));
  const grand = oak(strip, ctx, great, crest[great] + 1, Math.round(50 * u), 99, { ink: 0.7, solid: 0.52, shade: GOLD, spread: 0.7 });
  for (let j = -2; j <= 2; j++) { // lanterns hung under the great crown
    const x = great + Math.round(j * grand.wide * 0.5), drop = 3 + ((j + 4) % 3);
    for (let k = 1; k < drop; k++) plot(strip, ctx, x, grand.low + k, '|', 0.55, COPPER, 0.75);
    lantern(strip, ctx, lamps[1], x, grand.low + drop, j + 3);
  }
  scatter(strip, 47, 9, 30, (c, n, rnd) => { // families on the grass: a few figures side by side
    const r = crest[c] + 6 + Math.round(rnd * 20 * u), count = 1 + (n % 4);
    for (let k = 0, x = c; k < count; k++) {
      const art = u > 0.8 ? PEOPLE[(n + k * 3) % 4] : FOLK[(n + k * 3) % 4];
      sprite(strip, ctx, x, r - art.length + 1, art, { ink: 0.8, hue: ACCENTS[(n + k) % 3], tint: 0.95, solid: 0.5 });
      plot(strip, ctx, x + (art[0].length >> 1), r - art.length + 1, '●', 0.85, COPPER, 0.6);
      x += art[0].length + 1;
    }
  });
}

function liveGreen(live, ctx) { glow(live, ctx, lamps[1]); }

function paintFence(strip, ctx) {
  const u = unit(ctx), P = strip.period;
  lamps[2] = [];
  const turf = ground(strip, ctx, { row: ctx.ground, bumps: 2.2, size: 20, seed: 61, ink: 0.65, hue: GREEN, tint: 0.75, solid: 0.55, fade: 12, texture: 0.8, floor: 0.6, glyphs: ',;"\'|.' });
  scatter(strip, 65, 130, 200, (c, n, rnd) => oak(strip, ctx, c, ctx.ground + 1, Math.round((42 + 14 * rnd) * u), n + 61, { ink: 0.68, solid: 0.5, shade: GOLD, spread: 0.6 }));
  for (let c = 5, n = 0; c < P; c += 12, n++) { // the rail fence, with a lantern on every other post
    for (let k = 1; k <= 5; k++) { strip.fill(c, turf[c] - k, c, turf[c] - k, 0.5, COPPER); plot(strip, ctx, c, turf[c] - k, k === 5 ? '^' : '|', 0.7, COPPER, 0.85); }
    for (let q = 1; q < 12; q++) { plot(strip, ctx, c + q, turf[c] - 2, '=', 0.55, COPPER, 0.7); plot(strip, ctx, c + q, turf[c] - 4, '-', 0.5, COPPER, 0.7); }
    if (n % 2 === 0) lantern(strip, ctx, lamps[2], c, turf[c] - 6, n >> 1);
  }
  for (let c = 0; c < P; c++) { // long grass
    const h = 1 + Math.floor(3.5 * wrapNoise(c, P, 62, 5) * cellRand(c, 63) + cellRand(c, 64));
    for (let k = 0; k < h; k++) plot(strip, ctx, c, turf[c] + 1 - k, k === h - 1 ? '/|\\'[c % 3] : '|', 0.6, GREEN, k % 2 ? 0.85 : 0.6);
  }
  scatter(strip, 67, 4, 13, (c, n, rnd) => {
    const foot = turf[c] + 3 + (n % 3);
    if (n % 3 === 1) { // red paintbrush: a short spike
      const h = 3 + Math.round(rnd * 3);
      for (let k = 0; k < h; k++) plot(strip, ctx, c, foot - k, k === h - 1 ? '▲' : k >= h - 3 ? '▓' : '|', 0.75, k >= h - 3 ? RED : GREEN, 0.95);
      return;
    }
    const h = 7 + Math.round(rnd * 7 * Math.max(0.8, u)); // a sunflower: a stem with leaves and a broad head
    for (let r = foot - h + 3; r <= foot; r++) plot(strip, ctx, c, r, '|', 0.65, GREEN, 0.85);
    plot(strip, ctx, c + 1, foot - (h >> 1), '/', 0.6, GREEN, 0.85); plot(strip, ctx, c - 1, foot - (h >> 2) - 1, '\\', 0.6, GREEN, 0.85);
    sprite(strip, ctx, c - 2, foot - h, SUNFLOWER, { ink: 0.85, hue: GOLD, tint: 0.95, solid: 0.5 });
    plot(strip, ctx, c, foot - h + 1, '●', 0.9, COPPER, 0.9);
  });
}

function liveFence(live, ctx) { glow(live, ctx, lamps[2]); }

// the hot-air balloon that crosses the sky, in front of everything
function balloon(layer, ctx) {
  const u = balloonAge / BALLOON_LIFE, env = smooth(0, 0.04, u) * smooth(1, 0.96, u), c0 = Math.round(-10 + (ctx.cols + 20) * (balloonCount % 2 ? u : 1 - u)), r0 = Math.round(ctx.top + 2 + (ctx.ground - ctx.top) * (0.3 - 0.26 * Math.sin(Math.PI * u)));
  BALLOON.forEach((row, k) => {
    for (let j = 0; j < row.length; j++) if (row[j] !== ' ') plot(layer, ctx, c0 + j, r0 + k, row[j], 0.75 * env, row[j] === '▓' ? RED : row[j] === '▒' ? GOLD : COPPER, 0.9, row[j] === '■' ? 0.3 : 0);
  });
}

// the opened burst of a solve: four long beams, one in each accent, that turn round the star, and a band of light that crosses the page
function sweep(layer, ctx) {
  const u = sweepAge / SWEEP_LIFE, env = Math.sin(Math.PI * u), at = colAt(ctx, sky.x(star.c)), reach = Math.hypot(ctx.cols, ctx.rows) * 0.75;
  for (let k = 0; k < 8; k++) {
    const a = (TAU * k) / 8 + u * Math.PI * 0.9;
    for (let q = star.R + 3; q < reach; q++) plot(layer, ctx, at + Math.round(q * Math.cos(a)), star.r + Math.round(q * Math.sin(a)), q % 4 ? '·' : '+', 0.75 * env, ACCENTS[k & 3], 0.95, 0.35 * env);
  }
  const front = Math.round(-4 + (ctx.cols + 8) * u);
  for (let r = ctx.top; r <= ctx.page.r1; r += 2) plot(layer, ctx, front + ((r >> 1) % 3) - 1, r, '∘', 0.6 * env, GOLD, 0.9, 0.4 * env);
}

// fireflies sent up from a place on the page
function fireflies(ctx, x, y, n, any) {
  for (let i = 0; i < n; i++) { const k = ++seq; ctx.emit({ x: x + (cellRand(k, 1) - 0.5) * ctx.cell * 6, y, vx: (cellRand(k, 2) - 0.5) * 24, vy: -(14 + cellRand(k, 3) * 34), ph: cellRand(k, 4) * 6.28, hue: any ? ACCENTS[k & 3] : GOLD, life: 0, sent: true }); }
}

/**
 * The scene of Juneteenth.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'juneteenth',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'town', depth: 0.12, period: PERIOD.town, paint: paintTown },
    { id: 'cane', depth: 0.3, period: PERIOD.cane, paint: paintCane, live: liveCane },
    { id: 'fair', depth: 0.55, period: PERIOD.fair, paint: paintFair, live: liveFair },
    { id: 'green', depth: 0.8, period: PERIOD.green, paint: paintGreen, live: liveGreen },
    { id: 'fence', depth: 1, period: PERIOD.fence, paint: paintFence, live: liveFence },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') { flareAge = 0; flareX = Number.isFinite(d.x) ? d.x : ctx.width / 2; fireflies(ctx, flareX, yOf(ctx, ctx.ground - 5), 3, false); }
    else if (kind === 'word') pulseAge = 0;
    else if (kind === 'check' || kind === 'reveal') flickerAge = 0;
    else if (kind === 'solve') {
      sweepAge = 0; pulseAge = 0;
      for (let k = 0; k < 16; k++) fireflies(ctx, xOf(ctx, ((k + 0.5) * ctx.cols) / 16), yOf(ctx, ctx.ground - 4 - (k % 4) * 9), 5, true);
    }
  },

  busy: () => flareAge < FLARE_LIFE || pulseAge < PULSE_LIFE || flickerAge < FLICKER_LIFE || sweepAge < SWEEP_LIFE || balloonAge < BALLOON_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt;
    flareAge += dt; pulseAge += dt; flickerAge += dt; sweepAge += dt; balloonAge += dt;
    if (ctx.still) return;
    if (balloonAge > BALLOON_LIFE && ctx.time >= balloonAt) { balloonCount++; balloonAge = 0; balloonAt = ctx.time + BALLOON_LIFE + EVENT_EVERY * (0.7 + 0.6 * cellRand(balloonCount, 9)); }
    if (balloonAge < BALLOON_LIFE) balloon(layer, ctx);
    if (sweepAge < SWEEP_LIFE) sweep(layer, ctx);
  },

  particles: {
    max: MAX_FLIES,
    rate: 3,
    spawn(ctx) {
      const k = ++seq, first = spawned++ < MAX_FLIES;
      return { x: cellRand(k, 1) * ctx.width, y: first ? cellRand(k, 2) * ctx.height : yOf(ctx, ctx.ground - cellRand(k, 2) * (ctx.ground - ctx.top) * 0.8), vx: (cellRand(k, 3) - 0.5) * 10, vy: -(1 + cellRand(k, 4) * 4), ph: cellRand(k, 5) * 6.28, hue: GOLD, life: 0 };
    },
    step(p, dt, ctx) {
      p.life += dt;
      p.x += (p.vx + Math.sin(p.life * 0.8 + p.ph) * 7) * dt; p.y += (p.vy + Math.cos(p.life * 0.6 + p.ph) * 4) * dt;
      return p.y > -8 && p.x > -8 && p.x < ctx.width + 8 && p.life < (p.sent ? 5 : 16);
    },
    sprite(p, ctx) {
      const span = p.sent ? 5 : 16, beat = 0.5 + 0.5 * Math.sin(p.life * 2.4 + p.ph), env = Math.sin(Math.PI * Math.min(1, p.life / span));
      return [beat > 0.5 ? '•' : '·', (0.35 + 0.45 * beat) * env, 0.95, (ctx.dark ? 0.5 : 0.25) * beat * env, p.hue];
    },
  },
};
