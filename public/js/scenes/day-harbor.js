// ── day-harbor ── a harbor at first light, seen from the side in six layers of depth ────────────
// One harbor from the quay to the sky. The sky thickens toward the horizon, with thin clouds, a low sun and
// gulls. A headland stands behind everything, with a broad lighthouse in red and white bands, a gallery, a
// glazed lamp room and a keeper's house at its foot; its beam swings across the sky. In front of it lies the
// far water with moored ships of four kinds (container ship, tanker, ferry, tall ship under full sail),
// each different, with their reflections under them, and the water in front of those carries small boats,
// buoys with lights and a sailing boat that crosses. The swell is drawn in runs of every length and crawls
// at its own speed in each water layer. The dockside stands nearest: a paved yard with warehouses and lit
// windows, stacks of containers, gantry cranes that rise a third of the page, and bollards. Along the bottom
// runs the pier: planks, bollards with ropes, nets, barrels and crates, and tall lamp posts whose lamps glow.
// Every layer drifts sideways at its own speed, the far ones slowest, and wraps. Now and then a ferry
// crosses. A typed letter drops a ring on the water under its column, a finished entry sends a wake across,
// Check and Reveal spin the beam faster, and a solve turns the beam one full round, lights every lamp and
// window, sends the gulls wheeling round the tower and throws spray in all four accents; the lights stay
// lit afterwards. Reduced motion shows the lit harbor without drift.
import { cellRand } from '../ascii.js';
import { smooth, plot, yOf, baseRow, unit, wrapNoise, ridge, ground, skyline, scatter, celestial, haze, erase, sprite } from './kit.js';

const SEA = 0.2, WARM = 0.5, DEEP = 0.7, DUSK = 0.9; // the accents of the day: the water, brass and sun, the second sea tone, hulls and clouds
const BEAM_TURN = 0.3; // radians a second
const RING_LIFE = 1.3, WAKE_LIFE = 3.2, SOLVE_LIFE = 2.8, FERRY_LIFE = 90, FERRY_EVERY = 110; // seconds
const GULLS = 5, BOAT_SPEED = 1.4; // gulls, and cells a second of the sailing boat
const MAX_SPRAY = 60;
const HUES = [SEA, WARM, DEEP, DUSK];
const DEPTH = { headland: 0.2, ships: 0.4, swell: 0.62, quay: 0.82 };
const PERIOD = { headland: 520, ships: 560, swell: 440, quay: 440, pier: 380 }; // the least width of each strip in cells

let seq = 0, ringAge = 9, ringX = 0, wakeAge = 9, solveAge = 9, ferryAge = 999, ferryAt = 40, ferryCount = 0, beam = 0, spin = 1;
let lamps = [], panes = { ships: [], swell: [], quay: [] }, paneList = [], lighthouse = { c: 0, r: 0 }, groundRow = 0, shipRow = 0, swellRow = 0;

// a column in the visible part of a side margin, `f` of the way across it (0 at the content, 1 at the page edge), so that a landmark stands in view; `fallback` when the page has no margin. The right margin starts at the board's edge, so the visible part is taken to be as wide as the left one
const lane = (ctx, side, f, fallback) => {
  const { left, right } = ctx.margins, w = left.c1 - left.c0;
  return w < 6 ? fallback : side === 'left' ? Math.round(left.c0 + w * f) : Math.round(right.c1 - w * (1 - f));
};

// whether the page has no margins (a phone): the headland then stands low in the band, under the sky
const narrow = (ctx) => Math.max(ctx.margins.left.c1 - ctx.margins.left.c0, ctx.margins.right.c1 - ctx.margins.right.c0) < 5;

function paintSky(strip, ctx) {
  const horizon = baseRow(ctx, DEPTH.headland) + 4;
  for (let r = ctx.top; r < horizon; r++) {
    const e = (r - ctx.top) / (horizon - ctx.top);
    for (let c = 0; c < strip.period; c++) if (cellRand(r * strip.period + c, 3) < 0.04 + 0.28 * e * e) { const i = r * strip.period + c; strip.amp[i] = 0.06 + 0.1 * e; strip.hue[i] = WARM; strip.tint[i] = 0.45; }
  }
  for (let k = 0; k < 9; k++) {
    const c = Math.round(strip.period * (k + cellRand(k, 5) * 0.6) / 9), r = ctx.top + 2 + Math.round(cellRand(k, 6) * (horizon - ctx.top - 8)), n = 12 + Math.round(cellRand(k, 7) * 22);
    for (let q = 0; q < n; q++) plot(strip, ctx, c + q, r + (q % 5 === 0 ? 1 : 0), q % 3 ? '-' : '~', 0.55, DUSK, 0.8);
  }
  celestial(strip, ctx, { c: Math.round(ctx.cols * 0.72), r: ctx.top + 8, radius: Math.round(4 * unit(ctx)), hue: WARM, hot: ctx.dark ? 0.35 : 0.4, halo: 6 });
}

