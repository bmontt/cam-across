// ── thanksgiving ── harvest country under a low gold sun, seen from the pumpkin patch, in six layers ──
// One farm valley in late autumn from the sun down to the pumpkins. The sky thickens toward the horizon
// in rust and ochre, with long clouds and a low gold sun. Far back roll hills under woods in all four
// accents. In front of them lie the farms: red barns with a gambrel roof and a lit loft, silos,
// farmhouses with lit windows and a thread of smoke, rail fences and round trees in rust, ochre and red.
// Nearer run the fields: ploughed furrows with corn shocks, round bales, haystacks, a scarecrow, rows of
// pumpkins, and a tractor that pulls a hay wagon along. Then the old trees: maples in full colour that
// rise a third of the page, great shocks and bales, a cart of pumpkins, and a wind pump on a lattice
// tower whose wheel turns. Along the bottom lies the patch: a split-rail fence, pumpkins and gourds of
// three sizes, sheaves, leaf litter, and turkeys that strut. Every layer drifts sideways at its own
// speed, the far ones slowest, and wraps. Leaves in all four accents fall and tumble down the page. A
// typed letter shakes a few leaves down from its column, a finished entry sends a breeze through the
// falling leaves and spins the wind pumps, Check and Reveal make the sun glint, and a solve sends a
// whirlwind of leaves over the whole page while the sun throws long rays across the sky; afterwards the
// sun stays brighter and every window is lit. Every minute or so a V of geese crosses the sky. Reduced
// motion shows the lit valley without drift.
import { cellRand } from '../ascii.js';
import { clamp, plot, yOf, colAt, baseRow, unit, ridge, ground, scatter, celestial, haze, sprite, treeline, wrapNoise } from './kit.js';

const RUST = 0.2, OCHRE = 0.5, OLIVE = 0.7, RED = 0.9; // the accents of the day
const HUES = [RUST, OCHRE, OLIVE, RED];
const BREEZE_LIFE = 1.5, GLINT_LIFE = 1.2, GUST_LIFE = 2.8, GEESE_EVERY = 55, GEESE_SPAN = 34; // seconds
const MAX_LEAVES = 110;
const PERIOD = { far: 520, farms: 480, fields: 440, trees: 420, patch: 380 }; // the least width of each strip in cells
const SHOCK = ['  \\|/  ', '  )|(  ', ' //|\\\\ ', '///|\\\\\\'];
const GREAT_SHOCK = ['   \\\\|//   ', '    \\|/    ', '    =+=    ', '   //|\\\\   ', '  ///|\\\\\\  ', ' ////|\\\\\\\\ ', '/////|\\\\\\\\\\'];
const BALE = [' .--. ', '(@@@@)', '(@@@@)'];
const GREAT_BALE = ['  .------.  ', ' /@@@@@@@@\\ ', '(@@@(@)@@@@)', '(@@@@@@@@@@)', ' \\@@@@@@@@/ '];
const STACK = ['   .^.   ', '  /▒▒▒\\  ', ' /▒▒▒▒▒\\ ', '/▒▒▒▒▒▒▒\\'];
const SCARECROW = ['  _^_  ', '  (o)  ', '\\--+--/', '   |   ', '  /|\\  ', '   |   '];
const CART = ['   ,| ,|  ,|      ', '  (▒)(▒▒)(▒)      ', '\\============/---+', '  (O)      (O)    '];
const PUMPKINS = [
  [' ,| ', '(▒▒)'],
  ['   ,|   ', ' .----. ', '(▒|▒▒|▒)', '(▒|▒▒|▒)', ' \'----\' '],
  ['      |,      ', '   .-------.  ', '  /▒|▒▒|▒▒|▒\\ ', ' (▒▒|▒▒|▒▒|▒▒)', ' (▒▒|▒▒|▒▒|▒▒)', '  \\▒|▒▒|▒▒|▒/ ', '   \'-------\'  '],
  ['  _ ', ' (▒)', '(▒▒)', '(▒▒)'],
];
const SHEAF = [' \\\\|// ', '  \\|/  ', '  =+=  ', '  /|\\  ', ' //|\\\\ '];
const TURKEY = ['  (((@)))    ', ' ((@@@@@)) o ', '  ((▒▒▒▒))/▼ ', '   (▒▒▒▒)/   '];
const TRACTOR = ['                    __    ', '  @@@@@@@@@@       |■ |__ ', ' [@@@@@@@@@@]      |  |▒▒|', ' [==========]-----(O)==(o)', '   o      o               '];

