// ── day-plum ── an orchard country at dusk, seen from the side in six layers of depth ──────────────
// One hillside of plum trees from the evening sky down to the wall by the lane. The sky steps from indigo
// through plum to gold at the horizon, with the first stars, long thin clouds, a big low moon and swallows.
// Far back lie blue hills ruled with the dotted rows of distant orchards, small crowns along their crest
// and a few cottages with a lit window. In front of them a terraced hill: dry-stone walls that follow the
// slope, a row of plum trees on every terrace with cypresses among them, and farmhouses and chapels whose
// windows light and go dark and whose chimneys smoke. Nearer stands the orchard itself: plum trees heavy
// with fruit, lanterns that hang from their crowns, ladders, hives with bees, carts, wells, scarecrows,
// and a footpath where a picker walks with a basket. Then the old trees: gnarled, leaning trunks that
// fork into limbs under a broad crown and rise half the page, hung with lanterns on long cords, with
// swings, tall ladders and stacks of crates between them. Along the bottom runs the foreground: a
// dry-stone wall with ivy, gaps and wooden gates, baskets at its foot, and long grass that sways, with
// fallen plums and flowers in it. Every layer is a filled slope down to where the next one covers it, and
// drifts sideways at its own speed, the far ones slowest, wrapping. Petals drift down over the whole
// page, and now and then a shooting star crosses it. A typed letter swings the lanterns near its column
// and shakes petals loose, a finished entry drops a plum that bounces and rolls, Check and Reveal send
// swallows up from the trees, and a solve is a shower of petals in all four accents over the whole sky,
// with blossoms that burst open in rings, while the moon flares; afterwards every lantern and window stays lit and the plums glow. Reduced motion
// shows the orchard without drift.
import { cellRand } from '../ascii.js';
import { smooth, plot, picture, yOf, baseRow, unit, ridge, ground, treeline, scatter, haze, stars, celestial, sprite, erase } from './kit.js';

const PLUM = 0.2, OLIVE = 0.5, TEAL = 0.7, INDIGO = 0.9; // the accents of the day: fruit and petals, light and stone, leaves, the evening
const HUES = [PLUM, OLIVE, TEAL, INDIGO];
const DEPTH = { far: 0.13, hill: 0.36, orchard: 0.6, old: 0.82 };
const PERIOD = { far: 540, hill: 500, orchard: 460, old: 440, floor: 380 }; // the least width of each strip in cells
const SWING_LIFE = 1.2, DROP_LIFE = 1.5, SHOWER_LIFE = 3.0, STAR_LIFE = 2.4, STAR_EVERY = 55; // seconds
const PICKER_SPEED = 0.8; // cells a second
const MAX_PETALS = 100;
const PETALS = [',', '\'', '°', '.'];
const PICKER = [[' o  ', '/|\\●', ' |  ', '/ \\ '], [' o  ', '/|\\●', ' |  ', ' |\\ ']];
const HIVE = [' _/^\\_ ', ' |===| ', ' |===| ', ' |_|_| ', '  ╎ ╎  '];
const CART = [' ●●●●●   ', '\\▒▒▒▒▒/--', ' O   O   '];
const SCARECROW = [' _^_ ', ' (o) ', '--+--', '  |  ', '  |  '];
const WELL = [' /^^^\\ ', ' |   | ', ' [===] ', ' [===] '];

let seq = 0, spawned = 0, swingAge = 9, swingX = 0, showerAge = 9, starAge = 99, starAt = 30, starCount = 0, bloomAt = 0;
let moon = { c: 0, r: 0 }, canopy = 0, pathRow = 0, floorRow = 0;
let farPanes = [], panes = [], smokes = [], lamps = [[], []], hives = [], blades = [];
let lampStrips = [null, null]; // the painted strips of the two layers with lanterns: they turn a place on the screen into a layer column

// things that stand on the slope of a layer under its crest: `fn(c, r, n, rnd)` at seeded places, `from` to `to` rows below the crest
function strew(strip, crest, seed, min, max, from, to, fn) {
  scatter(strip, seed, min, max, (c, n, rnd) => fn(c, crest[c] + from + Math.round((to - from) * cellRand(n, seed + 1)), n, rnd));
}

// the lobes of a crown as centre column, centre row and radius, `wide` times as broad as tall; their places and sizes come from the seed
function lobesOf(cx, cy, rad, seed, wide) {
  const lobes = [cx, cy, rad * 0.8];
  for (let k = 0, n = 3 + Math.floor(cellRand(seed, 2) * 4); k < n; k++) {
    const a = cellRand(seed * 7 + k, 3) * 6.283, d = rad * (0.4 + 0.4 * cellRand(seed * 7 + k, 4));
    lobes.push(cx + Math.cos(a) * d * wide, cy + Math.sin(a) * d * 0.5, rad * (0.4 + 0.3 * cellRand(seed * 7 + k, 5)));
  }
  return lobes;
}

const inLobes = (lobes, q, r) => { for (let k = 0; k < lobes.length; k += 3) if (Math.hypot((q - lobes[k]) / 1.35, r - lobes[k + 1]) <= lobes[k + 2]) return true; return false; };

// the lowest row of a crown in column `q`, or -1 where the crown does not reach
function under(lobes, q) {
  let low = -1;
  for (let k = 0; k < lobes.length; k += 3) { const d = (q - lobes[k]) / 1.35, R = lobes[k + 2]; if (Math.abs(d) <= R) low = Math.max(low, Math.floor(lobes[k + 1] + Math.sqrt(R * R - d * d))); }
  return low;
}

