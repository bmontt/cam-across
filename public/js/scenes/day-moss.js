// ── day-moss ── an old forest on a hillside, seen from the side in six layers of depth ──────────
// One wood from the sky down to the forest floor. The sky thickens toward the horizon, with thin clouds,
// a soft sun and shafts of light that slant down from it, and a few birds. Far back stands a blue wooded
// ridge, a bumpy line of small crowns with a few firs above it. In front of it a green hillside carries
// mixed woods: broadleaf trees and conifers, bushes, and a rock outcrop where a waterfall drops into a
// pool and a brook runs on down the slope. Nearer lies a glade: large trees with forked trunks and
// blossom in their crowns, a pond with reeds, fallen logs, standing stones, rings of mushrooms, and a deer
// that walks through it. Then the giants: great trunks in four kinds of bark that rise half the page to a
// wide crown, with roots that flare, limbs, shelves of bracket fungi, hanging vines and a hollow where
// an owl's eyes blink; stumps and ferns stand between them. Along the bottom runs the forest floor: mossy
// mounds, big ferns, mushrooms of three sizes, stones, flowers and leaf litter. Every layer is a filled
// slope down to where the next one covers it, and drifts sideways at its own speed, the far ones slowest,
// wrapping. Fireflies drift over the whole page in the dark theme (pale pollen in the light theme). Now and
// then an owl glides across the page. A typed letter makes the nearest ferns rustle and shakes a few leaves
// loose, a finished entry pushes a mushroom up out of the moss, Check and Reveal send birds up from the
// trees, and a solve winds fireflies of all four accents in a spiral over the whole sky, opens swarms of
// them in rings and raises a ring of glowing mushrooms along the floor; the ring, the fungi and the owl's eyes glow afterwards. Reduced
// motion shows the wood without drift.
import { cellRand } from '../ascii.js';
import { smooth, plot, picture, yOf, baseRow, unit, ridge, ground, treeline, scatter, haze, celestial, sprite } from './kit.js';

const MOSS = 0.2, BARK = 0.5, MIST = 0.7, BLOOM = 0.9; // the accents of the day: leaves, wood and sun, water and distance, fungi and flowers
const HUES = [MOSS, BARK, MIST, BLOOM];
const DEPTH = { ridge: 0.14, woods: 0.36, glade: 0.6, giants: 0.82 };
const PERIOD = { ridge: 520, woods: 500, glade: 460, giants: 440, floor: 380 }; // the least width of each strip in cells
const RUSTLE_LIFE = 1.0, POP_LIFE = 1.5, SPIRAL_LIFE = 3.0, OWL_LIFE = 16, OWL_EVERY = 62; // seconds
const DEER_SPEED = 0.9; // cells a second
const MAX_LIGHTS = 90;
const DEER = [['     \\|/', '      ●>', ' ▒▓▓▓▓/ ', ' /|  |\\ '], ['     \\|/', '      ●>', ' ▒▓▓▓▓/ ', ' |\\  /| ']];
const OWL = [['\\▒▒(●●)▒▒/', '   \\▒▒/   '], ['_▒▒(●●)▒▒_', '/  \\▒▒/  \\']];

let seq = 0, spawned = 0, rustleAge = 9, rustleX = 0, popAge = 9, popCount = 0, spiralAge = 9, owlAge = 99, owlAt = 24, owlCount = 0, swarmAt = 0;
let gladeCrest = new Int16Array(0), floorCrest = new Int16Array(0), ferns = [], eyes = [], fungi = [], falls = [], canopy = 0;
let floorStrip = null; // the painted strip of the forest floor: it turns a place on the screen into a layer column

// things that stand on the slope of a layer under its crest: `fn(c, r, n, rnd)` at seeded places, `from` to `to` rows below the crest
function strew(strip, crest, seed, min, max, from, to, fn) {
  scatter(strip, seed, min, max, (c, n, rnd) => fn(c, crest[c] + from + Math.round((to - from) * cellRand(n, seed + 1)), n, rnd));
}

// a crown of leaves: round lobes whose places and sizes come from the seed, with an outline, shade on the lower right and blossom
function crown(strip, ctx, cx, cy, rad, seed, o) {
  const lobes = [cx, cy, rad * 0.78];
  for (let k = 0, n = 3 + Math.floor(cellRand(seed, 2) * 4); k < n; k++) {
    const a = cellRand(seed * 7 + k, 3) * 6.283, d = rad * (0.45 + 0.4 * cellRand(seed * 7 + k, 4));
    lobes.push(cx + Math.cos(a) * d * 1.4, cy + Math.sin(a) * d * 0.55, rad * (0.4 + 0.3 * cellRand(seed * 7 + k, 5)));
  }
  const inside = (q, r) => { for (let k = 0; k < lobes.length; k += 3) if (Math.hypot((q - lobes[k]) / 1.3, r - lobes[k + 1]) <= lobes[k + 2]) return true; return false; };
  const reach = Math.ceil(rad * 2.7);
  for (let r = Math.floor(cy - rad * 1.5); r <= cy + rad * 1.5; r++) {
    for (let q = Math.floor(cx - reach); q <= cx + reach; q++) {
      if (!inside(q, r)) continue;
      strip.fill(q, r, q, r, o.solid, o.hue);
      const left = !inside(q - 1, r), right = !inside(q + 1, r), v = cellRand(q * 131 + r * 17, seed + 6);
      if (left || right) plot(strip, ctx, q, r, left ? '(' : ')', o.ink, o.hue, o.tint);
      else if (!inside(q, r - 1)) plot(strip, ctx, q, r, v < 0.5 ? '.' : ',', o.ink, o.hue, o.tint);
      else if (o.bloom && v > 1 - o.bloom) plot(strip, ctx, q, r, v > 1 - o.bloom / 2 ? '*' : '°', 0.75, BLOOM, 0.95);
      else if (v < 0.4) plot(strip, ctx, q, r, q - cx + (r - cy) * 1.5 > rad * 0.3 ? '▒' : '░', o.ink * 0.75, o.hue, o.tint * 0.8);
    }
  }
}

