// ── day-clay ── mesa country in the late afternoon, seen from the side in six layers of depth ──────
// One desert from the sky down to the cracked earth. The sky thickens toward the horizon in gold under
// teal, with thin streaks of cirrus, a low hot sun, the first stars in the dark theme and a hawk that
// circles on the warm air. Far back a pale tableland stands on a plain: mesas, buttes and spires banded
// in strata, with a railway at their feet where a freight train passes now and then. In front of it the
// canyon country: large mesas in terracotta and gold strata with ledges and talus, natural arches that
// show the land behind, hoodoos under cap rocks, and pueblos of stacked adobe tiers with ladders and
// windows that glow and go dark. Nearer lie the dunes: long crests with a shaded lee side and wind
// ripples, saguaros, ocotillo and boulders, and a road with telegraph poles where a pickup drives.
// Then the giants: saguaros of many builds that rise a third of the page, ocotillo with red tips, yucca
// in flower, balanced rocks, and a wind pump whose wheel turns beside its tank. Along the bottom runs
// the foreground: cracked earth, sage, barrel cacti, bleached logs, pebbles and runs of an old fence.
// Every layer is a filled land down to where the next one covers it, and drifts sideways at its own
// speed, the far ones slowest, wrapping. Sand blows across the whole page. A typed letter kicks up a
// puff of dust under its column, a finished entry rolls a tumbleweed along the foreground, Check and
// Reveal send a gust of sand across the page, and a solve flares the sun, throws sparks in all four
// accents over the whole sky and sends a dust devil across the foreground; the strata glow and every
// pueblo window stays lit afterwards. Reduced motion shows the desert without drift.
import { cellRand } from '../ascii.js';
import { smooth, plot, picture, yOf, baseRow, unit, wrapNoise, ridge, ground, scatter, haze, stars, celestial, sprite, erase } from './kit.js';

const CLAY = 0.2, TEAL = 0.5, GOLD = 0.7, SAGE = 0.9; // the accents of the day: rock, sky and shade, sand and sun, plants
const HUES = [CLAY, TEAL, GOLD, SAGE];
const DEPTH = { far: 0.13, mesas: 0.36, dunes: 0.6, giants: 0.82 };
const PERIOD = { far: 540, mesas: 500, dunes: 470, giants: 440, floor: 380 }; // the least width of each strip in cells
const PUFF_LIFE = 1.0, WEED_LIFE = 1.5, GUST_LIFE = 1.2, DEVIL_LIFE = 3.0, TRAIN_LIFE = 44, TRAIN_EVERY = 70; // seconds
const TRUCK_SPEED = 2.4; // cells a second
const MAX_SAND = 80;
const SPIN = ['/', '|', '\\', '-'];
const LOCO = ['  ▓▓ ', '▓▓▓▓▓>', 'o o o '], CAR = ['▓▓▓▓▓▓', 'o oo o'];
const TRUCK = [[' _▓▓_  ', '▓▓▓▓▓▓>', ' o   o '], [' _▓▓_  ', '▓▓▓▓▓▓>', ' O   O ']];
const HAWK = [['\\v/'], ['-v-'], ['/^\\']];

let seq = 0, spawned = 0, weedAge = 9, weedX = 0, gustAge = 9, devilAge = 9, burstAt = 0, trainAge = 99, trainAt = 20, trainCount = 0;
let sun = { c: 0, r: 0 }, track = 0, road = 0, panes = [], wheels = [], floorCrest = new Int16Array(0);
let skyStrip = null, farStrip = null, floorStrip = null; // the painted strips of three layers: they turn a place on the screen into a layer column

// things that stand on a land under its crest: `fn(c, r, n, rnd)` at seeded places, `from` to `to` rows below the crest
function strew(strip, crest, seed, min, max, from, to, fn) {
  scatter(strip, seed, min, max, (c, n, rnd) => fn(c, crest[c] + from + Math.round((to - from) * cellRand(n, seed + 1)), n, rnd));
}

// a tableland: the row of the plain and of the crest for every column. Each rock is a mesa, a butte or a spire: a level top, a cliff down to
// a ledge and a slope of talus down to the plain, with its own height, width and ledges
function tableland(strip, o) {
  const P = strip.period, crest = new Int16Array(P), plain = new Int16Array(P), rocks = [];
  for (let c = 0; c < P; c++) plain[c] = crest[c] = Math.round(o.base - o.roll * wrapNoise(c, P, o.seed, 46));
  scatter(strip, o.seed + 1, o.gap[0], o.gap[1], (c, n, rnd) => {
    const kind = cellRand(n, o.seed + 2), spire = kind < 0.2, butte = !spire && kind < 0.48;
    const h = Math.max(2, Math.min(o.most, Math.round((o.height[0] + (o.height[1] - o.height[0]) * rnd) * (spire ? 0.75 : butte ? 1.15 : 1))));
    const w = spire ? 0 : Math.max(1, Math.round((o.width[0] + (o.width[1] - o.width[0]) * cellRand(n, o.seed + 3)) * (butte ? 0.2 : 0.5)));
    const shelf = 0.3 + 0.3 * cellRand(n, o.seed + 4), foot = Math.round(h * shelf);
    for (let q = -w - foot * 2 - 4; q <= w + foot * 2 + 4; q++) {
      const d = Math.abs(q) - w, ledge = 1 + Math.round(2 * cellRand(n * 2 + (q < 0 ? 0 : 1), o.seed + 5)), i = strip.wrap(c + q);
      const row = d <= 0 ? plain[c] - h + (cellRand(c + q, o.seed + 6) < 0.1 ? 1 : 0) : d <= ledge ? plain[c] - Math.round(h * (shelf + 0.28)) : plain[i] - Math.max(0, foot - Math.round((d - ledge) / 2));
      crest[i] = Math.min(crest[i], row);
    }
    rocks.push({ c, w, h, top: plain[c] - h, spire });
  });
  return { crest, plain, rocks };
}

