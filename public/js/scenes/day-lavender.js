// ── day-lavender ── Provence in the light of late afternoon, seen from the side in six layers ───────
// One wide country from the evening sky down to the lavender at the viewer's feet. The sky steps from rose
// to ochre around a low sun, with long clouds and a few swallows. Far violet mountains carry perched
// villages with a church tower and ruined keeps. In front of them roll the hills: slopes striped with rows of
// lavender, sunflowers, stubble and vines, with stone farmhouses under tiled roofs whose chimneys smoke, an
// abbey with a bell tower, an aqueduct of arches, dark cypresses, and a shepherd who walks a flock along the
// crest. Nearer lies the field behind a dry-stone wall: olive trees, beehives, a well, a stone hut, pairs of
// cypresses, and a lane that a cyclist rides along now and then. Then the roadside: cypresses and umbrella
// pines that rise a third of the page, big olives and stands of sunflowers that face the sun. Along the
// bottom grow the nearest lavender bushes, stalk by stalk, between poppies and baskets of cut lavender; a
// breeze moves their heads in slow waves. Every layer drifts sideways at its own speed, the far ones slowest,
// and wraps. Petals drift over the page and bees hover over the flowers. A typed letter sends a bee to its
// column and lights the heads under it, a finished entry sends a ripple along the rows, Check and Reveal
// bring a gust that bends every head, and a solve rolls a bright wave through every row while butterflies
// of all four accents rise over the page, the sun throws rays and the sunflowers burn; the sunflowers stay
// lit. Reduced motion shows the country without drift.
import { cellRand } from '../ascii.js';
import { plot, yOf, baseRow, unit, wrapNoise, ridge, ground, scatter, celestial, sprite, haze } from './kit.js';

const VIOLET = 0.2, GREEN = 0.5, OCHRE = 0.7, ROSE = 0.9; // the accents of the day: lavender and mountains, leaves, stone and sun, tiles and poppies
const HUES = [VIOLET, GREEN, OCHRE, ROSE];
const DEPTH = { range: 0.14, hills: 0.36, field: 0.6, road: 0.82 };
const PERIOD = { range: 520, hills: 580, field: 500, road: 460, front: 380 }; // the least width of each strip in cells
const STEP_LIFE = 1.4, RIPPLE_LIFE = 2.2, GUST_LIFE = 1.6, WAVE_LIFE = 2.8, RIDE_EVERY = 56; // seconds
const RIDE_SPEED = 8; // cells a second along the lane
const MAX_PARTS = 90;
const SUN_AT = 0.7; // where the sun stands in the sky strip, as a share of the screen's columns
const FLOCK = ['  o  (▒)(▒) (▒)(▒)', ' /█\\ (▒)(▒)(▒) (▒)', ' / \\ " " " " " " "'];
const RIDER = ['  o_ ', ' /█\\_', '(O)-(O)'];

let seq = 0, spawned = 0, stepAge = 9, stepX = 0, stepCol = -1, rippleAge = 9, gustAge = 9, waveAge = 9, waveAt = 0, rideAge = 999, rideAt = 20, rideFrom = -2, rideCount = 0;
let crests = { hills: null, field: null, road: null }, smokes = [], suns = [], heads = new Int16Array(0), frontRow = 0;

// the lowest ground under a thing `w` cells wide, so that it never floats
const foot = (crest, c, w) => { let b = 0; for (let q = c; q < c + w; q++) b = Math.max(b, crest[((q % crest.length) + crest.length) % crest.length]); return b; };

// a soft round mass (a crown, a cloud): the rows of a seeded ellipse, each a body with edge strokes and a sparse texture
function blob(strip, ctx, c, r, rx, ry, seed, o) {
  for (let dr = -ry; dr <= (o.flat ? 0 : ry); dr++) {
    const half = Math.max(1, Math.round(rx * Math.sqrt(1 - (dr / (ry + 0.6)) ** 2) * (0.8 + 0.26 * cellRand(dr + 64, seed)))), mid = c + Math.round((cellRand(dr + 64, seed + 1) - 0.5) * rx * 0.3);
    strip.fill(mid - half, r + dr, mid + half, r + dr, o.solid, o.hue);
    for (let q = mid - half; q <= mid + half; q++) {
      if (q === mid - half || q === mid + half) plot(strip, ctx, q, r + dr, q < mid ? '(' : ')', o.ink, o.hue, o.tint);
      else if (cellRand(q * 37 + dr, seed + 2) < o.density) plot(strip, ctx, q, r + dr, o.fill[Math.floor(cellRand(q * 41 + dr, seed + 3) * o.fill.length)], o.ink * 0.8, o.hue, o.tint * 0.85);
    }
  }
}

