// ── halloween ── a haunted hill under a harvest moon, seen from the pumpkin patch, in six layers ──
// One hillside at night from the moon down to the pumpkins. The sky holds a few gold stars, banks of
// purple cloud and a large orange harvest moon with craters. Far back a village sleeps in fog under
// pitched roofs and spires. In front of it rises the haunted hill: mansions with a mansard roof, a tall
// tower with a spire, a crooked chimney and windows that light and go dark, between bare crooked trees
// and the arches of a ruined chapel. Nearer lies the graveyard in low fog: stones, crosses and obelisks,
// crypts with a lit doorway, runs of iron fence with gates, lamp posts, and ghosts that hover between
// the graves. Then the old trees: gnarled trunks that rise a third of the page with bare limbs, eyes in
// their hollows, a web with a spider, large tombstones and scarecrows. Along the bottom lies the pumpkin
// patch: jack-o'-lanterns of three sizes whose carved faces flicker, vines, a broken fence, dead grass,
// candles, and a black cat that walks. Every layer drifts sideways at its own speed, the far ones
// slowest, and wraps. Bats cross the page. A typed letter flares the lantern nearest to that column and
// startles two bats out of it, a finished entry rolls a wave of fog through the graveyard, Check and
// Reveal make every flame gutter, and a solve lights every lantern in a wave from left to right, flares
// every window and sends a cloud of bats and a host of small ghosts up over the whole sky; afterwards
// every window stays lit and the lanterns burn brighter. Every minute or so a witch crosses the sky past
// the moon, or the eyes in the trees open. Reduced motion shows the lit hill without drift.
import { cellRand } from '../ascii.js';
import { clamp, plot, yOf, baseRow, unit, ridge, ground, skyline, scatter, stars, celestial, haze, sprite, wrapNoise } from './kit.js';

const ORANGE = 0.2, PURPLE = 0.5, GREEN = 0.7, GOLD = 0.9; // the accents of the day
const HUES = [ORANGE, PURPLE, GREEN, GOLD];
const FLASH_LIFE = 1.2, FOG_LIFE = 1.5, GUTTER_LIFE = 1.0, WAVE_LIFE = 2.8, EVENT_EVERY = 52, EVENT_SPAN = 16; // seconds
const MAX_BATS = 14;
const PERIOD = { far: 520, hill: 480, graves: 440, trees: 420, patch: 380 }; // the least width of each strip in cells
const STONES = [
  [' _ ', '(▒)', '|▒|'],
  ['  |  ', '--+--', '  |  ', '  |  '],
  [' ^ ', ' ▓ ', ' ▓ ', '/▓\\'],
  [' .-. ', '/▒+▒\\', '|▒▒▒|'],
  ['\\ /', ' X ', ' | '],
];
const TOMBS = [
  ['  .-----.  ', ' /▒▒▒▒▒▒▒\\ ', '|▒▒▒▒+▒▒▒▒|', '|▒▒▒+++▒▒▒|', '|▒▒▒▒+▒▒▒▒|', '|▒▒▒▒▒▒▒▒▒|', '|▒▒▒▒▒▒▒▒▒|'],
  ['    ▓    ', '    ▓    ', ' ▓▓▓▓▓▓▓ ', '    ▓    ', '    ▓    ', '    ▓    ', '   /▓\\   ', '  /▓▓▓\\  '],
  ['   /\\   ', '  /▒▒\\  ', '  |▒▒|  ', '  |▒▒|  ', '  |▒▒|  ', '  |▒▒|  ', ' /▒▒▒▒\\ ', '+------+'],
  [' .---.   ', '/▒▒▒▒▒\\  ', '|▒▒x▒▒|  ', '|▒▒▒▒▒|\\ ', '|▒▒▒▒▒|▒\\'],
];
const CRYPT = ['      /\\      ', '    /▒▒▒▒\\    ', '  /▒▒▒▒▒▒▒▒\\  ', ' +----------+ ', ' |▒|▒/■■\\▒|▒| ', ' |▒|▒|■■|▒|▒| ', '+------------+'];
const SCARECROW = ['  _▲_  ', '  (x)  ', '\\--+--/', '   |   ', '  /|\\  ', '   |   ', '   |   '];
// jack-o'-lanterns of three sizes; the cells of a face (▲ ▼ ^ ~) are its light
const LANTERNS = [
  ['  |  ', '(▲▒▲)', '(~~~)'],
  ['   ,|    ', ' .-----. ', '(▒▲▒▒▲▒▒)', '(▒▒▒^▒▒▒)', '(▒▼▲▼▲▼▒)', ' \'-----\' '],
  ['      |,       ', '   .-------.   ', '  /▒▒▒▒▒▒▒▒▒\\  ', ' /▒▒▲▲▒▒▒▲▲▒▒\\ ', '(▒▒▒▲▲▒▒▒▲▲▒▒▒)', '(▒▒▒▒▒▒^▒▒▒▒▒▒)', '(▒▒\\▼▲▼▲▼▲▼/▒▒)', ' \\▒▒▒~~~~~▒▒▒/ ', '  \'---------\'  '],
];
const WITCH = ['      _▲       ', '     (o)\\      ', '>>>===+==+====-', '      /  |     '];
const GHOST = [' .-. ', '(o o)', '(   )', ' ~~~ '];
const CAT = ['▲ ▲      /', '███████████', ' | |   | | '];

