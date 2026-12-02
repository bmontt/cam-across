// ── mood-sport ── a sports park on a match night, seen from the side in six layers ───────────────
// One place from the stars down to the running track. The sky holds stars, a pale moon and thin cloud; now
// and then an airship crosses it. Far back stand low hills, a town and the small floodlight masts of other
// grounds. In front of them lies the arena quarter: the great stadium from outside, a bowl of ribs and
// rings with heads along its rim and four lamp towers, a domed hall, and low buildings whose windows light
// and go dark. Nearer, behind the far touchline, stand the stands: a roofed grandstand, an open terrace
// that climbs in steps and a clubhouse with a clock, each with a crowd of small dots in the four accents
// that sparkles with camera flashes and now and then does a slow wave. Then the pitch: mown stripes, a
// touchline, goals with nets, dugouts, players of two teams who run about with a ball, a scoreboard on
// posts that counts the finished entries, and floodlight masts that rise a third of the page and throw
// pale cones. At the front, the track: advertising boards, hurdles, cones, a podium, photographers and
// officials, and a runner who passes along the lanes. Every layer drifts sideways at its own speed, the
// far ones slowest, and wraps. A typed letter bounces a ball on the boards under its column, a finished
// entry scores and runs a quick wave through the crowd, Check and Reveal flare the floodlights, and a solve
// throws confetti in all four accents over the whole sky, flares the lamps and makes the whole crowd jump;
// some of the crowd stays on its feet. Reduced motion shows the lit park without drift.
import { cellRand } from '../ascii.js';
import { smooth, plot, baseRow, unit, ridge, ground, skyline, treeline, scatter, stars, celestial, haze, erase, sprite, yOf } from './kit.js';

const GREEN = 0.2, ORANGE = 0.5, BLUE = 0.7, OCHRE = 0.9; // the accents of the day
const HUES = [GREEN, ORANGE, BLUE, OCHRE];
const TAU = Math.PI * 2;
const BALL_LIFE = 0.9, WAVE_LIFE = 1.4, FLARE_LIFE = 2.6, RUN_LIFE = 46, EVENT_EVERY = 72, SLOW_WAVE = 34, WAVE_EVERY = 58; // seconds
const MAX_MOTES = 50;
const PERIOD = { far: 520, arena: 500, stands: 470, pitch: 430, track: 390 }; // the least width of each strip in cells
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111']; // 3 x 5 bits each
const CONFETTI = ['*', '+', '◆', '=', 'x', '▲', '●'];
const AIRSHIP = ['    _________    ', ' _(▒▒▒▒▒▒▒▒▒▒▒)_>', '    \'-o---o-\'    '];
const PLAYER = [['  o  ', ' /▓\\ ', '  ▓  ', ' / \\ '], ['  o  ', ' \\▓/ ', '  ▓  ', '  |\\ ']]; // the two steps of a player
const RUNNER = [['   o ', ' /▓▓-', '  ▓  ', ' / \\ ', '/   >'], ['   o ', ' -▓▓\\', '  ▓  ', '  |\\ ', '  | >']]; // the two strides of the runner
const KIT = [ // small things that stand on the pitch
  ['▲'], [' ▲ ', '▲ ▲'], ['(oo)', '(ooo)'], ['_____', '|▒|▒|'], ['|>', '| '], [' __ ', '[▓▓]', ' || '],
];
const TRACKSIDE = [ // things and people that stand on the track
  ['_______', '|-----|', '|     |', '|     |'],
  ['  ▲  ', ' /▲\\ ', '/_▲_\\'],
  ['    _____    ', ' ___| 1 |___ ', '| 2 |   | 3 |', '|   |   |   |', '|___|___|___|'],
  ['   o   ', '[O]▓\\  ', '   ▓▓  ', '   ▓▓\\ ', '  /   \\'],
  ['  o   ', ' /▓\\|>', '  ▓ | ', '  ▓ | ', ' / \\| '],
  ['\\ o /', ' \\▓/ ', '  ▓  ', '  ▓  ', ' / \\ '],
  [' _______ ', '|=======|', '|       |', '|       |'],
  ['  o  ', ' /▓[O', '  ▓  ', '  ▓  ', ' / \\ '],
  ['  ___  ', ' (ooo) ', '(ooooo)', '|_____|'],
];

let seq = 0, spawned = 0, ballAge = 9, ballX = 0, flareAge = 9, burstAt = 0, runAge = 99, runAt = 30, runCount = 0, goals = 0;
let wave = null, waveAt = 20, waves = 0, standLive = null;
let homes = [], panes = [], rim = [], banks = [], crowd = [], roofLamps = [], lamps = [], boards = [], players = [], flags = [], pitchRow = 0, trackRow = 0;

// a walled body: a wash with side walls and a top line
function block(strip, ctx, c0, top, c1, base, hue, solid, ink, tint) {
  strip.fill(c0, top, c1, base, solid, hue);
  for (let r = top + 1; r <= base; r++) { plot(strip, ctx, c0, r, '|', ink, hue, tint); plot(strip, ctx, c1, r, '|', ink, hue, tint); }
  for (let c = c0; c <= c1; c++) plot(strip, ctx, c, top, '_', ink, hue, tint);
}

