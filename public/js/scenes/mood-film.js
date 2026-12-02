// ── mood-film ── a studio town on the night of a premiere, seen from the side in six layers ─────────
// One place from the stars down to the rope line. The sky holds stars, a pale moon and thin cloud; now and
// then an airship crosses it. Far back stand the hills with small houses, a sign of pale panels on stilts on
// the highest hill and a transmitter mast. In front of them lies the studio lot: offices whose windows light
// and go dark, barrel-roofed sound stages with a number and a row of eave lamps, and water towers on braced
// legs. Nearer runs the boulevard: shop fronts, palms, lamp posts, a movie palace with a stepped crown, a
// blade sign and a marquee whose bulbs chase, and a drive-in screen on a lattice that plays a countdown
// leader, a ring with a sweeping hand and a large digit, over a row of parked cars; a long car drives along
// the street and two searchlights sweep from the palace roof. Then the set: a camera crane, a studio lamp on
// a tall stand, a billboard, a propped false front and tall palms rise a third of the page between chairs,
// cases and cameras. At the front, the carpet: a rope line on posts and the people behind it. Every layer
// drifts sideways at its own speed, the far ones slowest, and wraps. A typed letter pops a camera flash at
// the rope line under its column, a finished entry steps the countdown and lights the blade sign, Check and
// Reveal swing the searchlights wide, and a solve fires star bursts in all four accents over the whole sky,
// swings the beams and lights every window; the windows stay lit and the screen shows a star. Reduced
// motion shows the lit town without drift.
import { cellRand } from '../ascii.js';
import { smooth, plot, baseRow, unit, ridge, ground, skyline, scatter, stars, celestial, haze, erase, sprite, xOf, yOf } from './kit.js';

const ROSE = 0.2, GOLD = 0.5, BLUE = 0.7, CLAY = 0.9; // the accents of the day
const HUES = [ROSE, GOLD, BLUE, CLAY];
const FLASH_LIFE = 0.9, CHORD_LIFE = 1.4, SWING_LIFE = 2.2, BURST_LIFE = 3.0, RUN_LIFE = 44, EVENT_EVERY = 70, COUNT_EVERY = 8; // seconds
const MAX_MOTES = 60;
const PERIOD = { hills: 520, lot: 500, boulevard: 460, set: 420, front: 380 }; // the least width of each strip in cells
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111']; // 3 x 5 bits each
const PEOPLE = [
  ['  ●   ', ' /▓\\[o', ' \\▓/  ', '  ▓   ', ' / \\  '],
  ['\\ ● / ', ' \\▓/  ', '  ▓   ', '  ▓   ', ' / \\  '],
  ['  ●   ', ' /▓\\  ', ' ▓▓▓  ', '▓▓▓▓▓ ', '▓▓▓▓▓ '],
  ['  ●  ●', ' /▓\\/▓', '  ▓  ▓', '  ▓  ▓', ' / \\/\\'],
  [' o]●  ', '  \\▓\\ ', '   ▓  ', '   ▓  ', '  / \\ '],
];
const PROPS = [
  ['|▒▒▒|', '|___|', ' X X '],
  ['//////', '|    |', '|____|'],
  ['_______', '|╌╌╌╌╌|', '|_____|', ' o   o '],
  ['[▓▓]>', '  |  ', ' / \\ '],
  [' ____ ', '(_()_)'],
];

let seq = 0, spawned = 0, flashAge = 9, flashX = 0, chordAge = 9, swingAge = 9, burstAge = 9, burstAt = 0, runAge = 99, runAt = 26, runCount = 0, steps = 0;
let homes = [], panes = [], eaves = [], palaces = [], screens = [], posts = [], heads = [], streetRow = 0, frontRow = 0, palaceX = 0;

// a walled body: a wash with side walls and a roof line
function block(strip, ctx, c0, top, c1, base, hue, solid, ink, tint) {
  strip.fill(c0, top, c1, base, solid, hue);
  for (let r = top + 1; r <= base; r++) { plot(strip, ctx, c0, r, '|', ink, hue, tint); plot(strip, ctx, c1, r, '|', ink, hue, tint); }
  for (let c = c0; c <= c1; c++) plot(strip, ctx, c, top, '_', ink, hue, tint);
}

// a palm: a trunk that leans and a crown of six fronds of `s` cells that droop
function palm(strip, ctx, c, base, h, s, hue) {
  const lean = cellRand(c, 91) < 0.5 ? -1 : 1, bend = Math.max(3, Math.round(h / 3));
  let x = c;
  for (let k = 0; k < h; k++) { if (k && k % bend === 0) x += lean; plot(strip, ctx, x, base - k, k % 4 === 3 ? '{' : '|', 0.65, CLAY, 0.8); }
  const top = base - h;
  for (let side = -1; side <= 1; side += 2) {
    for (let f = 0; f < 3; f++) {
      let last = top;
      for (let q = 1; q <= (f === 2 ? Math.ceil(s * 0.6) : s); q++) {
        const r = f === 0 ? top - Math.round(1.3 * Math.sqrt(q)) + Math.round((q * q) / (s * 1.1)) : f === 1 ? top + Math.round((q * q) / (s * 0.8)) : top + 1 + q;
        plot(strip, ctx, x + side * q, r, r === last ? '~' : (r > last) === (side > 0) ? '\\' : '/', 0.65, hue, 0.85);
        last = r;
      }
    }
  }
  plot(strip, ctx, x, top, '●', 0.7, CLAY, 0.85);
}