let seq = 0, spawned = 0, flashAge = 9, flashAt = -1, fogAge = 9, gutterAge = 9, waveAge = 9, burstAt = 0, eventAt = 20, eventAge = 99, events = 0;
let farPanes = [], panes = [], faces = [], lanterns = [], eyes = [], lamps = [], spiders = [], patchStrip = null, graveRow = 0, patchRow = 0, moon = [0, 0];

// a bare limb that climbs from (c, r), leans to one side and forks
function limb(strip, ctx, c, r, len, lean, seed, o) {
  let x = c;
  for (let k = 0; k < len; k++) {
    const step = cellRand(seed + k * 13, 91) < Math.abs(lean) ? Math.sign(lean) : 0;
    plot(strip, ctx, x, r - k, step > 0 ? '/' : step < 0 ? '\\' : '|', o.ink, o.hue, o.tint);
    x += step;
    if (len > 3 && k > 0 && k % o.fork === o.fork - 1) limb(strip, ctx, x + (k & 1 ? 1 : -1), r - k - 1, Math.floor((len - k) * 0.72), k & 1 ? 0.75 : -0.75, seed * 7 + k, o);
  }
}

// a bare tree: a trunk with a body (wider at the foot) and limbs from its top and sides; a hollow with eyes for the live layer
function bare(strip, ctx, c, base, h, seed, o) {
  const trunk = Math.round(h * 0.45), wide = o.wide ?? 0;
  for (let k = 0; k < trunk; k++) {
    const half = Math.round(wide * (1 - k / trunk) ** 2 + (wide ? 0.6 : 0)), r = base - k;
    if (half) strip.fill(c - half, r, c + half, r, 0.3, o.hue);
    for (let q = c - half; q <= c + half; q++) plot(strip, ctx, q, r, q === c - half && half ? (k < 2 ? '/' : '|') : q === c + half && half ? (k < 2 ? '\\' : '|') : half ? (cellRand(q * 31 + r, seed) < 0.5 ? '▒' : '░') : '|', o.ink, o.hue, o.tint);
  }
  limb(strip, ctx, c, base - trunk, h - trunk, cellRand(seed, 92) - 0.5, seed, o);
  limb(strip, ctx, c - 1 - (wide > 1 ? 1 : 0), base - Math.round(trunk * 0.7), Math.round(h * 0.4), -0.8, seed + 3, o);
  limb(strip, ctx, c + 1 + (wide > 1 ? 1 : 0), base - Math.round(trunk * 0.85), Math.round(h * 0.45), 0.8, seed + 5, o);
  if (wide > 1) { eyes.push(strip.wrap(c), base - Math.round(trunk * 0.55)); plot(strip, ctx, c - 1, base - Math.round(trunk * 0.3), '(', o.ink, o.hue, o.tint); plot(strip, ctx, c, base - Math.round(trunk * 0.3), 'O', o.ink, o.hue, o.tint); }
}