// a cypress: a dark flame, narrow at the tip, widest below the middle
function cypress(strip, ctx, c, base, h, seed) {
  const w = Math.max(1, Math.round(h * 0.1));
  for (let k = 0; k < h; k++) {
    const half = Math.round(w * Math.sqrt(Math.sin(Math.PI * (0.03 + 0.85 * (k / h))))), r = base - h + k;
    if (!half) { sprite(strip, ctx, c, r, [k ? '▒' : '^'], { ink: 0.7, hue: GREEN, tint: 0.9, solid: 0.3 }); continue; }
    sprite(strip, ctx, c - half, r, [`(${Array.from({ length: 2 * half - 1 }, (_, j) => '▒░%▒'[Math.floor(cellRand(j * 7 + k, seed) * 4)]).join('')})`], { ink: 0.7, hue: GREEN, tint: 0.9, solid: 0.3 });
  }
  plot(strip, ctx, c, base, '|', 0.7, OCHRE, 0.8);
}

// an umbrella pine: a long leaning trunk under a wide flat crown
function pine(strip, ctx, c, base, h, seed) {
  const trunk = Math.round(h * 0.66), lean = Math.round((cellRand(seed, 91) - 0.5) * h * 0.24), ry = Math.max(2, Math.round(h * 0.13)), rx = Math.round(h * 0.38);
  for (let k = 1; k <= trunk; k++) { const q = c + Math.round((lean * k) / trunk); strip.fill(q, base - k, q + 1, base - k, 0.3, OCHRE); plot(strip, ctx, q, base - k, lean > 2 ? '/' : lean < -2 ? '\\' : '|', 0.75, OCHRE, 0.85); plot(strip, ctx, q + 1, base - k, '|', 0.6, OCHRE, 0.7); }
  for (let k = 1; k <= 3; k++) { plot(strip, ctx, c + lean - k, base - trunk - k + 1, '\\', 0.7, OCHRE, 0.8); plot(strip, ctx, c + lean + 1 + k, base - trunk - k + 1, '/', 0.7, OCHRE, 0.8); }
  blob(strip, ctx, c + lean, base - trunk - ry - 1, rx, ry, seed, { ink: 0.7, hue: GREEN, tint: 0.9, solid: 0.28, density: 0.55, fill: '▒░%▒&' });
}

// an olive: a short forked trunk under a pale, loose crown
function olive(strip, ctx, c, base, h, seed) {
  const trunk = Math.max(2, Math.round(h * 0.34));
  for (let k = 1; k <= trunk; k++) { strip.fill(c, base - k, c, base - k, 0.3, OCHRE); plot(strip, ctx, c, base - k, k === trunk ? 'X' : k % 2 ? ')' : '(', 0.75, OCHRE, 0.8); }
  plot(strip, ctx, c - 1, base - trunk - 1, '\\', 0.7, OCHRE, 0.8); plot(strip, ctx, c + 1, base - trunk - 1, '/', 0.7, OCHRE, 0.8);
  blob(strip, ctx, c, base - trunk - Math.round(h * 0.3), Math.round(h * (0.4 + 0.15 * cellRand(seed, 92))), Math.max(1, Math.round(h * 0.3)), seed, { ink: 0.6, hue: GREEN, tint: 0.6, solid: 0.22, density: 0.5, fill: '°o%·&' });
}

// a sunflower on a leafy stalk; its head comes back so that `liveRoad` can light it
function sunflower(strip, ctx, c, base, h) {
  for (let k = 1; k < h; k++) plot(strip, ctx, c, base - k, '|', 0.75, GREEN, 0.9);
  plot(strip, ctx, c - 1, base - Math.round(h * 0.4), '<', 0.7, GREEN, 0.85); plot(strip, ctx, c + 1, base - Math.round(h * 0.62), '>', 0.7, GREEN, 0.85);
  sprite(strip, ctx, c - 1, base - h - 1, ['\\|/', '(@)', '/|\\'], { ink: 0.85, hue: OCHRE, tint: 1, hot: 0.12, solid: 0.3 });
  suns.push(strip.wrap(c), base - h);
}

// a building with a pitched roof: walls `tall` rows high of one glyph under tiles, a row for every two cells
function gable(strip, ctx, c, base, w, tall, wall, roof, glyph) {
  const rise = Math.ceil(w / 4);
  for (let k = 0; k < rise; k++) {
    const inset = (rise - k) * 2 - 1;
    sprite(strip, ctx, c + inset, base - tall - rise + k, [`/${'▓'.repeat(Math.max(0, w - 2 * inset - 2))}\\`], { ink: 0.7, hue: roof, tint: 0.9, solid: 0.3 });
  }
  for (let k = 0; k < tall; k++) sprite(strip, ctx, c, base - tall + k, [`|${glyph.repeat(w - 2)}|`], { ink: 0.6, hue: wall, tint: 0.8, solid: 0.28 });
  return base - tall - rise;
}