function paintSky(strip, ctx) {
  const horizon = baseRow(ctx, 0.12);
  stars(strip, ctx, { r0: ctx.top, r1: horizon - 3, density: 0.032, seed: 3, ink: 0.45, hue: BLUE });
  haze(strip, ctx, { r0: ctx.top + 6, r1: ctx.top + 13, density: 0.3, seed: 4, ink: 0.35, hue: ROSE, run: [8, 26] });
  celestial(strip, ctx, { c: Math.round(ctx.cols * 0.64), r: ctx.top + 5, radius: Math.round(4 * unit(ctx)), hue: GOLD, hot: ctx.dark ? 0.25 : 0.35, halo: 6 });
}

function paintHills(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.12);
  const crest = ridge(strip, ctx, { base: base + 2, height: 12 * u, size: 52, seed: 11, ink: 0.4, hue: BLUE, tint: 0.6, solid: 0.15, fade: 30, texture: 0.4, glyphs: ':.·' });
  homes = skyline(strip, ctx, { base: crest, seed: 13, width: [5, 9], height: [3, 6], gap: [2, 14], roofs: ['flat', 'pitched', 'flat'], ink: 0.45, hue: BLUE, tint: 0.65, solid: 0.16, window: { hue: GOLD, lit: 0.45, hot: 0.12, pitch: 2 } }).windows;
  let peak = 0;
  for (let c = 0; c < strip.period; c++) if (crest[c] < crest[peak]) peak = c;
  for (let k = 0; k < 9; k++) {
    const c = peak - 13 + k * 3, r = crest[strip.wrap(c)] - 1 - (k % 2);
    erase(strip, c, r - 2, c + 1, r);
    sprite(strip, ctx, c, r - 2, ['▓▓', '▓▓', '||'], { ink: 0.6, hue: GOLD, tint: 0.4, solid: 0.3 });
  }
  const mast = peak + Math.round(strip.period * 0.42), foot = crest[strip.wrap(mast)], tall = Math.round(13 * u);
  for (let k = 1; k <= tall; k++) plot(strip, ctx, mast, foot - k, k === tall ? '•' : k % 3 ? '|' : 'X', 0.55, ROSE, 0.8, k === tall ? 0.5 : 0);
}

// a sound stage: a ribbed hall under a barrel roof with a sliding door, a number and a row of eave lamps
function stage(strip, ctx, c, base, w, h, n) {
  const c1 = c + w - 1, mid = c + (w >> 1), rise = Math.max(3, Math.round(w / 7)), top = base - h;
  erase(strip, c - 1, top - rise - 1, c1 + 1, base);
  block(strip, ctx, c, top, c1, base, CLAY, 0.24, 0.6, 0.8);
  let half = w >> 1;
  for (let k = 1; k <= rise; k++) {
    half = Math.round((w / 2) * Math.sqrt(1 - (k / (rise + 0.6)) ** 2));
    strip.fill(mid - half, top - k, mid + half, top - k, 0.24, CLAY);
    plot(strip, ctx, mid - half, top - k, '(', 0.6, CLAY, 0.8); plot(strip, ctx, mid + half, top - k, ')', 0.6, CLAY, 0.8);
  }
  for (let q = mid - half; q <= mid + half; q++) plot(strip, ctx, q, top - rise - 1, '_', 0.6, CLAY, 0.8);
  for (let q = c + 4; q < c1 - 1; q += 4) for (let r = top + 3; r < base; r++) plot(strip, ctx, q, r, '╎', 0.4, CLAY, 0.55);
  const door = Math.max(3, w >> 3), tall = Math.round(h * 0.6);
  erase(strip, mid - door, base - tall, mid + door, base);
  block(strip, ctx, mid - door, base - tall, mid + door, base, BLUE, 0.2, 0.6, 0.8);
  for (let r = base - tall + 1; r <= base; r++) plot(strip, ctx, mid, r, '|', 0.5, BLUE, 0.7);
  plot(strip, ctx, c + 3, top + 2, String(1 + (n % 9)), 0.8, GOLD, 0.95, 0.25);
  for (let q = c + 2; q <= c1 - 2; q += 5) { eaves.push(strip.wrap(q), top + 1); plot(strip, ctx, q, top + 1, '•', 0.7, GOLD, 0.9, 0.2); }
}

