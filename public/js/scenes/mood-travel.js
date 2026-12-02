// ── mood-travel ── a railway journey through a valley at golden hour, seen from the side in six layers ──
// One place from the sun down to the station platform. The sky holds a low sun, banks of cloud and birds;
// now and then a plane crosses it and writes a contrail. Far back stand violet mountains with snow on their
// peaks, a town in haze at their foot and small hot-air balloons above them. In front of them roll the
// foothills: cypresses, cottages whose windows light and go dark, a hill town round a bell tower, and
// balloons in striped accents that hang over the ridge with burners that glow. Nearer runs the railway
// along a lake: a long viaduct of stone arches between embankments with signal boxes, a red train of an
// engine and four coaches that crosses it under a trail of steam, and sailboats on the water under it.
// Then the road: a great tethered balloon, groups of tall cypresses, a windmill whose sails turn, an inn
// with a sign and a signpost with two boards rise a third of the page, and a bus drives along the road. At
// the front, the platform: lamp posts, a station clock, benches, trunks and cases, travellers who wait,
// and the rails. Every layer drifts sideways at its own speed, the far ones slowest, and wraps. A typed
// letter puffs steam from the platform under its column, a finished entry sends a flock of birds up and
// turns the signals, Check and Reveal turn the signals too, and a solve breaks the sun through in long
// rays, sends the plane across with a bright contrail and releases balloons in all four accents over the
// whole sky; the sun keeps its rays and the windows stay lit. Reduced motion shows the valley without drift.
import { cellRand } from '../ascii.js';
import { smooth, plot, baseRow, unit, ridge, ground, skyline, scatter, celestial, haze, erase, sprite, yOf } from './kit.js';

const RED = 0.2, TEAL = 0.5, OCHRE = 0.7, VIOLET = 0.9; // the accents of the day
const HUES = [RED, TEAL, OCHRE, VIOLET];
const TAU = Math.PI * 2;
const SIGNAL_LIFE = 1.4, BREAK_LIFE = 3, RUN_LIFE = 40, FAST_RUN = 3.2, EVENT_EVERY = 66; // seconds
const MAX_BIRDS = 16;
const PERIOD = { peaks: 520, hills: 500, rail: 470, road: 430, platform: 390 }; // the least width of each strip in cells
const CLOUDS = [[' _(  )__  ', '(_______)_'], ['  __(   )_   ', ' (_________) '], [' _( )_ ', '(_____)'], ['   _(    )___  ', ' _(__________)_']];
const ENGINE = ['      __  _ o', ' ____|__||_|_', '|___________\\', ' oo  OO OO o>'];
const COACH = [' __________ ', '|▒|▒|▒|▒|▒|', '|__________|', ' oo     oo  '];
const BUS = [' ____________ ', '|▒▒|▒▒|▒▒|▒▒\\', '|___________|', '  (o)    (o) '];
const PLANE = ['  __/__   ', '=(_____)>'];
const BOATS = [['   |\\   ', '   | \\  ', '   |__\\ ', '\\______/'], ['   |\\   ', '  /| \\  ', ' /_|__\\ ', '\\______/'], [' |> ', '_|__', '\\__/'], ['    |\\    ', '   /| \\   ', '  / |  \\  ', ' /__|___\\ ', '\\________/']];
const WAITING = [ // the people and things on the platform
  ['  o  ', ' /▓\\ ', '  ▓  ', '  ▓ _', ' / \\▓'],
  ['  o  ', ' (▓) ', ' /▓\\ ', '  ▓  ', ' / \\ '],
  [' ___ ', '|▒▒▒|', '|▒▒▒|', '|___|'],
  ['  _____  ', ' |-----| ', '_|_____|_', '|=======|', '|_______|'],
  ['  o   o ', ' /▓\\ /▓\\', '  ▓   ▓ ', '_|▓|_|▓|_', '|_______|'],
  ['   _ ', ' o|▓|', '/▓\\▓|', ' ▓   ', '/ \\  '],
  [' _ ', '|▒|', '|_|'],
  ['  o  ', ' /▓\\>', '  ▓  ', ' / \\ '],
  ['_______', '|  |  |', '|__|__|'],
];

let seq = 0, spawned = 0, signalAge = 9, breakAge = 9, burstAt = 0, runAge = 99, runLife = RUN_LIFE, runAt = 24, runCount = 0;
let sun = { c: 0, r: 0 }, homes = [], panes = [], farBurners = [], hillBurners = [], roadBurners = [], mills = [], railSignals = [], platformSignals = [], posts = [], glints = [], deckRow = 0, roadRow = 0, platformRow = 0;

