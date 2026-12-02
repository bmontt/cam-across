// ── day-sage ── a walled kitchen garden on a hillside in light rain, seen from the side in six layers ──
// One wide garden from the rain clouds down to the pots at the viewer's feet. The sky holds heavy banks of
// cloud with a pale sun between them. Far hills carry hedgerow trees, a church and cottages in the mist. In
// front of them runs the garden wall of brick with piers and espaliered pears, with the crowns of an orchard
// behind it, a house whose chimney smokes, lean-to glasshouses whose panes glint, and a dovecote; below the
// wall the slope is cut into beds of different crops between straw paths. Nearer stand the working beds
// behind a clipped hedge: bean poles in rows, pea nets, sheds with a water butt, beehives, cold frames and a
// scarecrow, and a gardener who pushes a barrow along the hedge. Then the yard: pear and apple trees with
// fruit, a tall glasshouse, big bean poles and hollyhocks that rise a third of the page. Along the bottom
// lies the nearest bed: cabbages, pots, pickets, lupins, tomato stakes, a watering can and a barrow. Every
// layer drifts sideways at its own speed, the far ones slowest, and wraps. A thin rain falls over the page
// and leaves rings on the soil, and now and then a robin hops along the front bed. A typed letter sprouts a
// seedling under its column, a finished entry opens the flowers in a wave across the garden, Check and Reveal
// bring a short heavier shower, and a solve stops the rain, brings the sun out under a rainbow, opens every
// flower and lets butterflies of all four accents rise over the page; the sun, the rainbow and the flowers
// stay. Reduced motion shows the garden without rain and without drift.
import { cellRand } from '../ascii.js';
import { smooth, plot, yOf, baseRow, unit, wrapNoise, ridge, ground, treeline, scatter, celestial, sprite, haze } from './kit.js';

const GREEN = 0.2, TERRA = 0.5, STRAW = 0.7, VIOLET = 0.9; // the accents of the day: leaves, brick and pots, straw and sun, glass and flowers
const HUES = [GREEN, TERRA, STRAW, VIOLET];
const DEPTH = { hills: 0.14, wall: 0.36, beds: 0.6, yard: 0.82 };
const PERIOD = { hills: 520, wall: 560, beds: 480, yard: 460, front: 380 }; // the least width of each strip in cells
const SPROUT_LIFE = 1.5, BLOOM_LIFE = 2.2, FLUTTER_LIFE = 2.8, ROBIN_EVERY = 62, ROBIN_SPEED = 9; // seconds; cells a second along the front bed
const MAX_DROPS = 150;
const CROPS = [[GREEN, '&%,'], [VIOLET, '@o,'], [GREEN, '|\'"'], [TERRA, '.:,'], [GREEN, ';,"'], [STRAW, '"\';']]; // a bed's accent and the glyphs of its crop
const GARDENER = [' o    ', '/█\\__ ', ' █ \\▒▒/', '/ \\  O '];
const ROBIN = ['(o>', ' ▓ '];

let seq = 0, drops = 0, stepAge = 9, stepX = 0, stepCol = -1, bloomAge = 9, flutterAge = 9, flutterAt = 0, robinAge = 999, robinAt = 24, robinFrom = -2, robinCount = 0;
let crests = { beds: null }, buds = { wall: [], beds: [], yard: [], front: [] }, panes = { wall: [], yard: [] }, smokes = [], frontRow = 0;

// the lowest ground under a thing `w` cells wide, so that it never floats
const foot = (crest, c, w) => { let b = 0; for (let q = c; q < c + w; q++) b = Math.max(b, crest[((q % crest.length) + crest.length) % crest.length]); return b; };

// a soft round mass (a crown, a cloud): the rows of a seeded ellipse, each a body with edge strokes and a sparse texture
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

// a flower that a wave can open: closed it is a small bud, and `bloom` draws it open
function bud(strip, ctx, list, c, r) {
  const open = cellRand(c * 53 + r, 71) < 0.3;
  list.push(strip.wrap(c), r);
  plot(strip, ctx, c, r, open ? '*' : '°', open ? 0.75 : 0.55, open ? HUES[1 + ((list.length >> 1) % 3)] : GREEN, 0.9);
}

