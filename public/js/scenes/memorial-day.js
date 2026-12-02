// ── memorial-day ── a hillside of remembrance at first light, seen from the side in six layers ───
// One quiet place from the sky down to the poppies at the wall. The sky holds long thin clouds and a low
// sun whose warm light spreads along the horizon over the minutes, and a single hawk that circles. Far
// back stands a blue range. In front of it rolls a green hill with long rows of small pale markers, clumps
// of trees and a white colonnade with a pediment on its crest. Nearer lies the field: larger markers in
// ordered rows that follow the slope, drifts of red poppies between the sections, old oaks and a tall bell
// tower of pale stone. Then the near slope: rows of headstones with small flags beside them, broad oaks
// whose crowns are each a different outline, a wreath on its stand, and a tall flagpole that rises more
// than a third of the page, its flag in red, white and blue at half staff, moving in the wind. Along the
// bottom runs a dry-stone wall behind tall poppies in long grass, with a great oak that rises through
// half the page. Every layer is a solid body down to where the next one covers it, paler the farther
// away, and drifts sideways at its own speed, the far ones slowest, wrapping. Petals rise from the field on
// the wind, and now and then a single bird crosses the whole page. Nothing plays. A typed letter sends one
// soft wisp of wind from its column, a finished entry sends longer ones across the page, Check and Reveal
// stir the small flags and lift a few petals, and a solve lets a slow wave of wind cross the whole page
// while petals lift from the poppies as it passes, the flag rises to the top of its staff and the light
// turns warm; the flag stays up and the light stays warm afterwards. Reduced motion shows the hillside
// without drift.
import { cellRand } from '../ascii.js';
import { clamp, smooth, plot, xOf, yOf, colAt, baseRow, unit, wrapNoise, ridge, ground, haze, celestial, scatter, sprite } from './kit.js';

const BLUE = 0.2, OCHRE = 0.5, ROSE = 0.7, GREEN = 0.9; // the accents of the day
const STIR_LIFE = 1.6, SOLVE_LIFE = 3.6, BIRD_LIFE = 34, EVENT_EVERY = 62; // seconds
const MAX_PETALS = 50, WISPS = 28, RAYS = 20;
const PERIOD = { range: 560, hill: 500, field: 460, slope: 420, wall: 380 }; // the least width of each strip in cells
const STONE = ['.-.', '|+|', '|_|'];
const WREATH = [' (@@) ', '(@  @)', ' (@@) ', '  /\\  ', ' /  \\ '];
const HEADS = [['\\▓▓/', ' \\/ '], ['(██)', ' \\/ '], [' ▓▓▓ ', '(▓▓▓)', ' \\▼/ '], [' ● ', ' ) ']]; // three open poppies and a bud

let seq = 0, spawned = 0, stirAge = 9, solveAge = 9, birdAge = 99, birdAt = 26, birdCount = 0, wispNext = 0;
let pole = null, pennants = [], sun = { c: 0, r: 0 }, sky = null;
const wisps = Array.from({ length: WISPS }, () => ({ c: 0, r: 0, age: 9, life: 1, len: 8 }));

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

// the warmth of the light, 0 to 1: it comes and goes over minutes and stays once the puzzle is solved
const warmth = (ctx) => clamp((ctx.still ? 0.5 : 0.5 + 0.4 * Math.sin(ctx.time * 0.012)) + ctx.solved, 0, 1);