// a haunted mansion: clapboard walls with windows, a mansard roof, a crooked chimney and a tower with a spire
function mansion(strip, ctx, c, base, w, h, n) {
  const top = base - h, c1 = c + w - 1, roof = Math.max(3, Math.round(h * 0.4)), tw = 7, tc = n % 2 ? c1 - tw + 2 : c - 1, tall = h + roof + Math.round(h * 0.5), o = [0.65, PURPLE, 0.85];
  strip.fill(c, top, c1, base, 0.26, PURPLE);
  for (let r = top; r <= base; r++) { plot(strip, ctx, c, r, '|', ...o); plot(strip, ctx, c1, r, '|', ...o); if ((base - r) % 2 === 0) for (let q = c + 1; q < c1; q += 2) plot(strip, ctx, q, r, '-', 0.4, PURPLE, 0.6); }
  for (let k = 0; k < roof; k++) {
    const r = top - 1 - k, a = c - 1 + k, b = c1 + 1 - k;
    strip.fill(a, r, b, r, 0.28, PURPLE);
    for (let q = a + 1; q < b; q++) plot(strip, ctx, q, r, k === roof - 1 ? '_' : (q + k) % 2 ? '▒' : '░', 0.55, PURPLE, 0.75);
    plot(strip, ctx, a, r, '/', ...o); plot(strip, ctx, b, r, '\\', ...o);
  }
  const ch = n % 2 ? c + 3 : c1 - 4;
  for (let k = 0; k < 4; k++) { strip.fill(ch + (k > 1 ? 1 : 0), top - roof - k, ch + 1 + (k > 1 ? 1 : 0), top - roof - k, 0.28, PURPLE); plot(strip, ctx, ch + (k > 1 ? 1 : 0), top - roof - k, '[', ...o); plot(strip, ctx, ch + 1 + (k > 1 ? 1 : 0), top - roof - k, ']', ...o); }
  strip.fill(tc, base - tall, tc + tw - 1, base, 0.28, PURPLE);
  for (let r = base - tall; r <= base; r++) { plot(strip, ctx, tc, r, '|', ...o); plot(strip, ctx, tc + tw - 1, r, '|', ...o); }
  for (let k = 0; k <= tw; k++) {
    const half = Math.max(0, Math.round((tw / 2 + 0.5) * (1 - k / (tw + 1)))), r = base - tall - 1 - k, mid = tc + (tw >> 1);
    if (!half) { plot(strip, ctx, mid, r, k === tw ? '+' : '|', 0.7, GOLD, 0.9); continue; }
    strip.fill(mid - half, r, mid + half, r, 0.28, PURPLE);
    plot(strip, ctx, mid - half, r, '/', ...o); plot(strip, ctx, mid + half, r, '\\', ...o);
  }
  for (let r = top + 2; r < base - 1; r += 3) {
    for (let q = c + 3; q < c1 - 2; q += 4) {
      if (q >= tc - 1 && q <= tc + tw) continue;
      const lit = cellRand(q * 131 + r, 27) < 0.4;
      panes.push(strip.wrap(q), r, lit ? 1 : 0);
      plot(strip, ctx, q, r, lit ? '■' : '░', lit ? 0.75 : 0.45, lit ? GOLD : PURPLE, lit ? 0.95 : 0.5, lit ? (ctx.dark ? 0.25 : 0.2) : 0);
    }
  }
  for (let r = base - tall + 2; r < base - 2; r += 4) { panes.push(strip.wrap(tc + 3), r, r === base - tall + 2 ? 1 : 0); plot(strip, ctx, tc + 3, r, r === base - tall + 2 ? '■' : '░', 0.7, r === base - tall + 2 ? ORANGE : PURPLE, 0.9, r === base - tall + 2 ? 0.3 : 0); }
  const door = c + (w >> 1);
  for (let r = base - 2; r <= base; r++) { plot(strip, ctx, door - 1, r, '[', ...o); plot(strip, ctx, door, r, '▓', 0.6, ORANGE, 0.8); plot(strip, ctx, door + 1, r, ']', ...o); }
}

function paintSky(strip, ctx) {
  const horizon = baseRow(ctx, 0.12), u = unit(ctx), R = Math.max(3, Math.round(6 * u));
  stars(strip, ctx, { r0: ctx.top, r1: horizon - 2, density: 0.02, seed: 5, ink: 0.45, hue: GOLD });
  moon = [Math.round(ctx.cols * 0.36), ctx.top + R + 1];
  celestial(strip, ctx, { c: moon[0], r: moon[1], radius: R, hue: ORANGE, hot: ctx.dark ? 0.3 : 0.4, halo: 7 });
  for (let k = 0; k < 7; k++) {
    const a = cellRand(k, 6) * 6.283, d = cellRand(k, 7) * R * 0.75;
    plot(strip, ctx, moon[0] + Math.round(Math.cos(a) * d * 1.6), moon[1] + Math.round(Math.sin(a) * d), k % 2 ? 'o' : '○', 0.55, ORANGE, 0.7);
  }
  haze(strip, ctx, { r0: ctx.top + 1, r1: ctx.top + 7, density: 0.4, seed: 8, ink: 0.45, hue: PURPLE, tint: 0.7, run: [10, 34] });
  haze(strip, ctx, { r0: ctx.top + 8, r1: Math.max(ctx.top + 10, horizon - 3), density: 0.4, seed: 9, ink: 0.4, hue: PURPLE, tint: 0.6, run: [8, 26] });
}