// a fruit tree: a trunk with two boughs, a crown `wide` of its height across, fruit in the crown
function tree(strip, ctx, c, base, h, wide, seed) {
  const trunk = Math.round(h * 0.36), thick = h > 14 ? 1 : 0, P = strip.period, cy = base - trunk - Math.round(h * 0.3), rx = Math.round(h * wide), ry = Math.round(h * 0.33);
  for (let k = 1; k <= trunk; k++) { strip.fill(c, base - k, c + thick, base - k, 0.3, STRAW); plot(strip, ctx, c, base - k, '|', 0.7, STRAW, 0.75); if (thick) plot(strip, ctx, c + 1, base - k, '|', 0.6, STRAW, 0.65); }
  plot(strip, ctx, c - 1, base - trunk, '\\', 0.65, STRAW, 0.75); plot(strip, ctx, c + thick + 1, base - trunk, '/', 0.65, STRAW, 0.75);
  blob(strip, ctx, c, cy, rx, ry, seed, { ink: 0.65, hue: GREEN, tint: 0.85, solid: 0.26, density: 0.42, fill: '░▒%&░' });
  for (let k = 0; k < h; k++) {
    const q = c + Math.round((cellRand(k, seed + 5) - 0.5) * 2 * rx), r = cy + Math.round((cellRand(k, seed + 6) - 0.5) * 2 * ry), i = r * P + strip.wrap(q);
    if (r >= 0 && strip.solid[i] > 0 && strip.glyph[i] !== ctx.glyph('(') && strip.glyph[i] !== ctx.glyph(')')) plot(strip, ctx, q, r, 'o', 0.8, k % 3 ? STRAW : TERRA, 0.95, 0.12);
  }
}

// bean poles tied at the top, with leaves between them and flowers that open
function tepee(strip, ctx, c, base, h, seed, list) {
  const w = Math.max(2, Math.round(h * 0.3));
  plot(strip, ctx, c - 1, base - h - 1, '\\', 0.7, STRAW, 0.85); plot(strip, ctx, c + 1, base - h - 1, '/', 0.7, STRAW, 0.85); plot(strip, ctx, c, base - h, 'X', 0.75, STRAW, 0.9);
  for (let k = 1; k < h; k++) {
    const r = base - h + k, half = Math.max(1, Math.round((k / h) * w));
    strip.fill(c - half, r, c + half, r, 0.22, GREEN);
    for (let q = c - half + 1; q < c + half; q++) {
      const v = cellRand(q * 29 + r, seed);
      if (v < 0.07 && k > 2) bud(strip, ctx, list, q, r);
      else if (q === c) plot(strip, ctx, q, r, '|', 0.6, STRAW, 0.8);
      else if (v < 0.6) plot(strip, ctx, q, r, '&%░'[Math.floor(v * 30) % 3], 0.6, GREEN, 0.85);
    }
    plot(strip, ctx, c - half, r, '/', 0.7, STRAW, 0.85); plot(strip, ctx, c + half, r, '\\', 0.7, STRAW, 0.85);
  }
}

// a building with a pitched roof: walls `tall` rows high of one glyph, a roof of another that rises a row for every two cells
function gable(strip, ctx, c, base, w, tall, wall, roof, glyph, tile) {
  const rise = Math.ceil(w / 4);
  for (let k = 0; k < rise; k++) {
    const inset = (rise - k) * 2 - 1;
    sprite(strip, ctx, c + inset, base - tall - rise + k, [`/${tile.repeat(Math.max(0, w - 2 * inset - 2))}\\`], { ink: 0.7, hue: roof, tint: 0.9, solid: 0.3 });
  }
  for (let k = 0; k < tall; k++) sprite(strip, ctx, c, base - tall + k, [`|${glyph.repeat(w - 2)}|`], { ink: 0.6, hue: wall, tint: 0.8, solid: 0.28 });
  return base - tall - rise;
}

// a glasshouse: a frame of panes under a pitched glass roof, plants along its foot; some panes come back to glint
function glasshouse(strip, ctx, c, base, w, tall, list) {
  const top = gable(strip, ctx, c, base, w, tall, VIOLET, VIOLET, '+', '+'), P = strip.period;
  for (let r = top; r <= base; r++) {
    for (let q = c + 1; q < c + w - 1; q++) {
      const i = r * P + strip.wrap(q);
      if (strip.glyph[i] !== ctx.glyph('+')) continue;
      strip.solid[i] = 0.16;
      if ((q - c) % 3 && (base - r) % 3) { if (r === base - 1 || (r === base - 2 && cellRand(q, 77) < 0.5)) plot(strip, ctx, q, r, '&@%o'[q % 4], 0.65, q % 4 === 1 ? TERRA : GREEN, 0.9); else strip.put(q, r, ctx.glyph('·'), 0.3, 0.4); if (cellRand(i, 78) < 0.12) list.push(strip.wrap(q), r); } else plot(strip, ctx, q, r, (base - r) % 3 ? '|' : (q - c) % 3 ? '-' : '+', 0.6, VIOLET, 0.85);
    }
  }
  plot(strip, ctx, c + (w >> 1), top - 1, '^', 0.7, VIOLET, 0.9);
}