// the body of a tableland: rock above the plain in level strata of two accents, a line of glyphs along each bed, and sand below it that
// thins toward the foot; cliff strokes where the crest steps. After a solve the beds glow
function rock(strip, ctx, { crest, plain }, o) {
  const P = strip.period, fade = o.fade ?? 30, glow = ctx.solved > 0.5 ? (ctx.dark ? 0.2 : 0.3) : 0;
  for (let c = 0; c < P; c++) {
    const dip = Math.round(3 * wrapNoise(c, P, o.seed + 7, 70)), top = Math.max(0, crest[c]);
    for (let r = top; r < strip.rows; r++) {
      const i = r * P + c, v = cellRand(i, o.seed + 8);
      if (r < plain[c]) {
        const bed = Math.floor((r + dip) / o.bed), hue = bed % 3 === 0 ? o.hue2 : o.hue;
        strip.solid[i] = o.solid * (bed % 2 ? 1 : 0.7); strip.hue[i] = hue;
        if ((r + dip) % o.bed === 0) { if (v < 0.86) plot(strip, ctx, c, r, v < 0.12 ? '-' : '=', o.ink, hue, o.tint, glow); } else if (v < 0.2) plot(strip, ctx, c, r, v < 0.07 ? ':' : '.', o.ink * 0.8, hue, o.tint * 0.8);
      } else {
        const k = Math.min(1, (r - plain[c]) / fade);
        strip.solid[i] = o.solid * 0.8 * (1 - 0.5 * k); strip.hue[i] = o.sand;
        if (v < o.texture * (1 - 0.5 * k)) plot(strip, ctx, c, r, o.grit[Math.floor(cellRand(i, o.seed + 9) * o.grit.length)], o.ink * 0.75, o.sand, o.tint * 0.8);
      }
    }
    const left = crest[strip.wrap(c - 1)], right = crest[strip.wrap(c + 1)], stone = top < plain[c];
    plot(strip, ctx, c, top, stone || Math.abs(right - left) < 2 ? '_' : right < left ? '/' : '\\', o.ink, stone ? o.hue : o.sand, o.tint);
    for (let r = top + 1; r < Math.min(Math.max(left, right), plain[c]); r++) plot(strip, ctx, c, r, '|', o.ink, o.hue, o.tint);
  }
}

// a saguaro: a ribbed trunk with a round top and up to four arms that leave it sideways and turn up; the build comes from the seed
function saguaro(strip, ctx, c, base, h, w, seed, o) {
  const limb = (c0, r0, r1, wide) => {
    for (let r = r0; r <= r1; r++) {
      strip.fill(c0, r, c0 + wide - 1, r, o.solid, SAGE);
      for (let j = 0; j < wide; j++) {
        const edge = j === 0 || j === wide - 1;
        if (wide < 3) plot(strip, ctx, c0 + j, r, r === r0 && wide === 1 ? '^' : '▒', o.ink, SAGE, o.tint);
        else if (r === r0) plot(strip, ctx, c0 + j, r, edge ? '.' : '-', o.ink, SAGE, o.tint);
        else if (edge) plot(strip, ctx, c0 + j, r, '|', o.ink, SAGE, o.tint);
        else if ((j + (wide >> 1)) % 2 === 0) plot(strip, ctx, c0 + j, r, r % 3 ? ':' : '|', o.ink * 0.75, SAGE, o.tint * 0.8);
      }
    }
    if (cellRand(c0 + r0, seed + 9) < 0.4) plot(strip, ctx, c0 + (wide >> 1), r0 - 1, '*', 0.8, CLAY, 0.95, 0.15);
  };
  const top = base - h, arms = Math.floor(cellRand(seed, 1) * 4.6), aw = Math.max(1, w - 2);
  for (let k = 0; k < arms; k++) {
    const dir = (k + seed) % 2 ? 1 : -1, ra = base - Math.round(h * (0.28 + 0.4 * cellRand(seed + k, 2))), out = Math.max(2, Math.round((1.2 + 1.6 * cellRand(seed + k, 3)) * Math.max(1.6, w * 0.8)));
    const up = Math.max(2, Math.min(ra - top - 2, Math.round(h * (0.16 + 0.34 * cellRand(seed + k, 4))))), c0 = dir > 0 ? c + w + out - aw : c - out;
    const from = dir > 0 ? c + w : c0, to = dir > 0 ? c0 + aw - 1 : c - 1;
    strip.fill(from, ra - aw + 1, to, ra, o.solid, SAGE);
    for (let q = from; q <= to; q++) plot(strip, ctx, q, ra, w < 3 ? '▒' : '_', o.ink, SAGE, o.tint);
    limb(c0, ra - up, ra - (w < 3 ? 0 : 1), aw);
    if (w >= 3) plot(strip, ctx, dir > 0 ? to : from, ra, dir > 0 ? '/' : '\\', o.ink, SAGE, o.tint);
  }
  limb(c, top, base, w);
}

// an ocotillo: thin wands that fan out from one foot, each with a red tip
function ocotillo(strip, ctx, c, base, h, seed, ink) {
  const n = 5 + (seed % 4);
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n - 0.5) * 1.5 + (cellRand(seed + k, 1) - 0.5) * 0.2, len = Math.max(3, Math.round(h * (0.7 + 0.3 * cellRand(seed + k, 2))));
    for (let j = 1; j <= len; j++) {
      const x = Math.round(c + Math.sin(a) * j * 1.3 + a * (j / len) ** 2 * len * 0.3), y = Math.round(base - Math.cos(a) * j);
      if (j === len) plot(strip, ctx, x, y, '*', 0.85, CLAY, 1, 0.15); else plot(strip, ctx, x, y, Math.abs(a) < 0.22 ? '|' : a > 0 ? '/' : '\\', ink, SAGE, 0.85);
    }
  }
}

