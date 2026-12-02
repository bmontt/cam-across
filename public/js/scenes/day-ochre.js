// ── day-ochre ── farm country at harvest under a blue sky, seen from the side in six layers ──────
// One wide country from the sky down to the wheat at the viewer's feet. The sky thickens toward the horizon
// and holds rounded clouds, a gold sun and a few crows. Far green hills carry small woods, a church and
// hamlets. In front of them lies the farm: slopes cut into fields of wheat, pasture, poppies and ploughed
// earth between hedge lines, with barns, silos and farmhouses, a tower windmill whose sails turn, a hay cart
// on the road, and a striped balloon that hangs high over it. Nearer runs a lane behind a fence, with oaks,
// poplars, haystacks and a scarecrow, and a tractor that drives along it. Then the verge: big oaks, tall
// poplars, round bales, and wind pumps whose lattice towers rise a third of the page and whose wheels spin.
// Along the bottom stands the wheat itself, with sunflowers, poppies and lengths of fence; wind rolls through
// its heads. Every layer drifts sideways at its own speed, the far ones slowest, and wraps. Chaff floats
// over the page, and now and then a flock of crows crosses the sky. A typed letter parts the wheat under its
// column, a finished across entry sends a gust along the fields and a down entry lets chaff fall, Check and
// Reveal spin the sails, and a solve rolls a bright wave through every field while chaff of all four accents
// lifts into the sky, the sun throws rays and the sails race; the sunflowers then stay lit. Reduced motion shows the country
// without drift.
import { cellRand } from '../ascii.js';
import { smooth, plot, yOf, baseRow, unit, wrapNoise, ridge, ground, treeline, scatter, celestial, sprite } from './kit.js';

const GOLD = 0.2, BLUE = 0.5, RED = 0.7, GREEN = 0.9; // the accents of the day: wheat and sun, sky and metal, barns and poppies, leaves
const HUES = [GOLD, BLUE, RED, GREEN];
const DEPTH = { hills: 0.14, farm: 0.36, lane: 0.6, verge: 0.82 };
const PERIOD = { hills: 520, farm: 560, lane: 480, verge: 460, wheat: 380 }; // the least width of each strip in cells
const STEP_LIFE = 1.3, GUST_LIFE = 2.2, WAVE_LIFE = 2.8, FLOCK_LIFE = 50, FLOCK_EVERY = 70; // seconds
const MAX_CHAFF = 80;
const SUN_AT = 0.68; // where the sun stands in the sky strip, as a share of the screen's columns
const CROPS = [[GOLD, '"\';:'], [GREEN, ',.·'], [GOLD, '|;:\''], [RED, '*·.,'], [GOLD, '=-'], [GREEN, ';,"']]; // a field's accent and the glyphs of its texture

let seq = 0, spawned = 0, stepAge = 9, stepX = 0, gustAge = 9, waveAge = 9, waveAt = 0, flockAge = 999, flockAt = 30, flockCount = 0, turn = 0.4, spin = 1;
let mill = { c: 0, r: 0, len: 6 }, pumps = [], burner = { c: 0, r: 0 }, crests = { farm: null, lane: null, verge: null }, stalks = new Int8Array(0), heads = new Int16Array(0), wheatRow = 0;

// the lowest ground under a thing `w` cells wide, so that it never floats
const foot = (crest, c, w) => { let b = 0; for (let q = c; q < c + w; q++) b = Math.max(b, crest[((q % crest.length) + crest.length) % crest.length]); return b; };

// a soft round mass (a crown, a cloud, a haystack): the rows of a seeded ellipse, each a body with edge strokes and a sparse texture
function blob(strip, ctx, c, r, rx, ry, seed, o) {
  for (let dr = -ry; dr <= (o.flat ? 0 : ry); dr++) {
    const half = Math.max(1, Math.round(rx * Math.sqrt(1 - (dr / (ry + 0.6)) ** 2) * (0.78 + 0.3 * cellRand(dr + 64, seed)))), mid = c + Math.round((cellRand(dr + 64, seed + 1) - 0.5) * rx * 0.3);
    strip.fill(mid - half, r + dr, mid + half, r + dr, o.solid, o.hue);
    for (let q = mid - half; q <= mid + half; q++) {
      if (q === mid - half || q === mid + half) plot(strip, ctx, q, r + dr, q < mid ? '(' : ')', o.ink, o.hue, o.tint);
      else if (cellRand(q * 37 + dr, seed + 2) < o.density) plot(strip, ctx, q, r + dr, o.fill[Math.floor(cellRand(q * 41 + dr, seed + 3) * o.fill.length)], o.ink * 0.8, o.hue, o.tint * 0.85);
    }
  }
}

