// ── day-copper ── a town of clockmakers at dusk, seen from the side in six layers ────────────────
// One place from the stars down to the railing of the street. The sky holds stars, a pale moon and thin
// cloud. Far back stands a skyline of spires and small clock faces on low hills. In front of it lies the old
// town: gabled houses whose windows light and go dark, a guild hall with two dials under a stepped gable,
// and the great clock tower, a shaft with a large dial whose hands move, a belfry and a green spire; now
// and then it strikes, and rings of sound spread from the belfry. Nearer stand the works: sheds with
// saw-tooth roofs, tall chimneys that smoke, and great toothed wheels on trestles that turn and mesh with
// smaller ones. Then the street of the clockmakers: a street clock on an ornate post, an arch with a long
// pendulum that swings, a bell in a frame, a shop with an awning and a hanging watch, a tall clock house
// and a great wheel on a stand rise a third of the page. At the front, the railing: gas lamps, people of
// the town, barrels, crates of wheels and a handcart, and a cat that walks the top rail. Every layer
// drifts sideways at its own speed, the far ones slowest, and wraps. A typed letter moves every wheel on
// by a tooth and throws a spark under its column, a finished entry swings the pendulums and bells wide
// once, Check and Reveal strike the great clock, and a solve spins every wheel, strikes the clock and
// bursts sparks in all four accents over the whole sky; the dials and windows stay lit. Reduced motion
// shows the lit town without drift.
import { cellRand } from '../ascii.js';
import { smooth, plot, baseRow, unit, ridge, ground, skyline, scatter, stars, celestial, haze, erase, sprite, xOf, yOf } from './kit.js';

const COPPER = 0.2, STEEL = 0.5, GREEN = 0.7, ROSE = 0.9; // the accents of the day
const HUES = [COPPER, STEEL, GREEN, ROSE];
const TAU = Math.PI * 2;
const TICK_LIFE = 0.5, SWELL_LIFE = 1.5, RING_LIFE = 2.4, SPIN_LIFE = 3, STRIKE_EVERY = 62; // seconds
const MAX_MOTES = 50;
const PERIOD = { far: 520, town: 500, works: 470, street: 430, front: 390 }; // the least width of each strip in cells
const CAT = [[' /\\_/\\    _/', '( o.o )___) ', ' /_\\   /_\\  '], [' /\\_/\\    _/', '( o.o )___) ', '  \\_\\  \\_\\  ']]; // the two steps of the cat
const TOWNSFOLK = [ // the people and things along the railing
  [' ___ ', ' |▓| ', '  o  ', ' /▓\\ ', '  ▓  ', ' / \\ '],
  ['  _____  ', ' /     \\ ', '   o |   ', '  /▓\\|   ', '  /▓\\    ', ' /___\\   '],
  ['  o    ', ' /▓\\(O)', '  ▓    ', ' / \\   '],
  [' ____ ', '(====)', '|▒▒▒▒|', '(====)'],
  [' _______ ', '|o O o *|', '|_O_*_o_|'],
  ['      ___   ', '  o  |(O)|  ', ' /▓\\_|___|__', '  ▓  (o)  (o)', ' / \\        '],
  ['  o  ', ' /▓\\ ', ' /▓\\ ', '/___\\'],
  [' __   ', '(oo)__', ' || ||'],
  ['\\===/', ' \\▒/ ', ' /▒\\ ', '/===\\'],
];

let seq = 0, spawned = 0, tickAge = 9, ticks = 0, swellAge = 9, ringAge = 9, spinAge = 9, burstAt = 0, strikeAt = 30, strikes = 0;
let homes = [], panes = [], shedPanes = [], townDials = [], streetDials = [], belfry = null, worksWheels = [], streetWheels = [], stacks = [], swings = [], bells = [], streetLamps = [], frontLamps = [], worksRow = 0, frontRow = 0;

// a walled body: a wash with side walls and a top line
function block(strip, ctx, c0, top, c1, base, hue, solid, ink, tint) {
  strip.fill(c0, top, c1, base, solid, hue);
  for (let r = top + 1; r <= base; r++) { plot(strip, ctx, c0, r, '|', ink, hue, tint); plot(strip, ctx, c1, r, '|', ink, hue, tint); }
  for (let c = c0; c <= c1; c++) plot(strip, ctx, c, top, '_', ink, hue, tint);
}

// a gable over the cells c0 to c1, rising from the row `top`
function gable(strip, ctx, c0, c1, top, hue, solid) {
  const mid = (c0 + c1) >> 1, w = c1 - c0 + 1, rise = Math.max(2, Math.round(w / 2.4));
  for (let k = 0; k < rise; k++) {
    const half = Math.round((w / 2) * (1 - k / rise)), r = top - 1 - k;
    if (half < 1) { plot(strip, ctx, mid, r, '^', 0.7, hue, 0.9); continue; }
    strip.fill(mid - half, r, mid + half, r, solid, hue);
    plot(strip, ctx, mid - half, r, '/', 0.65, hue, 0.85); plot(strip, ctx, mid + half, r, '\\', 0.65, hue, 0.85);
  }
}