// the lighthouse: a broad tower in bands of two tones that narrows toward the top, a gallery with a rail, a glazed lamp room under a cap, and a keeper's house at its foot
function lighthouseAt(strip, ctx, c, foot, tall, wide) {
  const top = foot - tall, edge = { ink: 0.75, hue: DEEP, tint: 0.9 };
  for (let k = 0; k < tall; k++) { // the tower, wider at the foot
    const half = Math.round(wide / 2 - (wide / 2 - 2.5) * (k / tall)), r = foot - tall + k, band = Math.floor(k / 4) % 2, hue = band ? DUSK : DEEP;
    strip.fill(c - half, r, c + half, r, 0.55, hue);
    plot(strip, ctx, c - half, r, '/', edge.ink, hue, 0.95); plot(strip, ctx, c + half, r, '\\', edge.ink, hue, 0.95);
    for (let q = c - half + 1; q < c + half; q++) plot(strip, ctx, q, r, band ? '░' : '▓', 0.6, hue, 0.9);
    if (k % 9 === 5) plot(strip, ctx, c, r, '■', 0.8, WARM, 1, 0.15);
  }
  for (let q = c - 5; q <= c + 5; q++) { strip.fill(q, top - 1, q, top - 1, 0.5, DEEP); plot(strip, ctx, q, top - 1, '=', edge.ink, DEEP, 0.9); plot(strip, ctx, q, top - 2, q % 2 ? '|' : '-', 0.6, DEEP, 0.8); }
  for (let r = top - 5; r <= top - 3; r++) { strip.fill(c - 2, r, c + 2, r, 0.3, WARM); plot(strip, ctx, c - 2, r, '[', 0.75, DEEP, 0.9); plot(strip, ctx, c + 2, r, ']', 0.75, DEEP, 0.9); for (let q = c - 1; q <= c + 1; q++) plot(strip, ctx, q, r, '▒', 0.5, WARM, 0.9, 0.15); }
  for (let k = 0; k < 3; k++) { strip.fill(c - 2 + k, top - 6 - k, c + 2 - k, top - 6 - k, 0.5, DEEP); plot(strip, ctx, c - 2 + k, top - 6 - k, k === 2 ? '^' : '/', edge.ink, DEEP, 0.9); if (k < 2) plot(strip, ctx, c + 2 - k, top - 6 - k, '\\', edge.ink, DEEP, 0.9); }
  sprite(strip, ctx, c - wide - 8, foot - 5, ['   ___   ', '  /▒▒▒\\  ', ' /▒▒▒▒▒\\ ', ' |▒■▒■▒| ', ' |▒▒█▒▒| '], { ink: 0.7, hue: DUSK, tint: 0.9, solid: 0.5 });
}

// the headland: hills with the lighthouse and a few cottages
function paintHeadland(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.headland);
  const crest = ridge(strip, ctx, { base: base + 2, height: 20 * u * (narrow(ctx) ? 0.3 : 1), size: 38, seed: 11, ink: 0.7, hue: DEEP, tint: 0.9, solid: 0.42, fade: 30, texture: 0.55, glyphs: ':.·,' });
  const c = lane(ctx, 'left', 0.5, Math.round(strip.period * 0.28)), foot = Math.max(crest[c - 6], crest[c], crest[c + 6]) + 2, wide = Math.max(7, Math.round(11 * u)), tall = narrow(ctx) ? Math.max(6, foot - ctx.top - 7) : Math.max(14, Math.min(Math.round(34 * u), foot - ctx.top - 8));
  lighthouse = { c, r: foot - tall - 4 };
  lighthouseAt(strip, ctx, c, foot, tall, wide);
  scatter(strip, 13, 24, 54, (cc) => { if (Math.abs(cc - c) > 16) sprite(strip, ctx, cc, crest[cc] - 2, [' /\\ ', '/■■\\', '|■■|'], { ink: 0.65, hue: DUSK, tint: 0.85, solid: 0.5 }); });
}