function paintSky(strip, ctx) {
  const horizon = stand(ctx, 0.12), u = unit(ctx), warm = warmth(ctx), P = strip.period, free = ctx.free[0], tight = narrow(ctx) && free;
  sky = strip;
  sun = tight ? { c: (free.c0 + free.c1) >> 1, r: (free.r0 + free.r1) >> 1 } : { c: Math.round(ctx.cols * 0.62), r: Math.max(ctx.top + 5, horizon - Math.round(20 * u)) };
  for (let r = ctx.top; r < horizon + 4; r++) {
    const e = (r - ctx.top) / (horizon + 4 - ctx.top);
    for (let c = 0; c < P; c++) {
      const i = r * P + c, near = clamp(1 - Math.abs(c - sun.c) / (P * (0.14 + 0.2 * warm)), 0, 1) * e;
      if (cellRand(i, 3) < 0.04 + 0.2 * e * e + 0.3 * near) { strip.amp[i] = 0.06 + 0.08 * e + 0.1 * near; strip.hue[i] = cellRand(i, 4) < near * 1.4 ? OCHRE : BLUE; strip.tint[i] = 0.5 + 0.3 * near; }
    }
  }
  haze(strip, ctx, { r0: ctx.top + 1, r1: Math.max(ctx.top + 6, horizon - 12), density: 0.3, seed: 5, ink: 0.36, hue: ROSE, tint: 0.4, run: [14, 44] });
  for (let k = 0; k < RAYS; k++) { // the rays of the low sun
    const a = (6.283 * (k + 0.5)) / RAYS, len = Math.round((16 + 30 * warm) * u * (0.7 + 0.3 * cellRand(k, 6)));
    for (let q = Math.round(6 * u) + 2; q < len; q += 2) plot(strip, ctx, sun.c + Math.round(q * Math.sin(a) * 1.5), sun.r - Math.round(q * Math.cos(a)), '·', 0.3 + 0.25 * warm, OCHRE, 0.8, 0.1 * warm);
  }
  celestial(strip, ctx, { c: sun.c, r: sun.r, radius: Math.round(4 * u), hue: OCHRE, hot: (ctx.dark ? 0.2 : 0.3) + 0.2 * warm, halo: 6 + 3 * warm });
}

// the hawk that circles high in the sky
function liveSky(live, ctx) {
  if (ctx.still) return;
  const t = ctx.time * 0.16, c = Math.round(ctx.cols * 0.3 + 16 * Math.cos(t)), r = ctx.top + 5 + Math.round(3 * Math.sin(t)), up = Math.sin(ctx.time * 1.1) > 0.3;
  plot(live, ctx, c - 1, r, up ? '\\' : '-', 0.6, OCHRE, 0.3); plot(live, ctx, c, r, up ? '_' : '^', 0.6, OCHRE, 0.3); plot(live, ctx, c + 1, r, up ? '/' : '-', 0.6, OCHRE, 0.3);
}

function paintRange(strip, ctx) {
  const u = unit(ctx), base = stand(ctx, 0.12);
  ridge(strip, ctx, { base, height: 24 * u * rise(ctx), size: 38, seed: 11, ink: 0.55, hue: BLUE, tint: 0.85, solid: 0.3, fade: 34, texture: 0.4, glyphs: ':.·' });
  haze(strip, ctx, { r0: base - 6, r1: base + 2, density: 0.45, seed: 13, ink: 0.4, hue: OCHRE, run: [8, 28] });
}