// a broadleaf tree: a crown on a trunk that forks into it
function broadleaf(strip, ctx, c, base, h, seed, o) {
  const trunk = Math.max(2, Math.round(h * (0.3 + 0.16 * cellRand(seed, 1)))), rad = (h - trunk) / 2, half = h > 24 ? 1 : 0, fork = base - trunk;
  crown(strip, ctx, c, fork - rad * 0.9, rad, seed, o);
  for (let r = fork - Math.round(rad * 0.5); r <= base; r++) {
    strip.fill(c - half, r, c + half, r, 0.3, BARK);
    if (half) { plot(strip, ctx, c - 1, r, '|', 0.7, BARK, 0.85); plot(strip, ctx, c + 1, r, '|', 0.7, BARK, 0.85); if (r % 3 === 0) plot(strip, ctx, c, r, ':', 0.5, BARK, 0.7); } else plot(strip, ctx, c, r, '|', 0.7, BARK, 0.85);
  }
  for (let j = 1; j <= Math.max(1, Math.round(rad * 0.45)); j++) { plot(strip, ctx, c - half - j, fork - j, '\\', 0.65, BARK, 0.85); plot(strip, ctx, c + half + j, fork - j, '/', 0.65, BARK, 0.85); }
}

// a conifer: a bare trunk, then tiers of boughs that widen downward; the tier depth, the width and the trunk vary with the seed
function conifer(strip, ctx, c, base, h, seed, o) {
  const bare = Math.round(h * (0.1 + 0.16 * cellRand(seed, 1))), tier = 3 + Math.floor(cellRand(seed, 2) * 3), wide = 0.2 + 0.14 * cellRand(seed, 3), top = base - h;
  for (let k = 0; k < h - bare; k++) {
    const r = top + k, half = Math.max(0, Math.round(k * wide + (k % tier) * 0.6 - 0.4));
    if (half === 0) { plot(strip, ctx, c, r, k === 0 ? '^' : '|', o.ink, o.hue, o.tint); continue; }
    strip.fill(c - half, r, c + half, r, o.solid, o.hue);
    for (let q = c - half + 1; q < c + half; q++) if (k % tier === tier - 1 || cellRand(q * 31 + r, seed + 4) < 0.35) plot(strip, ctx, q, r, k % tier === tier - 1 ? '▒' : '░', o.ink * 0.75, o.hue, o.tint * 0.8);
    plot(strip, ctx, c - half, r, '/', o.ink, o.hue, o.tint); plot(strip, ctx, c + half, r, '\\', o.ink, o.hue, o.tint);
  }
  for (let r = base - bare; r <= base; r++) plot(strip, ctx, c, r, '|', 0.7, BARK, 0.85);
}

// a boulder: a low dome with an outline, a few marks and moss on its top
function boulder(strip, ctx, c, base, w, h, hue) {
  for (let k = 0; k < h; k++) {
    const half = Math.round((w / 2) * Math.sqrt(1 - ((h - 1 - k) / h) ** 2)), r = base - (h - 1 - k);
    strip.fill(c - half, r, c + half, r, 0.3, hue);
    for (let q = c - half + 1; q < c + half; q++) if (k === 0) plot(strip, ctx, q, r, '"', 0.6, MOSS, 0.85); else if (cellRand(q * 13 + r, w) < 0.2) plot(strip, ctx, q, r, '.', 0.5, hue, 0.7);
    plot(strip, ctx, c - half, r, '(', 0.65, hue, 0.8); plot(strip, ctx, c + half, r, ')', 0.65, hue, 0.8);
  }
}

// a fern: fronds that fan out from one foot and droop at their tips
function fern(strip, ctx, c, base, h, seed, hue) {
  const n = 5 + (seed % 3);
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n - 0.5) * 2.3 + (cellRand(seed + k, 1) - 0.5) * 0.2, len = Math.max(2, Math.round(h * (0.7 + 0.3 * cellRand(seed + k, 2))));
    for (let j = 1; j <= len; j++) {
      const f = j / len, x = Math.round(c + Math.sin(a) * j * 1.2 + Math.sign(a) * f * f * len * 0.35), y = Math.round(base - Math.cos(a) * j + f * f * len * 0.3);
      plot(strip, ctx, x, y, j === len ? '\'' : Math.abs(a) < 0.25 ? '|' : a > 0 ? '/' : '\\', 0.7, hue, 0.9);
    }
  }
}