// the water of a layer: a surface line with a body of wave glyphs under it, the swell itself drawn by `liveSwell`
function water(strip, ctx, row, o) {
  const crest = ground(strip, ctx, { row, bumps: 0.9, size: 40, ink: 0.6, tint: 0.8, edge: '~', glyphs: '~~-·', fade: 24, ...o });
  for (let k = 1; k <= o.rows; k++) { // swell lines of every length, longer and bolder toward the viewer
    scatter(strip, o.seed + 40 + k * 3, 3, 10 + 2 * k, (c, n, rnd) => {
      const len = 3 + Math.round(rnd * (5 + 1.4 * k)), hue = (n + k) % 4 === 0 ? WARM : (n + k) % 3 === 0 ? o.hue : SEA;
      for (let j = 0; j < len; j++) plot(strip, ctx, c + j, row + k + Math.round(0.8 * wrapNoise(c + j, strip.period, o.seed + k, 6)), j % 5 === 4 ? '~' : j % 2 ? '-' : '~', 0.4 + 0.05 * k * 0.5, hue, 0.85);
    });
  }
  return crest;
}

// a hull of three rows from the deck row down: a bow to the right, a stern to the left
function hull(strip, ctx, c, deck, w, hue) {
  sprite(strip, ctx, c, deck, [`${'█'.repeat(w - 1)}/`, ` ${'█'.repeat(w - 3)}/`, `  ${'█'.repeat(w - 5)}`], { ink: 0.7, hue, tint: 0.9, solid: 0.5 });
  for (let q = 2; q < w - 3; q++) for (let k = 0; k < 3; k++) if (cellRand(q * 7 + k, 62) < 0.65 - 0.15 * k) plot(strip, ctx, c + q, deck + 3 + k + (q % 2), k % 2 ? ':' : '|', 0.45 - 0.1 * k, hue, 0.8); // the reflection under the keel
}

function container(strip, ctx, c, deck, w, n) {
  hull(strip, ctx, c, deck, w, DUSK);
  for (let q = 6, k = 0; q < w - 4; q += 5, k++) {
    const stack = 1 + Math.floor(cellRand(n * 31 + k, 61) * 3);
    for (let s = 0; s < stack; s++) sprite(strip, ctx, c + q, deck - 3 * (s + 1), ['▒▒▒▒', '▒▒▒▒'], { ink: 0.7, hue: [SEA, WARM, DEEP, DUSK][(k + s + n) & 3], tint: 0.9, solid: 0.46 });
  }
  sprite(strip, ctx, c + 1, deck - 8, ['[■■]', '|■■|', '|██|', '|██|', '|██|'], { ink: 0.75, hue: DEEP, tint: 0.9, solid: 0.5 });
  paneList.push(c + 2, deck - 7, c + 3, deck - 7);
  for (let k = 1; k <= 3; k++) plot(strip, ctx, c + w - 5, deck - 3 - k, '|', 0.6, DUSK, 0.85);
}

function tanker(strip, ctx, c, deck, w) {
  hull(strip, ctx, c, deck, w, DEEP);
  sprite(strip, ctx, c + 3, deck - 1, ['='.repeat(w - 12)], { ink: 0.65, hue: WARM, tint: 0.85, solid: 0.4 });
  for (let q = 8; q < w - 6; q += 6) sprite(strip, ctx, c + q, deck - 3, ['(██)', '(██)'], { ink: 0.65, hue: WARM, tint: 0.85, solid: 0.44 });
  sprite(strip, ctx, c + 1, deck - 9, [' ^ ', '[■■■]', '|■■■|', '|███|', '|███|', '|███|'], { ink: 0.75, hue: DUSK, tint: 0.9, solid: 0.5 });
  paneList.push(c + 3, deck - 7, c + 4, deck - 7, c + 5, deck - 7);
  for (let k = 0; k < 8; k++) plot(strip, ctx, c + w - 4, deck - 1 - k, '|', 0.6, DUSK, 0.85);
  plot(strip, ctx, c + w - 4, deck - 9, '*', 0.7, WARM, 1, 0.3);
}

function ferry(strip, ctx, c, deck, w) {
  hull(strip, ctx, c, deck, w, WARM);
  for (let k = 0; k < 3; k++) {
    sprite(strip, ctx, c + 3 + k * 2, deck - 3 * (k + 1), [`${'▒'.repeat(w - 8 - k * 4)}`, `${'■ '.repeat(Math.max(1, (w - 8 - k * 4) >> 1))}`], { ink: 0.7, hue: k % 2 ? DUSK : DEEP, tint: 0.9, solid: 0.46 });
    for (let q = c + 4 + k * 2; q < c + w - 6 - k * 2; q += 2) paneList.push(q, deck - 3 * (k + 1) + 1);
  }
  for (const q of [w - 12, w - 9]) for (let k = 0; k < 5; k++) plot(strip, ctx, c + q, deck - 10 - k, '█', 0.6, DUSK, 0.85);
}