// a water tower: a banded tank under a cone on four braced legs
function tower(strip, ctx, c, base, h) {
  const tank = Math.max(3, Math.round(h * 0.28)), half = Math.max(3, Math.round(tank * 1.1)), top = base - h;
  erase(strip, c - half - 1, top - 3, c + half + 1, base);
  for (let r = top + tank; r <= base; r++) {
    const s = Math.round(half * (0.5 + 0.5 * ((r - top - tank) / (h - tank))));
    plot(strip, ctx, c - s, r, '/', 0.65, GOLD, 0.8); plot(strip, ctx, c + s, r, '\\', 0.65, GOLD, 0.8);
    if ((base - r) % 5 === 2) for (let q = c - s + 1; q < c + s; q++) plot(strip, ctx, q, r, q === c ? 'X' : '-', 0.5, GOLD, 0.7);
  }
  strip.fill(c - half, top, c + half, top + tank - 1, 0.28, GOLD);
  for (let r = top; r < top + tank; r++) {
    plot(strip, ctx, c - half, r, '(', 0.65, GOLD, 0.85); plot(strip, ctx, c + half, r, ')', 0.65, GOLD, 0.85);
    if (r === top || r === top + tank - 1) for (let q = c - half + 1; q < c + half; q++) plot(strip, ctx, q, r, '=', 0.55, GOLD, 0.8);
  }
  for (let k = 1; k <= 3; k++) {
    const s = Math.round(half * (1 - k / 3));
    strip.fill(c - s, top - k, c + s, top - k, 0.28, GOLD);
    if (s) { plot(strip, ctx, c - s, top - k, '/', 0.65, GOLD, 0.85); plot(strip, ctx, c + s, top - k, '\\', 0.65, GOLD, 0.85); } else plot(strip, ctx, c, top - k, '^', 0.7, GOLD, 0.9);
  }
}

function paintLot(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.34);
  const crest = ground(strip, ctx, { row: base + 1, bumps: 1, size: 30, seed: 21, ink: 0.5, hue: CLAY, tint: 0.6, solid: 0.2, fade: 34, texture: 0.5, floor: 0.4, glyphs: '.,·:' });
  panes = skyline(strip, ctx, { base: crest, seed: 23, width: [Math.round(9 * u), Math.round(17 * u)], height: [Math.round(7 * u), Math.round(19 * u)], gap: [1, 7], roofs: ['flat', 'stepped', 'flat', 'pitched'], ink: 0.55, hue: CLAY, tint: 0.75, solid: 0.22, antenna: 0.35, window: { hue: GOLD, lit: 0.45, hot: ctx.dark ? 0.2 : 0.16, pitch: 2 } }).windows;
  eaves = [];
  scatter(strip, 27, Math.round(46 * u), Math.round(78 * u), (c, n, rnd) => {
    if (n % 3 === 1) tower(strip, ctx, c + 6, base, Math.round((22 + 8 * rnd) * u));
    else stage(strip, ctx, c, base, Math.round((26 + 14 * rnd) * u), Math.round((10 + 6 * cellRand(n, 28)) * u), n);
  });
}

// the movie palace: a stepped crown under a blade sign, a marquee of bulbs over glass doors, poster cases
function palace(strip, ctx, c, base, w, h) {
  const c1 = c + w - 1, mid = c + (w >> 1), top = base - h, blade = Math.round(h * 0.55), reach = Math.round(w * 0.34), k9 = Math.min(9, h - 3);
  erase(strip, c - 1, top - blade - 8, c1 + 1, base);
  block(strip, ctx, c, top, c1, base, ROSE, 0.28, 0.65, 0.85);
  let r = top, half = w >> 1;
  for (let k = 0; k < 3; k++) { half = Math.round(half * 0.7); block(strip, ctx, mid - half, r - 2, mid + half, r - 1, ROSE, 0.28, 0.65, 0.85); r -= 2; }
  const bulbs = [], sign = [];
  strip.fill(mid - 1, r - blade, mid + 1, r - 1, 0.3, ROSE);
  for (let q = r - blade; q < r; q++) {
    plot(strip, ctx, mid - 1, q, '|', 0.65, ROSE, 0.85); plot(strip, ctx, mid + 1, q, '|', 0.65, ROSE, 0.85);
    sign.push(mid, q); plot(strip, ctx, mid, q, '■', 0.7, GOLD, 0.95, 0.2);
  }
  plot(strip, ctx, mid, r - blade - 1, '◆', 0.85, GOLD, 1, 0.4);
  for (let q = c + 3; q < c1 - 2; q += 5) for (let y = top + 2; y < base - k9; y++) plot(strip, ctx, q, y, '╎', 0.45, ROSE, 0.6);
  for (let q = c + 5; q < c1 - 4; q += 5) plot(strip, ctx, q, top + 3, 'O', 0.6, BLUE, 0.85);
  strip.fill(mid - reach, base - k9 + 1, mid + reach, base - k9 + 2, 0.36, GOLD);
  for (let q = mid - reach; q <= mid + reach; q++) {
    plot(strip, ctx, q, base - k9, '_', 0.65, GOLD, 0.9);
    if (cellRand(q, 35) < 0.7) plot(strip, ctx, q, base - k9 + 1, cellRand(q, 36) < 0.5 ? '▓' : '▒', 0.6, BLUE, 0.85);
    bulbs.push(q, base - k9 + 2); plot(strip, ctx, q, base - k9 + 2, '■', 0.7, GOLD, 0.95, 0.2);
  }
  for (let q = mid - reach + 2; q <= mid + reach - 2; q++) for (let y = base - k9 + 4; y <= base; y++) plot(strip, ctx, q, y, (q - mid) % 4 === 0 ? '|' : y === base - k9 + 4 ? '_' : '░', 0.55, GOLD, 0.8, (q - mid) % 4 === 0 ? 0 : 0.08);
  for (let side = -1, n = 0; side <= 1; side += 2) for (let q = reach + 3; q + 4 < (w >> 1); q += 6, n++) sprite(strip, ctx, side < 0 ? mid - q - 3 : mid + q, base - 6, ['____', '|▒▒|', '|▒▒|', '|▒▒|', '|__|'], { ink: 0.6, hue: HUES[(n + 1) % 4], tint: 0.85, solid: 0.3 });
  return { mid, top: r - blade - 1, bulbs, sign };
}

