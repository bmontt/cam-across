// ── mood-food ── a coffee quarter at dawn, seen from the side in six layers ───────────────────────────
// One hillside town from the dawn sky down to the cobbles. The sky holds a low ochre sun with a halo, rose
// banks of cloud and a few fading stars. Far back, terraces of coffee bushes climb a long green ridge with a
// village of small roofs on its crest. In front of it the roasteries: tall brick works with lit windows,
// roof hoppers and chimneys that smoke. Nearer stands the café street: shopfronts with striped awnings,
// hanging cup signs, café tables under umbrellas and a tall roasting stack, a cyclist riding along it. Then
// the market: stalls with scalloped canopies over sacks and crates, round plane trees, lamp posts, strings of
// pennants and people who walk between them. At the front, the pavement with a kerb, bollards, tables with
// steaming cups, a bicycle, sacks and the nearest lamp. Every layer drifts sideways at its own speed, the
// far ones slowest, and wraps. A typed letter sends a puff of steam up from the pavement, a finished entry
// lights every shop window for a moment, Check and Reveal send a wave of light along the pennants, and a
// solve lifts a sunburst of coffee beans in all four accents over the sky and lights every window and lamp;
// they stay lit. Every minute or so a hot-air balloon crosses the sky and a cat walks the length of the
// pavement. Reduced motion shows the lit quarter without drift.
import { cellRand } from '../ascii.js';
import { clamp, smooth, plot, baseRow, unit, ridge, ground, skyline, scatter, stars, celestial, haze, erase, sprite, yOf } from './kit.js';

const TAU = Math.PI * 2;
const BROWN = 0.2, OCHRE = 0.5, RED = 0.7, GREEN = 0.9; // the accents of the day
const HUES = [BROWN, OCHRE, RED, GREEN];
const FLASH_LIFE = 1.2, SWEEP_LIFE = 2.4, BURST_LIFE = 3.0, BALLOON_LIFE = 70, CAT_LIFE = 55, EVENT_EVERY = 75; // seconds
const CAT_SPEED = 8; // cells a second along the pavement
const MAX_STEAM = 90;
const PERIOD = { terrace: 560, roast: 500, street: 460, market: 420, front: 380 }; // the least width of each strip in cells

const BALLOON = [' ,---. ', '/|||||\\', '\\=====/', ' \\___/ ', '  [_]  '];
const CAT = [' /\\_/\\ ', '( o.o )', ' > ^ < '];
const FIGURES = [[' o ', '/|\\', '/ \\'], [' o ', '<|>', ' | '], [' o)', '/|\\', '/ \\']];
const BIKE = ['  o_', ' /|\\', 'O-+-O'];

let seq = 0, spawned = 0, flashAge = 9, sweepAge = 9, burstAge = 9, burstAt = 0, balloonAge = 99, balloonRow = 6, balloonAt = 20, balloonCount = 0, catAge = 99, catAt = 45, catCount = 0, catStart = null;
let farLights = [], roastWin = [], stacks = [], shopWin = [], signs = [], bunting = [], marketLamps = [], walkers = [], frontCups = [], frontLamps = [], frontRow = 0, walkRow = 0, marketRow = 0;

function paintSky(strip, ctx) {
  const horizon = baseRow(ctx, 0.12), span = Math.max(1, horizon - ctx.top);
  for (let r = ctx.top; r < horizon; r++) {
    const t = (r - ctx.top) / span;
    for (let c = 0; c < strip.period; c++) {
      if (cellRand(r * strip.period + c, 3) >= t * t * 0.9) continue;
      const i = r * strip.period + c;
      strip.amp[i] = 0.05 + 0.07 * t; strip.hue[i] = t > 0.55 ? OCHRE : RED; strip.tint[i] = 0.55;
    }
  }
  stars(strip, ctx, { r0: ctx.top, r1: ctx.top + Math.round(span * 0.45), density: 0.028, seed: 5, ink: 0.4, hue: OCHRE });
  haze(strip, ctx, { r0: ctx.top + 3, r1: ctx.top + 10, density: 0.34, seed: 8, ink: 0.38, hue: RED, tint: 0.6, run: [8, 28] });
  scatter(strip, 9, 30, 60, (c, n, rnd) => {
    const w = Math.round((16 + 18 * rnd) * unit(ctx)), r = ctx.top + 4 + Math.round(5 * cellRand(n, 10));
    sprite(strip, ctx, c, r, [` ${'░'.repeat(w - 6)}  `, `${'▒'.repeat(w - 2)}  `, ` ${'░'.repeat(w)}`], { ink: 0.4, hue: n & 1 ? RED : OCHRE, tint: 0.7, solid: 0.1 });
  });
  celestial(strip, ctx, { c: Math.round(ctx.cols * 0.62), r: ctx.top + 6, radius: Math.round(4 * unit(ctx)), hue: OCHRE, hot: ctx.dark ? 0.3 : 0.38, halo: 6 });
}