// a sail: a curved quadrilateral of pale cloth that billows to the right, with a yard along its top and a darker edge
function sail(strip, ctx, m, top, half, deep) {
  strip.fill(m - half, top, m + half, top, 0.4, DEEP); for (let q = m - half; q <= m + half; q++) plot(strip, ctx, q, top, '=', 0.75, DEEP, 0.9);
  for (let r = 1; r <= deep; r++) {
    const belly = Math.round(1.6 * Math.sin((Math.PI * r) / (deep + 1))), a = m - half + Math.round(r * 0.15), z = m + half - Math.round(r * 0.15) + belly;
    strip.fill(a, top + r, z, top + r, 0.08, WARM);
    plot(strip, ctx, a, top + r, '(', 0.65, DEEP, 0.8); plot(strip, ctx, z, top + r, ')', 0.65, DEEP, 0.8);
    for (let q = a + 2; q < z - 1; q += 3) plot(strip, ctx, q + (r % 2), top + r, '·', 0.35, WARM, 0.7);
  }
}

function tallShip(strip, ctx, c, deck, w, n) {
  hull(strip, ctx, c, deck, w, DUSK);
  const masts = [Math.round(w * 0.25), Math.round(w * 0.5), Math.round(w * 0.75)], tall = 22 + (n % 3) * 3;
  masts.forEach((m, k) => {
    const mast = tall - k * 2;
    for (let r = 1; r <= mast; r++) plot(strip, ctx, c + m, deck - r, '|', 0.8, DEEP, 0.95);
    for (let s = 0; s < 3; s++) sail(strip, ctx, c + m, deck - mast + 2 + s * 6, 6 - s, 4);
    plot(strip, ctx, c + m, deck - mast - 1, '^', 0.8, WARM, 0.95, 0.2);
    for (let q = 1; q <= 4; q++) plot(strip, ctx, c + m + q, deck - mast + 1 - (q >> 1), '~', 0.7, DUSK, 0.9);
  });
  for (let q = 1; q < masts[0]; q++) plot(strip, ctx, c + masts[0] - q, deck - 1 - (q >> 1), '/', 0.55, DEEP, 0.85);
}

const SHIPS = [container, tanker, ferry, tallShip];

function paintShips(strip, ctx) {
  const u = unit(ctx);
  shipRow = baseRow(ctx, DEPTH.ships);
  paneList = panes.ships = [];
  water(strip, ctx, shipRow, { seed: 21, hue: SEA, solid: 0.34, texture: 0.5, floor: 0.4, rows: 9 });
  skyline(strip, ctx, { base: shipRow - 1, seed: 24, width: [6, 12], height: [3, Math.round(6 * u)], gap: [0, 5], roofs: ['flat', 'stepped'], ink: 0.55, hue: DEEP, tint: 0.75, solid: 0.3, antenna: 0.4 });
  scatter(strip, 22, 14, 30, (c, n) => { if (n % 2) sprite(strip, ctx, c, shipRow - 6, ['  |\\', ' _|_\\_', '\\___/'], { ink: 0.6, hue: [WARM, SEA, DUSK][n % 3], tint: 0.8, solid: 0.34 }); });
  const masted = lane(ctx, 'right', 0.2, Math.round(strip.period * 0.7)), wide = Math.round((34 * Math.max(0.8, u)));
  scatter(strip, 23, 66, 110, (c, n) => {
    if (Math.abs(c - masted - wide / 2) < wide) return;
    const type = SHIPS[n % SHIPS.length], w = Math.round((26 + 10 * cellRand(n, 29)) * Math.max(0.8, u));
    type(strip, ctx, c, shipRow - 2, w, n);
  });
  tallShip(strip, ctx, masted, shipRow - 2, wide, 2);
}