// a crown of leaves in two tones, olive where the last light falls and teal in the shade, with an outline and plums; after a solve the plums glow
function crown(strip, ctx, lobes, seed, o) {
  const glow = ctx.solved > 0.5 ? (ctx.dark ? 0.3 : 0.25) : 0;
  let c0 = Infinity, c1 = -Infinity, r0 = Infinity, r1 = -Infinity;
  for (let k = 0; k < lobes.length; k += 3) { c0 = Math.min(c0, lobes[k] - lobes[k + 2] * 1.35); c1 = Math.max(c1, lobes[k] + lobes[k + 2] * 1.35); r0 = Math.min(r0, lobes[k + 1] - lobes[k + 2]); r1 = Math.max(r1, lobes[k + 1] + lobes[k + 2]); }
  const cx = lobes[0], cy = lobes[1];
  for (let r = Math.floor(r0); r <= r1; r++) {
    for (let q = Math.floor(c0); q <= c1; q++) {
      if (!inLobes(lobes, q, r)) continue;
      const lit = (q - cx) * 0.4 + (r - cy) < -0.5, hue = lit ? OLIVE : TEAL;
      strip.fill(q, r, q, r, lit ? o.solid : o.solid * 1.2, hue);
      const left = !inLobes(lobes, q - 1, r), right = !inLobes(lobes, q + 1, r), v = cellRand(q * 131 + r * 17, seed + 6);
      if (left || right) plot(strip, ctx, q, r, left ? '(' : ')', o.ink, hue, o.tint);
      else if (!inLobes(lobes, q, r - 1)) plot(strip, ctx, q, r, v < 0.5 ? '.' : ',', o.ink, OLIVE, o.tint);
      else if (v > 1 - o.fruit) plot(strip, ctx, q, r, o.big && v > 1 - o.fruit / 2 ? '●' : '•', 0.8, PLUM, 1, glow);
      else if (v < 0.22) plot(strip, ctx, q, r, lit ? (v < 0.1 ? 'o' : '░') : '▒', o.ink * 0.7, hue, o.tint * 0.8);
    }
  }
}

// a plum tree: a broad crown on a short trunk that forks into it; with `hung` it gets one or two lanterns on cords under the crown
function plumTree(strip, ctx, c, base, h, seed, o, hung) {
  const trunk = Math.max(2, Math.round(h * (0.3 + 0.14 * cellRand(seed, 1)))), rad = (h - trunk) / 2, half = h > 22 ? 1 : 0, fork = base - trunk;
  const lobes = lobesOf(c, fork - rad * 0.85, rad, seed, 1.05 + 0.35 * cellRand(seed, 8));
  crown(strip, ctx, lobes, seed, o);
  for (let r = fork - Math.round(rad * 0.4); r <= base; r++) {
    strip.fill(c - half, r, c + half, r, 0.32, PLUM);
    if (half) { plot(strip, ctx, c - 1, r, '|', 0.7, PLUM, 0.8); plot(strip, ctx, c + 1, r, '|', 0.7, PLUM, 0.8); if (r % 3 === 0) plot(strip, ctx, c, r, ':', 0.5, PLUM, 0.7); } else plot(strip, ctx, c, r, '|', 0.7, PLUM, 0.8);
  }
  for (let j = 1; j <= Math.max(1, Math.round(rad * 0.4)); j++) { plot(strip, ctx, c - half - j, fork - j, '\\', 0.65, PLUM, 0.8); plot(strip, ctx, c + half + j, fork - j, '/', 0.65, PLUM, 0.8); }
  if (hung) hang(strip, ctx, lobes, seed, 1 + (seed % 2), rad * 1.1, 2, hung);
  return lobes;
}

// lanterns on cords under a crown: the cords are painted, the lanterns go to `list` as column and row pairs for `live`
function hang(strip, ctx, lobes, seed, n, reach, cord, list) {
  for (let k = 0; k < n; k++) {
    const q = Math.round(lobes[0] + (cellRand(seed + k, 21) - 0.5) * 2 * reach), low = under(lobes, q);
    if (low < 0) continue;
    const len = 1 + Math.round(cellRand(seed + k, 22) * cord);
    for (let j = 1; j <= len; j++) plot(strip, ctx, q, low + j, ':', 0.6, OLIVE, 0.8);
    list.push(strip.wrap(q), low + len + 1);
  }
}

// a cypress: a tall dark flame on a short foot
function cypress(strip, ctx, c, base, h, seed, o) {
  const wide = Math.max(1, h * (0.09 + 0.05 * cellRand(seed, 1)));
  for (let k = 0; k < h - 1; k++) {
    const f = k / (h - 1), half = Math.round(wide * Math.sin(Math.PI * Math.min(1, f * 0.62 + 0.06)) * (f > 0.9 ? 0.7 : 1)), r = base - h + k;
    if (half === 0) { plot(strip, ctx, c, r, k === 0 ? '^' : '|', o.ink, INDIGO, o.tint); continue; }
    strip.fill(c - half, r, c + half, r, o.solid * 1.15, INDIGO);
    for (let q = c - half + 1; q < c + half; q++) if (cellRand(q * 31 + r, seed + 4) < 0.6) plot(strip, ctx, q, r, (q + r) % 2 ? '▒' : '░', o.ink * 0.75, (q - c) < 0 ? TEAL : INDIGO, o.tint * 0.8);
    plot(strip, ctx, c - half, r, '(', o.ink, INDIGO, o.tint); plot(strip, ctx, c + half, r, ')', o.ink, INDIGO, o.tint);
  }
  plot(strip, ctx, c, base - 1, '|', 0.7, PLUM, 0.8); plot(strip, ctx, c, base, '|', 0.7, PLUM, 0.8);
}