// a yucca: a rosette of blades and a tall stalk with a head of pale flowers
function yucca(strip, ctx, c, base, h, seed, ink) {
  for (let k = 0; k < 9; k++) {
    const a = ((k + 0.5) / 9 - 0.5) * 2.7, len = Math.max(2, Math.round(h * 0.28 * (0.7 + 0.5 * cellRand(seed + k, 1))));
    for (let j = 1; j <= len; j++) plot(strip, ctx, Math.round(c + Math.sin(a) * j * 1.4), Math.round(base - Math.cos(a) * j), Math.abs(a) < 0.3 ? '|' : Math.abs(a) > 1.1 ? '-' : a > 0 ? '/' : '\\', ink, SAGE, 0.9);
  }
  for (let r = base - h; r < base; r++) plot(strip, ctx, c, r, '|', ink, SAGE, 0.85);
  const head = Math.max(3, Math.round(h * 0.34));
  for (let k = 0; k < head; k++) {
    const half = Math.round(Math.sin((Math.PI * (k + 0.6)) / (head + 0.4)) * Math.max(1, head * 0.3));
    for (let q = -half; q <= half; q++) plot(strip, ctx, c + q, base - h + k, (q + k) % 2 ? '°' : 'o', 0.75, GOLD, 0.95, q === 0 ? 0.12 : 0);
  }
}

// a boulder: a dome with an outline and a few marks; `neck` rows of a narrow stem under it make it a balanced rock
function boulder(strip, ctx, c, base, w, h, hue, neck = 0) {
  for (let r = base - neck + 1; r <= base; r++) { strip.fill(c - 1, r, c + 1, r, 0.32, hue); plot(strip, ctx, c - 1, r, r === base ? '/' : '|', 0.7, hue, 0.85); plot(strip, ctx, c + 1, r, r === base ? '\\' : '|', 0.7, hue, 0.85); plot(strip, ctx, c, r, ':', 0.5, hue, 0.7); }
  for (let k = 0; k < h; k++) {
    const half = Math.max(1, Math.round((w / 2) * Math.sqrt(1 - ((h - 1 - k * (neck ? 0.8 : 1)) / h) ** 2))), r = base - neck - (h - 1 - k);
    strip.fill(c - half, r, c + half, r, 0.32, hue);
    for (let q = c - half + 1; q < c + half; q++) if (k === 0) plot(strip, ctx, q, r, '_', 0.65, hue, 0.85); else if (cellRand(q * 13 + r, w) < 0.22) plot(strip, ctx, q, r, k % 3 ? '.' : '-', 0.55, hue, 0.75);
    plot(strip, ctx, c - half, r, '(', 0.7, hue, 0.85); plot(strip, ctx, c + half, r, ')', 0.7, hue, 0.85);
  }
}

function paintSky(strip, ctx) {
  const horizon = baseRow(ctx, DEPTH.far) + 2;
  skyStrip = strip;
  if (ctx.dark) stars(strip, ctx, { r0: ctx.top, r1: ctx.top + 7, density: 0.016, seed: 2, ink: 0.4, hue: TEAL });
  for (let r = ctx.top; r < horizon; r++) {
    const e = (r - ctx.top) / (horizon - ctx.top);
    for (let c = 0; c < strip.period; c++) if (cellRand(r * strip.period + c, 3) < 0.04 + 0.34 * e * e) { const i = r * strip.period + c; strip.amp[i] = 0.06 + 0.12 * e; strip.hue[i] = e > 0.55 ? GOLD : TEAL; strip.tint[i] = 0.55; }
  }
  for (let k = 0; k < 12; k++) {
    const c = Math.round(strip.period * (k + cellRand(k, 5) * 0.7) / 12), r = ctx.top + 1 + Math.round(cellRand(k, 6) * Math.max(2, horizon - ctx.top - 7)), n = 14 + Math.round(cellRand(k, 7) * 30);
    for (let q = 0; q < n; q++) plot(strip, ctx, c + q, r + (q > n * 0.6 ? 1 : 0), q % 4 === 3 ? '~' : '-', 0.5 * Math.sin((Math.PI * (q + 0.5)) / n) + 0.15, k % 3 ? CLAY : TEAL, 0.75);
  }
  sun = { c: Math.round(ctx.cols * 0.68), r: ctx.top + 6 };
  celestial(strip, ctx, { c: sun.c, r: sun.r, radius: Math.round(4.4 * unit(ctx)), hue: GOLD, hot: ctx.dark ? 0.35 : 0.45, halo: 7 });
}

function paintFar(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.far);
  const land = tableland(strip, { base: base + 1, roll: 2, seed: 11, gap: [12, 44], height: [5 * u, 17 * u], width: [10, 44], most: base - ctx.top - 1 });
  rock(strip, ctx, land, { seed: 11, bed: 2, hue: CLAY, hue2: TEAL, sand: TEAL, ink: 0.5, tint: 0.7, solid: 0.26, texture: 0.5, grit: '.·:-' });
  track = base + 4; farStrip = strip;
  for (let c = 0; c < strip.period; c++) { plot(strip, ctx, c, track, c % 5 ? '_' : '+', 0.5, CLAY, 0.7); }
  haze(strip, ctx, { r0: base + 6, r1: base + 11, density: 0.4, seed: 16, ink: 0.4, hue: GOLD, run: [8, 24] });
}