// a hot-air balloon with its centre at (c, r): an envelope of striped gores `rad` rows in radius, ropes and a basket; its burner goes to `list`
function balloon(strip, ctx, c, r, rad, a, b, list) {
  const wide = rad * 1.15, tail = Math.round(rad * 1.25), gore = Math.max(1, Math.round(wide / 3.2));
  for (let k = -rad; k <= tail; k++) {
    const half = k <= 0 ? Math.round(wide * Math.sqrt(1 - (k / (rad + 0.4)) ** 2)) : Math.round(wide * (1 - k / (tail + 1)) ** 0.8);
    if (half < 1) { plot(strip, ctx, c, r + k, '_', 0.7, a, 0.9); continue; }
    strip.fill(c - half, r + k, c + half, r + k, 0.3, a);
    for (let q = c - half + 1; q < c + half; q++) { const band = Math.floor((q - c + gore * 9 + gore / 2) / gore) & 1; plot(strip, ctx, q, r + k, band ? '▓' : '▒', 0.6, band ? b : a, 0.9); }
    plot(strip, ctx, c - half, r + k, k < 0 ? '(' : '\\', 0.75, a, 0.95); plot(strip, ctx, c + half, r + k, k < 0 ? ')' : '/', 0.75, a, 0.95);
  }
  const drop = Math.max(1, Math.round(rad / 3)), foot = r + tail + drop;
  for (let k = 1; k <= drop; k++) { plot(strip, ctx, c - 1, r + tail + k, '|', 0.6, OCHRE, 0.8); plot(strip, ctx, c + 1, r + tail + k, '|', 0.6, OCHRE, 0.8); }
  if (rad < 4) plot(strip, ctx, c, foot, '■', 0.75, OCHRE, 0.9);
  else sprite(strip, ctx, c - 2, foot, ['[___]', '|▒▒▒|'].slice(0, rad < 7 ? 1 : 2), { ink: 0.75, hue: OCHRE, tint: 0.9, solid: 0.3 });
  list.push(strip.wrap(c), r + tail);
  return foot + (rad < 7 ? 0 : 1);
}

// a cypress: a tall narrow spindle
function cypress(strip, ctx, c, b, h) {
  const wide = Math.max(1, h / 8);
  for (let k = 0; k < h; k++) {
    const r = b - 1 - k, half = Math.round(wide * Math.sin((Math.PI * (k + 1.5)) / (h + 1.5)) ** 0.7);
    if (half < 1) { plot(strip, ctx, c, r, k > h / 2 ? '^' : '|', 0.65, TEAL, 0.85); continue; }
    strip.fill(c - half, r, c + half, r, 0.3, TEAL);
    for (let q = c - half + 1; q < c + half; q++) plot(strip, ctx, q, r, cellRand(q * 31 + r, 17) < 0.5 ? '▒' : '▓', 0.55, TEAL, 0.8);
    plot(strip, ctx, c - half, r, '(', 0.7, TEAL, 0.9); plot(strip, ctx, c + half, r, ')', 0.7, TEAL, 0.9);
  }
  plot(strip, ctx, c, b, '|', 0.65, OCHRE, 0.8);
}

// a house under a pitched roof with a chimney, lit windows (they go to `list`) and a door
function house(strip, ctx, c, b, w, h, hue, list) {
  const c1 = c + w - 1, mid = c + (w >> 1), top = b - h, rise = Math.max(2, Math.round(w / 3.4));
  erase(strip, c - 1, top - rise - 2, c1 + 1, b);
  strip.fill(c, top, c1, b, 0.28, hue);
  for (let r = top; r <= b; r++) { plot(strip, ctx, c, r, '|', 0.65, hue, 0.85); plot(strip, ctx, c1, r, '|', 0.65, hue, 0.85); }
  for (let k = 0; k < rise; k++) {
    const half = Math.round((w / 2 + 1) * (1 - k / rise)), r = top - 1 - k;
    strip.fill(mid - half, r, mid + half, r, 0.3, RED);
    for (let q = mid - half + 1; q < mid + half; q++) plot(strip, ctx, q, r, k % 2 ? '=' : '-', 0.5, RED, 0.8);
    plot(strip, ctx, mid - half, r, '/', 0.7, RED, 0.9); plot(strip, ctx, mid + half, r, '\\', 0.7, RED, 0.9);
  }
  plot(strip, ctx, c1 - 2, top - rise, '■', 0.7, hue, 0.85); plot(strip, ctx, c1 - 2, top - rise - 1, '■', 0.7, hue, 0.85);
  for (let r = top + 1; r < b - 1; r += 3) for (let q = c + 2; q < c1 - 1; q += 4) { list.push(strip.wrap(q), r); plot(strip, ctx, q, r, '■', 0.75, OCHRE, 0.95, 0.2); }
  plot(strip, ctx, mid, b, '|', 0.6, RED, 0.8); plot(strip, ctx, mid, b - 1, '_', 0.6, RED, 0.8);
}

