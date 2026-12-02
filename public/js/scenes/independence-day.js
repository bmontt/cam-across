// ── independence-day ── a harbor on a summer night with fireworks, seen from the side in six layers ──
// One bay from the stars down to the crowd on the boardwalk. The sky holds stars, a gold moon and thin
// smoke, and every few seconds a firework rises from the water, opens into a ring of sparks in red, blue
// or gold that droop in falling trails, and fades. Far back stands the city on the other shore: towers
// with antennas and windows that light and go dark one by one. In front of it lies the bay with small
// boats of four kinds, a lantern on each. Nearer is the open water with a slow swell: the barges that
// fire the show, sailing boats, and a tall ship at anchor, dressed with signal flags from bow to stern,
// whose masts rise a third of the page. Then the quay: a stone wall with a balustrade, lamp posts with
// swags of bunting between them, kiosks under striped awnings, groups of people, and two tall flagpoles
// with flags that move in the wind. Along the bottom runs the boardwalk: planks, a rail, and the nearest
// people from behind, some with a hat, a child on their shoulders, a small flag or a sparkler. Every
// layer is a solid body down to where the next one covers it and drifts sideways at its own speed, the
// far ones slowest, wrapping; the water glints, and each burst lights it in its own colour. Now and then
// a lit party boat crosses the open water. A typed letter flares the sparklers near its column and throws
// a small fountain of sparks from the rail, a finished entry launches a larger firework, Check and Reveal
// make the lamps flicker, and a solve is the finale: fireworks in mirrored pairs from the middle outwards
// and then one grand burst over the whole sky; afterwards every window stays lit and the show is quicker.
// Reduced motion shows the bay with three bursts standing in the sky.
import { cellRand } from '../ascii.js';
import { clamp, smooth, plot, yOf, colAt, rowAt, baseRow, unit, ground, skyline, stars, haze, celestial, scatter, sprite } from './kit.js';

const BLUE = 0.2, RED = 0.5, SKY = 0.7, GOLD = 0.9; // the accents of the day
const SHOW = [RED, SKY, GOLD, BLUE]; // the colours of the fireworks
const TAU = Math.PI * 2;
const FLASH_LIFE = 1.3, FLARE_LIFE = 1.2, FLICKER_LIFE = 1.2, FINALE_LIFE = 3, BOAT_LIFE = 60, EVENT_EVERY = 70; // seconds
const SHOW_EVERY = 5.5, SHOW_SOLVED = 2.6; // seconds between two fireworks at rest, and once the puzzle is solved
const MAX_SPARKS = 260, SHELLS = 12;
const PERIOD = { shore: 560, bay: 500, water: 480, quay: 420, boardwalk: 380 }; // the least width of each strip in cells
const BOATS = [
  ['  |\\   ', '  | \\  ', '__|__\\_', '\\_____/'],
  ['  _[]_  ', '_/____\\_', '\\______/'],
  ['  |  ', '__|__', '\\___/'],
  ['    |     ', ' ___|___ _', '\\▒▒▒▒▒▒▒▒/'],
];
const SLOOP = ['     |\\      ', '     | \\     ', '    /|  \\    ', '   / |   \\   ', '  /  |    \\  ', ' /___|_____\\ ', '_____|_______', '\\▓▓▓▓▓▓▓▓▓▓▓/'];
const BARGE = ['  | | |   | | |  ', ' _|_|_|___|_|_|_ ', '\\▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓/'];
const PARTY = ['       _[]_    |        ', '   ___|■ ■ ■|__|___     ', '  |● ● ● ● ● ● ● ● |\\   ', '\\▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓/ '];
const KIOSK = [' _/▓▒▓▒▓\\_ ', '     |     ', '  [=====]  '];
const FOLK = [ // people on the quay; each stands on its last row
  [' ● ', '/█\\', ' █ ', '/ \\'],
  [' ● ', '\\█/', ' █ ', '/ \\'],
  [' ●  ', '/▓\\ ', '/▓▓\\', ' || '],
  ['●', '█', '^'],
];
const BACKS = [ // the nearest people, from behind; each ends at the planks
  ['  (●)  ', ' /▒▒▒\\ ', '/▒▒▒▒▒\\', '|▒▒▒▒▒|', '|▒▒▒▒▒|'],
  [' _____ ', '  (●)  ', ' /▓▓▓\\ ', '/▓▓▓▓▓\\', '|▓▓▓▓▓|', '|▓▓▓▓▓|'],
  ['  (●)  ', '  /▓\\  ', '  (●)  ', ' /▒▒▒\\ ', '/▒▒▒▒▒\\', '|▒▒▒▒▒|', '|▒▒▒▒▒|'],
  ['  (●)  \\', ' /▓▓▓\\/ ', '/▓▓▓▓▓  ', '|▓▓▓▓▓  ', '|▓▓▓▓▓  '],
  ['  (●)  |', ' /▒▒▒\\| ', '/▒▒▒▒▒  ', '|▒▒▒▒▒  ', '|▒▒▒▒▒  '],
  [' (●)', '/▒▒▒\\', '|▒▒▒|', '|▒▒▒|'],
];