let seq = 0, spawned = 0, breezeAge = 9, glintAge = 9, gustAge = 9, geeseAt = 22, geeseAge = 99, flocks = 0;
let panes = [], smokes = [], pumps = [], sun = [0, 0, 1], skyStrip = null, fieldRow = 0, patchRow = 0;

// a round tree in autumn colour: a crown of leaf clusters around one accent over a trunk
function tree(strip, ctx, c, base, h, hue, seed, ink) {
  const crown = Math.round(h * 0.7), half = Math.max(1, Math.round(h * 0.5)), top = base - h, trunk = h > 26 ? 2 : h > 12 ? 1 : 0;
  for (let r = top + crown - 2; r <= base; r++) {
    if (trunk) strip.fill(c - trunk, r, c + trunk, r, 0.3, OCHRE);
    for (let q = c - trunk; q <= c + trunk; q++) plot(strip, ctx, q, r, !trunk || q === c - trunk || q === c + trunk ? '|' : '▒', ink, OCHRE, 0.7);
  }
  for (let k = 0; k < crown; k++) {
    const y = ((k + 0.5) / crown) * 2 - 1, r = top + k, wide = Math.round(half * Math.sqrt(1 - y * y) * (0.8 + 0.32 * cellRand(seed * 31 + (k >> 1), 91)));
    if (wide < 1) { plot(strip, ctx, c, r, '^', ink, hue, 0.85); continue; }
    strip.fill(c - wide, r, c + wide, r, 0.28, hue);
    for (let q = c - wide; q <= c + wide; q++) {
      const lump = cellRand((q >> 2) * 57 + (r >> 1) * 13 + seed, 92);
      if (q === c - wide || q === c + wide) plot(strip, ctx, q, r, q < c ? '(' : ')', ink, hue, 0.85);
      else if (cellRand(q * 53 + r, 93 + seed) < 0.72) plot(strip, ctx, q, r, lump < 0.3 ? '▒' : lump < 0.6 ? '░' : lump < 0.8 ? '%' : '@', ink * 0.9, lump > 0.8 ? HUES[(seed + (q >> 2)) & 3] : hue, 0.85);
    }
  }
}

// a barn: red boards, a gambrel roof, a cross-braced door and a lit loft window
function barn(strip, ctx, c, base, w, h) {
  const top = base - h, c1 = c + w - 1, mid = c + (w >> 1), rh = Math.max(4, Math.round(w * 0.34));
  strip.fill(c, top, c1, base, 0.28, RED);
  for (let r = top; r <= base; r++) for (let q = c; q <= c1; q++) plot(strip, ctx, q, r, q === c || q === c1 ? '|' : (q - c) % 2 ? '╎' : '▒', q === c || q === c1 ? 0.7 : 0.5, RED, 0.85);
  for (let k = 0; k < rh; k++) {
    const inset = k < rh / 2 ? Math.round(k * 0.5) : Math.round(rh * 0.25 + (k - rh / 2) * (w / rh) * 0.8), r = top - 1 - k, a = c - 1 + inset, b = c1 + 1 - inset;
    if (a >= b) break;
    strip.fill(a, r, b, r, 0.28, RUST);
    for (let q = a + 1; q < b; q++) plot(strip, ctx, q, r, (q + k) % 2 ? '▒' : '=', 0.55, RUST, 0.8);
    plot(strip, ctx, a, r, '/', 0.7, OCHRE, 0.85); plot(strip, ctx, b, r, '\\', 0.7, OCHRE, 0.85);
  }
  for (let r = base - Math.min(4, h - 2); r <= base; r++) for (let q = mid - 2; q <= mid + 2; q++) plot(strip, ctx, q, r, q === mid - 2 ? '[' : q === mid + 2 ? ']' : (q + r) % 2 ? '\\' : '/', 0.7, OCHRE, 0.85);
  panes.push(strip.wrap(mid), top + 1);
  plot(strip, ctx, mid, top + 1, '■', 0.8, OCHRE, 0.95, ctx.dark ? 0.3 : 0.2);
}