function paintFar(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.12), room = base - ctx.top - 1;
  const hill = ridge(strip, ctx, { base: base + 2, height: 7 * u, size: 46, seed: 11, ink: 0.42, hue: PURPLE, tint: 0.6, solid: 0.16, fade: 30, texture: 0.4, glyphs: ':.·\'' });
  farPanes = skyline(strip, ctx, { base: hill, seed: 13, width: [5, 9], height: [Math.min(Math.round(3 * u) + 1, room >> 1), Math.min(Math.round(7 * u) + 1, room)], gap: [0, 9], roofs: ['pitched', 'pitched', 'spire', 'pitched', 'stepped'], ink: 0.45, hue: PURPLE, tint: 0.65, solid: 0.17, window: { hue: GOLD, lit: 0.16, hot: 0.12, pitch: 2 } }).windows;
  scatter(strip, 15, 14, 40, (c, n, rnd) => limb(strip, ctx, c, hill[c], Math.round((4 + 5 * rnd) * u) + 1, rnd - 0.5, n * 17, { ink: 0.42, hue: PURPLE, tint: 0.6, fork: 2 }));
}

function paintHill(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.34), room = base - ctx.top - 2;
  panes = [];
  const crest = ridge(strip, ctx, { base: base + 3, height: 12 * u, size: 80, seed: 21, ink: 0.5, hue: GREEN, tint: 0.6, solid: 0.2, fade: 34, texture: 0.5, floor: 0.4, glyphs: '.,·:\'' });
  scatter(strip, 23, 150, 230, (c, n, rnd) => {
    const w = Math.round((16 + 20 * rnd) * u) + 4, h = Math.min(Math.round((9 + 13 * cellRand(n, 24)) * u) + 2, Math.round(room * 0.5));
    let b = 0;
    for (let q = c - 1; q <= c + w; q++) b = Math.max(b, crest[strip.wrap(q)]);
    mansion(strip, ctx, c, b, w, h, n);
    for (let q = c - 6; q < c + w + 6; q++) plot(strip, ctx, q, crest[strip.wrap(q)] + 1 + Math.abs(Math.round((q - c - w / 2) / 6)), q % 3 ? '-' : '+', 0.45, GOLD, 0.7);
  });
  scatter(strip, 25, 16, 44, (c, n, rnd) => {
    if (strip.solid[(crest[c] - 2) * strip.period + c] > 0) return;
    if (n % 5 === 3) {
      const h = Math.round(9 * u) + 3;
      for (let a = 0; a < 3; a++) {
        const q = c + a * 5, tall = h - (a === 2 ? 3 : 0);
        for (let r = crest[c] - tall; r <= crest[c]; r++) { strip.fill(q, r, q + 1, r, 0.24, GOLD); plot(strip, ctx, q, r, '▓', 0.55, GOLD, 0.75); plot(strip, ctx, q + 1, r, '▒', 0.55, GOLD, 0.75); }
        if (a < 2) for (let j = 2; j < 5; j++) plot(strip, ctx, q + j, crest[c] - tall + (j === 3 ? 0 : 1), j === 2 ? '/' : j === 3 ? '^' : '\\', 0.55, GOLD, 0.75);
      }
    } else bare(strip, ctx, c, crest[c], Math.round((9 + 12 * rnd) * u) + 3, n * 19 + 1, { ink: 0.55, hue: n % 3 ? PURPLE : GREEN, tint: 0.75, fork: 3 });
  });
  haze(strip, ctx, { r0: base + 4, r1: base + 12, density: 0.45, seed: 26, ink: 0.4, hue: PURPLE, tint: 0.65, run: [8, 30] });
}

