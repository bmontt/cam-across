// ── mood-home ── a river city at dusk, seen from the side in six layers ───────────────────────────
// One place from the evening sky down to the riverside park. The sky steps from blue to rose at the horizon,
// with stars, a brass moon and a few lumpy clouds. Far back lie green hills with a small town, its windows and
// two radio masts. In front of them stands downtown on its point of land: towers of steel blue with windows
// that come on as dusk deepens, a glass tower with pinnacles, a tall tower with a mast, and beside them a steep
// wooded hill with houses along its top and an incline whose car climbs and comes down. Nearer runs the river,
// crossed by one long bridge of many spans (a tied arch, a suspension span, a box truss, plain girders on stone
// piers) with lamps on its deck and cars on it; a paddle steamer and a barge with its tug pass each other,
// buoys breathe and the lights glint on the water. On this side of the river lies the neighbourhood: brick
// houses of three kinds with big windows, a church with a spire, an old mill stack, round trees and street
// lamps. At the front is the park on the bank: a railing, tall lamp posts with two lanterns, broad trees that
// rise a third of the page, benches and flower beds, a walker with a dog and a cyclist. Every layer drifts
// sideways at its own speed, the far ones slowest, and wraps. Fireflies drift over the park, and now and then
// a skein of geese crosses the sky. A typed letter flares the windows over its column and sends a wide ring over the water, a finished
// entry runs a wave of lit windows through downtown, Check and Reveal make the water shimmer, and a solve sets
// off fireworks in all four accents over the whole sky, lights every window and strings the bridge with
// coloured lights, which stay. Reduced motion shows the lit city without drift.
import { cellRand } from '../ascii.js';
import { smooth, plot, baseRow, unit, ridge, ground, skyline, scatter, stars, celestial, haze, erase, sprite, xOf, yOf } from './kit.js';

const ROSE = 0.2, GREEN = 0.5, BRASS = 0.7, STEEL = 0.9; // the accents of the day
const HUES = [ROSE, GREEN, BRASS, STEEL];
const RING_LIFE = 1.3, WAVE_LIFE = 1.4, SHIMMER_LIFE = 1.2, SHOW_LIFE = 3.2, GEESE_LIFE = 34, GEESE_EVERY = 58; // seconds
const DUSK = 0.04; // how fast the windows come on and go out (radians a second)
const MAX_FLIES = 60;
const PERIOD = { hills: 520, town: 500, river: 480, bank: 440, park: 400 }; // the least width of each strip in cells
const CLOUDS = [
  ['        .--.', '    .-(      )--.', ' .-(             )-.', '(_____.___________._)'],
  ['    .-.', ' .(     )--.', '(_________)_)'],
  ['          .---.', '   .--.-(     )', ' (              )-.', '(__.____________.__)-'],
  ['  .--.', '.(    ).', '(______)'],
  ['      .-.', '  .-(   )-.   .-.', '(__________)-(___)'],
];
const STEAMER = [
  '          ||     ||',
  '         _||_   _||_',
  '     ___|■■■■|_|■■■■|___',
  '    | o  o  o  o  o  o  |',
  '  __|___________________|__  _@@_',
  ' |  ■  ■  ■  ■  ■  ■  ■  ■ |/@@@@\\',
  '  \\________________________|\\@@@@/',
];
const BARGE = [
  '                          _',
  '                        _|■|_',
  ' ____________________  |_■_■_|__',
  ' \\▒▒■■▒▒■■▒▒■■▒▒■■▒▒/~~\\______/',
];
const ROWBOAT = [' o ', '\\_/'];
const BENCH = ['=======', '|-----|', '|     |'];
const WALKER = [[' o ', '/█\\', ' █ ', '/ \\'], [' o ', '/█\\', ' █ ', '| |']];
const DOG = [['\'  ^', '■■■■', '/  \\'], ['\'  ^', '■■■■', '|  |']];
const CYCLIST = ['  o  ', ' /█- ', 'O-^-O'];

let seq = 0, spawned = 0, ringAge = 9, ringX = 0, waveAge = 9, shimmerAge = 9, showAge = 9, showAt = 0, geeseAge = 99, geeseAt = 20, geeseCount = 0;
let townStrip = null, riverStrip = null; // the painted strips of two layers: they place a canvas x on a layer column
let farPanes = [], masts = [], panes = [], track = [], waterRow = 0, deckRow = 0, deckLamps = [], strings = [], buoys = [], homes = [], streetLamps = [], bankRow = 0, lanterns = [], parkRow = 0;

function paintSky(strip, ctx) {
  const horizon = baseRow(ctx, 0.12), u = unit(ctx), deep = horizon - ctx.top;
  stars(strip, ctx, { r0: ctx.top, r1: horizon - 6, density: 0.024, seed: 3, ink: 0.45, hue: STEEL });
  // the dusk: rose dashes that thicken toward the horizon
  for (let r = ctx.top + 3; r < horizon + 4; r++) {
    const k = Math.min(1, (r - ctx.top) / deep) ** 2;
    for (let c = 0; c < strip.period; c++) if (cellRand(r * strip.period + c, 4) < 0.03 + 0.22 * k) plot(strip, ctx, c, r, cellRand(c, r) < 0.5 ? '-' : '·', 0.4, ROSE, 0.75);
  }
  haze(strip, ctx, { r0: horizon - 8, r1: horizon + 2, density: 0.5, seed: 6, ink: 0.45, hue: ROSE, tint: 0.8, run: [10, 34] });
  scatter(strip, 7, 26, 54, (c, n, rnd) => {
    const rows = CLOUDS[n % CLOUDS.length], r = ctx.top + 1 + Math.round(rnd * Math.max(2, deep - 9)), last = rows.length - 1;
    erase(strip, c, r, c + rows[last].length - 1, r + last);
    rows.forEach((row, k) => { for (let j = 0; j < row.length; j++) if (row[j] !== ' ') plot(strip, ctx, c + j, r + k, row[j], 0.65, k === last ? ROSE : STEEL, k === last ? 0.95 : 0.7); });
  });
  const mc = Math.round(ctx.cols * 0.36), mr = ctx.top + 5;
  erase(strip, mc - 12, mr - 7, mc + 12, mr + 7);
  celestial(strip, ctx, { c: mc, r: mr, radius: Math.round(4 * u), hue: BRASS, hot: ctx.dark ? 0.3 : 0.4, halo: 6 });
}