// a silo with hoops and a dome
function silo(strip, ctx, c, base, h) {
  for (let r = base - h; r <= base; r++) {
    strip.fill(c, r, c + 4, r, 0.28, OCHRE);
    for (let q = c; q <= c + 4; q++) plot(strip, ctx, q, r, q === c || q === c + 4 ? '|' : (base - r) % 3 ? '▒' : '=', 0.65, OCHRE, 0.8);
  }
  sprite(strip, ctx, c, base - h - 2, ['  ^  ', '(▒▒▒)'], { ink: 0.65, hue: RUST, tint: 0.85, solid: 0.28 });
}

// a farmhouse: clapboard, a pitched roof, a chimney for the smoke and windows for the live layer
function house(strip, ctx, c, base, w, h) {
  const top = base - h, c1 = c + w - 1, mid = c + (w >> 1), rh = Math.round(w / 2.6);
  strip.fill(c, top, c1, base, 0.26, OCHRE);
  for (let r = top; r <= base; r++) { plot(strip, ctx, c, r, '|', 0.65, OCHRE, 0.85); plot(strip, ctx, c1, r, '|', 0.65, OCHRE, 0.85); if ((base - r) % 2) for (let q = c + 1; q < c1; q += 2) plot(strip, ctx, q, r, '-', 0.4, OCHRE, 0.6); }
  for (let k = 0; k < rh; k++) {
    const half = Math.round(((w + 1) / 2) * (1 - k / rh)), r = top - 1 - k;
    strip.fill(mid - half, r, mid + half, r, 0.28, RUST);
    for (let q = mid - half + 1; q < mid + half; q++) plot(strip, ctx, q, r, '▒', 0.55, RUST, 0.8);
    plot(strip, ctx, mid - half, r, '/', 0.7, RUST, 0.85); plot(strip, ctx, mid + half, r, '\\', 0.7, RUST, 0.85);
  }
  for (let k = 0; k < rh + 1; k++) plot(strip, ctx, c1 - 2, top - 1 - k, k === rh ? '=' : '█', 0.65, RED, 0.85);
  smokes.push(strip.wrap(c1 - 2), top - 2 - rh);
  for (let r = top + 2; r < base; r += 3) for (let q = c + 2; q < c1 - 1; q += 3) { panes.push(strip.wrap(q), r); plot(strip, ctx, q, r, '■', 0.8, OCHRE, 0.95, ctx.dark ? 0.28 : 0.2); }
  plot(strip, ctx, mid, base, '▓', 0.6, RED, 0.8); plot(strip, ctx, mid, base - 1, '▓', 0.6, RED, 0.8);
}

// a rail fence along a crest: posts and two rails that sag between them
function fence(strip, ctx, crest, c0, c1, o) {
  for (let c = c0; c <= c1; c++) {
    const b = crest[strip.wrap(c)] + (o.drop ?? 0), post = (c - c0) % o.pitch === 0;
    for (let k = 1; k <= o.tall; k++) if (post || k === o.tall - 1 || k === 1 + (o.tall > 3 ? 1 : 0)) plot(strip, ctx, c, b - k, post ? (o.tall > 3 && k === o.tall ? 'X' : '|') : (c - c0) % o.pitch === o.pitch >> 1 ? '-' : '=', o.ink, OCHRE, 0.85);
  }
}

function paintSky(strip, ctx) {
  const P = strip.period, horizon = baseRow(ctx, 0.12) + 4, u = unit(ctx);
  skyStrip = strip;
  for (let r = ctx.top; r < horizon; r++) {
    const e = (r - ctx.top) / (horizon - ctx.top);
    for (let c = 0; c < P; c++) if (cellRand(r * P + c, 3) < 0.05 + 0.32 * e * e) { const i = r * P + c; strip.amp[i] = 0.06 + 0.12 * e; strip.hue[i] = e > 0.45 ? OCHRE : RUST; strip.tint[i] = 0.6; }
  }
  haze(strip, ctx, { r0: ctx.top + 1, r1: ctx.top + 6, density: 0.32, seed: 8, ink: 0.42, hue: RED, tint: 0.65, run: [10, 32] });
  haze(strip, ctx, { r0: ctx.top + 7, r1: Math.max(ctx.top + 9, horizon - 4), density: 0.36, seed: 9, ink: 0.42, hue: RUST, tint: 0.65, run: [8, 28] });
  sun = [Math.round(ctx.cols * 0.66), Math.max(ctx.top + 5, horizon - Math.round(16 * u)), Math.max(3, Math.round(5.5 * u))];
  celestial(strip, ctx, { c: sun[0], r: sun[1], radius: sun[2], hue: OCHRE, hot: ctx.dark ? 0.4 : 0.45, halo: 8 });
}