// tall flower spikes on stalks: hollyhocks and lupins
function spikes(strip, ctx, c, base, n, lo, hi, seed, list) {
  for (let s = 0; s < n; s++) {
    const h = Math.round(lo + (hi - lo) * cellRand(s, seed)), q = c + s * 3 + Math.round(cellRand(s, seed + 1)), hue = cellRand(s, seed + 2) < 0.6 ? VIOLET : TERRA, stalk = Math.round(h * 0.4);
    for (let k = 1; k <= h; k++) {
      if (k <= stalk) { plot(strip, ctx, q, base - k, '|', 0.7, GREEN, 0.9); if (k % 2) plot(strip, ctx, q + (k % 4 === 1 ? 1 : -1), base - k, k % 4 === 1 ? '>' : '<', 0.6, GREEN, 0.85); } else if (k === h) bud(strip, ctx, list, q, base - k);
      else { strip.fill(q, base - k, q, base - k, 0.26, hue); plot(strip, ctx, q, base - k, k > h - 3 ? 'o' : '@', 0.8, hue, 0.95, 0.1); }
    }
  }
}

// the beds of a slope: strips that follow the crest, each cut into beds with a crop of their own, between straw paths
function beds(strip, ctx, crest, seed, band) {
  const P = strip.period;
  for (let c = 0; c < P; c++) {
    const wob = 3 * (wrapNoise(c, P, seed, 40) - 0.5);
    for (let r = crest[c] + 2; r < strip.rows; r++) {
      const d = r - crest[c] + wob, k = Math.floor(d / band), i = r * P + c, bedW = 22 + Math.round(30 * cellRand(k, seed + 1)), along = c + k * 17;
      if (Math.floor((d - 1) / band) < k || along % bedW === 0) { strip.hue[i] = STRAW; if (cellRand(i, seed + 3) < 0.6) plot(strip, ctx, c, r, '=-.'[i % 3], 0.5, STRAW, 0.7); continue; }
      const [hue, tex] = CROPS[Math.floor(cellRand(k * 31 + Math.floor(along / bedW), seed + 2) * CROPS.length)];
      strip.hue[i] = hue;
      if (cellRand(i, seed + 4) < 0.45) plot(strip, ctx, c, r, tex[Math.floor(cellRand(i, seed + 5) * tex.length)], 0.5, hue, 0.75);
    }
  }
}

// the arc of the rainbow in four accents, over the far hills
function rainbow(strip, ctx, horizon, e) {
  const cx = Math.round(ctx.cols * 0.52), H = Math.max(5, horizon - ctx.top - 1), W = Math.round(Math.min(ctx.cols * 0.34, H * 3.4));
  for (let b = 0; b < 4; b++) {
    for (let w = 0; w < 2; w++) {
      const rx = W - b * 3 - w * 1.5, ry = H - b * 1.6 - w * 0.8;
      for (let a = 0; a <= Math.PI; a += 0.6 / W) plot(strip, ctx, cx + Math.round(Math.cos(a) * rx), horizon + 2 - Math.round(Math.sin(a) * ry), w ? '░' : '▒', 0.6 * e, HUES[3 - b], 0.95 * e, 0.12 * e);
    }
  }
}

function paintSky(strip, ctx) {
  const u = unit(ctx), horizon = baseRow(ctx, DEPTH.hills) + 2, P = strip.period, clear = smooth(0.2, 1, ctx.solved);
  for (let r = ctx.top; r < horizon; r++) {
    const e = (r - ctx.top) / Math.max(1, horizon - ctx.top);
    for (let c = 0; c < P; c++) if (cellRand(r * P + c, 3) < 0.07 + 0.2 * e * e) { const i = r * P + c; strip.amp[i] = 0.06 + 0.08 * e; strip.hue[i] = GREEN; strip.tint[i] = 0.6; }
  }
  const sunC = Math.round(ctx.cols * 0.3);
  celestial(strip, ctx, { c: sunC, r: ctx.top + 5, radius: Math.round(4 * u), hue: STRAW, hot: 0.06 + (ctx.dark ? 0.4 : 0.5) * clear, halo: 4 + 3 * clear });
  if (clear > 0.3) rainbow(strip, ctx, horizon, clear);
  scatter(strip, 5, 18, 44, (c, n, rnd) => {
    if (Math.abs(c - sunC) < (clear > 0.5 ? 34 : 18)) return;
    blob(strip, ctx, c, ctx.top + 3 + Math.round(cellRand(n, 6) * Math.max(0, horizon - ctx.top - 9)), Math.round((10 + 14 * rnd) * u), 2 + (n % 3), 7 + n, { ink: 0.6, hue: VIOLET, tint: 0.7, solid: 0.16 * (1 - 0.5 * clear), density: 0.45 * (1 - 0.5 * clear), fill: '░∘·░°', flat: true });
  });
}