function paintSky(strip, ctx) {
  const u = unit(ctx), horizon = baseRow(ctx, 0.12);
  sun = { c: Math.round(ctx.cols * 0.7), r: ctx.top + 6 };
  celestial(strip, ctx, { c: sun.c, r: sun.r, radius: Math.round(5 * u), hue: OCHRE, hot: ctx.dark ? 0.3 : 0.4, halo: 8 });
  haze(strip, ctx, { r0: ctx.top + 2, r1: ctx.top + 9, density: 0.3, seed: 4, ink: 0.35, hue: RED, run: [10, 30] });
  haze(strip, ctx, { r0: ctx.top + 9, r1: horizon - 6, density: 0.2, seed: 6, ink: 0.3, hue: VIOLET, run: [8, 22] });
  scatter(strip, 7, 22, 60, (c, n, rnd) => sprite(strip, ctx, c, ctx.top + 1 + Math.round(rnd * Math.max(4, horizon - 14 - ctx.top)), CLOUDS[n % CLOUDS.length], { ink: 0.45, hue: n % 3 ? TEAL : VIOLET, tint: 0.5, solid: 0.07 }));
}

function paintPeaks(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.12);
  const crest = ridge(strip, ctx, { base: base + 2, height: 32 * u, size: 44, seed: 11, ink: 0.45, hue: VIOLET, tint: 0.65, solid: 0.17, fade: 30, texture: 0.4, glyphs: ':.·\'' });
  for (let c = 0; c < strip.period; c++) {
    const deep = base + 2 - crest[c] - Math.round(20 * u); // snow from the peak down, only on the highest ground
    for (let k = 1; k <= Math.min(deep, 5); k++) if (cellRand(c * 7 + k, 12) < 0.75 - k * 0.1) { if (ctx.dark) plot(strip, ctx, c, crest[c] + k, k === 1 ? '^' : '\'', 0.6, TEAL, 0.2, 0.3); else plot(strip, ctx, c, crest[c] + k, k === 1 ? '^' : '\'', 0.5, VIOLET, 0.8); }
  }
  const town = new Int16Array(strip.period).fill(base + 3);
  homes = skyline(strip, ctx, { base: town, seed: 13, width: [3, 8], height: [2, Math.round(7 * u)], gap: [0, 26], roofs: ['pitched', 'flat', 'spire', 'pitched'], ink: 0.45, hue: OCHRE, tint: 0.65, solid: 0.16, window: { hue: OCHRE, lit: 0.4, hot: 0.12, pitch: 2 } }).windows;
  farBurners = [];
  scatter(strip, 15, 70, 120, (c, n, rnd) => balloon(strip, ctx, c, crest[c] - 5 - Math.round(8 * rnd * u), 3, HUES[n % 4], HUES[(n + 2) % 4], farBurners));
}

function paintHills(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.34);
  const crest = ridge(strip, ctx, { base: base + 1, height: 13 * u, size: 44, seed: 21, ink: 0.5, hue: TEAL, tint: 0.65, solid: 0.21, fade: 34, texture: 0.5, floor: 0.4, glyphs: '.,·:\'' });
  scatter(strip, 23, 5, 19, (c, n, rnd) => cypress(strip, ctx, c, crest[c] + 1, Math.round((5 + 9 * rnd) * u)));
  panes = []; hillBurners = [];
  let peak = 0;
  for (let c = 0; c < strip.period; c++) if (crest[c] < crest[peak]) peak = c;
  // the hill town: houses that climb to a bell tower on the highest hill
  for (let k = -3; k <= 3; k++) {
    if (!k) continue;
    const c = peak + k * Math.round(9 * u), w = Math.round((7 + 3 * cellRand(k, 24)) * u);
    house(strip, ctx, c, crest[strip.wrap(c)] + 1, w, Math.round((4 + 3 * cellRand(k, 25)) * u), k % 2 ? OCHRE : VIOLET, panes);
  }
  const tall = Math.round(15 * u), b = crest[peak] + 1;
  erase(strip, peak - 3, b - tall - 4, peak + 3, b);
  strip.fill(peak - 2, b - tall, peak + 2, b, 0.3, OCHRE);
  for (let r = b - tall; r <= b; r++) { plot(strip, ctx, peak - 2, r, '|', 0.7, OCHRE, 0.85); plot(strip, ctx, peak + 2, r, '|', 0.7, OCHRE, 0.85); if ((b - r) % 4 === 2) plot(strip, ctx, peak, r, '■', 0.6, VIOLET, 0.8); }
  for (let k = 1; k <= 3; k++) { strip.fill(peak - 3 + k, b - tall - k, peak + 3 - k, b - tall - k, 0.3, RED); plot(strip, ctx, peak - 3 + k, b - tall - k, k === 3 ? '^' : '/', 0.7, RED, 0.9); if (k < 3) plot(strip, ctx, peak + 3 - k, b - tall - k, '\\', 0.7, RED, 0.9); }
  plot(strip, ctx, peak, b - tall + 1, 'O', 0.8, OCHRE, 0.95, 0.2);
  scatter(strip, 27, 30, 70, (c, n, rnd) => { if (Math.abs(c - peak) > 34 * u) house(strip, ctx, c, crest[c] + 1, Math.round((8 + 4 * rnd) * u), Math.round((4 + 2 * rnd) * u), n % 2 ? VIOLET : OCHRE, panes); });
  scatter(strip, 29, 56, 96, (c, n, rnd) => balloon(strip, ctx, c, crest[c] - Math.round((9 + 12 * rnd) * u), Math.max(3, Math.round(5.5 * u)), HUES[(n + 1) % 4], HUES[(n + 3) % 4], hillBurners));
}