// a far village of small roofs on the crest of a terraced ridge
function paintTerrace(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.12);
  const crest = ridge(strip, ctx, { base: base + 3, height: Math.round(10 * u), size: 44, seed: 11, ink: 0.4, hue: GREEN, tint: 0.6, solid: 0.15, fade: 30, texture: 0.3 });
  for (let r = 3; r < strip.rows - base + 3; r += 3) {
    for (let c = 0; c < strip.period; c++) {
      const row = crest[c] + r;
      if (row >= strip.rows || cellRand(c * 7 + r, 12) > 0.8) continue;
      plot(strip, ctx, c, row, cellRand(c + r * 91, 13) < 0.3 ? 'o' : '~', 0.34, GREEN, 0.7);
    }
  }
  const town = skyline(strip, ctx, { base: crest, seed: 13, width: [3, 7], height: [Math.round(2 * u) + 1, Math.round(5 * u) + 2], gap: [2, 14], roofs: ['pitched', 'pitched', 'flat', 'spire'], ink: 0.45, hue: RED, tint: 0.65, solid: 0.16, window: { hue: OCHRE, lit: 0.25, hot: 0.12, pitch: 2 } });
  farLights = town.windows;
}

// a tall brick works, its roof hopper and its chimney with the cell where its smoke starts
function paintRoast(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.34);
  const crest = ground(strip, ctx, { row: base + 1, bumps: 1, size: 30, seed: 21, ink: 0.5, hue: BROWN, tint: 0.6, solid: 0.2, fade: 34, texture: 0.5, floor: 0.4, glyphs: '.,·:' });
  const town = skyline(strip, ctx, { base: crest, seed: 23, width: [Math.round(10 * u), Math.round(20 * u)], height: [Math.round(9 * u), Math.round(25 * u)], gap: [0, 4], roofs: ['flat', 'stepped', 'pitched'], ink: 0.55, hue: BROWN, tint: 0.75, solid: 0.22, antenna: 0.25, window: { hue: OCHRE, lit: 0.45, hot: ctx.dark ? 0.22 : 0.18, pitch: 2 } });
  roastWin = town.windows;
  stacks = [];
  town.buildings.forEach((b, n) => {
    const w = b.c1 - b.c0 + 1;
    if (n % 4 === 1 && w >= 9) {
      const h = Math.round((9 + 7 * cellRand(n, 24)) * u), c = b.c0 + 2;
      erase(strip, c - 1, b.top - h - 1, c + 3, b.top);
      for (let k = 0; k < h; k++) {
        strip.fill(c, b.top - 1 - k, c + 2, b.top - 1 - k, 0.26, RED);
        plot(strip, ctx, c, b.top - 1 - k, '|', 0.65, RED, 0.9); plot(strip, ctx, c + 2, b.top - 1 - k, '|', 0.65, RED, 0.9);
        plot(strip, ctx, c + 1, b.top - 1 - k, k % 3 === 2 ? '=' : '▒', 0.5, RED, 0.8);
      }
      for (let q = -1; q <= 3; q++) plot(strip, ctx, c + q, b.top - 1 - h, '_', 0.7, RED, 0.9);
      stacks.push({ c: c + 1, r: b.top - h - 2 });
    } else if (n % 4 === 3 && w >= 12) {
      const c = b.c0 + (w >> 1) - 3, h = Math.round(7 * u) + 2;
      sprite(strip, ctx, c, b.top - h, [' (^^^) ', ...Array.from({ length: h - 1 }, () => '|▒▒▒▒▒|')], { ink: 0.6, hue: GREEN, tint: 0.85, solid: 0.26 });
    }
  });
}