// a mushroom of one of three sizes: a cap in the bloom accent on a pale stem
function mushroom(strip, ctx, c, base, size, hot = 0) {
  const caps = [['(█)'], [' .-. ', '(▓▓▓)'], ['  .--.  ', ' (▓°▓▓) ', '(▓▓▓▓°▓)']][size], stem = size + 1, w = caps[0].length;
  sprite(strip, ctx, c - (w >> 1), base - stem - caps.length + 1, caps, { ink: 0.7, hue: BLOOM, tint: 0.9, solid: 0.3, hot });
  for (let r = base - stem + 1; r <= base; r++) plot(strip, ctx, c, r, size === 2 ? '█' : '|', 0.6, BARK, 0.7);
}

function paintSky(strip, ctx) {
  const horizon = baseRow(ctx, DEPTH.ridge) + 2, sun = Math.round(ctx.cols * 0.7);
  for (let r = ctx.top; r < horizon; r++) {
    const e = (r - ctx.top) / (horizon - ctx.top);
    for (let c = 0; c < strip.period; c++) if (cellRand(r * strip.period + c, 3) < 0.05 + 0.3 * e * e) { const i = r * strip.period + c; strip.amp[i] = 0.06 + 0.1 * e; strip.hue[i] = MIST; strip.tint[i] = 0.5; }
  }
  for (let k = 0; k < 9; k++) {
    const c0 = sun - 96 + k * 21 + Math.round(cellRand(k, 4) * 8), wide = 2 + (k % 3);
    for (let r = ctx.top; r < horizon; r++) for (let j = 0; j < wide; j++) if ((r + j) % 2 === 0) plot(strip, ctx, c0 + j - (r - ctx.top), r, '/', 0.32, BARK, 0.7);
  }
  for (let k = 0; k < 10; k++) {
    const c = Math.round(strip.period * (k + cellRand(k, 5) * 0.6) / 10), r = ctx.top + 1 + Math.round(cellRand(k, 6) * Math.max(2, horizon - ctx.top - 8)), n = 10 + Math.round(cellRand(k, 7) * 24);
    for (let q = 0; q < n; q++) plot(strip, ctx, c + q, r + (q % 6 === 0 ? 1 : 0), q % 3 ? '-' : '~', 0.5, k % 3 ? MIST : BLOOM, 0.75);
  }
  celestial(strip, ctx, { c: sun, r: ctx.top + 6, radius: Math.round(4 * unit(ctx)), hue: BARK, hot: ctx.dark ? 0.3 : 0.4, halo: 6 });
}

function paintRidge(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.ridge);
  const crest = ridge(strip, ctx, { base: base + 1, height: 15 * u, size: 46, seed: 11, ink: 0.5, hue: MIST, tint: 0.7, solid: 0.16, fade: 30, texture: 0.5, glyphs: ':.·\'' });
  treeline(strip, ctx, { base: crest, seed: 12, spacing: [2, 5], height: [3, Math.round(6 * u) + 1], kind: 'round', ink: 0.5, hue: MIST, tint: 0.7, solid: 0.16 });
  treeline(strip, ctx, { base: crest, seed: 14, spacing: [8, 30], height: [Math.round(6 * u), Math.round(12 * u)], ink: 0.5, hue: MOSS, tint: 0.7, solid: 0.16 });
  haze(strip, ctx, { r0: base + 3, r1: base + 9, density: 0.4, seed: 16, ink: 0.4, hue: MIST, run: [8, 22] });
}

// the outcrop: stacked boulders with a waterfall down their face, a pool at the foot and a brook that runs on down the slope
function outcrop(strip, ctx, c, base, u) {
  const h = Math.round(15 * u), w = Math.round(22 * u);
  boulder(strip, ctx, c - Math.round(w * 0.3), base + 1, Math.round(w * 0.8), Math.round(h * 0.6), BARK);
  boulder(strip, ctx, c + Math.round(w * 0.25), base + 1, w, h, BARK);
  boulder(strip, ctx, c + Math.round(w * 0.7), base + 1, Math.round(w * 0.5), Math.round(h * 0.4), BARK);
  const fc = c + Math.round(w * 0.2);
  falls.push({ c: fc, r0: base - h + 2, r1: base });
  for (let r = base - h + 2; r <= base; r++) { strip.fill(fc, r, fc + 1, r, 0.3, MIST); plot(strip, ctx, fc, r, '|', 0.7, MIST, 0.9); plot(strip, ctx, fc + 1, r, ':', 0.7, MIST, 0.9); }
  for (let q = -3; q <= 5; q++) plot(strip, ctx, fc + q, base + 1, q % 2 ? '~' : '°', 0.7, MIST, 0.9);
  for (let k = 2, q = fc; k < Math.round(26 * u); k++) {
    q += Math.round(Math.sin(k * 0.55 + c) * 1.4);
    const wide = 1 + Math.floor(k / 9);
    strip.fill(q, base + k, q + wide, base + k, 0.26, MIST);
    for (let j = 0; j <= wide; j++) plot(strip, ctx, q + j, base + k, (j + k) % 3 ? '~' : '-', 0.65, MIST, 0.9);
  }
}