// a pueblo: adobe tiers stacked and stepped back, with roof beams, doors, ladders and the windows it returns
function pueblo(strip, ctx, c, base, u, seed) {
  const tiers = 2 + (seed % 3), th = Math.max(3, Math.round(4.4 * u)), step = Math.max(3, Math.round(5 * u));
  let c0 = c, w = Math.round((30 + 16 * cellRand(seed, 1)) * u) + tiers * step;
  for (let k = 0; k < tiers; k++) {
    const top = base - (k + 1) * th, c1 = c0 + w - 1;
    strip.fill(c0, top, c1, top + th, 0.3, GOLD);
    for (let q = c0; q <= c1; q++) { plot(strip, ctx, q, top, '_', 0.7, GOLD, 0.9); if ((q - c0) % 3 === 1) plot(strip, ctx, q, top + 1, 'o', 0.55, CLAY, 0.8); }
    for (let r = top + 1; r <= top + th; r++) { plot(strip, ctx, c0, r, '|', 0.7, GOLD, 0.9); plot(strip, ctx, c1, r, '|', 0.7, GOLD, 0.9); }
    for (let q = c0 + 3; q < c1 - 2; q += 4 + Math.round(cellRand(q, seed + 2) * 3)) {
      if (k === 0 && cellRand(q, seed + 3) < 0.3) { plot(strip, ctx, q, top + th, '▓', 0.65, CLAY, 0.85); plot(strip, ctx, q, top + th - 1, '▓', 0.65, CLAY, 0.85); } else { plot(strip, ctx, q, top + 2, '■', 0.6, TEAL, 0.8); panes.push(strip.wrap(q), top + 2); }
    }
    const ladder = c0 + (k % 2 ? w - step + 1 : step - 2);
    for (let r = top - 2; r <= top + th - 1; r++) { plot(strip, ctx, ladder, r, '#', 0.65, CLAY, 0.9); }
    const cut = Math.round(step * (0.5 + cellRand(seed + k, 4)));
    c0 += cut; w -= cut + Math.round(step * (0.5 + cellRand(seed + k, 5)));
    if (w < 6) break;
  }
}

function paintMesas(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.mesas), plant = { ink: 0.6, tint: 0.8, solid: 0.24 };
  const land = tableland(strip, { base: base + 1, roll: 3, seed: 21, gap: [12, 46], height: [12 * u, 32 * u], width: [16 * u, 60 * u], most: 99 });
  rock(strip, ctx, land, { seed: 21, bed: 3, hue: CLAY, hue2: GOLD, sand: CLAY, ink: 0.6, tint: 0.8, solid: 0.4, fade: 34, texture: 0.5, grit: '.,·:-' });
  panes = [];
  land.rocks.forEach((m, n) => {
    if (m.spire) { // a hoodoo: a cap rock on the spire
      sprite(strip, ctx, m.c - 2, m.top - 2, [' ___ ', '(▒▒▒)'], { ink: 0.65, hue: GOLD, tint: 0.85, solid: 0.28 });
    } else if (m.w >= 9 && n % 2 === 0) { // an arch: the land behind shows through it
      const half = Math.round(m.w * 0.42), tall = Math.round(m.h * 0.62), foot = land.plain[m.c];
      for (let k = 0; k < tall; k++) {
        const reach = Math.round(half * Math.sqrt(1 - (k / tall) ** 2)), r = foot - 1 - k;
        erase(strip, m.c - reach, r, m.c + reach, r);
        plot(strip, ctx, m.c - reach - 1, r, k > tall * 0.7 ? '/' : '(', 0.65, CLAY, 0.85); plot(strip, ctx, m.c + reach + 1, r, k > tall * 0.7 ? '\\' : ')', 0.65, CLAY, 0.85);
      }
    }
  });
  scatter(strip, 23, 150, 230, (c, n) => {
    const flat = land.rocks.every((m) => Math.abs(m.c - c - 20) > m.w + m.h + 26);
    if (flat) pueblo(strip, ctx, c, land.plain[c] + 1, u, n * 5 + 1);
  });
  strew(strip, land.plain, 25, 5, 13, 3, Math.round(24 * u), (c, r, n, rnd) => {
    if (n % 4 === 0) boulder(strip, ctx, c, r, 4 + (n % 3) * 2, 2 + (n % 2), CLAY);
    else if (n % 4 === 3) ocotillo(strip, ctx, c, r, Math.round(6 * u) + 1, n, 0.6);
    else saguaro(strip, ctx, c, r, Math.round((5 + 6 * rnd) * u) + 2, 1, n * 7 + 3, plant);
  });
  haze(strip, ctx, { r0: base + 5, r1: base + 12, density: 0.3, seed: 28, ink: 0.4, hue: GOLD, run: [6, 20] });
}