// a shopfront with striped awning, shop window of warm panes, door and a hanging cup sign
function shop(strip, ctx, c, base, w, h, n) {
  const hue = [BROWN, RED, BROWN, GREEN][n & 3], alt = [OCHRE, OCHRE, RED, OCHRE][n & 3], top = base - h, c1 = c + w - 1;
  erase(strip, c - 1, top - 6, c1 + 1, base);
  strip.fill(c, top, c1, base, 0.26, hue);
  for (let r = top; r <= base; r++) { plot(strip, ctx, c, r, '|', 0.65, hue, 0.85); plot(strip, ctx, c1, r, '|', 0.65, hue, 0.85); }
  const kind = n % 3;
  if (kind === 0) for (let q = c; q <= c1; q++) plot(strip, ctx, q, top, q % 2 ? '=' : '_', 0.65, hue, 0.85);
  else for (let k = 0; k < Math.round(w / 2.8); k++) {
    const half = Math.round(((w + 1) / 2) * (1 - k / Math.round(w / 2.8))), mid = c + (w >> 1), r = top - 1 - k;
    strip.fill(mid - half, r, mid + half, r, 0.26, hue);
    plot(strip, ctx, mid - half, r, '/', 0.65, hue, 0.85); plot(strip, ctx, mid + half, r, '\\', 0.65, hue, 0.85);
    if (kind === 2 && k === 1) plot(strip, ctx, mid, r, 'o', 0.7, OCHRE, 0.9, 0.2);
  }
  for (let r = top + 2; r < base - 8; r += 3) {
    for (let q = c + 2; q + 1 <= c1 - 1; q += 4) {
      const lit = cellRand(q * 131 + r, 29) < 0.5;
      strip.fill(q, r, q + 1, r, 0.1, OCHRE);
      if (lit) { shopWin.push(q, r); plot(strip, ctx, q, r, '■', 0.7, OCHRE, 0.9, 0.25); plot(strip, ctx, q + 1, r, '■', 0.7, OCHRE, 0.9, 0.25); } else { plot(strip, ctx, q, r, '[', 0.5, hue, 0.6); plot(strip, ctx, q + 1, r, ']', 0.5, hue, 0.6); }
    }
  }
  for (let q = c - 1; q <= c1 + 1; q++) {
    const stripe = ((q - c + 4) >> 1) % 2 === 0, hh = stripe ? alt : hue;
    strip.fill(q, base - 7, q, base - 6, 0.34, hh);
    plot(strip, ctx, q, base - 7, stripe ? '▓' : '▒', 0.75, hh, 0.95);
    plot(strip, ctx, q, base - 6, (q & 1) ? '∘' : '·', 0.6, hh, 0.9);
  }
  const doorAt = c + 2 + Math.floor(cellRand(n, 30) * (w - 8));
  for (let r = base - 5; r < base; r++) {
    for (let q = c + 2; q <= c1 - 2; q++) {
      if (q >= doorAt && q <= doorAt + 2) { plot(strip, ctx, q, r, '▒', 0.5, hue, 0.8); continue; }
      if (r === base - 4 || r === base - 2) { shopWin.push(q, r); plot(strip, ctx, q, r, '■', 0.6, OCHRE, 0.85, 0.2); } else plot(strip, ctx, q, r, '░', 0.3, OCHRE, 0.7);
    }
  }
  plot(strip, ctx, doorAt + 2, base - 3, '●', 0.8, OCHRE, 1);
  const sc = cellRand(n, 31) < 0.5 ? c - 2 : c1 + 2;
  plot(strip, ctx, sc, base - 11, '-', 0.7, BROWN, 0.9); plot(strip, ctx, sc, base - 10, 'U', 0.7, RED, 0.95, 0.15);
  signs.push(sc, base - 10);
}

function paintStreet(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.6);
  walkRow = base;
  const crest = ground(strip, ctx, { row: base, bumps: 1, size: 24, seed: 31, ink: 0.55, hue: BROWN, tint: 0.6, solid: 0.22, fade: 34, texture: 0.55, floor: 0.45, glyphs: '.,·:o' });
  shopWin = []; signs = [];
  const stack = Math.round(36 * u);
  let n = 0;
  for (let c = 2; c < strip.period - 22; n++) {
    const w = Math.round((14 + 11 * cellRand(n, 32)) * Math.max(0.75, u)), h = Math.round((15 + 9 * cellRand(n, 33)) * Math.max(0.75, u));
    shop(strip, ctx, c, base, w, h, n);
    for (let q = c; q < c + w; q++) crest[q % strip.period] = base;
    c += w + 1 + Math.floor(cellRand(n, 34) * 4);
    if (cellRand(n, 35) < 0.3) c += 6;
  }
  scatter(strip, 36, 40, 90, (c, k) => {
    if (k % 2) return;
    const b = base + 1;
    erase(strip, c - 1, b - stack - 4, c + 5, b);
    for (let r = 0; r < stack; r++) {
      strip.fill(c, b - r, c + 4, b - r, 0.3, RED);
      plot(strip, ctx, c, b - r, '|', 0.7, RED, 0.9); plot(strip, ctx, c + 4, b - r, '|', 0.7, RED, 0.9);
      for (let q = 1; q < 4; q++) plot(strip, ctx, c + q, b - r, r % 4 === 3 ? '=' : q % 2 ? '▒' : '░', 0.55, RED, 0.85);
    }
    for (let q = -1; q <= 5; q++) plot(strip, ctx, c + q, b - stack, '_', 0.75, RED, 0.9);
    stacks.push({ c: c + 2, r: b - stack - 1 });
  });
  scatter(strip, 38, 22, 44, (c, k, rnd) => {
    const b = base + 3, w = 7, hue = HUES[(k + 1) & 3];
    sprite(strip, ctx, c, b - 4, [` ${'▒'.repeat(w - 2)} `, `/${' '.repeat(w - 2)}\\`], { ink: 0.6, hue, tint: 0.85, solid: 0.26 });
    plot(strip, ctx, c + (w >> 1), b - 3, '|', 0.6, BROWN, 0.8); plot(strip, ctx, c + (w >> 1), b - 2, '|', 0.6, BROWN, 0.8);
    plot(strip, ctx, c + (w >> 1) - 1, b - 1, '_', 0.6, BROWN, 0.8); plot(strip, ctx, c + (w >> 1), b - 1, '+', 0.6, BROWN, 0.8); plot(strip, ctx, c + (w >> 1) + 1, b - 1, '_', 0.6, BROWN, 0.8);
    if (rnd > 0.5) plot(strip, ctx, c + (w >> 1) + 2, b - 2, 'U', 0.6, RED, 0.9);
  });
}