// the railway: a deck at one height over the whole strip, on arches over the lake and on embankments between them
function paintRail(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.6), span = strip.period, pitch = Math.max(8, Math.round(19 * u)), deck = base - Math.round(22 * u);
  deckRow = deck;
  const crest = ground(strip, ctx, { row: base, bumps: 0.8, size: 40, seed: 31, ink: 0.55, hue: TEAL, tint: 0.7, solid: 0.24, fade: 34, texture: 0.5, floor: 0.45, glyphs: '~-·.', edge: '~' });
  glints = [];
  scatter(strip, 33, 4, 11, (c, n, rnd) => glints.push(c, crest[c] + 1 + Math.round(20 * u * rnd * rnd)));
  scatter(strip, 35, 30, 64, (c, n, rnd) => { const art = BOATS[n % BOATS.length]; sprite(strip, ctx, c, crest[c] + 2 + Math.round(12 * u * rnd) - art.length, art, { ink: 0.7, hue: n % 2 ? RED : OCHRE, tint: 0.9, solid: 0.3 }); });
  railSignals = [];
  const arches = Math.floor(span / pitch);
  for (let c = 0; c < span; c++) {
    const i = Math.min(arches - 1, Math.floor(c / pitch)), x = c - i * pitch, wide = i === arches - 1 ? pitch + (span - arches * pitch) : pitch, bank = cellRand(Math.floor(i / 4), 37) < 0.3;
    strip.fill(c, deck, c, deck + 1, 0.32, OCHRE);
    plot(strip, ctx, c, deck, '=', 0.75, RED, 0.9); plot(strip, ctx, c, deck + 1, x % 3 ? '▒' : '|', 0.6, OCHRE, 0.85);
    if (c % 2 === 0) plot(strip, ctx, c, deck - 1, '\'', 0.5, VIOLET, 0.7);
    const arch = deck + 2 + Math.round(6 * u * (1 - Math.sin((Math.PI * Math.max(0, x - 1.5)) / (wide - 2))) ** 1.5), pier = x < 2;
    for (let r = deck + 2; r <= crest[c] + (pier ? 1 : 0); r++) {
      if (bank) { strip.fill(c, r, c, r, 0.28, VIOLET); if (cellRand(c * 37 + r, 38) < 0.45) plot(strip, ctx, c, r, (r - deck) % 3 ? '.' : '_', 0.5, VIOLET, 0.7); continue; }
      if (!pier && r > arch) break;
      strip.fill(c, r, c, r, 0.3, OCHRE);
      if (pier) plot(strip, ctx, c, r, '|', 0.7, OCHRE, 0.85);
      else if (r === arch) plot(strip, ctx, c, r, x < wide * 0.3 ? '/' : x > wide * 0.75 ? '\\' : '_', 0.7, OCHRE, 0.85);
      else if (cellRand(c * 37 + r, 39) < 0.5) plot(strip, ctx, c, r, '░', 0.45, OCHRE, 0.7);
    }
    if (bank && x === 4 && i % 4 === 3) { // a water tower beside the line
      for (let k = 1; k <= 9; k++) { plot(strip, ctx, c + k % 2, deck - k, k % 2 ? '/' : '\\', 0.6, VIOLET, 0.8); plot(strip, ctx, c + 5 - (k % 2), deck - k, k % 2 ? '\\' : '/', 0.6, VIOLET, 0.8); }
      sprite(strip, ctx, c - 1, deck - 14, ['  _▲_  ', ' /===\\ ', '(▒▒▒▒▒)', '(▒▒▒▒▒)', '(=====)'], { ink: 0.7, hue: RED, tint: 0.85, solid: 0.3 });
    }
    if (bank && x === 4 && i % 4 === 1) {
      sprite(strip, ctx, c, deck - 6, ['  ____  ', ' /====\\ ', '|■|■|■|', '|_____|', '  | |  ', '  | |  '], { ink: 0.7, hue: VIOLET, tint: 0.85, solid: 0.3 });
      for (let k = 2; k <= 8; k++) plot(strip, ctx, c + 12, deck - k, '|', 0.65, VIOLET, 0.8);
      railSignals.push(strip.wrap(c + 12), deck - 9);
    }
  }
}

// a windmill: a tapering tower with a cap and a door; a live function turns its sails round the hub
function windmill(strip, ctx, c, b, h) {
  for (let k = 0; k <= h; k++) {
    const half = Math.round(2 + 3 * (1 - k / h)), r = b - k;
    strip.fill(c - half, r, c + half, r, 0.3, OCHRE);
    plot(strip, ctx, c - half, r, '/', 0.7, OCHRE, 0.9); plot(strip, ctx, c + half, r, '\\', 0.7, OCHRE, 0.9);
    if (k % 5 === 3) plot(strip, ctx, c, r, '■', 0.6, VIOLET, 0.85);
  }
  sprite(strip, ctx, c - 3, b - h - 3, ['  ___  ', ' /▒▒▒\\ ', '/▒▒▒▒▒\\'], { ink: 0.7, hue: RED, tint: 0.9, solid: 0.3 });
  mills.push(strip.wrap(c), b - h - 1, Math.round(h * 0.7));
}