let seq = 0, spawned = 0, flashAge = 9, flashHue = RED, flareAge = 9, flareX = 0, flickerAge = 9, finaleAge = 9, finaleStep = 0, boatAge = 99, boatAt = 40, boatCount = 0, showAt = 1.2, shellNext = 0;
let panes = [], glints = [[], []], lamps = [[], [], []], poles = [], sparklers = [], barges = [], water = null, level = 0;
const shells = Array.from({ length: SHELLS }, () => ({ x: 0, y0: 0, y1: 0, age: 9, rise: 1, hue: RED, size: 1, live: false }));

// whether the page has no margins (a phone): the far layers then stand low in the band, under the sky, and rise less
const narrow = (ctx) => Math.max(ctx.margins.left.c1 - ctx.margins.left.c0, ctx.margins.right.c1 - ctx.margins.right.c0) < 5;
// the row where a far layer stands, and how much of its height it keeps
const stand = (ctx, depth) => (narrow(ctx) ? ctx.bottom + 3 + Math.round(10 * depth) : baseRow(ctx, depth));
const rise = (ctx) => (narrow(ctx) ? 0.3 : 1);

function paintSky(strip, ctx) {
  const horizon = stand(ctx, 0.12), u = unit(ctx), free = ctx.free[0], tight = narrow(ctx) && free;
  stars(strip, ctx, { r0: ctx.top, r1: horizon + 2, density: 0.03, seed: 5, ink: 0.45, hue: SKY });
  haze(strip, ctx, { r0: ctx.top + 5, r1: Math.max(ctx.top + 9, horizon - 6), density: 0.25, seed: 8, ink: 0.3, hue: RED, tint: 0.3, run: [10, 30] });
  celestial(strip, ctx, { c: tight ? free.c0 + 4 : Math.round(ctx.cols * 0.43), r: tight ? free.r0 + 2 : ctx.top + 5, radius: Math.round(3 * u), hue: GOLD, hot: ctx.dark ? 0.25 : 0.35, glyph: '○', halo: 5 });
  if (!ctx.still) return;
  [[0.36, 0.3, RED, 7], [0.58, 0.5, SKY, 9], [0.8, 0.25, GOLD, 6]].forEach(([fx, fy, hue, size], n) => { // three bursts that stand in the sky
    const c0 = Math.round(ctx.cols * fx), r0 = ctx.top + 3 + Math.round((horizon - ctx.top - 4) * fy), reach = Math.min(size * Math.max(0.6, u), r0 - ctx.top);
    for (let k = 0; k < 16; k++) {
      const a = (TAU * k) / 16 + n;
      for (let q = 2; q <= reach; q++) plot(strip, ctx, c0 + Math.round(q * Math.cos(a) * 1.3), r0 + Math.round(q * Math.sin(a) + (q * q) / (reach * 3)), q > reach - 1 ? '*' : '·', 0.4 + (0.4 * q) / reach, hue, 0.9, q > reach - 1 ? 0.4 : 0);
    }
  });
}

function paintShore(strip, ctx) {
  const u = unit(ctx), base = stand(ctx, 0.12), tall = rise(ctx);
  const far = ground(strip, ctx, { row: base + 2, bumps: 0.5, size: 40, seed: 11, ink: 0.4, hue: BLUE, tint: 0.6, solid: 0.15, fade: 30, texture: 0.45, floor: 0.6, glyphs: '-~·-', edge: '~' }); // the water at the foot of the city
  panes = skyline(strip, ctx, { base: far, seed: 13, width: [5, 12], height: [Math.round(3 * u * tall) + 1, Math.round(11 * u * tall) + 2], gap: [0, 3], roofs: ['flat', 'stepped', 'flat', 'pitched', 'flat', 'stepped', 'spire'], ink: 0.45, hue: BLUE, tint: 0.65, solid: 0.16, antenna: 0.45, window: { hue: GOLD, lit: 0.3, hot: 0.14, pitch: 2 } }).windows;
  for (let k = 0; k < panes.length; k += 2) { // the lit windows on the water
    const r = base + 4 + Math.floor(cellRand(k, 14) * 10 * u);
    plot(strip, ctx, panes[k], r, '·', 0.5, GOLD, 0.9); plot(strip, ctx, panes[k] + 1, r + 2, '-', 0.35, GOLD, 0.8);
  }
}