function paintFar(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.12);
  const hill = ridge(strip, ctx, { base: base + 3, height: 9 * u, size: 50, seed: 11, ink: 0.42, hue: OLIVE, tint: 0.6, solid: 0.16, fade: 30, texture: 0.4, glyphs: ':.·\'' });
  HUES.forEach((hue, k) => treeline(strip, ctx, { base: hill, seed: 13 + k * 4, spacing: [9, 30], height: [Math.round(2 * u) + 2, Math.round(5 * u) + 2], kind: 'round', ink: 0.45, hue, tint: 0.7, solid: 0.17 }));
}

function paintFarms(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.34), room = base - ctx.top - 2;
  panes = []; smokes = [];
  const crest = ridge(strip, ctx, { base: base + 3, height: 8 * u, size: 70, seed: 21, ink: 0.5, hue: OCHRE, tint: 0.6, solid: 0.2, fade: 34, texture: 0.55, floor: 0.45, glyphs: '.,\'":' });
  for (let c = 0; c < strip.period; c++) for (let k = 3; k < 30; k += 3) if (cellRand(c >> 3, 22 + k) < 0.5 && (c + k) % 2) plot(strip, ctx, c, crest[c] + k + ((c >> 3) & 1), '-', 0.4, k % 2 ? RUST : OLIVE, 0.7);
  scatter(strip, 23, 8, 22, (c, n, rnd) => tree(strip, ctx, c, crest[c] + 1, Math.round((6 + 9 * rnd) * u) + 3, [OLIVE, OCHRE, RUST, OCHRE, RED][n % 5], n + 100, 0.55));
  scatter(strip, 25, 84, 140, (c, n, rnd) => {
    const s = Math.min(1, room / (30 * u)) * u, w = Math.round((14 + 8 * rnd) * s) + 6, h = Math.round((6 + 4 * rnd) * s) + 3;
    let b = 0;
    for (let q = c - 8; q <= c + w + 22; q++) b = Math.max(b, crest[strip.wrap(q)]);
    strip.fill(c - 8, b + 1, c + w + 22, b + 1, 0.2, OCHRE);
    if (n % 3 !== 2) { silo(strip, ctx, c - 7, b, h + Math.round((6 + 5 * cellRand(n, 26)) * s) + 2); barn(strip, ctx, c, b, w, h); }
    if (n % 3 !== 0) house(strip, ctx, c + (n % 3 === 2 ? 0 : w + 5), b, Math.round(11 * s) + 4, Math.round(5 * s) + 3);
    fence(strip, ctx, crest, c - 18, c + w + 30, { pitch: 5, tall: 3, ink: 0.5, drop: 4 });
  });
}