// a drive-in screen on a lattice, with a row of parked cars under it
function screen(strip, ctx, c, base, w, h, legs) {
  const top = base - legs - h, c1 = c + w - 1;
  erase(strip, c - 1, top - 1, c1 + 1, base);
  block(strip, ctx, c, top, c1, base - legs, GOLD, ctx.dark ? 0.42 : 0.3, 0.7, 0.5);
  for (let q = c; q <= c1; q++) plot(strip, ctx, q, base - legs, '=', 0.65, BLUE, 0.8);
  for (let r = base - legs + 1; r <= base; r++) for (let q = c + 2; q <= c1 - 2; q++) plot(strip, ctx, q, r, q === c + 2 || q === c1 - 2 ? '|' : (q + r) % 2 ? '/' : '\\', q === c + 2 || q === c1 - 2 ? 0.65 : 0.4, BLUE, 0.75);
  scatter(strip, 39 + c, 8, 13, (q, n) => {
    if (q < c - 6 || q > c1 - 2) return;
    sprite(strip, ctx, q, base + 1, [' _/▒▒\\_ ', '(o____o)'], { ink: 0.6, hue: HUES[(n + 2) % 4], tint: 0.85, solid: 0.3 });
  });
  return { c: c + (w >> 1), r: top + (h >> 1), ry: Math.max(3, (h >> 1) - 2) };
}

function paintBoulevard(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.6), span = strip.period;
  streetRow = base;
  const crest = ground(strip, ctx, { row: base, bumps: 1, size: 30, seed: 31, ink: 0.55, hue: ROSE, tint: 0.6, solid: 0.22, fade: 34, texture: 0.55, floor: 0.45, glyphs: '.,·:-' });
  skyline(strip, ctx, { base: crest, seed: 33, width: [Math.round(10 * u), Math.round(16 * u)], height: [Math.round(7 * u), Math.round(13 * u)], gap: [5, 22], roofs: ['flat', 'stepped', 'pitched'], ink: 0.6, hue: BLUE, tint: 0.8, solid: 0.24, window: { hue: GOLD, lit: 0.6, hot: 0.15, pitch: 3 } });
  const pw = Math.round(40 * u), sw = Math.round(46 * u);
  palaces = [palace(strip, ctx, Math.round(span * 0.08), base, pw, Math.round(22 * u))];
  screens = [screen(strip, ctx, Math.round(span * 0.55), base, sw, Math.round(18 * u), Math.round(7 * u))];
  const clear = (c, pad) => Math.abs(c - span * 0.08 - pw / 2) > pw / 2 + pad && Math.abs(c - span * 0.55 - sw / 2) > sw / 2 + pad;
  scatter(strip, 41, 14, 30, (c, n, rnd) => { if (clear(c, 6)) palm(strip, ctx, c, crest[c], Math.round((13 + 9 * rnd) * u), Math.max(3, Math.round(5 * u)), BLUE); });
  posts = [];
  scatter(strip, 43, 28, 46, (c) => {
    if (!clear(c, 2)) return;
    const tall = Math.round(15 * u), b = crest[c];
    for (let r = b - tall + 1; r <= b; r++) plot(strip, ctx, c, r, '|', 0.65, GOLD, 0.8);
    plot(strip, ctx, c + 1, b - tall, '_', 0.65, GOLD, 0.8);
    posts.push(c + 2, b - tall + 1);
    plot(strip, ctx, c + 2, b - tall + 1, '●', 0.85, GOLD, 1, 0.25);
  });
}

// a camera crane: a dolly, a lattice mast and a jib with the camera at its tip and a weight at its tail
function crane(strip, ctx, c, b, h) {
  const mast = Math.round(h * 0.62), reach = Math.round(h * 0.6);
  for (let k = 3; k <= mast; k++) {
    strip.fill(c - 1, b - k, c + 1, b - k, 0.3, BLUE);
    plot(strip, ctx, c - 1, b - k, '|', 0.7, BLUE, 0.85); plot(strip, ctx, c + 1, b - k, '|', 0.7, BLUE, 0.85); plot(strip, ctx, c, b - k, k % 2 ? '/' : '\\', 0.5, BLUE, 0.75);
  }
  sprite(strip, ctx, c - 5, b - 2, ['___________', '|▒▒▒▒▒▒▒▒▒|', ' (o)   (o) '], { ink: 0.7, hue: BLUE, tint: 0.85, solid: 0.3 });
  let last = b - mast;
  for (let q = -Math.round(reach * 0.35); q <= reach; q++) {
    const r = b - mast - Math.round(q * 0.42);
    strip.fill(c - q, r, c - q, r, 0.3, BLUE);
    plot(strip, ctx, c - q, r, r === last ? '=' : '\\', 0.7, BLUE, 0.9);
    last = r;
  }
  const tip = b - mast - Math.round(reach * 0.42), tail = b - mast + Math.round(reach * 0.35 * 0.42);
  sprite(strip, ctx, c - reach - 6, tip - 2, ['   o  ', '<[▓▓]_'], { ink: 0.75, hue: GOLD, tint: 0.9, solid: 0.3 });
  sprite(strip, ctx, c + Math.round(reach * 0.35), tail, ['██', '██'], { ink: 0.7, hue: BLUE, tint: 0.85, solid: 0.3 });
  for (let r = tip + 1; r < b - mast; r++) plot(strip, ctx, c - Math.round((reach * (b - mast - r)) / (b - mast - tip)), r - 1, '·', 0.4, GOLD, 0.6);
  heads.push(strip.wrap(c - reach - 6), tip - 1, 2);
}