function paintHills(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.hills);
  const crest = ridge(strip, ctx, { base: base + 1, height: Math.max(13 * u, base - ctx.bottom + 6), size: 50, seed: 11, ink: 0.55, hue: GREEN, tint: 0.8, solid: 0.18, fade: 30, texture: 0.45, floor: 0.5, glyphs: ':.·,' });
  treeline(strip, ctx, { base: crest, seed: 12, spacing: [2, 13], height: [2, Math.max(3, Math.round(5 * u))], kind: 'round', ink: 0.55, hue: GREEN, tint: 0.8, solid: 0.2 });
  scatter(strip, 13, 40, 90, (c, n) => {
    const b = foot(crest, c, 9);
    if (n % 3 === 0) sprite(strip, ctx, c, b - 6, ['  +', '  ^', ' /▓\\', ' |■|___', ' |■|▒▒▒\\', ' |■|▒■▒|'], { ink: 0.6, hue: TERRA, tint: 0.85, solid: 0.24 });
    else sprite(strip, ctx, c, b - 2, n % 3 === 1 ? ['_/▓\\_ /▓\\', '|■|■|_|■|'] : [' /▓▓\\_', ' |■▒■▒|'], { ink: 0.6, hue: n % 2 ? STRAW : TERRA, tint: 0.85, solid: 0.24 });
  });
  haze(strip, ctx, { r0: base + 2, r1: base + 9, density: 0.5 * (1 - 0.7 * ctx.solved), seed: 14, ink: 0.4, hue: VIOLET, run: [8, 26] });
}

// the brick wall along a crest: courses of brick, a cap, piers with a ball, and espaliered pears on some stretches
function brickWall(strip, ctx, crest, h) {
  const P = strip.period;
  for (let c = 0; c < P; c++) {
    const b = crest[c], pier = c % 19 === 0, pear = !pier && wrapNoise(c, P, 26, 34) > 0.55;
    strip.fill(c, b - h - (pier ? 1 : 0), c, b, 0.3, TERRA);
    for (let k = 0; k <= h; k++) {
      if (pier) plot(strip, ctx, c, b - k, '█', 0.55, TERRA, 0.8);
      else if (k === h) plot(strip, ctx, c, b - k, '_', 0.7, TERRA, 0.85);
      else if (pear && k > 0 && (c % 6 === 3 || k % 2 === 0)) plot(strip, ctx, c, b - k, c % 6 === 3 ? '|' : c % 6 === 0 ? 'o' : '-', 0.7, c % 6 === 0 ? STRAW : GREEN, 0.9, c % 6 === 0 ? 0.1 : 0);
      else plot(strip, ctx, c, b - k, (c + k * 2) % 4 === 0 ? '|' : '=', 0.5, TERRA, 0.75);
    }
    if (pier) plot(strip, ctx, c, b - h - 2, 'o', 0.7, STRAW, 0.9);
  }
}

function paintWall(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.wall), h = Math.round(4 * u) + 2;
  buds.wall = []; panes.wall = []; smokes = [];
  const crest = ridge(strip, ctx, { base: base + 2, height: 7 * u, size: 58, seed: 21, ink: 0.6, hue: GREEN, tint: 0.8, solid: 0.2, fade: 44, foot: 0.6, texture: 0 });
  beds(strip, ctx, crest, 22, Math.round(5 * u) + 3);
  treeline(strip, ctx, { base: crest, seed: 23, spacing: [5, 17], height: [Math.round(8 * u) + 4, Math.round(13 * u) + 5], kind: 'round', ink: 0.6, hue: GREEN, tint: 0.85, solid: 0.22 });
  brickWall(strip, ctx, crest, h);
  scatter(strip, 24, 46, 92, (c, n, rnd) => {
    const kind = n % 4, w = Math.round((14 + 8 * rnd) * u) + 6, b = foot(crest, c, w);
    if (kind === 0 || kind === 2) {
      const tall = Math.round(4 * u) + 3 + (n % 2), top = gable(strip, ctx, c, b, w, tall, STRAW, TERRA, '░', '▓');
      for (let r = b - tall + 1; r < b - 1; r += 2) for (let q = c + 2; q < c + w - 2; q += 3) plot(strip, ctx, q, r, '■', 0.75, r === b - tall + 1 && q % 2 ? STRAW : VIOLET, 0.9, 0.15);
      plot(strip, ctx, c + (w >> 1), b - 1, 'X', 0.75, TERRA, 0.9);
      sprite(strip, ctx, c + 2, top + 1, ['██', '██'], { ink: 0.65, hue: TERRA, tint: 0.85, solid: 0.3 });
      smokes.push(c + 2, top);
    } else if (kind === 1) glasshouse(strip, ctx, c, b, w + 4, Math.round(3 * u) + 2, panes.wall);
    else sprite(strip, ctx, c, b - h - 6, ['  ^  ', ' /▓\\ ', '/▓▓▓\\', ' |o| ', ' |o| ', ...Array.from({ length: h + 2 }, () => ' |░| ')], { ink: 0.65, hue: n % 8 === 3 ? STRAW : TERRA, tint: 0.85, solid: 0.28 });
  });
}