function paintSwell(strip, ctx) {
  const u = unit(ctx);
  swellRow = baseRow(ctx, DEPTH.swell);
  paneList = panes.swell = [];
  water(strip, ctx, swellRow, { seed: 25, hue: DEEP, solid: 0.4, texture: 0.6, floor: 0.5, bumps: 1.4, rows: 18 });
  haze(strip, ctx, { r0: swellRow - 4, r1: swellRow, density: 0.4, seed: 27, ink: 0.4, hue: SEA });
  scatter(strip, 29, 12, 26, (c, n, rnd) => {
    const w = Math.round((8 + 8 * rnd) * Math.max(0.8, u)), hue = HUES[Math.floor(cellRand(n, 31) * 4)], o = { ink: 0.75, hue, tint: 0.9, solid: 0.46 };
    switch (n % 5) {
      case 0: sprite(strip, ctx, c, swellRow - 9, ['  |\\', '  | \\', '  |  \\', ' _|___\\_', '\\_______/'], o); break;
      case 1: sprite(strip, ctx, c, swellRow - 6, ['  |\\', ' _|_\\_', '\\____/'], o); break;
      case 2: sprite(strip, ctx, c, swellRow - 6, [` |${' '.repeat(w - 4)}|`, ` |/${'▒'.repeat(w - 4)}\\|`, `${'█'.repeat(w)}`, ` \\${'█'.repeat(w - 3)}/`], o); break;
      case 3: sprite(strip, ctx, c, swellRow - 5, ['  [■]  ^', `${'▒'.repeat(w)}`, ` \\${'█'.repeat(w - 4)}/`], o); break;
      default: sprite(strip, ctx, c, swellRow - 2, [`\\${'_'.repeat(Math.max(3, w - 4))}/`], o);
    }
  });
  scatter(strip, 73, 16, 44, (c, n, rnd) => { // buoys with their lights
    const r = swellRow + 2 + Math.round(rnd * 12 * u);
    sprite(strip, ctx, c, r - 3, [' ● ', '/▒\\', '[█]'], { ink: 0.8, hue: n % 2 ? WARM : DUSK, tint: 0.95, hot: 0.1, solid: 0.5 });
    plot(strip, ctx, c + 1, r - 3, '●', 0.9, WARM, 1, ctx.dark ? 0.4 : 0.3);
    for (let q = -2; q <= 4; q++) plot(strip, ctx, c + q, r + 1, '~', 0.55, SEA, 0.85);
  });
  scatter(strip, 71, 100, 160, (c, n, rnd) => SHIPS[(n + 1) % SHIPS.length](strip, ctx, c, swellRow - 2, Math.round((48 + 18 * rnd) * Math.max(0.8, u)), n + 7));
}

function crane(strip, ctx, c, base, h) {
  erase(strip, c - 1, base - h - 2, c + Math.round(h * 0.8), base);
  for (let k = 0; k < h; k++) {
    plot(strip, ctx, c, base - k, '|', 0.65, DEEP, 0.9); plot(strip, ctx, c + 3, base - k, '|', 0.65, DEEP, 0.9);
    if (k % 3 === 1) { plot(strip, ctx, c + 1, base - k, 'x', 0.55, DEEP, 0.8); plot(strip, ctx, c + 2, base - k, 'x', 0.55, DEEP, 0.8); }
  }
  const reach = Math.round(h * 0.8);
  for (let q = -4; q <= reach; q++) plot(strip, ctx, c + q, base - h, q % 4 ? '=' : '+', 0.65, DEEP, 0.9);
  for (let q = 0; q <= reach; q += 3) plot(strip, ctx, c + q, base - h - 1 - (q < 8 ? 1 : 0), '/', 0.5, DEEP, 0.8);
  for (let k = 1; k <= Math.round(h * 0.4); k++) plot(strip, ctx, c + reach - 2, base - h + k, '|', 0.5, WARM, 0.8);
  plot(strip, ctx, c + reach - 2, base - h + Math.round(h * 0.4) + 1, '■', 0.7, WARM, 1, 0.2);
  plot(strip, ctx, c + 1, base - h - 2, '●', 0.8, WARM, 1, 0.3);
}