function paintFields(strip, ctx) {
  const u = unit(ctx), P = strip.period;
  fieldRow = baseRow(ctx, 0.6);
  const crest = ground(strip, ctx, { row: fieldRow, bumps: 4, size: 46, seed: 31, ink: 0.55, hue: OCHRE, tint: 0.65, solid: 0.22, fade: 34, texture: 0.3, floor: 0.6, glyphs: '.,\'' });
  for (let c = 0; c < P; c++) {
    const kind = wrapNoise(c, P, 33, 70);
    for (let k = 2; k < 34 * u; k += 2) {
      if (kind < 0.5) plot(strip, ctx, c, crest[c] + k + Math.round(Math.sin(c * 0.11 + k) * 0.6), (c + k) % 5 ? '~' : '-', 0.5, k % 4 ? RUST : RED, 0.75);
      else if ((c + k) % 3 === 0) plot(strip, ctx, c, crest[c] + k, '"', 0.5, k % 4 ? OCHRE : OLIVE, 0.75);
    }
  }
  scatter(strip, 35, 7, 17, (c, n, rnd) => {
    const r = crest[c] + 2 + Math.round(22 * u * rnd * rnd), pick = n % 8;
    if (pick === 7) { sprite(strip, ctx, c, r - 5, SCARECROW, { ink: 0.65, hue: RED, tint: 0.85, solid: 0.26 }); return; }
    if (pick === 5) { for (let q = 0; q < 12; q += 3) { plot(strip, ctx, c + q, r, 'O', 0.7, RUST, 0.9, 0.1); plot(strip, ctx, c + q + 1, r, ',', 0.55, OLIVE, 0.8); } return; }
    const art = pick < 3 ? SHOCK : pick < 5 ? BALE : STACK;
    sprite(strip, ctx, c, r - art.length + 1, art, { ink: 0.65, hue: OCHRE, tint: 0.85, solid: 0.26 });
  });
  scatter(strip, 37, 50, 96, (c, n, rnd) => {
    for (let k = 0; k < 3 + (n % 3); k++) {
      const q = c + k * Math.round(9 * u + 4), b = crest[strip.wrap(q)] + 1, h = Math.round((9 + 5 * rnd) * u) + 3;
      tree(strip, ctx, q, b, h, k % 2 ? OLIVE : RUST, n * 9 + k, 0.6);
      for (let j = 0; j < 4; j++) plot(strip, ctx, q - 2 + Math.round(cellRand(q + j, 38) * 4), b - h + 2 + Math.round(cellRand(q + j, 39) * h * 0.4), '●', 0.8, RED, 0.95, 0.15);
    }
  });
}

function paintTrees(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.82);
  pumps = [];
  const crest = ground(strip, ctx, { row: base, bumps: 3, size: 40, seed: 41, ink: 0.55, hue: OLIVE, tint: 0.65, solid: 0.26, fade: 26, texture: 0.6, floor: 0.5, glyphs: '.,·:;\'"' });
  scatter(strip, 43, 36, 70, (c, n, rnd) => tree(strip, ctx, c, crest[c] + 1, Math.round((24 + 22 * rnd) * u) + 3, [OCHRE, RUST, OLIVE, RED, OCHRE, OLIVE][n % 6], n * 5 + 2, 0.7));
  scatter(strip, 45, 96, 170, (c, n, rnd) => {
    const h = Math.round((40 + 10 * rnd) * u), b = crest[c] + 2, R = Math.max(3, Math.round(6 * u));
    for (let k = 0; k <= h; k++) {
      const half = Math.round(5 * (1 - k / (h + 3))) + 1, r = b - k;
      plot(strip, ctx, c - half, r, '/', 0.75, OCHRE, 0.9); plot(strip, ctx, c + half, r, '\\', 0.75, OCHRE, 0.9);
      if (k % 5 === 0) for (let q = c - half + 1; q < c + half; q++) plot(strip, ctx, q, r, '=', 0.6, OCHRE, 0.85);
      else if (k % 5 === 2 && half > 1) plot(strip, ctx, c, r, 'X', 0.5, OCHRE, 0.8);
    }
    for (let q = 2; q <= R + 2; q++) plot(strip, ctx, c - q, b - h - 1, q > R ? '<' : '=', 0.7, RED, 0.9);
    pumps.push(strip.wrap(c), b - h - 1, R, n);
  });
  scatter(strip, 47, 14, 30, (c, n, rnd) => {
    const r = crest[c] + 4 + Math.round(16 * u * rnd), art = [GREAT_SHOCK, GREAT_BALE, CART, GREAT_SHOCK, GREAT_BALE][n % 5];
    if (strip.glyph[(r - 2) * strip.period + c]) return;
    sprite(strip, ctx, c, r - art.length + 1, art, { ink: 0.7, hue: art === CART ? RUST : OCHRE, tint: 0.9, solid: 0.3 });
  });
  fence(strip, ctx, crest, 0, strip.period - 1, { pitch: 8, tall: 4, ink: 0.6, drop: Math.round(22 * u) });
}