// a studio lamp with barn doors on a tall tripod stand
function lamp(strip, ctx, c, b, h) {
  for (let k = 0; k < 4; k++) { plot(strip, ctx, c - 4 + k, b - k, '/', 0.7, BLUE, 0.85); plot(strip, ctx, c + 4 - k, b - k, '\\', 0.7, BLUE, 0.85); }
  for (let r = b - h + 5; r <= b; r++) plot(strip, ctx, c, r, (b - r) % 9 === 8 ? '+' : '|', 0.7, BLUE, 0.85);
  sprite(strip, ctx, c - 5, b - h, ['\\  ______  /', ' \\|      |/ ', '  |  ()  |  ', '  |______|  ', ' /        \\ '], { ink: 0.75, hue: GOLD, tint: 0.9, solid: 0.3 });
  heads.push(strip.wrap(c), b - h + 2, 0, strip.wrap(c + 1), b - h + 2, 0);
}

// a billboard on two posts with a poster of bands and a disc, a catwalk and lamps above it
function billboard(strip, ctx, c, b, w, h, n) {
  const tall = Math.round(h * 0.42), top = b - h, c1 = c + w - 1;
  for (let r = top + tall; r <= b; r++) { plot(strip, ctx, c + 3, r, '|', 0.7, BLUE, 0.85); plot(strip, ctx, c1 - 3, r, '|', 0.7, BLUE, 0.85); if ((b - r) % 6 === 3) { plot(strip, ctx, c + 4, r, '\\', 0.5, BLUE, 0.7); plot(strip, ctx, c1 - 4, r, '/', 0.5, BLUE, 0.7); } }
  block(strip, ctx, c, top, c1, top + tall, BLUE, 0.3, 0.7, 0.85);
  const cx = c + Math.round(w * (0.3 + 0.4 * cellRand(n, 51))), cy = top + (tall >> 1), rad = Math.max(2, tall / 2 - 1.5);
  for (let r = top + 1; r < top + tall; r++) {
    for (let q = c + 1; q < c1; q++) {
      const disc = Math.hypot((q - cx) / 1.7, r - cy) < rad, band = Math.floor((q + r * 2 + n * 3) / 5) % 3;
      plot(strip, ctx, q, r, disc ? '●' : band === 0 ? '▒' : band === 1 ? '░' : '=', disc ? 0.7 : 0.55, disc ? GOLD : band ? ROSE : CLAY, 0.85, disc ? 0.12 : 0);
    }
  }
  for (let q = c - 1; q <= c1 + 1; q++) plot(strip, ctx, q, top + tall + 1, '=', 0.65, BLUE, 0.8);
  for (let q = c + 3; q < c1 - 1; q += 6) { plot(strip, ctx, q, top - 1, '▼', 0.8, GOLD, 0.95, 0.25); heads.push(strip.wrap(q), top - 1, 1); }
}

// a false front: the face of a set building with a stepped parapet, propped from behind by struts
function front(strip, ctx, c, b, w, h) {
  const top = b - h, c1 = c + w - 1, mid = c + (w >> 1), step = w >> 2;
  for (let k = 2; k < h; k++) { plot(strip, ctx, c1 + 1 + Math.round(k * 0.55), top + k, '\\', 0.6, BLUE, 0.75); if (k % 7 === 6) for (let q = c1 + 1; q < c1 + 1 + Math.round(k * 0.55); q++) plot(strip, ctx, q, top + k, '-', 0.45, BLUE, 0.65); }
  block(strip, ctx, c, top, c1, b, CLAY, 0.3, 0.7, 0.85);
  block(strip, ctx, mid - step, top - 3, mid + step, top - 1, CLAY, 0.3, 0.7, 0.85);
  for (let q = c; q <= c1; q++) plot(strip, ctx, q, top + 2, '=', 0.6, CLAY, 0.8);
  for (let r = top + 5; r < b; r += 3) for (let q = c + 1; q < c1; q++) plot(strip, ctx, q, r, '-', 0.4, CLAY, 0.6);
  const pane = ['_____', '|░|░|', '|-+-|', '|░|░|', '|___|'];
  if (w >= 16) { sprite(strip, ctx, c + 2, top + 4, pane, { ink: 0.65, hue: BLUE, tint: 0.85, solid: 0.3 }); sprite(strip, ctx, c1 - 6, top + 4, pane, { ink: 0.65, hue: BLUE, tint: 0.85, solid: 0.3 }); }
  const door = Math.min(9, h - 12);
  block(strip, ctx, mid - 3, b - door, mid + 3, b, BLUE, 0.3, 0.65, 0.85);
  for (let r = b - door + 1; r <= b; r++) plot(strip, ctx, mid, r, '|', 0.5, BLUE, 0.7);
}