function paintQuay(strip, ctx) {
  const u = unit(ctx), row = baseRow(ctx, DEPTH.quay);
  panes.quay = [];
  const yard = ground(strip, ctx, { row, bumps: 0.6, size: 50, seed: 31, ink: 0.65, hue: DUSK, tint: 0.8, solid: 0.42, fade: 36, texture: 0.5, floor: 0.4, glyphs: ':.·o' });
  for (let r = 1; r <= 3; r++) for (let c = r % 2; c < strip.period; c += 2) plot(strip, ctx, c, row + r, 'OoO0o'[(c + r * 3) % 5], 0.5, DUSK, 0.6);
  for (let c = 0; c < strip.period; c++) plot(strip, ctx, c, row + 5, c % 6 === 0 ? '+' : '=', 0.45, DEEP, 0.6);
  const town = skyline(strip, ctx, { base: yard, seed: 33, width: [Math.round(14 * u), Math.round(26 * u)], height: [Math.round(9 * u), Math.round(17 * u)], gap: [4, 20], roofs: ['pitched', 'flat', 'stepped'], ink: 0.78, hue: DUSK, tint: 0.9, solid: 0.5, antenna: 0.3, window: { hue: WARM, lit: 0.55, hot: ctx.dark ? 0.25 : 0.2, pitch: 3 } });
  panes.quay.push(...town.windows);
  scatter(strip, 37, 70, 120, (c) => crane(strip, ctx, c, row, Math.round(36 * u)));
  scatter(strip, 39, 14, 34, (c, n) => {
    const w = 9 + (n % 3) * 3;
    for (let s = 0; s < 1 + (n % 3); s++) sprite(strip, ctx, c, row + 4 - 3 * (s + 1), ['▒'.repeat(w), '▒'.repeat(w)], { ink: 0.7, hue: [SEA, WARM, DEEP, DUSK][(n + s) & 3], tint: 0.9, solid: 0.5 });
  });
}

function paintPier(strip, ctx) {
  const u = unit(ctx);
  groundRow = ctx.ground;
  ground(strip, ctx, { row: groundRow, bumps: 0.6, size: 30, seed: 51, ink: 0.68, hue: DUSK, tint: 0.75, solid: 0.55, fade: 10, texture: 0.8, floor: 0.6, glyphs: '=-.:|', edge: '=' });
  for (let c = 0; c < strip.period; c += 6) for (let r = groundRow + 1; r <= groundRow + 3; r++) plot(strip, ctx, c, r, '|', 0.5, DEEP, 0.6);
  lamps = [];
  scatter(strip, 53, 22, 38, (c, n) => {
    const kind = n % 5;
    if (kind === 0) {
      const h = Math.round(32 * u);
      for (let r = groundRow - h; r < groundRow; r++) plot(strip, ctx, c, r, '|', 0.75, DEEP, 0.9);
      plot(strip, ctx, c - 1, groundRow - h + 1, '_', 0.7, DEEP, 0.9); plot(strip, ctx, c + 1, groundRow - h + 1, '_', 0.7, DEEP, 0.9);
      plot(strip, ctx, c, groundRow - h - 1, '●', 0.8, WARM, 1, 0.25); lamps.push({ c, r: groundRow - h - 1 });
    } else if (kind === 1) sprite(strip, ctx, c, groundRow - 4, ['/\\/\\/\\/\\/\\', '\\/\\/\\/\\/\\/', '/\\/\\/\\/\\/\\', '\\/\\/\\/\\/\\/'], { ink: 0.55, hue: SEA, tint: 0.75, solid: 0.2 });
    else if (kind === 2) { for (let q = 0; q < 3; q++) sprite(strip, ctx, c + q * 5, groundRow - 4, ['(██)', '[██]', '(██)', '[██]'], { ink: 0.6, hue: WARM, tint: 0.75, solid: 0.24 }); }
    else if (kind === 3) { sprite(strip, ctx, c, groundRow - 3, [' ■ ', '[█]', '[█]'], { ink: 0.65, hue: DEEP, tint: 0.85, solid: 0.24 }); for (let q = 3; q < 11; q++) plot(strip, ctx, c + q, groundRow - 1 + (q > 6 ? 1 : 0), '~', 0.55, WARM, 0.85); }
    else sprite(strip, ctx, c, groundRow - 6, ['  |', '  |\\', ' _|_\\_', '\\____/'], { ink: 0.65, hue: DUSK, tint: 0.85, solid: 0.22 });
  });
}

function liveSky(live, ctx) {
  const t = ctx.time, horizon = baseRow(ctx, DEPTH.headland), turn = solveAge < SOLVE_LIFE ? solveAge / SOLVE_LIFE : 0;
  for (let g = 0; g < GULLS; g++) {
    const orbit = ctx.solved > 0.1 || turn > 0 ? 1 : 0, ph = t * (0.25 + 0.05 * g) + g * 1.3;
    const c = orbit ? Math.round(lighthouse.c + 22 * Math.cos(ph * 1.6 + g)) : Math.floor(((t * (1.5 + 0.2 * g) + g * 60) % live.period + live.period) % live.period);
    const r = orbit ? Math.round(lighthouse.r + 4 + 3 * Math.sin(ph * 1.6 + g)) : ctx.top + 3 + g * 2 + Math.round(1.5 * Math.sin(ph));
    if (r < horizon - 1) plot(live, ctx, c, r, Math.sin(t * 3 + g) > 0 ? '^' : 'v', 0.7, DUSK, 0.9);
  }
}