// a lattice mast with a bank of lamps `wide` cells across at its top; the lamps go to `list` for a live function
function mast(strip, ctx, c, b, h, wide, list) {
  const top = b - h, half = wide >> 1, deep = wide < 5 ? 1 : wide < 7 ? 2 : 3;
  celestial(strip, ctx, { c, r: top + 1, radius: 0.4, hue: OCHRE, hot: 0.3, glyph: '■', halo: 3 + wide * 0.6 });
  for (let r = top + deep; r <= b; r++) {
    if (wide < 5) { plot(strip, ctx, c, r, (b - r) % 3 ? '|' : 'X', 0.6, OCHRE, 0.8); continue; }
    plot(strip, ctx, c - 1, r, '|', 0.7, OCHRE, 0.85); plot(strip, ctx, c + 1, r, '|', 0.7, OCHRE, 0.85); plot(strip, ctx, c, r, (b - r) % 2 ? '/' : '\\', 0.5, OCHRE, 0.75);
  }
  for (let r = top; r < top + deep; r++) {
    strip.fill(c - half, r, c + half, r, 0.2, OCHRE);
    for (let q = c - half; q <= c + half; q++) { plot(strip, ctx, q, r, '●', 0.8, OCHRE, 0.95, 0.3); list.push(strip.wrap(q), r); }
  }
}

function paintSky(strip, ctx) {
  const horizon = baseRow(ctx, 0.12);
  stars(strip, ctx, { r0: ctx.top, r1: horizon - 3, density: 0.03, seed: 3, ink: 0.45, hue: BLUE });
  haze(strip, ctx, { r0: ctx.top + 5, r1: ctx.top + 12, density: 0.3, seed: 4, ink: 0.35, hue: ORANGE, run: [8, 26] });
  celestial(strip, ctx, { c: Math.round(ctx.cols * 0.34), r: ctx.top + 5, radius: Math.round(4 * unit(ctx)), hue: OCHRE, hot: ctx.dark ? 0.25 : 0.35, halo: 6 });
}

function paintFar(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.12), small = [];
  const crest = ridge(strip, ctx, { base: base + 2, height: 7 * u, size: 46, seed: 11, ink: 0.4, hue: BLUE, tint: 0.6, solid: 0.15, fade: 30, texture: 0.4, glyphs: ':.·' });
  homes = skyline(strip, ctx, { base: crest, seed: 13, width: [4, 10], height: [3, Math.round(11 * u)], gap: [0, 6], roofs: ['flat', 'pitched', 'flat', 'stepped'], ink: 0.45, hue: BLUE, tint: 0.65, solid: 0.16, antenna: 0.3, window: { hue: OCHRE, lit: 0.3, hot: 0.12, pitch: 2 } }).windows;
  scatter(strip, 15, 60, 130, (c, n, rnd) => mast(strip, ctx, c, crest[c], Math.round((12 + 6 * rnd) * u), 3, small));
}

// the great stadium from outside: a bowl that widens upward, ribs and rings, arches at its foot, heads along the rim and four lamp towers
function bowl(strip, ctx, c, base, w, h) {
  const mid = c + (w >> 1), tall = Math.round(h * 0.55), ring = Math.max(3, Math.round(h / 4));
  erase(strip, c - 5, base - h - tall - 4, c + w + 5, base);
  let half = w >> 1;
  for (let k = 0; k <= h; k++) {
    half = Math.round((w / 2) * (0.86 + 0.14 * (k / h))); const r = base - k;
    strip.fill(mid - half, r, mid + half, r, 0.24, ORANGE);
    for (let q = mid - half + 1; q < mid + half; q++) {
      if (k === h) plot(strip, ctx, q, r, '_', 0.65, ORANGE, 0.85);
      else if (k % ring === ring - 1) plot(strip, ctx, q, r, '=', 0.45, ORANGE, 0.7);
      else if (k < 2) plot(strip, ctx, q, r, (q - mid + 400) % 6 === 0 ? '(' : (q - mid + 400) % 6 === 3 ? ')' : ' ', 0.55, ORANGE, 0.75);
      else if ((q - mid + 400) % 5 === 0) plot(strip, ctx, q, r, '╎', 0.45, ORANGE, 0.6);
    }
    plot(strip, ctx, mid - half, r, '\\', 0.65, ORANGE, 0.85); plot(strip, ctx, mid + half, r, '/', 0.65, ORANGE, 0.85);
  }
  for (let q = mid - half + 2; q < mid + half - 1; q++) {
    if (cellRand(q, 25) > 0.7) continue;
    const hue = HUES[Math.floor(cellRand(q, 26) * 4)];
    rim.push(strip.wrap(q), base - h - 1, hue); plot(strip, ctx, q, base - h - 1, '•', 0.6, hue, 0.85);
  }
  for (const f of [0.06, 0.35, 0.65, 0.94]) mast(strip, ctx, mid - half + Math.round(2 * half * f), base - h - 1, tall, 5, banks);
  for (let q = mid - half + 9; q < mid + half - 8; q += 11) { plot(strip, ctx, q, base - h - 2, '|', 0.55, ORANGE, 0.8); plot(strip, ctx, q, base - h - 3, '|', 0.55, ORANGE, 0.8); plot(strip, ctx, q + 1, base - h - 3, '>', 0.65, HUES[(q >> 2) & 3], 0.9); }
}