function paintWoods(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.woods), leaf = { ink: 0.65, hue: MOSS, tint: 0.85, solid: 0.22 };
  const crest = ridge(strip, ctx, { base: base + 2, height: 9 * u, size: 40, seed: 21, ink: 0.55, hue: MOSS, tint: 0.7, solid: 0.2, fade: 34, texture: 0.55, floor: 0.45, glyphs: '.,:\'"' });
  falls = [];
  scatter(strip, 23, 6, 15, (c, n, rnd) => {
    const h = Math.round((13 + 12 * rnd) * u);
    if (n % 3 === 1) conifer(strip, ctx, c, crest[c] + 1, h + Math.round(4 * u), n * 17 + 5, leaf); else broadleaf(strip, ctx, c, crest[c] + 1, h, n * 13 + 3, leaf);
  });
  strew(strip, crest, 25, 5, 13, 3, Math.round(24 * u), (c, r, n) => {
    if (n % 4 === 0) boulder(strip, ctx, c, r, 4 + (n % 3) * 2, 2 + (n % 2), MIST);
    else if (n % 4 === 1) conifer(strip, ctx, c, r, Math.round((7 + (n % 5)) * u), n * 7 + 1, leaf);
    else crown(strip, ctx, c, r - 1, 1.6 + (n % 3) * 0.6, n * 5 + 2, { ink: 0.6, hue: MOSS, tint: 0.8, solid: 0.22, bloom: n % 8 === 2 ? 0.2 : 0 });
  });
  scatter(strip, 27, 190, 260, (c) => outcrop(strip, ctx, c, crest[c], u));
  haze(strip, ctx, { r0: base + 6, r1: base + 14, density: 0.3, seed: 28, ink: 0.4, hue: MIST, run: [6, 18] });
}

function paintGlade(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.glade);
  gladeCrest = ground(strip, ctx, { row: base + 1, bumps: 5 * u, size: 34, seed: 31, ink: 0.6, hue: MOSS, tint: 0.75, solid: 0.24, fade: 34, texture: 0.6, floor: 0.5, glyphs: '.,:;\'"' });
  const crest = gladeCrest;
  scatter(strip, 33, 20, 44, (c, n, rnd) => {
    const h = Math.round((27 + 14 * rnd) * u);
    if (n % 4 === 3) conifer(strip, ctx, c, crest[c] + 1, h + Math.round(8 * u), n * 19 + 7, { ink: 0.7, hue: MOSS, tint: 0.9, solid: 0.26 });
    else broadleaf(strip, ctx, c, crest[c] + 1, h, n * 11 + 9, { ink: 0.7, hue: MOSS, tint: 0.9, solid: 0.26, bloom: n % 3 === 0 ? 0.07 : 0 });
  });
  // ponds with reeds, in hollows of the ground
  scatter(strip, 35, 120, 190, (c, n, rnd) => {
    const w = Math.round((22 + 14 * rnd) * u), r = crest[c] + 5;
    for (let k = 0; k < 3; k++) { const inset = k * 2; strip.fill(c + inset, r + k, c + w - inset, r + k, 0.3, MIST); for (let q = c + inset; q <= c + w - inset; q++) plot(strip, ctx, q, r + k, k === 0 ? '~' : (q + k) % 3 ? '-' : '~', 0.65, MIST, 0.9); }
    for (let q = c + 1; q < c + w; q += 2 + Math.round(cellRand(q, 36) * 5)) for (let j = 1; j <= 2 + Math.round(cellRand(q, 37) * 3); j++) plot(strip, ctx, q, r - j, j > 3 ? '•' : '|', 0.65, j > 3 ? BARK : MOSS, 0.85);
  });
  strew(strip, crest, 37, 6, 15, 3, Math.round(25 * u), (c, r, n, rnd) => {
    switch (n % 6) {
      case 0: { const w = Math.round((9 + 8 * rnd) * u); sprite(strip, ctx, c, r - 1, [`(${'='.repeat(w)}@`, `(${'='.repeat(w)}@`], { ink: 0.65, hue: BARK, tint: 0.85, solid: 0.3 }); plot(strip, ctx, c + (w >> 1), r - 2, '"', 0.6, MOSS, 0.85); break; }
      case 1: boulder(strip, ctx, c, r, 5 + (n % 4), 3 + (n % 3), MIST); break;
      case 2: for (let q = -3; q <= 3; q += 2) mushroom(strip, ctx, c + q, r - (Math.abs(q) === 3 ? 0 : 1), 0); break;
      case 3: fern(strip, ctx, c, r, Math.round(5 * u) + 1, n, MOSS); break;
      case 4: sprite(strip, ctx, c, r - Math.round(6 * u), Array.from({ length: Math.round(6 * u) + 1 }, (_, k) => (k === 0 ? ' _ ' : '[▒]')), { ink: 0.6, hue: MIST, tint: 0.8, solid: 0.28 }); break;
      default: crown(strip, ctx, c, r - 2, 2.2 + (n % 3) * 0.7, n * 3 + 1, { ink: 0.65, hue: MOSS, tint: 0.85, solid: 0.26, bloom: 0.16 });
    }
  });
}