function paintSet(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.82);
  const crest = ground(strip, ctx, { row: base, bumps: 1.2, size: 22, seed: 45, ink: 0.55, hue: CLAY, tint: 0.55, solid: 0.26, fade: 24, texture: 0.6, floor: 0.5, glyphs: '.,·:' });
  heads = [];
  scatter(strip, 47, Math.round(54 * u), Math.round(80 * u), (c, n, rnd) => {
    const b = crest[c], h = Math.round((34 + 10 * rnd) * u), kind = n % 5;
    if (kind === 0) lamp(strip, ctx, c, b, h);
    else if (kind === 1) { palm(strip, ctx, c, b, h, Math.round(8 * u), BLUE); palm(strip, ctx, c + Math.round(9 * u), b + 1, Math.round(h * 0.72), Math.round(6 * u), BLUE); }
    else if (kind === 2) billboard(strip, ctx, c, b, Math.round((26 + 8 * rnd) * u), Math.round(h * 0.8), n);
    else if (kind === 3) crane(strip, ctx, c, b, h);
    else front(strip, ctx, c, b, Math.round((20 + 6 * rnd) * u), Math.round(h * 0.66));
  });
  scatter(strip, 57, 9, 22, (c, n, rnd) => {
    const art = PROPS[Math.floor(cellRand(n, 58) * PROPS.length)];
    sprite(strip, ctx, c, crest[c] + 3 + Math.round(16 * u * rnd), art, { ink: 0.65, hue: HUES[n % 4], tint: 0.85, solid: 0.3 });
  });
}

function paintFront(strip, ctx) {
  frontRow = ctx.ground;
  ground(strip, ctx, { row: frontRow, bumps: 1, size: 20, seed: 61, ink: 0.6, hue: ROSE, tint: 0.6, solid: 0.3, fade: 12, texture: 0.8, floor: 0.6, glyphs: '.,·:=' });
  scatter(strip, 71, 7, 15, (c, n, rnd) => plot(strip, ctx, c, frontRow + 2 + Math.round(6 * rnd), '*', 0.7, GOLD, 0.9, 0.15));
  scatter(strip, 67, 9, 21, (c, n, rnd) => {
    const art = PEOPLE[Math.floor(cellRand(n, 68) * PEOPLE.length)];
    sprite(strip, ctx, c, frontRow - 5 + Math.round(2 * rnd), art, { ink: 0.7, hue: HUES[(n + 1) % 4], tint: 0.85, solid: 0.3 });
  });
  let prev = -1, first = -1;
  const rope = (a, b) => { for (let q = a + 1; q < b; q++) plot(strip, ctx, q, frontRow - 3 + Math.round(2 * Math.sin((Math.PI * (q - a)) / (b - a))), '~', 0.75, ROSE, 0.95); };
  scatter(strip, 63, 9, 14, (c) => {
    for (let r = frontRow - 3; r <= frontRow + 1; r++) { strip.fill(c, r, c, r, 0.3, GOLD); plot(strip, ctx, c, r, '|', 0.8, GOLD, 0.9); }
    plot(strip, ctx, c, frontRow - 4, '●', 0.85, GOLD, 1, 0.2);
    if (prev >= 0) rope(prev, c); else first = c;
    prev = c;
  });
  rope(prev, first + strip.period);
}

function liveHills(live, ctx) {
  for (let k = 0; k < homes.length; k += 2) {
    const c = homes[k], r = homes[k + 1];
    if (ctx.solved < 0.5 && Math.sin(ctx.time * 0.03 + cellRand(c * 31 + r, 71) * 6.28) < -0.2) plot(live, ctx, c, r, '·', 0.3, BLUE, 0.4);
  }
}

// the office windows go on and off over a few minutes (a solve lights them all); the eave lamps of the stages glow
function liveLot(live, ctx) {
  const t = ctx.time;
  for (let k = 0; k < panes.length; k += 2) {
    const c = panes[k], r = panes[k + 1];
    if (ctx.solved < 0.5 && Math.sin(t * 0.05 + cellRand(c * 97 + r, 61) * 6.28) < -0.1) plot(live, ctx, c, r, '·', 0.4, CLAY, 0.4);
  }
  for (let k = 0; k < eaves.length; k += 2) plot(live, ctx, eaves[k], eaves[k + 1], '•', 0.7, GOLD, 0.9, (ctx.dark ? 0.22 : 0.16) * (0.7 + 0.3 * Math.sin(t * 0.6 + k)) + 0.3 * ctx.solved);
}