function paintHills(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.12);
  const crest = ridge(strip, ctx, { base: base + 1, height: 10 * u, size: 46, seed: 11, ink: 0.4, hue: GREEN, tint: 0.6, solid: 0.16, fade: 26, texture: 0.42, glyphs: ':.·' });
  farPanes = skyline(strip, ctx, { base: crest, seed: 13, width: [3, 5], height: [2, 3], gap: [2, 26], roofs: ['pitched', 'pitched', 'flat'], ink: 0.45, hue: ROSE, tint: 0.7, solid: 0.16, window: { hue: BRASS, lit: 0.6, hot: 0.12, pitch: 2 } }).windows;
  masts = [];
  for (const [f, tall] of [[0.2, 11], [0.67, 8]]) {
    const c = Math.round(strip.period * f), h = Math.round(tall * u), b = crest[c];
    for (let k = 1; k <= h; k++) plot(strip, ctx, c, b - k, k % 3 ? '|' : '+', 0.5, STEEL, 0.6);
    masts.push(c, b - h - 1);
  }
}

// a tower of downtown that stands in front of the skyline: walls, mullions, a crown by kind, windows for `panes`
function tower(strip, ctx, c, base, w, h, glass) {
  const top = base - h, c1 = c + w - 1, mid = c + (w >> 1);
  erase(strip, c - 1, top - 9, c1 + 1, base);
  strip.fill(c, top, c1, base + 1, 0.24, STEEL);
  for (let r = top; r <= base; r++) { plot(strip, ctx, c, r, '|', 0.6, STEEL, 0.8); plot(strip, ctx, c1, r, '|', 0.6, STEEL, 0.8); }
  if (glass) {
    for (let q = c; q <= c1; q += 2) { const rise = q === mid || q === mid - 1 ? 4 : q === c || q >= c1 - 1 ? 3 : 1; for (let k = 1; k <= rise; k++) plot(strip, ctx, q, top - k, k === rise ? '^' : '|', 0.6, STEEL, 0.85, k === rise ? 0.15 : 0); }
    for (let q = c + 2; q < c1; q += 2) for (let r = top + 1; r < base; r++) plot(strip, ctx, q, r, '╎', 0.4, STEEL, 0.6);
  } else {
    for (let q = c; q <= c1; q++) { plot(strip, ctx, q, top, '=', 0.6, STEEL, 0.8); plot(strip, ctx, q, top + 3, '-', 0.45, STEEL, 0.6); }
    strip.fill(c + 2, top - 2, c1 - 2, top - 1, 0.24, STEEL);
    for (let q = c + 2; q <= c1 - 2; q++) plot(strip, ctx, q, top - 2, '_', 0.6, STEEL, 0.8);
    for (let k = 3; k <= 8; k++) plot(strip, ctx, mid, top - k, k === 8 ? '·' : '|', 0.6, BRASS, 0.85, k === 8 ? 0.4 : 0);
  }
  for (let r = top + (glass ? 2 : 5); r < base - 1; r += 2) {
    for (let q = c + (glass ? 1 : 2); q <= c1 - 1; q += 2) {
      if (cellRand(q * 131 + r, 27) < 0.55) { panes.push(strip.wrap(q), r); plot(strip, ctx, q, r, '■', 0.7, BRASS, 0.9, ctx.dark ? 0.22 : 0.18); } else if (!glass) plot(strip, ctx, q, r, '·', 0.4, STEEL, 0.5);
    }
  }
}

function paintTown(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.34), P = strip.period;
  townStrip = strip;
  const crest = ground(strip, ctx, { row: base + 1, bumps: 1, size: 30, seed: 21, ink: 0.5, hue: STEEL, tint: 0.6, solid: 0.2, fade: 30, texture: 0.5, floor: 0.4, glyphs: '.,·:' });
  panes = skyline(strip, ctx, { base: crest, seed: 23, width: [Math.round(8 * u), Math.round(15 * u)], height: [Math.round(9 * u), Math.round(27 * u)], gap: [0, 4], roofs: ['flat', 'stepped', 'flat', 'spire', 'pitched'], ink: 0.55, hue: STEEL, tint: 0.75, solid: 0.22, antenna: 0.35, window: { hue: BRASS, lit: 0.5, hot: ctx.dark ? 0.22 : 0.18, pitch: 2 } }).windows;
  tower(strip, ctx, Math.round(P * 0.1), base, Math.round(13 * u) | 1, Math.round(31 * u), true);
  tower(strip, ctx, Math.round(P * 0.36), base, Math.round(11 * u) | 1, Math.round(37 * u), false);
  // the wooded hill beside downtown, steep toward the city, with houses on its top and the incline on its face
  const h0 = Math.round(P * 0.55), h1 = Math.round(P * 0.97), high = Math.round(25 * u);
  const topOf = (c) => { const t = (c - h0) / (h1 - h0); return base + 1 - Math.round(high * smooth(0, 0.14, t) * (1 - smooth(0.34, 1, t)) * (0.9 + 0.2 * cellRand(c >> 3, 24))); };
  for (let c = h0; c <= h1; c++) {
    const top = topOf(c), slope = topOf(c + 1) - topOf(c - 1);
    erase(strip, c, top - 12, c, base + 1);
    strip.fill(c, top, c, strip.rows - 1, 0.22, GREEN);
    plot(strip, ctx, c, top, slope < -1 ? '/' : slope > 1 ? '\\' : '_', 0.55, GREEN, 0.75);
    for (let r = top + 1; r <= base + 1; r++) { const v = cellRand(c * 57 + r, 25); if (v < 0.5) plot(strip, ctx, c, r, v < 0.12 ? 'o' : v < 0.24 ? '°' : v < 0.37 ? '•' : ':', 0.45, GREEN, 0.7); }
  }
  for (let c = h0 + Math.round(34 * u), n = 0; c < h1 - 60 * u; c += 7 + Math.round(9 * cellRand(n++, 26))) {
    const w = 4 + Math.round(2 * cellRand(n, 28)), b = Math.max(topOf(c), topOf(c + w)), lit = cellRand(n, 29) < 0.7;
    sprite(strip, ctx, c, b - 3, [` /${'^'.repeat(w - 2)}\\ `, `|${' '.repeat(w)}|`, `|${' '.repeat(w)}|`], { ink: 0.55, hue: ROSE, tint: 0.8, solid: 0.24 });
    if (lit) { panes.push(strip.wrap(c + 2), b - 2); plot(strip, ctx, c + 2, b - 2, '■', 0.7, BRASS, 0.9, 0.2); }
  }
  track = [];
  for (let k = 0, c = h0 + Math.round(3 * u); k < high + 6; k++, c++) {
    if (k > 4 && topOf(c) <= base - k) break;
    track.push(c, base - k);
    plot(strip, ctx, c, base - k, '/', 0.65, BRASS, 0.9);
    if (k % 3 === 0) for (let r = base - k + 1; r < topOf(c); r++) plot(strip, ctx, c, r, '╎', 0.45, BRASS, 0.7);
  }
  if (track.length) {
    sprite(strip, ctx, track[0] - 5, base - 2, [' ___ ', '|■ ■|', '|___|'], { ink: 0.6, hue: ROSE, tint: 0.85, solid: 0.26 });
    sprite(strip, ctx, track.at(-2) + 1, track.at(-1) - 3, [' /^\\ ', '|■ ■|', '|___|'], { ink: 0.6, hue: ROSE, tint: 0.85, solid: 0.26 });
  }
}