// a round face with its centre at (c, r): a disc with a rim and the marks of the quarters; a live function draws its hands
function dial(strip, ctx, c, r, rad, hue, list) {
  for (let k = -rad; k <= rad; k++) {
    const half = Math.round(Math.sqrt(Math.max(0, (rad + 0.4) ** 2 - k * k)));
    strip.fill(c - half, r + k, c + half, r + k, 0.36, hue);
    for (let q = c - half + 1; q < c + half; q++) if (Math.abs(k) === rad) plot(strip, ctx, q, r + k, k < 0 ? '_' : '-', 0.7, hue, 0.9);
    plot(strip, ctx, c - half, r + k, '(', 0.8, hue, 0.95); plot(strip, ctx, c + half, r + k, ')', 0.8, hue, 0.95);
  }
  if (rad > 2) { plot(strip, ctx, c, r - rad + 1, '\'', 0.6, hue, 0.8); plot(strip, ctx, c, r + rad - 1, '\'', 0.6, hue, 0.8); plot(strip, ctx, c - rad + 2, r, '-', 0.6, hue, 0.8); plot(strip, ctx, c + rad - 2, r, '-', 0.6, hue, 0.8); }
  list.push(strip.wrap(c), r, rad);
}

// a toothed wheel with its hub at (c, r): the disc and its rim; a live function turns its teeth and spokes
function wheel(strip, ctx, c, r, rad, hue, dir, list) {
  for (let k = -rad; k <= rad; k++) {
    const half = Math.round(Math.sqrt(Math.max(0, (rad + 0.3) ** 2 - k * k)));
    strip.fill(c - half, r + k, c + half, r + k, 0.26, hue);
    plot(strip, ctx, c - half, r + k, '(', 0.7, hue, 0.9); plot(strip, ctx, c + half, r + k, ')', 0.7, hue, 0.9);
    if (Math.abs(k) === rad) for (let q = c - half + 1; q < c + half; q++) plot(strip, ctx, q, r + k, k < 0 ? '_' : '-', 0.65, hue, 0.85);
  }
  list.push(strip.wrap(c), r, rad, dir, hue);
}

function paintSky(strip, ctx) {
  const horizon = baseRow(ctx, 0.12);
  stars(strip, ctx, { r0: ctx.top, r1: horizon - 3, density: 0.028, seed: 3, ink: 0.45, hue: STEEL });
  haze(strip, ctx, { r0: ctx.top + 6, r1: ctx.top + 13, density: 0.3, seed: 4, ink: 0.35, hue: COPPER, run: [8, 26] });
  celestial(strip, ctx, { c: Math.round(ctx.cols * 0.22), r: ctx.top + 5, radius: Math.round(4 * unit(ctx)), hue: COPPER, hot: ctx.dark ? 0.25 : 0.35, halo: 6 });
}

function paintFar(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.12);
  const crest = ridge(strip, ctx, { base: base + 2, height: 6 * u, size: 40, seed: 11, ink: 0.4, hue: STEEL, tint: 0.6, solid: 0.15, fade: 30, texture: 0.4, glyphs: ':.·' });
  const town = skyline(strip, ctx, { base: crest, seed: 13, width: [4, 9], height: [3, Math.round(12 * u)], gap: [0, 4], roofs: ['spire', 'pitched', 'flat', 'pitched', 'stepped'], ink: 0.45, hue: STEEL, tint: 0.65, solid: 0.16, antenna: 0.2, window: { hue: COPPER, lit: 0.3, hot: 0.12, pitch: 2 } });
  homes = town.windows;
  town.buildings.forEach((b, n) => { if (n % 4 === 1 && b.c1 - b.c0 > 4) plot(strip, ctx, (b.c0 + b.c1) >> 1, b.top + 4, 'O', 0.7, COPPER, 0.9, 0.2); });
}

// the great clock tower: a shaft with a large dial, a belfry with a bell and a spire
function clockTower(strip, ctx, c, base, w, h) {
  const c1 = c + w - 1, mid = c + (w >> 1), top = base - h, rad = Math.max(2, (w >> 1) - 2);
  erase(strip, c - 2, top - Math.round(w * 1.1) - 9, c1 + 2, base);
  block(strip, ctx, c, top, c1, base, STEEL, 0.26, 0.65, 0.85);
  for (let r = top + 2 * rad + 5; r < base; r += 4) { for (let q = c + 1; q < c1; q++) if ((r - top) % 8 < 4) plot(strip, ctx, q, r, '-', 0.4, STEEL, 0.6); plot(strip, ctx, mid, r + 1, '■', 0.7, COPPER, 0.9, 0.15); }
  dial(strip, ctx, mid, top + rad + 2, rad, COPPER, townDials);
  block(strip, ctx, c - 1, top - 5, c1 + 1, top - 1, STEEL, 0.26, 0.65, 0.85);
  for (let q = c + 1; q < c1; q += 4) { plot(strip, ctx, q, top - 3, '(', 0.6, STEEL, 0.8); plot(strip, ctx, q + 2, top - 3, ')', 0.6, STEEL, 0.8); plot(strip, ctx, q + 1, top - 2, '▲', 0.7, COPPER, 0.9, 0.2); }
  belfry = { c: strip.wrap(mid), r: top - 3 };
  const tall = Math.round(w * 1.1);
  for (let k = 0; k < tall; k++) {
    const half = Math.round((w / 2 + 1) * (1 - k / tall) ** 1.5), r = top - 6 - k;
    if (half < 1) { plot(strip, ctx, mid, r, k === tall - 1 ? '+' : '|', 0.75, GREEN, 0.95, k === tall - 1 ? 0.3 : 0); continue; }
    strip.fill(mid - half, r, mid + half, r, 0.28, GREEN);
    plot(strip, ctx, mid - half, r, '/', 0.7, GREEN, 0.9); plot(strip, ctx, mid + half, r, '\\', 0.7, GREEN, 0.9);
    if (k % 2 === 0) for (let q = mid - half + 2; q < mid + half - 1; q += 2) plot(strip, ctx, q, r, '^', 0.4, GREEN, 0.7);
  }
}