// the windows of the city go dark and light again one by one; once the puzzle is solved they all stay lit
function liveShore(live, ctx) {
  if (ctx.solved > 0.5) return;
  for (let k = 0; k < panes.length; k += 2) if (Math.sin(ctx.time * 0.04 + cellRand(panes[k] * 31 + panes[k + 1], 71) * 6.28) < -0.15) plot(live, ctx, panes[k], panes[k + 1], '·', 0.3, BLUE, 0.4);
}

// a body of water down to the foot of the strip, with lines of swell; the cells that may glint go to the list
function sea(strip, ctx, o, list) {
  const P = strip.period, crest = ground(strip, ctx, { row: o.row, bumps: 0.5, size: 30, seed: o.seed, ink: o.ink, hue: BLUE, tint: 0.7, solid: o.solid, fade: 34, texture: 0.3, floor: 0.6, glyphs: '-~·', edge: '~' });
  for (let r = o.row + 2; r < Math.min(strip.rows, o.row + o.deep); r += o.pitch) {
    scatter(strip, o.seed + r, o.run[0], o.run[1] * 2, (c, n, rnd) => {
      const len = Math.round(o.run[0] + (o.run[1] - o.run[0]) * rnd);
      for (let j = 0; j < len; j++) plot(strip, ctx, c + j, r + (j > len / 2 ? 1 : 0), j % 3 === 1 ? '~' : '-', o.ink * 0.9, n % 3 ? SKY : BLUE, 0.75);
      list.push(strip.wrap(c + (len >> 1)), r);
    });
  }
  for (let c = 0; c < P; c += 3) if (cellRand(c, o.seed + 5) < 0.5) list.push(c, o.row + 1);
  return crest;
}

function paintBay(strip, ctx) {
  const u = unit(ctx), base = stand(ctx, 0.3);
  glints[0] = []; lamps[0] = [];
  sea(strip, ctx, { row: base, seed: 21, ink: 0.45, solid: 0.2, deep: Math.round(34 * u) + 4, pitch: 3, run: [4, 10] }, glints[0]);
  scatter(strip, 27, 14, 42, (c, n, rnd) => {
    const art = BOATS[n % 4], r = base + 1 + Math.round(rnd * 16 * u * rise(ctx)) - art.length + 1, mast = art[0].indexOf('|');
    sprite(strip, ctx, c, r, art, { ink: 0.5, hue: n % 3 ? BLUE : RED, tint: 0.7, solid: 0.2 });
    lamps[0].push(strip.wrap(c + (mast < 0 ? 3 : mast)), r - 1, n % 5 ? GOLD : RED);
    plot(strip, ctx, c + (mast < 0 ? 3 : mast), r - 1, '●', 0.75, n % 5 ? GOLD : RED, 1, 0.2);
    for (let j = 1; j <= 3; j++) plot(strip, ctx, c + (mast < 0 ? 3 : mast) + (j % 2), r + art.length + j - 1, '·', 0.5 - j * 0.1, GOLD, 0.9); // its light on the water
  });
}