function paintMarket(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.88);
  marketRow = base;
  const crest = ground(strip, ctx, { row: base, bumps: 1.2, size: 20, seed: 41, ink: 0.55, hue: BROWN, tint: 0.55, solid: 0.26, fade: 24, texture: 0.6, floor: 0.5, glyphs: '.,·:' });
  marketLamps = []; bunting = [];
  const pole = Math.round(22 * u);
  scatter(strip, 43, 18, 36, (c, n, rnd) => {
    const w = Math.round((13 + 8 * rnd) * Math.max(0.8, u)), b = crest[c], hue = HUES[(n + 2) & 3], alt = HUES[(n + 1) & 3], h = Math.round(5 * Math.max(0.8, u));
    erase(strip, c, b - h - 8, c + w + 1, b);
    for (let q = 1; q < w; q += w - 2) for (let r = 1; r < h + 3; r++) plot(strip, ctx, c + q, b - r, '|', 0.6, BROWN, 0.8);
    for (let k = 0; k < 4; k++) {
      const half = Math.round(((w + 2) / 2) * (1 - k / 5)), mid = c + (w >> 1), r = b - h - 3 - k;
      strip.fill(mid - half, r, mid + half, r, 0.3, hue);
      for (let q = mid - half; q <= mid + half; q++) plot(strip, ctx, q, r, ((q - mid + 20) >> 1) % 2 ? '▒' : '▓', 0.7, ((q - mid + 20) >> 1) % 2 ? alt : hue, 0.92);
    }
    for (let q = 0; q <= w; q++) plot(strip, ctx, c + q, b - h - 2, (q & 1) ? '∘' : '·', 0.65, hue, 0.9);
    for (let q = 2; q < w - 1; q += 3) {
      const sh = 1 + ((q + n) % 3), sack = (q + n) & 1;
      for (let r = 0; r < sh; r++) { for (let j = 0; j < 3; j++) plot(strip, ctx, c + q + j, b - r, sack ? '▓' : '▒', 0.6, sack ? BROWN : HUES[(q + n) & 3], 0.85); }
      plot(strip, ctx, c + q + 1, b - sh, sack ? '^' : 'o', 0.7, sack ? OCHRE : GREEN, 0.95);
    }
  });
  scatter(strip, 47, 38, 70, (c, n, rnd) => {
    const kind = n % 3, b = crest[c], h = Math.round((kind === 1 ? 34 + 10 * rnd : 24 + 12 * rnd) * u), w = Math.round(h * [0.5, 0.2, 0.62][kind]), trunk = Math.round(h * 0.28);
    erase(strip, c - w - 2, b - h - 3, c + w + 2, b);
    for (let k = 0; k < h; k++) {
      const r = b - k, f = (k - trunk) / (h - trunk), half = k < trunk ? 0 : Math.round(w * (kind === 1 ? Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * f)) ** 0.6 : Math.sqrt(Math.max(0, 1 - (2 * f - 1) ** 2)) * (0.8 + 0.2 * f))) + 1;
      if (k < trunk) { plot(strip, ctx, c, r, '█', 0.7, BROWN, 0.85); plot(strip, ctx, c + 1, r, '█', 0.55, BROWN, 0.85); continue; }
      strip.fill(c - half, r, c + half, r, 0.2, GREEN);
      for (let q = c - half; q <= c + half; q++) plot(strip, ctx, q, r, cellRand(q + r * 53, 49 + n) < 0.3 ? 'o' : cellRand(q + r * 17, 50) < 0.5 ? '░' : '▒', 0.5 + 0.2 * cellRand(q, r), cellRand(q * 3 + r, 51) < 0.2 ? (kind === 2 ? RED : OCHRE) : GREEN, 0.8);
    }
  });
  scatter(strip, 53, 34, 54, (c, n) => {
    const b = crest[c], hh = pole + Math.round(6 * cellRand(n, 54));
    for (let r = 1; r < hh; r++) plot(strip, ctx, c, b - r, '|', 0.65, BROWN, 0.8);
    plot(strip, ctx, c - 1, b - hh, '(', 0.6, BROWN, 0.8); plot(strip, ctx, c + 1, b - hh, ')', 0.6, BROWN, 0.8);
    plot(strip, ctx, c, b - hh, '●', 0.85, OCHRE, 1, 0.3);
    marketLamps.push({ c, r: b - hh });
    const gap = 10 + Math.round(8 * cellRand(n, 55)), sagMax = 3;
    for (let q = 2; q < gap; q++) {
      const row = b - hh + 1 + Math.round(sagMax * Math.sin((Math.PI * q) / gap));
      plot(strip, ctx, c + q, row - 1, '·', 0.4, BROWN, 0.6);
      if (q % 2 === 0) { bunting.push(c + q, row); plot(strip, ctx, c + q, row, '▼', 0.7, HUES[(q / 2 + n) & 3], 0.95); }
    }
  });
  walkers = [];
  for (let n = 0; n < 5; n++) walkers.push({ c0: Math.floor(strip.period * (n + cellRand(n, 56) * 0.6) / 5), speed: (0.5 + 0.7 * cellRand(n, 57)) * (n % 2 ? 1 : -1), fig: n % 3, hue: HUES[n & 3] });
}