// a domed hall: a drum with a band of windows under a low dome with a lantern
function dome(strip, ctx, c, base, w, h) {
  const c1 = c + w - 1, mid = c + (w >> 1), top = base - h, rise = Math.round(w / 4);
  erase(strip, c - 1, top - rise - 4, c1 + 1, base);
  block(strip, ctx, c, top, c1, base, GREEN, 0.24, 0.6, 0.8);
  for (let k = 1; k <= rise; k++) {
    const half = Math.round((w / 2) * Math.sqrt(1 - (k / (rise + 0.5)) ** 2));
    strip.fill(mid - half, top - k, mid + half, top - k, 0.24, GREEN);
    plot(strip, ctx, mid - half, top - k, '(', 0.6, GREEN, 0.8); plot(strip, ctx, mid + half, top - k, ')', 0.6, GREEN, 0.8);
    if (k % 3 === 0) for (let q = mid - half + 2; q < mid + half - 1; q += 2) plot(strip, ctx, q, top - k, '-', 0.4, GREEN, 0.6);
  }
  for (let k = 1; k <= 3; k++) plot(strip, ctx, mid, top - rise - k, k === 3 ? '^' : '|', 0.7, OCHRE, 0.9, k === 3 ? 0.3 : 0);
  for (let q = c + 2; q < c1 - 1; q += 3) { panes.push(strip.wrap(q), top + 2); plot(strip, ctx, q, top + 2, '■', 0.7, OCHRE, 0.9, 0.2); }
  for (let q = c + 3; q < c1 - 1; q += 4) for (let r = top + 4; r <= base; r++) plot(strip, ctx, q, r, '|', 0.45, GREEN, 0.6);
}

function paintArena(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.34), span = strip.period;
  const crest = ground(strip, ctx, { row: base + 1, bumps: 1, size: 30, seed: 21, ink: 0.5, hue: ORANGE, tint: 0.6, solid: 0.2, fade: 34, texture: 0.5, floor: 0.4, glyphs: '.,·:' });
  panes = skyline(strip, ctx, { base: crest, seed: 23, width: [Math.round(8 * u), Math.round(16 * u)], height: [Math.round(5 * u), Math.round(15 * u)], gap: [2, 9], roofs: ['flat', 'pitched', 'flat', 'stepped'], ink: 0.55, hue: BLUE, tint: 0.75, solid: 0.22, antenna: 0.3, window: { hue: OCHRE, lit: 0.45, hot: ctx.dark ? 0.2 : 0.16, pitch: 2 } }).windows;
  rim = []; banks = [];
  bowl(strip, ctx, Math.round(span * 0.07), base, Math.round(96 * u), Math.round(17 * u));
  dome(strip, ctx, Math.round(span * 0.6), base, Math.round(44 * u), Math.round(9 * u));
}

// the people of a stand in the cells c0 to c1 of row r, with aisles; they go to `crowd` as column, row and accent
function seat(strip, ctx, c0, c1, r, c) {
  for (let q = c0; q <= c1; q++) {
    if ((q - c) % 11 === 5) { plot(strip, ctx, q, r, '|', 0.4, BLUE, 0.55); continue; }
    const v = cellRand(q * 53 + r, 35);
    if (v > 0.84) continue;
    const hue = HUES[Math.floor(v * 97) & 3];
    crowd.push(strip.wrap(q), r, hue); plot(strip, ctx, q, r, v < 0.4 ? '•' : 'o', 0.6, hue, 0.85);
  }
}

// a grandstand: rows of people under a roof on posts, with roof lamps, flags and boards along its foot
function grandstand(strip, ctx, c, b, w, h) {
  const c1 = c + w - 1, top = b - h;
  erase(strip, c - 3, top - 4, c1 + 3, b);
  strip.fill(c, top + 2, c1, b, 0.26, BLUE);
  for (let r = top + 3; r <= b - 2; r++) seat(strip, ctx, c + 1, c1 - 1, r, c);
  for (let q = c; q <= c1; q++) { plot(strip, ctx, q, b - 1, '▒', 0.6, HUES[Math.floor((q - c) / 7) & 3], 0.85); plot(strip, ctx, q, b, '_', 0.6, BLUE, 0.8); }
  for (let q = c - 3; q <= c1 + 3; q++) { strip.fill(q, top, q, top + 1, 0.3, BLUE); plot(strip, ctx, q, top + 1, '=', 0.7, OCHRE, 0.9); plot(strip, ctx, q, top, (q - c) % 2 ? '/' : '\\', 0.55, BLUE, 0.8); }
  for (let q = c; q <= c1; q += Math.round((w - 1) / 3)) for (let r = top + 2; r <= b; r++) plot(strip, ctx, q, r, '|', 0.65, BLUE, 0.85);
  for (let q = c + 4; q < c1 - 2; q += 7) { roofLamps.push(strip.wrap(q), top + 2); plot(strip, ctx, q, top + 2, '▼', 0.8, OCHRE, 0.95, 0.25); }
  for (let q = c + 2; q < c1; q += 13) { plot(strip, ctx, q, top - 1, '|', 0.6, BLUE, 0.8); plot(strip, ctx, q, top - 2, '|', 0.6, BLUE, 0.8); plot(strip, ctx, q + 1, top - 2, '>', 0.7, HUES[(q >> 3) & 3], 0.9); }
}