// one span of the bridge between the columns c0 and c1, by kind; the points of its arch or cables go to `strings`
function span(strip, ctx, c0, c1, kind, u) {
  const len = c1 - c0, dr = deckRow, chord = (q, r, ch) => { plot(strip, ctx, q, r, ch, 0.65, BRASS, 0.9); if (q % 2 === 0) strings.push(strip.wrap(q), r); };
  const glyphOf = (d) => (d < -0.5 ? '/' : d > 0.5 ? '\\' : '_');
  if (kind === 'arch') {
    const rise = Math.round(15 * u), yOfArch = (q) => dr - 1 - Math.round(rise * Math.sin((Math.PI * (q - c0)) / len));
    for (let q = c0; q <= c1; q++) {
      const r = yOfArch(q);
      chord(q, r, glyphOf(yOfArch(q + 1) - yOfArch(q - 1)));
      plot(strip, ctx, q, r + 1, '·', 0.45, BRASS, 0.7);
      if ((q - c0) % 4 === 2) for (let y = r + 2; y < dr; y++) plot(strip, ctx, q, y, '╎', 0.45, BRASS, 0.7);
    }
  } else if (kind === 'cable') {
    const high = Math.round(21 * u), t0 = c0 + Math.round(len * 0.22), t1 = c0 + Math.round(len * 0.78);
    const sag = (q) => (q < t0 ? dr - 1 - Math.round((high - 1) * ((q - c0) / (t0 - c0)) ** 1.6) : q > t1 ? dr - 1 - Math.round((high - 1) * ((c1 - q) / (c1 - t1)) ** 1.6) : dr - high + Math.round((high - 3) * (1 - (2 * (q - t0) / (t1 - t0) - 1) ** 2)));
    for (let q = c0; q <= c1; q++) {
      const r = sag(q);
      chord(q, r, glyphOf(sag(q + 1) - sag(q - 1)));
      if ((q - c0) % 3 === 1) for (let y = r + 1; y < dr; y++) plot(strip, ctx, q, y, '╎', 0.4, BRASS, 0.65);
    }
    for (const t of [t0, t1]) {
      strip.fill(t - 1, dr - high - 1, t + 1, waterRow + 1, 0.3, STEEL);
      for (let r = dr - high - 1; r <= waterRow + 1; r++) { plot(strip, ctx, t - 1, r, '|', 0.65, STEEL, 0.85); plot(strip, ctx, t + 1, r, '|', 0.65, STEEL, 0.85); plot(strip, ctx, t, r, r % 4 ? '▒' : '=', 0.55, STEEL, 0.8); }
      plot(strip, ctx, t, dr - high - 2, '▲', 0.7, STEEL, 0.9);
    }
  } else if (kind === 'truss') {
    const deep = Math.max(4, Math.round(7 * u));
    for (let q = c0; q <= c1; q++) {
      chord(q, dr - deep, '=');
      const ph = (q - c0) % (2 * (deep - 1)), k = ph < deep - 1 ? ph : 2 * (deep - 1) - 1 - ph;
      plot(strip, ctx, q, dr - 1 - k, ph < deep - 1 ? '/' : '\\', 0.6, BRASS, 0.85);
      if (ph === 0) for (let y = dr - deep + 1; y < dr; y++) plot(strip, ctx, q, y, '|', 0.55, BRASS, 0.8);
    }
  }
}