// a café table under a striped umbrella, with two cups and two chairs
function terrace(strip, ctx, c, b, f, hue, alt, cup) {
  const w = Math.round(25 * f), pole = Math.round(16 * f), mid = c + (w >> 1);
  erase(strip, c - 4, b - pole - 5, c + w + 4, b);
  for (let k = 0; k < 5; k++) {
    const half = Math.round((w / 2) * (0.25 + 0.75 * (k / 4))), r = b - pole - 4 + k;
    strip.fill(mid - half, r, mid + half, r, 0.3, hue);
    for (let q = mid - half; q <= mid + half; q++) { const s = ((q - mid + 40) >> 1) % 2; plot(strip, ctx, q, r, s ? '▒' : '▓', 0.75, s ? alt : hue, 0.95); }
  }
  for (let q = mid - (w >> 1); q <= mid + (w >> 1); q++) plot(strip, ctx, q, b - pole + 1, (q & 1) ? '∘' : '·', 0.65, hue, 0.9);
  for (let r = b - pole + 2; r < b - 2; r++) plot(strip, ctx, mid, r, '|', 0.7, BROWN, 0.85);
  sprite(strip, ctx, mid - 4, b - 3, ['=========', ' |     | '], { ink: 0.7, hue: BROWN, tint: 0.85, solid: 0.3 });
  plot(strip, ctx, mid - 4, b - 1, '|', 0.7, BROWN, 0.85); plot(strip, ctx, mid + 4, b - 1, '|', 0.7, BROWN, 0.85);
  sprite(strip, ctx, mid - 3, b - 5, ['.=.', '|_)'], { ink: 0.8, hue: cup, tint: 0.9, solid: 0.3 });
  sprite(strip, ctx, mid + 1, b - 5, ['.=.', '|_)'], { ink: 0.8, hue: RED, tint: 0.9, solid: 0.3 });
  sprite(strip, ctx, mid - 9, b - 6, ['|', '|__', '|  |'], { ink: 0.65, hue: BROWN, tint: 0.8, solid: 0.26 });
  sprite(strip, ctx, mid + 8, b - 6, ['  |', '__|', '|  |'], { ink: 0.65, hue: BROWN, tint: 0.8, solid: 0.26 });
  return mid;
}

// sacks of beans in a stepped heap
function sacks(strip, ctx, c, b, f, n) {
  const rowsN = Math.round(4 * f) + 1;
  erase(strip, c - 1, b - rowsN * 2 - 2, c + rowsN * 5 + 1, b);
  for (let k = 0; k < rowsN; k++) {
    for (let j = 0; j < rowsN - k; j++) {
      const hue = [BROWN, OCHRE, BROWN, GREEN][(j + k + n) & 3], x = c + j * 5 + k * 2 + 1;
      sprite(strip, ctx, x, b - 2 * k - 1, ['▓▓▓▓', '▒▒▒▒'], { ink: 0.7, hue, tint: 0.9, solid: 0.3 });
      plot(strip, ctx, x + 1, b - 2 * k - 1, 'o', 0.85, RED, 1);
    }
  }
}

// a tower of crates beside a barrel
function crates(strip, ctx, c, b, f) {
  const h = Math.round(4 * f) + 1;
  erase(strip, c - 1, b - h * 3 - 2, c + 16, b);
  for (let k = 0; k < h; k++) {
    const x = c + (k % 2), hue = k % 2 ? OCHRE : BROWN;
    sprite(strip, ctx, x, b - 3 * k - 2, ['[#####]', '[=====]', '[#####]'], { ink: 0.7, hue, tint: 0.9, solid: 0.3 });
  }
  sprite(strip, ctx, c + 10, b - 3, ['.---.', '|===|', "'---'"], { ink: 0.75, hue: RED, tint: 0.9, solid: 0.3 });
  sprite(strip, ctx, c + 10, b - 6, ['.---.', '|===|', '|===|'], { ink: 0.75, hue: GREEN, tint: 0.9, solid: 0.3 });
}