function paintDunes(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.dunes), plant = { ink: 0.7, tint: 0.9, solid: 0.36 };
  const crest = ridge(strip, ctx, { base: base + 1, height: 14 * u, size: 58, seed: 31, ink: 0.65, hue: GOLD, tint: 0.85, solid: 0.36, fade: 34, texture: 0.3, floor: 0.6, glyphs: '.,·.' });
  for (let c = 0; c < strip.period; c++) { // the lee side of a crest lies in shade, and wind ripples follow the crest down the dune
    const lee = crest[strip.wrap(c + 3)] > crest[strip.wrap(c - 3)];
    for (let k = 1; k <= 9; k++) {
      const i = (crest[c] + k) * strip.period + c;
      if (lee) { strip.solid[i] *= 0.45 + 0.06 * k; strip.hue[i] = CLAY; if (cellRand(i, 32) < 0.5 - k * 0.04) plot(strip, ctx, c, crest[c] + k, '░', 0.5, CLAY, 0.8); }
    }
    for (let k = 1; k <= 6; k++) if (cellRand(c * 7 + k, 34) < 0.74 - k * 0.07) plot(strip, ctx, c, crest[c] + k * 4 + Math.round(1.5 * wrapNoise(c, strip.period, 36 + k, 9)), '~', 0.55, lee ? CLAY : GOLD, 0.8);
  }
  scatter(strip, 33, 16, 40, (c, n, rnd) => {
    if (n % 5 === 2) ocotillo(strip, ctx, c, crest[c] + 1, Math.round((12 + 6 * rnd) * u), n * 3 + 1, 0.7);
    else saguaro(strip, ctx, c, crest[c] + 2, Math.round((13 + 11 * rnd) * u), u > 0.85 && n % 3 ? 3 : 1, n * 11 + 5, plant);
  });
  strew(strip, crest, 35, 6, 15, 3, Math.round(24 * u), (c, r, n, rnd) => {
    if (n % 5 === 0) boulder(strip, ctx, c, r, 5 + (n % 4), 3 + (n % 2), CLAY);
    else if (n % 5 === 1) saguaro(strip, ctx, c, r, Math.round((7 + 5 * rnd) * u) + 1, 1, n * 13 + 1, plant);
    else if (n % 5 === 2) for (let q = 0; q < 5; q++) plot(strip, ctx, c + q, r - (q % 2), '%&#%&'[q], 0.65, SAGE, 0.85);
    else for (let q = 0, len = 6 + Math.round(10 * rnd); q < len; q++) plot(strip, ctx, c + q, r, q % 3 ? '~' : '-', 0.55, TEAL, 0.75);
  });
  road = base + Math.round(17 * u);
  erase(strip, 0, road - 1, strip.period - 1, road + 1);
  strip.fill(0, road - 1, strip.period - 1, road + 1, 0.3, TEAL);
  for (let c = 0; c < strip.period; c++) { plot(strip, ctx, c, road - 1, '_', 0.6, TEAL, 0.8); plot(strip, ctx, c, road + 1, c % 4 ? '=' : '-', 0.6, TEAL, 0.8); }
  const pole = Math.round(15 * u), span = 34;
  for (let c = 8; c + span <= strip.period; c += span) {
    for (let r = road - pole; r < road; r++) plot(strip, ctx, c, r, '|', 0.7, CLAY, 0.85);
    picture(strip, ctx, c - 2, road - pole, ['--+--'], 0.7, CLAY, 0.85);
    for (let q = 3; q < span - 2; q++) plot(strip, ctx, c + q, road - pole + 1 + Math.round(2.4 * Math.sin((Math.PI * q) / span)), '·', 0.65, CLAY, 0.85);
  }
}

// a wind pump: a lattice tower with a vane and the rim of a wheel (the blades turn in `live`), and a water tank beside it
function windPump(strip, ctx, c, base, h, rad) {
  for (let k = 0; k < h; k++) {
    const half = Math.round(1 + (k / h) * (h * 0.16)), r = base - h + k;
    plot(strip, ctx, c - half, r, '/', 0.75, TEAL, 0.9); plot(strip, ctx, c + half, r, '\\', 0.75, TEAL, 0.9);
    if (k % 4 === 3) for (let q = c - half + 1; q < c + half; q++) plot(strip, ctx, q, r, (q - c) % 2 ? '-' : 'x', 0.55, TEAL, 0.8);
  }
  const hub = base - h - 1;
  for (let a = 0; a < 40; a++) plot(strip, ctx, c + Math.round(Math.cos(a * 0.157) * rad * 1.6), hub + Math.round(Math.sin(a * 0.157) * rad), '·', 0.6, TEAL, 0.8);
  picture(strip, ctx, c + Math.round(rad * 1.6) + 1, hub, ['==>'], 0.7, CLAY, 0.9);
  wheels.push(c, hub, rad);
  const tw = Math.max(7, Math.round(h * 0.3)), th = Math.max(4, Math.round(h * 0.22)), tc = c - Math.round(h * 0.2) - tw - 3;
  sprite(strip, ctx, tc, base - th - 3, [`.${'-'.repeat(tw - 2)}.`, ...Array.from({ length: th }, (_, k) => `|${(k % 2 ? '=' : ':').repeat(tw - 2)}|`), `'${'-'.repeat(tw - 2)}'`], { ink: 0.7, hue: CLAY, tint: 0.9, solid: 0.34 });
  for (let r = base - 2; r <= base; r++) { plot(strip, ctx, tc + 1, r, '|', 0.7, TEAL, 0.85); plot(strip, ctx, tc + tw - 2, r, '|', 0.7, TEAL, 0.85); }
}