// a house of stone under a pitched roof with a chimney, a door and windows; with `tower` it is a chapel with a belfry and a spire.
// Its windows go to `list`, its chimney top to `smokes`
function house(strip, ctx, c, base, w, h, seed, list, tower) {
  const top = base - h, c1 = c + w - 1, rh = Math.max(2, Math.round(w / 3.4)), mid = c + (w >> 1);
  erase(strip, c - 1, top - rh - 1, c1 + 1, base);
  strip.fill(c, top, c1, base, 0.3, OLIVE);
  for (let r = top; r <= base; r++) { plot(strip, ctx, c, r, '|', 0.7, OLIVE, 0.85); plot(strip, ctx, c1, r, '|', 0.7, OLIVE, 0.85); }
  for (let k = 0; k <= rh; k++) {
    const half = Math.round(((w + 2) / 2) * (1 - k / (rh + 0.6))), r = top - k;
    strip.fill(mid - half, r, mid + half - (w % 2 ? 0 : 1), r, 0.34, PLUM);
    for (let q = mid - half + 1; q < mid + half - (w % 2 ? 0 : 1); q++) plot(strip, ctx, q, r, k === 0 ? '=' : (q + k) % 2 ? '▒' : '░', 0.65, PLUM, 0.85);
    plot(strip, ctx, mid - half, r, '/', 0.7, PLUM, 0.9); plot(strip, ctx, mid + half - (w % 2 ? 0 : 1), r, '\\', 0.7, PLUM, 0.9);
  }
  const flue = c + Math.round(w * (seed % 2 ? 0.72 : 0.22));
  for (let r = top - rh - 1; r < top - 1; r++) plot(strip, ctx, flue, r, '▓', 0.7, OLIVE, 0.85);
  smokes.push(strip.wrap(flue), top - rh - 2);
  for (let r = top + 2; r < base; r += 3) for (let q = c + 2; q < c1 - 1; q += 3 + (seed % 2)) { plot(strip, ctx, q, r, '■', 0.55, INDIGO, 0.7); list.push(strip.wrap(q), r); }
  plot(strip, ctx, mid, base, '▓', 0.7, PLUM, 0.85); plot(strip, ctx, mid, base - 1, '▓', 0.7, PLUM, 0.85);
  if (!tower) return;
  const tw = Math.max(3, Math.round(w * 0.3)) | 1, tc = c - tw, tt = top - Math.round(h * 0.9) - rh;
  strip.fill(tc, tt, tc + tw - 1, base, 0.3, OLIVE);
  for (let r = tt; r <= base; r++) { plot(strip, ctx, tc, r, '|', 0.7, OLIVE, 0.85); plot(strip, ctx, tc + tw - 1, r, '|', 0.7, OLIVE, 0.85); }
  for (let q = tc; q < tc + tw; q++) plot(strip, ctx, q, tt, '_', 0.7, OLIVE, 0.85);
  plot(strip, ctx, tc + (tw >> 1), tt + 2, 'o', 0.8, OLIVE, 0.95, 0.2);
  for (let k = 1; k <= tw; k++) { const half = Math.max(0, Math.round((tw / 2) * (1 - k / tw))); strip.fill(tc + (tw >> 1) - half, tt - k, tc + (tw >> 1) + half, tt - k, 0.34, PLUM); plot(strip, ctx, tc + (tw >> 1) - half, tt - k, half ? '/' : '^', 0.7, PLUM, 0.9); if (half) plot(strip, ctx, tc + (tw >> 1) + half, tt - k, '\\', 0.7, PLUM, 0.9); }
  plot(strip, ctx, tc + (tw >> 1), tt - tw - 1, '+', 0.75, OLIVE, 0.95, 0.15);
}

// a ladder that leans to the right against a tree
function ladder(strip, ctx, c, base, h) {
  for (let k = 0; k <= h; k++) { const q = c + Math.round(k * 0.3); plot(strip, ctx, q, base - k, '/', 0.7, OLIVE, 0.85); plot(strip, ctx, q + 1, base - k, k % 2 ? '=' : '-', 0.6, OLIVE, 0.8); plot(strip, ctx, q + 2, base - k, '/', 0.7, OLIVE, 0.85); }
}

function paintSky(strip, ctx) {
  const horizon = baseRow(ctx, DEPTH.far) + 2;
  stars(strip, ctx, { r0: ctx.top, r1: Math.max(ctx.top + 3, horizon - 9), density: ctx.dark ? 0.03 : 0.014, seed: 2, ink: 0.45, hue: OLIVE });
  for (let r = ctx.top; r < horizon; r++) {
    const e = (r - ctx.top) / (horizon - ctx.top);
    for (let c = 0; c < strip.period; c++) if (cellRand(r * strip.period + c, 3) < 0.05 + 0.32 * e * e) { const i = r * strip.period + c; strip.amp[i] = 0.06 + 0.12 * e; strip.hue[i] = e > 0.72 ? OLIVE : e > 0.4 ? PLUM : INDIGO; strip.tint[i] = 0.55; }
  }
  for (let k = 0; k < 12; k++) {
    const c = Math.round(strip.period * (k + cellRand(k, 5) * 0.7) / 12), r = ctx.top + 2 + Math.round(cellRand(k, 6) * Math.max(2, horizon - ctx.top - 7)), n = 16 + Math.round(cellRand(k, 7) * 36);
    for (let q = 0; q < n; q++) { plot(strip, ctx, c + q, r, q % 5 === 4 ? '~' : '-', 0.5 * Math.sin((Math.PI * (q + 0.5)) / n) + 0.12, k % 2 ? PLUM : INDIGO, 0.75); if (q > n * 0.25 && q < n * 0.7 && q % 2) plot(strip, ctx, c + q, r - 1, '-', 0.3, k % 2 ? PLUM : INDIGO, 0.7); }
  }
  moon = { c: Math.round(ctx.cols * 0.64), r: ctx.top + 6 };
  celestial(strip, ctx, { c: moon.c, r: moon.r, radius: Math.round(4.6 * unit(ctx)), hue: OLIVE, hot: ctx.dark ? 0.35 : 0.4, halo: 7, glyph: 'O' });
}