// the lamp of the lighthouse and its beam, drawn in the headland's own layer so that they move with the tower
function liveHeadland(live, ctx) {
  if (ctx.still) { plot(live, ctx, lighthouse.c, lighthouse.r, '●', 0.9, WARM, 1, 0.5); return; }
  const a = Math.sin(beam) * 1.1, len = 70;
  for (let q = 3; q < len; q++) {
    const r = Math.round(lighthouse.r - q * 0.18 * Math.cos(beam * 0.5) + (q * 0.14) * Math.sin(a * 0.6)), c = Math.round(lighthouse.c + q * 1.2 * Math.sin(a + 1.2));
    if (r < ctx.top) break;
    plot(live, ctx, c, r, q % 4 ? '·' : '-', 0.6 * (1 - q / len), WARM, 0.9 * (1 - q / len), q < 24 ? 0.25 : 0);
    if (q > 6) { plot(live, ctx, c, r - 1, q % 3 ? '·' : '-', 0.4 * (1 - q / len), WARM, 0.8 * (1 - q / len)); plot(live, ctx, c, r + 1, q % 3 ? '-' : '·', 0.4 * (1 - q / len), WARM, 0.8 * (1 - q / len)); }
  }
  plot(live, ctx, lighthouse.c, lighthouse.r, '●', 0.9, WARM, 1, 0.5 + 0.4 * Math.max(0, Math.sin(beam)));
}

// the swell of a water layer: wave glyphs that crawl at a speed of their own, in the rows under the surface line
function liveSwell(row, speed, rows) {
  return (live, ctx) => {
    const t = ctx.time;
    for (let k = 1; k <= rows; k++) {
      for (let c = 0; c < live.period; c += 2) {
        const phase = Math.sin((c + t * speed * (k % 2 ? 1 : -1)) * 0.35 + k * 1.7 + cellRand(c, 14 + k) * 2);
        if (phase > 0.55) plot(live, ctx, c, row() + k, phase > 0.85 ? '~' : '-', 0.55 - 0.05 * k, SEA, 0.8 - 0.08 * k);
      }
    }
  };
}

// rings and the wake on the water, a small boat, and the ferry
function liveShips(live, ctx) {
  const t = ctx.time, row = shipRow;
  if (ringAge < RING_LIFE) {
    const u = ringAge / RING_LIFE, w = 2 + Math.round(u * 9), c0 = live.col(ringX);
    for (let q = -w; q <= w; q += 2) for (const dr of [-1, 1]) if (Math.abs(dr) * Math.abs(q) % 2 === 0) plot(live, ctx, c0 + q, row + 1 + (dr > 0 ? 1 : 0), q === -w || q === w ? '∘' : '·', 0.6 * (1 - u), SEA, 0.8 * (1 - u), 0.15 * (1 - u));
  }
  if (wakeAge < WAKE_LIFE) {
    const u = wakeAge / WAKE_LIFE, c = Math.round(u * live.period * 0.8);
    for (let k = 0; k < 14; k++) plot(live, ctx, c - k * 2, row + 1 + (k % 2), k === 0 ? '>' : '-', 0.6 * (1 - k / 16), SEA, 0.9 * (1 - k / 16), k < 3 ? 0.3 : 0);
  }
  if (!ctx.still && ferryAge < FERRY_LIFE) {
    const u = ferryAge / FERRY_LIFE, fc = Math.floor(u * live.period), env = smooth(0, 0.04, u) * smooth(1, 0.96, u);
    sprite(live, ctx, fc, row - 8, ['    _[]_  ', ' __|▒▒▒▒|__', '/ ■ ■ ■ ■ ■ \\', '\\████████████/'], { ink: 0.7 * env, hue: DEEP, tint: 0.9 * env, solid: 0.15 * env, hot: 0 });
  }
}

function liveSwellBoat(live, ctx) {
  liveSwell(() => swellRow, 1.6, 6)(live, ctx);
  liveWindows(() => panes.swell)(live, ctx);
  if (ctx.still) return;
  const c = Math.floor(ctx.time * BOAT_SPEED) % live.period, bob = Math.round(Math.sin(ctx.time * 1.3));
  sprite(live, ctx, c, swellRow - 6 + bob, ['  |\\', '  | \\', ' _|__\\_', '\\_____/'], { ink: 0.75, hue: WARM, tint: 0.9, solid: 0.2, hot: 0 });
}