function paintRiver(strip, ctx) {
  const u = unit(ctx), P = strip.period;
  riverStrip = strip;
  waterRow = baseRow(ctx, 0.6) - Math.round(17 * u);
  deckRow = waterRow - Math.max(3, Math.round(6 * u));
  ground(strip, ctx, { row: waterRow, bumps: 0, seed: 31, ink: 0.55, hue: STEEL, tint: 0.75, solid: 0.24, foot: 0.6, fade: 44, texture: 0.34, floor: 0.6, glyphs: '-~·-', edge: '~' });
  // swell: runs of wave glyphs that are longer and farther apart toward the near bank
  for (let r = waterRow + 2; r < strip.rows; r += 1 + Math.floor((r - waterRow) / 9)) {
    const far = Math.min(1, (r - waterRow) / (40 * u));
    scatter(strip, 33 + r, 7 + 10 * far, 20 + 26 * far, (c, n, rnd) => { const len = 2 + Math.round((3 + 8 * far) * rnd); for (let j = 0; j < len; j++) plot(strip, ctx, c + j, r, j % 3 === 2 ? '-' : '~', 0.6, STEEL, 0.85, far * 0.08); });
  }
  // the bridge: a deck across the whole strip on stone piers, with three spans that carry a structure
  strings = []; deckLamps = [];
  const feature = [[0.04, 84, 'arch'], [0.37, 108, 'cable'], [0.73, 68, 'truss']].map(([f, len, kind]) => [Math.round(P * f), Math.round(P * f) + Math.round(len * u), kind]);
  strip.fill(0, deckRow, P - 1, deckRow + 1, 0.32, BRASS);
  for (let c = 0; c < P; c++) { plot(strip, ctx, c, deckRow, '=', 0.65, BRASS, 0.9); plot(strip, ctx, c, deckRow + 1, c % 4 ? '▒' : '|', 0.5, BRASS, 0.75); }
  const inSpan = (c) => feature.some(([a, b]) => c > a + 2 && c < b - 2);
  const pier = (c) => {
    strip.fill(c - 1, deckRow + 2, c + 1, waterRow + 2, 0.3, STEEL);
    for (let r = deckRow + 2; r <= waterRow + 2; r++) for (let q = c - 1; q <= c + 1; q++) plot(strip, ctx, q, r, r > waterRow ? '▓' : q === c ? '░' : '|', 0.55, STEEL, 0.8);
  };
  for (const [a, b, kind] of feature) { span(strip, ctx, a, b, kind, u); pier(a); pier(b); }
  scatter(strip, 35, Math.round(14 * u), Math.round(22 * u), (c) => { if (!inSpan(c) && !feature.some(([a, b]) => Math.abs(c - a) < 6 || Math.abs(c - b) < 6)) pier(c); });
  for (let c = 4; c < P; c += 9) {
    deckLamps.push(c, deckRow - 2);
    plot(strip, ctx, c, deckRow - 1, '|', 0.5, BRASS, 0.75); plot(strip, ctx, c, deckRow - 2, '°', 0.75, BRASS, 0.95, 0.25);
    for (let k = 1, len = 3 + Math.round(4 * cellRand(c, 36)); k <= len; k++) plot(strip, ctx, c + (k > 2 && k % 2 ? 1 : 0), waterRow + k, '╎', 0.6 - 0.06 * k, BRASS, 0.85); // its light on the water
  }
  buoys = [];
  scatter(strip, 37, 46, 90, (c, n, rnd) => {
    const r = waterRow + 5 + Math.round(rnd * 22 * u);
    if (n % 3 === 2) sprite(strip, ctx, c, r - 1, ROWBOAT, { ink: 0.65, hue: ROSE, tint: 0.85, solid: 0.26 });
    else { buoys.push(c, r - 2); sprite(strip, ctx, c, r - 1, ['▲', '█'], { ink: 0.65, hue: ROSE, tint: 0.9, solid: 0.26 }); plot(strip, ctx, c, r - 2, '°', 0.7, BRASS, 0.9, 0.2); }
  });
}

// a house of the neighbourhood: walls, a roof by kind (0 a gable, 1 a flat roof with a cornice, 2 a mansard with a dormer), a chimney, a door, and windows two cells square that go to `homes`
function house(strip, ctx, c, base, w, h, kind, wall) {
  const top = base - h, c1 = c + w - 1, mid = c + (w >> 1), roof = wall === STEEL ? ROSE : STEEL;
  strip.fill(c, top, c1, base + 2, 0.27, wall);
  for (let r = top; r <= base; r++) { plot(strip, ctx, c, r, '|', 0.65, wall, 0.85); plot(strip, ctx, c1, r, '|', 0.65, wall, 0.85); }
  for (let q = c - 1; q <= c1 + 1; q++) plot(strip, ctx, q, top, '=', 0.65, roof, 0.85);
  let peak = top;
  if (kind === 1) {
    for (let q = c; q <= c1; q++) plot(strip, ctx, q, top - 1, (q - c) % 3 === 1 ? '▒' : '_', 0.55, roof, 0.8);
    peak = top - 1;
  } else {
    const rh = kind === 0 ? Math.max(3, Math.round(w / 2.3)) : Math.max(3, Math.round(h / 4));
    for (let k = 0; k < rh; k++) {
      const half = kind === 0 ? Math.round((w / 2 + 1) * (1 - k / rh)) : Math.round(w / 2) - k, r = top - 1 - k;
      strip.fill(mid - half, r, mid + half, r, 0.32, roof);
      for (let q = mid - half + 1; q < mid + half; q++) plot(strip, ctx, q, r, kind === 2 && k === rh - 1 ? '_' : (q + r) % 2 ? '░' : '▒', 0.5, roof, 0.75);
      plot(strip, ctx, mid - half, r, '/', 0.65, roof, 0.9); plot(strip, ctx, mid + half, r, '\\', 0.65, roof, 0.9);
    }
    if (kind === 2) { homes.push(strip.wrap(mid - 1), top - 2, 1); plot(strip, ctx, mid - 1, top - 2, '■', 0.75, BRASS, 0.95, 0.2); plot(strip, ctx, mid, top - 2, '■', 0.75, BRASS, 0.95, 0.2); }
    peak = top - rh;
    const cc = c + 2 + ((w * 7) % 3);
    sprite(strip, ctx, cc, peak, ['▓▓', '██', '██'], { ink: 0.6, hue: wall, tint: 0.8, solid: 0.3 });
  }
  for (let r = top + 2; r + 1 <= base - 1; r += 4) {
    for (let q = c + 2; q + 1 <= c1 - 2; q += 4) {
      if (r + 4 > base - 1 && Math.abs(q - mid) < 3) continue; // the door stands here
      const lit = cellRand(q * 71 + r, 47) < 0.6;
      homes.push(strip.wrap(q), r, 2);
      for (let j = 0; j < 4; j++) plot(strip, ctx, q + (j & 1), r + (j >> 1), lit ? '■' : '░', lit ? 0.75 : 0.45, lit ? BRASS : wall, lit ? 0.95 : 0.5, lit ? (ctx.dark ? 0.22 : 0.16) : 0);
      plot(strip, ctx, q, r + 2, '-', 0.5, roof, 0.7); plot(strip, ctx, q + 1, r + 2, '-', 0.5, roof, 0.7);
    }
  }
  for (let r = base - 2; r <= base; r++) { plot(strip, ctx, mid - 1, r, '▓', 0.6, roof, 0.8); plot(strip, ctx, mid, r, '▓', 0.6, roof, 0.8); }
  plot(strip, ctx, mid - 1, base - 3, '_', 0.6, roof, 0.8); plot(strip, ctx, mid, base - 3, '_', 0.6, roof, 0.8);
  return peak;
}

