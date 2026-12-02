// ── easter ── a spring village in blossom with an egg hunt, seen from the side in six layers ───────
// One valley on a spring morning, from the clouds down to the tulips at the viewer's feet. The sky holds
// soft clouds and a pale gold sun. Far back roll green hills in a pink mist, with small woods and a few
// farmhouses on their crests. In front of them climbs the village hill: pink houses with lit windows, rows of
// small trees in pink and purple blossom that grow larger toward the viewer, and a stone church with a
// belfry, a clock and a tall spire. Nearer is the tulip farm: patches of tulips in purple, pink and gold that
// follow the slope, a picket fence, a windmill whose sails turn, a glasshouse, beehives and blossoming trees.
// Then the meadow of the hunt: broad trees in blossom, each crown its own outline, a great blossom tree that
// rises more than a third of the page beside a wooden gate in a fence, a weeping willow, poplars, clumps of
// daffodils, rabbits that sit in the grass and twitch their ears, a wicker basket, and painted eggs that come
// up half hidden in the grass one after another and sink again. Along the bottom stand tall tulips, crocuses
// and daffodils in long grass, a blossoming tree now and then, and the largest eggs. Every layer is a solid
// body down to where the next one covers it, paler and softer the farther away, and drifts sideways at its
// own speed, the far ones slowest, wrapping. Petals fall over the page and butterflies wander; now and then a
// rabbit hops along the front or a swarm of butterflies crosses the page. A typed letter shakes petals loose
// under its column, a finished entry sends a wave of light through the tall flowers, Check and Reveal make
// the tulip patches glint, and a solve brings up every egg, lifts a swarm of butterflies in all four accents
// and showers petals over the sky; every egg stays up afterwards. Reduced motion shows the village without drift.
import { cellRand } from '../ascii.js';
import { smooth, plot, yOf, baseRow, unit, wrapNoise, ridge, ground, skyline, haze, celestial, scatter, sprite } from './kit.js';

const PURPLE = 0.2, PINK = 0.5, GREEN = 0.7, GOLD = 0.9; // the accents of the day
const HUES = [PURPLE, PINK, GOLD, GREEN];
const BLOOMS = [PINK, PURPLE, PINK, GOLD];
const WAVE_LIFE = 1.6, GLINT_LIFE = 1.4, SOLVE_LIFE = 3.2, HOP_LIFE = 18, SWARM_LIFE = 28, EVENT_EVERY = 56; // seconds
const BEAT = 6; // seconds between two eggs of the hunt
const MAX_PETALS = 90, FLUTTER = 7, SWARM = 22, RISE = 44; // petals, butterflies at rest, in the crossing swarm and in a solve
const PERIOD = { hills: 560, orchard: 500, farm: 460, meadow: 420, front: 380 }; // the least width of each strip in cells
const GATE = [
  ' _             _ ',
  '|▓|-----------|▓|',
  '|▓|#|#|#|#|#|#|▓|',
  '|▓|#|#|#|#|#|#|▓|',
  '|▓|_|_|_|_|_|_|▓|',
];
const GLASSHOUSE = [
  '     ___________     ',
  '   /#|#|#|#|#|#|#\\   ',
  '  /#|#|#|#|#|#|#|#\\  ',
  ' |##|##|##|##|##|##| ',
  ' |  |  |  |  |  |  | ',
  ' |__|__|__|▓▓|__|__| ',
];
const HIVE = [' _ ', '(=)', '(=)', '[_]'];
const BASKET = ['   .-----.   ', '  /       \\  ', ' ●○●●◇●○●●◇● ', ' \\▒▓▒▓▒▓▒▓▒/ ', '  \\▓▒▓▒▓▒▓/  '];
const RABBITS = [ // each sits on its last row; the ears are the first row
  [' ()    ', '(▒●)_  ', ' ▒▒▒▒▒o', ' "   " '],
  ['    () ', '  _(●▒)', 'o▒▒▒▒▒ ', ' "   " '],
  [' ||    ', '(▒●)   ', ' ▒▒▒▒o ', ' ""  " '],
];
const HOP = [['    () ', ' _▒▒(●)', 'o▒▒▒▒  ', ' /  \\  '], ['    () ', ' _▒▒(●)', 'o▒▒▒▒  ', '  \\/   ']];
const EGGS = [
  [' ●●● ', '●●●●●', '◆◆◆◆◆', '●●●●●', ' ●●● '],
  ['  ●●●  ', ' ●●●●● ', '●●●●●●●', '◆▲◆▲◆▲◆', '●●●●●●●', '●●●●●●●', ' ●●●●● '],
];
const HEADS = { tulip: [' ▲ ', '(█)', ' ▼ '], crocus: ['\\▲/', '(▓)', ' ▼ '], daffodil: ['\\|/', '-●-', '/|\\'] };
const FLAP = ['}{', '><'];

let seq = 0, spawned = 0, waveAge = 9, glintAge = 9, solveAge = 9, eventAge = 99, eventAt = 24, eventCount = 0;
let mill = null, village = [], band = [], ears = [], nests = [[], []], tips = [], turf = null;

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

// a soft cloud: rows of dashes that swell in the middle, with a rounded outline
function cloud(strip, ctx, c, r, w, seed) {
  const rows = 2 + Math.round(cellRand(seed, 1) * 2);
  for (let k = 0; k < rows; k++) {
    const half = Math.round((w / 2) * (0.45 + 0.55 * Math.sin((Math.PI * (k + 1)) / (rows + 1))) * (0.8 + 0.4 * cellRand(seed + k, 2))), mid = c + Math.round((cellRand(seed + k, 3) - 0.5) * w * 0.3);
    for (let q = mid - half; q <= mid + half; q++) plot(strip, ctx, q, r + k, q === mid - half ? '(' : q === mid + half ? ')' : k === rows - 1 ? '_' : cellRand(q + k * 71, seed) < 0.25 ? '~' : '-', 0.34, PURPLE, 0.5);
  }
}