// a stone farmhouse: the house with shutters and a chimney, and a lower wing beside it
function farmhouse(strip, ctx, c, base, w, tall, n) {
  const top = gable(strip, ctx, c, base, w, tall, OCHRE, ROSE, '░');
  for (let r = base - tall + 1; r < base - 1; r += 2) for (let q = c + 2; q < c + w - 2; q += 3) plot(strip, ctx, q, r, '■', 0.75, q % 2 ? GREEN : VIOLET, 0.9, 0.1);
  plot(strip, ctx, c + (w >> 1), base - 1, 'X', 0.75, GREEN, 0.9);
  sprite(strip, ctx, c + w - 4, top + 1, ['█', '█'], { ink: 0.65, hue: OCHRE, tint: 0.85, solid: 0.3 });
  smokes.push(strip.wrap(c + w - 4), top);
  if (n % 2) { gable(strip, ctx, c + w, base, 9, Math.max(2, tall - 2), OCHRE, ROSE, '▒'); plot(strip, ctx, c + w + 4, base - 1, 'O', 0.75, VIOLET, 0.9); }
}

// the fields of a slope: every plot is striped along the contour with rows of its crop (most are lavender), a bare strip between two rows
function rowsOf(strip, ctx, crest, seed, pitch) {
  const P = strip.period;
  for (let c = 0; c < P; c++) {
    const wob = 4 * (wrapNoise(c, P, seed, 44) - 0.5);
    for (let r = crest[c] + 2; r < strip.rows; r++) {
      const d = r - crest[c] + wob, band = Math.floor(d / (pitch * 4)), i = r * P + c, plotW = 50 + Math.round(70 * cellRand(band, seed + 1)), kind = cellRand(band * 31 + Math.floor((c + d * 2 + band * 23) / plotW), seed + 2);
      const hue = kind < 0.62 ? VIOLET : kind < 0.76 ? OCHRE : kind < 0.9 ? GREEN : ROSE, tex = kind < 0.62 ? ';:▒\'░' : kind < 0.76 ? '*o=' : kind < 0.9 ? '&%,' : '*·,';
      strip.hue[i] = hue;
      if (((d % pitch) + pitch) % pitch >= pitch * 0.62) { strip.solid[i] *= 0.45; if (cellRand(i, seed + 3) < 0.12) plot(strip, ctx, c, r, '.', 0.4, OCHRE, 0.6); continue; }
      strip.solid[i] *= 1.5;
      if (cellRand(i, seed + 4) < 0.8) plot(strip, ctx, c, r, tex[Math.floor(cellRand(i, seed + 5) * tex.length)], 0.65, hue, 0.95);
    }
  }
}

function paintSky(strip, ctx) {
  const u = unit(ctx), horizon = baseRow(ctx, DEPTH.range) + 2, P = strip.period;
  for (let r = ctx.top; r < horizon; r++) {
    const e = (r - ctx.top) / Math.max(1, horizon - ctx.top);
    for (let c = 0; c < P; c++) if (cellRand(r * P + c, 3) < 0.05 + 0.22 * e * e) { const i = r * P + c; strip.amp[i] = 0.06 + 0.08 * e; strip.hue[i] = e > 0.55 ? OCHRE : ROSE; strip.tint[i] = 0.7; }
  }
  celestial(strip, ctx, { c: Math.round(ctx.cols * SUN_AT), r: ctx.top + 8, radius: Math.round(5 * u), hue: OCHRE, hot: (ctx.dark ? 0.4 : 0.5) + 0.2 * ctx.solved, halo: 7 });
  scatter(strip, 5, 16, 42, (c, n, rnd) => Math.abs(c - ctx.cols * SUN_AT) > 34 && blob(strip, ctx, c, ctx.top + 2 + Math.round(cellRand(n, 6) * Math.max(0, horizon - ctx.top - 8)), Math.round((12 + 18 * rnd) * u), 1 + (n % 2), 7 + n, { ink: 0.6, hue: n % 3 ? ROSE : VIOLET, tint: 0.8, solid: 0.13, density: 0.35, fill: '~∘·-', flat: true }));
}