// an open terrace seen from its end: steps that climb to a back wall on struts, with people on every step
function terrace(strip, ctx, c, b, w, h, flip) {
  const at = (q) => (flip ? c + w - 1 - q : c + q);
  erase(strip, c - 1, b - h - 2, c + w, b);
  for (let k = 0; k < h; k++) {
    const from = Math.round((k * (w - 4)) / h), r = b - k;
    for (let q = from; q < w; q++) strip.fill(at(q), r, at(q), r, 0.26, BLUE);
    plot(strip, ctx, at(from), r, '_', 0.65, BLUE, 0.85);
    if (k) for (let q = from + 1; q < Math.round(((k + 1) * (w - 4)) / h) + 1; q++) {
      const v = cellRand(q * 53 + r, 36), hue = HUES[Math.floor(v * 97) & 3];
      if (v < 0.86) { crowd.push(strip.wrap(at(q)), r - 1, hue); plot(strip, ctx, at(q), r - 1, v < 0.4 ? '•' : 'o', 0.6, hue, 0.85); }
    }
    if (k % 4 === 2) for (let q = Math.round(((k + 1) * (w - 4)) / h) + 2; q < w - 1; q += 2) plot(strip, ctx, at(q), r, k % 8 === 2 ? '/' : '\\', 0.4, BLUE, 0.6);
  }
  for (let r = b - h - 1; r <= b; r++) plot(strip, ctx, at(w - 1), r, '|', 0.65, BLUE, 0.85);
  for (let q = w - 5; q < w; q++) plot(strip, ctx, at(q), b - h - 1, '_', 0.65, BLUE, 0.85);
  plot(strip, ctx, at(w - 1), b - h - 2, '|', 0.6, BLUE, 0.8); plot(strip, ctx, at(w - 1) + 1, b - h - 2, '>', 0.7, ORANGE, 0.9);
}

// a clubhouse: a pitched roof over a veranda, and a clock tower at one end
function clubhouse(strip, ctx, c, b, w, h) {
  const c1 = c + w - 1, mid = c + (w >> 1), top = b - h, rise = Math.max(3, Math.round(w / 5));
  erase(strip, c - 2, top - rise - 1, c1 + 2, b);
  block(strip, ctx, c, top, c1, b, ORANGE, 0.26, 0.6, 0.8);
  for (let k = 0; k < rise; k++) {
    const half = Math.round((w / 2 + 1) * (1 - k / rise));
    strip.fill(mid - half, top - 1 - k, mid + half, top - 1 - k, 0.26, ORANGE);
    plot(strip, ctx, mid - half, top - 1 - k, '/', 0.65, ORANGE, 0.85); plot(strip, ctx, mid + half, top - 1 - k, '\\', 0.65, ORANGE, 0.85);
  }
  const tc = c + 3, tt = top - rise - Math.round(h * 0.9);
  block(strip, ctx, tc - 2, tt, tc + 2, top, ORANGE, 0.26, 0.6, 0.8);
  for (let k = 1; k <= 3; k++) { strip.fill(tc - 3 + k, tt - k, tc + 3 - k, tt - k, 0.26, ORANGE); plot(strip, ctx, tc - 3 + k, tt - k, k === 3 ? '^' : '/', 0.65, ORANGE, 0.85); if (k < 3) plot(strip, ctx, tc + 3 - k, tt - k, '\\', 0.65, ORANGE, 0.85); }
  plot(strip, ctx, tc, tt + 2, 'O', 0.85, OCHRE, 0.95, 0.25);
  for (let q = c + 2; q < c1 - 1; q += 4) { plot(strip, ctx, q, top + 2, '■', 0.7, OCHRE, 0.9, 0.15); for (let r = top + 4; r <= b; r++) plot(strip, ctx, q, r, '|', 0.5, ORANGE, 0.7); }
  for (let q = c - 1; q <= c1 + 1; q++) plot(strip, ctx, q, top + 3, '=', 0.55, ORANGE, 0.8);
}

function paintStands(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.6);
  const crest = ground(strip, ctx, { row: base, bumps: 1, size: 30, seed: 31, ink: 0.55, hue: GREEN, tint: 0.6, solid: 0.22, fade: 34, texture: 0.55, floor: 0.45, glyphs: '.,·:\'' });
  treeline(strip, ctx, { base: crest, seed: 33, spacing: [7, 24], height: [Math.round(8 * u), Math.round(20 * u)], kind: 'round', ink: 0.55, hue: GREEN, tint: 0.8, solid: 0.22 });
  crowd = []; roofLamps = [];
  scatter(strip, 37, Math.round(84 * u), Math.round(124 * u), (c, n, rnd) => {
    const b = crest[c];
    if (n % 3 === 0) grandstand(strip, ctx, c, b, Math.round((58 + 18 * rnd) * u), Math.round((27 + 6 * rnd) * u));
    else if (n % 3 === 1) terrace(strip, ctx, c, b, Math.round((46 + 16 * rnd) * u), Math.round((22 + 8 * rnd) * u), n % 2 === 1);
    else clubhouse(strip, ctx, c, b, Math.round((26 + 8 * rnd) * u), Math.round((10 + 3 * rnd) * u));
  });
}

// a goal seen at a slant: two posts, a bar, a net that falls to the back
function goal(strip, ctx, c, b, w, h) {
  for (let r = b - h; r <= b; r++) {
    const back = Math.round((r - (b - h)) * 0.6) + 2;
    for (let q = c + 1; q < c + w + back; q++) if (q !== c + w - 1 && (q + r) % 2) plot(strip, ctx, q, r, '#', 0.35, OCHRE, 0.4);
    plot(strip, ctx, c, r, '|', 0.85, OCHRE, 0.7, 0.2); plot(strip, ctx, c + w - 1, r, '|', 0.85, OCHRE, 0.7, 0.2); plot(strip, ctx, c + w - 1 + back, r, '\\', 0.5, OCHRE, 0.6);
  }
  for (let q = c; q < c + w; q++) plot(strip, ctx, q, b - h - 1, '_', 0.85, OCHRE, 0.7, 0.2);
}