function paintGiants(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.giants), plant = { ink: 0.75, tint: 0.95, solid: 0.42 };
  const crest = ground(strip, ctx, { row: base + 1, bumps: 3.4 * u, size: 30, seed: 41, ink: 0.65, hue: CLAY, tint: 0.8, solid: 0.36, fade: 30, texture: 0.6, floor: 0.5, glyphs: '.,:;-·\'' });
  wheels = [];
  scatter(strip, 43, 26, 56, (c, n, rnd) => {
    const b = crest[c] + 1;
    switch (n % 8) {
      case 2: ocotillo(strip, ctx, c, b, Math.round((24 + 10 * rnd) * u), n * 3 + 2, 0.75); break;
      case 4: boulder(strip, ctx, c, b, Math.round((12 + 8 * rnd) * u), Math.round((8 + 4 * rnd) * u), CLAY, Math.round((7 + 6 * rnd) * u)); break;
      case 5: yucca(strip, ctx, c, b, Math.round((22 + 10 * rnd) * u), n, 0.75); break;
      case 7: windPump(strip, ctx, c, b, Math.round(38 * u), Math.max(3, Math.round(5.5 * u))); break;
      default: saguaro(strip, ctx, c, b, Math.round((34 + 20 * rnd) * u), Math.max(3, Math.round((4.4 + 3 * cellRand(n, 44)) * u)), n * 7 + 2, plant);
    }
  });
  strew(strip, crest, 45, 7, 16, 3, Math.round(22 * u), (c, r, n, rnd) => {
    switch (n % 5) {
      case 0: boulder(strip, ctx, c, r, 7 + (n % 4), 3 + (n % 2), n % 2 ? CLAY : GOLD); break;
      case 1: saguaro(strip, ctx, c, r, Math.round((8 + 6 * rnd) * u) + 2, 1, n * 3 + 7, plant); break;
      case 2: sprite(strip, ctx, c, r - 2, ['.-*-.', '(|||)', '(|||)'], { ink: 0.7, hue: SAGE, tint: 0.9, solid: 0.3 }); plot(strip, ctx, c + 2, r - 2, '*', 0.8, CLAY, 1, 0.12); break;
      case 3: for (let q = 0; q < 7; q++) plot(strip, ctx, c + q, r - (q % 3 === 1 ? 1 : 0), '%&#@%&#'[q], 0.7, SAGE, 0.9); break;
      default: yucca(strip, ctx, c, r, Math.round((7 + 4 * rnd) * u) + 2, n, 0.7);
    }
  });
}

function paintFloor(strip, ctx) {
  const u = Math.max(0.75, unit(ctx));
  floorCrest = ground(strip, ctx, { row: ctx.ground, bumps: 2.2, size: 26, seed: 51, ink: 0.65, hue: GOLD, tint: 0.8, solid: 0.38, fade: 12, texture: 0.5, floor: 0.6, glyphs: '.,:·\'' });
  const crest = floorCrest;
  floorStrip = strip;
  for (let r = ctx.ground + 3; r < strip.rows; r += 3) { // cracks in the dried earth
    scatter(strip, 52 + r, 5, 12, (c, n, rnd) => {
      const len = 2 + Math.round(rnd * 4);
      for (let q = 0; q < len; q++) plot(strip, ctx, c + q, r + (q === len - 1 ? 1 : 0), q === 0 ? '\\' : q === len - 1 ? '/' : '_', 0.65, CLAY, 0.85);
    });
  }
  scatter(strip, 55, 9, 22, (c, n, rnd) => {
    const b = crest[c];
    switch (n % 8) {
      case 0: { const w = 5 + Math.round(11 * rnd), tall = 1.2 + 2.8 * cellRand(n, 71); for (let q = 0; q < w; q++) for (let k = 0; k <= Math.round(tall * Math.sin((Math.PI * (q + 0.5)) / w)); k++) plot(strip, ctx, c + q, b - k, '%&#@'[(q + k * 3 + n) % 4], 0.7, SAGE, 0.9); break; }
      case 5: // a prickly pear: pads stacked on pads, some in flower
        for (let k = 0, pads = 4 + Math.round(4 * rnd); k < pads; k++) {
          const x = c + Math.round(cellRand(n * 9 + k, 72) * 8), y = b - Math.round(cellRand(n * 9 + k, 73) * 2.4 * u) - (k % 2);
          strip.fill(x, y, x + 1, y, 0.36, SAGE); plot(strip, ctx, x, y, '(', 0.75, SAGE, 0.95); plot(strip, ctx, x + 1, y, ')', 0.75, SAGE, 0.95);
          if (k % 3 === 0) plot(strip, ctx, x + (k % 2), y - 1, '*', 0.85, CLAY, 1, 0.15);
        }
        break;
      case 1: sprite(strip, ctx, c, b - Math.round(4 * u), [' .*. ', ...Array.from({ length: Math.round(4 * u) }, () => '(|:|)')], { ink: 0.75, hue: SAGE, tint: 0.95, solid: 0.34 }); plot(strip, ctx, c + 2, b - Math.round(4 * u), '*', 0.85, CLAY, 1, 0.15); break;
      case 2: boulder(strip, ctx, c, b + 1, 8 + (n % 5), 3 + (n % 3), CLAY); break;
      case 3: { const w = Math.round((12 + 10 * rnd) * u); sprite(strip, ctx, c, b - 1, [`(${'='.repeat(w)}o`, `(${'-'.repeat(w)}o`], { ink: 0.6, hue: TEAL, tint: 0.75, solid: 0.3 }); plot(strip, ctx, c + (w >> 1), b - 2, '/', 0.6, TEAL, 0.75); plot(strip, ctx, c + (w >> 1) + 1, b - 3, '/', 0.6, TEAL, 0.75); break; }
      case 4: yucca(strip, ctx, c, b, Math.round((9 + 5 * rnd) * u), n, 0.75); break;
      case 6: { // a run of an old fence
        const posts = 3 + Math.round(rnd * 3), tall = Math.round(6 * u);
        for (let p = 0; p < posts; p++) {
          const pc = c + p * 6, lean = p === posts - 1 && n % 2 ? 1 : 0;
          for (let k = 0; k < tall; k++) plot(strip, ctx, pc + (k > tall / 2 ? lean : 0), b - k, lean && k > tall / 2 ? '/' : '|', 0.75, CLAY, 0.9);
          if (p < posts - 1) for (let q = 1; q < 6; q++) { plot(strip, ctx, pc + q, b - tall + 2, '-', 0.6, CLAY, 0.8); plot(strip, ctx, pc + q, b - 2, q % 2 ? '-' : 'x', 0.6, CLAY, 0.8); }
        }
        break;
      }
      default: ocotillo(strip, ctx, c, b, Math.round((8 + 5 * rnd) * u), n * 5, 0.75);
    }
  });
  for (let r = ctx.ground + 2; r < strip.rows; r++) for (let c = 0; c < strip.period; c++) if (cellRand(r * strip.period + c, 58) < 0.04) plot(strip, ctx, c, r, cellRand(c + r, 59) < 0.5 ? 'o' : '•', 0.6, cellRand(c, 60 + r) < 0.5 ? CLAY : TEAL, 0.8);
}