// an oak: a trunk and a crown that is the outline of a few overlapping lumps from its seed, so that no two are alike
function oak(strip, ctx, c, base, h, seed, o) {
  const crown = Math.max(2, Math.round(h * 0.68)), top = base - h, lumps = h < 8 ? 1 : 3 + Math.floor(cellRand(seed, 1) * 3), wide = h * (0.42 + 0.2 * cellRand(seed, 2)), girth = h > 30 ? 1 : 0;
  for (let r = top + crown - 2; r <= base; r++) {
    strip.fill(c - girth, r, c + girth, r, o.solid, GREEN);
    for (let q = c - girth; q <= c + girth; q++) plot(strip, ctx, q, r, q === c && girth ? ':' : '|', o.ink, OCHRE, 0.7);
  }
  for (let k = 0; k < crown; k++) {
    const y = (k + 0.5) / crown, r = top + k;
    let x0 = -wide * 0.62 * Math.sqrt(1 - (2 * y - 1) ** 2), x1 = -x0;
    for (let b = 1; b < lumps; b++) {
      const id = seed * 7 + b, d = (y - 0.25 - 0.5 * cellRand(id, 3)) / (0.2 + 0.2 * cellRand(id, 4));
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
  }
}

// rows of markers that follow a slope: the sections are the stretches where a wide noise is low, and `mark` draws one marker
function rows(strip, crest, o, mark) {
  const P = strip.period;
  for (let k = 0; k < o.count; k++) {
    for (let c = (k * o.shift) % o.pitch; c < P; c += o.pitch) {
      if (wrapNoise(c, P, o.seed, 46) > o.edge) continue;
      mark(c, crest[c] + o.first + Math.round(k * o.step + 1.5 * wrapNoise(c, P, o.seed + 1 + k, 30)), k);
    }
  }
}

// drifts of poppies on a slope, in the stretches that the markers leave free
function drifts(strip, ctx, crest, o) {
  scatter(strip, o.seed, o.min, o.max, (c, n, rnd) => {
    if (wrapNoise(c, strip.period, o.mask, 46) < o.edge) return;
    const r = crest[c] + o.first + Math.round(rnd * o.depth), w = 3 + Math.round(cellRand(n, o.seed + 1) * o.wide);
    for (let q = 0; q <= w; q++) {
      const up = Math.round(cellRand(q + n * 9, o.seed + 2) * 2);
      plot(strip, ctx, c + q, r - up, cellRand(q + n, o.seed + 3) < 0.5 ? '*' : '•', o.ink, ROSE, 0.95, 0.06);
      if (o.stems) plot(strip, ctx, c + q, r - up + 1, '|', o.ink * 0.7, GREEN, 0.8);
    }
  });
}

// a colonnade of white stone: broad steps, a row of columns under an entablature and a pediment with a small sun in it
function colonnade(strip, ctx, c, base, u) {
  const n = Math.round(7 * u) + 3, w = n * 4 + 2, c1 = c + w - 1, h = Math.round(8 * u) + 4, top = base - h, mid = c + (w >> 1), edge = { ink: 0.7, hue: BLUE, tint: 0.5 };
  for (let k = 0; k < 3; k++) { strip.fill(c - 2 - k * 2, base - k, c1 + 2 + k * 2, base - k, 0.46, BLUE); for (let q = c - 2 - k * 2; q <= c1 + 2 + k * 2; q++) plot(strip, ctx, q, base - k, k ? '=' : '▒', edge.ink, BLUE, 0.5); }
  strip.fill(c, top - 1, c1, base - 3, 0.38, BLUE);
  for (let i = 0; i < n; i++) {
    const q = c + 2 + i * 4;
    for (let r = top + 1; r <= base - 3; r++) { plot(strip, ctx, q, r, '|', edge.ink, BLUE, 0.5); plot(strip, ctx, q + 1, r, ':', 0.55, BLUE, 0.4); }
    plot(strip, ctx, q - 1, top + 1, '=', edge.ink, BLUE, 0.5); plot(strip, ctx, q + 2, top + 1, '=', edge.ink, BLUE, 0.5);
  }
  for (let q = c - 1; q <= c1 + 1; q++) { plot(strip, ctx, q, top, '=', edge.ink, BLUE, 0.5); plot(strip, ctx, q, top - 1, '▒', edge.ink, BLUE, 0.5); }
  for (let k = 0; k < (w >> 1); k++) {
    const half = (w >> 1) - 1 - k, r = top - 2 - (k >> 1);
    if (half < 0) break;
    strip.fill(mid - half, r, mid + half, r, 0.42, BLUE);
    plot(strip, ctx, mid - half, r, '/', edge.ink, BLUE, 0.5); plot(strip, ctx, mid + half, r, '\\', edge.ink, BLUE, 0.5);
  }
  plot(strip, ctx, mid, top - 4, '○', 0.8, OCHRE, 0.95, ctx.dark ? 0.3 : 0.2);
}

function paintHill(strip, ctx) {
  const u = unit(ctx), base = stand(ctx, 0.3), P = strip.period;
  const crest = ridge(strip, ctx, { base, height: 15 * u * rise(ctx), size: 50, seed: 21, ink: 0.55, hue: GREEN, tint: 0.8, solid: 0.36, fade: 30, texture: 0.25, glyphs: '.,·\'' });
  rows(strip, crest, { count: 9, pitch: 3, shift: 1, first: 3, step: Math.max(2, Math.round(3 * u)), seed: 22, edge: 0.68 }, (c, r) => plot(strip, ctx, c, r, '■', ctx.dark ? 0.8 : 0.5, BLUE, 0.05));
  drifts(strip, ctx, crest, { seed: 24, min: 6, max: 20, mask: 22, edge: 0.7, first: 4, depth: 20 * u, wide: 6, ink: 0.45 });
  scatter(strip, 25, 4, 30, (c, n, rnd) => { if (wrapNoise(c, P, 27, 60) > 0.45) oak(strip, ctx, c, crest[c] + 1, 3 + Math.round(rnd * 3 * u + cellRand(n, 26)), n + 700, { ink: 0.55, solid: 0.36, shade: BLUE }); });
  const at = lane(ctx, 'left', 0.18, Math.round(P * 0.3));
  colonnade(strip, ctx, at, Math.max(crest[at], crest[at + 36]) + 4, u);
}

// a bell tower of pale stone: a shaft with slits, an open belfry with its bell, and a pointed cap
function belfry(strip, ctx, c, base, w, h) {
  const top = base - h, c1 = c + w - 1, mid = c + (w >> 1);
  strip.fill(c, top, c1, base, 0.48, BLUE);
  for (let r = top; r <= base; r++) {
    plot(strip, ctx, c, r, '|', 0.6, BLUE, 0.4); plot(strip, ctx, c1, r, '|', 0.6, BLUE, 0.4);
    for (let q = c + 1; q < c1; q++) if (cellRand(q * 41 + r, 71) < 0.25) plot(strip, ctx, q, r, r % 3 ? ':' : '-', 0.4, BLUE, 0.4);
  }
  for (let q = c; q <= c1; q++) { plot(strip, ctx, q, top, '=', 0.6, BLUE, 0.5); plot(strip, ctx, q, top + 5, '=', 0.6, BLUE, 0.5); }
  for (let r = top + 1; r < top + 5; r++) { // the open belfry and its bell
    for (let q = c + 1; q < c1; q++) if (q !== mid) plot(strip, ctx, q, r, '·', 0.25, BLUE, 0.3);
    if (r <= top + 3) plot(strip, ctx, mid, r, r === top + 3 ? 'O' : '|', 0.75, OCHRE, 0.9, r === top + 3 ? 0.15 : 0);
  }
  for (let k = 0; k < w; k++) {
    const half = Math.round((w / 2 + 0.5) * (1 - k / w)), r = top - 1 - k;
    strip.fill(mid - half, r, mid + half, r, 0.5, BLUE);
    plot(strip, ctx, mid - half, r, half ? '/' : '^', 0.6, BLUE, 0.6);
    if (half) plot(strip, ctx, mid + half, r, '\\', 0.6, BLUE, 0.6);
  }
  for (let r = top + 9; r < base - 4; r += Math.max(5, h >> 2)) plot(strip, ctx, mid, r, '╎', 0.6, OCHRE, 0.7);
  for (let r = base - 2; r <= base; r++) plot(strip, ctx, mid, r, '▓', 0.55, OCHRE, 0.7);
}

function paintField(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.55), P = strip.period;
  const crest = ground(strip, ctx, { row: base, bumps: 8 * u, size: 56, seed: 31, ink: 0.6, hue: GREEN, tint: 0.75, solid: 0.42, fade: 32, texture: 0.3, glyphs: '.,\'' });
  rows(strip, crest, { count: 7, pitch: 4, shift: 2, first: 4, step: Math.max(3, Math.round(5 * u)), seed: 32, edge: 0.58 }, (c, r) => {
    strip.fill(c, r - 1, c, r, 0.5, BLUE);
    plot(strip, ctx, c, r - 1, '▲', 0.6, BLUE, 0.05); plot(strip, ctx, c, r, '█', 0.6, BLUE, 0.05);
  });
  drifts(strip, ctx, crest, { seed: 34, min: 5, max: 16, mask: 32, edge: 0.62, first: 5, depth: 30 * u, wide: 8, ink: 0.6, stems: true });
  haze(strip, ctx, { r0: base - 7 * u, r1: base + 1, density: 0.35, seed: 36, ink: 0.4, hue: BLUE, run: [6, 22] });
  const at = lane(ctx, 'right', 0.62, Math.round(P * 0.7));
  scatter(strip, 35, 30, 70, (c, n, rnd) => { if (Math.abs(c - at) > 14) oak(strip, ctx, c, crest[c] + 1, Math.round((10 + 9 * rnd) * u) + 2, n + 300, { ink: 0.6, solid: 0.44, shade: OCHRE }); });
  belfry(strip, ctx, at, crest[at] + 1, Math.round(7 * u) + 3, Math.round(30 * u) + 8);
}