// a planter box with a round shrub in flower
function planter(strip, ctx, c, b, f, n) {
  const h = Math.round(9 * f), w = Math.round(6 * f);
  erase(strip, c - w - 1, b - h - 5, c + w + 11, b);
  const mid = c + 5;
  for (let k = 0; k < h; k++) {
    const half = Math.round(w * Math.sqrt(Math.max(0, 1 - ((2 * k) / h - 1) ** 2))) + 1, r = b - 3 - h + k;
    strip.fill(mid - half, r, mid + half, r, 0.22, GREEN);
    for (let q = mid - half; q <= mid + half; q++) { const v = cellRand(q + r * 41, 66 + n); plot(strip, ctx, q, r, v < 0.16 ? 'o' : v < 0.5 ? '▒' : '░', 0.65, v < 0.16 ? (n & 1 ? RED : OCHRE) : GREEN, 0.9); }
  }
  sprite(strip, ctx, c, b - 2, ['[__________]', '|▒▒▒▒▒▒▒▒▒▒|', "'----------'"], { ink: 0.7, hue: BROWN, tint: 0.85, solid: 0.3 });
}

function paintFront(strip, ctx) {
  const f = Math.max(0.75, unit(ctx));
  frontRow = ctx.ground;
  const crest = ground(strip, ctx, { row: frontRow, bumps: 1, size: 20, seed: 61, ink: 0.6, hue: BROWN, tint: 0.6, solid: 0.3, fade: 12, texture: 0.8, floor: 0.6, glyphs: '.,·:=' });
  for (let c = 0; c < strip.period; c++) {
    plot(strip, ctx, c, frontRow + 2, (c % 6) < 5 ? '=' : '+', 0.6, OCHRE, 0.8);
    if (c % 5 === 0) for (let r = frontRow + 4; r < strip.rows; r += 3) plot(strip, ctx, c + (r % 2), r, '▒', 0.4, BROWN, 0.7);
  }
  for (let c = 4; c < strip.period; c += 14) { plot(strip, ctx, c, frontRow - 2, '▲', 0.6, OCHRE, 0.85); plot(strip, ctx, c, frontRow - 1, '█', 0.6, BROWN, 0.8); plot(strip, ctx, c, frontRow, '█', 0.6, BROWN, 0.8); }
  frontCups = []; frontLamps = [];
  scatter(strip, 63, 22, 40, (c, n, rnd) => {
    const kind = Math.floor(cellRand(n, 64) * 4), b = frontRow;
    if (kind === 0) { const mid = terrace(strip, ctx, c, b, f, HUES[(n + 1) & 3], HUES[(n + 2) & 3], OCHRE); frontCups.push(mid, b - 5); }
    else if (kind === 1) sacks(strip, ctx, c, b, f, n);
    else if (kind === 2) crates(strip, ctx, c, b, f);
    else planter(strip, ctx, c, b, f, n);
    if (rnd > 0.7) plot(strip, ctx, c - 3, b, '▲', 0.7, OCHRE, 0.9);
  });
  const lamp = Math.round(34 * unit(ctx));
  scatter(strip, 67, 70, 120, (c) => {
    const b = crest[c] + 1;
    for (let r = 1; r < lamp; r++) plot(strip, ctx, c, b - r, r % 6 === 0 ? '+' : '|', 0.75, BROWN, 0.9);
    for (let q = -2; q <= 2; q++) plot(strip, ctx, c + q, b - lamp, q === 0 ? '●' : '=', 0.85, q === 0 ? OCHRE : BROWN, 1, q === 0 ? 0.35 : 0);
    plot(strip, ctx, c - 2, b - lamp + 1, '(', 0.7, OCHRE, 0.9); plot(strip, ctx, c + 2, b - lamp + 1, ')', 0.7, OCHRE, 0.9);
    frontLamps.push({ c, r: b - lamp });
  });
}

function liveFar(live, ctx) {
  for (let k = 0; k < farLights.length; k += 2) if (Math.sin(ctx.time * 0.03 + cellRand(farLights[k] * 31 + farLights[k + 1], 71) * TAU) < -0.2) plot(live, ctx, farLights[k], farLights[k + 1], '·', 0.3, RED, 0.4);
}

// the hot-air balloon that crosses the sky every minute or so
function liveSky(live, ctx) {
  if (ctx.still || balloonAge >= BALLOON_LIFE) return;
  const u = balloonAge / BALLOON_LIFE, env = smooth(0, 0.05, u) * smooth(1, 0.95, u), c0 = Math.round(u * (live.period + 10)) - 8, r0 = balloonRow + Math.round(Math.sin(u * 9) * 1.2);
  BALLOON.forEach((row, k) => {
    for (let j = 0; j < row.length; j++) if (row[j] !== ' ') plot(live, ctx, c0 + j, r0 + k, row[j], 0.8 * env, k < 3 ? HUES[(j + 1) & 3] : BROWN, 0.9, k === 1 ? 0.12 * env : 0);
  });
}