// a signpost: a post with two boards that point opposite ways
function signpost(strip, ctx, c, b, h) {
  for (let r = b - h; r <= b; r++) plot(strip, ctx, c, r, '|', 0.75, OCHRE, 0.85);
  sprite(strip, ctx, c - 8, b - h + 1, ['<▒▒▒▒▒▒▒|'], { ink: 0.75, hue: RED, tint: 0.9, solid: 0.32 });
  sprite(strip, ctx, c, b - h + 4, ['|▒▒▒▒▒▒▒▒▒>'], { ink: 0.75, hue: TEAL, tint: 0.9, solid: 0.32 });
  sprite(strip, ctx, c - 6, b - h + 7, ['<▒▒▒▒▒|'], { ink: 0.75, hue: VIOLET, tint: 0.9, solid: 0.32 });
}

// a stone pine: a bare leaning trunk under a wide flat crown
function pine(strip, ctx, c, b, h, wide) {
  const deep = Math.max(3, Math.round(h * 0.22)), top = b - h;
  for (let k = 0; k < h - deep; k++) plot(strip, ctx, c + Math.round(k * 0.12), b - k, k % 5 === 4 ? '{' : '|', 0.75, OCHRE, 0.85);
  const mid = c + Math.round((h - deep) * 0.12);
  for (let k = 0; k <= deep; k++) {
    const half = Math.round(wide * Math.sqrt(1 - ((k - deep * 0.6) / (deep * 0.62 + 0.5)) ** 2 * 0.9) * (k > deep * 0.6 ? 0.9 : 1)), r = top + k;
    strip.fill(mid - half, r, mid + half, r, 0.3, TEAL);
    for (let q = mid - half + 1; q < mid + half; q++) plot(strip, ctx, q, r, cellRand(q * 31 + r, 19) < 0.6 ? '▒' : '░', 0.55, TEAL, 0.8);
    plot(strip, ctx, mid - half, r, '(', 0.7, TEAL, 0.9); plot(strip, ctx, mid + half, r, ')', 0.7, TEAL, 0.9);
  }
}

// a flag mast over a kiosk: a tall pole with a banner, and a line of pennants down to the ground
function flagmast(strip, ctx, c, b, h) {
  for (let r = b - h; r <= b; r++) plot(strip, ctx, c, r, '|', 0.75, VIOLET, 0.85);
  sprite(strip, ctx, c + 1, b - h, ['▒▒▒▒▒▒▒▒>', '▓▓▓▓▓▓▓> ', '▒▒▒▒▒▒>  '], { ink: 0.75, hue: RED, tint: 0.9, solid: 0.3 });
  for (let q = 1; q < h * 0.7; q++) plot(strip, ctx, c - q, b - h + 4 + Math.round(q / 0.7), q % 3 ? '\\' : '▼', 0.7, q % 3 ? VIOLET : HUES[(q / 3) & 3], 0.9);
  sprite(strip, ctx, c + 3, b - 5, [' _______ ', '/▒▓▒▓▒▓▒\\', '|  ___  |', '| |   | |', '|_|___|_|'], { ink: 0.75, hue: TEAL, tint: 0.9, solid: 0.3 });
}