function paintGraves(strip, ctx) {
  const u = unit(ctx), P = strip.period;
  graveRow = baseRow(ctx, 0.6); lamps = [];
  const crest = ground(strip, ctx, { row: graveRow, bumps: 3, size: 34, seed: 31, ink: 0.55, hue: GREEN, tint: 0.6, solid: 0.22, fade: 34, texture: 0.55, floor: 0.45, glyphs: '.,·:\'"' });
  for (let c = 0; c < P; c++) {
    if (wrapNoise(c, P, 33, 50) < 0.42) continue;
    const b = crest[c], post = c % 5 === 0;
    for (let k = 1; k <= 4; k++) if (post || k === 1 || k === 3) plot(strip, ctx, c, b - k, post ? (k === 4 ? '^' : '|') : '-', 0.6, GOLD, 0.8);
  }
  scatter(strip, 35, 76, 130, (c) => {
    const b = crest[c], h = Math.round(11 * u) + 3;
    for (const q of [c, c + 9]) for (let r = b - h; r <= b; r++) { strip.fill(q, r, q + 1, r, 0.26, GOLD); plot(strip, ctx, q, r, '[', 0.65, GOLD, 0.85); plot(strip, ctx, q + 1, r, ']', 0.65, GOLD, 0.85); }
    for (let q = 1; q < 10; q++) plot(strip, ctx, c + q, b - h - 1 - Math.round(2 * Math.sin((Math.PI * q) / 10)), q === 5 ? '+' : '=', 0.65, GOLD, 0.85);
    lamps.push(strip.wrap(c + 5), b - h - 4, 0);
    plot(strip, ctx, c + 5, b - h - 4, '●', 0.8, ORANGE, 1, 0.3);
  });
  scatter(strip, 37, 4, 11, (c, n, rnd) => {
    const r = crest[c] + 1 + Math.round(16 * u * rnd * rnd), art = n % 6 === 2 ? TOMBS[Math.floor(cellRand(n, 38) * TOMBS.length)] : STONES[Math.floor(cellRand(n, 38) * STONES.length)];
    sprite(strip, ctx, c, r - art.length + 1, art, { ink: 0.7, hue: n % 4 === 0 ? PURPLE : GOLD, tint: 0.9, solid: 0.28 });
  });
  scatter(strip, 39, 70, 120, (c, n) => {
    const r = crest[c] + 2 + (n % 3) * 3;
    sprite(strip, ctx, c, r - CRYPT.length + 1, CRYPT, { ink: 0.65, hue: n % 2 ? PURPLE : GOLD, tint: 0.85, solid: 0.28 });
    for (const [dc, dr] of [[6, 4], [7, 4], [6, 5], [7, 5]]) { lamps.push(strip.wrap(c + dc), r - CRYPT.length + 1 + dr, 1); plot(strip, ctx, c + dc, r - CRYPT.length + 1 + dr, '■', 0.75, GREEN, 0.95, 0.25); }
  });
  haze(strip, ctx, { r0: graveRow + 3, r1: graveRow + Math.round(16 * u), density: 0.5, seed: 40, ink: 0.45, hue: PURPLE, tint: 0.7, run: [8, 30] });
}

function paintTrees(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.82);
  eyes = []; spiders = [];
  const crest = ground(strip, ctx, { row: base, bumps: 3, size: 30, seed: 41, ink: 0.55, hue: PURPLE, tint: 0.6, solid: 0.26, fade: 26, texture: 0.6, floor: 0.5, glyphs: '.,·:;\'' });
  scatter(strip, 43, 46, 84, (c, n, rnd) => {
    const h = Math.round((34 + 16 * rnd) * u), b = crest[c] + 1;
    bare(strip, ctx, c, b, h, n * 23 + 2, { ink: 0.8, hue: n % 3 === 1 ? GREEN : PURPLE, tint: 0.9, fork: 3, wide: 3 + (n % 2) });
    if (n % 2) return;
    const wc = c + 4, wr = b - Math.round(h * 0.45);
    for (let k = 0; k < 6; k++) { plot(strip, ctx, wc + k, wr + k, '\\', 0.45, GOLD, 0.7); plot(strip, ctx, wc + k * 2, wr, '-', 0.45, GOLD, 0.7); if (k > 1) plot(strip, ctx, wc + k, wr + (k >> 1), k % 2 ? ')' : '/', 0.45, GOLD, 0.7); }
    spiders.push(strip.wrap(wc + 9), wr + 1);
  });
  scatter(strip, 45, 11, 24, (c, n, rnd) => {
    const r = crest[c] + 3 + Math.round(15 * u * rnd), art = n % 6 === 5 ? SCARECROW : TOMBS[Math.floor(cellRand(n, 46) * TOMBS.length)];
    if (strip.glyph[(r - 3) * strip.period + c]) return;
    sprite(strip, ctx, c, r - art.length + 1, art, { ink: 0.65, hue: art === SCARECROW ? ORANGE : n % 3 ? GOLD : GREEN, tint: 0.85, solid: 0.3 });
  });
}