// an oak: a trunk with two boughs and a wide crown, each one different
function oak(strip, ctx, c, base, h, seed) {
  const trunk = Math.round(h * 0.38), wide = h > 12 ? 1 : 0;
  for (let k = 1; k <= trunk; k++) { strip.fill(c, base - k, c + wide, base - k, 0.3, GOLD); plot(strip, ctx, c, base - k, '|', 0.7, GOLD, 0.7); if (wide) plot(strip, ctx, c + 1, base - k, '|', 0.6, GOLD, 0.6); }
  plot(strip, ctx, c - 1, base - trunk, '\\', 0.65, GOLD, 0.7); plot(strip, ctx, c + wide + 1, base - trunk, '/', 0.65, GOLD, 0.7);
  blob(strip, ctx, c, base - trunk - Math.round(h * 0.3), Math.round(h * (0.36 + 0.2 * cellRand(seed, 91))), Math.round(h * 0.32), seed, { ink: 0.65, hue: GREEN, tint: 0.85, solid: 0.26, density: 0.4, fill: '░▒%&░' });
}

// a poplar: a tall narrow crown on a short trunk
function poplar(strip, ctx, c, base, h, seed) {
  plot(strip, ctx, c, base - 1, '|', 0.7, GOLD, 0.7); plot(strip, ctx, c, base - 2, '|', 0.7, GOLD, 0.7);
  blob(strip, ctx, c, base - 2 - Math.round(h * 0.47), Math.max(1, Math.round(h * 0.1)), Math.round(h * 0.47), seed, { ink: 0.65, hue: GREEN, tint: 0.85, solid: 0.26, density: 0.5, fill: '░▒|' });
}

// a building with a pitched roof: walls `tall` rows high, a roof that rises a row for every two cells, a door and a loft window
function gable(strip, ctx, c, base, w, tall, wall, roof, glyph) {
  const rise = Math.ceil(w / 4);
  for (let k = 0; k < rise; k++) {
    const inset = (rise - k) * 2 - 1;
    sprite(strip, ctx, c + inset, base - tall - rise + k, [`/${'▓'.repeat(Math.max(0, w - 2 * inset - 2))}\\`], { ink: 0.7, hue: roof, tint: 0.9, solid: 0.3 });
  }
  for (let k = 0; k < tall; k++) sprite(strip, ctx, c, base - tall + k, [`|${glyph.repeat(w - 2)}|`], { ink: 0.6, hue: wall, tint: 0.8, solid: 0.28 });
  plot(strip, ctx, c + (w >> 1), base - 1, 'X', 0.75, roof, 0.9); plot(strip, ctx, c + (w >> 1), base - tall, '■', 0.75, GOLD, 0.95, 0.2);
}

// the fields of a slope: strips that follow the crest, each cut into plots with a crop of their own, divided by hedge lines
function fields(strip, ctx, crest, seed, band) {
  const P = strip.period;
  for (let c = 0; c < P; c++) {
    const wob = 4 * (wrapNoise(c, P, seed, 40) - 0.5);
    for (let r = crest[c] + 2; r < strip.rows; r++) {
      const d = r - crest[c] + wob, k = Math.floor(d / band), i = r * P + c;
      const plotW = 34 + Math.round(40 * cellRand(k, seed + 1)), [hue, tex] = CROPS[Math.floor(cellRand(k * 31 + Math.floor((c + d * 1.5 + k * 17) / plotW), seed + 2) * CROPS.length)];
      strip.hue[i] = hue;
      if (Math.floor((d - 1) / band) < k) { if (cellRand(i, seed + 3) < 0.7) plot(strip, ctx, c, r, '%&;'[i % 3], 0.6, GREEN, 0.8); continue; }
      if ((tex === '=-' ? r % 2 === 0 : cellRand(i, seed + 4) < 0.42)) plot(strip, ctx, c, r, tex[Math.floor(cellRand(i, seed + 5) * tex.length)], 0.5, hue, 0.75);
    }
  }
}