// the guild hall: a broad front with two dials under a stepped gable, and a row of arches
function guildHall(strip, ctx, c, base, w, h) {
  const c1 = c + w - 1, mid = c + (w >> 1), top = base - h, rad = Math.max(2, Math.round(h / 7));
  erase(strip, c - 1, top - Math.round(w / 3) - 2, c1 + 1, base);
  block(strip, ctx, c, top, c1, base, ROSE, 0.26, 0.65, 0.85);
  let half = w >> 1, r = top;
  for (let k = 0; k < 4; k++) { half = Math.round(half * 0.74); block(strip, ctx, mid - half, r - 2, mid + half, r - 1, ROSE, 0.26, 0.65, 0.85); r -= 2; }
  plot(strip, ctx, mid, r - 1, '+', 0.75, COPPER, 0.95, 0.3);
  dial(strip, ctx, mid - Math.round(w / 4), top + rad + 2, rad, COPPER, townDials);
  dial(strip, ctx, mid + Math.round(w / 4), top + rad + 2, rad, STEEL, townDials);
  for (let q = c + 2; q < c1 - 2; q += 5) { plot(strip, ctx, q, base - 3, '(', 0.6, ROSE, 0.8); plot(strip, ctx, q + 2, base - 3, ')', 0.6, ROSE, 0.8); for (let y = base - 2; y <= base; y++) { plot(strip, ctx, q, y, '|', 0.6, ROSE, 0.8); plot(strip, ctx, q + 2, y, '|', 0.6, ROSE, 0.8); plot(strip, ctx, q + 1, y, '░', 0.5, COPPER, 0.8, 0.1); } }
}

function paintTown(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.34), span = strip.period;
  const crest = ground(strip, ctx, { row: base + 1, bumps: 1, size: 30, seed: 21, ink: 0.5, hue: STEEL, tint: 0.6, solid: 0.2, fade: 34, texture: 0.5, floor: 0.4, glyphs: '.,·:' });
  panes = skyline(strip, ctx, { base: crest, seed: 23, width: [Math.round(8 * u), Math.round(15 * u)], height: [Math.round(7 * u), Math.round(18 * u)], gap: [0, 4], roofs: ['pitched', 'stepped', 'pitched', 'spire', 'flat'], ink: 0.55, hue: COPPER, tint: 0.75, solid: 0.22, antenna: 0.25, window: { hue: ROSE, lit: 0.45, hot: ctx.dark ? 0.2 : 0.16, pitch: 2 } }).windows;
  townDials = [];
  clockTower(strip, ctx, Math.round(span * 0.12), base, Math.round(15 * u) | 1, Math.round(30 * u));
  guildHall(strip, ctx, Math.round(span * 0.56), base, Math.round(44 * u), Math.round(17 * u));
}

// a shed of the works under a saw-tooth roof, with tall lit windows
function shed(strip, ctx, c, b, w, h) {
  const top = b - h, bay = Math.max(5, Math.round(w / Math.round(w / 8))), c1 = c + w - 1;
  erase(strip, c - 1, top - bay, c1 + 1, b);
  block(strip, ctx, c, top, c1, b, COPPER, 0.26, 0.6, 0.8);
  for (let q = c; q <= c1; q++) {
    const x = (q - c) % bay, r = top - 1 - Math.round((x * (bay - 2)) / bay * 0.7);
    strip.fill(q, r, q, top - 1, 0.26, COPPER);
    plot(strip, ctx, q, r, x === bay - 1 ? '|' : '/', 0.65, COPPER, 0.85);
    if (x === bay - 1) for (let y = r + 1; y < top; y++) plot(strip, ctx, q, y, '|', 0.65, COPPER, 0.85);
  }
  for (let q = c + 2; q < c1 - 2; q += 4) for (let y = top + 2; y < b - 1; y++) { if (y < top + 2 + Math.round(h * 0.45)) { if (y === top + 2) shedPanes.push(strip.wrap(q), y, Math.round(h * 0.45)); plot(strip, ctx, q, y, '▒', 0.6, ROSE, 0.85, 0.1); } }
  for (let q = c; q <= c1; q++) plot(strip, ctx, q, b - 1, '=', 0.5, COPPER, 0.7);
}

// a chimney: a tall banded stack with a cap; its top goes to `stacks` for the smoke
function chimney(strip, ctx, c, b, h) {
  for (let k = 0; k <= h; k++) {
    const half = k < h * 0.15 ? 2 : 1, r = b - k;
    strip.fill(c - half, r, c + half, r, 0.3, ROSE);
    plot(strip, ctx, c - half, r, '|', 0.7, ROSE, 0.9); plot(strip, ctx, c + half, r, '|', 0.7, ROSE, 0.9);
    if (k % 6 === 5) plot(strip, ctx, c, r, '=', 0.6, ROSE, 0.85);
  }
  sprite(strip, ctx, c - 2, b - h - 1, ['_____'], { ink: 0.7, hue: ROSE, tint: 0.9, solid: 0.3 });
  stacks.push(strip.wrap(c), b - h - 2);
}