function paintRoad(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.82);
  roadRow = base + 3;
  const crest = ground(strip, ctx, { row: base, bumps: 1.4, size: 26, seed: 45, ink: 0.55, hue: OCHRE, tint: 0.6, solid: 0.26, fade: 24, texture: 0.55, floor: 0.5, glyphs: '.,·:\'' });
  for (let c = 0; c < strip.period; c++) { plot(strip, ctx, c, roadRow + 2, '_', 0.6, VIOLET, 0.7); if (c % 6 < 3) plot(strip, ctx, c, roadRow + 1, '-', 0.5, VIOLET, 0.6); }
  mills = []; posts = []; roadBurners = [];
  scatter(strip, 47, Math.round(46 * u), Math.round(70 * u), (c, n, rnd) => {
    const b = crest[c], h = Math.round((38 + 10 * rnd) * u), kind = n % 7;
    if (kind === 0) {
      const rad = Math.round(11 * u), foot = balloon(strip, ctx, c, b - h + rad, rad, HUES[n % 4], HUES[(n + 1) % 4], roadBurners);
      for (let r = foot + 1; r < b; r++) if ((r - foot) % 2) plot(strip, ctx, c + Math.round(((r - foot) * 5) / (b - foot)), r, '\\', 0.5, OCHRE, 0.7);
    } else if (kind === 1) for (let k = 0; k < 3; k++) cypress(strip, ctx, c + k * Math.round(6 * u) + (k & 1), b + 1 + (k & 1), Math.round(h * (0.62 + 0.38 * cellRand(n * 3 + k, 48))));
    else if (kind === 2) windmill(strip, ctx, c, b, Math.round(h * 0.6));
    else if (kind === 3) {
      const w = Math.round((24 + 6 * rnd) * u);
      house(strip, ctx, c, b, w, Math.round(h * 0.3), VIOLET, posts);
      for (let k = 1; k <= 5; k++) plot(strip, ctx, c + w + 2, b - Math.round(h * 0.3) + k - 2, k === 1 ? '_' : '|', 0.7, OCHRE, 0.85);
      sprite(strip, ctx, c + w + 3, b - Math.round(h * 0.3), ['(▒)'], { ink: 0.75, hue: RED, tint: 0.9, solid: 0.3 });
    } else if (kind === 4) signpost(strip, ctx, c, b, Math.round(h * 0.42));
    else if (kind === 5) { pine(strip, ctx, c, b, h, Math.round(11 * u)); pine(strip, ctx, c + Math.round(13 * u), b + 1, Math.round(h * 0.7), Math.round(8 * u)); }
    else flagmast(strip, ctx, c, b, Math.round(h * 0.85));
  });
  scatter(strip, 53, 9, 22, (c, n, rnd) => {
    const r = crest[c] + 7 + Math.round(14 * u * rnd), tall = 2 + Math.round(3 * cellRand(n, 54));
    if (n % 3 === 0) sprite(strip, ctx, c, r - 1, ['_/▒\\_', '|___|'], { ink: 0.65, hue: HUES[n % 4], tint: 0.85, solid: 0.3 });
    else for (let k = 0; k < tall; k++) plot(strip, ctx, c, r - k, k === tall - 1 ? '*' : '|', 0.65, k === tall - 1 ? HUES[n % 4] : TEAL, 0.9);
  });
}

function paintPlatform(strip, ctx) {
  platformRow = ctx.ground;
  ground(strip, ctx, { row: platformRow, bumps: 0.6, size: 30, seed: 61, ink: 0.6, hue: VIOLET, tint: 0.6, solid: 0.3, fade: 12, texture: 0.7, floor: 0.6, glyphs: '.,·:_' });
  for (let c = 0; c < strip.period; c++) {
    plot(strip, ctx, c, platformRow + 1, c % 5 ? '=' : '+', 0.7, OCHRE, 0.8);
    plot(strip, ctx, c, platformRow + 5, '=', 0.8, RED, 0.85); plot(strip, ctx, c, platformRow + 7, '=', 0.8, RED, 0.85);
    if (c % 3 === 0) plot(strip, ctx, c, platformRow + 6, '|', 0.6, OCHRE, 0.7);
  }
  platformSignals = [];
  scatter(strip, 63, 34, 58, (c, n) => {
    const tall = 9 + (n % 3);
    for (let r = platformRow - tall + 1; r <= platformRow; r++) plot(strip, ctx, c, r, '|', 0.8, OCHRE, 0.9);
    if (n % 3 === 1) sprite(strip, ctx, c - 2, platformRow - tall - 2, [' ___ ', '(O-|)', ' --- '], { ink: 0.8, hue: TEAL, tint: 0.9, solid: 0.32 });
    else { plot(strip, ctx, c - 1, platformRow - tall, '_', 0.8, OCHRE, 0.9); plot(strip, ctx, c + 1, platformRow - tall, '_', 0.8, OCHRE, 0.9); platformSignals.push(strip.wrap(c - 2), platformRow - tall + 1, strip.wrap(c + 2), platformRow - tall + 1); }
  });
  scatter(strip, 67, 9, 22, (c, n, rnd) => {
    const art = WAITING[Math.floor(cellRand(n, 68) * WAITING.length)];
    sprite(strip, ctx, c, platformRow + 1 + Math.round(2 * rnd) - art.length, art, { ink: 0.75, hue: HUES[(n + 1) % 4], tint: 0.9, solid: 0.32 });
  });
}

// the glow of the burners of a list of balloons
function glow(live, ctx, list) {
  for (let k = 0; k < list.length; k += 2) plot(live, ctx, list[k], list[k + 1], '▲', 0.8, OCHRE, 1, ctx.still ? 0.3 : 0.2 + 0.3 * Math.max(0, Math.sin(ctx.time * 0.9 + list[k])));
}

// a list of lamps and signals: gold at rest, green for a moment after a finished entry, Check or Reveal
function lampsOf(live, ctx, list) {
  const on = signalAge < SIGNAL_LIFE ? 1 - signalAge / SIGNAL_LIFE : 0;
  for (let k = 0; k < list.length; k += 2) plot(live, ctx, list[k], list[k + 1], '●', 0.85, on > 0 ? TEAL : OCHRE, 1, (ctx.dark ? 0.3 : 0.22) + 0.5 * on + 0.2 * ctx.solved);
}

function livePeaks(live, ctx) {
  for (let k = 0; k < homes.length; k += 2) if (ctx.solved < 0.5 && Math.sin(ctx.time * 0.03 + cellRand(homes[k] * 31 + homes[k + 1], 71) * 6.28) < -0.2) plot(live, ctx, homes[k], homes[k + 1], '·', 0.3, OCHRE, 0.4);
  glow(live, ctx, farBurners);
}