function paintPatch(strip, ctx) {
  const u = unit(ctx), P = strip.period, low = u < 0.6 ? 5 : 0; // a phone shows only the rows under the ground line
  patchRow = ctx.ground;
  const crest = ground(strip, ctx, { row: patchRow, bumps: 1.3, size: 22, seed: 61, ink: 0.6, hue: OLIVE, tint: 0.65, solid: 0.3, fade: 12, texture: 0.8, floor: 0.6, glyphs: '.,·:;"\'' });
  for (let c = 0; c < P; c++) {
    const b = crest[c], post = c % 10 === 0;
    for (let k = 1; k <= 5; k++) if (post || k === 2 || k === 4) plot(strip, ctx, c, b - k + (post ? 0 : Math.round(((c % 10) - 5) / 9)), post ? (k === 5 ? 'X' : '|') : '=', 0.7, OCHRE, 0.9);
    for (let k = 1; k < 9; k++) if (cellRand(c * 11 + k, 63) < 0.16) plot(strip, ctx, c, b + k, '*%",'[(c + k) & 3], 0.65, HUES[(c * 7 + k) & 3], 0.9);
  }
  scatter(strip, 65, 8, 19, (c, n, rnd) => {
    const pick = n % 9, r = patchRow + 2 + Math.round(4 * rnd) + low;
    if (pick === 4) { sprite(strip, ctx, c, r - SHEAF.length + 1, SHEAF, { ink: 0.7, hue: OCHRE, tint: 0.9, solid: 0.26 }); return; }
    const art = PUMPKINS[pick === 7 ? 2 : pick === 2 || pick === 5 ? 3 : pick % 2], hue = art === PUMPKINS[3] ? (n % 2 ? OLIVE : OCHRE) : n % 4 === 3 ? RED : RUST, top = r - art.length + 1;
    sprite(strip, ctx, c, top, art, { ink: 0.75, hue, tint: 0.92, solid: 0.32 });
    art.forEach((row, k) => { for (let j = 0; j < row.length; j++) if (k < 2 && (row[j] === '|' || row[j] === ',' || row[j] === '_')) strip.hue[(top + k) * P + strip.wrap(c + j)] = OLIVE; });
    for (let q = 1; q < 6; q++) plot(strip, ctx, c + art[1].length + q, r + (q % 3 === 0 ? -1 : 0), q % 3 === 2 ? '@' : '~', 0.6, OLIVE, 0.85);
  });
}

// how far the sun glints now: for Check and Reveal, for a solve, and a little for good once the puzzle is solved
const glintOf = (ctx) => Math.max(glintAge < GLINT_LIFE ? Math.sin((Math.PI * glintAge) / GLINT_LIFE) : 0, gustAge < GUST_LIFE ? Math.sin((Math.PI * gustAge) / GUST_LIFE) : 0, 0.3 * ctx.solved);

// the sun: a brighter disc while it glints; the V of geese
function liveSky(live, ctx) {
  const glint = glintOf(ctx);
  if (glint > 0.02) {
    for (let r = -sun[2]; r <= sun[2]; r++) for (let c = -2 * sun[2]; c <= 2 * sun[2]; c++) if (Math.hypot(c / 1.6, r) <= sun[2]) plot(live, ctx, sun[0] + c, sun[1] + r, '●', 0.7, OCHRE, 0.95, (ctx.dark ? 0.4 : 0.45) + 0.5 * glint);
  }
  if (ctx.still || geeseAge >= GEESE_SPAN) return;
  const head = Math.round(-20 + (geeseAge / GEESE_SPAN) * (live.period * 0.8)), row = ctx.top + 4 + (flocks % 3) * 2, flap = Math.floor(ctx.time * 3);
  for (let k = 0; k < 7; k++) for (const side of [-1, 1]) {
    if (!k && side > 0) continue;
    plot(live, ctx, head - k * 3, row + side * k, (flap + k) % 2 ? '^' : '-', 0.8, RUST, 0.9);
    plot(live, ctx, head - k * 3 + 1, row + side * k, '>', 0.7, RED, 0.9);
  }
}