// a dugout: a bench of people under a curved shelter
function dugout(strip, ctx, c, b, w) {
  sprite(strip, ctx, c, b - 4, [` ${'_'.repeat(w - 2)} `, `/${' '.repeat(w - 2)}|`, `|${' '.repeat(w - 2)}|`, `|${' '.repeat(w - 2)}|`, `|${'='.repeat(w - 2)}|`], { ink: 0.7, hue: BLUE, tint: 0.85, solid: 0.3 });
  for (let q = c + 2; q < c + w - 2; q += 2) { plot(strip, ctx, q, b - 2, 'o', 0.7, HUES[(q + c) & 3], 0.9); plot(strip, ctx, q, b - 1, '▓', 0.6, HUES[(q + c) & 3], 0.8); }
}

// a camera tower: a scaffold with a platform, a camera and its operator
function gantry(strip, ctx, c, b, h) {
  for (let r = b - h + 1; r <= b; r++) {
    plot(strip, ctx, c - 3, r, '|', 0.7, BLUE, 0.85); plot(strip, ctx, c + 3, r, '|', 0.7, BLUE, 0.85);
    if ((b - r) % 4 === 0) for (let q = c - 2; q <= c + 2; q++) plot(strip, ctx, q, r, '-', 0.55, BLUE, 0.75);
    else if ((b - r) % 4 === 2) for (let q = c - 2; q <= c + 2; q++) plot(strip, ctx, q, r, (q + r) % 2 ? '/' : '\\', 0.45, BLUE, 0.7);
  }
  sprite(strip, ctx, c - 6, b - h - 4, ['    o [▓▓]<', '   /▓\\  |  ', '    ▓   |  ', '|__/_\\__|__|', '============'], { ink: 0.75, hue: BLUE, tint: 0.9, solid: 0.3 });
  lamps.push(strip.wrap(c + 1), b - h - 5, 1);
}

// a ball-stop net: tall poles with a net between them
function netting(strip, ctx, c, b, w, h) {
  for (let q = c; q <= c + w; q++) {
    const pole = (q - c) % Math.round(w / 3) === 0;
    for (let r = b - h; r <= b; r++) if (pole) plot(strip, ctx, q, r, '|', 0.7, BLUE, 0.8); else if ((q + r) % 3 === 0) plot(strip, ctx, q, r, r === b - h ? '-' : '+', 0.32, BLUE, 0.5);
  }
}

// a scoreboard on two posts: a framed panel (a live function writes the score), a clock bar and lamps above it
function scoreboard(strip, ctx, c, b, w, h) {
  const tall = Math.max(9, Math.round(h * 0.34)), top = b - h, c1 = c + w - 1;
  for (let r = top + tall; r <= b; r++) { plot(strip, ctx, c + 3, r, '|', 0.7, BLUE, 0.85); plot(strip, ctx, c1 - 3, r, '|', 0.7, BLUE, 0.85); if ((b - r) % 6 === 3) for (let q = c + 4; q < c1 - 3; q++) plot(strip, ctx, q, r, (q + r) % 2 ? '/' : '\\', 0.4, BLUE, 0.65); }
  block(strip, ctx, c, top, c1, top + tall, BLUE, 0.34, 0.75, 0.9);
  for (let q = c + 1; q < c1; q++) { plot(strip, ctx, q, top + tall, '=', 0.7, BLUE, 0.9); plot(strip, ctx, q, top + tall - 1, (q - c) % 3 ? '-' : '·', 0.5, GREEN, 0.8); }
  for (let q = c + 3; q < c1 - 1; q += 5) { lamps.push(strip.wrap(q), top - 1, 1); plot(strip, ctx, q, top - 1, '▼', 0.8, OCHRE, 0.95, 0.25); }
  boards.push({ c: c + (w >> 1), r: top + 2, wide: w >= 22 ? 2 : 1 });
}