// a great tree: a tapering trunk in one of four barks with flared roots, limbs, bracket fungi, vines and sometimes an owl's hollow, under a wide crown
function giant(strip, ctx, c, base, h, w, seed) {
  const top = base - h, bark = seed % 4, rad = w * (1.3 + 0.5 * cellRand(seed, 2)), leaf = { ink: 0.75, hue: MOSS, tint: 0.95, solid: 0.3 };
  canopy = Math.min(canopy, top);
  crown(strip, ctx, c + Math.round((cellRand(seed, 3) - 0.5) * w), top, rad, seed + 3, leaf);
  for (let k = 0; k < 2 + (seed % 2); k++) {
    const dir = (k + seed) % 2 ? 1 : -1, r0 = top + Math.round(rad * 0.8 + cellRand(seed + k, 5) * h * 0.25), len = 4 + Math.round(cellRand(seed + k, 6) * w);
    for (let j = 1; j <= len; j++) plot(strip, ctx, c + dir * ((w >> 1) + j), r0 - j, dir > 0 ? '/' : '\\', 0.75, BARK, 0.9);
    crown(strip, ctx, c + dir * ((w >> 1) + len + 2), r0 - len - 1, rad * 0.42, seed + 11 + k, leaf);
  }
  for (let r = top; r <= base + 2; r++) {
    const k = base - r, flare = k < 5 ? Math.round((5 - k) ** 1.4 * 0.45) : 0, half = Math.round((w / 2) * (1 - 0.3 * Math.max(0, k) / h)) + flare;
    strip.fill(c - half, r, c + half, r, 0.36, BARK);
    for (let q = c - half + 1; q < c + half; q++) {
      const v = cellRand(q * 31 + r * 7, seed + 4);
      const ch = bark === 0 ? ((q - c) % 2 ? '|' : v < 0.2 ? ':' : '') : bark === 1 ? ((q + r) % 3 === 0 ? ')' : v < 0.15 ? '(' : '') : bark === 2 ? (v < 0.45 ? '░' : v < 0.6 ? '▒' : '') : (r % 4 === 0 ? '-' : v < 0.12 ? '=' : v < 0.2 ? ':' : '');
      if (ch) plot(strip, ctx, q, r, ch, 0.55, BARK, 0.75);
    }
    plot(strip, ctx, c - half, r, flare && k < 4 ? '/' : '|', 0.75, BARK, 0.9); plot(strip, ctx, c + half, r, flare && k < 4 ? '\\' : '|', 0.75, BARK, 0.9);
  }
  for (let k = 0; k < 3; k++) {
    const side = (k + seed) % 2 ? 1 : -1, r = base - 7 - k * 5 - Math.round(cellRand(seed + k, 7) * 3), edge = Math.round((w / 2) * (1 - 0.3 * (base - r) / h));
    plot(strip, ctx, c + side * (edge + 1), r, '=', 0.75, BLOOM, 0.95); plot(strip, ctx, c + side * (edge + 2), r, side > 0 ? ')' : '(', 0.75, BLOOM, 0.95);
    fungi.push(c + side * (edge + 1), r);
  }
  if (w >= 6 && seed % 3 !== 1) {
    const r = base - Math.round(h * 0.42);
    picture(strip, ctx, c - 2, r - 1, [' ___ ', '(   )', ' ‾‾‾ '.replace(/‾/g, '"')], 0.7, BARK, 0.9);
    for (const q of [c - 1, c, c + 1]) strip.put(q, r, ctx.BLANK, 0);
    eyes.push(c - 1, r, c + 1, r);
  }
  for (let k = 0; k < 5; k++) {
    const q = c + Math.round((cellRand(seed + k, 8) - 0.5) * rad * 2.6), len = 4 + Math.round(cellRand(seed + k, 9) * 13);
    for (let j = 0; j < len; j++) plot(strip, ctx, q, top + Math.round(rad * 0.5) + j, j === len - 1 ? ',' : j % 3 ? ':' : ';', 0.6, MOSS, 0.85);
  }
}

function paintGiants(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.giants);
  const crest = ground(strip, ctx, { row: base + 1, bumps: 3 * u, size: 30, seed: 41, ink: 0.6, hue: BARK, tint: 0.7, solid: 0.26, fade: 30, texture: 0.65, floor: 0.5, glyphs: '.,:;-"\'' });
  eyes = []; fungi = []; canopy = base;
  scatter(strip, 43, 34, 66, (c, n, rnd) => giant(strip, ctx, c, crest[c], Math.round((40 + 16 * rnd) * u), Math.max(3, Math.round((5 + 4 * cellRand(n, 44)) * u)), n * 7 + 2));
  strew(strip, crest, 45, 7, 16, 2, Math.round(22 * u), (c, r, n, rnd) => {
    switch (n % 5) {
      case 0: fern(strip, ctx, c, r, Math.round((6 + 3 * rnd) * u) + 1, n, MOSS); break;
      case 1: { const w = 5 + (n % 3) * 2; sprite(strip, ctx, c, r - 3, [` ${'"'.repeat(w - 2)} `, `|${'░'.repeat(w - 2)}|`, `|${':'.repeat(w - 2)}|`, `/${'░'.repeat(w - 2)}\\`], { ink: 0.65, hue: BARK, tint: 0.85, solid: 0.32 }); break; }
      case 2: mushroom(strip, ctx, c, r, 1); mushroom(strip, ctx, c + 4, r + 1, 0); break;
      case 3: boulder(strip, ctx, c, r, 7 + (n % 4), 3 + (n % 2), MIST); break;
      default: crown(strip, ctx, c, r - 2, 2.6 + (n % 3) * 0.8, n * 5 + 4, { ink: 0.7, hue: MOSS, tint: 0.9, solid: 0.28, bloom: 0.14 });
    }
  });
}