// a trestle that carries a great wheel and a smaller one that meshes with it
function trestle(strip, ctx, c, b, rad, n) {
  const hub = b - rad - 4, small = Math.max(2, Math.round(rad * 0.5)), side = n % 2 ? 1 : -1;
  for (let k = 0; k <= rad + 4; k++) { const off = Math.round(k * 0.7); plot(strip, ctx, c - off, hub + k, '/', 0.7, STEEL, 0.85); plot(strip, ctx, c + off, hub + k, '\\', 0.7, STEEL, 0.85); if (k % 4 === 3) for (let q = c - off + 1; q < c + off; q++) plot(strip, ctx, q, hub + k, '-', 0.45, STEEL, 0.7); }
  wheel(strip, ctx, c, hub, rad, n % 3 ? COPPER : GREEN, 1, worksWheels);
  const sc = c + side * (rad + small + 2), sr = hub + Math.round(rad * 0.3);
  for (let r = sr; r <= b; r++) plot(strip, ctx, sc, r, '|', 0.7, STEEL, 0.85);
  wheel(strip, ctx, sc, sr, small, STEEL, -1, worksWheels);
}

function paintWorks(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.6);
  worksRow = base;
  const crest = ground(strip, ctx, { row: base, bumps: 1, size: 30, seed: 31, ink: 0.55, hue: COPPER, tint: 0.6, solid: 0.22, fade: 34, texture: 0.55, floor: 0.45, glyphs: '.,·:o' });
  haze(strip, ctx, { r0: base - 6, r1: base + 1, density: 0.35, seed: 32, ink: 0.4, hue: STEEL });
  shedPanes = []; stacks = []; worksWheels = [];
  scatter(strip, 37, Math.round(52 * u), Math.round(80 * u), (c, n, rnd) => {
    const b = crest[c], kind = n % 3;
    if (kind === 0) { const w = Math.round((34 + 16 * rnd) * u); shed(strip, ctx, c, b, w, Math.round((12 + 5 * rnd) * u)); chimney(strip, ctx, c + w + 4, b, Math.round((30 + 10 * rnd) * u)); }
    else if (kind === 1) trestle(strip, ctx, c + Math.round(14 * u), b, Math.max(5, Math.round((11 + 4 * rnd) * u)), n);
    else { chimney(strip, ctx, c, b, Math.round((22 + 8 * rnd) * u)); shed(strip, ctx, c + 5, b, Math.round((22 + 8 * rnd) * u), Math.round((16 + 6 * rnd) * u)); }
  });
}

// a street clock: a plinth, an ornate post, two lamps on arms and a dial at the top
function streetClock(strip, ctx, c, b, h, rad) {
  sprite(strip, ctx, c - 3, b - 2, ['  _▒_ ', '  |▒| ', ' /▒▒▒\\'], { ink: 0.75, hue: STEEL, tint: 0.9, solid: 0.3 });
  for (let r = b - h + 2 * rad + 1; r < b - 2; r++) { plot(strip, ctx, c, r, (b - r) % 7 === 3 ? '+' : '|', 0.8, STEEL, 0.9); }
  const arm = b - h + 2 * rad + 4;
  for (let q = 1; q <= 5; q++) { plot(strip, ctx, c - q, arm, q === 5 ? '(' : '-', 0.7, STEEL, 0.9); plot(strip, ctx, c + q, arm, q === 5 ? ')' : '-', 0.7, STEEL, 0.9); }
  streetLamps.push(strip.wrap(c - 5), arm + 1, strip.wrap(c + 5), arm + 1);
  dial(strip, ctx, c, b - h + rad, rad, COPPER, streetDials);
}

// an arch of stone with a long pendulum that hangs from its crown
function pendulumArch(strip, ctx, c, b, w, h) {
  for (let side = -1; side <= 1; side += 2) for (let r = b - h + 4; r <= b; r++) { const q = c + side * (w >> 1); strip.fill(q - 1, r, q + 1, r, 0.3, ROSE); plot(strip, ctx, q - 1, r, '|', 0.7, ROSE, 0.9); plot(strip, ctx, q + 1, r, '|', 0.7, ROSE, 0.9); if ((b - r) % 5 === 2) plot(strip, ctx, q, r, '=', 0.55, ROSE, 0.8); }
  for (let q = -(w >> 1) - 1; q <= (w >> 1) + 1; q++) {
    const rise = Math.round(4 * Math.sqrt(Math.max(0, 1 - (q / ((w >> 1) + 1.5)) ** 2)));
    for (let r = b - h + 4 - rise; r <= b - h + 4; r++) { strip.fill(c + q, r, c + q, r, 0.3, ROSE); plot(strip, ctx, c + q, r, r === b - h + 4 - rise ? '_' : '░', 0.65, ROSE, 0.85); }
  }
  plot(strip, ctx, c, b - h + 2, 'O', 0.85, COPPER, 0.95, 0.25);
  swings.push(strip.wrap(c), b - h + 5, Math.round(h * 0.62), 0);
}