function paintSky(strip, ctx) {
  const horizon = stand(ctx, 0.12), u = unit(ctx), free = ctx.free[0], tight = narrow(ctx) && free;
  for (let r = ctx.top; r < horizon + 4; r++) {
    const e = (r - ctx.top) / (horizon + 4 - ctx.top);
    for (let c = 0; c < strip.period; c++) if (cellRand(r * strip.period + c, 3) < 0.04 + 0.2 * e * e) { const i = r * strip.period + c; strip.amp[i] = 0.06 + 0.08 * e; strip.hue[i] = PINK; strip.tint[i] = 0.5; }
  }
  scatter(strip, 5, 20, 56, (c, n, rnd) => cloud(strip, ctx, c, ctx.top + 1 + Math.round(rnd * Math.max(6, horizon - ctx.top - 12)), Math.round((14 + 24 * cellRand(n, 6)) * Math.max(0.7, u)), n * 17 + 7));
  celestial(strip, ctx, { c: tight ? (free.c0 + free.c1) >> 1 : Math.round(ctx.cols * 0.3), r: tight ? (free.r0 + free.r1) >> 1 : ctx.top + 5, radius: Math.round(3.5 * u), hue: GOLD, hot: ctx.dark ? 0.22 : 0.3, glyph: '○', halo: 7 });
}

function paintHills(strip, ctx) {
  const u = unit(ctx), base = stand(ctx, 0.12);
  const crest = ridge(strip, ctx, { base, height: 20 * u * rise(ctx), size: 44, seed: 11, ink: 0.5, hue: GREEN, tint: 0.8, solid: 0.3, fade: 34, texture: 0.4, glyphs: ':.·' });
  scatter(strip, 12, 3, 24, (c, n, rnd) => blossom(strip, ctx, c, crest[c] + 1, 3 + Math.round(rnd * 2 * u + cellRand(n, 14)), n + 700, { ink: 0.5, hue: GREEN, solid: 0.28, bloom: 0.35, blossom: PURPLE, second: PINK }));
  skyline(strip, ctx, { base: crest, seed: 15, width: [4, 7], height: [2, 4], gap: [14, 48], roofs: ['pitched', 'pitched', 'spire'], ink: 0.55, hue: PINK, tint: 0.8, solid: 0.3 });
  haze(strip, ctx, { r0: base - 5, r1: base + 3, density: 0.45, seed: 13, ink: 0.35, hue: PINK, run: [8, 26] });
}

// a broad tree in blossom: a trunk and a crown that is the outline of a few overlapping lumps from its seed, so that no two are alike
function blossom(strip, ctx, c, base, h, seed, o) {
  const crown = Math.max(2, Math.round(h * 0.7)), top = base - h, lumps = h < 8 ? 1 : 3 + Math.floor(cellRand(seed, 1) * 3), wide = h * (0.38 + 0.18 * cellRand(seed, 2)), girth = h > 30 ? 1 : 0;
  for (let r = top + crown - 2; r <= base; r++) {
    strip.fill(c - girth, r, c + girth, r, o.solid, o.hue);
    for (let q = c - girth; q <= c + girth; q++) plot(strip, ctx, q, r, q === c && girth ? ':' : '|', o.ink, GOLD, 0.7);
  }
  for (let k = 0; k < crown; k++) {
    const y = (k + 0.5) / crown, r = top + k;
    let x0 = -wide * 0.62 * Math.sqrt(1 - (2 * y - 1) ** 2), x1 = -x0;
    for (let b = 1; b < lumps; b++) {
      const id = seed * 7 + b, d = (y - 0.25 - 0.5 * cellRand(id, 3)) / (0.2 + 0.2 * cellRand(id, 4));
      if (Math.abs(d) >= 1) continue;
      const mid = (cellRand(id, 5) - 0.5) * wide * 1.3, half = wide * (0.4 + 0.3 * cellRand(id, 6)) * Math.sqrt(1 - d * d);
      x0 = Math.min(x0, mid - half); x1 = Math.max(x1, mid + half);
    }
    const a = c + Math.round(x0), z = c + Math.round(x1);
    strip.fill(a, r, z, r, o.solid, o.hue);
    for (let q = a; q <= z; q++) {
      const rnd = cellRand(q * 57 + r, seed + 5);
      if (h < 7) plot(strip, ctx, q, r, rnd < o.bloom ? '*' : '▒', o.ink, rnd < o.bloom ? o.blossom : o.hue, 0.85);
      else if (q === a || q === z) plot(strip, ctx, q, r, k === 0 ? '_' : q === a ? '(' : ')', o.ink, o.hue, 0.85);
      else if (rnd < o.bloom) plot(strip, ctx, q, r, rnd < o.bloom * 0.4 ? '*' : rnd < o.bloom * 0.7 ? '°' : 'o', o.ink, cellRand(q >> 2, seed + (r >> 1)) < 0.75 ? o.blossom : o.second, 0.9, 0.06);
      else if (rnd < 0.7) plot(strip, ctx, q, r, k === 0 ? '_' : '░▒%'[Math.floor(cellRand(q + r * 31, seed + 6) * 3)], o.ink * 0.75, o.hue, 0.7);
    }
  }
}