function paintPitch(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.82), head = [];
  pitchRow = base;
  const crest = ground(strip, ctx, { row: base, bumps: 1, size: 30, seed: 45, ink: 0.55, hue: GREEN, tint: 0.6, solid: 0.26, fade: 24, texture: 0.5, floor: 0.5, glyphs: '.,·:\'' });
  for (let c = 0; c < strip.period; c++) {
    if ((c >> 3) & 1) for (let r = crest[c] + 1; r < strip.rows; r += 2) plot(strip, ctx, c, r, '\'', 0.5, GREEN, 0.8);
    plot(strip, ctx, c, crest[c] + 3, '_', 0.6, OCHRE, 0.4, 0.1);
  }
  lamps = []; boards = []; flags = [];
  scatter(strip, 47, Math.round(46 * u), Math.round(68 * u), (c, n, rnd) => {
    const b = crest[c], h = Math.round((42 + 10 * rnd) * u), kind = n % 6;
    if (kind === 0 || kind === 4) {
      head.length = 0;
      mast(strip, ctx, c, b, kind ? Math.round(h * 0.78) : h, 7, head);
      for (let k = 0; k < head.length; k += 2) lamps.push(head[k], head[k + 1], 0);
      const top = b - (kind ? Math.round(h * 0.78) : h) + 3, side = n & 4 ? 1 : -1;
      for (let k = 2; k < b - top; k++) for (let q = Math.round(k * 0.25); q <= Math.round(k * 0.75); q++) if (cellRand(q * 31 + k, 49 + n) < 0.2) { const i = (top + k) * strip.period + strip.wrap(c + side * (q + 2)); strip.amp[i] = 0.1; strip.tint[i] = 0.5; strip.hue[i] = OCHRE; }
    } else if (kind === 1) scoreboard(strip, ctx, c, b, Math.round((26 + 6 * rnd) * u), Math.round(h * 0.8));
    else if (kind === 3) gantry(strip, ctx, c, b, Math.round(h * 0.5));
    else if (kind === 5) netting(strip, ctx, c, b, Math.round((30 + 10 * rnd) * u), Math.round(h * 0.6));
    else { goal(strip, ctx, c, b + 1, Math.round(16 * u), Math.round(9 * u)); dugout(strip, ctx, c + Math.round(28 * u), b, Math.round((12 + 6 * rnd) * u)); }
  });
  scatter(strip, 51, 36, 64, (c) => { const b = crest[c]; for (let k = 0; k < 5; k++) plot(strip, ctx, c, b - k, '|', 0.7, OCHRE, 0.8); flags.push(c + 1, b - 4); });
  scatter(strip, 57, 11, 26, (c, n, rnd) => sprite(strip, ctx, c, crest[c] + 5 + Math.round(15 * u * rnd), KIT[Math.floor(cellRand(n, 58) * KIT.length)], { ink: 0.65, hue: HUES[(n + 1) % 4], tint: 0.85, solid: 0.3 }));
  players = [];
  scatter(strip, 59, 16, 30, (c, n, rnd) => players.push({ c, r: crest[c] + 4 + Math.round(9 * u * rnd), team: n % 2, ph: rnd * TAU }));
}

function paintTrack(strip, ctx) {
  trackRow = ctx.ground;
  ground(strip, ctx, { row: trackRow, bumps: 1, size: 20, seed: 61, ink: 0.6, hue: ORANGE, tint: 0.6, solid: 0.3, fade: 12, texture: 0.7, floor: 0.6, glyphs: '.,·:' });
  for (let c = 0; c < strip.period; c++) for (let r = trackRow + 3; r < strip.rows; r += 3) if (c % 4 !== 3) plot(strip, ctx, c, r, '-', 0.7, OCHRE, 0.5);
  // the advertising boards along the far side of the track: panels of unequal width, each with its own motif
  let c = 2, n = 0;
  while (c < strip.period - 8) {
    const w = 9 + Math.round(15 * cellRand(n, 63)), hue = HUES[n % 4], other = HUES[(n + 2) % 4], motif = Math.floor(cellRand(n, 64) * 4);
    strip.fill(c, trackRow - 3, c + w - 1, trackRow, 0.32, hue);
    for (let q = c; q < c + w; q++) {
      plot(strip, ctx, q, trackRow - 3, '_', 0.75, hue, 0.9);
      const k = q - c, edge = k === 0 || k === w - 1;
      plot(strip, ctx, q, trackRow - 2, edge ? '|' : motif === 0 ? (k % 4 < 2 ? '▒' : ' ') : motif === 1 ? (k % 3 ? '>' : ' ') : motif === 2 ? (Math.abs(k - (w >> 1)) < 2 ? '●' : '-') : (k % 2 ? '/' : ' '), 0.7, edge ? hue : other, 0.9);
      plot(strip, ctx, q, trackRow - 1, edge ? '|' : motif === 0 ? (k % 4 < 2 ? ' ' : '▒') : motif === 1 ? (k % 3 ? '>' : ' ') : motif === 2 ? (Math.abs(k - (w >> 1)) < 3 ? '=' : '-') : (k % 2 ? ' ' : '/'), 0.7, edge ? hue : other, 0.9);
    }
    c += w + 1 + Math.round(5 * cellRand(n, 65)); n++;
  }
  scatter(strip, 67, 10, 24, (q, k, rnd) => {
    const art = TRACKSIDE[Math.floor(cellRand(k, 68) * TRACKSIDE.length)];
    sprite(strip, ctx, q, trackRow + 3 + Math.round(3 * rnd) - art.length, art, { ink: 0.75, hue: HUES[(k + 3) % 4], tint: 0.9, solid: 0.32 });
  });
}

function liveFar(live, ctx) {
  for (let k = 0; k < homes.length; k += 2) {
    const c = homes[k], r = homes[k + 1];
    if (ctx.solved < 0.5 && Math.sin(ctx.time * 0.03 + cellRand(c * 31 + r, 71) * 6.28) < -0.2) plot(live, ctx, c, r, '·', 0.3, BLUE, 0.4);
  }
}

// how strongly the floodlights flare: Check, Reveal and a solve
const flare = () => (flareAge < FLARE_LIFE ? 1 - smooth(0, FLARE_LIFE, flareAge) : 0);

// the arena quarter: windows that go on and off, the lamp banks of the stadium, and flashes of cameras along its rim
function liveArena(live, ctx) {
  const t = ctx.time, f = flare();
  for (let k = 0; k < panes.length; k += 2) {
    const c = panes[k], r = panes[k + 1];
    if (ctx.solved < 0.5 && Math.sin(t * 0.05 + cellRand(c * 97 + r, 61) * 6.28) < -0.1) plot(live, ctx, c, r, '·', 0.4, BLUE, 0.4);
  }
  for (let k = 0; k < banks.length; k += 2) plot(live, ctx, banks[k], banks[k + 1], '●', 0.8, OCHRE, 0.95, (ctx.dark ? 0.26 : 0.2) * (0.8 + 0.2 * Math.sin(t * 0.5 + banks[k] * 0.1)) + 0.5 * f + 0.2 * ctx.solved);
  if (ctx.still || !rim.length) return;
  const slot = Math.floor(t / 1.3), e = Math.sin(Math.PI * ((t / 1.3) % 1));
  for (let j = 0; j < 4; j++) { const k = 3 * Math.floor(cellRand(slot * 7 + j, 73) * (rim.length / 3)); plot(live, ctx, rim[k], rim[k + 1], '*', 0.5 + 0.3 * e, OCHRE, 1, 0.5 * e); }
}