function paintRange(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.range);
  const crest = ridge(strip, ctx, { base: base + 2, height: Math.max(17 * u, base - ctx.bottom + 8), size: 70, seed: 11, ink: 0.55, hue: VIOLET, tint: 0.8, solid: 0.2, fade: 30, texture: 0.4, floor: 0.5, glyphs: ':.·\'' });
  scatter(strip, 13, 56, 120, (c, n) => {
    const b = foot(crest, c, 14);
    if (n % 3 === 0) sprite(strip, ctx, c, b - 5, ['      +', '     /^\\', '   _ |■| _', ' _/▒\\|■|/▒\\_', '|■▒|■▒■▒|■▒■|', '|▒■|▒■▒■|▒■▒|'], { ink: 0.6, hue: OCHRE, tint: 0.85, solid: 0.24 });
    else sprite(strip, ctx, c, b - 2, n % 3 === 1 ? ['_   _ _', '|■|_|■|■|', '|▒▒▒▒▒▒▒|'] : [' _/▓\\_/▓\\', '|■▒■|▒■▒■|'], { ink: 0.6, hue: n % 2 ? ROSE : OCHRE, tint: 0.85, solid: 0.24 });
  });
  scatter(strip, 15, 7, 30, (c, n, rnd) => { const h = 2 + Math.round(3 * rnd * u), b = crest[c]; for (let k = 1; k <= h; k++) sprite(strip, ctx, c, b - k, [k === h ? '^' : '▒'], { ink: 0.55, hue: GREEN, tint: 0.8, solid: 0.22 }); });
  haze(strip, ctx, { r0: base + 3, r1: base + 9, density: 0.4, seed: 14, ink: 0.4, hue: ROSE, run: [8, 26] });
}

function paintHills(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.hills);
  smokes = [];
  const crest = crests.hills = ridge(strip, ctx, { base: base + 3, height: 10 * u, size: 60, seed: 21, ink: 0.6, hue: VIOLET, tint: 0.8, solid: 0.2, fade: 44, foot: 0.6, texture: 0 });
  rowsOf(strip, ctx, crest, 22, 3);
  scatter(strip, 23, 5, 24, (c, n, rnd) => { if (n % 3) cypress(strip, ctx, c, crest[c], Math.round((6 + 6 * rnd) * u) + 3, 200 + n); else olive(strip, ctx, c, crest[c], Math.round(5 * u) + 3, 220 + n); });
  scatter(strip, 24, 60, 110, (c, n, rnd) => {
    const kind = n % 3, w = Math.round((12 + 7 * rnd) * u) + 5;
    if (kind === 0) farmhouse(strip, ctx, c, foot(crest, c, w + 9), w, Math.round(3 * u) + 3, n);
    else if (kind === 1) {
      const b = foot(crest, c, w + 5), tall = Math.round(4 * u) + 3, th = tall + Math.ceil(w / 4) + Math.round(4 * u) + 2;
      gable(strip, ctx, c, b, w, tall, OCHRE, ROSE, '░');
      for (let q = c + 2; q < c + w - 2; q += 3) { plot(strip, ctx, q, b - tall + 1, '^', 0.7, VIOLET, 0.9); plot(strip, ctx, q, b - tall + 2, '■', 0.75, VIOLET, 0.9, 0.1); }
      for (let k = 0; k < th; k++) sprite(strip, ctx, c + w, b - k, [k === th - 3 ? '|o o|' : '|▒▒▒|'], { ink: 0.65, hue: OCHRE, tint: 0.85, solid: 0.28 });
      sprite(strip, ctx, c + w, b - th - 2, ['  +  ', ' /▓\\ ', '/▓▓▓\\'], { ink: 0.7, hue: ROSE, tint: 0.9, solid: 0.3 });
    } else {
      const h = Math.round(6 * u) + 4, arches = 5 + (n % 4), b = foot(crest, c, arches * 6 + 1);
      for (let q = 0; q <= arches * 6; q++) {
        const at = q % 6;
        strip.fill(c + q, b - h, c + q, b - h, 0.28, OCHRE); plot(strip, ctx, c + q, b - h, '=', 0.7, OCHRE, 0.85);
        if (at === 0) { strip.fill(c + q, b - h + 1, c + q, b, 0.28, OCHRE); for (let k = 0; k < h; k++) plot(strip, ctx, c + q, b - k, '█', 0.55, OCHRE, 0.8); } else {
          if (at !== 3) { strip.fill(c + q, b - h + 1, c + q, b - h + 1, 0.28, OCHRE); plot(strip, ctx, c + q, b - h + 1, at === 2 ? '/' : at === 4 ? '\\' : '▒', 0.7, OCHRE, 0.85); }
          if (at === 1 || at === 5) { strip.fill(c + q, b - h + 2, c + q, b - h + 2, 0.28, OCHRE); plot(strip, ctx, c + q, b - h + 2, at === 1 ? '/' : '\\', 0.7, OCHRE, 0.85); }
        }
      }
    }
  });
}