// the windows of the works go on and off over a few minutes; smoke rises from the stacks
function liveRoast(live, ctx) {
  const t = ctx.time;
  for (let k = 0; k < roastWin.length; k += 2) {
    const c = roastWin[k], r = roastWin[k + 1];
    if (ctx.solved < 0.5 && Math.sin(t * 0.05 + cellRand(c * 97 + r, 61) * TAU) < -0.1) plot(live, ctx, c, r, '·', 0.4, BROWN, 0.4);
  }
  if (ctx.still) return;
  for (const s of stacks) {
    if (s.r > live.rows - 1 || s.r < ctx.top) continue;
    for (let k = 0; k < 7; k++) {
      const age = ((t * 0.8 + k * 1.7 + s.c * 0.31) % 12) / 12, r = Math.round(s.r - age * 12), c = s.c + Math.round(Math.sin(age * 6 + s.c) * (1 + age * 3) + age * 2.5);
      if (r >= ctx.top && r < live.rows) plot(live, ctx, c, r, age < 0.3 ? '°' : age < 0.7 ? '~' : '·', 0.5 * (1 - age), RED, 0.3);
    }
  }
}

function liveStreet(live, ctx) {
  const t = ctx.time, flash = flashAge < FLASH_LIFE ? 1 - flashAge / FLASH_LIFE : 0, hot = (ctx.dark ? 0.2 : 0.14) + 0.45 * flash + 0.3 * ctx.solved;
  for (let k = 0; k < shopWin.length; k += 2) {
    const c = shopWin[k], r = shopWin[k + 1];
    if (ctx.solved < 0.5 && flash === 0 && r < walkRow - 6 && Math.sin(t * 0.04 + cellRand(c * 91 + r, 62) * TAU) < -0.3) plot(live, ctx, c, r, '·', 0.4, BROWN, 0.4);
    else if (flash > 0 || ctx.solved > 0.5) plot(live, ctx, c, r, '■', 0.75, OCHRE, 0.95, hot);
  }
  for (let k = 0; k < signs.length; k += 2) plot(live, ctx, signs[k], signs[k + 1], 'U', 0.75, RED, 0.95, (ctx.dark ? 0.18 : 0.12) * (0.7 + 0.3 * Math.sin(t * 0.6 + k)) + 0.4 * flash);
  if (ctx.still) return;
  const c = Math.floor(((t * 1.6) % (live.period + 8)) - 4), up = Math.floor(t * 2.4) % 2;
  BIKE.forEach((row, k) => { for (let j = 0; j < row.length; j++) if (row[j] !== ' ') plot(live, ctx, c + j, walkRow - 2 + k, k === 2 && row[j] === 'O' ? (up ? 'O' : '0') : row[j], 0.8, RED, 0.95); });
}

function liveMarket(live, ctx) {
  const t = ctx.time, wave = sweepAge < SWEEP_LIFE ? sweepAge / SWEEP_LIFE : -1;
  for (const l of marketLamps) plot(live, ctx, l.c, l.r, '●', 0.85, OCHRE, 1, (ctx.dark ? 0.3 : 0.22) * (0.75 + 0.25 * Math.sin(t * 0.7 + l.c)) + 0.35 * ctx.solved);
  for (let k = 0; k < bunting.length; k += 2) {
    const x = live.x(bunting[k]), swing = wave >= 0 ? Math.max(0, 1 - Math.abs(x / ctx.width - wave * 1.3 + 0.15) * 6) : 0;
    plot(live, ctx, bunting[k], bunting[k + 1], '▼', 0.7 + 0.2 * swing, HUES[(k >> 2) & 3], 0.95, 0.5 * swing + 0.25 * ctx.solved);
  }
  if (ctx.still) return;
  for (const w of walkers) {
    const c = Math.floor(w.c0 + t * w.speed), step = Math.floor(t * 1.8 + w.c0) % 2, fig = FIGURES[w.fig];
    fig.forEach((row, k) => { for (let j = 0; j < row.length; j++) if (row[j] !== ' ') plot(live, ctx, c + j, marketRow - 2 + k, k === 2 && step ? (row[j] === '/' ? '|' : row[j]) : row[j], 0.8, k === 0 ? OCHRE : w.hue, 0.92); });
  }
}

function liveFront(live, ctx) {
  const t = ctx.time;
  for (const l of frontLamps) plot(live, ctx, l.c, l.r, '●', 0.9, OCHRE, 1, (ctx.dark ? 0.35 : 0.28) * (0.8 + 0.2 * Math.sin(t * 0.6 + l.c)) + 0.3 * ctx.solved);
  if (ctx.still) return;
  for (let k = 0; k < frontCups.length; k += 2) {
    for (let j = 1; j <= 4; j++) plot(live, ctx, frontCups[k] - 3 + Math.round(Math.sin(j * 0.9 - t * 1.1 + k)), frontRow - 9 - j, j < 2 ? '°' : j < 4 ? '~' : '·', 0.55 * (1 - j / 5), BROWN, 0.5);
  }
  if (catAge < CAT_LIFE) {
    catStart ??= live.col(-10);
    const walked = catAge - (catAge > 26 ? 4 : catAge > 22 ? catAge - 22 : 0), sit = catAge > 22 && catAge < 26;
    drawCat(live, ctx, Math.round(catStart + CAT_SPEED * walked), frontRow - 1 - CAT.length, sit ? [CAT[0], CAT[1], ' ( ^ ) '] : CAT);
  }
}