function paintPatch(strip, ctx) {
  const u = unit(ctx), P = strip.period, low = u < 0.6 ? 5 : 0; // a phone shows only the rows under the ground line
  patchStrip = strip; patchRow = ctx.ground; faces = []; lanterns = [];
  const crest = ground(strip, ctx, { row: patchRow, bumps: 1.4, size: 20, seed: 61, ink: 0.6, hue: GREEN, tint: 0.6, solid: 0.3, fade: 12, texture: 0.8, floor: 0.6, glyphs: '.,·:;"\'' });
  for (let c = 0; c < P; c++) {
    const b = crest[c], n = wrapNoise(c, P, 63, 30);
    if (n > 0.5 && n < 0.86) for (let k = 1; k <= 4; k++) { const post = c % 6 === 0; if (post || k === 2 || k === 4) plot(strip, ctx, c + (post && c % 12 === 0 ? k >> 2 : 0), b - k, post ? (k === 4 ? '^' : '|') : '=', 0.65, GOLD, 0.85); }
    else if (cellRand(c, 64) < 0.5) for (let k = 1; k <= 1 + Math.floor(cellRand(c, 65) * 3); k++) plot(strip, ctx, c, b - k, k > 2 ? '\'' : c % 2 ? '/' : '|', 0.6, c % 3 ? GOLD : GREEN, 0.8);
  }
  scatter(strip, 67, 9, 20, (c, n, rnd) => {
    const size = n % 7 === 3 ? 2 : n % 3 === 1 ? 1 : 0, art = LANTERNS[size], r = patchRow + 2 + Math.round(4 * rnd) + low, top = r - art.length + 1, id = lanterns.length;
    sprite(strip, ctx, c, top, art, { ink: 0.7, hue: ORANGE, tint: 0.9, solid: 0.32 });
    lanterns.push(strip.wrap(c + (art[1].length >> 1)), top);
    art.forEach((row, k) => {
      for (let j = 0; j < row.length; j++) {
        if ('▲▼^~'.includes(row[j])) { faces.push(strip.wrap(c + j), top + k, row[j], id); plot(strip, ctx, c + j, top + k, row[j], 0.85, GOLD, 1, 0.3); }
        else if (row[j] === '|' || row[j] === ',') strip.hue[(top + k) * P + strip.wrap(c + j)] = GREEN;
      }
    });
    for (let q = 1; q < 7; q++) plot(strip, ctx, c + art[1].length + q, r + (q % 3 === 0 ? -1 : 0), q % 3 === 2 ? '@' : '~', 0.6, GREEN, 0.85);
  });
}

// how bright a flame is now: its own flicker, a gutter for Check and Reveal, more once the puzzle is solved
const flame = (ctx, k) => (ctx.dark ? 0.3 : 0.24) * (0.7 + 0.3 * Math.sin(ctx.time * 1.9 + k * 1.7)) * (gutterAge < GUTTER_LIFE ? 0.5 + 0.5 * Math.sin(gutterAge * 40 + k) : 1) + 0.3 * ctx.solved;

// the witch on her broom, past the moon
function liveSky(live, ctx) {
  if (ctx.still || eventAge >= EVENT_SPAN || events % 2) return;
  const c = Math.round(moon[0] - 70 + (eventAge / EVENT_SPAN) * 140), r = moon[1] - 2 + Math.round(1.5 * Math.sin(eventAge * 0.8));
  WITCH.forEach((row, j) => { for (let q = 0; q < row.length; q++) if (row[q] !== ' ') plot(live, ctx, c + q, r + j, row[q], 0.8, row[q] === '>' || row[q] === '=' ? GOLD : PURPLE, 0.9); });
}

function liveFar(live, ctx) {
  for (let k = 0; k < farPanes.length; k += 2) if (ctx.solved < 0.5 && Math.sin(ctx.time * 0.04 + cellRand(farPanes[k] * 31 + farPanes[k + 1], 71) * 6.28) < -0.3) plot(live, ctx, farPanes[k], farPanes[k + 1], '·', 0.3, PURPLE, 0.4);
}

// the windows of the mansions: lit ones go dark now and then, dark ones light; a solve flares them all and they stay lit
function liveHill(live, ctx) {
  const wave = waveAge < WAVE_LIFE ? Math.sin((Math.PI * waveAge) / WAVE_LIFE) : 0;
  for (let k = 0; k < panes.length; k += 3) {
    const c = panes[k], r = panes[k + 1], turn = Math.sin(ctx.time * 0.06 + cellRand(c * 97 + r, 61) * 6.28) < -0.5, on = ctx.solved > 0.5 || (panes[k + 2] === 1) !== turn;
    if (on) plot(live, ctx, c, r, '■', 0.75, (c + r) % 5 ? GOLD : ORANGE, 0.95, (ctx.dark ? 0.25 : 0.2) + 0.6 * wave);
    else plot(live, ctx, c, r, '░', 0.45, PURPLE, 0.5);
  }
}