// fields of flowers that follow a slope: each patch is one colour, a wash of body with rows of heads over rows of stems, thinner at its ends; some heads go to the list of glints
function fields(strip, ctx, crest, o) {
  const P = strip.period;
  scatter(strip, o.seed, o.min, o.max, (c0, n, rnd) => {
    const w = Math.round(o.wide[0] + (o.wide[1] - o.wide[0]) * rnd), hue = BLOOMS[Math.floor(cellRand(n, o.seed + 2) * 4)], slant = (cellRand(n, o.seed + 4) - 0.5) * 0.4, first = o.first + (n % 4) * Math.max(3, Math.round(4 * o.u)), deep = Math.round((7 + (n % 4) * 2) * o.u) + 3;
    if (wrapNoise(c0, P, o.mask, 40) > o.edge) return;
    for (let j = 0; j < w; j++) {
      const c = c0 + j, t = Math.sin((Math.PI * (j + 0.5)) / w) ** 0.5, d = Math.max(2, Math.round(deep * t)), top = crest[strip.wrap(c)] + first + Math.round((j - w / 2) * slant + 2 * wrapNoise(c, P, o.seed + 20, 16));
      for (let k = 0; k < d; k++) {
        const r = top + k;
        strip.fill(c, r, c, r, 0.36, hue);
        if (k % 3 !== 2) { plot(strip, ctx, c, r, o.heads[Math.floor(cellRand(c * 7 + r, o.seed + 1) * o.heads.length)], o.ink, hue, 0.95); if (o.keep && cellRand(c + n * 97, o.seed + 3) < 0.14) band.push(c, r, hue); }
        else if (c % 2) plot(strip, ctx, c, r, '|', o.ink * 0.8, GREEN, 0.8);
      }
    }
  });
}

// a village church: a square tower with a belfry, a clock and a tall spire with a cross, a nave with a pitched roof, lit windows and a door
function church(strip, ctx, c, base, u) {
  const tw = Math.round(8 * u) + 3, th = Math.round(15 * u) + 4, nw = Math.round(22 * u) + 8, nh = Math.round(11 * u) + 4, top = base - th, mid = c + (tw >> 1), n0 = c + tw, n1 = n0 + nw - 1;
  strip.fill(c, top, c + tw - 1, base, 0.5, PURPLE);
  strip.fill(n0, base - nh, n1, base, 0.46, PINK);
  for (let r = top; r <= base; r++) {
    plot(strip, ctx, c, r, '|', 0.75, PURPLE, 0.9); plot(strip, ctx, c + tw - 1, r, '|', 0.75, PURPLE, 0.9);
    for (let q = c + 1; q < c + tw - 1; q++) if (cellRand(q * 41 + r, 71) < 0.3) plot(strip, ctx, q, r, r % 3 ? ':' : '-', 0.5, PURPLE, 0.7);
  }
  for (let q = c; q < c + tw; q++) { plot(strip, ctx, q, top, '=', 0.75, PURPLE, 0.9); plot(strip, ctx, q, top + 6, '=', 0.75, PURPLE, 0.9); }
  for (let r = top + 1; r < top + 6; r++) for (let q = c + 1; q < c + tw - 1; q++) plot(strip, ctx, q, r, q === mid && r > top + 2 ? '|' : '░', 0.6, PURPLE, 0.6);
  plot(strip, ctx, mid, top + 4, 'O', 0.85, GOLD, 0.95, ctx.dark ? 0.3 : 0.2);
  plot(strip, ctx, mid, top + 9, '○', 0.85, GOLD, 0.95, ctx.dark ? 0.3 : 0.2);
  for (let k = 0; k < Math.round(tw * 1.4) + 2; k++) {
    const rh = Math.round(tw * 1.4) + 2, half = Math.round((tw / 2 + 1) * (1 - k / rh)), r = top - 1 - k;
    strip.fill(mid - half, r, mid + half, r, 0.5, PURPLE);
    if (!half) { plot(strip, ctx, mid, r, '^', 0.8, PURPLE, 0.95); plot(strip, ctx, mid, r - 1, '+', 0.85, GOLD, 0.95, 0.2); plot(strip, ctx, mid, r - 2, '|', 0.85, GOLD, 0.95); break; }
    plot(strip, ctx, mid - half, r, '/', 0.75, PURPLE, 0.9); plot(strip, ctx, mid + half, r, '\\', 0.75, PURPLE, 0.9);
    for (let q = mid - half + 1; q < mid + half; q++) plot(strip, ctx, q, r, k % 2 ? '▒' : '░', 0.55, PURPLE, 0.7);
  }
  for (let k = 0; k < nw / 2 + 1; k++) { // the roof of the nave
    const half = Math.round(nw / 2 - k * 0.9), r = base - nh - 1 - k, m = (n0 + n1) >> 1;
    if (half <= 0) break;
    strip.fill(m - half, r, m + half, r, 0.5, GOLD);
    plot(strip, ctx, m - half, r, '/', 0.75, GOLD, 0.9); plot(strip, ctx, m + half, r, '\\', 0.75, GOLD, 0.9);
    for (let q = m - half + 1; q < m + half; q++) plot(strip, ctx, q, r, '▓▒'[(q + k) % 2], 0.6, GOLD, 0.75);
  }
  for (let q = n0; q <= n1; q++) plot(strip, ctx, q, base - nh, '_', 0.75, PINK, 0.9);
  for (let q = n0 + 3; q < n1 - 2; q += 5) for (let r = base - nh + 3; r <= base - 5; r++) plot(strip, ctx, q, r, r === base - nh + 3 ? 'o' : '■', 0.8, GOLD, 0.95, r > base - nh + 3 ? 0.18 : 0);
  const door = n0 + (nw >> 1) - 1;
  for (let r = base - 4; r <= base; r++) for (let q = door; q <= door + 2; q++) plot(strip, ctx, q, r, r === base - 4 ? '^' : '█', 0.8, PURPLE, 0.95);
}