// a bell that hangs in a timber frame under a small roof
function bellFrame(strip, ctx, c, b, h) {
  for (let r = b - h; r <= b; r++) { plot(strip, ctx, c - 6, r, '|', 0.75, STEEL, 0.9); plot(strip, ctx, c + 6, r, '|', 0.75, STEEL, 0.9); if ((b - r) % 6 === 3) { plot(strip, ctx, c - 5, r, '\\', 0.5, STEEL, 0.75); plot(strip, ctx, c + 5, r, '/', 0.5, STEEL, 0.75); } }
  sprite(strip, ctx, c - 8, b - h - 3, ['       /^\\       ', '    /▒▒▒▒▒▒▒\\    ', ' /▒▒▒▒▒▒▒▒▒▒▒▒▒\\ ', '================='], { ink: 0.75, hue: GREEN, tint: 0.9, solid: 0.3 });
  bells.push(strip.wrap(c), b - h + 1);
}

// a shop: a front with a lit window, a striped awning and a watch that hangs from a bracket
function shop(strip, ctx, c, b, w, h) {
  const c1 = c + w - 1, top = b - h;
  block(strip, ctx, c, top, c1, b, COPPER, 0.3, 0.7, 0.9);
  gable(strip, ctx, c - 1, c1 + 1, top, COPPER, 0.3);
  for (let r = top + 2; r < top + 6; r++) for (let q = c + 2; q < c1 - 1; q++) plot(strip, ctx, q, r, (q - c) % 5 === 2 ? '|' : '░', 0.6, ROSE, 0.85, 0.1);
  for (let q = c - 1; q <= c1 + 1; q++) { strip.fill(q, b - 8, q, b - 7, 0.32, GREEN); plot(strip, ctx, q, b - 8, (q - c) % 4 < 2 ? '▓' : '▒', 0.7, (q - c) % 4 < 2 ? GREEN : ROSE, 0.9); plot(strip, ctx, q, b - 7, (q - c) % 2 ? '\'' : ',', 0.6, GREEN, 0.85); }
  for (let r = b - 5; r <= b; r++) for (let q = c + 2; q < c1 - 1; q++) plot(strip, ctx, q, r, q > c1 - 6 ? (q === c1 - 5 ? '|' : r === b - 5 ? '_' : '·') : (q + r) % 3 ? 'o' : 'O', 0.6, q > c1 - 6 ? COPPER : STEEL, 0.85);
  for (let q = 1; q <= 4; q++) plot(strip, ctx, c1 + 1 + q, top + 1, '-', 0.7, STEEL, 0.9);
  swings.push(strip.wrap(c1 + 5), top + 2, 5, 1);
}

// a clock house: a tall narrow house with a dial in its gable
function clockHouse(strip, ctx, c, b, w, h, rad) {
  const c1 = c + w - 1, top = b - h, mid = c + (w >> 1);
  block(strip, ctx, c, top, c1, b, STEEL, 0.3, 0.7, 0.9);
  gable(strip, ctx, c - 1, c1 + 1, top, GREEN, 0.3);
  dial(strip, ctx, mid, top + rad + 2, rad, ROSE, streetDials);
  for (let r = top + 2 * rad + 5; r < b - 5; r += 5) for (let q = c + 2; q < c1 - 1; q += 4) plot(strip, ctx, q + 1, r, '■', 0.7, COPPER, 0.9, 0.15);
  block(strip, ctx, mid - 2, b - 5, mid + 2, b, COPPER, 0.3, 0.65, 0.85);
}

function paintStreet(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.82);
  const crest = ground(strip, ctx, { row: base, bumps: 1.2, size: 22, seed: 45, ink: 0.55, hue: STEEL, tint: 0.55, solid: 0.26, fade: 24, texture: 0.6, floor: 0.5, glyphs: '.,·:_' });
  streetDials = []; streetWheels = []; swings = []; bells = []; streetLamps = [];
  scatter(strip, 47, Math.round(48 * u), Math.round(70 * u), (c, n, rnd) => {
    const b = crest[c], h = Math.round((38 + 10 * rnd) * u), kind = n % 6, rad = Math.max(3, Math.round(5 * u));
    if (kind === 0) streetClock(strip, ctx, c, b, h, rad);
    else if (kind === 1) pendulumArch(strip, ctx, c, b, Math.round(22 * u), h);
    else if (kind === 2) bellFrame(strip, ctx, c, b, Math.round(h * 0.6));
    else if (kind === 3) shop(strip, ctx, c, b, Math.round((22 + 6 * rnd) * u), Math.round(h * 0.42));
    else if (kind === 4) clockHouse(strip, ctx, c, b, Math.round(19 * u) | 1, Math.round(h * 0.95), rad);
    else {
      const big = Math.max(5, Math.round(12 * u)), hub = b - big - 5;
      for (let k = 0; k <= big + 5; k++) { plot(strip, ctx, c - Math.round(k * 0.5), hub + k, '/', 0.75, STEEL, 0.9); plot(strip, ctx, c + Math.round(k * 0.5), hub + k, '\\', 0.75, STEEL, 0.9); }
      wheel(strip, ctx, c, hub, big, COPPER, 1, streetWheels);
      wheel(strip, ctx, c, hub - big - Math.round(big * 0.45) - 1, Math.round(big * 0.45), GREEN, -1, streetWheels);
    }
  });
  scatter(strip, 57, 9, 22, (c, n, rnd) => sprite(strip, ctx, c, crest[c] + 5 + Math.round(15 * u * rnd), n % 3 ? ['(o)'] : [' _ ', '(O)', '|_|'], { ink: 0.65, hue: HUES[n % 4], tint: 0.85, solid: 0.3 }));
}