// the lamps of the gates (kind 0) and the lights of the crypts (kind 1), three ghosts that hover, and the wave of fog for a finished entry
function liveGraves(live, ctx) {
  const t = ctx.time, P = live.period;
  for (let k = 0; k < lamps.length; k += 3) plot(live, ctx, lamps[k], lamps[k + 1], lamps[k + 2] ? '■' : '●', 0.8, lamps[k + 2] ? GREEN : ORANGE, 1, flame(ctx, k));
  if (ctx.still) return;
  for (let g = 0; g < 3; g++) {
    const c = Math.floor(P * (0.15 + 0.33 * g) + 14 * Math.sin(t * 0.07 + g * 2)), r = graveRow - 4 + g * 4 + Math.round(1.6 * Math.sin(t * 0.5 + g));
    GHOST.forEach((row, j) => { for (let q = 0; q < row.length; q++) if (row[q] !== ' ') plot(live, ctx, c + q, r + j, row[q], 0.75, GOLD, 0.25, ctx.dark ? 0.45 : 0.1); });
  }
  if (fogAge >= FOG_LIFE) return;
  const e = fogAge / FOG_LIFE, fade = Math.sin(Math.PI * e), u = unit(ctx);
  for (let j = 0; j < Math.round(18 * u); j += 2) for (let q = 0; q < P; q += 3) if (Math.sin(q * 0.16 + j * 0.9 - e * 9) > 0.35) plot(live, ctx, q, graveRow + 1 + j, '~', 0.7 * fade, PURPLE, 0.9, 0.2 * fade);
}

// the eyes in the hollows (they open for a rare event and for a solve), and the spiders on their threads
function liveTrees(live, ctx) {
  const t = ctx.time, open = ctx.solved > 0.5 || waveAge < WAVE_LIFE || (eventAge < EVENT_SPAN && events % 2 === 1);
  for (let k = 0; k < eyes.length; k += 2) {
    const blink = !ctx.still && Math.sin(t * 0.9 + k * 2.1) > 0.96;
    if (!open && (ctx.still || Math.sin(t * 0.11 + k * 1.3) < 0.55)) continue;
    for (const dc of [-1, 1]) plot(live, ctx, eyes[k] + dc, eyes[k + 1], blink ? '-' : '●', 0.85, GREEN, 1, ctx.dark ? 0.45 : 0.3);
  }
  for (let k = 0; k < spiders.length; k += 2) {
    const drop = ctx.still ? 3 : 3 + Math.round(2.5 * (1 + Math.sin(t * 0.3 + k)));
    for (let j = 0; j < drop; j++) plot(live, ctx, spiders[k], spiders[k + 1] + j, '╎', 0.45, GOLD, 0.7);
    plot(live, ctx, spiders[k], spiders[k + 1] + drop, 'X', 0.8, PURPLE, 0.9);
  }
}

// the faces of the lanterns, and the black cat that walks
function livePatch(live, ctx) {
  const t = ctx.time, P = live.period;
  for (let k = 0; k < faces.length; k += 4) {
    const id = faces[k + 3], wave = waveAge < WAVE_LIFE ? clamp(waveAge / WAVE_LIFE * 1.4 - (lanterns[id * 2] / P), 0, 1) : 1;
    const flash = id === flashAt && flashAge < FLASH_LIFE ? Math.sin((Math.PI * flashAge) / FLASH_LIFE) : 0, burn = waveAge < WAVE_LIFE ? wave * (1 + Math.sin(Math.PI * Math.min(1, wave * 2))) * 0.4 : 0;
    plot(live, ctx, faces[k], faces[k + 1], faces[k + 2], 0.85, GOLD, 1, clamp(flame(ctx, id) + 0.7 * flash + burn, 0, 1));
  }
  if (ctx.still) return;
  const c = Math.floor(t * 1.3) % P, r = patchRow - 1, step = Math.floor(t * 3) % 2;
  CAT.forEach((row, j) => { for (let q = 0; q < row.length; q++) if (row[q] !== ' ' && !(j === 2 && (q + step) % 2 === 0 && row[q] === '|' && q > 5)) plot(live, ctx, c + q, r - 2 + j, row[q], 0.9, PURPLE, 0.6); });
  plot(live, ctx, c + 1, r - 1, '•', 0.9, GREEN, 1, 0.5);
}

function bats(ctx, x, y, n, speed) {
  for (let i = 0; i < n; i++) { const k = ++seq, a = cellRand(k, 1) * 6.283; ctx.emit({ x, y, vx: Math.cos(a) * speed * (0.5 + cellRand(k, 2)), vy: -Math.abs(Math.sin(a)) * speed * 0.6 - 10, ph: cellRand(k, 3) * 6.28, age: 0, span: 5 + 3 * cellRand(k, 4), bat: true }); }
}