function paintBeds(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.beds), P = strip.period;
  buds.beds = [];
  const crest = crests.beds = ridge(strip, ctx, { base: base + 2, height: 6 * u, size: 60, seed: 31, ink: 0.65, hue: GREEN, tint: 0.85, solid: 0.24, fade: 44, foot: 0.6, texture: 0 });
  beds(strip, ctx, crest, 32, Math.round(7 * u) + 3);
  for (let c = 0; c < P; c++) { strip.fill(c, crest[c] - 1, c, crest[c], 0.28, GREEN); plot(strip, ctx, c, crest[c] - 1, '%&░&'[Math.floor(cellRand(c, 36) * 4)], 0.65, GREEN, 0.85); }
  scatter(strip, 33, 20, 46, (c, n, rnd) => {
    const b = crest[c], kind = Math.floor(cellRand(n, 34) * 6);
    if (kind === 0) for (let k = 0; k < 3 + (n % 3); k++) { const q = c + k * Math.round(6 * u + 3); tepee(strip, ctx, q, crest[strip.wrap(q)], Math.round((10 + 5 * cellRand(n * 7 + k, 35)) * u) + 4, 300 + n * 5 + k, buds.beds); }
    else if (kind === 1) {
      const w = 12 + Math.round(10 * rnd), tall = Math.round(6 * u) + 3, f = foot(crest, c, w);
      for (let q = 0; q < w; q++) for (let k = 1; k <= tall; k++) {
        if (q % 5 === 0) plot(strip, ctx, c + q, f - k, '|', 0.7, STRAW, 0.85);
        else if (cellRand(q * 31 + k, 400 + n) < 0.06) bud(strip, ctx, buds.beds, c + q, f - k);
        else plot(strip, ctx, c + q, f - k, cellRand(q * 17 + k, 401 + n) < 0.5 - 0.3 * (k / tall) ? '&' : 'x', 0.55, GREEN, 0.8);
      }
    } else if (kind === 2) {
      const w = 9 + Math.round(5 * rnd), tall = 3 + (n % 2), f = foot(crest, c, w + 5);
      gable(strip, ctx, c, f, w, tall, STRAW, TERRA, '▒', '▓');
      plot(strip, ctx, c + 2, f - 1, 'X', 0.75, TERRA, 0.9); plot(strip, ctx, c + w - 3, f - tall + 1, '■', 0.75, VIOLET, 0.9, 0.15);
      sprite(strip, ctx, c + w + 1, f - 3, ['(==)', '|▒▒|', '|▒▒|'], { ink: 0.65, hue: VIOLET, tint: 0.85, solid: 0.26 });
    } else if (kind === 3) sprite(strip, ctx, c, b - 6, ['  ▲  ', ' (o) ', '--█--', '  █  ', ' / \\ ', '  |  '], { ink: 0.7, hue: n % 2 ? TERRA : VIOLET, tint: 0.9, solid: 0.26 });
    else if (kind === 4) for (let k = 0; k < 2 + (n % 3); k++) sprite(strip, ctx, c + k * 6, foot(crest, c + k * 6, 4) - 4 + (k % 2), [' __ ', '[==]', '[==]', '/  \\'].slice(k % 2), { ink: 0.7, hue: STRAW, tint: 0.9, solid: 0.28 });
    else for (let k = 0; k < 2 + (n % 2); k++) sprite(strip, ctx, c + k * 9, foot(crest, c + k * 9, 8) - 2, ['/+-+-+/', '|&%@&%|'], { ink: 0.65, hue: k % 2 ? GREEN : VIOLET, tint: 0.85, solid: 0.24 });
  });
}