function paintField(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.field), P = strip.period;
  const crest = crests.field = ridge(strip, ctx, { base: base + 2, height: 6 * u, size: 64, seed: 31, ink: 0.65, hue: VIOLET, tint: 0.85, solid: 0.24, fade: 44, foot: 0.6, texture: 0 });
  rowsOf(strip, ctx, crest, 32, 4);
  for (let c = 0; c < P; c++) {
    const gap = wrapNoise(c, P, 35, 26) < 0.22, b = crest[c];
    if (gap) continue;
    strip.fill(c, b - 2, c, b, 0.28, OCHRE);
    for (let k = 0; k <= 2; k++) plot(strip, ctx, c, b - k, k === 2 ? '_' : 'o0O()'[Math.floor(cellRand(c * 5 + k, 36) * 5)], 0.6, OCHRE, 0.8);
  }
  scatter(strip, 33, 20, 48, (c, n, rnd) => {
    const b = crest[c] - 2, kind = Math.floor(cellRand(n, 34) * 6);
    if (kind === 0 || kind === 5) olive(strip, ctx, c, b, Math.round((10 + 5 * rnd) * u) + 4, 300 + n);
    else if (kind === 1) for (let k = 0; k < 2 + (n % 3); k++) sprite(strip, ctx, c + k * 6, foot(crest, c + k * 6, 4) - 6 + (k % 2), [' __ ', '[==]', '[==]', '[==]'].slice(k % 2), { ink: 0.75, hue: k % 2 ? ROSE : OCHRE, tint: 0.9, solid: 0.28 });
    else if (kind === 2) for (let k = 0; k < 2 + (n % 2); k++) cypress(strip, ctx, c + k * 6, crest[strip.wrap(c + k * 6)] - 2, Math.round((15 + 7 * cellRand(n * 7 + k, 35)) * u) + 4, 320 + n * 5 + k);
    else if (kind === 3) sprite(strip, ctx, c, foot(crest, c, 7) - 8, ['/▓▓▓▓▓\\', ' |   | ', ' | o | ', ' |   | ', '(▒▒▒▒▒)', '(▒▒▒▒▒)'], { ink: 0.7, hue: n % 2 ? ROSE : OCHRE, tint: 0.9, solid: 0 });
    else { const w = Math.round(9 * u) + 5, f = foot(crest, c, w) - 2; for (let k = 0; k <= Math.round(w / 2.4); k++) { const half = Math.round((w / 2) * Math.sqrt(1 - (k / (w / 2.4 + 0.6)) ** 2)); sprite(strip, ctx, c + (w >> 1) - half, f - k, [`(${'▒░'[k % 2].repeat(Math.max(0, 2 * half - 1))})`], { ink: 0.65, hue: OCHRE, tint: 0.85, solid: 0.28 }); } plot(strip, ctx, c + (w >> 1), f, 'O', 0.8, VIOLET, 0.9); }
  });
}

function paintRoad(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.road);
  suns = [];
  const crest = crests.road = ridge(strip, ctx, { base: base + 1, height: 4 * u, size: 50, seed: 41, ink: 0.65, hue: GREEN, tint: 0.85, solid: 0.26, fade: 30, foot: 0.7, texture: 0.6, floor: 0.6, glyphs: ',.;\'"' });
  scatter(strip, 42, 5, 16, (c, n, rnd) => { const r = crest[c] + 2 + Math.round(rnd * 14 * u); plot(strip, ctx, c, r, n % 3 ? '*' : 'o', 0.75, n % 3 === 1 ? ROSE : VIOLET, 0.95, 0.12); plot(strip, ctx, c, r + 1, '|', 0.5, GREEN, 0.7); });
  scatter(strip, 43, 26, 60, (c, n, rnd) => {
    const b = crest[c] + 1, kind = n % 5;
    if (kind === 0) for (let k = 0; k < 1 + (n % 3); k++) cypress(strip, ctx, c + k * 9, crest[strip.wrap(c + k * 9)] + 1, Math.round((32 + 12 * cellRand(n * 3 + k, 45)) * u) + 5, 400 + n * 5 + k);
    else if (kind === 1 || kind === 4) pine(strip, ctx, c, b, Math.round((30 + 12 * rnd) * u) + 5, 420 + n);
    else if (kind === 2) for (let k = 0; k < 5 + (n % 4); k++) sunflower(strip, ctx, c + k * 4, crest[strip.wrap(c + k * 4)] + 1, Math.round((11 + 7 * cellRand(n * 7 + k, 46)) * u) + 4);
    else olive(strip, ctx, c, b, Math.round((17 + 7 * rnd) * u) + 4, 440 + n);
  });
}