function paintSky(strip, ctx) {
  const u = unit(ctx), horizon = baseRow(ctx, DEPTH.hills) + 2, P = strip.period;
  for (let r = ctx.top; r < horizon; r++) {
    const e = (r - ctx.top) / Math.max(1, horizon - ctx.top);
    for (let c = 0; c < P; c++) if (cellRand(r * P + c, 3) < 0.05 + 0.2 * e * e) { const i = r * P + c; strip.amp[i] = 0.06 + 0.08 * e; strip.hue[i] = BLUE; strip.tint[i] = 0.7; }
  }
  scatter(strip, 5, 18, 44, (c, n, rnd) => Math.abs(c - ctx.cols * SUN_AT) > 30 && blob(strip, ctx, c, ctx.top + 3 + Math.round(cellRand(n, 6) * Math.max(0, horizon - ctx.top - 10)), Math.round((7 + 12 * rnd) * u), 2 + (n % 2), 7 + n, { ink: 0.6, hue: BLUE, tint: 0.8, solid: 0.14, density: 0.3, fill: '∘·°', flat: true }));
  celestial(strip, ctx, { c: Math.round(ctx.cols * SUN_AT), r: ctx.top + 6, radius: Math.round(4 * u), hue: GOLD, hot: ctx.dark ? 0.4 : 0.5, halo: 6 });
}

function paintHills(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.hills);
  const crest = ridge(strip, ctx, { base: base + 1, height: Math.max(12 * u, base - ctx.bottom + 6), size: 46, seed: 11, ink: 0.55, hue: GREEN, tint: 0.8, solid: 0.18, fade: 30, texture: 0.45, floor: 0.5, glyphs: ':.·,' });
  treeline(strip, ctx, { base: crest, seed: 12, spacing: [2, 15], height: [2, Math.max(3, Math.round(5 * u))], kind: 'round', ink: 0.55, hue: GREEN, tint: 0.8, solid: 0.2 });
  scatter(strip, 13, 44, 96, (c, n) => {
    const b = foot(crest, c, 8);
    if (n % 3 === 0) sprite(strip, ctx, c, b - 5, ['  +', '  ^', ' /■\\__', ' |■|▒▒\\', ' |■|▒▒|'], { ink: 0.6, hue: RED, tint: 0.85, solid: 0.24 });
    else sprite(strip, ctx, c, b - 2, n % 3 === 1 ? [' /\\  _/\\', ' |■|/▒|■|'] : ['/▒\\_ /\\', '|■▒▒||■|'], { ink: 0.6, hue: n % 2 ? GOLD : RED, tint: 0.85, solid: 0.24 });
  });
}

// the tower windmill: a tapered tower with a cap and a door; its sails are drawn by `liveFarm`
function tower(strip, ctx, c, base, h) {
  for (let k = 0; k < h; k++) {
    const half = 2 + Math.floor((k / h) * 3), r = base - h + k;
    sprite(strip, ctx, c - half, r, [`/${(k % 4 === 2 ? '▒' : '░').repeat(2 * half - 1)}\\`], { ink: 0.65, hue: GOLD, tint: 0.8, solid: 0.28 });
    if (k % 5 === 3) plot(strip, ctx, c, r, '■', 0.75, BLUE, 0.9);
  }
  sprite(strip, ctx, c - 2, base - h - 2, [' _^_ ', '/▓▓▓\\'], { ink: 0.7, hue: RED, tint: 0.9, solid: 0.3 });
  plot(strip, ctx, c, base - 1, 'X', 0.75, RED, 0.9);
}