// the church: a nave with arched windows and a tower with a spire and a cross
function church(strip, ctx, c, base, u) {
  const nw = Math.round(22 * u), nh = Math.round(13 * u), tw = Math.max(5, Math.round(7 * u) | 1), th = Math.round(27 * u), tc = c + nw, mid = tc + (tw >> 1);
  house(strip, ctx, c, base, nw, nh, 0, STEEL);
  for (let q = c + 3; q < c + nw - 3; q += 4) { plot(strip, ctx, q, base - nh + 1, '▲', 0.65, BRASS, 0.9, 0.15); }
  strip.fill(tc, base - th, tc + tw - 1, base + 2, 0.3, STEEL);
  for (let r = base - th; r <= base; r++) { plot(strip, ctx, tc, r, '|', 0.65, STEEL, 0.85); plot(strip, ctx, tc + tw - 1, r, '|', 0.65, STEEL, 0.85); if ((base - r) % 6 === 5) for (let q = tc + 1; q < tc + tw - 1; q++) plot(strip, ctx, q, r, '-', 0.5, STEEL, 0.7); }
  plot(strip, ctx, mid, base - th + 3, 'O', 0.75, BRASS, 0.95, 0.25); plot(strip, ctx, mid, base - th + 8, '▲', 0.65, BRASS, 0.9); plot(strip, ctx, mid, base - th + 9, '█', 0.6, BRASS, 0.85);
  const sh = Math.round(11 * u);
  for (let k = 0; k < sh; k++) {
    const half = Math.round((tw / 2) * (1 - k / sh)), r = base - th - 1 - k;
    strip.fill(mid - half, r, mid + half, r, 0.32, ROSE);
    if (half === 0) plot(strip, ctx, mid, r, '|', 0.65, ROSE, 0.9); else { plot(strip, ctx, mid - half, r, '/', 0.65, ROSE, 0.9); plot(strip, ctx, mid + half, r, '\\', 0.65, ROSE, 0.9); for (let q = mid - half + 1; q < mid + half; q++) plot(strip, ctx, q, r, '░', 0.5, ROSE, 0.75); }
  }
  plot(strip, ctx, mid, base - th - sh - 1, '+', 0.75, BRASS, 0.95, 0.3);
}

// a broad tree: a trunk and a crown of four lobes whose sizes are seeded, lighter toward the upper left
function oak(strip, ctx, c, base, h, seed) {
  const trunk = Math.round(h * 0.4), R = h * 0.3, cy = base - trunk - R * 0.6;
  const lobes = [[0, 0, R * 1.2], [-R * 1.15, R * 0.35, R * (0.7 + 0.3 * cellRand(seed, 1))], [R * 1.1, R * 0.25, R * (0.65 + 0.35 * cellRand(seed, 2))], [R * (cellRand(seed, 3) - 0.5), -R * 0.85, R * (0.6 + 0.3 * cellRand(seed, 4))]];
  const inside = (q, r) => lobes.some(([x, y, rad]) => Math.hypot(q - c - x, r - cy - y) <= rad);
  for (let r = base - trunk - 2; r <= base; r++) { strip.fill(c - 1, r, c + 1, r, 0.32, BRASS); plot(strip, ctx, c - 1, r, '|', 0.65, BRASS, 0.8); plot(strip, ctx, c, r, r % 3 ? '▒' : '░', 0.5, BRASS, 0.7); plot(strip, ctx, c + 1, r, '|', 0.65, BRASS, 0.8); }
  plot(strip, ctx, c - 2, base, '/', 0.6, BRASS, 0.8); plot(strip, ctx, c + 2, base, '\\', 0.6, BRASS, 0.8);
  const reach = Math.ceil(R * 2.2);
  for (let r = Math.floor(cy - reach); r <= cy + reach; r++) {
    for (let q = c - reach; q <= c + reach; q++) {
      if (!inside(q, r)) { if (inside(q, r + 1)) plot(strip, ctx, q, r, '_', 0.6, GREEN, 0.85); continue; }
      strip.fill(q, r, q, r, 0.3, GREEN);
      const shade = (q - c + (r - cy)) / (2 * R), v = cellRand(q * 71 + r * 13, seed + 5);
      if (!inside(q - 1, r)) plot(strip, ctx, q, r, '(', 0.7, GREEN, 0.9);
      else if (!inside(q + 1, r)) plot(strip, ctx, q, r, ')', 0.7, GREEN, 0.9);
      else if (v < 0.28 + 0.2 * shade) plot(strip, ctx, q, r, '▒', 0.55, GREEN, 0.8);
      else if (v < 0.62) plot(strip, ctx, q, r, '░', 0.55, GREEN, 0.85);
      else if (v < 0.7) plot(strip, ctx, q, r, 'o', 0.6, GREEN, 0.95, shade < 0 ? 0.12 : 0);
    }
  }
}