// the tall ship at anchor: a hull, three masts with yards and furled sails, and signal flags on the stays from bow to stern
function tallShip(strip, ctx, c, line, u) {
  const w = Math.round(38 * u) + 10, deck = line - 3, masts = [[0.2, 30], [0.5, 40], [0.78, 34]].map(([f, h]) => ({ c: c + Math.round(w * f), top: deck - Math.round(h * u) - 5 }));
  for (let k = 0; k <= 3; k++) {
    const a = c + k, z = c + w - k * 2;
    strip.fill(a, deck + k, z, deck + k, 0.3, BLUE);
    for (let q = a; q <= z; q++) plot(strip, ctx, q, deck + k, q === a ? '\\' : q === z ? '/' : k === 0 ? '=' : k === 1 && (q - c) % 4 === 2 ? '○' : '▓', 0.65, k === 0 ? GOLD : k === 1 && (q - c) % 4 === 2 ? GOLD : BLUE, 0.85, k === 1 && (q - c) % 4 === 2 ? 0.15 : 0);
  }
  for (let q = 1; q <= 7; q++) plot(strip, ctx, c + w + q, deck - Math.round(q * 0.5), q % 2 ? '_' : '/', 0.6, GOLD, 0.8); // the bowsprit
  for (const m of masts) {
    for (let r = m.top; r < deck; r++) plot(strip, ctx, m.c, r, '|', 0.7, GOLD, 0.8);
    plot(strip, ctx, m.c + 1, m.top, '>', 0.8, RED, 0.95);
    for (let k = 0; k < 3; k++) { // the yards, each with its furled sail
      const r = m.top + 3 + Math.round(((deck - m.top - 8) * k) / 2.4), half = Math.round((5 + 2.5 * k) * Math.max(0.7, u));
      strip.fill(m.c - half, r, m.c + half, r + 1, 0.24, BLUE);
      for (let q = m.c - half; q <= m.c + half; q++) { plot(strip, ctx, q, r, '=', 0.65, GOLD, 0.8); if (q !== m.c) plot(strip, ctx, q, r + 1, (q + k) % 3 ? '▒' : '░', 0.55, BLUE, 0.15); }
    }
  }
  const stays = [[c + w + 7, deck - 4], ...masts.map((m) => [m.c, m.top]).reverse(), [c - 1, deck - 1]];
  for (let s = 0, n = 0; s < stays.length - 1; s++) { // the signal flags
    const [x0, y0] = stays[s], [x1, y1] = stays[s + 1], steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let q = 1; q < steps; q++, n++) {
      const x = Math.round(x0 + ((x1 - x0) * q) / steps), y = Math.round(y0 + ((y1 - y0) * q) / steps);
      if (n % 2) plot(strip, ctx, x, y + 1, '▼', 0.75, SHOW[(n >> 1) & 3], (n >> 1) % 4 === 1 ? 0.3 : 0.95); else plot(strip, ctx, x, y, '·', 0.45, GOLD, 0.6);
    }
  }
  lamps[1].push(strip.wrap(masts[1].c), masts[1].top - 1, GOLD, strip.wrap(c + 3), deck - 1, RED, strip.wrap(c + w - 6), deck - 1, GOLD);
}

function paintWater(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.55), P = strip.period;
  glints[1] = []; lamps[1] = []; barges = []; water = strip; level = base;
  sea(strip, ctx, { row: base, seed: 31, ink: 0.55, solid: 0.22, deep: Math.round(44 * u) + 4, pitch: 4, run: [7, 18] }, glints[1]);
  const ship = Math.round(P * 0.56), berth = Math.round(38 * u) + 24;
  for (const f of [0.08, 0.36, 0.86]) {
    const c = Math.round(P * f);
    sprite(strip, ctx, c, base - BARGE.length + 2, BARGE, { ink: 0.6, hue: BLUE, tint: 0.7, solid: 0.26 });
    barges.push(c + 8);
    lamps[1].push(strip.wrap(c), base - 2, RED, strip.wrap(c + 16), base - 2, RED);
  }
  scatter(strip, 37, 34, 80, (c, n, rnd) => {
    if ((c > ship - 18 && c < ship + berth) || barges.some((b) => Math.abs(b - 2 - c) < 24)) return;
    const r = base + 3 + Math.round(rnd * 22 * u);
    if (n % 3 === 2) { // a buoy with its light
      sprite(strip, ctx, c, r - 3, [' | ', '/▓\\', '▓▓▓'], { ink: 0.6, hue: RED, tint: 0.85, solid: 0.26 });
      lamps[1].push(strip.wrap(c + 1), r - 4, n % 2 ? RED : SKY);
      return;
    }
    sprite(strip, ctx, c, r - SLOOP.length + 1, SLOOP, { ink: 0.6, hue: n % 2 ? SKY : RED, tint: 0.3, solid: 0.24 });
    lamps[1].push(strip.wrap(c + 5), r - SLOOP.length, GOLD);
  });
  tallShip(strip, ctx, ship, base + 2, u);
}