function liveHills(live, ctx) {
  for (let k = 0; k < panes.length; k += 2) if (ctx.solved < 0.5 && Math.sin(ctx.time * 0.05 + cellRand(panes[k] * 97 + panes[k + 1], 61) * 6.28) < -0.1) plot(live, ctx, panes[k], panes[k + 1], '·', 0.4, VIOLET, 0.4);
  glow(live, ctx, hillBurners);
}

// the railway: light on the water, the signals, and the train with its steam
function liveRail(live, ctx) {
  const t = ctx.time;
  lampsOf(live, ctx, railSignals);
  if (ctx.still) return;
  for (let k = 0; k < glints.length; k += 2) { const e = Math.sin(t * 0.5 + glints[k] * 1.7); if (e > 0.3) plot(live, ctx, glints[k] + Math.round(t * 0.4), glints[k + 1], e > 0.8 ? '=' : '~', 0.55, OCHRE, 0.8, e > 0.8 ? 0.2 : 0); }
  const head = Math.floor(t * 7) % live.period;
  for (let car = 0; car < 5; car++) {
    const art = car ? COACH : ENGINE, c0 = head - car * 13;
    for (let k = 0; k < 4; k++) for (let j = 0; j < art[k].length; j++) if (art[k][j] !== ' ') plot(live, ctx, c0 + j, deckRow - 4 + k, art[k][j], 0.85, art[k][j] === '▒' ? OCHRE : RED, 0.95, art[k][j] === '▒' ? 0.15 : 0);
  }
  for (let k = 0; k < 16; k++) plot(live, ctx, head + 9 - k * 3 - Math.floor((t * 7) % 3), deckRow - 5 - Math.round(Math.sqrt(k) * 1.4 + Math.sin(k + t)), k < 4 ? 'o' : k < 10 ? '∘' : '·', 0.6 - k * 0.03, VIOLET, 0.4);
}

// the road: the lit windows of the inn, the sails of the windmills, the bus
function liveRoad(live, ctx) {
  const t = ctx.time;
  for (let k = 0; k < posts.length; k += 2) plot(live, ctx, posts[k], posts[k + 1], '■', 0.75, OCHRE, 0.95, (ctx.dark ? 0.25 : 0.18) + 0.25 * ctx.solved);
  glow(live, ctx, roadBurners);
  for (let k = 0; k < mills.length; k += 3) {
    for (let s = 0; s < 4; s++) {
      const a = (ctx.still ? 0.5 : t * 0.22) + k + (s * Math.PI) / 2, dx = Math.cos(a), dy = Math.sin(a);
      const ch = Math.abs(dx) > 0.92 ? '-' : Math.abs(dy) > 0.92 ? '|' : dx * dy > 0 ? '/' : '\\';
      for (let q = 1; q <= mills[k + 2]; q++) {
        const c = mills[k] + Math.round(dx * q), r = mills[k + 1] - Math.round(dy * q);
        plot(live, ctx, c, r, ch, 0.85, VIOLET, 0.95);
        if (q > 2) plot(live, ctx, c + Math.round(-dy * 1.4), r - Math.round(dx * 1.4), '#', 0.65, RED, 0.85);
      }
    }
    plot(live, ctx, mills[k], mills[k + 1], '●', 0.85, RED, 1, 0.2);
  }
  if (ctx.still) return;
  const c = Math.floor(t * 2.6) % live.period;
  for (let k = 0; k < 4; k++) for (let j = 0; j < BUS[k].length; j++) if (BUS[k][j] !== ' ') plot(live, ctx, c + j, roadRow - 2 + k, BUS[k][j], 0.85, BUS[k][j] === '▒' ? OCHRE : TEAL, 0.95, BUS[k][j] === '▒' ? 0.12 : 0);
}

function livePlatform(live, ctx) {
  lampsOf(live, ctx, platformSignals);
}

// the sky: the rays of the sun at and after a solve, and the plane with its contrail
function liveSky(live, ctx) {
  const burst = breakAge < BREAK_LIFE ? Math.sin((Math.PI * breakAge) / BREAK_LIFE) : 0, rays = burst + 0.35 * ctx.solved;
  if (rays > 0.02) {
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * TAU + 0.2, reach = (10 + 6 * (k % 3)) * (0.5 + 0.9 * rays);
      for (let q = 7; q < reach; q++) plot(live, ctx, sun.c + Math.round(Math.cos(a) * q * 1.5), sun.r + Math.round(Math.sin(a) * q), q % 3 ? '·' : '+', 0.6 * rays, OCHRE, 0.9, 0.5 * rays * (1 - q / reach));
    }
  }
  if (ctx.still || runAge >= runLife) return;
  const u = runAge / runLife, env = smooth(0, 0.05, u) * smooth(1, 0.95, u), c = live.col(u * (ctx.width + 300) - 150), r = ctx.top + 2 + Math.round(3 * u), bright = runLife < RUN_LIFE;
  for (let k = 0; k < 2; k++) for (let j = 0; j < PLANE[k].length; j++) if (PLANE[k][j] !== ' ') plot(live, ctx, c + j, r + k, PLANE[k][j], 0.7 * env, RED, 0.9 * env, bright ? 0.4 * env : 0);
  for (let q = 1; q < 70; q++) plot(live, ctx, c - q, r + 1 - Math.round(q * 0.04), q % 5 ? '-' : '~', (bright ? 0.7 : 0.5) * env * (1 - q / 70), bright ? OCHRE : TEAL, 0.6, bright ? 0.3 * (1 - q / 70) : 0);
}