function paintFarm(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.farm), P = strip.period;
  const crest = crests.farm = ridge(strip, ctx, { base: base + 2, height: 8 * u, size: 54, seed: 21, ink: 0.6, hue: GOLD, tint: 0.8, solid: 0.2, fade: 44, foot: 0.6, texture: 0 });
  fields(strip, ctx, crest, 22, Math.round(6 * u) + 3);
  treeline(strip, ctx, { base: crest, seed: 23, spacing: [4, 22], height: [Math.round(3 * u) + 1, Math.round(7 * u) + 1], kind: 'round', ink: 0.6, hue: GREEN, tint: 0.85, solid: 0.24 });
  const mc = Math.round(P * 0.22), mh = Math.round(15 * u) + 3, mb = foot(crest, mc - 4, 9);
  scatter(strip, 24, 70, 130, (c, n, rnd) => {
    if (Math.abs(c - mc) < 30) return;
    const w = 9 + Math.round(6 * rnd), tall = 3 + (n % 2), b = foot(crest, c, w + 14);
    gable(strip, ctx, c, b, w, tall, RED, RED, '▒');
    const silo = tall + 3 + (n % 3);
    for (let s = 0; s <= n % 2; s++) sprite(strip, ctx, c + w + 1 + s * 5, b - silo, [' __ ', '(▒▒)', ...Array.from({ length: silo - 2 }, () => '|▒▒|')], { ink: 0.6, hue: BLUE, tint: 0.85, solid: 0.26 });
    if (n % 2) gable(strip, ctx, c - 9, b, 7, 2, GOLD, RED, '░');
  });
  tower(strip, ctx, mc, mb, mh);
  mill = { c: mc, r: mb - mh - 1, len: Math.round(10 * u) + 2 };
  // the balloon over the farm: an envelope in stripes of two accents, lines and a basket
  const bc = Math.round(P * 0.62), br = ctx.top + 5, rx = Math.round(5 * u) + 2;
  blob(strip, ctx, bc, br, rx, Math.round(rx * 0.8), 28, { ink: 0.7, hue: RED, tint: 0.9, solid: 0.26, density: 0.9, fill: '▒' });
  for (let q = -rx; q <= rx; q++) if (((q + 40) >> 1) % 2) for (let r = br - rx; r <= br + rx; r++) { const i = r * P + strip.wrap(bc + q); if (r >= 0 && strip.solid[i] > 0 && strip.hue[i] === Math.fround(RED)) strip.hue[i] = GOLD; }
  const under = br + Math.round(rx * 0.8);
  sprite(strip, ctx, bc - 2, under + 1, ['\\   /', ' \\ / ', ' [■] '], { ink: 0.7, hue: GOLD, tint: 0.9, solid: 0 });
  burner = { c: bc, r: under + 1 };
}

function paintLane(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.lane), P = strip.period;
  const crest = crests.lane = ridge(strip, ctx, { base: base + 2, height: 6 * u, size: 60, seed: 31, ink: 0.65, hue: GOLD, tint: 0.85, solid: 0.24, fade: 44, foot: 0.6, texture: 0 });
  fields(strip, ctx, crest, 32, Math.round(8 * u) + 3);
  for (let c = 0; c < P; c++) plot(strip, ctx, c, crest[c] - 1, c % 6 === 0 ? '+' : '=', 0.6, GOLD, 0.8);
  for (let c = 0; c < P; c += 6) plot(strip, ctx, c, crest[c], '|', 0.6, GOLD, 0.8);
  scatter(strip, 33, 22, 52, (c, n, rnd) => {
    const b = crest[c], kind = Math.floor(cellRand(n, 34) * 5);
    if (kind === 0) oak(strip, ctx, c, b, Math.round((15 + 9 * rnd) * u) + 3, 300 + n);
    else if (kind === 1) blob(strip, ctx, c, b, Math.round((5 + 4 * rnd) * u) + 2, Math.round((4 + 3 * rnd) * u) + 2, 320 + n, { ink: 0.65, hue: GOLD, tint: 0.9, solid: 0.3, density: 0.6, fill: '/|\\\'"', flat: true });
    else if (kind === 2) for (let k = 0; k < 2 + (n % 3); k++) poplar(strip, ctx, c + k * 5, crest[strip.wrap(c + k * 5)], Math.round((16 + 8 * cellRand(n * 7 + k, 35)) * u) + 4, 340 + n * 5 + k);
    else if (kind === 3) sprite(strip, ctx, c, b - 6, ['  ▲  ', ' (o) ', '--█--', '  █  ', ' / \\ ', '  |  '], { ink: 0.7, hue: n % 2 ? RED : BLUE, tint: 0.9, solid: 0.26 });
    else { for (let k = 1; k <= Math.round(9 * u) + 3; k++) plot(strip, ctx, c, b - k, '|', 0.6, GOLD, 0.7); sprite(strip, ctx, c - 2, b - Math.round(9 * u) - 4, ['--+--'], { ink: 0.6, hue: GOLD, tint: 0.7, solid: 0 }); }
  });
}