// the glints of one water layer, brighter and in the colour of the last burst for a moment, and its lamps
function shimmer(live, ctx, list, lights) {
  const t = ctx.time, flash = flashAge < FLASH_LIFE ? 1 - flashAge / FLASH_LIFE : 0, flick = flickerAge < FLICKER_LIFE;
  for (let k = 0; k < list.length; k += 2) {
    const v = ctx.still ? cellRand(k, 91) * 2 - 1 : Math.sin(t * 0.7 + k * 1.7);
    if (v > 0.55 - 0.5 * flash) plot(live, ctx, list[k], list[k + 1], v > 0.8 ? '~' : '-', 0.6 + 0.2 * flash, flash > 0.1 ? flashHue : SKY, 0.9, (ctx.dark ? 0.1 : 0.05) + 0.4 * flash);
  }
  for (let k = 0; k < lights.length; k += 3) {
    if (flick && Math.sin(t * 29 + k * 2.3) < -0.2) continue;
    plot(live, ctx, lights[k], lights[k + 1], '●', 0.8, lights[k + 2], 1, (ctx.dark ? 0.22 : 0.14) * (0.7 + (ctx.still ? 0 : 0.3 * Math.sin(t * 0.9 + k))) + 0.3 * ctx.solved);
  }
}

function liveBay(live, ctx) { shimmer(live, ctx, glints[0], lamps[0]); }

// the open water, and the party boat that crosses it now and then
function liveWater(live, ctx) {
  shimmer(live, ctx, glints[1], lamps[1]);
  if (ctx.still || boatAge >= BOAT_LIFE) return;
  const c = live.col(-190 + (ctx.width + 380) * (boatAge / BOAT_LIFE)), r = level + 9;
  PARTY.forEach((row, k) => {
    for (let j = 0; j < row.length; j++) if (row[j] !== ' ') plot(live, ctx, c + j, r - PARTY.length + 1 + k, row[j], 0.8, row[j] === '●' ? SHOW[(j >> 1) & 3] : row[j] === '■' ? GOLD : k === 3 ? RED : SKY, row[j] === '▓' ? 0.8 : 0.95, row[j] === '●' || row[j] === '■' ? 0.3 : 0);
  });
}

function paintQuay(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.8), P = strip.period;
  poles = [];
  const lights = lamps[2] = [];
  const crest = ground(strip, ctx, { row: base, bumps: 0.4, size: 30, seed: 41, ink: 0.5, hue: BLUE, tint: 0.5, solid: 0.25, fade: 34, texture: 0.14, floor: 0.6, glyphs: '-.:' });
  for (let c = 0; c < P; c++) { // the balustrade, and the courses of the wall under it
    plot(strip, ctx, c, base - 2, '=', 0.6, BLUE, 0.6); plot(strip, ctx, c, base - 1, c % 2 ? '|' : 'o', 0.55, BLUE, 0.55);
    strip.fill(c, base - 2, c, base - 1, 0.25, BLUE);
    for (let r = base + 4, k = 0; r < strip.rows; r += 5, k++) { // courses of stone, their joints staggered
      plot(strip, ctx, c, r, '_', 0.45, BLUE, 0.5);
      if ((c + k * 6) % 12 === 0) for (let j = 1; j < 5; j++) plot(strip, ctx, c, r + j, '|', 0.4, BLUE, 0.45);
    }
  }
  const first = Math.round(P * 0.24), second = Math.round(P * 0.71), post = Math.round(20 * u) + 3;
  for (let c = 9, n = 0; c < P - 12; n++) { // lamp posts with two globes, and swags of bunting between them
    const next = 26 + Math.round(10 * cellRand(n, 43));
    for (let r = base - post + 1; r < base - 2; r++) plot(strip, ctx, c, r, '|', 0.65, BLUE, 0.7);
    plot(strip, ctx, c - 1, base - post + 1, '(', 0.6, BLUE, 0.7); plot(strip, ctx, c + 1, base - post + 1, ')', 0.6, BLUE, 0.7);
    lights.push(strip.wrap(c - 2), base - post, GOLD, strip.wrap(c + 2), base - post, GOLD);
    for (let q = 2; q < next - 1 && c + next < P - 12; q++) {
      const r = base - post + 3 + Math.round(4 * Math.sin((Math.PI * q) / next)), tone = q % 3;
      plot(strip, ctx, c + q, r, '-', 0.4, BLUE, 0.5); plot(strip, ctx, c + q, r + 1, '▼', 0.75, tone === 1 ? SKY : tone ? BLUE : RED, tone === 1 ? 0.15 : 0.95);
    }
    c += next;
  }
  for (const [c, h] of [[first, 46], [second, 52]]) { // the flagpoles
    const tall = Math.round(h * u);
    for (let r = base - tall; r < base - 2; r++) plot(strip, ctx, c, r, '|', 0.75, GOLD, 0.6);
    plot(strip, ctx, c, base - tall - 1, '●', 0.85, GOLD, 1, 0.3);
    sprite(strip, ctx, c - 2, base - 4, ['_[_]_'], { ink: 0.6, hue: BLUE, tint: 0.5, solid: 0.3 });
    poles.push({ c, top: base - tall, wide: Math.round(11 * u) + 5, tall: u > 0.85 ? 7 : 5 });
  }
  scatter(strip, 45, 30, 64, (c, n) => {
    if (Math.abs(c - first) < 8 || Math.abs(c - second) < 8) return;
    sprite(strip, ctx, c, base - 2 - KIOSK.length, KIOSK, { ink: 0.65, hue: n % 2 ? RED : SKY, tint: 0.85, solid: 0.28 });
  });
  scatter(strip, 46, 22, 50, (c, n) => { // lifebuoys and mooring rings on the wall
    const r = base + 6 + (n % 3) * 5;
    if (n % 2) sprite(strip, ctx, c, r, ['(O)'], { ink: 0.7, hue: RED, tint: 0.9, solid: 0.3 }); else plot(strip, ctx, c, r + 1, 'O', 0.65, GOLD, 0.8);
  });
  scatter(strip, 47, 5, 18, (c, n) => { // people along the balustrade, in groups
    for (let k = 0, x = c; k < 1 + (n % 3); k++) {
      const art = FOLK[(n + k * 3) % 4];
      sprite(strip, ctx, x, base - 2 - art.length, art, { ink: 0.7, hue: SHOW[(n + k) & 3], tint: 0.7, solid: 0.3 });
      plot(strip, ctx, x + (art[0].length >> 1), base - 2 - art.length, '●', 0.75, GOLD, 0.5);
      x += art[0].length + 1;
    }
  });
}