function paintFront(strip, ctx) {
  frontRow = ctx.ground;
  ground(strip, ctx, { row: frontRow, bumps: 1, size: 20, seed: 61, ink: 0.6, hue: ROSE, tint: 0.6, solid: 0.3, fade: 12, texture: 0.8, floor: 0.6, glyphs: '.,·:o' });
  for (let c = 0; c < strip.period; c++) {
    plot(strip, ctx, c, frontRow - 4, '=', 0.75, STEEL, 0.9);
    const x = c % 14;
    if (x === 0) for (let r = frontRow - 5; r <= frontRow; r++) plot(strip, ctx, c, r, r === frontRow - 5 ? '▲' : '|', 0.8, STEEL, 0.9);
    else if (x === 6 || x === 8) { plot(strip, ctx, c, frontRow - 2, x === 6 ? '(' : ')', 0.7, COPPER, 0.9); plot(strip, ctx, c, frontRow - 3, '\'', 0.6, STEEL, 0.8); }
    else if (x === 7) plot(strip, ctx, c, frontRow - 2, '*', 0.75, COPPER, 0.95, 0.1);
    else if (x % 2 === 0) for (let r = frontRow - 3; r <= frontRow - 1; r++) plot(strip, ctx, c, r, '|', 0.6, STEEL, 0.8);
  }
  frontLamps = [];
  scatter(strip, 63, 36, 60, (c) => {
    for (let r = frontRow - 12; r <= frontRow; r++) { strip.fill(c, r, c, r, 0.3, STEEL); plot(strip, ctx, c, r, '|', 0.85, STEEL, 0.9); }
    sprite(strip, ctx, c - 2, frontRow - 16, [' _▲_ ', ' |●| ', ' |_| ', '  ▼  '], { ink: 0.85, hue: STEEL, tint: 0.9, solid: 0.3 });
    frontLamps.push(c, frontRow - 15);
  });
  scatter(strip, 67, 10, 23, (c, n, rnd) => {
    const art = TOWNSFOLK[Math.floor(cellRand(n, 68) * TOWNSFOLK.length)];
    sprite(strip, ctx, c, frontRow + 3 + Math.round(2 * rnd) - art.length, art, { ink: 0.75, hue: HUES[(n + 1) % 4], tint: 0.9, solid: 0.32 });
  });
}

// the turn of the wheels in radians of rim travel: steady, plus a step for each typed letter and a spin at a solve
function travel(ctx) {
  const spin = spinAge < SPIN_LIFE ? 26 * smooth(0, SPIN_LIFE, spinAge) : 26;
  return (ctx.still ? 0 : ctx.time * 1.1) + (ticks - 1 + smooth(0, TICK_LIFE, tickAge)) * 1.6 + (ctx.solved > 0 ? spin : 0);
}

// the teeth and the spokes of a list of wheels
function turn(live, ctx, list) {
  const way = travel(ctx);
  for (let k = 0; k < list.length; k += 5) {
    const c = list[k], r = list[k + 1], rad = list[k + 2], a0 = (list[k + 3] * way) / rad, hue = list[k + 4], teeth = Math.max(8, Math.round(rad * 2.4));
    for (let i = 0; i < teeth; i++) { const a = a0 + (i / teeth) * TAU; plot(live, ctx, c + Math.round(Math.cos(a) * (rad + 1)), r + Math.round(Math.sin(a) * (rad + 0.9)), '■', 0.8, hue, 0.95); }
    for (let s = 0; s < 4; s++) {
      const a = a0 + (s * Math.PI) / 2, dx = Math.cos(a), dy = Math.sin(a), ch = Math.abs(dx) > 0.92 ? '-' : Math.abs(dy) > 0.92 ? '|' : dx * dy > 0 ? '\\' : '/';
      for (let q = 1; q < rad; q++) plot(live, ctx, c + Math.round(dx * q), r + Math.round(dy * q), ch, 0.7, hue, 0.9);
    }
    plot(live, ctx, c, r, '●', 0.85, ROSE, 1, 0.2 + 0.3 * (tickAge < TICK_LIFE ? 1 - tickAge / TICK_LIFE : 0));
  }
}

// the two hands of a list of dials: the long one goes round in two minutes, the short one twelve times slower
function hands(live, ctx, list) {
  const t = ctx.still ? 20 : ctx.time, lit = (ctx.dark ? 0.15 : 0.1) + 0.25 * ctx.solved;
  for (let k = 0; k < list.length; k += 3) {
    const c = list[k], r = list[k + 1], rad = list[k + 2];
    for (let h = 0; h < 2; h++) {
      const a = (t / (h ? 1440 : 120)) * TAU + k + (h ? 2 : 0), dx = Math.sin(a), dy = -Math.cos(a), ch = Math.abs(dx) > 0.92 ? '-' : Math.abs(dy) > 0.92 ? '|' : dx * dy > 0 ? '\\' : '/';
      for (let q = 1; q <= (h ? Math.max(1, rad * 0.55) : rad - 0.6); q++) plot(live, ctx, c + Math.round(dx * q), r + Math.round(dy * q), ch, 0.9, h ? ROSE : STEEL, 1, lit);
    }
    plot(live, ctx, c, r, '•', 0.9, COPPER, 1, lit + 0.2);
  }
}