// a wind pump: a lattice tower that narrows to the top, a wheel of blades and a tail vane; the wheel turns in `liveVerge`
function pump(strip, ctx, c, base, h) {
  for (let k = 0; k < h; k++) {
    const half = Math.round(1 + (k / h) * 4), r = base - h + k;
    plot(strip, ctx, c - half, r, half > 1 && k % 3 ? '/' : '|', 0.75, BLUE, 0.9); plot(strip, ctx, c + half, r, half > 1 && k % 3 ? '\\' : '|', 0.75, BLUE, 0.9);
    if (k % 4 === 3) for (let q = -half + 1; q < half; q++) plot(strip, ctx, c + q, r, (q + k) % 2 ? 'x' : '-', 0.55, BLUE, 0.8);
  }
  sprite(strip, ctx, c + 5, base - h - 1, ['=>'], { ink: 0.7, hue: RED, tint: 0.9, solid: 0.2 });
  for (let q = 1; q < 5; q++) plot(strip, ctx, c + q, base - h - 1, '-', 0.65, BLUE, 0.85);
  pumps.push({ c, r: base - h - 1 });
}

function paintVerge(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.verge), P = strip.period;
  pumps = [];
  const crest = crests.verge = ridge(strip, ctx, { base: base + 1, height: 4 * u, size: 50, seed: 41, ink: 0.65, hue: GREEN, tint: 0.85, solid: 0.26, fade: 30, foot: 0.7, texture: 0.6, floor: 0.6, glyphs: ',.;\'"' });
  scatter(strip, 42, 5, 16, (c, n, rnd) => { const r = crest[c] + 2 + Math.round(rnd * 14 * u); plot(strip, ctx, c, r, '*', 0.75, RED, 0.95, 0.15); plot(strip, ctx, c, r + 1, '|', 0.5, GREEN, 0.7); if (n % 2) plot(strip, ctx, c + 2, r + 1, '*', 0.7, n % 4 === 1 ? GOLD : RED, 0.9); });
  scatter(strip, 43, 30, 70, (c, n, rnd) => {
    const b = crest[c] + 1, kind = n % 5;
    if (kind === 0) pump(strip, ctx, c, b, Math.round((34 + 8 * rnd) * u) + 4);
    else if (kind === 1 || kind === 3) oak(strip, ctx, c, b, Math.round((24 + 12 * rnd) * u) + 4, 400 + n);
    else if (kind === 2) for (let k = 0; k < 2 + (n % 2); k++) { const w = Math.round((5 + 2 * cellRand(n + k, 44)) * u) + 3; sprite(strip, ctx, c + k * (w + 3), b - 3 - (k % 2), [` ${'_'.repeat(w - 2)} `, `(${'@'.repeat(w - 2)})`, `(${'@'.repeat(w - 2)})`, ` ${'"'.repeat(w - 2)} `], { ink: 0.7, hue: GOLD, tint: 0.9, solid: 0.3 }); }
    else for (let k = 0; k < 3; k++) poplar(strip, ctx, c + k * 7, crest[strip.wrap(c + k * 7)] + 1, Math.round((26 + 14 * cellRand(n * 3 + k, 45)) * u) + 4, 440 + n * 5 + k);
  });
}