// the lamps of the quay and the flags on the two poles, which move in the wind
function liveQuay(live, ctx) {
  const t = ctx.time, flick = flickerAge < FLICKER_LIFE, list = lamps[2];
  for (let k = 0; k < list.length; k += 3) {
    if (flick && Math.sin(t * 29 + k * 2.3) < -0.2) { plot(live, ctx, list[k], list[k + 1], '○', 0.6, GOLD, 0.8); continue; }
    plot(live, ctx, list[k], list[k + 1], '●', 0.85, GOLD, 1, (ctx.dark ? 0.25 : 0.15) * (0.75 + (ctx.still ? 0 : 0.25 * Math.sin(t * 0.8 + k))) + 0.3 * ctx.solved);
  }
  for (const p of poles) {
    const canton = Math.round(p.wide * 0.42), deep = (p.tall + 1) >> 1;
    for (let j = 0; j < p.wide; j++) {
      const off = Math.round(Math.sin(t * 2.1 - j * 0.65 + p.c) * 0.7 * (0.4 + j / p.wide));
      for (let k = 0; k < p.tall; k++) {
        const star = j < canton && k < deep, red = k % 2 === 0;
        plot(live, ctx, p.c + 1 + j, p.top + 1 + k + off, star ? ((j + k) % 2 ? '*' : '·') : red ? '=' : '-', star || red ? 0.85 : ctx.dark ? 0.8 : 0.3, star ? BLUE : RED, star || red ? 0.95 : 0);
      }
    }
  }
}

function paintBoardwalk(strip, ctx) {
  const P = strip.period;
  sparklers = [];
  const planks = ground(strip, ctx, { row: ctx.ground, bumps: 0.4, size: 30, seed: 61, ink: 0.6, hue: GOLD, tint: 0.6, solid: 0.3, fade: 12, texture: 0.8, floor: 0.7, glyphs: '=_-=:', edge: '=' });
  for (let c = 0; c < P; c++) { // the rail on its posts
    plot(strip, ctx, c, planks[c] - 5, '=', 0.7, GOLD, 0.8); plot(strip, ctx, c, planks[c] - 3, '-', 0.55, GOLD, 0.7);
    if (c % 9 === 4) for (let k = 1; k <= 6; k++) { strip.fill(c, planks[c] - k, c, planks[c] - k, 0.3, GOLD); plot(strip, ctx, c, planks[c] - k, k === 6 ? 'o' : '|', 0.7, GOLD, 0.85); }
  }
  scatter(strip, 67, 9, 22, (c, n, rnd) => { // the nearest people, from behind
    const kind = Math.floor(cellRand(n, 68) * BACKS.length), art = BACKS[kind], foot = planks[c] + 3 + Math.round(rnd * 2), r = foot - art.length + 1, hue = SHOW[(n + kind) & 3];
    sprite(strip, ctx, c, r, art, { ink: 0.7, hue, tint: 0.75, solid: 0.34 });
    for (let k = 0; k < art.length; k++) for (let j = 0; j < art[k].length; j++) if (art[k][j] === '●') plot(strip, ctx, c + j, r + k, '●', 0.8, GOLD, 0.45);
    if (kind === 3) { sparklers.push(strip.wrap(c + 8), r - 1); plot(strip, ctx, c + 8, r - 1, '*', 0.8, GOLD, 1, 0.3); }
    if (kind === 4) for (let k = 0; k < 2; k++) for (let j = 0; j < 4; j++) plot(strip, ctx, c + 8 + j, r - 2 + k, j < 2 && k === 0 ? '*' : '=', 0.8, j < 2 && k === 0 ? BLUE : k ? RED : SKY, j >= 2 && !k ? 0.2 : 0.95);
  });
}