function liveFar(live, ctx) {
  for (let k = 0; k < homes.length; k += 2) if (ctx.solved < 0.5 && Math.sin(ctx.time * 0.03 + cellRand(homes[k] * 31 + homes[k + 1], 71) * 6.28) < -0.2) plot(live, ctx, homes[k], homes[k + 1], '·', 0.3, STEEL, 0.4);
}

// the old town: windows that go on and off, the hands of its dials, and the rings of a strike from the belfry
function liveTown(live, ctx) {
  for (let k = 0; k < panes.length; k += 2) if (ctx.solved < 0.5 && Math.sin(ctx.time * 0.05 + cellRand(panes[k] * 97 + panes[k + 1], 61) * 6.28) < -0.1) plot(live, ctx, panes[k], panes[k + 1], '·', 0.4, COPPER, 0.4);
  hands(live, ctx, townDials);
  if (!belfry || ringAge >= RING_LIFE) return;
  for (let j = 0; j < 3; j++) {
    const age = ringAge - j * 0.45, rad = age * 22, e = 1 - age / (RING_LIFE - 0.9);
    if (age <= 0 || e <= 0) continue;
    for (let dr = -3; dr <= 3; dr++) { const off = Math.round(Math.sqrt(Math.max(0, rad * rad - dr * dr))); plot(live, ctx, belfry.c - off, belfry.r + dr, '(', 0.8 * e, COPPER, 1, 0.5 * e); plot(live, ctx, belfry.c + off, belfry.r + dr, ')', 0.8 * e, COPPER, 1, 0.5 * e); }
  }
}

// the works: the wheels, the windows of the sheds that glow with the forge, and the smoke of the chimneys
function liveWorks(live, ctx) {
  const t = ctx.time;
  turn(live, ctx, worksWheels);
  for (let k = 0; k < shedPanes.length; k += 3) {
    const glow = (ctx.dark ? 0.18 : 0.12) * (0.7 + 0.3 * Math.sin(t * 0.7 + shedPanes[k])) + 0.25 * ctx.solved;
    for (let y = 0; y < shedPanes[k + 2]; y++) plot(live, ctx, shedPanes[k], shedPanes[k + 1] + y, '▒', 0.6, ROSE, 0.85, glow);
  }
  if (ctx.still) return;
  for (let k = 0; k < stacks.length; k += 2) for (let j = 0; j < 9; j++) {
    const age = (t * 0.5 + j / 9 + k) % 1 * 9;
    plot(live, ctx, stacks[k] + Math.round(age * 1.1 + Math.sin(age + k) * 1.2), stacks[k + 1] - Math.round(age * 0.9), age < 3 ? 'o' : age < 6 ? '∘' : '·', 0.55 - age * 0.045, STEEL, 0.4);
  }
}

// the street: its wheels, the hands of its dials, its lamps, and the pendulums, hanging watches and bells that swing
function liveStreet(live, ctx) {
  const t = ctx.time, swell = swellAge < SWELL_LIFE ? Math.sin((Math.PI * swellAge) / SWELL_LIFE) : 0, ring = ringAge < RING_LIFE ? 1 - ringAge / RING_LIFE : 0;
  turn(live, ctx, streetWheels);
  hands(live, ctx, streetDials);
  for (let k = 0; k < streetLamps.length; k += 2) plot(live, ctx, streetLamps[k], streetLamps[k + 1], '●', 0.85, COPPER, 1, (ctx.dark ? 0.28 : 0.2) + 0.25 * ctx.solved);
  for (let k = 0; k < swings.length; k += 4) {
    const len = swings[k + 2], a = ctx.still ? 0.2 : (0.24 + 0.4 * swell) * Math.sin(t * (swings[k + 3] ? 2.1 : 1.2) + k), ch = Math.abs(a) < 0.08 ? '|' : a > 0 ? '\\' : '/';
    for (let q = 0; q < len; q++) plot(live, ctx, swings[k] + Math.round(Math.sin(a) * q), swings[k + 1] + Math.round(Math.cos(a) * q), ch, 0.8, STEEL, 0.9);
    const c = swings[k] + Math.round(Math.sin(a) * len), r = swings[k + 1] + Math.round(Math.cos(a) * len);
    if (swings[k + 3]) { plot(live, ctx, c - 1, r, '(', 0.85, COPPER, 1); plot(live, ctx, c, r, 'O', 0.85, COPPER, 1, 0.2); plot(live, ctx, c + 1, r, ')', 0.85, COPPER, 1); } else for (let q = -1; q <= 1; q++) { plot(live, ctx, c + q, r, '●', 0.9, COPPER, 1, 0.25 + 0.3 * swell); plot(live, ctx, c + q, r + 1, q ? '\'' : '●', 0.85, COPPER, 1, 0.2); }
  }
  for (let k = 0; k < bells.length; k += 2) {
    const lean = ctx.still ? 0 : Math.round((0.6 + 2.4 * Math.max(swell, ring)) * Math.sin(t * 2.4 + k)), c = bells[k] + lean, r = bells[k + 1];
    const art = [' _ ', '/▓\\', '/▓▓▓\\', '(▓▓▓▓▓)'];
    for (let j = 0; j < 4; j++) for (let q = 0; q < art[j].length; q++) if (art[j][q] !== ' ') plot(live, ctx, c - (art[j].length >> 1) + q, r + j, art[j][q], 0.85, COPPER, 0.95, art[j][q] === '▓' ? 0.12 + 0.3 * ring : 0);
    plot(live, ctx, c - lean, r + 4, '●', 0.85, ROSE, 1, 0.2);
  }
}