function paintOrchard(strip, ctx) {
  const u = unit(ctx), base = stand(ctx, 0.3), P = strip.period;
  const crest = ridge(strip, ctx, { base, height: 24 * u * rise(ctx), size: 52, seed: 21, ink: 0.55, hue: GREEN, tint: 0.8, solid: 0.36, fade: 30, texture: 0.3, glyphs: '.,·\'' });
  const house = skyline(strip, ctx, { base: crest, seed: 26, width: [Math.round(7 * u) + 1, Math.round(11 * u) + 2], height: [Math.round(4 * u) + 1, Math.round(7 * u) + 1], gap: [10, 40], roofs: ['pitched', 'pitched', 'flat'], ink: 0.62, hue: PINK, tint: 0.85, solid: 0.38, window: { hue: GOLD, lit: 0.45, hot: 0.1, pitch: 3 } });
  village = house.windows;
  for (let k = 0; k < 6; k++) { // the orchard: rows of trees down the slope, each row a little larger and darker
    scatter(strip, 25 + k, 4 + k, 9 + 2 * k, (c, n, rnd) => {
      if (wrapNoise(c, P, 24, 40) < 0.3) return;
      blossom(strip, ctx, c, crest[c] + 2 + k * Math.max(2, Math.round(4 * u)), Math.round(4 * u) + 2 + (k >> 1) + Math.round(rnd * 2), n + k * 50, { ink: 0.55 + 0.03 * k, hue: GREEN, solid: 0.3, bloom: 0.55, blossom: (n + k) % 3 ? PINK : PURPLE, second: PURPLE });
    });
  }
  const at = lane(ctx, 'left', 0.12, Math.round(P * 0.34));
  church(strip, ctx, at, Math.max(crest[at], crest[at + 14]) + 9, u);
}

// a window of the village goes dark now and then
function liveOrchard(live, ctx) {
  if (ctx.still || ctx.solved > 0.5) return;
  for (let k = 0; k < village.length; k += 2) if (Math.sin(ctx.time * 0.06 + cellRand(village[k] * 7 + village[k + 1], 5) * 6.28) < -0.3) plot(live, ctx, village[k], village[k + 1], '·', 0.4, PINK, 0.5);
}

// a windmill: a tapered tower of brick under a cap; its hub and the length of its sails go to `mill`
function windmill(strip, ctx, c, base, h) {
  for (let k = 0; k <= h; k++) {
    const half = 3 + Math.round((3.4 * k) / h), r = base - h + k;
    strip.fill(c - half, r, c + half, r, 0.36, GOLD);
    plot(strip, ctx, c - half, r, k % 5 === 4 ? '|' : '/', 0.6, GOLD, 0.8); plot(strip, ctx, c + half, r, k % 5 === 4 ? '|' : '\\', 0.6, GOLD, 0.8);
    for (let q = c - half + 1; q < c + half; q++) if (cellRand(q * 41 + r, 71) < 0.3) plot(strip, ctx, q, r, r % 2 ? ':' : '-', 0.45, GOLD, 0.6);
  }
  sprite(strip, ctx, c - 4, base - h - 4, ['   _^_   ', '  /▓▓▓\\  ', ' /▓▓▓▓▓\\ ', '/▓▓▓▓▓▓▓\\'], { ink: 0.65, hue: PURPLE, tint: 0.9, solid: 0.4 });
  plot(strip, ctx, c, base - h + 3, '■', 0.7, PINK, 0.9, ctx.dark ? 0.2 : 0.12);
  for (let r = base - 2; r <= base; r++) plot(strip, ctx, c, r, '▓', 0.6, PURPLE, 0.85);
  mill = { c, r: base - h - 2, len: Math.round(h * 0.62) };
}

function paintFarm(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.55), P = strip.period;
  band = [];
  const crest = ground(strip, ctx, { row: base, bumps: 9 * u, size: 56, seed: 31, ink: 0.6, hue: GREEN, tint: 0.8, solid: 0.42, fade: 32, texture: 0.25, glyphs: '.,\'' });
  fields(strip, ctx, crest, { first: 4, u, min: 14, max: 40, wide: [20, 50], seed: 33, ink: 0.62, heads: '●▲●*', mask: 35, edge: 0.78, keep: true });
  for (let c = 0; c < P; c++) { // the picket fence on the crest, with gaps
    if (wrapNoise(c, P, 32, 34) > 0.74) continue;
    plot(strip, ctx, c, crest[c] - 1, c % 3 ? '=' : '|', 0.65, GOLD, 0.75);
    if (c % 3 === 0) plot(strip, ctx, c, crest[c] - 2, '^', 0.65, GOLD, 0.75);
  }
  haze(strip, ctx, { r0: base - 7 * u, r1: base + 1, density: 0.3, seed: 34, ink: 0.4, hue: PINK, run: [6, 22] });
  const at = lane(ctx, 'right', 0.3, Math.round(P * 0.2)), glass = Math.round(P * 0.63);
  scatter(strip, 35, 26, 64, (c, n, rnd) => {
    if (Math.abs(c - at) < 30 * u + 6 || (c > glass - 10 && c < glass + 32)) return;
    if (n % 4 === 3) { for (let k = 0; k < 3; k++) sprite(strip, ctx, c + k * 4, crest[c] + 2 - HIVE.length + (k % 2), HIVE, { ink: 0.6, hue: GOLD, tint: 0.85, solid: 0.4 }); return; }
    blossom(strip, ctx, c, crest[c] + 1, Math.round((9 + 8 * rnd) * u) + 2, n + 300, { ink: 0.58, hue: GREEN, solid: 0.34, bloom: 0.45, blossom: n % 2 ? PINK : PURPLE, second: GOLD });
  });
  windmill(strip, ctx, at, crest[at] + 1, Math.round(27 * u) + 4);
  sprite(strip, ctx, glass, Math.max(crest[glass], crest[strip.wrap(glass + 20)]) - GLASSHOUSE.length + 2, GLASSHOUSE, { ink: 0.6, hue: PURPLE, tint: 0.8, solid: 0.38 });
}