// the countdown leader on a screen: a ring, a hand that sweeps once a count, and the digit (a star once the puzzle is solved)
function leader(live, ctx, s) {
  const t = ctx.time, rx = s.ry * 1.7, n = 9 - ((Math.floor(t / COUNT_EVERY) + steps) % 9), turn = ((t / COUNT_EVERY) % 1) * 6.283, done = ctx.solved > 0.5;
  for (let k = 0; k < 40; k++) { const a = (k / 40) * 6.283; plot(live, ctx, Math.round(s.c + Math.sin(a) * rx), Math.round(s.r - Math.cos(a) * s.ry), '·', 0.7, BLUE, 0.9); }
  for (let q = -Math.round(rx) - 2; q <= Math.round(rx) + 2; q += 2) if (Math.abs(q) > 5) plot(live, ctx, s.c + q, s.r, '-', 0.5, BLUE, 0.8);
  if (!done && !ctx.still) for (let q = 3; q < s.ry; q++) plot(live, ctx, Math.round(s.c + Math.sin(turn) * q * 1.7), Math.round(s.r - Math.cos(turn) * q), '•', 0.7, ROSE, 0.95);
  for (let k = 0; k < 15; k++) {
    const on = done ? '010111111111101'[k] === '1' : DIGITS[n][k] === '1';
    if (!on) continue;
    for (let j = 0; j < 2; j++) plot(live, ctx, s.c - 3 + (k % 3) * 2 + j, s.r - 2 + Math.floor(k / 3), '█', 0.8, done ? GOLD : ROSE, 0.95, done ? 0.3 : 0.1);
  }
}

// the boulevard: marquee bulbs that chase, the blade sign, two searchlights, the screens, the street lamps and a long car
function liveBoulevard(live, ctx) {
  const t = ctx.time, swing = swingAge < SWING_LIFE ? Math.sin((Math.PI * swingAge) / SWING_LIFE) : 0, burst = burstAge < BURST_LIFE ? 1 : 0, chord = chordAge < CHORD_LIFE ? 1 - chordAge / CHORD_LIFE : 0;
  palaces.forEach((p, n) => {
    palaceX = live.x(p.mid);
    for (let k = 0; k < p.bulbs.length; k += 2) {
      const on = ctx.still || (Math.floor(t * 3) + k / 2 + n) % 3 !== 0;
      plot(live, ctx, p.bulbs[k], p.bulbs[k + 1], on ? '■' : '·', on ? 0.7 : 0.4, on ? GOLD : ROSE, on ? 0.95 : 0.4, on ? (ctx.dark ? 0.25 : 0.2) + 0.3 * swing : 0);
    }
    for (let k = 0; k < p.sign.length; k += 2) {
      const wave = ctx.still ? 1 : 0.5 + 0.5 * Math.sin(t * 1.1 - k * 0.5);
      plot(live, ctx, p.sign[k], p.sign[k + 1], '■', 0.7, HUES[(k >> 1) % 2], 0.95, (ctx.dark ? 0.22 : 0.16) * wave + 0.5 * chord + 0.25 * ctx.solved);
    }
    for (let s = -1; s <= 1; s += 2) {
      const a = s * (0.55 + 0.26 * Math.sin(t * 0.2 + n * 2 + s) + 0.3 * swing + 0.2 * burst), len = 36 + 8 * swing;
      for (let q = 4; q < len; q++) {
        const r = Math.round(p.top - q * Math.cos(a)), c = Math.round(p.mid + s * 9 + q * Math.sin(a) * 1.6);
        if (r < ctx.top) break;
        plot(live, ctx, c, r, q % 3 ? '·' : '+', (0.5 - q * 0.01) * (0.7 + 0.5 * swing), s < 0 ? GOLD : BLUE, 0.8 - q * 0.014, q % 6 === 0 ? 0.25 : 0);
      }
    }
  });
  for (const s of screens) leader(live, ctx, s);
  for (let k = 0; k < posts.length; k += 2) plot(live, ctx, posts[k], posts[k + 1], '●', 0.85, GOLD, 1, (ctx.dark ? 0.3 : 0.25) * (0.75 + 0.25 * Math.sin(t * 0.7 + posts[k])) + 0.3 * ctx.solved);
  if (ctx.still) return;
  const c = Math.floor(t * 1.5) % live.period, car = ['    ______________ ', ' __/▒▒|▒▒|▒▒|▒▒|▒▒\\_', '(__(o)________(o)___)'];
  for (let k = 0; k < 3; k++) for (let j = 0; j < car[k].length; j++) if (car[k][j] !== ' ') plot(live, ctx, c + j, streetRow + 1 + k, car[k][j], 0.75, car[k][j] === '▒' ? GOLD : ROSE, 0.9, car[k][j] === '▒' ? 0.1 : 0);
  plot(live, ctx, c + 21, streetRow + 3, '>', 0.8, GOLD, 1, 0.4);
}

// the lamps of the set: lenses, billboard lamps and the red light of the camera
function liveSet(live, ctx) {
  const t = ctx.time;
  for (let k = 0; k < heads.length; k += 3) {
    const kind = heads[k + 2], glow = (ctx.dark ? 0.28 : 0.2) * (0.75 + 0.25 * Math.sin(t * 0.5 + heads[k])) + 0.3 * ctx.solved;
    if (kind === 0) plot(live, ctx, heads[k], heads[k + 1], '●', 0.85, GOLD, 1, glow + 0.15);
    else if (kind === 1) plot(live, ctx, heads[k], heads[k + 1], '▼', 0.8, GOLD, 0.95, glow);
    else plot(live, ctx, heads[k], heads[k + 1], '•', 0.8, ROSE, 1, 0.2 + 0.2 * Math.sin(t * 1.3));
  }
}