function paintWheat(strip, ctx) {
  const P = strip.period, lit = ctx.solved > 0.5 ? 0.45 : 0.15;
  wheatRow = ctx.ground;
  ground(strip, ctx, { row: wheatRow, bumps: 1, size: 24, seed: 51, ink: 0.65, hue: GOLD, tint: 0.85, solid: 0.3, fade: 12, texture: 0.85, floor: 0.7, glyphs: '|;:\'"|' });
  stalks = new Int8Array(P); heads = new Int16Array(P).fill(wheatRow);
  for (let c = 0; c < P; c++) {
    if (cellRand(c, 52) < 0.3) continue;
    const h = stalks[c] = 2 + Math.round(5 * wrapNoise(c, P, 53, 9) + 2 * cellRand(c, 54));
    for (let k = 0; k < h; k++) plot(strip, ctx, c, wheatRow - k, '|', 0.6, GOLD, 0.8);
    plot(strip, ctx, c, wheatRow - h, '"\';'[c % 3], 0.75, GOLD, 0.95);
    heads[c] = wheatRow - h;
  }
  scatter(strip, 55, 12, 40, (c, n, rnd) => {
    const kind = n % 4, h = 7 + Math.round(8 * rnd);
    if (kind === 3) { for (let q = 0; q < 14; q++) { plot(strip, ctx, c + q, wheatRow - 4, '=', 0.7, BLUE, 0.85); plot(strip, ctx, c + q, wheatRow - 2, '=', 0.7, BLUE, 0.85); if (q % 6 === 0) for (let k = 0; k <= 5; k++) plot(strip, ctx, c + q, wheatRow - k, '|', 0.75, BLUE, 0.9); } return; }
    if (kind === 1) { for (let q = 0; q < 3; q++) { const s = 3 + Math.round(4 * cellRand(n * 5 + q, 56)); for (let k = 0; k < s; k++) plot(strip, ctx, c + q * 3, wheatRow - k, '|', 0.6, GREEN, 0.8); plot(strip, ctx, c + q * 3, wheatRow - s, '*', 0.8, RED, 1, 0.2); } return; }
    for (let k = 0; k < h; k++) plot(strip, ctx, c, wheatRow - k, '|', 0.7, GREEN, 0.9);
    plot(strip, ctx, c - 1, wheatRow - Math.round(h * 0.4), '<', 0.65, GREEN, 0.85); plot(strip, ctx, c + 1, wheatRow - Math.round(h * 0.65), '>', 0.65, GREEN, 0.85);
    sprite(strip, ctx, c - 2, wheatRow - h - 2, rnd > 0.5 ? [' *** ', '*(@)*', ' *** '] : [' * ', '*@*', ' * '].map((row) => ` ${row} `), { ink: 0.8, hue: GOLD, tint: 1, hot: lit, solid: 0.3 });
    plot(strip, ctx, c, wheatRow - h - 1, '@', 0.8, RED, 0.95);
  });
}

// crows that wheel under the clouds, and now and then a flock that crosses the whole sky
function liveSky(live, ctx) {
  const t = ctx.time, P = live.period;
  for (let g = 0; g < 4; g++) plot(live, ctx, Math.floor(t * (1.2 + 0.3 * g) + g * 97) % P, ctx.top + 3 + g * 2 + Math.round(1.5 * Math.sin(t * 0.3 + g)), Math.sin(t * 3 + g) > 0 ? '^' : '~', 0.8, RED, 0.6);
  if (flockAge >= FLOCK_LIFE) return;
  const u = flockAge / FLOCK_LIFE, env = smooth(0, 0.05, u) * smooth(1, 0.95, u);
  for (let k = 0; k < 14; k++) plot(live, ctx, Math.floor(u * P) - (k >> 1) * 3 - (k % 2), ctx.top + 4 + (k % 2 ? 1 : -1) * (k >> 1) + Math.round(Math.sin(t + k)), Math.sin(t * 4 + k) > 0 ? '^' : '~', 0.9 * env, GOLD, 0.5 * env);
}

// one arm of a wheel from a hub, in the stroke that fits its direction
function arm(live, ctx, c, r, a, from, len, ink, hue, hot) {
  const dx = Math.cos(a), dy = Math.sin(a), ch = Math.abs(dx) > 0.92 ? '-' : Math.abs(dy) > 0.92 ? '|' : dx * dy > 0 ? '\\' : '/';
  for (let q = from; q <= len; q++) plot(live, ctx, c + Math.round(dx * q), r + Math.round(dy * q), ch, ink, hue, 0.9, hot);
}

// the sails of the mill, the burner of the balloon, the hay cart, and the bright wave of a solve along the crest
function liveFarm(live, ctx) {
  const t = ctx.time, P = live.period;
  for (let s = 0; s < 4; s++) {
    const a = turn + s * Math.PI / 2;
    arm(live, ctx, mill.c, mill.r, a, 1, mill.len, 0.8, GOLD, 0);
    arm(live, ctx, mill.c + Math.round(-Math.sin(a) * 1.5), mill.r + Math.round(Math.cos(a) * 1.5), a, Math.round(mill.len * 0.35), mill.len, 0.6, RED, 0);
  }
  plot(live, ctx, mill.c, mill.r, '●', 0.85, RED, 1, 0.2);
  plot(live, ctx, burner.c, burner.r, '^', 0.8, GOLD, 1, 0.3 + 0.3 * Math.max(0, Math.sin(t * 0.9)));
  const c = P - 1 - (Math.floor(t * 0.7) % P);
  sprite(live, ctx, c, crests.farm[c] - 2, [' ▒▒▒ ', 'o===o'], { ink: 0.75, hue: GOLD, tint: 0.9, solid: 0 });
  swell(live, ctx, crests.farm, 0);
}