function paintFar(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.far);
  const crest = ridge(strip, ctx, { base: base + 1, height: 15 * u, size: 52, seed: 11, ink: 0.5, hue: INDIGO, tint: 0.7, solid: 0.2, fade: 30, texture: 0.25, glyphs: '.·' });
  for (let k = 1; k <= 5; k++) for (let c = 0; c < strip.period; c++) if ((c + k) % 2 && cellRand(Math.floor(c / 22) + k * 9, 12) < 0.7) plot(strip, ctx, c, crest[c] + 1 + k * 3, 'o', 0.5, k % 2 ? TEAL : INDIGO, 0.75); // the rows of distant orchards
  treeline(strip, ctx, { base: crest, seed: 13, spacing: [2, 6], height: [2, Math.round(4 * u) + 1], kind: 'round', ink: 0.5, hue: TEAL, tint: 0.7, solid: 0.2 });
  scatter(strip, 14, 30, 90, (c, n, rnd) => cypress(strip, ctx, c, crest[c] + 1, Math.round((6 + 4 * rnd) * u) + 2, n, { ink: 0.5, tint: 0.7, solid: 0.2 }));
  farPanes = [];
  scatter(strip, 15, 50, 110, (c, n) => {
    const w = 5 + (n % 3) * 2, b = crest[strip.wrap(c + 2)] + 1;
    sprite(strip, ctx, c, b - 3, [` /${'^'.repeat(w - 4)}\\ `, `/${'▒'.repeat(w - 2)}\\`, `|${' '.repeat(w - 2)}|`, `|${'_'.repeat(w - 2)}|`], { ink: 0.6, hue: n % 2 ? PLUM : OLIVE, tint: 0.8, solid: 0.26 });
    farPanes.push(strip.wrap(c + 2), b - 1);
  });
  haze(strip, ctx, { r0: base + 5, r1: base + 11, density: 0.4, seed: 16, ink: 0.4, hue: PLUM, run: [8, 24] });
}

function paintHill(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.hill), step = Math.round(7 * u) + 1, leaf = { ink: 0.65, tint: 0.85, solid: 0.26, fruit: 0.08 };
  const crest = ridge(strip, ctx, { base: base + 1, height: 13 * u, size: 54, seed: 21, ink: 0.55, hue: TEAL, tint: 0.7, solid: 0.26, fade: 34, texture: 0.4, floor: 0.5, glyphs: '.,:\'"' });
  panes = []; smokes = [];
  scatter(strip, 22, 90, 150, (c, n) => house(strip, ctx, c, crest[strip.wrap(c + 5)] + 1, Math.round((11 + (n % 3) * 3) * u) + 3, Math.round(5 * u) + 2, n, panes, n % 2 === 1));
  for (let k = 0; k < 4; k++) {
    if (k) for (let c = 0; c < strip.period; c++) { // the wall of the terrace, with a gap here and there
      const r = crest[c] + k * step, i = r * strip.period + c;
      if (r >= strip.rows || cellRand(Math.floor(c / 9) + k * 31, 23) < 0.1) continue;
      strip.solid[i] = 0.34; plot(strip, ctx, c, r, (c + k) % 3 ? '=' : 'o', 0.6, OLIVE, 0.8);
    }
    scatter(strip, 24 + k, 12, 24, (c, n, rnd) => {
      const b = crest[c] + k * step - (k ? 1 : -1), h = Math.round((9 + 5 * rnd) * u * (1 + 0.14 * k)) + 2;
      if (k === 0 && panes.some((_, j) => j % 2 === 0 && Math.abs(panes[j] - c) < 12)) return;
      if ((n + k) % 6 === 3) cypress(strip, ctx, c, b, Math.round(h * 1.5), n * 7 + k, leaf); else if ((n * 3 + k) % 11 !== 5) plumTree(strip, ctx, c, b, h, n * 13 + k * 5, leaf, null);
    });
  }
  haze(strip, ctx, { r0: base + 3 * step + 3, r1: base + 3 * step + 9, density: 0.3, seed: 28, ink: 0.4, hue: INDIGO, run: [6, 18] });
}

function paintOrchard(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.orchard), leaf = { ink: 0.7, tint: 0.9, solid: 0.3, fruit: 0.1, big: true };
  const crest = ground(strip, ctx, { row: base + 1, bumps: 5 * u, size: 36, seed: 31, ink: 0.6, hue: OLIVE, tint: 0.75, solid: 0.28, fade: 34, texture: 0.5, floor: 0.5, glyphs: '.,:;\'"' });
  lamps[0] = []; hives = []; lampStrips[0] = strip;
  scatter(strip, 33, 26, 46, (c, n, rnd) => {
    const b = crest[c] + 1, h = Math.round((22 + 11 * rnd) * u);
    if (n % 7 === 4) { cypress(strip, ctx, c, b, Math.round(38 * u), n * 3, leaf); return; }
    plumTree(strip, ctx, c, b, h, n * 11 + 9, leaf, lamps[0]);
    if (n % 3 === 0) ladder(strip, ctx, c - Math.round(h * 0.28) - 2, b, Math.round(h * 0.5));
  });
  strew(strip, crest, 37, 7, 16, 3, Math.round(24 * u), (c, r, n, rnd) => {
    switch (n % 8) {
      case 0: sprite(strip, ctx, c, r - 4, HIVE, { ink: 0.7, hue: OLIVE, tint: 0.9, solid: 0.32 }); hives.push(strip.wrap(c + 3), r - 3); break;
      case 1: sprite(strip, ctx, c, r - 1, ['●●●', '\\▒/'], { ink: 0.75, hue: PLUM, tint: 0.95, solid: 0.3 }); break;
      case 2: sprite(strip, ctx, c, r - 2, CART, { ink: 0.7, hue: n % 16 === 2 ? PLUM : OLIVE, tint: 0.9, solid: 0.3 }); break;
      case 3: for (let q = 0, w = 4 + Math.round(6 * rnd); q < w; q++) for (let k = 0; k <= Math.round(1.6 * Math.sin((Math.PI * (q + 0.5)) / w)); k++) plot(strip, ctx, c + q, r - k, (q + k) % 4 === 0 ? '*' : '%&'[(q + k) % 2], 0.65, (q + k) % 4 === 0 ? PLUM : TEAL, 0.9); break;
      case 4: sprite(strip, ctx, c, r - 4, SCARECROW, { ink: 0.7, hue: n % 16 === 4 ? INDIGO : PLUM, tint: 0.9, solid: 0.28 }); break;
      case 5: sprite(strip, ctx, c, r - 3, WELL, { ink: 0.7, hue: OLIVE, tint: 0.9, solid: 0.32 }); break;
      case 6: sprite(strip, ctx, c, r - 1, ['●●●●', '[==]'], { ink: 0.75, hue: OLIVE, tint: 0.9, solid: 0.32 }); for (let q = 0; q < 4; q++) plot(strip, ctx, c + q, r - 1, '●', 0.8, PLUM, 1); break;
      default: plumTree(strip, ctx, c, r, Math.round((7 + 4 * rnd) * u) + 3, n * 5 + 1, leaf, null);
    }
  });
  pathRow = base + Math.round(13 * u);
  erase(strip, 0, pathRow, strip.period - 1, pathRow);
  strip.fill(0, pathRow, strip.period - 1, pathRow, 0.36, OLIVE);
  for (let c = 0; c < strip.period; c++) plot(strip, ctx, c, pathRow, cellRand(c, 38) < 0.2 ? 'o' : cellRand(c, 39) < 0.5 ? '_' : '.', 0.6, OLIVE, 0.85);
}