function paintSlope(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.8), P = strip.period;
  pennants = [];
  const crest = ridge(strip, ctx, { base, height: 7 * u, size: 46, seed: 41, ink: 0.62, hue: GREEN, tint: 0.75, solid: 0.5, fade: 34, texture: 0.5, floor: 0.5, glyphs: ',.;"\'' });
  const mast = lane(ctx, 'left', 0.5, Math.round(P * 0.3)), wreath = mast + 8, grove = lane(ctx, 'left', 0.9, Math.round(P * 0.45));
  rows(strip, crest, { count: 3, pitch: 10, shift: 5, first: 4, step: Math.max(6, Math.round(9 * u)), seed: 42, edge: 0.66 }, (c, r, k) => {
    if (Math.abs(c - mast) < 5) return;
    sprite(strip, ctx, c, r - 2, STONE, { ink: 0.7, hue: BLUE, tint: 0.05, solid: 0.36 });
    if ((c + k) % 3) return;
    pennants.push(c + 4, r - 1);
    plot(strip, ctx, c + 3, r - 1, '|', 0.6, OCHRE, 0.7); plot(strip, ctx, c + 3, r, '|', 0.6, OCHRE, 0.7); plot(strip, ctx, c + 4, r - 1, '>', 0.75, ROSE, 0.95);
  });
  drifts(strip, ctx, crest, { seed: 44, min: 6, max: 22, mask: 42, edge: 0.7, first: 5, depth: 24 * u, wide: 9, ink: 0.7, stems: true });
  scatter(strip, 45, 44, 96, (c, n, rnd) => { if (Math.abs(c - mast) > 26 && Math.abs(c - grove) > 30) oak(strip, ctx, c, crest[c] + 1, Math.round((22 + 18 * rnd) * u) + 2, n + 3, { ink: 0.65, solid: 0.5, shade: n % 2 ? BLUE : OCHRE }); });
  oak(strip, ctx, grove, crest[grove] + 1, Math.round(44 * u), 7, { ink: 0.65, solid: 0.5, shade: BLUE });
  const foot = crest[mast] + 3, h = Math.round(52 * u);
  for (let r = foot - h; r <= foot; r++) plot(strip, ctx, mast, r, '|', 0.75, OCHRE, 0.6);
  plot(strip, ctx, mast, foot - h - 1, '●', 0.85, OCHRE, 1, 0.3);
  sprite(strip, ctx, mast - 3, foot + 1, ['__[_]__', '[_____]'], { ink: 0.6, hue: BLUE, tint: 0.3, solid: 0.3 });
  pole = { c: mast, top: foot - h, h, wide: Math.round(10 * u) + 5, tall: u > 0.85 ? 7 : 5 };
  sprite(strip, ctx, wreath, foot - 2, WREATH, { ink: 0.7, hue: GREEN, tint: 0.9, solid: 0.5 });
  for (const [j, k] of [[1, 0], [4, 1], [2, 2]]) plot(strip, ctx, wreath + j, foot - 2 + k, '*', 0.8, ROSE, 0.95, 0.1);
}