// the sparklers of the boardwalk: they crackle, and flare near a typed column
function liveBoardwalk(live, ctx) {
  const t = ctx.time, at = flareAge < FLARE_LIFE ? live.col(flareX) : -1, P = live.period;
  for (let k = 0; k < sparklers.length; k += 2) {
    const near = at < 0 ? 0 : clamp(1 - Math.abs(((sparklers[k] - at + P * 1.5) % P) - P / 2) / 16, 0, 1) * (1 - flareAge / FLARE_LIFE), beat = ctx.still ? 0 : Math.floor(t * 9 + k) % 3;
    plot(live, ctx, sparklers[k], sparklers[k + 1], '*+x'[beat], 0.85, GOLD, 1, 0.3 + 0.6 * near);
    if (ctx.still) continue;
    plot(live, ctx, sparklers[k] + (beat - 1), sparklers[k + 1] - 1, '·', 0.6, beat ? GOLD : RED, 0.9, 0.2 + 0.5 * near);
    if (near > 0.1) { plot(live, ctx, sparklers[k] - 1, sparklers[k + 1], '·', 0.7, GOLD, 1, 0.6 * near); plot(live, ctx, sparklers[k] + 1, sparklers[k + 1], '·', 0.7, RED, 1, 0.6 * near); }
  }
}

// send a firework up at canvas x: `size` is .3 for the small ones of the night, more for an entry and for the finale
function launch(ctx, x, size, hue) {
  const s = shells[shellNext++ % SHELLS], k = ++seq, low = (narrow(ctx) ? ctx.bottom + 6 : baseRow(ctx, 0.3) - 2) - ctx.top - 3 - 5 * size;
  s.x = x; s.y1 = yOf(ctx, ctx.top + 3 + 4 * size + cellRand(k, 21) * Math.max(2, low) * (size > 0.9 ? 0.5 : 1));
  s.y0 = Math.min(yOf(ctx, baseRow(ctx, 0.55) - 3), s.y1 + 34 * ctx.cell);
  s.age = 0; s.rise = 0.8 + 0.3 * cellRand(k, 22); s.hue = hue ?? SHOW[k & 3]; s.size = size; s.live = true;
}

// open a firework: a ring of sparks in its colour, with a gold inner ring in the larger ones
function burst(ctx, s) {
  const k = ++seq, n = Math.round(14 + 16 * s.size), speed = 46 + 50 * s.size;
  for (let i = 0; i < n; i++) {
    const inner = s.size > 0.5 && i % 3 === 0, a = (TAU * i) / n + cellRand(k + i, 1) * 0.2, v = speed * (0.8 + 0.3 * cellRand(k + i, 2)) * (inner ? 0.5 : 1);
    ctx.emit({ x: s.x, y: s.y1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, hue: inner ? GOLD : s.hue, life: 0, span: 1.6 + 0.6 * s.size + 0.4 * cellRand(k + i, 3), spark: true });
  }
  flashAge = 0; flashHue = s.hue;
}

// the canvas x of a place to fire from: a barge that is on the screen, or anywhere over the water
function berth(ctx, n) {
  for (let k = 0; k < barges.length; k++) { const x = water.x(barges[(k + n) % barges.length]); if (x > ctx.cell * 6 && x < ctx.width - ctx.cell * 6) return x; }
  return ctx.width * (0.1 + 0.8 * cellRand(n, 23));
}