// a weeping willow: a dome on a thick trunk, with strands that hang from it at their own lengths
function willow(strip, ctx, c, base, h, seed) {
  const dome = Math.round(h * 0.3), wide = Math.round(h * 0.44), top = base - h;
  for (let r = top + dome - 2; r <= base; r++) {
    strip.fill(c - 1, r, c + 1, r, 0.4, GOLD);
    for (let q = -1; q <= 1; q++) plot(strip, ctx, c + q, r, q ? '|' : ':', 0.6, GOLD, 0.7);
  }
  for (let k = 0; k < dome; k++) {
    const half = Math.round(wide * Math.sqrt(1 - (1 - (k + 1) / dome) ** 2) * (0.9 + 0.1 * cellRand(k, seed))), r = top + k;
    strip.fill(c - half, r, c + half, r, 0.38, GREEN);
    for (let q = c - half; q <= c + half; q++) {
      if (q === c - half || q === c + half) plot(strip, ctx, q, r, k === 0 ? '_' : q < c ? '(' : ')', 0.55, GREEN, 0.85);
      else if (cellRand(q * 57 + r, seed + 5) < 0.6) plot(strip, ctx, q, r, k === 0 ? '_' : '░▒;'[Math.floor(cellRand(q + r * 31, seed + 6) * 3)], 0.45, cellRand(q >> 2, seed + r) < 0.2 ? GOLD : GREEN, 0.75);
    }
  }
  for (let q = -wide; q <= wide; q++) {
    if (Math.abs(q) < 2) continue;
    const len = Math.round(h * (0.2 + 0.3 * cellRand(q, seed + 1)) * (0.55 + (0.45 * Math.abs(q)) / wide));
    for (let k = 0; k < len; k++) {
      strip.fill(c + q, top + dome + k, c + q, top + dome + k, 0.3, GREEN);
      plot(strip, ctx, c + q, top + dome + k, k === len - 1 ? '\'' : (k + q) % 5 === 0 ? ':' : '|', 0.55, cellRand(q + k * 7, seed + 2) < 0.18 ? GOLD : GREEN, 0.8);
    }
  }
}

// a poplar: a slim spindle of leaves on a short trunk
function poplar(strip, ctx, c, base, h, seed) {
  const top = base - h, crown = h - 4;
  for (let r = base - 4; r <= base; r++) { strip.fill(c, r, c, r, 0.4, GOLD); plot(strip, ctx, c, r, '|', 0.6, GOLD, 0.7); }
  for (let k = 0; k < crown; k++) {
    const half = Math.round(h * 0.085 * Math.sin((Math.PI * (k + 0.6)) / (crown + 0.6)) ** 0.55 + 0.6 * cellRand(k >> 1, seed)), r = top + k;
    strip.fill(c - half, r, c + half, r, 0.38, GREEN);
    for (let q = c - half; q <= c + half; q++) {
      if (!half) plot(strip, ctx, q, r, '^', 0.55, GREEN, 0.85);
      else if (q === c - half || q === c + half) plot(strip, ctx, q, r, q < c ? '(' : ')', 0.55, GREEN, 0.85);
      else if (cellRand(q * 57 + r, seed + 5) < 0.7) plot(strip, ctx, q, r, '░▒|'[Math.floor(cellRand(q + r * 31, seed + 6) * 3)], 0.45, cellRand(q, seed + (r >> 2)) < 0.2 ? GOLD : GREEN, 0.75);
    }
  }
}