// the gust of a finished entry and the wave of a solve: bright heads along a crest, round the screen column where the front stands
function swell(live, ctx, crest, drop) {
  const wave = waveAge < WAVE_LIFE ? waveAge / WAVE_LIFE : gustAge < GUST_LIFE ? gustAge / GUST_LIFE : -1;
  if (wave < 0) return;
  const c0 = live.col(wave * ctx.width), strong = waveAge < WAVE_LIFE;
  for (let q = -14; q <= 14; q++) {
    const c = live.wrap(c0 + q), e = 1 - Math.abs(q) / 15;
    plot(live, ctx, c, crest[c] + drop - (e > 0.6 ? 1 : 0), q % 3 ? '~' : '"', 0.8 * e, GOLD, 0.95, (strong ? 0.6 : 0.25) * e);
  }
}

function liveLane(live, ctx) {
  const c = Math.floor(ctx.time * 1.3) % live.period;
  sprite(live, ctx, c, crests.lane[c] - 4, ['  _▒▒_', ' |▒▒▒▒|', 'O=▒▒▒=O', 'O    O'], { ink: 0.8, hue: RED, tint: 0.95, solid: 0 });
  swell(live, ctx, crests.lane, -2);
}

function liveVerge(live, ctx) {
  for (const p of pumps) {
    for (let s = 0; s < 6; s++) arm(live, ctx, p.c, p.r, turn * 2.2 + p.c + s * Math.PI / 3, 1, 4, 0.75, BLUE, 0);
    plot(live, ctx, p.c, p.r, '●', 0.85, RED, 1, 0.2);
  }
  swell(live, ctx, crests.verge, 0);
}

// wind through the heads of the wheat, the stalks that part under a typed letter, and the wave of a solve
function liveWheat(live, ctx) {
  const t = ctx.time, P = live.period, step = stepAge < STEP_LIFE ? 1 - stepAge / STEP_LIFE : 0, c0 = step ? live.col(stepX) : 0;
  for (let c = 0; c < P; c++) {
    const h = stalks[c];
    if (!h) continue;
    const near = step ? Math.min(Math.abs(c - c0), P - Math.abs(c - c0)) : 99;
    if (near < 7) { plot(live, ctx, c, wheatRow - h, '·', 0.2, GOLD, 0.5); plot(live, ctx, c, wheatRow - h + 1 + Math.round(step * 2), (c - c0 + P) % P < P / 2 ? '/' : '\\', 0.8, GOLD, 1, 0.4 * step); }
    else if (Math.sin(c * 0.21 - t * 0.9) + Math.sin(c * 0.057 + t * 0.4) > 1.25) plot(live, ctx, c, wheatRow - h, '/', 0.8, GOLD, 1, 0.12);
  }
  swell(live, ctx, heads, -1);
}

// the sun of a solve: rays that reach out from the disc over the sky and fade
function rays(layer, ctx, u) {
  const e = Math.sin(Math.PI * u), sc = Math.round(ctx.cols * SUN_AT - (ctx.time * 0.36) / ctx.cell), sr = ctx.top + 6, reach = 10 + 30 * u;
  for (let k = 0; k < 16; k++) {
    const a = (k * Math.PI) / 8 + 0.2, dx = Math.cos(a), dy = Math.sin(a), ch = Math.abs(dx) > 0.92 ? '-' : Math.abs(dy) > 0.92 ? '|' : dx * dy > 0 ? '\\' : '/';
    for (let q = 7 + (k % 2) * 3; q < reach; q++) if (q % 4) plot(layer, ctx, sc + Math.round(dx * q * 1.6), sr + Math.round(dy * q), q % 4 === 2 ? '*' : ch, 0.85 * e * (1 - q / (reach + 4)), GOLD, 0.95, 0.6 * e);
  }
}