// the lit windows of a layer go on and off one by one over minutes; a solve lights them all
function liveWindows(list) {
  return (live, ctx) => {
    for (let k = 0; k < list().length; k += 2) {
      const c = list()[k], r = list()[k + 1];
      if (ctx.solved < 0.5 && Math.sin(ctx.time * 0.04 + cellRand(c * 97 + r, 61) * 6.28) < -0.1) plot(live, ctx, c, r, '·', 0.4, DUSK, 0.4);
    }
  };
}

function livePier(live, ctx) {
  const flare = solveAge < SOLVE_LIFE ? Math.sin(Math.PI * solveAge / SOLVE_LIFE) : 0, t = ctx.time;
  for (const l of lamps) {
    const glow = 0.6 + 0.2 * Math.sin(t * 0.7 + l.c) + 0.6 * flare + 0.3 * ctx.solved;
    plot(live, ctx, l.c, l.r, '●', 0.85, WARM, 1, (ctx.dark ? 0.3 : 0.25) * glow + 0.5 * flare);
    for (const [dc, dr] of [[-1, 0], [1, 0], [0, -1]]) plot(live, ctx, l.c + dc, l.r + dr, '·', 0.3 * glow, WARM, 0.8 * glow);
  }
}

function spray(ctx, x, y, n) {
  for (let i = 0; i < n; i++) {
    const k = ++seq, a = -Math.PI * (0.15 + 0.7 * cellRand(k, 1)), v = 40 + 50 * cellRand(k, 2);
    ctx.emit({ x: x + (cellRand(k, 3) - 0.5) * ctx.cell * 12, y, vx: Math.cos(a) * v * 0.5, vy: Math.sin(a) * v, hue: [SEA, WARM, DEEP, DUSK][k & 3], life: 0, spray: true });
  }
}

/**
 * The scene of the Harbor.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'day-harbor',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'headland', depth: DEPTH.headland, period: PERIOD.headland, paint: paintHeadland, live: liveHeadland },
    { id: 'ships', depth: DEPTH.ships, period: PERIOD.ships, paint: paintShips, live: (l, c) => { liveSwell(() => shipRow, 0.8, 5)(l, c); liveWindows(() => panes.ships)(l, c); liveShips(l, c); } },
    { id: 'swell', depth: DEPTH.swell, period: PERIOD.swell, paint: paintSwell, live: liveSwellBoat },
    { id: 'quay', depth: DEPTH.quay, period: PERIOD.quay, paint: paintQuay, live: liveWindows(() => panes.quay) },
    { id: 'pier', depth: 1, period: PERIOD.pier, paint: paintPier, live: livePier },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') { ringAge = 0; ringX = Number.isFinite(d.x) ? d.x : ctx.width / 2; spray(ctx, ringX, yOf(ctx, shipRow + 1), 5); }
    else if (kind === 'word') wakeAge = 0;
    else if (kind === 'check' || kind === 'reveal') spin = 4;
    else if (kind === 'solve') { solveAge = 0; beam = Math.PI * 0.5; spin = 1; for (const f of [0.2, 0.4, 0.6, 0.8]) spray(ctx, ctx.width * f, yOf(ctx, groundRow - 1), 20); }
  },

  busy: () => ringAge < RING_LIFE || wakeAge < WAKE_LIFE || solveAge < SOLVE_LIFE || spin > 1.01 || ferryAge < FERRY_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time;
    ringAge += dt; wakeAge += dt; solveAge += dt; ferryAge += dt;
    spin += (1 - spin) * Math.min(1, dt * 0.8);
    beam += dt * BEAM_TURN * (solveAge < SOLVE_LIFE ? 6 : spin);
    if (!ctx.still && ferryAge > FERRY_LIFE && t >= ferryAt) { ferryAge = 0; ferryCount++; ferryAt = t + FERRY_EVERY * (0.7 + 0.6 * cellRand(ferryCount, 9)); }
  },

  particles: {
    max: MAX_SPRAY,
    rate: 0,
    spawn() { return { x: 0, y: 0, vx: 0, vy: 0, life: 9, hue: SEA, spray: true }; },
    step(p, dt) { p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 90 * dt; return p.life < 1.8; },
    sprite(p, ctx) { return [p.life < 0.9 ? '●' : '·', 0.7 * (1 - p.life / 1.8), 0.9, ctx.dark ? 0.4 : 0.25, p.hue]; },
  },
};