function paintMeadow(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.8), P = strip.period;
  ears = []; nests[0] = [];
  const crest = ridge(strip, ctx, { base, height: 8 * u, size: 46, seed: 41, ink: 0.62, hue: GREEN, tint: 0.75, solid: 0.5, fade: 34, texture: 0.5, floor: 0.5, glyphs: ',.;"\'' });
  const tall = lane(ctx, 'right', 0.85, Math.round(P * 0.36)), gate = lane(ctx, 'left', 0.25, Math.round(P * 0.1)), great = gate + Math.round(24 * u) + 6, basket = Math.round(P * 0.74), slim = Math.round(P * 0.86);
  scatter(strip, 45, 38, 86, (c, n, rnd) => {
    if (Math.abs(c - tall) < 30 * u + 4 || Math.abs(c - slim) < 14 || Math.abs(c - great) < 34 * u || Math.abs(c - gate) < 14) return;
    blossom(strip, ctx, c, crest[c] + 1, Math.round((20 + 18 * rnd) * u) + 2, n + 3, { ink: 0.62, hue: GREEN, solid: 0.38, bloom: 0.38, blossom: BLOOMS[n % 3], second: n % 2 ? GOLD : PURPLE });
  });
  blossom(strip, ctx, great, crest[great] + 1, Math.round(58 * u) + 4, 77, { ink: 0.68, hue: GREEN, solid: 0.42, bloom: 0.5, blossom: PINK, second: PURPLE });
  for (let c = gate - 10; c < gate + 28; c++) { // the fence and the gate in it
    const r = crest[strip.wrap(c)] + 1;
    if (c > gate && c < gate + 16) continue;
    for (let k = 1; k <= 3; k++) { strip.fill(c, r - k, c, r - k, 0.34, GOLD); plot(strip, ctx, c, r - k, k === 2 && c % 3 ? '=' : c % 3 === 0 ? '|' : ' ', 0.65, GOLD, 0.75); }
  }
  sprite(strip, ctx, gate, crest[gate] + 1 - GATE.length + 1, GATE, { ink: 0.7, hue: GOLD, tint: 0.9, solid: 0.42 });
  willow(strip, ctx, tall, crest[tall] + 1, Math.round(54 * u), 9);
  for (let k = 0; k < 3; k++) poplar(strip, ctx, slim + k * 9 - 9, crest[strip.wrap(slim + k * 9 - 9)] + 1, Math.round((48 - 7 * ((k + 1) % 3)) * u), 17 + k);
  scatter(strip, 47, 7, 24, (c, n, rnd) => { // clumps of daffodils
    const r = crest[c] + 4 + Math.round(rnd * 22 * u), w = 2 + (n % 4);
    for (let q = 0; q <= w; q++) { plot(strip, ctx, c + q, r - (q % 2), '*', 0.75, n % 5 ? GOLD : PINK, 0.95, 0.08); plot(strip, ctx, c + q, r + 1 - (q % 2), '|', 0.6, GREEN, 0.8); }
  });
  scatter(strip, 49, 30, 76, (c, n, rnd) => {
    const art = RABBITS[n % 3], r = crest[c] + 6 + Math.round(rnd * 18 * u) - art.length;
    sprite(strip, ctx, c, r, art, { ink: 0.7, hue: GOLD, tint: 0.45, solid: 0.4 });
    ears.push(c + art[0].search(/\S/), r, n % 3 === 2 ? 1 : 0);
  });
  scatter(strip, 51, 12, 30, (c, n, rnd) => nests[0].push(c, crest[c] + 5 + Math.round(rnd * 20 * u), n));
  sprite(strip, ctx, basket, crest[basket] + 9, BASKET, { ink: 0.7, hue: GOLD, tint: 0.85, solid: 0.4 });
  for (let j = 2; j < 11; j++) plot(strip, ctx, basket + j, crest[basket] + 11, '●○◇'[j % 3], 0.8, HUES[j & 3], 0.95, 0.08);
}

// a tall flower: a head, a stem and a pair of leaves; the head's centre goes to the list of tips
function flower(strip, ctx, c, base, h, kind, hue) {
  for (let r = base - h + 3; r <= base; r++) plot(strip, ctx, c, r, '|', 0.65, GREEN, 0.85);
  const leaf = base - Math.max(1, h >> 2);
  plot(strip, ctx, c - 1, leaf, '\\', 0.6, GREEN, 0.85); plot(strip, ctx, c + 1, leaf - 1, '/', 0.6, GREEN, 0.85);
  sprite(strip, ctx, c - 1, base - h, HEADS[kind], { ink: 0.8, hue, tint: 0.95, solid: 0.45 });
  tips.push(c, base - h + 1, hue);
}

function paintFront(strip, ctx) {
  const u = unit(ctx);
  tips = []; nests[1] = [];
  turf = ground(strip, ctx, { row: ctx.ground, bumps: 2.4, size: 18, seed: 61, ink: 0.6, hue: GREEN, tint: 0.75, solid: 0.55, fade: 12, texture: 0.8, floor: 0.6, glyphs: ',;"\'|.' });
  scatter(strip, 65, 130, 200, (c, n, rnd) => blossom(strip, ctx, c, ctx.ground + 2, Math.round((44 + 16 * rnd) * u), n + 61, { ink: 0.68, hue: GREEN, solid: 0.44, bloom: 0.45, blossom: n % 2 ? PURPLE : PINK, second: GOLD }));
  for (let c = 0; c < strip.period; c++) { // long grass
    const h = 1 + Math.floor(3.5 * wrapNoise(c, strip.period, 62, 5) * cellRand(c, 63) + cellRand(c, 64));
    for (let k = 1; k <= h; k++) plot(strip, ctx, c, turf[c] - k, k === h ? '/|\\'[c % 3] : '|', 0.6, GREEN, k % 2 ? 0.85 : 0.6);
  }
  scatter(strip, 67, 4, 13, (c, n, rnd) => {
    const kind = ['tulip', 'tulip', 'crocus', 'daffodil'][Math.floor(cellRand(n, 68) * 4)];
    flower(strip, ctx, c, turf[c] + (n % 3 === 0 ? 4 : 0), 5 + Math.round(rnd * 5 * Math.max(0.8, u)), kind, kind === 'daffodil' ? GOLD : [PURPLE, PINK, PURPLE, PINK, GOLD][n % 5]);
  });
  scatter(strip, 69, 20, 48, (c, n) => nests[1].push(c, turf[c] + 3, n));
}