function paintYard(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.yard);
  buds.yard = []; panes.yard = [];
  const crest = ridge(strip, ctx, { base: base + 1, height: 4 * u, size: 50, seed: 41, ink: 0.65, hue: GREEN, tint: 0.85, solid: 0.26, fade: 30, foot: 0.7, texture: 0.6, floor: 0.6, glyphs: ',.;\'"' });
  scatter(strip, 42, 6, 18, (c, n, rnd) => { const r = crest[c] + 2 + Math.round(rnd * 14 * u); plot(strip, ctx, c, r, n % 3 ? '*' : 'o', 0.75, n % 3 === 1 ? VIOLET : n % 3 ? STRAW : TERRA, 0.95, 0.12); plot(strip, ctx, c, r + 1, '|', 0.5, GREEN, 0.7); });
  scatter(strip, 43, 28, 62, (c, n, rnd) => {
    const b = crest[c] + 1, kind = n % 5;
    if (kind === 0 || kind === 3) tree(strip, ctx, c, b, Math.round((26 + 13 * rnd) * u) + 4, kind ? 0.28 : 0.42, 400 + n);
    else if (kind === 1) { const w = Math.round((22 + 8 * rnd) * u) + 7; glasshouse(strip, ctx, c, foot(crest, c, w) + 1, w, Math.round(9 * u) + 3, panes.yard); }
    else if (kind === 2) for (let k = 0; k < 2 + (n % 2); k++) { const q = c + k * Math.round(9 * u + 4); tepee(strip, ctx, q, crest[strip.wrap(q)] + 1, Math.round((20 + 8 * cellRand(n * 3 + k, 45)) * u) + 4, 440 + n * 5 + k, buds.yard); }
    else spikes(strip, ctx, c, b, 4 + (n % 3), 10 * u + 3, 18 * u + 4, 460 + n, buds.yard);
  });
}

function paintFront(strip, ctx) {
  const P = strip.period;
  frontRow = ctx.ground;
  buds.front = [];
  ground(strip, ctx, { row: frontRow, bumps: 1, size: 24, seed: 51, ink: 0.65, hue: TERRA, tint: 0.8, solid: 0.3, fade: 12, texture: 0.8, floor: 0.7, glyphs: '.:,;o.' });
  for (let c = 0; c < P; c++) if (cellRand(c, 52) < 0.55) plot(strip, ctx, c, frontRow - 1, ',;\'"|'[Math.floor(cellRand(c, 53) * 5)], 0.65, GREEN, 0.85);
  scatter(strip, 55, 9, 24, (c, n, rnd) => {
    const kind = n % 7, b = frontRow;
    if (kind === 0) for (let k = 0; k < 3 + (n % 3); k++) sprite(strip, ctx, c + k * 5, b - 2, k % 3 === 1 ? [' _ ', '(@&)'] : ['.-.', '(@)'], { ink: 0.75, hue: (n + k) % 3 ? GREEN : VIOLET, tint: 0.9, solid: 0.3 });
    else if (kind === 1) for (let k = 0; k < 2 + (n % 2); k++) {
      sprite(strip, ctx, c + k * 5, b - 2, ['\\_/', ' ▓ '].slice(0, 1 + (k % 2)), { ink: 0.8, hue: TERRA, tint: 0.95, solid: 0.3 });
      plot(strip, ctx, c + k * 5 + 1, b - 3, k % 2 ? '&' : '|', 0.75, GREEN, 0.9);
      if (k % 2 === 0) bud(strip, ctx, buds.front, c + k * 5 + 1, b - 4);
    } else if (kind === 2) for (let q = 0; q < 15; q++) {
      if (q % 2 === 0) { for (let k = 1; k <= 4; k++) plot(strip, ctx, c + q, b - k, '|', 0.75, STRAW, 0.9); plot(strip, ctx, c + q, b - 5, '^', 0.75, STRAW, 0.9); } else { plot(strip, ctx, c + q, b - 2, '=', 0.65, STRAW, 0.85); plot(strip, ctx, c + q, b - 4, '=', 0.65, STRAW, 0.85); }
    } else if (kind === 3) spikes(strip, ctx, c, b, 3 + (n % 3), 5, 12, 560 + n, buds.front);
    else if (kind === 4) for (let k = 0; k < 3; k++) {
      const h = 7 + Math.round(4 * cellRand(n * 5 + k, 56));
      for (let j = 1; j <= h; j++) { plot(strip, ctx, c + k * 4, b - j, '|', 0.7, STRAW, 0.85); if (j > 1 && j < h && (j + k) % 2) plot(strip, ctx, c + k * 4 + (j % 4 < 2 ? 1 : -1), b - j, (j + k) % 3 ? '&' : 'o', 0.75, (j + k) % 3 ? GREEN : TERRA, 0.95, (j + k) % 3 ? 0 : 0.15); }
    } else if (kind === 5) sprite(strip, ctx, c, b - 3, n % 2 ? ['  __  /', 'O|▒▒|/ ', ' |▒▒|  '] : ['\\▒▒▒▒▒/==', ' \\▒▒▒/   ', '   O     '], { ink: 0.8, hue: n % 2 ? VIOLET : TERRA, tint: 0.95, solid: 0.3 });
    else for (let q = 0; q < 6 + Math.round(4 * rnd); q++) { const h = 2 + (q % 2); for (let j = 1; j <= h; j++) plot(strip, ctx, c + q * 2, b - j, j === h ? '\'' : '|', 0.7, GREEN, 0.9); }
  });
}