function paintWall(strip, ctx) {
  const u = unit(ctx), P = strip.period;
  const turf = ground(strip, ctx, { row: ctx.ground, bumps: 2, size: 20, seed: 61, ink: 0.65, hue: GREEN, tint: 0.75, solid: 0.55, fade: 12, texture: 0.8, floor: 0.6, glyphs: ',;"\'|.' });
  const great = lane(ctx, 'right', 0.5, Math.round(P * 0.6));
  oak(strip, ctx, great, ctx.ground + 1, Math.round(62 * u), 91, { ink: 0.7, solid: 0.52, shade: OCHRE });
  scatter(strip, 65, 140, 210, (c, n, rnd) => { if (Math.abs(c - great) > 56 * u + 10) oak(strip, ctx, c, ctx.ground + 1, Math.round((46 + 14 * rnd) * u), n + 61, { ink: 0.68, solid: 0.5, shade: OCHRE }); });
  for (let c = 0; c < P; c++) { // the dry-stone wall, with a coping and a gap now and then
    if (wrapNoise(c, P, 62, 44) > 0.8) continue;
    const tall = 3 + Math.round(wrapNoise(c, P, 63, 9));
    for (let k = 1; k <= tall; k++) {
      strip.fill(c, turf[c] - k, c, turf[c] - k, 0.3, BLUE);
      plot(strip, ctx, c, turf[c] - k, k === tall ? '=' : 'oO0()o'[Math.floor(cellRand(c * 5 + k, 64) * 6)], 0.6, BLUE, k === tall ? 0.5 : 0.35);
    }
  }
  for (let c = 0; c < P; c++) { // long grass
    const h = 1 + Math.floor(3 * wrapNoise(c, P, 66, 5) * cellRand(c, 67) + cellRand(c, 68));
    for (let k = 0; k < h; k++) plot(strip, ctx, c, turf[c] + 1 - k, k === h - 1 ? '/|\\'[c % 3] : '|', 0.6, GREEN, k % 2 ? 0.85 : 0.6);
  }
  scatter(strip, 69, 4, 12, (c, n, rnd) => { // tall poppies in front of the wall
    const h = 6 + Math.round(rnd * 7 * Math.max(0.8, u)), foot = turf[c] + 3 + (n % 3), kind = n % 7 === 6 ? 3 : n % 3, head = HEADS[kind], wide = head[0].length, lean = n % 5 === 0 ? 1 : 0;
    for (let r = foot - h + 2; r <= foot; r++) plot(strip, ctx, c + (r < foot - h + 4 ? lean : 0), r, '|', 0.65, GREEN, 0.85);
    plot(strip, ctx, c + 1, foot - (h >> 1), '/', 0.6, GREEN, 0.85); plot(strip, ctx, c - 1, foot - (h >> 2), '\\', 0.6, GREEN, 0.85);
    sprite(strip, ctx, c - (wide >> 1) + lean, foot - h, head, { ink: 0.8, hue: ROSE, tint: 0.95, solid: 0.32 });
    if (kind === 2) plot(strip, ctx, c + lean, foot - h + 1, '●', 0.9, BLUE, 0.1);
  });
}