// how far an egg of the hunt is out of the grass, 0 to 1: one after another they come half out and sink again, and a solve brings every one up
function risen(n, count, ctx) {
  if (ctx.solved > 0.5) return 1;
  if (ctx.still) return n % 3 ? 0 : 0.7;
  const span = count + 2, beat = (((ctx.time / BEAT - n * 1.7) % span) + span) % span;
  return 0.7 * smooth(0, 0.7, beat) * smooth(7.7, 7, beat);
}

function showEggs(live, ctx, list, art) {
  for (let k = 0; k < list.length; k += 3) {
    const n = list[k + 2], shown = Math.round(art.length * risen(n, list.length / 3, ctx));
    for (let j = 0; j < shown; j++) {
      const row = art[j], r = list[k + 1] - shown + j + 1;
      for (let q = 0; q < row.length; q++) if (row[q] !== ' ') plot(live, ctx, list[k] + q, r, row[q], 0.8, row[q] === '●' ? HUES[n % 3] : HUES[(n + 1) % 3], 0.95, row[q] === '●' ? 0 : 0.12);
    }
  }
}

// the sails of the windmill turn, and the tulip bands glint while Check or Reveal plays and here and there once the puzzle is solved
function liveFarm(live, ctx) {
  if (mill) {
    for (let s = 0; s < 4; s++) {
      const a = ctx.time * 0.22 + (s * Math.PI) / 2, dx = Math.sin(a), dy = -Math.cos(a), ch = Math.abs(dx) > 0.92 ? '-' : Math.abs(dy) > 0.92 ? '|' : dx * dy < 0 ? '/' : '\\';
      for (let q = 1; q <= mill.len; q++) {
        const c = mill.c + Math.round(q * dx), r = mill.r + Math.round(q * dy);
        plot(live, ctx, c, r, ch, 0.8, GOLD, 0.9);
        if (q > 2) for (let w = 1; w <= 2; w++) plot(live, ctx, c + Math.round(-dy * w), r + Math.round(dx * w), '#', 0.6, PINK, 0.8);
      }
    }
    plot(live, ctx, mill.c, mill.r, '●', 0.8, PURPLE, 0.9, 0.1);
  }
  const flash = glintAge < GLINT_LIFE ? Math.sin((Math.PI * glintAge) / GLINT_LIFE) : 0;
  if (flash <= 0 && ctx.solved < 0.5) return;
  for (let k = 0; k < band.length; k += 3) {
    const on = flash > 0 ? cellRand(k, 81) < 0.7 : Math.sin(ctx.time * 0.5 + k) > 0.6;
    if (on) plot(live, ctx, band[k], band[k + 1], '*', 0.75, band[k + 2], 1, 0.3 + 0.5 * flash);
  }
}

// the eggs of the meadow, and the ears of the rabbits, which twitch one rabbit at a time
function liveMeadow(live, ctx) {
  showEggs(live, ctx, nests[0], EGGS[0]);
  if (ctx.still) return;
  for (let k = 0; k < ears.length; k += 3) {
    if (Math.sin(ctx.time * 1.3 + k * 2.1) < 0.8) continue;
    const up = ears[k + 2];
    plot(live, ctx, ears[k], ears[k + 1], up ? '/' : '|', 0.65, GOLD, 0.35); plot(live, ctx, ears[k] + 1, ears[k + 1], up ? '\\' : '|', 0.65, GOLD, 0.35);
  }
}

// the largest eggs, the wave of light that a finished entry sends through the tall flowers, and the rabbit that hops along the front
function liveFront(live, ctx) {
  showEggs(live, ctx, nests[1], EGGS[1]);
  if (waveAge < WAVE_LIFE || solveAge < SOLVE_LIFE) {
    const u = solveAge < SOLVE_LIFE ? (solveAge / SOLVE_LIFE) * 2 % 1 : waveAge / WAVE_LIFE, at = live.col(ctx.width * u), P = live.period;
    for (let k = 0; k < tips.length; k += 3) {
      const d = Math.abs(((tips[k] - at + P * 1.5) % P) - P / 2);
      if (d < 9) plot(live, ctx, tips[k], tips[k + 1], '◆', 0.85, tips[k + 2], 1, 0.6 * (1 - d / 9));
    }
  }
  if (ctx.still || eventAge >= HOP_LIFE || eventCount % 2 !== 1) return;
  const c = live.col(-40 + (ctx.width + 80) * (eventAge / HOP_LIFE)), air = Math.floor(eventAge * 5) % 2, art = HOP[air];
  art.forEach((row, k) => { for (let j = 0; j < row.length; j++) if (row[j] !== ' ') plot(live, ctx, c + j, turf[live.wrap(c)] - 5 - air + k, row[j], 0.8, GOLD, 0.35, row[j] === '●' ? 0.3 : 0); });
}

// one butterfly on the screen: two wings that open and shut
function butterfly(layer, ctx, c, r, n, ink) {
  const wings = FLAP[Math.floor(ctx.time * 5 + n * 1.7) % 2];
  plot(layer, ctx, c, r, wings[0], ink, HUES[n & 3], 0.9, ctx.dark ? 0.1 : 0); plot(layer, ctx, c + 1, r, wings[1], ink, HUES[n & 3], 0.9, ctx.dark ? 0.1 : 0);
}