// the windows of the farms come on as a few minutes pass (all of them once solved), and smoke rises from the chimneys
function liveFarms(live, ctx) {
  const t = ctx.time;
  for (let k = 0; k < panes.length; k += 2) if (ctx.solved < 0.5 && Math.sin(t * 0.05 + cellRand(panes[k] * 97 + panes[k + 1], 61) * 6.28) < -0.25) plot(live, ctx, panes[k], panes[k + 1], '░', 0.45, OCHRE, 0.5);
  if (ctx.still) return;
  for (let k = 0; k < smokes.length; k += 2) for (let j = 0; j < 7; j++) {
    const rise = (t * 0.8 + j * 1.3 + k) % 9;
    plot(live, ctx, smokes[k] + Math.round(rise * 0.5 + Math.sin(rise + k)), smokes[k + 1] - Math.round(rise), rise < 4 ? 'o' : '·', 0.5 * (1 - rise / 9), OCHRE, 0.2);
  }
}

// the tractor that pulls a hay wagon along the field
function liveFields(live, ctx) {
  if (ctx.still) return;
  const c = Math.floor(ctx.time * 0.7) % live.period, r = fieldRow + 2 + Math.round(8 * unit(ctx));
  TRACTOR.forEach((row, j) => { for (let q = 0; q < row.length; q++) if (row[q] !== ' ') plot(live, ctx, c + q, r - TRACTOR.length + 1 + j, row[q], 0.8, row[q] === '@' ? OCHRE : q > 18 ? RED : RUST, 0.92, row[q] === '■' ? 0.3 : 0); });
}

// the wheels of the wind pumps turn, faster in a breeze
function liveTrees(live, ctx) {
  const push = breezeAge < BREEZE_LIFE || gustAge < GUST_LIFE ? 3 : 0;
  for (let k = 0; k < pumps.length; k += 4) {
    const c = pumps[k], r = pumps[k + 1], R = pumps[k + 2], turn = ctx.still ? 0.3 : ctx.time * (0.5 + push) + pumps[k + 3];
    for (let b = 0; b < 8; b++) {
      const a = turn + (b / 8) * 6.283;
      for (let q = 1; q <= R; q++) plot(live, ctx, c + Math.round(Math.cos(a) * q * 1.6), r + Math.round(Math.sin(a) * q), q === R ? '*' : Math.abs(Math.cos(a)) > 0.92 ? '-' : Math.abs(Math.sin(a)) > 0.92 ? '|' : Math.cos(a) * Math.sin(a) > 0 ? '\\' : '/', 0.75, b % 2 ? OCHRE : RUST, 0.9);
    }
    plot(live, ctx, c, r, '●', 0.85, RED, 1, 0.3);
  }
}

// two turkeys that strut along the patch
function livePatch(live, ctx) {
  if (ctx.still) return;
  for (let w = 0; w < 2; w++) {
    const c = Math.floor(live.period * 0.5 * w + ctx.time * (0.9 + 0.3 * w)) % live.period, r = patchRow - 1 + w * 2, step = Math.floor(ctx.time * 2.5 + w) % 2;
    TURKEY.forEach((row, j) => { for (let q = 0; q < row.length; q++) if (row[q] !== ' ') plot(live, ctx, c + q, r - 4 + j, row[q], 0.85, row[q] === '▼' || row[q] === 'o' ? RED : row[q] === '@' ? (q % 2 ? RED : OCHRE) : RUST, 0.92, row[q] === 'o' ? 0.2 : 0); });
    plot(live, ctx, c + 4 + step, r, '|', 0.8, OCHRE, 0.9); plot(live, ctx, c + 7 - step, r, '|', 0.8, OCHRE, 0.9);
  }
}

function leaf(ctx, x, y, vx, vy, swirl) {
  const k = ++seq;
  ctx.emit({ x, y, vx, vy, ph: cellRand(k, 3) * 6.28, age: 0, span: swirl ? 5 + 2 * cellRand(k, 4) : 60, hue: HUES[k & 3], kind: k % 4, swirl });
}