// the flag on its staff, at half staff until the puzzle is solved, and the small flags by the stones
function liveSlope(live, ctx) {
  const t = ctx.time, stir = stirAge < STIR_LIFE ? Math.sin((Math.PI * stirAge) / STIR_LIFE) : 0;
  if (pole) {
    const top = pole.top + 1 + Math.round((1 - smooth(0, 1, ctx.solved)) * pole.h * 0.42), canton = Math.round(pole.wide * 0.42), deep = (pole.tall + 1) >> 1;
    for (let j = 0; j < pole.wide; j++) {
      const off = Math.round(Math.sin(t * (2 + stir) - j * 0.65) * (0.5 + 0.6 * stir) * (0.4 + j / pole.wide));
      for (let k = 0; k < pole.tall; k++) {
        const star = j < canton && k < deep, red = k % 2 === 0;
        plot(live, ctx, pole.c + 1 + j, top + k + off, star ? ((j + k) % 2 ? '*' : '·') : red ? '=' : '-', star || red ? 0.85 : ctx.dark ? 0.8 : 0.3, star ? BLUE : ROSE, star || red ? 0.95 : 0, 0);
      }
    }
  }
  if (ctx.still) return;
  for (let k = 0; k < pennants.length; k += 2) if (Math.sin(t * (2.2 + 3 * stir) + pennants[k] * 1.3) > 0.4 - 0.6 * stir) plot(live, ctx, pennants[k], pennants[k + 1], '~', 0.75, ROSE, 0.95);
}