function paintFront(strip, ctx) {
  const P = strip.period;
  frontRow = ctx.ground;
  ground(strip, ctx, { row: frontRow, bumps: 1, size: 24, seed: 51, ink: 0.65, hue: VIOLET, tint: 0.85, solid: 0.3, fade: 12, texture: 0.85, floor: 0.7, glyphs: ';:\'|░:' });
  heads = new Int16Array(P);
  scatter(strip, 52, 10, 17, (c, n, rnd) => {
    const rx = 4 + Math.round(3 * rnd), H = 6 + Math.round(5 * cellRand(n, 53));
    for (let q = -rx; q <= rx; q++) {
      const h = Math.round(H * Math.sqrt(1 - (q / (rx + 0.5)) ** 2) + 1.5 * cellRand(c + q, 54)), col = strip.wrap(c + q), top = frontRow - h;
      if (h < 2 || (heads[col] && heads[col] <= top)) continue;
      heads[col] = top;
      strip.fill(col, top + 1, col, frontRow, 0.3, VIOLET);
      for (let k = 1; k <= h; k++) plot(strip, ctx, col, frontRow - k, k === h ? '\'' : k > h * 0.45 ? 'o:▒o'[Math.floor(cellRand(col * 9 + k, 55) * 4)] : '|', k === h ? 0.8 : 0.7, k > h * 0.45 ? VIOLET : GREEN, 0.95);
    }
  });
  scatter(strip, 56, 16, 44, (c, n) => {
    const kind = n % 3;
    if (kind === 0) for (let q = 0; q < 3; q++) { const s = 4 + Math.round(5 * cellRand(n * 5 + q, 57)), col = c + q * 3; if (heads[strip.wrap(col)]) continue; for (let k = 1; k < s; k++) plot(strip, ctx, col, frontRow - k, '|', 0.7, GREEN, 0.9); plot(strip, ctx, col, frontRow - s, '*', 0.85, ROSE, 1, 0.2); }
    else if (kind === 1) { sprite(strip, ctx, c, frontRow - 3, ['\';:\';:\'', '\\▒▒▒▒▒/', ' \\▒▒▒/ '], { ink: 0.8, hue: OCHRE, tint: 0.95, solid: 0.3 }); for (let q = 0; q < 7; q++) plot(strip, ctx, c + q, frontRow - 3, '\';:'[q % 3], 0.85, VIOLET, 1, 0.1); }
    else { for (let q = 0; q < 12; q++) { plot(strip, ctx, c + q, frontRow - 3, '=', 0.7, OCHRE, 0.85); if (q % 5 === 0) for (let k = 0; k <= 4; k++) plot(strip, ctx, c + q, frontRow - k, '|', 0.75, OCHRE, 0.9); } }
  });
}

// swallows over the hills
function liveSky(live, ctx) {
  const t = ctx.time, P = live.period;
  for (let g = 0; g < 5; g++) plot(live, ctx, Math.floor(t * (1.5 + 0.3 * g) + g * 89) % P, ctx.top + 2 + g * 2 + Math.round(1.8 * Math.sin(t * 0.4 + g * 2)), Math.sin(t * 3 + g) > 0 ? '^' : '~', 0.8, VIOLET, 0.6);
}

// the ripple of a finished entry and the wave of a solve: bright heads along a crest, round the screen column where the front stands
function swell(live, ctx, crest, drop) {
  const u = waveAge < WAVE_LIFE ? waveAge / WAVE_LIFE : rippleAge < RIPPLE_LIFE ? rippleAge / RIPPLE_LIFE : -1;
  if (u < 0) return;
  const c0 = live.col(u * ctx.width), strong = waveAge < WAVE_LIFE;
  for (let q = -16; q <= 16; q++) {
    const c = live.wrap(c0 + q), e = 1 - Math.abs(q) / 17;
    plot(live, ctx, c, crest[c] + drop - (e > 0.6 ? 1 : 0), q % 3 ? '~' : '\'', 0.85 * e, VIOLET, 0.95, (strong ? 0.6 : 0.3) * e);
  }
}

// the smoke of the farmhouses and the shepherd with the flock along the crest
function liveHills(live, ctx) {
  const t = ctx.time;
  for (let k = 0; k < smokes.length; k += 2) {
    for (let j = 0; j < 6; j++) {
      const rise = (t * 0.7 + j * 1.4) % 8;
      plot(live, ctx, smokes[k] + Math.round(rise * 0.6 + Math.sin(rise * 0.9 + k)), smokes[k + 1] - 1 - Math.floor(rise), rise < 3 ? 'o' : rise < 6 ? '∘' : '·', 0.6 * (1 - rise / 9), ROSE, 0.5);
    }
  }
  const c = live.period - 1 - (Math.floor(t * 0.5) % live.period);
  sprite(live, ctx, c, crests.hills[c] - 3, FLOCK, { ink: 0.8, hue: OCHRE, tint: 0.9, solid: 0 });
  swell(live, ctx, crests.hills, 0);
}