function paintFloor(strip, ctx) {
  const u = unit(ctx), glow = ctx.solved > 0.5;
  floorCrest = ground(strip, ctx, { row: ctx.ground, bumps: 3.4, size: 22, seed: 51, ink: 0.65, hue: MOSS, tint: 0.75, solid: 0.3, fade: 12, texture: 0.85, floor: 0.6, glyphs: '.,:;"\'' });
  const crest = floorCrest;
  floorStrip = strip;
  for (let c = 0; c < strip.period; c++) if (cellRand(c, 52) < 0.3) plot(strip, ctx, c, crest[c] - 1, cellRand(c, 53) < 0.5 ? '"' : '\'', 0.65, MOSS, 0.9);
  ferns = [];
  scatter(strip, 55, 9, 22, (c, n, rnd) => {
    const b = crest[c];
    switch (n % 7) {
      case 0: case 4: { const h = Math.round((8 + 5 * rnd) * Math.max(0.75, u)); fern(strip, ctx, c, b, h, n, MOSS); ferns.push(c, b, h); break; }
      case 1: mushroom(strip, ctx, c, b, 2, glow ? 0.3 : 0); break;
      case 2: boulder(strip, ctx, c, b + 1, 8 + (n % 5), 3 + (n % 3), MIST); break;
      case 3: mushroom(strip, ctx, c, b, 1, glow ? 0.3 : 0); mushroom(strip, ctx, c + 5, b, 0); mushroom(strip, ctx, c - 3, b + 1, 0); break;
      case 5: for (let q = 0; q < 7; q += 2) { const tall = 2 + Math.round(cellRand(c + q, 56) * 3); for (let j = 1; j < tall; j++) plot(strip, ctx, c + q, b - j, '|', 0.6, MOSS, 0.85); plot(strip, ctx, c + q, b - tall, q % 4 ? '*' : '●', 0.8, q % 4 ? BLOOM : BARK, 0.95); } break;
      default: { const w = Math.round((12 + 10 * rnd) * Math.max(0.75, u)); sprite(strip, ctx, c, b - 2, [`(${'='.repeat(w)}@`, `(${'-'.repeat(w)}@`, `(${'='.repeat(w)}@`], { ink: 0.7, hue: BARK, tint: 0.9, solid: 0.34 }); for (let q = 2; q < w; q += 3) plot(strip, ctx, c + q, b - 3, '"', 0.65, MOSS, 0.9); }
    }
  });
  if (glow) for (let c = 2; c < strip.period; c += 4 + Math.round(cellRand(c, 57) * 3)) { plot(strip, ctx, c, crest[c] - 1, '▲', 0.8, HUES[c & 3], 1, ctx.dark ? 0.4 : 0.3); }
  for (let r = ctx.ground + 3; r < strip.rows; r++) for (let c = 0; c < strip.period; c++) if (cellRand(r * strip.period + c, 58) < 0.05) plot(strip, ctx, c, r, cellRand(c + r, 59) < 0.5 ? ',' : '•', 0.6, cellRand(c, 60 + r) < 0.6 ? BARK : BLOOM, 0.8);
}

// birds high over the wood
function liveSky(live, ctx) {
  if (ctx.still) return;
  const t = ctx.time;
  for (let g = 0; g < 6; g++) {
    const c = Math.floor((t * (1.2 + 0.15 * g) + g * 53) % live.period), r = ctx.top + 2 + g + Math.round(1.5 * Math.sin(t * 0.3 + g));
    plot(live, ctx, c, r, Math.sin(t * 3 + g) > 0 ? '^' : 'v', 0.7, BARK, 0.8);
  }
}

// the waterfall: falling strokes and spray at its foot
function liveWoods(live, ctx) {
  if (ctx.still) return;
  const step = Math.floor(ctx.time * 6);
  for (const f of falls) {
    for (let r = f.r0; r <= f.r1; r++) for (let j = 0; j < 2; j++) plot(live, ctx, f.c + j, r, (r - step + j * 2) % 4 === 0 ? '|' : (r - step + j) % 2 ? ':' : '·', 0.75, MIST, 0.95, (r - step + j * 2) % 4 === 0 ? 0.15 : 0);
    for (let k = 0; k < 5; k++) plot(live, ctx, f.c + Math.round(Math.sin(ctx.time * 2 + k * 1.3) * 4), f.r1 + 1 - ((step + k) % 3), '°', 0.6, MIST, 0.9, 0.15);
  }
}