// an old plum tree: a leaning trunk with knots and flared roots that forks into limbs under a broad crown heavy with fruit, hung with lanterns;
// some carry a swing
function oldTree(strip, ctx, c, base, h, w, seed) {
  const fork = base - Math.round(h * (0.36 + 0.12 * cellRand(seed, 1))), rad = h * (0.26 + 0.06 * cellRand(seed, 2)), bend = 1.2 + 1.6 * cellRand(seed, 3), leaf = { ink: 0.75, tint: 0.95, solid: 0.34, fruit: 0.12, big: true };
  const lean = (r) => Math.round(Math.sin((base - r) * 0.13 + seed) * bend), top = fork - Math.round(rad * 0.8);
  canopy = Math.min(canopy, top - Math.round(rad));
  const lobes = lobesOf(c + lean(fork), top, rad, seed + 3, 1.25 + 0.35 * cellRand(seed, 4));
  for (let k = 0; k < 2 + (seed % 2); k++) { // the limbs, each with a crown of its own
    const dir = k === 2 ? 0 : k ? 1 : -1, len = Math.round(rad * (0.7 + 0.5 * cellRand(seed + k, 5)));
    for (let j = 0; j <= len; j++) { const q = c + lean(fork) + dir * ((w >> 1) + j), r = fork - j; strip.fill(q, r, q + 1, r, 0.36, PLUM); plot(strip, ctx, q, r, dir > 0 ? '/' : dir < 0 ? '\\' : '|', 0.75, PLUM, 0.9); plot(strip, ctx, q + 1, r, dir > 0 ? '/' : dir < 0 ? '\\' : '|', 0.75, PLUM, 0.9); }
    const sub = lobesOf(c + lean(fork) + dir * ((w >> 1) + len + 3), fork - len - 2, rad * 0.55, seed + 11 + k, 1.3);
    for (let j = 0; j < sub.length; j++) lobes.push(sub[j]);
  }
  crown(strip, ctx, lobes, seed + 3, leaf);
  for (let r = fork; r <= base + 2; r++) {
    const k = base - r, flare = k < 5 ? Math.round((5 - k) ** 1.4 * 0.5) : 0, half = Math.round((w / 2) * (1 - 0.25 * Math.max(0, k) / (base - fork))) + flare, x = c + lean(r);
    strip.fill(x - half, r, x + half, r, 0.38, PLUM);
    for (let q = x - half + 1; q < x + half; q++) {
      const v = cellRand(q * 31 + r * 7, seed + 4);
      if (v < 0.05) plot(strip, ctx, q, r, 'o', 0.6, PLUM, 0.8); else if ((q - x + r) % 3 === 0) plot(strip, ctx, q, r, lean(r) > lean(r - 1) ? '/' : lean(r) < lean(r - 1) ? '\\' : v < 0.5 ? ')' : '(', 0.55, PLUM, 0.75);
    }
    plot(strip, ctx, x - half, r, flare && k < 4 ? '/' : '|', 0.75, PLUM, 0.9); plot(strip, ctx, x + half, r, flare && k < 4 ? '\\' : '|', 0.75, PLUM, 0.9);
  }
  hang(strip, ctx, lobes, seed, 3 + (seed % 3), rad * 2, 7, lamps[1]);
  if (seed % 3 === 0) { // a swing on two ropes
    const q = c + lean(fork) + Math.round(rad * 1.2), low = Math.min(under(lobes, q), under(lobes, q + 4));
    if (low > 0) { for (let r = low + 1; r < base - 4; r++) { plot(strip, ctx, q, r, '|', 0.6, OLIVE, 0.8); plot(strip, ctx, q + 4, r, '|', 0.6, OLIVE, 0.8); } picture(strip, ctx, q - 1, base - 4, ['[=====]'], 0.75, OLIVE, 0.9); }
  }
}