// the cyclist on the lane behind the wall
function liveField(live, ctx) {
  swell(live, ctx, crests.field, -3);
  if (ctx.still || rideFrom < -1) return;
  if (rideFrom < 0) rideFrom = live.col(-6 * ctx.cell);
  const c = rideFrom + Math.floor(rideAge * RIDE_SPEED);
  sprite(live, ctx, c, crests.field[live.wrap(c + 3)] - 5, RIDER, { ink: 0.9, hue: ROSE, tint: 1, solid: 0 });
}

// the sunflowers: they glow a little, burn in the wave of a solve and stay lit afterwards
function liveRoad(live, ctx) {
  const burn = waveAge < WAVE_LIFE ? Math.sin((Math.PI * waveAge) / WAVE_LIFE) : 0;
  for (let k = 0; k < suns.length; k += 2) plot(live, ctx, suns[k], suns[k + 1], '@', 0.9, k % 4 ? OCHRE : ROSE, 1, (ctx.dark ? 0.2 : 0.14) + 0.35 * ctx.solved + 0.4 * burn);
  swell(live, ctx, crests.road, 0);
}

// the breeze in the heads of the lavender, the gust of Check and Reveal, the heads that light under a typed letter, the wave of a solve
function liveFront(live, ctx) {
  const t = ctx.time, P = live.period, step = stepAge < STEP_LIFE ? 1 - stepAge / STEP_LIFE : 0, gust = gustAge < GUST_LIFE ? Math.sin((Math.PI * gustAge) / GUST_LIFE) : 0;
  if (step && stepCol < 0) stepCol = live.col(stepX);
  for (let c = 0; c < P; c++) {
    const r = heads[c];
    if (!r) continue;
    const near = step ? Math.min(Math.abs(c - stepCol), P - Math.abs(c - stepCol)) : 99;
    if (near < 6) plot(live, ctx, c, r, near < 2 ? '*' : '\'', 0.9, VIOLET, 1, 0.6 * step * (1 - near / 6));
    else if (gust > 0.15 ? cellRand(c, 61) < gust : Math.sin(c * 0.19 - t * 0.8) + Math.sin(c * 0.051 + t * 0.35) > 1.2) plot(live, ctx, c, r, '/', 0.85, VIOLET, 1, 0.12 + 0.25 * gust);
  }
  swell(live, ctx, heads, -1);
}

// the sun of a solve: rays that reach out from the disc over the sky and fade
function rays(layer, ctx, u) {
  const e = Math.sin(Math.PI * u), sc = Math.round(ctx.cols * SUN_AT - (ctx.time * 0.36) / ctx.cell), sr = ctx.top + 8, reach = 10 + 30 * u;
  for (let k = 0; k < 16; k++) {
    const a = (k * Math.PI) / 8 + 0.2, dx = Math.cos(a), dy = Math.sin(a), ch = Math.abs(dx) > 0.92 ? '-' : Math.abs(dy) > 0.92 ? '|' : dx * dy > 0 ? '\\' : '/';
    for (let q = 7 + (k % 2) * 3; q < reach; q++) if (q % 4) plot(layer, ctx, sc + Math.round(dx * q * 1.6), sr + Math.round(dy * q), q % 4 === 2 ? '*' : ch, 0.85 * e * (1 - q / (reach + 4)), k % 2 ? OCHRE : ROSE, 0.95, 0.6 * e);
  }
}

function flutter(ctx, n, at) {
  for (let i = 0; i < n; i++) { const k = ++seq, [x, y] = at(k); ctx.emit({ kind: 'fly', x, y, vy: -(8 + 22 * cellRand(k, 5)), ph: cellRand(k, 4) * 6.28, hue: HUES[k & 3], age: 0, life: 6 }); }
}