// a deer that walks through the glade on the line of the ground
function liveGlade(live, ctx) {
  if (gladeCrest.length !== live.period) return;
  const c = ctx.still ? Math.round(live.period * 0.2) : Math.floor(ctx.time * DEER_SPEED) % live.period;
  sprite(live, ctx, c, gladeCrest[live.wrap(c + 4)] - 3, DEER[ctx.still ? 0 : Math.floor(ctx.time * 2.2) % 2], { ink: 0.8, hue: BARK, tint: 0.9, solid: 0.3 });
}

// the owl's eyes blink in their hollows; the fungi glow after a solve
function liveGiants(live, ctx) {
  const t = ctx.time, lit = (ctx.dark ? 0.3 : 0.25) + 0.4 * ctx.solved;
  for (let k = 0; k < eyes.length; k += 2) {
    const open = ctx.still || (t * 0.4 + cellRand(eyes[k], 71) * 9) % 5 > 0.25;
    plot(live, ctx, eyes[k], eyes[k + 1], open ? '●' : '-', 0.85, BARK, 1, open ? lit : 0);
  }
  if (ctx.solved > 0.5) for (let k = 0; k < fungi.length; k += 2) plot(live, ctx, fungi[k], fungi[k + 1], '=', 0.8, BLOOM, 1, (ctx.dark ? 0.35 : 0.25) * (0.7 + 0.3 * Math.sin(t * 0.9 + k)));
}

// ferns that rustle under a typed letter, and the mushroom a finished entry pushes up
function liveFloor(live, ctx) {
  if (floorCrest.length !== live.period) return;
  if (rustleAge < RUSTLE_LIFE) {
    const at = floorStrip.col(rustleX), swing = Math.sin(rustleAge * 14) * (1 - rustleAge / RUSTLE_LIFE);
    for (let k = 0; k < ferns.length; k += 3) {
      let d = ferns[k] - at;
      d -= Math.round(d / live.period) * live.period;
      if (Math.abs(d) > 22) continue;
      const h = ferns[k + 2];
      for (const side of [-1, 1]) plot(live, ctx, ferns[k] + side * Math.round(h * 0.9) + Math.round(swing * 2), ferns[k + 1] - Math.round(h * 0.55), swing * side > 0 ? '~' : '\'', 0.75, MOSS, 0.95, 0.15);
      plot(live, ctx, ferns[k] + Math.round(swing * 1.5), ferns[k + 1] - h - 1, '\'', 0.75, MOSS, 0.95);
    }
  }
  if (popAge < POP_LIFE) {
    const u = popAge / POP_LIFE, rise = Math.sin(Math.PI * Math.min(u * 1.15, 1)) ** 0.7, c = floorStrip.col(ctx.width * (0.15 + 0.7 * cellRand(popCount, 4))), b = floorCrest[live.wrap(c)];
    const tall = Math.round(rise * 5);
    for (let j = 0; j < tall; j++) plot(live, ctx, c, b - j, '█', 0.7 * rise, BARK, 0.8);
    if (tall > 0) picture(live, ctx, c - 3, b - tall - 1, [' .--. ', '(▓▓▓▓)'], 0.8 * rise, BLOOM, 0.95, 0.35 * rise);
  }
}

function leaves(ctx, x, n) {
  for (let i = 0; i < n; i++) { const k = ++seq; ctx.emit({ x: x + (cellRand(k, 1) - 0.5) * ctx.cell * 16, y: yOf(ctx, canopy + 4 + Math.round(cellRand(k, 5) * 10)), vy: 16 + 12 * cellRand(k, 2), ph: cellRand(k, 3) * 6.28, hue: k % 2 ? MOSS : BARK, life: 0, leaf: true }); }
}