// the flowers of a layer: all open after a solve, and open in a wave behind the front of a finished entry
function bloom(live, ctx, list) {
  const P = live.period, front = bloomAge < BLOOM_LIFE ? live.col((bloomAge / BLOOM_LIFE) * (ctx.width + 60 * ctx.cell)) : -1;
  if (front < 0 && ctx.solved < 0.5 && !ctx.still) return;
  for (let k = 0; k < list.length; k += 2) {
    const behind = front < 0 ? 99 : (front - list[k] + P) % P, open = front < 0 ? 1 : behind < 60 ? Math.sin((Math.PI * behind) / 60) : 0;
    if (open > 0.1) plot(live, ctx, list[k], list[k + 1], open > 0.5 ? '*' : 'o', 0.85, HUES[1 + ((k >> 1) % 3)], 0.95, (ctx.dark ? 0.3 : 0.22) * open);
  }
}

// panes that catch the light now and then
function glint(live, ctx, list) {
  for (let k = 0; k < list.length; k += 2) if (Math.sin(ctx.time * 0.6 + cellRand(list[k] * 31 + list[k + 1], 81) * 6.28) > 0.9 - 0.5 * ctx.solved) plot(live, ctx, list[k], list[k + 1], '+', 0.8, STRAW, 0.9, ctx.dark ? 0.5 : 0.35);
}

// the smoke of the chimneys, the glints of the lean-to glasshouses and the flowers of the wall
function liveWall(live, ctx) {
  const t = ctx.time;
  for (let k = 0; k < smokes.length; k += 2) {
    for (let j = 0; j < 7; j++) {
      const rise = (t * 0.8 + j * 1.3) % 9;
      plot(live, ctx, smokes[k] + Math.round(rise * 0.5 + Math.sin(rise * 0.9 + k)), smokes[k + 1] - 1 - Math.floor(rise), rise < 4 ? 'o' : rise < 7 ? '∘' : '·', 0.6 * (1 - rise / 10), VIOLET, 0.5);
    }
  }
  glint(live, ctx, panes.wall);
  bloom(live, ctx, buds.wall);
}

// the gardener with the barrow along the hedge, and the flowers of the bean poles and pea nets
function liveBeds(live, ctx) {
  const c = Math.floor(ctx.time * 0.9) % live.period;
  sprite(live, ctx, c, crests.beds[c] - 5, GARDENER, { ink: 0.85, hue: TERRA, tint: 0.95, solid: 0 });
  plot(live, ctx, c + 1, crests.beds[c] - 5, 'o', 0.85, STRAW, 0.95);
  bloom(live, ctx, buds.beds);
}

function liveYard(live, ctx) {
  glint(live, ctx, panes.yard);
  bloom(live, ctx, buds.yard);
}

// the seedling of a typed letter, the robin that hops along the bed, and the flowers of the pots and lupins
function liveFront(live, ctx) {
  bloom(live, ctx, buds.front);
  if (stepAge < SPROUT_LIFE) {
    if (stepCol < 0) stepCol = live.col(stepX);
    const e = stepAge / SPROUT_LIFE, h = Math.round(8 * smooth(0, 0.55, e)), fade = 1 - smooth(0.75, 1, e);
    for (let k = 1; k <= h; k++) plot(live, ctx, stepCol, frontRow - k, '|', 0.9 * fade, GREEN, 1, 0.35 * fade);
    if (h > 2) { plot(live, ctx, stepCol - 1, frontRow - h + 1, '(', 0.9 * fade, GREEN, 1, 0.3 * fade); plot(live, ctx, stepCol + 1, frontRow - h + 2, ')', 0.9 * fade, GREEN, 1, 0.3 * fade); }
    if (h > 6) plot(live, ctx, stepCol, frontRow - h - 1, '*', 0.9 * fade, HUES[1 + (stepCol % 3)], 1, 0.5 * fade);
  }
  if (ctx.still || robinFrom < -1) return;
  if (robinFrom < 0) robinFrom = live.col(-4 * ctx.cell);
  const c = robinFrom + Math.floor(robinAge * ROBIN_SPEED), hop = Math.abs(Math.sin(robinAge * 5)) > 0.6 ? 1 : 0;
  sprite(live, ctx, c, frontRow - 3 - hop, ROBIN, { ink: 0.9, hue: TERRA, tint: 1, hot: 0.15, solid: 0 });
}