function paintBank(strip, ctx) {
  const u = unit(ctx), P = strip.period;
  bankRow = baseRow(ctx, 0.82);
  const crest = ridge(strip, ctx, { base: bankRow + 2, height: 7 * u, size: 70, seed: 41, ink: 0.55, hue: GREEN, tint: 0.65, solid: 0.24, fade: 26, texture: 0.55, floor: 0.5, glyphs: '.,;\'":' });
  const lot = (c, w) => { let b = 0; for (let q = c; q < c + w; q++) b = Math.max(b, crest[strip.wrap(q)]); return b; };
  homes = []; streetLamps = [];
  const churchAt = Math.round(P * 0.58), stackAt = Math.round(P * 0.17);
  for (let c = 3, n = 0; c < P - 20 * u; n++) {
    if (c <= churchAt && c + 22 * u > churchAt) { church(strip, ctx, c + 2, lot(c + 2, Math.round(30 * u)), u); c += Math.round(34 * u) + 6; continue; }
    const w = Math.round((11 + 7 * cellRand(n, 42)) * u) | 1, h = Math.round((12 + 11 * cellRand(n, 43)) * u);
    house(strip, ctx, c, lot(c, w), w, h, Math.floor(cellRand(n, 44) * 3), [ROSE, BRASS, ROSE, STEEL][n & 3]);
    c += w;
    if (cellRand(n, 45) < 0.45) continue; // the next house joins this one
    const gap = Math.round((9 + 12 * cellRand(n, 46)) * u), at = c + (gap >> 1), b = crest[strip.wrap(at)];
    if (Math.abs(at - stackAt) < 14 * u) {
      const tall = Math.round(38 * u);
      strip.fill(at - 1, b - tall, at + 1, b + 2, 0.3, ROSE);
      for (let r = b - tall; r <= b; r++) { plot(strip, ctx, at - 1, r, '|', 0.65, ROSE, 0.85); plot(strip, ctx, at + 1, r, '|', 0.65, ROSE, 0.85); plot(strip, ctx, at, r, (b - r) % 5 === 4 ? '=' : '░', 0.5, ROSE, 0.75); }
      for (let q = at - 2; q <= at + 2; q++) plot(strip, ctx, q, b - tall - 1, '_', 0.65, ROSE, 0.85);
    } else if (n % 2) {
      oak(strip, ctx, at, b, Math.round((13 + 6 * cellRand(n, 48)) * u), 50 + n);
    } else {
      const tall = Math.round(8 * u);
      for (let r = b - tall; r < b; r++) plot(strip, ctx, at, r, '|', 0.6, STEEL, 0.8);
      streetLamps.push(at, b - tall - 1);
      plot(strip, ctx, at, b - tall - 1, '●', 0.8, BRASS, 1, 0.25);
    }
    c += gap;
  }
}

function paintPark(strip, ctx) {
  const u = unit(ctx), P = strip.period;
  parkRow = ctx.ground;
  ground(strip, ctx, { row: parkRow, bumps: 0, seed: 61, ink: 0.6, hue: BRASS, tint: 0.6, solid: 0.3, fade: 12, texture: 0.7, floor: 0.6, glyphs: '_.-=,:', edge: '=' });
  // the railing on the river side of the walk
  for (let c = 0; c < P; c++) {
    plot(strip, ctx, c, parkRow - 3, '=', 0.7, STEEL, 0.85);
    if (c % 12 === 0) for (let r = parkRow - 4; r < parkRow; r++) plot(strip, ctx, c, r, r === parkRow - 4 ? '▲' : '█', 0.65, STEEL, 0.85);
    else if (c % 2 === 0) for (let r = parkRow - 2; r < parkRow; r++) plot(strip, ctx, c, r, '╎', 0.55, STEEL, 0.75);
  }
  // flower beds and grass in front of the walk
  scatter(strip, 63, 16, 44, (c, n, rnd) => {
    const len = 5 + Math.round(9 * rnd);
    for (let j = 0; j < len; j++) { plot(strip, ctx, c + j, parkRow + 3, cellRand(c + j, 64) < 0.5 ? '*' : '"', 0.7, n % 2 ? ROSE : BRASS, 0.95, 0.1); plot(strip, ctx, c + j, parkRow + 4, j % 2 ? ',' : ';', 0.6, GREEN, 0.85); }
  });
  // a border of clipped bushes in flower along the near edge of the walk
  scatter(strip, 67, 9, 24, (c, n, rnd) => {
    const w = 5 + Math.round(7 * rnd), h = 3 + (n % 3 === 0 ? 1 : 0), b = parkRow + 8, hue = n % 2 ? ROSE : BRASS;
    for (let k = 0; k < h; k++) {
      const half = Math.round((w / 2) * Math.sqrt(1 - (k / h) ** 2)), r = b - k;
      strip.fill(c - half, r, c + half, r, 0.32, GREEN);
      for (let q = c - half; q <= c + half; q++) {
        const v = cellRand(q * 37 + r, 68 + n);
        if (q === c - half) plot(strip, ctx, q, r, '(', 0.7, GREEN, 0.9); else if (q === c + half) plot(strip, ctx, q, r, ')', 0.7, GREEN, 0.9);
        else if (v < 0.2) plot(strip, ctx, q, r, '*', 0.8, hue, 0.95, 0.15); else plot(strip, ctx, q, r, v < 0.6 ? '░' : '▒', 0.55, GREEN, 0.85);
      }
    }
  });
  lanterns = [];
  const post = Math.round(30 * u);
  scatter(strip, 65, 54, 92, (c, n) => {
    if (n % 2) { oak(strip, ctx, c, parkRow, Math.round((34 + 12 * cellRand(n, 66)) * u), 70 + n); return; }
    for (let r = parkRow - post + 2; r < parkRow; r++) plot(strip, ctx, c, r, r === parkRow - Math.round(post / 2) ? '+' : '▓', 0.7, STEEL, 0.85);
    sprite(strip, ctx, c - 1, parkRow - 1, ['▓▓▓'], { ink: 0.7, hue: STEEL, tint: 0.85, solid: 0.3 });
    for (let q = -2; q <= 2; q++) plot(strip, ctx, c + q, parkRow - post + 1, q === 0 ? '+' : Math.abs(q) === 2 ? (q < 0 ? '(' : ')') : '-', 0.75, STEEL, 0.9);
    plot(strip, ctx, c, parkRow - post, '^', 0.75, STEEL, 0.9);
    for (const s of [-2, 2]) { celestial(strip, ctx, { c: c + s, r: parkRow - post + 2, radius: 0.5, hue: BRASS, hot: ctx.dark ? 0.4 : 0.35, halo: 3.5 }); lanterns.push(strip.wrap(c + s), parkRow - post + 2); }
    sprite(strip, ctx, c + 6 + (n % 3) * 3, parkRow - 3, BENCH, { ink: 0.7, hue: BRASS, tint: 0.85, solid: 0.3 });
  });
}

// rows of characters as an actor of a layer: a space inside a row is an empty cell, so that the actor hides the glyphs under it
function stamp(live, ctx, c, r, rows, ink, hue, tint, hot = 0) {
  rows.forEach((row, k) => {
    const first = row.search(/\S/), last = row.trimEnd().length - 1;
    for (let j = first; first >= 0 && j <= last; j++) { if (row[j] === ' ') live.put(c + j, r + k, ctx.BLANK, 0); else plot(live, ctx, c + j, r + k, row[j], ink, hue, tint, hot); }
  });
}