function paintOld(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.old), leaf = { ink: 0.7, tint: 0.9, solid: 0.32, fruit: 0.1, big: true };
  const crest = ground(strip, ctx, { row: base + 1, bumps: 3 * u, size: 30, seed: 41, ink: 0.6, hue: PLUM, tint: 0.7, solid: 0.3, fade: 30, texture: 0.6, floor: 0.5, glyphs: '.,:;-"\'' });
  lamps[1] = []; canopy = base; lampStrips[1] = strip;
  scatter(strip, 43, 58, 104, (c, n, rnd) => {
    const b = crest[c], h = Math.round((40 + 14 * rnd) * u);
    oldTree(strip, ctx, c, b, h, Math.max(3, Math.round((5 + 3 * cellRand(n, 44)) * u)), n * 7 + 2);
    if (n % 4 === 1) ladder(strip, ctx, c + Math.round(8 * u) + 3, b + 1, Math.round(h * 0.42));
  });
  strew(strip, crest, 45, 7, 16, 2, Math.round(22 * u), (c, r, n, rnd) => {
    switch (n % 6) {
      case 0: { const tiers = 2 + (n % 3); for (let k = 0; k < tiers; k++) { sprite(strip, ctx, c + (k % 2), r - 1 - k * 2, ['●●●●●', '[===]'], { ink: 0.75, hue: OLIVE, tint: 0.9, solid: 0.34 }); for (let q = 0; q < 5; q++) plot(strip, ctx, c + (k % 2) + q, r - 1 - k * 2, '●', 0.8, PLUM, 1); } break; }
      case 1: sprite(strip, ctx, c, r - 4, HIVE, { ink: 0.75, hue: OLIVE, tint: 0.9, solid: 0.34 }); sprite(strip, ctx, c + 8, r - 3, HIVE.slice(1), { ink: 0.75, hue: OLIVE, tint: 0.9, solid: 0.34 }); break;
      case 2: for (let q = 0, w = 6 + Math.round(8 * rnd); q < w; q++) for (let k = 0; k <= Math.round(2.4 * Math.sin((Math.PI * (q + 0.5)) / w)); k++) plot(strip, ctx, c + q, r - k, (q * 3 + k) % 5 === 0 ? '*' : '%&#'[(q + k) % 3], 0.7, (q * 3 + k) % 5 === 0 ? PLUM : TEAL, 0.9); break;
      case 3: sprite(strip, ctx, c, r - 2, [' ●●●● ', '\\▒▒▒▒/', ' \\__/ '], { ink: 0.75, hue: PLUM, tint: 0.95, solid: 0.34 }); break;
      case 4: plumTree(strip, ctx, c, r, Math.round((9 + 5 * rnd) * u) + 3, n * 5 + 4, leaf, null); break;
      default: sprite(strip, ctx, c, r - 2, CART, { ink: 0.75, hue: OLIVE, tint: 0.9, solid: 0.34 });
    }
  });
}

function paintFloor(strip, ctx) {
  const u = Math.max(0.75, unit(ctx));
  floorRow = ctx.ground;
  ground(strip, ctx, { row: floorRow, bumps: 1.4, size: 24, seed: 51, ink: 0.65, hue: TEAL, tint: 0.75, solid: 0.32, fade: 12, texture: 0.6, floor: 0.6, glyphs: '.,:;"\'' });
  // the dry-stone wall in runs of different heights, with ivy on it, between gaps and wooden gates
  let n = 0;
  for (let c = 3; c < strip.period - 12; n++) {
    const run = 16 + Math.round(34 * cellRand(n, 52)), tall = Math.round((3 + 2.4 * cellRand(n, 53)) * u), end = Math.min(c + run, strip.period - 10);
    for (let q = c; q < end; q++) {
      const drop = q - c < 2 || end - q <= 2 ? 1 : cellRand(q, 54) < 0.12 ? 1 : 0;
      strip.fill(q, floorRow - tall + drop, q, floorRow, 0.38, OLIVE);
      for (let r = floorRow - tall + drop; r <= floorRow; r++) {
        const ivy = cellRand(Math.floor(q / 5) + n * 3, 55) < 0.22 && cellRand(q * 7 + r, 56) < 0.7;
        plot(strip, ctx, q, r, ivy ? '%&'[(q + r) % 2] : r === floorRow - tall + drop ? '_' : '()oO'[(q + r * 3 + (r % 2) * 2) % 4], 0.7, ivy ? TEAL : OLIVE, 0.9);
      }
    }
    if (n % 3 === 1) sprite(strip, ctx, c + 3, floorRow - tall - 1, ['●●●', '\\▒/'], { ink: 0.8, hue: PLUM, tint: 0.95, solid: 0.34 });
    c = end;
    if (n % 4 === 1) { // a wooden gate between two posts
      const gh = Math.round(4 * u) + 1, gw = 7 + (n % 3) * 2;
      for (let r = floorRow - gh - 1; r <= floorRow; r++) { plot(strip, ctx, c, r, '█', 0.75, PLUM, 0.9); plot(strip, ctx, c + gw + 1, r, '█', 0.75, PLUM, 0.9); }
      for (let q = 1; q <= gw; q++) for (let r = floorRow - gh; r <= floorRow - 1; r++) plot(strip, ctx, c + q, r, r === floorRow - gh || r === floorRow - 1 ? '=' : q % 2 ? '|' : (q + r) % 4 === 0 ? '/' : ' ', 0.7, PLUM, 0.9);
      c += gw + 2;
    } else c += 4 + Math.round(5 * cellRand(n, 57));
  }
  blades = [];
  for (let c = 0; c < strip.period; c++) {
    for (let r = floorRow + 1; r < strip.rows; r++) {
      const v = cellRand(r * strip.period + c, 58);
      if (v < 0.035) plot(strip, ctx, c, r, '●', 0.8, PLUM, 1, ctx.solved > 0.5 ? 0.25 : 0);
      else if (v < 0.06) plot(strip, ctx, c, r, '*', 0.75, v < 0.045 ? OLIVE : INDIGO, 0.95);
      else if (v < 0.2 && r < floorRow + 9) blades.push(c, r);
    }
  }
}