// start a wisp of wind at a cell: a short run of dashes that travels to the right and fades
function gust(c, r, life, len) {
  const w = wisps[wispNext++ % WISPS];
  w.c = c; w.r = r; w.age = 0; w.life = life; w.len = len;
}

// petals lifted from a place on the page
function lift(ctx, x, y, n) {
  for (let i = 0; i < n; i++) { const k = ++seq; ctx.emit({ x: x + (cellRand(k, 1) - 0.5) * ctx.cell * 5, y: y - cellRand(k, 5) * ctx.cell * 3, vx: 10 + cellRand(k, 2) * 22, vy: -(10 + cellRand(k, 3) * 26), ph: cellRand(k, 4) * 6.28, life: 0, lifted: true }); }
}

/**
 * The scene of Memorial Day.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'memorial-day',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, every: 24, paint: paintSky, live: liveSky },
    { id: 'range', depth: 0.12, period: PERIOD.range, paint: paintRange },
    { id: 'hill', depth: 0.3, period: PERIOD.hill, paint: paintHill },
    { id: 'field', depth: 0.55, period: PERIOD.field, paint: paintField },
    { id: 'slope', depth: 0.8, period: PERIOD.slope, paint: paintSlope, live: liveSlope },
    { id: 'wall', depth: 1, period: PERIOD.wall, paint: paintWall },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    const col = colAt(ctx, Number.isFinite(d?.x) ? d.x : ctx.width / 2);
    if (kind === 'type') { gust(col, ctx.ground - 7, 1.2, 9); gust(col - 3, ctx.ground - 11, 1.4, 7); }
    else if (kind === 'word') for (let k = 0; k < 5; k++) gust(Math.round(ctx.cols * (0.05 + 0.17 * k)), ctx.top + 6 + Math.round((ctx.ground - ctx.top - 12) * cellRand(++seq, 7)), 1.5, 16);
    else if (kind === 'check' || kind === 'reveal') { stirAge = 0; for (const f of [0.15, 0.4, 0.65, 0.9]) lift(ctx, ctx.width * f, yOf(ctx, ctx.ground - 4), 3); }
    else if (kind === 'solve') { solveAge = 0; stirAge = 0; }
  },

  busy: () => stirAge < STIR_LIFE || solveAge < SOLVE_LIFE || birdAge < BIRD_LIFE || wisps.some((w) => w.age < w.life),

  paint(layer, ctx) {
    const dt = ctx.dt;
    stirAge += dt; solveAge += dt; birdAge += dt;
    if (ctx.still) return;
    if (birdAge > BIRD_LIFE && ctx.time >= birdAt) { birdCount++; birdAge = 0; birdAt = ctx.time + EVENT_EVERY * (0.7 + 0.6 * cellRand(birdCount, 9)); }
    if (birdAge < BIRD_LIFE) { // one bird across the whole page, on a long slant
      const u = birdAge / BIRD_LIFE, env = smooth(0, 0.05, u) * smooth(1, 0.95, u), c = Math.round(-6 + (ctx.cols + 12) * u), r = Math.round(ctx.top + 4 + (ctx.ground - ctx.top) * (0.05 + 0.4 * (birdCount % 2 ? u : 1 - u)) + 2 * Math.sin(u * 9)), up = Math.floor(birdAge * 2.5) % 2;
      plot(layer, ctx, c - 1, r - up, up ? '\\' : '-', 0.7 * env, BLUE, 0.2); plot(layer, ctx, c, r, up ? '_' : '^', 0.7 * env, BLUE, 0.2); plot(layer, ctx, c + 1, r - up, up ? '/' : '-', 0.7 * env, BLUE, 0.2);
    }
    if (solveAge < SOLVE_LIFE) { // the wave of wind: a front of wisps from the left edge to the right, lifting petals as it passes
      const front = Math.round(-8 + (ctx.cols + 16) * (solveAge / SOLVE_LIFE));
      if (cellRand(Math.floor(solveAge * 30), 11) < 0.7) gust(front, ctx.top + 3 + Math.floor(cellRand(++seq, 8) * (ctx.ground - ctx.top - 4)), 0.9, 14);
      lift(ctx, xOf(ctx, front), yOf(ctx, ctx.ground - 3 - Math.floor(cellRand(seq, 9) * (ctx.ground - ctx.top) * 0.8)), 3);
      const u = solveAge / SOLVE_LIFE, env = Math.sin(Math.PI * u), at = colAt(ctx, sky.x(sun.c)), reach = (18 + 60 * u) * unit(ctx); // the sun's rays reach out over the sky
      for (let k = 0; k < RAYS; k++) {
        const a = (6.283 * (k + 0.5)) / RAYS;
        for (let q = 8; q < reach; q += 2) plot(layer, ctx, at + Math.round(q * Math.sin(a) * 1.5), sun.r - Math.round(q * Math.cos(a)), q % 6 ? '·' : '+', 0.7 * env, OCHRE, 0.9, 0.3 * env);
      }
    }
    for (const w of wisps) {
      if (w.age >= w.life) continue;
      w.age += dt;
      const u = w.age / w.life, env = Math.sin(Math.PI * Math.min(1, u)), head = w.c + Math.round(u * w.len * 1.6);
      for (let j = 0; j < w.len; j++) plot(layer, ctx, head - j, w.r + (j > w.len * 0.6 ? 1 : 0), j % 4 === 3 ? '~' : '-', 0.6 * env * (1 - j / w.len), BLUE, 0.3);
    }
  },

  particles: {
    max: MAX_PETALS,
    rate: 1.5,
    spawn(ctx) {
      const k = ++seq, first = spawned++ < MAX_PETALS;
      return { x: cellRand(k, 1) * ctx.width, y: first ? cellRand(k, 2) * ctx.height : yOf(ctx, ctx.ground - 2 - cellRand(k, 2) * 30), vx: 5 + cellRand(k, 3) * 8, vy: -(2 + cellRand(k, 4) * 5), ph: cellRand(k, 5) * 6.28, life: 0 };
    },
    step(p, dt, ctx) {
      p.life += dt;
      p.x += (p.vx + Math.sin(p.life * 0.9 + p.ph) * 6) * dt; p.y += p.vy * dt;
      return p.y > -8 && p.x < ctx.width + 8 && p.life < (p.lifted ? 9 : 50);
    },
    sprite(p, ctx) {
      const fade = p.lifted ? clamp((9 - p.life) / 3, 0, 1) : 1;
      return [Math.floor(p.life * 1.2 + p.ph) % 2 ? '•' : ',', (p.lifted ? 0.8 : 0.5) * fade, 0.95, p.lifted && ctx.dark ? 0.15 : 0, ROSE];
    },
  },
};