// the stands: the wave that runs through the crowd, the jump at a solve, the people who stay on their feet, camera flashes, roof lamps
function liveStands(live, ctx) {
  standLive = live;
  const t = ctx.time, f = flare(), jump = flareAge < FLARE_LIFE && ctx.solved > 0 ? smooth(0, 0.3, flareAge) * (1 - smooth(1.8, FLARE_LIFE, flareAge)) : 0, fans = ctx.solved > 0.5, span = live.period;
  for (let k = 0; k < roofLamps.length; k += 2) plot(live, ctx, roofLamps[k], roofLamps[k + 1], '▼', 0.8, OCHRE, 0.95, (ctx.dark ? 0.26 : 0.2) + 0.4 * f + 0.2 * ctx.solved);
  if (ctx.still) return;
  if (wave || jump > 0.1 || fans) {
    for (let k = 0; k < crowd.length; k += 3) {
      const c = crowd[k], r = crowd[k + 1], rnd = cellRand(c * 53 + r, 75);
      const up = (wave && (((c - wave.at) % span) + span) % span < wave.wide) || (jump > 0.1 && Math.sin(flareAge * 9 + rnd * TAU) > 0.2) || (fans && Math.sin(t * 0.9 + rnd * TAU * 3) > 0.95);
      if (!up) continue;
      plot(live, ctx, c, r, '●', 0.8, crowd[k + 2], 0.95, 0.15); plot(live, ctx, c, r - 1, '^', 0.7, crowd[k + 2], 1);
    }
  }
  if (!crowd.length) return;
  const slot = Math.floor(t / 1.2), e = Math.sin(Math.PI * ((t / 1.2) % 1));
  for (let j = 0; j < 6; j++) { const k = 3 * Math.floor(cellRand(slot * 9 + j, 77) * (crowd.length / 3)); plot(live, ctx, crowd[k], crowd[k + 1], '*', 0.5 + 0.3 * e, OCHRE, 1, 0.5 * e); }
}

// the score on a board: two digits of 3 x 5 cells and a colon
function score(live, ctx, b) {
  const w = b.wide, gap = w + 1;
  [Math.min(goals, 9), 0].forEach((n, side) => {
    const c0 = side ? b.c + gap : b.c - gap - 3 * w + 1;
    for (let k = 0; k < 15; k++) if (DIGITS[n][k] === '1') for (let j = 0; j < w; j++) plot(live, ctx, c0 + (k % 3) * w + j, b.r + Math.floor(k / 3), '█', 0.8, side ? ORANGE : OCHRE, 0.95, side ? 0.1 : 0.25);
  });
  plot(live, ctx, b.c, b.r + 1, '•', 0.7, GREEN, 0.9); plot(live, ctx, b.c, b.r + 3, '•', 0.7, GREEN, 0.9);
}

// the pitch: the lamps of the masts and boards, the score, the flags, the players and their ball
function livePitch(live, ctx) {
  const t = ctx.time, f = flare();
  for (let k = 0; k < lamps.length; k += 3) plot(live, ctx, lamps[k], lamps[k + 1], lamps[k + 2] ? '▼' : '●', 0.8, OCHRE, 0.95, (ctx.dark ? 0.28 : 0.2) * (0.85 + 0.15 * Math.sin(t * 0.4 + lamps[k] * 0.3)) + 0.5 * f + 0.2 * ctx.solved);
  for (const b of boards) score(live, ctx, b);
  for (let k = 0; k < flags.length; k += 2) plot(live, ctx, flags[k], flags[k + 1], ctx.still || Math.floor(t * 0.8 + k) % 2 ? '>' : '}', 0.75, k % 4 ? ORANGE : BLUE, 0.95);
  const holder = Math.floor(t / 7) % Math.max(1, players.length);
  players.forEach((p, n) => {
    const x = ctx.still ? 0 : 7 * Math.sin(t * 0.13 + p.ph) + 3 * Math.sin(t * 0.31 + p.ph * 2), c = p.c + Math.round(x), art = PLAYER[ctx.still ? 0 : Math.floor(t * 2.4 + p.ph) & 1];
    for (let k = 0; k < art.length; k++) for (let j = 0; j < art[k].length; j++) if (art[k][j] !== ' ') plot(live, ctx, c + j, p.r - 3 + k, art[k][j], 0.8, art[k][j] === '▓' ? (p.team ? BLUE : ORANGE) : OCHRE, 0.9);
    if (n === holder && !ctx.still) plot(live, ctx, c + 5, p.r - Math.round(2 * Math.abs(Math.sin(t * 2.6))), '●', 0.85, OCHRE, 1, 0.4);
  });
}