/**
 * The scene of Moss.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'day-moss',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'ridge', depth: DEPTH.ridge, period: PERIOD.ridge, paint: paintRidge },
    { id: 'woods', depth: DEPTH.woods, period: PERIOD.woods, paint: paintWoods, live: liveWoods },
    { id: 'glade', depth: DEPTH.glade, period: PERIOD.glade, paint: paintGlade, live: liveGlade },
    { id: 'giants', depth: DEPTH.giants, period: PERIOD.giants, paint: paintGiants, live: liveGiants },
    { id: 'floor', depth: 1, period: PERIOD.floor, paint: paintFloor, live: liveFloor },
  ],

  lift: (ctx) => [{ r0: ctx.ground - 2, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') { rustleAge = 0; rustleX = Number.isFinite(d.x) ? d.x : ctx.width / 2; leaves(ctx, rustleX, 4); }
    else if (kind === 'word') { popAge = 0; popCount++; }
    else if (kind === 'check' || kind === 'reveal') {
      for (let i = 0; i < 16; i++) { const k = ++seq; ctx.emit({ x: ctx.width * (0.1 + 0.8 * cellRand(k, 1)), y: yOf(ctx, canopy + Math.round(cellRand(k, 2) * 8)), vx: (cellRand(k, 3) - 0.3) * 50, vy: -(26 + 30 * cellRand(k, 4)), ph: cellRand(k, 5) * 6.28, hue: BARK, life: 0, bird: true }); }
    } else if (kind === 'solve') {
      spiralAge = 0; swarmAt = 0;
      for (let i = 0; i < 150; i++) { const k = ++seq; ctx.emit({ x: 0, y: 0, a: (i / 150) * 6.283 * 5, rad: 0.04 + 0.96 * (i / 150), delay: 0.8 * cellRand(k, 1), hue: HUES[i & 3], life: 0, wind: true }); }
    }
  },

  busy: () => rustleAge < RUSTLE_LIFE || popAge < POP_LIFE || spiralAge < SPIRAL_LIFE || owlAge < OWL_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time;
    rustleAge += dt; popAge += dt; spiralAge += dt; owlAge += dt;
    if (ctx.still) return;
    if (owlAge > OWL_LIFE && t >= owlAt) { owlAge = 0; owlCount++; owlAt = t + OWL_EVERY * (0.7 + 0.6 * cellRand(owlCount, 9)); }
    if (owlAge < OWL_LIFE) {
      const u = owlAge / OWL_LIFE, env = smooth(0, 0.05, u) * smooth(1, 0.95, u), dir = owlCount % 2 ? 1 : -1;
      const c = Math.round((dir > 0 ? u : 1 - u) * (ctx.cols + 24)) - 12, r = Math.round(ctx.top + 5 + (ctx.ground - ctx.top - 24) * (0.15 + 0.6 * u) + 3 * Math.sin(u * 11));
      picture(layer, ctx, c, r, OWL[Math.floor(owlAge * 2.4) % 2], 0.8 * env, BARK, 0.9 * env, 0);
      plot(layer, ctx, c + 4, r, '●', 0.9 * env, BLOOM, env, 0.5 * env); plot(layer, ctx, c + 5, r, '●', 0.9 * env, BLOOM, env, 0.5 * env);
    }
    if (spiralAge < SPIRAL_LIFE && spiralAge >= swarmAt) { // a swarm opens in a ring somewhere in the sky
      swarmAt = spiralAge + 0.2;
      const k = ++seq, x = ctx.width * (0.06 + 0.88 * cellRand(k, 1)), y = yOf(ctx, ctx.top + 3 + Math.round(9 * cellRand(k, 2)));
      for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283, v = 40 + 36 * cellRand(k + i, 3); ctx.emit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, hue: HUES[(i + k) & 3], life: 0, swarm: true }); }
    }
  },

  particles: {
    max: MAX_LIGHTS,
    rate: 5,
    spawn(ctx) {
      const n = ++spawned;
      return { x: cellRand(n, 1) * ctx.width, y: ctx.height * (0.06 + 0.9 * cellRand(n, 2)), ph: cellRand(n, 4) * 6.28, sp: 0.5 + cellRand(n, 5), span: 9 + 7 * cellRand(n, 3), hue: n % 5 === 0 ? BLOOM : n % 5 === 1 ? MOSS : BARK, life: 0 };
    },
    step(p, dt, ctx) {
      p.life += dt;
      if (p.leaf) { p.y += p.vy * dt; p.x += Math.sin(p.life * 2.2 + p.ph) * 12 * dt; return p.life < 6 && p.y < yOf(ctx, ctx.ground); }
      if (p.bird) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy *= 1 - 0.4 * dt; return p.life < 3 && p.y > -8; }
      if (p.swarm) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 1.3 * dt; p.vy *= 1 - 1.3 * dt; return p.life < 1.8; }
      if (p.wind) {
        const k = Math.max(0, p.life - p.delay) / (SPIRAL_LIFE - 0.8), a = p.a + k * 2.6, rad = p.rad * smooth(0, 0.5, k);
        p.x = ctx.width * (0.5 + 0.5 * rad * Math.cos(a)); p.y = yOf(ctx, ctx.top + 3) + (ctx.height * 0.36) * (0.5 + 0.5 * Math.sin(a) * rad) * smooth(0, 0.4, k);
        return k < 1;
      }
      p.x += Math.sin(ctx.time * 0.23 * p.sp + p.ph) * 5 * dt;
      p.y += (ctx.dark ? Math.cos(ctx.time * 0.19 * p.sp + p.ph) * 3.5 : -2.5) * dt;
      return p.life < p.span;
    },
    sprite(p, ctx) {
      if (p.leaf) return [',', 0.65, 0.85, 0, p.hue];
      if (p.bird) return [Math.sin(p.life * 16 + p.ph) > 0 ? '^' : 'v', 0.75 * (1 - p.life / 3), 0.85, 0, p.hue];
      if (p.swarm) return [p.life < 1.1 ? '●' : '•', 0.85 * (1 - p.life / 1.8), 0.95, ctx.dark ? 0.3 : 0.25, p.hue];
      if (p.wind) { const k = Math.max(0, p.life - p.delay) / (SPIRAL_LIFE - 0.8), e = Math.sin(Math.PI * k); return p.life < p.delay ? [' ', 0] : ['●', 0.5 + 0.4 * e, 1, (ctx.dark ? 0.45 : 0.3) * e, p.hue]; }
      const env = smooth(0, 2.5, p.life) * (1 - smooth(p.span - 2.5, p.span, p.life));
      return ctx.dark ? [env > 0.5 ? '•' : '·', 0.3 + 0.4 * env, 0.85 * env, 0.8 * env, p.hue] : [env > 0.5 ? '∘' : '·', 0.3 + 0.3 * env, 0.9 * env, 0, p.hue];
    },
  },
};