/**
 * The scene of Halloween.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'halloween',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'far', depth: 0.12, period: PERIOD.far, paint: paintFar, live: liveFar },
    { id: 'hill', depth: 0.34, period: PERIOD.hill, paint: paintHill, live: liveHill },
    { id: 'graves', depth: 0.6, period: PERIOD.graves, paint: paintGraves, live: liveGraves },
    { id: 'trees', depth: 0.82, period: PERIOD.trees, paint: paintTrees, live: liveTrees },
    { id: 'patch', depth: 1, period: PERIOD.patch, paint: paintPatch, live: livePatch },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type' && patchStrip && lanterns.length) {
      const x = Number.isFinite(d.x) ? d.x : ctx.width / 2;
      let best = 0;
      for (let k = 2; k < lanterns.length; k += 2) if (Math.abs(patchStrip.x(lanterns[k]) - x) < Math.abs(patchStrip.x(lanterns[best]) - x)) best = k;
      flashAt = best >> 1; flashAge = 0;
      bats(ctx, patchStrip.x(lanterns[best]), yOf(ctx, lanterns[best + 1]), 2, 60);
    } else if (kind === 'word') fogAge = 0;
    else if (kind === 'check' || kind === 'reveal') gutterAge = 0;
    else if (kind === 'solve') {
      waveAge = 0; burstAt = 0;
      for (let k = 0; k < 6; k++) bats(ctx, ctx.width * (0.08 + 0.168 * k), yOf(ctx, baseRow(ctx, 0.34) - 6), 7, 110);
      for (let i = 0; i < 60; i++) { const k = ++seq; ctx.emit({ x: ctx.width * cellRand(k, 5), y: yOf(ctx, ctx.bottom + 8 + Math.round(40 * cellRand(k, 6))), vy: -(20 + 26 * cellRand(k, 7)), ph: cellRand(k, 8) * 6.28, age: 0, span: 3.4, hue: HUES[k & 3] }); }
    }
  },

  busy: () => flashAge < FLASH_LIFE || fogAge < FOG_LIFE || gutterAge < GUTTER_LIFE || waveAge < WAVE_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt;
    flashAge += dt; fogAge += dt; gutterAge += dt; waveAge += dt; eventAge += dt;
    if (waveAge < WAVE_LIFE && waveAge >= burstAt) { // a wisp bursts somewhere in the sky
      burstAt = waveAge + 0.2;
      const k = ++seq, x = ctx.width * (0.06 + 0.88 * cellRand(k, 1)), y = yOf(ctx, ctx.top + 3 + Math.round(12 * cellRand(k, 2)));
      for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283, v = 30 + 22 * cellRand(k + i, 3); ctx.emit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, age: 0, span: 1.6, hue: HUES[(i + k) & 3], spark: true }); }
    }
    if (!ctx.still && eventAge > EVENT_SPAN && ctx.time >= eventAt) { eventAge = 0; events++; eventAt = ctx.time + EVENT_EVERY * (0.8 + 0.5 * cellRand(events, 9)); }
  },

  particles: {
    max: MAX_BATS,
    rate: 0.5,
    // a bat that crosses the page from one side
    spawn(ctx) {
      const n = ++spawned, left = n % 2 === 0, first = n <= MAX_BATS / 2;
      return { x: first ? cellRand(n, 5) * ctx.width : left ? -10 : ctx.width + 10, y: ctx.height * (0.03 + 0.6 * cellRand(n, 1) ** 2), vx: (left ? 1 : -1) * (26 + 22 * cellRand(n, 2)), vy: 0, ph: cellRand(n, 3) * 6.28, age: 0, span: 80, bat: true };
    },
    step(p, dt, ctx) {
      p.age += dt;
      if (p.spark) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 22 * dt; return p.age < p.span; }
      if (!p.bat) { p.y += p.vy * dt; p.x += Math.sin(p.age * 1.6 + p.ph) * 14 * dt; return p.age < p.span && p.y > -10; }
      p.x += p.vx * dt; p.y += (p.vy + Math.sin(p.age * 2.2 + p.ph) * 16) * dt; p.vy *= 1 - 0.6 * dt;
      return p.age < p.span && p.x > -20 && p.x < ctx.width + 20 && p.y > -20;
    },
    sprite(p, ctx) {
      if (p.spark) return [p.age < 0.9 ? '●' : '·', 0.75 * (1 - p.age / p.span), 0.9, ctx.dark ? 0.5 : 0.3, p.hue];
      if (!p.bat) return [p.age % 0.8 < 0.4 ? 'O' : '○', 0.85 * (1 - p.age / p.span), 0.85, ctx.dark ? 0.5 : 0.3, p.hue];
      return [Math.sin(p.age * 9 + p.ph) > 0 ? '^' : '-', 0.85, 0.9, ctx.dark ? 0.15 : 0.3, PURPLE];
    },
  },
};