/**
 * The scene of Thanksgiving.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'thanksgiving',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'far', depth: 0.12, period: PERIOD.far, paint: paintFar },
    { id: 'farms', depth: 0.34, period: PERIOD.farms, paint: paintFarms, live: liveFarms },
    { id: 'fields', depth: 0.6, period: PERIOD.fields, paint: paintFields, live: liveFields },
    { id: 'trees', depth: 0.82, period: PERIOD.trees, paint: paintTrees, live: liveTrees },
    { id: 'patch', depth: 1, period: PERIOD.patch, paint: paintPatch, live: livePatch },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') { const x = Number.isFinite(d.x) ? d.x : ctx.width / 2; for (let i = 0; i < 4; i++) leaf(ctx, x + (cellRand(seq + i, 1) - 0.5) * ctx.cell * 6, yOf(ctx, ctx.bottom + 2 + i * 2), 0, 26 + 10 * i, false); }
    else if (kind === 'word') breezeAge = 0;
    else if (kind === 'check' || kind === 'reveal') glintAge = 0;
    else if (kind === 'solve') {
      gustAge = 0;
      for (let i = 0; i < 190; i++) { // most of the whirl in the sky, the rest down the margins
        const k = seq + 1, high = i % 5 < 3, side = cellRand(k, 5) < 0.5 ? 0.17 * cellRand(k, 6) : 1 - 0.17 * cellRand(k, 6), turn = cellRand(k, 8) < 0.5 ? -1 : 1;
        leaf(ctx, ctx.width * (high ? cellRand(k, 7) : side), high ? ctx.band * 2.6 * cellRand(k, 9) : ctx.height * cellRand(k, 9), turn * (70 + 110 * cellRand(k, 10)), -30 + 50 * cellRand(k, 11), true);
      }
    }
  },

  busy: () => breezeAge < BREEZE_LIFE || glintAge < GLINT_LIFE || gustAge < GUST_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt;
    breezeAge += dt; glintAge += dt; gustAge += dt; geeseAge += dt;
    const glint = glintOf(ctx);
    if (glint > 0.02 && skyStrip) { // the rays of the sun, over every layer
      const c0 = colAt(ctx, skyStrip.x(sun[0]));
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * 6.283 + (ctx.still ? 0 : ctx.time * 0.05), len = sun[2] + 3 + Math.round((a % 2 ? 60 : 28) * glint);
        for (let q = sun[2] + 2; q < len; q += 2) plot(layer, ctx, c0 + Math.round(Math.cos(ang) * q * 1.6), sun[1] + Math.round(Math.sin(ang) * q), a % 2 ? '·' : '+', 0.7 * glint * (1 - q / len), OCHRE, 0.95, 0.5 * glint * (1 - q / len));
      }
    }
    if (!ctx.still && geeseAge > GEESE_SPAN && ctx.time >= geeseAt) { geeseAge = 0; geeseAt = ctx.time + GEESE_EVERY * (0.8 + 0.5 * cellRand(++flocks, 9)); }
  },

  particles: {
    max: MAX_LEAVES,
    rate: 5,
    // a leaf that falls and tumbles down the page
    spawn(ctx) {
      const n = ++spawned, first = n <= MAX_LEAVES;
      return { x: cellRand(n, 1) * ctx.width, y: first ? cellRand(n, 2) * ctx.height : -6, vx: 4 + 6 * cellRand(n, 5), vy: 12 + 12 * cellRand(n, 3), ph: cellRand(n, 4) * 6.28, age: 0, span: 60, hue: HUES[n & 3], kind: n % 4, swirl: false };
    },
    step(p, dt, ctx) {
      p.age += dt;
      const breeze = breezeAge < BREEZE_LIFE ? Math.sin((Math.PI * breezeAge) / BREEZE_LIFE) : 0;
      if (p.swirl) { p.vx += Math.cos(p.age * 2.4 + p.ph) * 120 * dt; p.vy += (Math.sin(p.age * 2.4 + p.ph) * 90 + 10) * dt; }
      p.x += (p.vx + 120 * breeze + Math.sin(p.age * 1.4 + p.ph) * 14) * dt; p.y += (p.vy - 14 * breeze) * dt;
      return p.age < p.span && p.y < ctx.height + 8 && p.x < ctx.width + 40 && p.x > -40;
    },
    sprite: (p, ctx) => [(p.swirl ? '◆●*%' : '*%",')[(p.kind + Math.floor(p.age * 1.5 + p.ph)) & 3], p.swirl ? 0.85 * clamp((p.span - p.age) / 1.5, 0, 1) : 0.6, 0.95, p.swirl ? (ctx.dark ? 0.4 : 0.25) : 0, p.hue],
  },
};