function liveHills(live, ctx) {
  for (let k = 0; k < farPanes.length; k += 2) if (ctx.solved < 0.5 && Math.sin(ctx.time * DUSK + cellRand(farPanes[k] * 31 + farPanes[k + 1], 71) * 6.28) < -0.2) plot(live, ctx, farPanes[k], farPanes[k + 1], '·', 0.3, ROSE, 0.4);
  for (let k = 0; k < masts.length; k += 2) plot(live, ctx, masts[k], masts[k + 1], '•', 0.7, ROSE, 0.9, 0.25 + 0.2 * Math.sin(ctx.time * 0.9 + k));
}

// the windows of downtown come on and go out over minutes; a typed letter flares the ones over its column, a finished entry runs a wave of light through them; the incline car climbs
function liveTown(live, ctx) {
  const t = ctx.time, front = waveAge < WAVE_LIFE ? townStrip.col(xOf(ctx, 0) + (waveAge / WAVE_LIFE) * ctx.width) : -1, above = ringAge < RING_LIFE ? townStrip.col(ringX) : -99;
  for (let k = 0; k < panes.length; k += 2) {
    const c = panes[k], r = panes[k + 1], d = front < 0 ? 99 : Math.min(Math.abs(c - front), live.period - Math.abs(c - front));
    if (d < 9) plot(live, ctx, c, r, '■', 0.8, BRASS, 1, 0.6 * (1 - d / 9));
    else if (Math.abs(c - above) < 6) plot(live, ctx, c, r, '■', 0.85, BRASS, 1, 0.7 * (1 - ringAge / RING_LIFE));
    else if (ctx.solved < 0.5 && Math.sin(t * DUSK + cellRand(c * 97 + r, 61) * 6.28) < -0.15) plot(live, ctx, c, r, '·', 0.4, STEEL, 0.4);
  }
  if (!track.length) return;
  const n = track.length / 2, at = ctx.still ? n >> 1 : Math.round((n - 1) * (0.5 - 0.5 * Math.cos(t * 0.12))), c = track[2 * at], r = track[2 * at + 1];
  stamp(live, ctx, c - 1, r - 2, ['___', '[■]'], 0.8, ROSE, 0.95, 0.15);
}

function liveRiver(live, ctx) {
  const t = ctx.time, P = live.period, shimmer = shimmerAge < SHIMMER_LIFE ? Math.sin((Math.PI * shimmerAge) / SHIMMER_LIFE) : 0, lit = Math.max(ctx.solved, showAge < SHOW_LIFE ? 1 : 0);
  for (let k = 0; k < deckLamps.length; k += 2) plot(live, ctx, deckLamps[k], deckLamps[k + 1], '°', 0.75, BRASS, 0.95, (ctx.dark ? 0.25 : 0.2) + 0.12 * Math.sin(t * 0.7 + k) + 0.3 * lit);
  if (lit > 0.3) for (let k = 0; k < strings.length; k += 2) plot(live, ctx, strings[k], strings[k + 1], '●', 0.8, HUES[((k >> 1) + Math.floor(t * 1.5)) & 3], 0.95, 0.3);
  for (let k = 0; k < buoys.length; k += 2) plot(live, ctx, buoys[k], buoys[k + 1], '°', 0.75, BRASS, 0.95, 0.2 + 0.25 * (0.5 + 0.5 * Math.sin(t * 1.1 + k)));
  // the lights on the water
  const glints = 70 + Math.round(90 * shimmer);
  for (let k = 0; k < glints; k++) {
    const on = Math.sin(t * 0.7 + k * 1.7);
    if (on < 0.25 && k < 70) continue;
    const c = Math.floor(cellRand(k, 81) * P), r = waterRow + 2 + Math.floor(cellRand(k, 82) ** 1.5 * 34 * unit(ctx));
    for (let j = 0; j < 2 + (k % 3); j++) plot(live, ctx, c + j, r, '-', 0.7, k % 3 ? BRASS : ROSE, 0.9, 0.12 + 0.3 * shimmer + 0.1 * on);
  }
  if (ringAge < RING_LIFE) {
    const c0 = riverStrip.col(ringX), u = ringAge / RING_LIFE;
    for (let j = 0; j < 4; j++) {
      const rad = Math.round((4 + 60 * u) * (1 + j * 0.2)), r = waterRow + 4 + j * 3;
      plot(live, ctx, c0 - rad, r, '(', 0.8 * (1 - u), BRASS, 0.95, 0.5 * (1 - u)); plot(live, ctx, c0 + rad, r, ')', 0.8 * (1 - u), BRASS, 0.95, 0.5 * (1 - u));
      for (const s of [-1, 1]) for (let q = 2; q < 9; q++) plot(live, ctx, c0 + s * (rad - q), r, '~', 0.7 * (1 - u), STEEL, 0.9, 0.35 * (1 - u) * (1 - q / 9));
    }
  }
  if (ctx.still) return;
  for (let k = 0; k < 9; k++) {
    const dir = k % 2 ? 1 : -1, c = Math.floor(cellRand(k, 83) * P + dir * t * (2.2 + cellRand(k, 84)));
    plot(live, ctx, c, deckRow - 1, '■', 0.75, HUES[k & 3], 0.9); plot(live, ctx, c + dir, deckRow - 1, '•', 0.8, dir > 0 ? BRASS : ROSE, 1, 0.4);
  }
  stamp(live, ctx, Math.floor(P * 0.2 - t * 0.9), waterRow + Math.round(10 * unit(ctx)) - 6, STEAMER, 0.8, ROSE, 0.9, 0.05);
  stamp(live, ctx, Math.floor(P * 0.55 + t * 0.5), waterRow + Math.round(22 * unit(ctx)) - 3, BARGE, 0.75, BRASS, 0.85);
}