// the hawk on the warm air, and the rays of the sun that flare at a solve
function liveSky(live, ctx) {
  const t = ctx.time;
  if (!ctx.still) {
    const a = t * 0.22;
    picture(live, ctx, skyStrip.col(ctx.width * 0.3) + Math.round(Math.cos(a) * 18), ctx.top + 5 + Math.round(Math.sin(a) * 3), HAWK[Math.floor(t * 0.7) % 3], 0.75, CLAY, 0.85);
  }
  if (devilAge < DEVIL_LIFE) {
    const u = devilAge / DEVIL_LIFE, reach = 6 + 26 * smooth(0, 0.4, u), env = smooth(0, 0.12, u) * smooth(1, 0.6, u);
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * 6.283 + u * 0.6;
      for (let j = 6; j < reach; j += 2) plot(live, ctx, sun.c + Math.round(Math.cos(a) * j * 1.6), sun.r + Math.round(Math.sin(a) * j), j % 4 ? '·' : '+', 0.7 * env, GOLD, 0.95, 0.5 * env);
    }
  }
}

// the freight train on the far plain, from the left edge of the screen to the right
function liveFar(live, ctx) {
  if (ctx.still || trainAge >= TRAIN_LIFE) return;
  const head = farStrip.col(0) - 8 + Math.round((trainAge / TRAIN_LIFE) * (ctx.cols + 80));
  sprite(live, ctx, head, track - 3, LOCO, { ink: 0.75, hue: TEAL, tint: 0.85, solid: 0.3 });
  for (let k = 1; k <= 9; k++) sprite(live, ctx, head - k * 7, track - 2, CAR, { ink: 0.7, hue: k % 3 ? CLAY : GOLD, tint: 0.85, solid: 0.3 });
  for (let k = 0; k < 4; k++) plot(live, ctx, head + 1 - k * 2, track - 4 - k, k % 2 ? 'o' : '°', 0.55, TEAL, 0.6);
}

// the windows of the pueblos glow and go dark over a few minutes; a solve lights them all
function liveMesas(live, ctx) {
  for (let k = 0; k < panes.length; k += 2) {
    const c = panes[k], r = panes[k + 1];
    if (ctx.solved > 0.5 || Math.sin(ctx.time * 0.05 + cellRand(c * 97 + r, 61) * 6.28) > 0.1) plot(live, ctx, c, r, '■', 0.75, GOLD, 0.95, ctx.dark ? 0.3 : 0.22);
  }
}

// the pickup on the road
function liveDunes(live, ctx) {
  const c = ctx.still ? Math.round(live.period * 0.12) : Math.floor(ctx.time * TRUCK_SPEED) % live.period;
  sprite(live, ctx, c, road - 3, TRUCK[ctx.still ? 0 : Math.floor(ctx.time * 5) % 2], { ink: 0.8, hue: TEAL, tint: 0.9, solid: 0.3 });
  if (!ctx.still) for (let k = 1; k < 5; k++) plot(live, ctx, c - k * 2, road - 1 - (k >> 1), k % 2 ? '.' : '°', 0.5, GOLD, 0.7);
}

// the blades of the wind pumps
function liveGiants(live, ctx) {
  for (let k = 0; k < wheels.length; k += 3) {
    const c = wheels[k], r = wheels[k + 1], rad = wheels[k + 2];
    for (let s = 0; s < 6; s++) {
      const a = ctx.time * 0.9 + (s * Math.PI) / 3, dx = Math.cos(a), dy = Math.sin(a), ch = Math.abs(dx) > 0.86 ? '-' : Math.abs(dy) > 0.86 ? '|' : dx * dy > 0 ? '\\' : '/';
      for (let j = 1; j < rad; j++) plot(live, ctx, c + Math.round(dx * j * 1.6), r + Math.round(dy * j), ch, 0.75, TEAL, 0.9);
    }
    plot(live, ctx, c, r, 'o', 0.85, CLAY, 1, 0.2);
  }
}

// the tumbleweed that a finished entry rolls along the foreground
function liveFloor(live, ctx) {
  if (weedAge >= WEED_LIFE || floorCrest.length !== live.period) return;
  const u = weedAge / WEED_LIFE, c = floorStrip.col(weedX) + Math.round(u * 46), hop = Math.round(Math.abs(Math.sin(u * 9.4)) * 3 * (1 - u)), r = floorCrest[live.wrap(c)] - 1 - hop, turn = Math.floor(weedAge * 12);
  picture(live, ctx, c - 2, r - 2, [` ${'@#%&'[turn % 4]}${'#%&@'[turn % 4]}${'%&@#'[turn % 4]} `, `${'&@#%'[turn % 4]}${'%#@&'[turn % 4]}${'#&%@'[turn % 4]}${'@%&#'[turn % 4]}${'&#@%'[turn % 4]}`, ` ${'#%@&'[turn % 4]}${'&@%#'[turn % 4]}${'%&#@'[turn % 4]} `], 0.85, GOLD, 0.95, 0.12);
}