function drawCat(live, ctx, c, top, rows) {
  rows.forEach((row, k) => { for (let j = 0; j < row.length; j++) if (row[j] !== ' ') plot(live, ctx, c + j, top + k, row[j], 0.85, OCHRE, 0.95); });
  plot(live, ctx, c + 3, top + 1, 'o', 0.9, GREEN, 1, 0.3);
}

// a puff of steam up from the pavement
function steam(ctx, x, n, hue) {
  for (let i = 0; i < n; i++) { const k = ++seq; ctx.emit({ x: x + (cellRand(k, 1) - 0.5) * ctx.cell * 3, y: yOf(ctx, frontRow - 2), vy: -(18 + cellRand(k, 2) * 14), ph: cellRand(k, 3) * TAU, hue, age: 0, life: 3 + cellRand(k, 4) * 1.5, steam: true }); }
}

/**
 * The scene of Coffee.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'mood-food',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'terrace', depth: 0.12, period: PERIOD.terrace, paint: paintTerrace, live: liveFar },
    { id: 'roast', depth: 0.34, period: PERIOD.roast, paint: paintRoast, live: liveRoast },
    { id: 'street', depth: 0.6, period: PERIOD.street, paint: paintStreet, live: liveStreet },
    { id: 'market', depth: 0.88, period: PERIOD.market, paint: paintMarket, live: liveMarket },
    { id: 'front', depth: 1, period: PERIOD.front, paint: paintFront, live: liveFront },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') steam(ctx, Number.isFinite(d.x) ? d.x : ctx.width / 2, 4, BROWN);
    else if (kind === 'word') flashAge = 0;
    else if (kind === 'check' || kind === 'reveal') sweepAge = 0;
    else if (kind === 'solve') { burstAge = 0; burstAt = 0; flashAge = 0; sweepAge = 0; }
  },

  busy: () => flashAge < FLASH_LIFE || sweepAge < SWEEP_LIFE || burstAge < BURST_LIFE || balloonAge < BALLOON_LIFE || catAge < CAT_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time;
    flashAge += dt; sweepAge += dt; burstAge += dt; balloonAge += dt; catAge += dt;
    if (!ctx.still && balloonAge > BALLOON_LIFE && t >= balloonAt) { balloonAge = 0; balloonCount++; balloonRow = ctx.top + 3 + Math.round(4 * cellRand(balloonCount, 5)); balloonAt = t + EVENT_EVERY * (0.7 + 0.6 * cellRand(balloonCount, 9)); }
    if (!ctx.still && catAge > CAT_LIFE && t >= catAt) { catAge = 0; catStart = null; catCount++; catAt = t + EVENT_EVERY * (0.8 + 0.6 * cellRand(catCount, 19)); }
    if (burstAge < BURST_LIFE && burstAge >= burstAt) {
      burstAt = burstAge + 0.2;
      const k = ++seq, x = ctx.width * (0.1 + 0.8 * cellRand(k, 1)), y = yOf(ctx, ctx.top + 5 + Math.round(8 * cellRand(k, 2)));
      for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, v = 28 + 20 * cellRand(k + i, 3); ctx.emit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, hue: HUES[(i + k) & 3], age: 0, life: 1.7, bean: true }); }
    }
  },

  particles: {
    max: MAX_STEAM,
    rate: 2,
    spawn(ctx) {
      const n = ++spawned, first = spawned <= MAX_STEAM;
      return { x: cellRand(n, 1) * ctx.width, y: first ? ctx.height * (0.2 + 0.7 * cellRand(n, 2)) : yOf(ctx, frontRow - 2), vy: -(6 + cellRand(n, 3) * 6), ph: cellRand(n, 4) * TAU, hue: BROWN, age: first ? cellRand(n, 6) * 20 : 0, life: 24 + cellRand(n, 5) * 12, steam: true };
    },
    step(p, dt) {
      p.age += dt;
      if (p.bean) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 22 * dt; return p.age < p.life; }
      p.x += Math.sin(p.y * 0.04 + p.ph) * 6 * dt; p.y += p.vy * dt;
      return p.y > -8 && p.age < p.life;
    },
    sprite(p, ctx) {
      if (p.bean) return [p.age < 1 ? '●' : '·', 0.75 * (1 - p.age / p.life), 0.9, ctx.dark ? 0.5 : 0.3, p.hue];
      const f = clamp(p.age / p.life, 0, 1);
      return [f < 0.25 ? '°' : f < 0.7 ? '~' : '·', 0.4 * Math.min(f / 0.08, 1) * (1 - f) ** 0.8, 0.2, 0, p.hue];
    },
  },
};