function liveBank(live, ctx) {
  const t = ctx.time;
  for (let k = 0; k < homes.length; k += 3) {
    const c = homes[k], r = homes[k + 1], tall = homes[k + 2];
    if (ctx.solved >= 0.5) { for (let j = 0; j < 2 * tall; j++) plot(live, ctx, c + (j & 1), r + (j >> 1), '■', 0.75, BRASS, 0.95, ctx.dark ? 0.22 : 0.16); continue; }
    if (Math.sin(t * DUSK * 1.3 + cellRand(c * 53 + r, 62) * 6.28) < -0.45) for (let j = 0; j < 2 * tall; j++) plot(live, ctx, c + (j & 1), r + (j >> 1), '░', 0.45, STEEL, 0.5);
  }
  for (let k = 0; k < streetLamps.length; k += 2) plot(live, ctx, streetLamps[k], streetLamps[k + 1], '●', 0.8, BRASS, 1, (ctx.dark ? 0.3 : 0.25) + 0.1 * Math.sin(t * 0.8 + k) + 0.2 * ctx.solved);
}

function livePark(live, ctx) {
  const t = ctx.time, P = live.period;
  for (let k = 0; k < lanterns.length; k += 2) plot(live, ctx, lanterns[k], lanterns[k + 1], '●', 0.85, BRASS, 1, (ctx.dark ? 0.4 : 0.35) + 0.1 * Math.sin(t * 0.6 + k) + 0.2 * ctx.solved);
  if (ctx.still) return;
  const step = Math.floor(t * 2.4) & 1, c = Math.floor(P * 0.3 + t * 1.6);
  stamp(live, ctx, c, parkRow - 4, WALKER[step], 0.85, ROSE, 0.95);
  plot(live, ctx, c + 3, parkRow - 2, '-', 0.6, BRASS, 0.8); plot(live, ctx, c + 4, parkRow - 2, '-', 0.6, BRASS, 0.8);
  stamp(live, ctx, c + 5, parkRow - 3, DOG[1 - step], 0.85, STEEL, 0.9);
  stamp(live, ctx, Math.floor(P * 0.8 - t * 3.2), parkRow - 3, CYCLIST, 0.85, BRASS, 0.95);
}

/**
 * The scene of Home.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'mood-home',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky },
    { id: 'hills', depth: 0.12, period: PERIOD.hills, paint: paintHills, live: liveHills },
    { id: 'town', depth: 0.34, period: PERIOD.town, paint: paintTown, live: liveTown },
    { id: 'river', depth: 0.6, period: PERIOD.river, paint: paintRiver, live: liveRiver },
    { id: 'bank', depth: 0.82, period: PERIOD.bank, paint: paintBank, live: liveBank },
    { id: 'park', depth: 1, period: PERIOD.park, paint: paintPark, live: livePark },
  ],

  lift: (ctx) => [{ r0: ctx.ground - 5, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') { ringAge = 0; ringX = Number.isFinite(d.x) ? d.x : ctx.width / 2; }
    else if (kind === 'word') waveAge = 0;
    else if (kind === 'check' || kind === 'reveal') shimmerAge = 0;
    else if (kind === 'solve') { showAge = 0; showAt = 0; shimmerAge = 0; }
  },

  busy: () => ringAge < RING_LIFE || waveAge < WAVE_LIFE || shimmerAge < SHIMMER_LIFE || showAge < SHOW_LIFE || geeseAge < GEESE_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time;
    ringAge += dt; waveAge += dt; shimmerAge += dt; showAge += dt; geeseAge += dt;
    if (!ctx.still && geeseAge > GEESE_LIFE && t >= geeseAt) { geeseAge = 0; geeseCount++; geeseAt = t + GEESE_EVERY * (0.7 + 0.6 * cellRand(geeseCount, 9)); }
    if (geeseAge < GEESE_LIFE) {
      // a skein of geese: a V that crosses the sky, each bird a wing glyph that beats
      const p = geeseAge / GEESE_LIFE, lead = Math.round(-12 + p * (ctx.cols + 40)), row = ctx.top + 4 + Math.round(3 * Math.sin(p * 5 + geeseCount));
      for (let k = 0; k < 11; k++) {
        const j = (k + 1) >> 1, side = k % 2 ? 1 : -1;
        plot(layer, ctx, lead - j * 2, row + side * j, Math.floor(t * 3 + k) % 2 ? '^' : '-', 0.65, STEEL, 0.6);
      }
    }
    while (showAge < SHOW_LIFE - 0.6 && showAge >= showAt) {
      // fireworks: a burst of sparks somewhere in the sky, five a second
      showAt += 0.2;
      const k = ++seq, x = ctx.width * (0.06 + 0.88 * cellRand(k, 1)), y = yOf(ctx, ctx.top + 3 + Math.round((baseRow(ctx, 0.34) - ctx.top) * cellRand(k, 2)));
      for (let i = 0; i < 36; i++) { const a = (i / 36) * 6.283, v = (i % 3 ? 62 : 34) + 16 * cellRand(k + i, 3); ctx.emit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8, hue: HUES[(k + (i % 3 ? 0 : 2)) & 3], life: 0, spark: true }); }
    }
  },

  particles: {
    max: MAX_FLIES,
    rate: 4,
    spawn(ctx) {
      const n = ++spawned;
      return { x: cellRand(n, 1) * ctx.width, y: yOf(ctx, bankRow - 8 + cellRand(n, 2) * (parkRow - bankRow + 6)), ph: cellRand(n, 3) * 6.28, life: 0, span: 8 + 8 * cellRand(n, 4) };
    },
    step(p, dt) {
      p.life += dt;
      if (p.spark) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 24 * dt; return p.life < 1.7; }
      p.x += Math.sin(p.life * 0.7 + p.ph) * 7 * dt; p.y += Math.cos(p.life * 0.5 + p.ph) * 4 * dt;
      return p.life < p.span;
    },
    sprite(p, ctx) {
      if (p.spark) return [p.life < 0.7 ? '●' : p.life < 1.2 ? '*' : '·', 0.9 * (1 - (p.life / 1.7) ** 2), 1, ctx.dark ? 0.25 : 0.3, p.hue];
      const glow = Math.sin((Math.PI * p.life) / p.span) * (0.6 + 0.4 * Math.sin(p.life * 2 + p.ph));
      return ['·', 0.6 * glow, 0.9, (ctx.dark ? 0.5 : 0.25) * glow, BRASS];
    },
  },
};