// the railing: the flames of the gas lamps and the cat that walks the top rail
function liveFront(live, ctx) {
  for (let k = 0; k < frontLamps.length; k += 2) plot(live, ctx, frontLamps[k], frontLamps[k + 1], '●', 0.9, COPPER, 1, (ctx.dark ? 0.32 : 0.24) * (ctx.still ? 1 : 0.85 + 0.15 * Math.sin(ctx.time * 1.7 + k)) + 0.25 * ctx.solved);
  if (ctx.still) return;
  const c = live.period - 1 - (Math.floor(ctx.time * 2.2) % live.period), art = CAT[Math.floor(ctx.time * 2.2) & 1];
  for (let k = 0; k < 3; k++) for (let j = 0; j < art[k].length; j++) if (art[k][j] !== ' ') plot(live, ctx, c + j, frontRow - 7 + k, art[k][j], 0.85, art[k][j] === 'o' ? GREEN : ROSE, 0.95, art[k][j] === 'o' ? 0.3 : 0);
}

/**
 * The scene of Copper.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'day-copper',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky },
    { id: 'far', depth: 0.12, period: PERIOD.far, paint: paintFar, live: liveFar },
    { id: 'town', depth: 0.34, period: PERIOD.town, paint: paintTown, live: liveTown },
    { id: 'works', depth: 0.6, period: PERIOD.works, paint: paintWorks, live: liveWorks },
    { id: 'street', depth: 0.82, period: PERIOD.street, paint: paintStreet, live: liveStreet },
    { id: 'front', depth: 1, period: PERIOD.front, paint: paintFront, live: liveFront },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') {
      tickAge = 0; ticks++;
      const x = Number.isFinite(d.x) ? d.x : ctx.width / 2;
      for (let i = 0; i < 6; i++) { const k = ++seq; ctx.emit({ x, y: yOf(ctx, worksRow - 6), vx: (cellRand(k, 1) - 0.5) * 70, vy: -(30 + cellRand(k, 2) * 50), hue: HUES[k & 3], life: 0, span: 0.9, spark: true }); }
    } else if (kind === 'word') swellAge = 0;
    else if (kind === 'check' || kind === 'reveal') ringAge = 0;
    else if (kind === 'solve') { spinAge = 0; ringAge = 0; swellAge = 0; burstAt = 0; }
  },

  busy: () => tickAge < TICK_LIFE || swellAge < SWELL_LIFE || ringAge < RING_LIFE || spinAge < SPIN_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time;
    tickAge += dt; swellAge += dt; ringAge += dt; spinAge += dt;
    if (ctx.still) return;
    if (ringAge > RING_LIFE && t >= strikeAt) { ringAge = 0; strikeAt = t + STRIKE_EVERY * (0.7 + 0.6 * cellRand(++strikes, 9)); }
    // the sparks of a solve: bursts in the shape of a toothed wheel, all over the sky
    if (spinAge < SPIN_LIFE && ctx.solved > 0 && spinAge >= burstAt) {
      burstAt = spinAge + 0.2;
      const k = ++seq, x = xOf(ctx, Math.round(ctx.cols * (0.08 + 0.84 * cellRand(k, 1)))), y = yOf(ctx, ctx.top + 3 + Math.round(9 * cellRand(k, 2)));
      for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, v = i % 2 ? 44 : 30; ctx.emit({ x, y, vx: Math.cos(a) * v * 1.5, vy: Math.sin(a) * v, hue: HUES[k & 3], life: 0, span: 1.7, spark: true, slow: true }); }
    }
  },

  particles: {
    max: MAX_MOTES,
    rate: 2.5,
    spawn(ctx) {
      const n = ++spawned, first = spawned <= MAX_MOTES;
      return { x: cellRand(n, 1) * ctx.width, y: first ? cellRand(n, 2) * ctx.height : yOf(ctx, worksRow), vy: -(6 + cellRand(n, 3) * 6), ph: cellRand(n, 4) * TAU, hue: HUES[n & 3], life: 0, span: 34 };
    },
    step(p, dt) {
      p.life += dt;
      if (p.spark) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.slow ? 14 : 90) * dt; return p.life < p.span; }
      p.x += Math.sin(p.y * 0.035 + p.ph) * 5 * dt; p.y += p.vy * dt;
      return p.y > -8 && p.life < p.span;
    },
    sprite(p, ctx) {
      if (p.spark) return [p.life < p.span * 0.5 ? '*' : '·', 0.8 * (1 - p.life / p.span), 0.9, ctx.dark ? 0.5 : 0.3, p.hue];
      return [p.life % 3 < 1.5 ? '·' : '+', 0.4, 0.8, ctx.dark ? 0.1 : 0, p.hue];
    },
  },
};