/**
 * The scene of Travel.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'mood-travel',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'peaks', depth: 0.12, period: PERIOD.peaks, paint: paintPeaks, live: livePeaks },
    { id: 'hills', depth: 0.34, period: PERIOD.hills, paint: paintHills, live: liveHills },
    { id: 'rail', depth: 0.6, period: PERIOD.rail, paint: paintRail, live: liveRail },
    { id: 'road', depth: 0.82, period: PERIOD.road, paint: paintRoad, live: liveRoad },
    { id: 'platform', depth: 1, period: PERIOD.platform, paint: paintPlatform, live: livePlatform },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    const y = yOf(ctx, platformRow - 2);
    if (kind === 'type') for (let k = 0; k < 5; k++) ctx.emit({ kind: 'steam', x: (Number.isFinite(d.x) ? d.x : ctx.width / 2) + (k - 2) * ctx.cell * 0.8, y: y - k * 3, life: 0, span: 1.1 + 0.1 * k });
    else if (kind === 'word') { signalAge = 0; const x = ctx.width * (0.2 + 0.6 * cellRand(++seq, 5)); for (let k = 0; k < 9; k++) ctx.emit({ kind: 'bird', x: x + (k - 4) * 9, y: y - 10 - 5 * Math.abs(k - 4), vx: 24 + 3 * k, vy: -26 - cellRand(seq + k, 6) * 12, ph: k, life: 0, span: 9 }); }
    else if (kind === 'check' || kind === 'reveal') signalAge = 0;
    else if (kind === 'solve') { breakAge = 0; burstAt = 0; signalAge = 0; runAge = 0; runLife = FAST_RUN; }
  },

  busy: () => signalAge < SIGNAL_LIFE || breakAge < BREAK_LIFE || runAge < runLife,

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time;
    signalAge += dt; breakAge += dt; runAge += dt;
    if (ctx.still) return;
    if (runAge > runLife && t >= runAt) { runAge = 0; runLife = RUN_LIFE; runCount++; runAt = t + EVENT_EVERY * (0.7 + 0.6 * cellRand(runCount, 9)); }
    // the balloons of a solve: they rise from the valley floor all the way across
    if (breakAge < BREAK_LIFE && breakAge >= burstAt) {
      burstAt = breakAge + 0.08;
      for (let i = 0; i < 8; i++) { const k = ++seq; ctx.emit({ kind: 'balloon', x: cellRand(k, 1) * ctx.width, y: ctx.height * (0.1 + 0.9 * cellRand(k, 2)), vy: -(40 + cellRand(k, 3) * 70), ph: cellRand(k, 4) * TAU, hue: HUES[k & 3], life: 0, span: 6 }); }
    }
  },

  particles: {
    max: MAX_BIRDS,
    rate: 0.5,
    spawn(ctx) {
      const n = ++spawned, first = spawned <= MAX_BIRDS;
      return { kind: 'bird', x: first ? cellRand(n, 1) * ctx.width : -6, y: yOf(ctx, ctx.top) + cellRand(n, 2) * ctx.height * 0.5, vx: 9 + cellRand(n, 3) * 9, vy: 0, ph: cellRand(n, 4) * TAU, life: 0, span: 400 };
    },
    step(p, dt, ctx) {
      p.life += dt;
      if (p.kind === 'steam') { p.y -= 12 * dt; p.x += 5 * dt; }
      else if (p.kind === 'balloon') { p.y += p.vy * dt; p.x += Math.sin(p.life * 1.3 + p.ph) * 8 * dt; }
      else { p.x += p.vx * dt; p.y += (p.vy + Math.sin(p.life * 0.6 + p.ph) * 4) * dt; p.vy *= 1 - 0.6 * dt; }
      return p.life < p.span && p.x < ctx.width + 8 && p.y > -8;
    },
    sprite(p, ctx) {
      const f = p.life / p.span;
      if (p.kind === 'steam') return [f < 0.35 ? '°' : f < 0.7 ? '∘' : '·', 0.75 * (1 - f), 0.5, 0.1, VIOLET];
      if (p.kind === 'balloon') return [p.life % 1.6 < 0.8 ? '●' : 'O', 0.8 * (1 - smooth(0.7, 1, f)), 0.95, ctx.dark ? 0.35 : 0.2, p.hue];
      return [Math.floor(p.life * 2 + p.ph) % 2 ? '^' : '~', 0.5, 0.8, 0, VIOLET];
    },
  },
};