// the track: the ball of a typed letter that bounces on the boards under its column, and a runner along the lanes
function liveTrack(live, ctx) {
  if (ballAge < BALL_LIFE) {
    const u = ballAge / BALL_LIFE, c = live.col(ballX) + Math.round(u * 4), r = Math.round(trackRow - 4 - 5 * Math.sin(Math.PI * u) * (1 - 0.3 * u));
    plot(live, ctx, c, r, '●', 0.9, OCHRE, 1, 0.5); plot(live, ctx, c - 1, r + 1, '·', 0.6 * (1 - u), OCHRE, 0.8);
  }
  if (ctx.still) return;
  const c = Math.floor(ctx.time * 5) % live.period, art = RUNNER[Math.floor(ctx.time * 4) & 1];
  for (let k = 0; k < art.length; k++) for (let j = 0; j < art[k].length; j++) if (art[k][j] !== ' ') plot(live, ctx, c + j, trackRow + 1 + k, art[k][j], 0.85, art[k][j] === '▓' ? GREEN : OCHRE, 0.95);
}

// an airship that crosses the sky
function liveSky(live, ctx) {
  if (ctx.still || runAge >= RUN_LIFE) return;
  const u = runAge / RUN_LIFE, env = smooth(0, 0.05, u) * smooth(1, 0.95, u), c = live.col(u * (ctx.width + 240) - 120), r = ctx.top + 2;
  for (let k = 0; k < 3; k++) for (let j = 0; j < AIRSHIP[k].length; j++) if (AIRSHIP[k][j] !== ' ') plot(live, ctx, c + j, r + k, AIRSHIP[k][j], 0.6 * env, k === 1 ? ORANGE : OCHRE, 0.9 * env, k === 2 ? 0.15 * env : 0);
}

/**
 * The scene of Sport.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'mood-sport',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'far', depth: 0.12, period: PERIOD.far, paint: paintFar, live: liveFar },
    { id: 'arena', depth: 0.34, period: PERIOD.arena, paint: paintArena, live: liveArena },
    { id: 'stands', depth: 0.6, period: PERIOD.stands, paint: paintStands, live: liveStands },
    { id: 'pitch', depth: 0.82, period: PERIOD.pitch, paint: paintPitch, live: livePitch },
    { id: 'track', depth: 1, period: PERIOD.track, paint: paintTrack, live: liveTrack },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') { ballAge = 0; ballX = Number.isFinite(d.x) ? d.x : ctx.width / 2; }
    else if (kind === 'word') { goals++; wave = { at: standLive ? standLive.col(0) : 0, speed: ctx.cols / WAVE_LIFE, wide: 9, age: 0, life: WAVE_LIFE }; }
    else if (kind === 'check' || kind === 'reveal') flareAge = 0;
    else if (kind === 'solve') { flareAge = 0; burstAt = 0; }
  },

  busy: () => ballAge < BALL_LIFE || flareAge < FLARE_LIFE || runAge < RUN_LIFE || wave !== null,

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time;
    ballAge += dt; flareAge += dt; runAge += dt;
    if (wave) { wave.age += dt; wave.at += wave.speed * dt; if (wave.age > wave.life) wave = null; }
    if (ctx.still) return;
    if (runAge > RUN_LIFE && t >= runAt) { runAge = 0; runCount++; runAt = t + EVENT_EVERY * (0.7 + 0.6 * cellRand(runCount, 9)); }
    if (!wave && t >= waveAt && standLive) { wave = { at: standLive.col(0), speed: ctx.cols / SLOW_WAVE, wide: 5, age: 0, life: SLOW_WAVE }; waveAt = t + SLOW_WAVE + WAVE_EVERY * (0.7 + 0.6 * cellRand(++waves, 8)); }
    // the confetti of a solve: handfuls thrown down from the top of the page, all the way across
    if (flareAge < FLARE_LIFE && ctx.solved > 0 && flareAge >= burstAt) {
      burstAt = flareAge + 0.12;
      for (let i = 0; i < 12; i++) { const k = ++seq; ctx.emit({ x: cellRand(k, 1) * ctx.width, y: yOf(ctx, ctx.top) - 6, vx: (cellRand(k, 2) - 0.5) * 30, vy: 30 + cellRand(k, 3) * 50, ph: cellRand(k, 4) * TAU, hue: HUES[k & 3], life: 0, i: k, confetti: true }); }
    }
  },

  particles: {
    max: MAX_MOTES,
    rate: 2.5,
    spawn(ctx) {
      const n = ++spawned, first = spawned <= MAX_MOTES;
      return { x: cellRand(n, 1) * ctx.width, y: first ? cellRand(n, 2) * ctx.height : yOf(ctx, pitchRow), vy: -(5 + cellRand(n, 3) * 6), ph: cellRand(n, 4) * TAU, hue: HUES[n & 3], life: 0 };
    },
    step(p, dt, ctx) {
      p.life += dt;
      if (p.confetti) { p.x += (p.vx + Math.sin(p.life * 3 + p.ph) * 18) * dt; p.y += p.vy * dt; return p.life < 5 && p.y < ctx.height + 8; }
      p.x += Math.sin(p.y * 0.035 + p.ph) * 5 * dt; p.y += p.vy * dt;
      return p.y > -8 && p.life < 34;
    },
    sprite(p, ctx) {
      if (p.confetti) return [CONFETTI[p.i % CONFETTI.length], 0.75 * (1 - smooth(3.5, 5, p.life)), 0.9, ctx.dark ? 0.35 : 0.2, p.hue];
      return [p.life % 3 < 1.5 ? '·' : '+', 0.4, 0.8, ctx.dark ? 0.1 : 0, p.hue];
    },
  },
};