function dust(ctx, x, y, n, vx, rise) {
  for (let i = 0; i < n; i++) { const k = ++seq; ctx.emit({ x: x + (cellRand(k, 1) - 0.5) * ctx.cell * 8, y: y - cellRand(k, 2) * ctx.cell * 2, vx: vx * (0.5 + cellRand(k, 3)), vy: -rise * (0.4 + cellRand(k, 4)), hue: k % 3 ? GOLD : CLAY, life: 0, span: 0.9 + 0.5 * cellRand(k, 5), puff: true }); }
}

/**
 * The scene of Clay.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'day-clay',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'far', depth: DEPTH.far, period: PERIOD.far, paint: paintFar, live: liveFar },
    { id: 'mesas', depth: DEPTH.mesas, period: PERIOD.mesas, paint: paintMesas, live: liveMesas },
    { id: 'dunes', depth: DEPTH.dunes, period: PERIOD.dunes, paint: paintDunes, live: liveDunes },
    { id: 'giants', depth: DEPTH.giants, period: PERIOD.giants, paint: paintGiants, live: liveGiants },
    { id: 'floor', depth: 1, period: PERIOD.floor, paint: paintFloor, live: liveFloor },
  ],

  lift: (ctx) => [{ r0: ctx.ground - 2, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') dust(ctx, Number.isFinite(d.x) ? d.x : ctx.width / 2, yOf(ctx, ctx.ground), 7, 14, 34);
    else if (kind === 'word') { weedAge = 0; weedX = ctx.width * (0.1 + 0.6 * cellRand(++seq, 6)); }
    else if (kind === 'check' || kind === 'reveal') {
      gustAge = 0;
      for (let i = 0; i < 60; i++) { const k = ++seq; ctx.emit({ x: -cellRand(k, 1) * ctx.width * 0.5, y: ctx.height * (0.12 + 0.86 * cellRand(k, 2)), vx: ctx.width * (0.9 + 0.5 * cellRand(k, 3)), vy: (cellRand(k, 4) - 0.5) * 20, hue: k % 3 ? GOLD : CLAY, life: 0, span: GUST_LIFE, puff: true }); }
    } else if (kind === 'solve') { devilAge = 0; burstAt = 0; }
  },

  busy: () => weedAge < WEED_LIFE || gustAge < GUST_LIFE || devilAge < DEVIL_LIFE || trainAge < TRAIN_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time;
    weedAge += dt; gustAge += dt; devilAge += dt; trainAge += dt;
    if (ctx.still) return;
    if (trainAge > TRAIN_LIFE && t >= trainAt) { trainAge = 0; trainCount++; trainAt = t + TRAIN_LIFE + TRAIN_EVERY * (0.7 + 0.6 * cellRand(trainCount, 9)); }
    if (devilAge >= DEVIL_LIFE) return;
    const u = devilAge / DEVIL_LIFE, env = smooth(0, 0.08, u) * smooth(1, 0.92, u), cx = Math.round(-6 + u * (ctx.cols + 12)), tall = Math.round(30 * unit(ctx)) + 6, turn = Math.floor(devilAge * 14);
    for (let k = 0; k < tall; k++) { // the dust devil: a funnel that widens upward and leans as it runs
      const half = 1 + Math.round(k * 0.22 + Math.sin(k * 0.7 + devilAge * 9) * 1.2), mid = cx + Math.round(Math.sin(k * 0.3 + devilAge * 5) * 2 - k * 0.15);
      for (let q = -half; q <= half; q++) plot(layer, ctx, mid + q, ctx.ground - k, (q + k + turn) % 3 ? SPIN[(q + k + turn) & 3] : '%', 0.9 * env, (q + k) % 3 ? GOLD : CLAY, 0.95 * env, (0.2 + 0.3 * (k / tall)) * env);
    }
    if (devilAge >= burstAt) {
      burstAt = devilAge + 0.17;
      const k = ++seq, x = ctx.width * (0.08 + 0.84 * cellRand(k, 1)), y = yOf(ctx, ctx.top + 3 + Math.round(9 * cellRand(k, 2)));
      for (let i = 0; i < 28; i++) { const a = (i / 28) * 6.283, v = 34 + 40 * cellRand(k + i, 3); ctx.emit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, hue: HUES[(i + k) & 3], life: 0, spark: true }); }
      dust(ctx, cx * ctx.cell, yOf(ctx, ctx.ground), 3, -20, 30);
    }
  },

  particles: {
    max: MAX_SAND,
    rate: 6,
    spawn(ctx) {
      const n = ++spawned, first = spawned <= MAX_SAND;
      return { x: first ? cellRand(n, 1) * ctx.width : -4, y: ctx.height * (0.2 + 0.78 * cellRand(n, 2) ** 0.7), vx: 16 + 22 * cellRand(n, 3), ph: cellRand(n, 4) * 6.28, hue: n % 4 === 0 ? CLAY : GOLD, life: 0 };
    },
    step(p, dt, ctx) {
      p.life += dt;
      if (p.spark) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 22 * dt; return p.life < 1.6; }
      if (p.puff) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 16 * dt; return p.life < p.span; }
      p.x += p.vx * dt; p.y += Math.sin(p.life * 1.3 + p.ph) * 4 * dt;
      return p.x < ctx.width + 8;
    },
    sprite(p, ctx) {
      if (p.spark) return [p.life < 0.9 ? '●' : '·', 0.7 * (1 - p.life / 1.6), 0.9, ctx.dark ? 0.5 : 0.3, p.hue];
      if (p.puff) return [p.life < p.span * 0.5 ? '°' : '·', 0.65 * (1 - p.life / p.span), 0.85, 0, p.hue];
      return [Math.sin(p.life * 0.9 + p.ph) > 0.3 ? '-' : '·', 0.4, 0.75, 0, p.hue];
    },
  },
};