// the rope line: the flash of a camera under the typed column
function liveFront(live, ctx) {
  if (flashAge >= FLASH_LIFE) return;
  const c = live.col(flashX), e = 1 - flashAge / FLASH_LIFE, r = frontRow - 6;
  plot(live, ctx, c, r, '*', 0.9, GOLD, 1, e);
  if (e > 0.4) for (const [dc, dr, ch] of [[-1, 0, '-'], [1, 0, '-'], [0, -1, '|'], [-2, -1, '\\'], [2, -1, '/'], [-2, 0, '·'], [2, 0, '·']]) plot(live, ctx, c + dc, r + dr, ch, 0.8 * e, GOLD, 1, 0.7 * e);
}

// an airship that crosses the sky
function liveSky(live, ctx) {
  if (ctx.still || runAge >= RUN_LIFE) return;
  const u = runAge / RUN_LIFE, env = smooth(0, 0.05, u) * smooth(1, 0.95, u), c = live.col(u * (ctx.width + 240) - 120), r = ctx.top + 3, ship = ['  ___________  ', ' (▒▒▒▒▒▒▒▒▒▒▒)<', '    \\_____/    '];
  for (let k = 0; k < 3; k++) for (let j = 0; j < ship[k].length; j++) if (ship[k][j] !== ' ') plot(live, ctx, c + j, r + k, ship[k][j], 0.6 * env, k === 1 ? ROSE : GOLD, 0.9 * env, k === 2 ? 0.15 * env : 0);
}

// small lights that rise from a point, for a finished entry
function lights(ctx, x, y, n, vy) {
  for (let i = 0; i < n; i++) { const k = ++seq; ctx.emit({ x: x + (cellRand(k, 1) - 0.5) * ctx.cell * 8, y, vy: -(vy + cellRand(k, 2) * 24), ph: cellRand(k, 3) * 6.28, hue: HUES[k & 3], life: 0 }); }
}

/**
 * The scene of Film.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'mood-film',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'hills', depth: 0.12, period: PERIOD.hills, paint: paintHills, live: liveHills },
    { id: 'lot', depth: 0.34, period: PERIOD.lot, paint: paintLot, live: liveLot },
    { id: 'boulevard', depth: 0.6, period: PERIOD.boulevard, paint: paintBoulevard, live: liveBoulevard },
    { id: 'set', depth: 0.82, period: PERIOD.set, paint: paintSet, live: liveSet },
    { id: 'front', depth: 1, period: PERIOD.front, paint: paintFront, live: liveFront },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') { flashAge = 0; flashX = Number.isFinite(d.x) ? d.x : ctx.width / 2; }
    else if (kind === 'word') { chordAge = 0; steps++; lights(ctx, palaceX, yOf(ctx, streetRow - 8), 10, 46); }
    else if (kind === 'check' || kind === 'reveal') swingAge = 0;
    else if (kind === 'solve') { burstAge = 0; burstAt = 0; swingAge = 0; }
  },

  busy: () => flashAge < FLASH_LIFE || chordAge < CHORD_LIFE || swingAge < SWING_LIFE || burstAge < BURST_LIFE || runAge < RUN_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time;
    flashAge += dt; chordAge += dt; swingAge += dt; burstAge += dt; runAge += dt;
    if (!ctx.still && runAge > RUN_LIFE && t >= runAt) { runAge = 0; runCount++; runAt = t + EVENT_EVERY * (0.7 + 0.6 * cellRand(runCount, 9)); }
    if (burstAge < BURST_LIFE && burstAge >= burstAt) {
      burstAt = burstAge + 0.2;
      const k = ++seq, x = xOf(ctx, Math.round(ctx.cols * (0.08 + 0.84 * cellRand(k, 1)))), y = yOf(ctx, ctx.top + 3 + Math.round(9 * cellRand(k, 2)));
      // a five-pointed burst: the sparks fly farthest along five arms
      for (let i = 0; i < 25; i++) { const a = (i / 25) * 6.283, v = 16 + 34 * Math.abs(Math.cos(a * 2.5)); ctx.emit({ x, y, vx: Math.sin(a) * v * 1.5, vy: -Math.cos(a) * v, hue: HUES[k & 3], life: 0, spark: true }); }
    }
  },

  particles: {
    max: MAX_MOTES,
    rate: 2.5,
    spawn(ctx) {
      const n = ++spawned, first = spawned <= MAX_MOTES;
      return { x: cellRand(n, 1) * ctx.width, y: first ? cellRand(n, 2) * ctx.height : yOf(ctx, frontRow - 5), vy: -(6 + cellRand(n, 3) * 6), ph: cellRand(n, 4) * 6.28, hue: HUES[n & 3], life: 0 };
    },
    step(p, dt) {
      p.life += dt;
      if (p.spark) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 14 * dt; return p.life < 1.7; }
      p.x += Math.sin(p.y * 0.035 + p.ph) * 5 * dt; p.y += p.vy * dt;
      return p.y > -8 && p.life < 34;
    },
    sprite(p, ctx) {
      if (p.spark) return [p.life < 0.8 ? '*' : '·', 0.75 * (1 - p.life / 1.7), 0.9, ctx.dark ? 0.5 : 0.3, p.hue];
      return [p.life % 3 < 1.5 ? '·' : '+', 0.45, 0.8, ctx.dark ? 0.12 : 0, p.hue];
    },
  },
};