/**
 * The scene of Independence Day.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'independence-day',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky },
    { id: 'shore', depth: 0.12, period: PERIOD.shore, paint: paintShore, live: liveShore },
    { id: 'bay', depth: 0.3, period: PERIOD.bay, paint: paintBay, live: liveBay },
    { id: 'water', depth: 0.55, period: PERIOD.water, paint: paintWater, live: liveWater },
    { id: 'quay', depth: 0.8, period: PERIOD.quay, paint: paintQuay, live: liveQuay },
    { id: 'boardwalk', depth: 1, period: PERIOD.boardwalk, paint: paintBoardwalk, live: liveBoardwalk },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') {
      flareAge = 0; flareX = Number.isFinite(d.x) ? d.x : ctx.width / 2;
      for (let i = 0; i < 6; i++) { const k = ++seq; ctx.emit({ x: flareX, y: yOf(ctx, ctx.ground - 6), vx: (cellRand(k, 1) - 0.5) * 30, vy: -(30 + cellRand(k, 2) * 30), hue: SHOW[k % 3], life: 0, span: 0.9 + 0.4 * cellRand(k, 3), spark: true }); }
    } else if (kind === 'word') launch(ctx, berth(ctx, ++seq), 0.75);
    else if (kind === 'check' || kind === 'reveal') flickerAge = 0;
    else if (kind === 'solve') { finaleAge = 0; finaleStep = 0; }
  },

  busy: () => flashAge < FLASH_LIFE || flareAge < FLARE_LIFE || flickerAge < FLICKER_LIFE || finaleAge < FINALE_LIFE + 2 || boatAge < BOAT_LIFE || shells.some((s) => s.live),

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time;
    flashAge += dt; flareAge += dt; flickerAge += dt; finaleAge += dt; boatAge += dt;
    if (ctx.still || !water) return;
    if (boatAge > BOAT_LIFE && t >= boatAt) { boatCount++; boatAge = 0; boatAt = t + BOAT_LIFE + EVENT_EVERY * (0.7 + 0.6 * cellRand(boatCount, 9)); }
    if (finaleAge < FINALE_LIFE) { // the finale: mirrored pairs from the middle outwards, then one grand burst
      while (finaleStep < 6 && finaleAge >= finaleStep * 0.3) {
        const reach = ctx.width * (0.06 + 0.075 * finaleStep), hue = SHOW[finaleStep % 3];
        launch(ctx, ctx.width / 2 - reach, 1, hue); launch(ctx, ctx.width / 2 + reach, 1, hue);
        finaleStep++;
      }
      if (finaleStep === 6 && finaleAge >= 1.9) { launch(ctx, ctx.width / 2, 1.6, GOLD); finaleStep++; }
    } else if (t >= showAt) { showAt = t + (ctx.solved > 0.5 ? SHOW_SOLVED : SHOW_EVERY) * (0.7 + 0.6 * cellRand(++seq, 24)); launch(ctx, berth(ctx, seq), 0.3); }
    for (const s of shells) {
      if (!s.live) continue;
      s.age += dt;
      if (s.age >= s.rise) { s.live = false; burst(ctx, s); continue; }
      const u = s.age / s.rise, y = s.y0 + (s.y1 - s.y0) * (1 - (1 - u) ** 2), c = colAt(ctx, s.x), r = rowAt(ctx, y);
      plot(layer, ctx, c, r, '|', 0.8, GOLD, 0.9, 0.4);
      for (let j = 1; j <= 3; j++) plot(layer, ctx, c + ((r + j) % 2 ? 0 : (j % 2 ? 1 : -1)), r + j, '·', 0.6 - j * 0.15, s.hue, 0.8);
    }
  },

  particles: {
    max: MAX_SPARKS,
    rate: 1.2,
    spawn(ctx) { // an ember that floats up from the lamps and sparklers of the shore
      const k = ++seq, first = spawned++ < 24;
      return { x: cellRand(k, 1) * ctx.width, y: yOf(ctx, ctx.ground - 3 - (first ? cellRand(k, 2) * 30 : 0)), vx: (cellRand(k, 3) - 0.5) * 8, vy: -(4 + cellRand(k, 4) * 6), hue: k % 4 ? GOLD : RED, life: 0, span: 6 + 4 * cellRand(k, 5) };
    },
    step(p, dt) {
      p.life += dt;
      if (p.spark) { const drag = 1 - 1.2 * dt; p.vx *= drag; p.vy = p.vy * drag + 22 * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      return p.life < p.span;
    },
    sprite(p, ctx) {
      const f = p.life / p.span, fade = smooth(1, 0.55, f);
      if (p.spark) return [f < 0.2 ? '●' : f < 0.55 ? '*' : f < 0.8 ? '•' : '·', 0.9 * fade, 0.95, (ctx.dark ? 0.7 : 0.4) * fade, p.hue];
      return ['·', 0.5 * Math.sin(Math.PI * f), 0.9, ctx.dark ? 0.25 : 0.1, p.hue];
    },
  },
};