function chaff(ctx, n, at) {
  for (let i = 0; i < n; i++) { const k = ++seq, [x, y, vx, vy] = at(k); ctx.emit({ x, y, vx, vy, ph: cellRand(k, 4) * 6.28, hue: HUES[k & 3], life: 0, burst: true }); }
}

/**
 * The scene of Ochre.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'day-ochre',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'hills', depth: DEPTH.hills, period: PERIOD.hills, paint: paintHills },
    { id: 'farm', depth: DEPTH.farm, period: PERIOD.farm, paint: paintFarm, live: liveFarm },
    { id: 'lane', depth: DEPTH.lane, period: PERIOD.lane, paint: paintLane, live: liveLane },
    { id: 'verge', depth: DEPTH.verge, period: PERIOD.verge, paint: paintVerge, live: liveVerge },
    { id: 'wheat', depth: 1, period: PERIOD.wheat, paint: paintWheat, live: liveWheat },
  ],

  lift: (ctx) => [{ r0: ctx.ground - 8, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') { stepAge = 0; stepX = Number.isFinite(d.x) ? d.x : ctx.width / 2; chaff(ctx, 5, (k) => [stepX + (cellRand(k, 1) - 0.5) * ctx.cell * 8, yOf(ctx, wheatRow - 5), 10 + 20 * cellRand(k, 2), -(30 + 30 * cellRand(k, 3))]); }
    else if (kind === 'word') {
      if (d.dir === 'D') chaff(ctx, 40, (k) => [cellRand(k, 1) * ctx.width, yOf(ctx, ctx.top) + cellRand(k, 2) * ctx.band, 14, 50 + 40 * cellRand(k, 3)]);
      else gustAge = 0;
    } else if (kind === 'check' || kind === 'reveal') spin = 7;
    else if (kind === 'solve') { waveAge = 0; waveAt = 0; spin = 9; flockAge = 0; }
  },

  busy: () => stepAge < STEP_LIFE || gustAge < GUST_LIFE || waveAge < WAVE_LIFE || spin > 1.05,

  paint(layer, ctx) {
    const dt = ctx.dt;
    stepAge += dt; gustAge += dt; waveAge += dt; flockAge += dt;
    spin += (1 - spin) * Math.min(1, dt * 0.6);
    turn += dt * 0.45 * spin;
    if (!ctx.still && flockAge > FLOCK_LIFE && ctx.time >= flockAt) { flockAge = 0; flockCount++; flockAt = ctx.time + FLOCK_EVERY * (0.7 + 0.6 * cellRand(flockCount, 9)); }
    if (waveAge < WAVE_LIFE && waveAge >= waveAt) {
      waveAt = waveAge + 0.1;
      const x = (waveAge / WAVE_LIFE) * ctx.width;
      chaff(ctx, 10, (k) => [x + (cellRand(k, 1) - 0.5) * 80, ctx.height * (0.03 + 0.97 * cellRand(k, 2) ** 2), 16 + 30 * cellRand(k, 3), -(30 + 70 * cellRand(k, 5))]);
    }
    if (waveAge < WAVE_LIFE) rays(layer, ctx, waveAge / WAVE_LIFE);
  },

  particles: {
    max: MAX_CHAFF,
    rate: 4,
    spawn(ctx) {
      const n = ++spawned, first = spawned <= MAX_CHAFF;
      return { x: first ? cellRand(n, 1) * ctx.width : -6, y: cellRand(n, 2) * ctx.height, vx: 9 + 12 * cellRand(n, 3), vy: 0, ph: cellRand(n, 4) * 6.28, hue: n % 7 ? GOLD : RED, life: 0 };
    },
    step(p, dt, ctx) {
      p.life += dt; p.x += p.vx * dt;
      if (p.burst) { p.y += p.vy * dt; p.vy += 26 * dt; return p.life < 2.6; }
      p.y += Math.sin(p.life * 0.7 + p.ph) * 5 * dt;
      return p.x < ctx.width + 8;
    },
    sprite(p, ctx) {
      if (p.burst) return [p.life < 1.3 ? '*' : '\'', 0.75 * (1 - p.life / 2.6), 0.95, ctx.dark ? 0.45 : 0.3, p.hue];
      return [p.life % 3 < 1.5 ? '\'' : '·', 0.5, 0.85, 0, p.hue];
    },
  },
};