function flutter(ctx, n, at) {
  for (let i = 0; i < n; i++) { const k = ++seq, [x, y] = at(k); ctx.emit({ fly: true, x, y, vy: -(6 + 16 * cellRand(k, 5)), ph: cellRand(k, 4) * 6.28, hue: HUES[k & 3], age: 0 }); }
}

/**
 * The scene of Sage.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'day-sage',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky },
    { id: 'hills', depth: DEPTH.hills, period: PERIOD.hills, paint: paintHills },
    { id: 'wall', depth: DEPTH.wall, period: PERIOD.wall, paint: paintWall, live: liveWall },
    { id: 'beds', depth: DEPTH.beds, period: PERIOD.beds, paint: paintBeds, live: liveBeds },
    { id: 'yard', depth: DEPTH.yard, period: PERIOD.yard, paint: paintYard, live: liveYard },
    { id: 'front', depth: 1, period: PERIOD.front, paint: paintFront, live: liveFront },
  ],

  lift: (ctx) => [{ r0: ctx.ground - 8, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') { stepAge = 0; stepCol = -1; stepX = Number.isFinite(d.x) ? d.x : ctx.width / 2; }
    else if (kind === 'word') bloomAge = 0;
    else if (kind === 'check' || kind === 'reveal') {
      if (ctx.solved < 0.5) for (let i = 0; i < 70; i++) { const k = ++seq; ctx.emit({ x: cellRand(k, 1) * ctx.width, y: cellRand(k, 2) * ctx.height * 0.5, vy: 190 + 80 * cellRand(k, 3), ground: yOf(ctx, frontRow - 1 + Math.round(5 * cellRand(k, 6))), age: 0 }); }
    } else if (kind === 'solve') { flutterAge = 0; flutterAt = 0; bloomAge = 0; }
  },

  busy: () => stepAge < SPROUT_LIFE || bloomAge < BLOOM_LIFE || flutterAge < FLUTTER_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt;
    stepAge += dt; bloomAge += dt; flutterAge += dt; robinAge += dt;
    if (!ctx.still && robinFrom < -1 && ctx.time >= robinAt) { robinAge = 0; robinFrom = -1; }
    if (robinFrom >= -1 && robinAge * (ROBIN_SPEED - 2.6) > ctx.cols + 12) { robinFrom = -2; robinCount++; robinAt = ctx.time + ROBIN_EVERY * (0.7 + 0.6 * cellRand(robinCount, 9)); }
    if (flutterAge < FLUTTER_LIFE && flutterAge >= flutterAt) {
      flutterAt = flutterAge + 0.12;
      flutter(ctx, 7, (k) => [cellRand(k, 1) * ctx.width, ctx.height * (0.04 + 0.96 * cellRand(k, 2) ** 1.6)]);
    }
  },

  particles: {
    max: MAX_DROPS,
    rate: 22,
    spawn(ctx) {
      const n = ++drops;
      if (ctx.solved > 0.5) return n % 9 ? { gone: true, x: -10, y: 0, age: 0 } : { fly: true, x: cellRand(n, 1) * ctx.width, y: ctx.height * (0.15 + 0.8 * cellRand(n, 2)), vy: -3, ph: cellRand(n, 3) * 6.28, hue: HUES[n & 3], age: 0 };
      return { x: cellRand(n, 1) * ctx.width, y: n <= MAX_DROPS ? cellRand(n, 6) * ctx.height : -2, vy: 150 + cellRand(n, 2) * 60, ground: yOf(ctx, frontRow - 1 + Math.round(5 * cellRand(n, 3))), age: 0 };
    },
    step(p, dt, ctx) {
      p.age += dt;
      if (p.gone) return false;
      if (p.fly) { p.x += (Math.sin(p.age * 0.6 + p.ph) * 14 + 4) * dt; p.y += (Math.cos(p.age * 0.9 + p.ph) * 8 + p.vy) * dt; return p.age < 22 && p.x < ctx.width + 8 && p.y > -8; }
      if (p.splash) return p.age < 0.7;
      if (ctx.solved > 0.5) return false;
      p.y += p.vy * dt; p.x += 14 * dt;
      if (p.y < p.ground) return true;
      ctx.emit({ x: p.x, y: p.ground, splash: true, age: 0 });
      return false;
    },
    sprite(p, ctx) {
      if (p.fly) return [Math.floor(p.age * 2.5 + p.ph) % 2 ? 'x' : '+', 0.7, 0.95, ctx.dark ? 0.3 : 0.2, p.hue];
      if (p.splash) return [p.age < 0.25 ? '·' : p.age < 0.5 ? '∘' : '○', 0.5 * (1 - p.age / 0.7), 0.6, 0, VIOLET];
      return ['╎', 0.4, 0.5, 0, GREEN];
    },
  },
};