/**
 * The scene of Lavender.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'day-lavender',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'range', depth: DEPTH.range, period: PERIOD.range, paint: paintRange },
    { id: 'hills', depth: DEPTH.hills, period: PERIOD.hills, paint: paintHills, live: liveHills },
    { id: 'field', depth: DEPTH.field, period: PERIOD.field, paint: paintField, live: liveField },
    { id: 'road', depth: DEPTH.road, period: PERIOD.road, paint: paintRoad, live: liveRoad },
    { id: 'front', depth: 1, period: PERIOD.front, paint: paintFront, live: liveFront },
  ],

  lift: (ctx) => [{ r0: ctx.ground - 8, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') {
      stepAge = 0; stepCol = -1; stepX = Number.isFinite(d.x) ? d.x : ctx.width / 2;
      ctx.emit({ kind: 'bee', x: stepX + (cellRand(++seq, 1) - 0.5) * 120, y: yOf(ctx, frontRow - 30), hx: stepX, hy: yOf(ctx, frontRow - 9), ph: cellRand(seq, 2) * 6.28, age: 0, life: 2.4 });
    } else if (kind === 'word') rippleAge = 0;
    else if (kind === 'check' || kind === 'reveal') gustAge = 0;
    else if (kind === 'solve') { waveAge = 0; waveAt = 0; }
  },

  busy: () => stepAge < STEP_LIFE || rippleAge < RIPPLE_LIFE || gustAge < GUST_LIFE || waveAge < WAVE_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt;
    stepAge += dt; rippleAge += dt; gustAge += dt; waveAge += dt; rideAge += dt;
    if (!ctx.still && rideFrom < -1 && ctx.time >= rideAt) { rideAge = 0; rideFrom = -1; }
    if (rideFrom >= -1 && rideAge * (RIDE_SPEED - 1) > ctx.cols + 14) { rideFrom = -2; rideCount++; rideAt = ctx.time + RIDE_EVERY * (0.7 + 0.6 * cellRand(rideCount, 9)); }
    if (waveAge < WAVE_LIFE) {
      rays(layer, ctx, waveAge / WAVE_LIFE);
      if (waveAge >= waveAt) { waveAt = waveAge + 0.12; flutter(ctx, 8, (k) => [cellRand(k, 1) * ctx.width, ctx.height * (0.05 + 0.95 * cellRand(k, 2) ** 1.5)]); }
    }
  },

  particles: {
    max: MAX_PARTS,
    rate: 4,
    spawn(ctx) {
      const n = ++spawned, first = spawned <= MAX_PARTS, x = cellRand(n, 1) * ctx.width;
      if (n % 5 === 0) return { kind: 'bee', x, y: 0, hx: x, hy: ctx.height * (0.62 + 0.36 * cellRand(n, 2)), ph: cellRand(n, 4) * 6.28, age: 0, life: 18 + 14 * cellRand(n, 3), home: true };
      if (n % 11 === 0) return { kind: 'fly', x, y: ctx.height * (0.3 + 0.6 * cellRand(n, 2)), vy: -1.5, ph: cellRand(n, 4) * 6.28, hue: HUES[n & 3], age: 0, life: 40 };
      return { kind: 'petal', x: first ? x : -4, y: cellRand(n, 2) * ctx.height, vx: 6 + 9 * cellRand(n, 3), ph: cellRand(n, 4) * 6.28, age: 0 };
    },
    step(p, dt, ctx) {
      p.age += dt;
      if (p.kind === 'petal') { p.x += (p.vx + 4 * Math.sin(p.age * 0.6 + p.ph)) * dt; p.y += (2.5 * Math.sin(p.age * 0.9 + p.ph) + 1.2) * dt; return p.x < ctx.width + 4 && p.y < ctx.height; }
      if (p.kind === 'fly') { p.x += (Math.sin(p.age * 0.6 + p.ph) * 14 + 5) * dt; p.y += (Math.cos(p.age * 0.9 + p.ph) * 9 + p.vy) * dt; return p.age < p.life && p.x < ctx.width + 8 && p.y > -8; }
      const tx = p.hx + Math.sin(p.age * 1.1 + p.ph) * 22, ty = p.hy + Math.sin(p.age * 1.7 + p.ph * 2) * 9;
      if (p.home) { p.x = tx; p.y = ty; } else { const k = Math.min(1, dt * 5); p.x += (tx - p.x) * k; p.y += (ty - p.y) * k; }
      return p.age < p.life;
    },
    sprite(p, ctx) {
      if (p.kind === 'petal') return [p.age % 3 < 1.5 ? '\'' : '·', 0.5, 0.85, 0, VIOLET];
      if (p.kind === 'fly') return [Math.floor(p.age * 3 + p.ph) % 2 ? '+' : 'x', 0.75 * Math.min(1, p.age * 2, (p.life - p.age) * 2), 0.95, ctx.dark ? 0.35 : 0.2, p.hue];
      return ['•', 0.8 * Math.min(1, p.age * 2, (p.life - p.age) * 2), 1, ctx.dark ? 0.25 : 0.15, OCHRE];
    },
  },
};