// the butterflies in front of everything: a few that wander, the swarm that crosses the page, and the swarm that a solve lifts from the meadow
function butterflies(layer, ctx) {
  const t = ctx.time, span = ctx.ground - ctx.top, wander = FLUTTER + (ctx.solved > 0.5 ? FLUTTER : 0);
  for (let n = 0; n < wander; n++) {
    const x = (((cellRand(n, 91) * (ctx.cols + 12) + t * (0.5 + cellRand(n, 92))) % (ctx.cols + 12)) + ctx.cols + 12) % (ctx.cols + 12) - 6;
    butterfly(layer, ctx, Math.round(x + 3 * Math.sin(t * 0.7 + n)), Math.round(ctx.top + 3 + cellRand(n, 93) * (span - 8) + 2.5 * Math.sin(t * 0.45 + n * 2)), n, 0.6);
  }
  if (eventAge < SWARM_LIFE && eventCount % 2 === 0 && eventCount > 0) {
    const u = eventAge / SWARM_LIFE, env = smooth(0, 0.06, u) * smooth(1, 0.94, u);
    for (let n = 0; n < SWARM; n++) butterfly(layer, ctx, Math.round(-30 + (ctx.cols + 60) * u + 26 * (cellRand(n, 94) - 0.5) + 3 * Math.sin(t + n)), Math.round(ctx.top + 6 + span * (0.1 + 0.5 * u) + 18 * (cellRand(n, 95) - 0.5) + 2 * Math.sin(t * 0.8 + n * 3)), n, 0.7 * env);
  }
  if (solveAge < SOLVE_LIFE) {
    const u = solveAge / SOLVE_LIFE, env = smooth(1, 0.8, u);
    for (let n = 0; n < RISE; n++) butterfly(layer, ctx, Math.round(cellRand(n, 96) * ctx.cols + 4 * Math.sin(t * 2 + n)), Math.round(ctx.ground - 6 - (span - 8) * u * (0.5 + 0.5 * cellRand(n, 97)) + 2 * Math.sin(t * 3 + n * 2)), n, 0.8 * env);
  }
}

// petals from a place on the page, flung up and sideways
function fling(ctx, x, y, n) {
  for (let i = 0; i < n; i++) { const k = ++seq; ctx.emit({ x: x + (cellRand(k, 1) - 0.5) * ctx.cell * 4, y, vx: (cellRand(k, 2) - 0.4) * 36, vy: -(26 + cellRand(k, 3) * 40), ph: cellRand(k, 4) * 6.28, hue: BLOOMS[k & 3], life: 0, flung: true }); }
}

/**
 * The scene of Easter.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'easter',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky },
    { id: 'hills', depth: 0.12, period: PERIOD.hills, paint: paintHills },
    { id: 'orchard', depth: 0.3, period: PERIOD.orchard, paint: paintOrchard, live: liveOrchard },
    { id: 'farm', depth: 0.55, period: PERIOD.farm, paint: paintFarm, live: liveFarm },
    { id: 'meadow', depth: 0.8, period: PERIOD.meadow, paint: paintMeadow, live: liveMeadow },
    { id: 'front', depth: 1, period: PERIOD.front, paint: paintFront, live: liveFront },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') fling(ctx, Number.isFinite(d.x) ? d.x : ctx.width / 2, yOf(ctx, ctx.ground - 4), 4);
    else if (kind === 'word') waveAge = 0;
    else if (kind === 'check' || kind === 'reveal') glintAge = 0;
    else if (kind === 'solve') {
      solveAge = 0; glintAge = 0;
      for (let i = 0; i < 120; i++) { const k = ++seq; ctx.emit({ x: cellRand(k, 1) * ctx.width, y: (cellRand(k, 2) - 0.5) * ctx.height * 0.6, vx: (cellRand(k, 3) - 0.3) * 18, vy: 40 + cellRand(k, 4) * 60, ph: cellRand(k, 5) * 6.28, hue: HUES[k & 3], life: 0, shower: true }); }
    }
  },

  busy: () => waveAge < WAVE_LIFE || glintAge < GLINT_LIFE || solveAge < SOLVE_LIFE || eventAge < (eventCount % 2 ? HOP_LIFE : SWARM_LIFE),

  paint(layer, ctx) {
    const dt = ctx.dt;
    waveAge += dt; glintAge += dt; solveAge += dt; eventAge += dt;
    if (!ctx.still && eventAge > (eventCount % 2 ? HOP_LIFE : SWARM_LIFE) && ctx.time >= eventAt) { eventCount++; eventAge = 0; eventAt = ctx.time + EVENT_EVERY * (0.7 + 0.6 * cellRand(eventCount, 9)); }
    if (!ctx.still) butterflies(layer, ctx);
  },

  particles: {
    max: MAX_PETALS,
    rate: 4,
    spawn(ctx) {
      const k = ++seq, first = spawned++ < MAX_PETALS;
      return { x: first ? cellRand(k, 1) * ctx.width : -6 + cellRand(k, 1) * ctx.width, y: first ? cellRand(k, 2) * ctx.height : -4, vx: 4 + cellRand(k, 3) * 7, vy: 5 + cellRand(k, 4) * 6, ph: cellRand(k, 5) * 6.28, hue: BLOOMS[k & 3], life: 0 };
    },
    step(p, dt, ctx) {
      p.life += dt;
      if (p.flung) p.vy += 46 * dt;
      p.x += (p.vx + Math.sin(p.life * 1.1 + p.ph) * 7) * dt; p.y += p.vy * dt;
      return p.y < yOf(ctx, ctx.ground + 4) && p.x < ctx.width + 8 && p.life < 70;
    },
    sprite(p, ctx) {
      if (p.shower) return [Math.floor(p.life * 2 + p.ph) % 2 ? '*' : '●', 0.85, 0.95, ctx.dark ? 0.3 : 0.15, p.hue];
      return [Math.floor(p.life * 1.5 + p.ph) % 2 ? '°' : ',', p.flung ? 0.75 : 0.5, 0.9, 0, p.hue];
    },
  },
};