// swallows high over the orchard, and the ring of the moon that flares at a solve
function liveSky(live, ctx) {
  const t = ctx.time;
  if (!ctx.still) for (let g = 0; g < 7; g++) {
    const c = Math.floor((t * (1.5 + 0.2 * g) + g * 47) % live.period), r = ctx.top + 2 + g + Math.round(1.6 * Math.sin(t * 0.4 + g * 1.7));
    picture(live, ctx, c, r, [Math.sin(t * 3 + g) > 0 ? '\\v/' : '-v-'], 0.7, INDIGO, 0.85);
  }
  if (showerAge < SHOWER_LIFE) {
    const u = showerAge / SHOWER_LIFE, env = smooth(0, 0.1, u) * smooth(1, 0.55, u);
    for (let ring = 0; ring < 3; ring++) {
      const rad = 7 + ring * 5 + 14 * u;
      for (let k = 0; k < 40; k++) { const a = (k / 40) * 6.283; plot(live, ctx, moon.c + Math.round(Math.cos(a) * rad * 1.6), moon.r + Math.round(Math.sin(a) * rad), k % 2 ? '·' : '+', 0.7 * env, OLIVE, 0.95, 0.5 * env); }
    }
  }
}

function liveFar(live, ctx) {
  for (let k = 0; k < farPanes.length; k += 2) if (ctx.solved > 0.5 || Math.sin(ctx.time * 0.04 + k * 2.1) > -0.3) plot(live, ctx, farPanes[k], farPanes[k + 1], '■', 0.7, OLIVE, 0.95, ctx.dark ? 0.3 : 0.2);
}

// the windows of the farmhouses light and go dark over a few minutes, and their chimneys smoke; a solve lights every window
function liveHill(live, ctx) {
  const t = ctx.time;
  for (let k = 0; k < panes.length; k += 2) {
    const c = panes[k], r = panes[k + 1];
    if (ctx.solved > 0.5 || Math.sin(t * 0.05 + cellRand(c * 97 + r, 61) * 6.28) > 0) plot(live, ctx, c, r, '■', 0.75, OLIVE, 0.95, ctx.dark ? 0.3 : 0.22);
  }
  if (!ctx.still) for (let k = 0; k < smokes.length; k += 2) {
    for (let j = 0; j < 7; j++) { const f = (t * 0.5 + j / 7) % 1; plot(live, ctx, smokes[k] + Math.round(f * f * 6 + Math.sin(t + j * 2) * 0.8), smokes[k + 1] - Math.round(f * 8), f < 0.5 ? 'o' : '°', 0.55 * (1 - f), INDIGO, 0.6); }
  }
}

// the lanterns of one layer: each hangs lit or dark by the hour, swings where a letter was typed, and all glow after a solve
function lanterns(live, ctx, which, seed) {
  const list = lamps[which], t = ctx.time, at = lampStrips[which].col(swingX), shake = swingAge < SWING_LIFE ? Math.sin(swingAge * 13) * (1 - swingAge / SWING_LIFE) : 0;
  const flare = showerAge < SHOWER_LIFE ? Math.sin(Math.PI * showerAge / SHOWER_LIFE) : 0;
  for (let k = 0; k < list.length; k += 2) {
    let d = list[k] - at;
    d -= Math.round(d / live.period) * live.period;
    const sway = Math.abs(d) < 26 ? Math.round(shake * 1.6 * (1 - Math.abs(d) / 26)) : 0;
    const lit = ctx.solved > 0.5 || Math.sin(t * 0.045 + cellRand(list[k], seed) * 6.28) > -0.35;
    plot(live, ctx, list[k] + sway, list[k + 1], lit ? '◆' : '◇', 0.9, OLIVE, 1, lit ? (ctx.dark ? 0.55 : 0.4) * (0.8 + 0.2 * Math.sin(t * 0.9 + k)) + 0.3 * flare + 0.3 * Math.abs(shake) : 0);
  }
}

// the lanterns of the orchard, the bees at the hives and the picker on the footpath
function liveOrchard(live, ctx) {
  lanterns(live, ctx, 0, 71);
  const t = ctx.time;
  if (!ctx.still) for (let k = 0; k < hives.length; k += 2) for (let b = 0; b < 4; b++) plot(live, ctx, hives[k] + Math.round(Math.cos(t * (1 + 0.2 * b) + b * 1.7) * 5), hives[k + 1] - 1 + Math.round(Math.sin(t * (1.6 + 0.2 * b) + b) * 2), '·', 0.8, OLIVE, 1, ctx.dark ? 0.25 : 0.1);
  const c = ctx.still ? Math.round(live.period * 0.15) : Math.floor(t * PICKER_SPEED) % live.period;
  sprite(live, ctx, c, pathRow - 4, PICKER[ctx.still ? 0 : Math.floor(t * 2.4) % 2], { ink: 0.85, hue: INDIGO, tint: 0.95, solid: 0.3 });
  plot(live, ctx, c + 3, pathRow - 3, '●', 0.85, PLUM, 1, 0.1);
}

// the grass of the foreground sways
function liveFloor(live, ctx) {
  if (ctx.still) return;
  for (let k = 0; k < blades.length; k += 2) { const s = Math.sin(ctx.time * 0.6 + blades[k] * 0.3 + blades[k + 1]); plot(live, ctx, blades[k], blades[k + 1], s > 0.35 ? '/' : s < -0.35 ? '\\' : '|', 0.6, TEAL, 0.85); }
}

function petals(ctx, x, y, n, spread) {
  for (let i = 0; i < n; i++) { const k = ++seq; ctx.emit({ x: x + (cellRand(k, 1) - 0.5) * spread, y: y + cellRand(k, 5) * ctx.cell * 8, vy: 14 + 12 * cellRand(k, 2), ph: cellRand(k, 3) * 6.28, hue: k % 3 ? PLUM : OLIVE, life: 0, span: 5 }); }
}

/**
 * The scene of Plum.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'day-plum',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'far', depth: DEPTH.far, period: PERIOD.far, paint: paintFar, live: liveFar },
    { id: 'hill', depth: DEPTH.hill, period: PERIOD.hill, paint: paintHill, live: liveHill },
    { id: 'orchard', depth: DEPTH.orchard, period: PERIOD.orchard, paint: paintOrchard, live: liveOrchard },
    { id: 'old', depth: DEPTH.old, period: PERIOD.old, paint: paintOld, live: (live, ctx) => lanterns(live, ctx, 1, 73) },
    { id: 'floor', depth: 1, period: PERIOD.floor, paint: paintFloor, live: liveFloor },
  ],

  lift: (ctx) => [{ r0: ctx.ground - 2, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') { swingAge = 0; swingX = Number.isFinite(d.x) ? d.x : ctx.width / 2; petals(ctx, swingX, yOf(ctx, canopy + 4), 5, ctx.cell * 18); }
    else if (kind === 'word') { const k = ++seq; ctx.emit({ x: ctx.width * (0.08 + 0.84 * cellRand(k, 6)), y: yOf(ctx, canopy + 8), vx: 0, vy: 0, hue: PLUM, life: 0, drop: true }); }
    else if (kind === 'check' || kind === 'reveal') {
      for (let i = 0; i < 18; i++) { const k = ++seq; ctx.emit({ x: ctx.width * (0.06 + 0.88 * cellRand(k, 1)), y: yOf(ctx, canopy + Math.round(cellRand(k, 2) * 10)), vx: (cellRand(k, 3) - 0.3) * 60, vy: -(28 + 30 * cellRand(k, 4)), ph: cellRand(k, 5) * 6.28, hue: INDIGO, life: 0, bird: true }); }
    } else if (kind === 'solve') {
      showerAge = 0; bloomAt = 0;
      for (let i = 0; i < 120; i++) { const k = ++seq; ctx.emit({ x: ctx.width * cellRand(k, 1), y: -cellRand(k, 2) * ctx.height * 0.5, vy: 60 + 70 * cellRand(k, 3), ph: cellRand(k, 4) * 6.28, hue: HUES[i & 3], life: 0, span: SHOWER_LIFE + 1.5, bright: true }); }
    }
  },

  busy: () => swingAge < SWING_LIFE || showerAge < SHOWER_LIFE || starAge < STAR_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time;
    swingAge += dt; showerAge += dt; starAge += dt;
    if (ctx.still) return;
    if (showerAge < SHOWER_LIFE && showerAge >= bloomAt) { // a blossom bursts open in a ring somewhere in the sky
      bloomAt = showerAge + 0.2;
      const k = ++seq, x = ctx.width * (0.06 + 0.88 * cellRand(k, 1)), y = yOf(ctx, ctx.top + 3 + Math.round(9 * cellRand(k, 2)));
      for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283, v = 40 + 36 * cellRand(k + i, 3); ctx.emit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, hue: HUES[(i + k) & 3], life: 0, bloom: true }); }
    }
    if (starAge > STAR_LIFE && t >= starAt) { starAge = 0; starCount++; starAt = t + STAR_EVERY * (0.7 + 0.6 * cellRand(starCount, 9)); }
    if (starAge >= STAR_LIFE) return;
    const u = starAge / STAR_LIFE, env = smooth(0, 0.1, u) * smooth(1, 0.8, u), flip = starCount % 2 ? 1 : -1;
    const hc = Math.round(ctx.cols * (0.5 - flip * 0.42 + flip * 0.84 * u)), hr = Math.round(ctx.top + 1 + (ctx.ground - ctx.top) * 0.6 * u);
    plot(layer, ctx, hc, hr, '*', 0.7 * env, OLIVE, 0.95 * env, 0.9 * env);
    for (let k = 1; k <= 12; k++) plot(layer, ctx, hc - flip * Math.round(k * 1.3), hr - Math.round(k * 0.55), k < 5 ? '-' : '·', (0.65 - 0.045 * k) * env, PLUM, 0.85 * env, (0.5 - 0.04 * k) * env);
  },

  particles: {
    max: MAX_PETALS,
    rate: 5,
    spawn(ctx) {
      const n = ++spawned, first = spawned <= MAX_PETALS;
      return { x: cellRand(n, 1) * ctx.width, y: first ? cellRand(n, 2) * ctx.height : -6, vy: 7 + 9 * cellRand(n, 3), ph: cellRand(n, 4) * 6.28, hue: n % 4 === 0 ? OLIVE : PLUM, life: 0, span: 60 };
    },
    step(p, dt, ctx) {
      p.life += dt;
      if (p.bird) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy *= 1 - 0.4 * dt; return p.life < 3 && p.y > -8; }
      if (p.bloom) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 1.3 * dt; p.vy += (14 - p.vy * 1.3) * dt; return p.life < 1.9; }
      if (p.drop) { // a plum falls from a crown, bounces on the ground and rolls a little way
        const floor = yOf(ctx, floorRow - 1);
        p.vy += 260 * dt; p.y += p.vy * dt; p.x += p.vx * dt;
        if (p.y > floor) { p.y = floor; p.vy = -p.vy * 0.4; p.vx = p.vx || 26; p.vx *= 0.8; }
        return p.life < DROP_LIFE;
      }
      p.y += p.vy * dt; p.x += Math.sin(p.life * 1.4 + p.ph) * 9 * dt;
      return p.life < p.span && p.y < ctx.height + 8;
    },
    sprite(p, ctx) {
      if (p.bird) return [Math.sin(p.life * 16 + p.ph) > 0 ? '^' : 'v', 0.75 * (1 - p.life / 3), 0.85, 0, p.hue];
      if (p.bloom) return [p.life < 1.1 ? '●' : '*', 0.85 * (1 - p.life / 1.9), 0.95, ctx.dark ? 0.25 : 0.2, p.hue];
      if (p.drop) return ['●', 0.9 * (1 - smooth(DROP_LIFE - 0.3, DROP_LIFE, p.life)), 1, 0.4, p.hue];
      if (p.bright) return [Math.floor(p.life * 3 + p.ph) & 1 ? '●' : 'o', 0.85 * (1 - smooth(p.span - 1, p.span, p.life)), 1, ctx.dark ? 0.22 : 0.2, p.hue];
      return [PETALS[Math.floor(p.life * 0.8 + p.ph) & 3], 0.5, 0.85, ctx.dark ? 0.1 : 0, p.hue];
    },
  },
};
