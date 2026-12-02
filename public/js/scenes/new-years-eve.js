// ── new year's eve ── a river city at midnight, seen from the side in six layers of depth ──────────
// One city on the last night of the year, from the stars down to the crowd on the quay. The sky holds
// stars, a thin moon and bands of lit cloud. Far back stands a long pale skyline with red lamps on its
// masts. In front of it rises midtown: towers with setbacks and spires, water tanks and lit signs on their
// roofs, hundreds of windows in gold, cyan and magenta that light and go dark, and a wide clock tower whose
// lit face stands near midnight; on the pole above it a glowing ball sinks over five minutes, and under the
// clock a sign shows the year. Nearer, an elevated road runs along the waterfront in front of warehouses
// with roof parties, and crosses the river on a suspension bridge with two towers; headlights travel along
// it. Then the river itself: reflections of the lights, buoys, barges that carry the fireworks, a harbour
// light on its mole, and a party ferry strung with lamps that crosses slowly. Along the bottom runs the
// quay: a railing, tall lamps joined by pennants, and a crowd with hats, balloons and sparklers. Every
// layer is a body down to where the next one covers it and drifts sideways at its own speed, the far ones
// slowest, wrapping. Confetti drifts over the page and now and then a small firework opens far away. A
// typed letter sends a rocket up from the barge nearest its column, a finished entry a bigger one in two
// colours, Check and Reveal ripple the lamps of the bridge, and a solve fires a finale of fireworks in
// every accent over the whole sky with their light on the river and a rain of confetti; the ball then
// rests at the foot of the pole, the sign turns to the new year and every window glows. Reduced motion
// shows the city with the ball at the top.
import { cellRand } from '../ascii.js';
import { clamp, smooth, plot, yOf, baseRow, unit, ridge, ground, skyline, stars, haze, sprite, scatter, erase } from './kit.js';

const INDIGO = 0.2, GOLD = 0.5, CYAN = 0.7, MAGENTA = 0.9; // the accents of the day
const HUES = [INDIGO, GOLD, CYAN, MAGENTA];
const BRIGHT = [GOLD, CYAN, MAGENTA];
const COUNTDOWN = 300, FINALE = 3, FLASH_LIFE = 1.3, RIPPLE_LIFE = 1.6, FAR_FIRST = 14, FAR_EVERY = 26; // seconds
const MAX_CONFETTI = 110, FERRY_PACE = 0.9; // cells a second
const PERIOD = { skyline: 560, midtown: 480, bridge: 440, river: 400, quay: 360 }; // the least width of each strip in cells
const TANK = [' /^\\ ', ' |#| ', ' |#| ', ' / \\ '];
const BARGE = ['   | | |   ', '  _|_|_|_  ', '\\_________/'];

let seq = 0, spawned = 0, clock = 0, finaleAge = 9, finaleAt = 0, flashAge = 9, flashHue = GOLD, flashX = 0, rippleAge = 9, farAt = FAR_FIRST, farCount = 0;
let year = '', eve = false, riverStrip = null, riverRow = 0, groundRow = 0, deckRow = 0, tower = null;
let panes = [], farLamps = [], deckLamps = [], parties = [], barges = [], glints = [], sparklers = [], quayLamps = [];
const shells = [];

// a page without margins (a phone): only the band and a strip above the dock show
const narrow = (ctx) => Math.max(ctx.margins.left.c1 - ctx.margins.left.c0, ctx.margins.right.c1 - ctx.margins.right.c0) < 5;

// the base row of the two far layers: on a narrow page they stand just under the band, so that the band is the sky and the towers
const stand = (ctx, depth) => (narrow(ctx) ? ctx.bottom + Math.round(1 + 12 * depth) : baseRow(ctx, depth));

// the height of a building in rows: `want` on a wide page, low on a narrow one so that its top stays in sight
const tall = (ctx, want, cap = 9) => Math.round(narrow(ctx) ? Math.min(cap, want * unit(ctx)) : want * unit(ctx));

// how far the ball has sunk, 0 to 1
const sunk = (ctx) => (ctx.still ? 0 : Math.max(ctx.solved, clamp(ctx.time / COUNTDOWN, 0, 1)));

function paintSky(strip, ctx) {
  const horizon = stand(ctx, 0.12) + 4, u = unit(ctx), mc = Math.round(ctx.cols * 0.82), mr = ctx.top + 5, R = Math.round(4 * u);
  for (let r = ctx.top; r < horizon; r++) {
    const e = (r - ctx.top) / (horizon - ctx.top);
    for (let c = 0; c < strip.period; c++) if (cellRand(r * strip.period + c, 3) < 0.04 + 0.3 * e * e) { const i = r * strip.period + c; strip.amp[i] = 0.06 + 0.1 * e; strip.hue[i] = e > 0.6 ? MAGENTA : INDIGO; strip.tint[i] = 0.5; }
  }
  stars(strip, ctx, { r0: ctx.top, r1: horizon - 5, density: 0.03, seed: 5, ink: 0.45, hue: CYAN });
  haze(strip, ctx, { r0: ctx.top + 6, r1: ctx.top + 13, density: 0.3, seed: 8, ink: 0.36, hue: MAGENTA, run: [10, 28] });
  for (let dr = -R; dr <= R; dr++) for (let dc = -R * 2; dc <= R * 2; dc++) if (Math.hypot(dc / 1.6, dr) <= R && Math.hypot((dc - R * 0.9) / 1.6, dr + R * 0.25) > R * 0.92) plot(strip, ctx, mc + dc, mr + dr, '●', 0.6, GOLD, 0.9, ctx.dark ? 0.3 : 0.4);
}

function paintSkyline(strip, ctx) {
  const base = stand(ctx, 0.12);
  const hill = ridge(strip, ctx, { base: base + 2, height: 3, size: 30, seed: 11, ink: 0.4, hue: INDIGO, tint: 0.6, solid: 0.15, fade: 30, texture: 0.4, glyphs: ':.·' });
  const far = skyline(strip, ctx, { base: hill, seed: 13, width: [4, 10], height: [tall(ctx, 6, 3), tall(ctx, 19, 7)], gap: [0, 2], roofs: ['flat', 'stepped', 'flat', 'spire'], ink: 0.45, hue: INDIGO, tint: 0.65, solid: 0.16, antenna: 0.5, window: { hue: CYAN, lit: 0.2, hot: 0.12, pitch: 2 } });
  farLamps = far.buildings.filter((b, k) => k % 3 === 0).map((b) => [(b.c0 + b.c1) >> 1, b.top - 1]).flat();
}

function liveSkyline(live, ctx) {
  for (let k = 0; k < farLamps.length; k += 2) plot(live, ctx, farLamps[k], farLamps[k + 1], '•', 0.6, MAGENTA, 0.9, 0.2 + 0.2 * Math.sin(ctx.time * 0.6 + k));
}

// the clock tower: a wide shaft with a lit face near midnight, a sign for the year and the pole of the ball
function clockTower(strip, ctx, c, base, w, h) {
  const top = base - h, mid = c + (w >> 1), R = Math.max(2, Math.min(4, (w >> 2))), pole = Math.max(4, Math.round(h * 0.42)), fr = top + R + 2;
  const shown = String(Number(year) + (eve && ctx.solved > 0.5 ? 1 : 0));
  erase(strip, c - 2, top - pole - 3, c + w + 1, base);
  strip.fill(c, top, c + w - 1, base, 0.28, INDIGO);
  strip.fill(c + 2, top - 2, c + w - 3, top - 1, 0.28, INDIGO);
  for (let r = top; r <= base; r++) { plot(strip, ctx, c, r, '|', 0.7, INDIGO, 0.9); plot(strip, ctx, c + w - 1, r, '|', 0.7, INDIGO, 0.9); }
  for (let q = c; q < c + w; q++) { plot(strip, ctx, q, top, '=', 0.7, INDIGO, 0.9); plot(strip, ctx, q, fr + R + 2, '=', 0.6, INDIGO, 0.85); if (q > c + 1 && q < c + w - 2) plot(strip, ctx, q, top - 2, '_', 0.7, INDIGO, 0.9); }
  for (let dr = -R; dr <= R; dr++) for (let dc = -R * 2; dc <= R * 2; dc++) {
    const d = Math.hypot(dc / 1.7, dr);
    if (d <= R + 0.3) plot(strip, ctx, mid + dc, fr + dr, d > R - 0.7 ? 'o' : '·', d > R - 0.7 ? 0.8 : 0.6, GOLD, 0.95, ctx.dark ? 0.3 : 0.22);
  }
  for (let k = 1; k < R; k++) { plot(strip, ctx, mid, fr - k, '|', 0.9, MAGENTA, 1, 0.3); if (k < R - 1) plot(strip, ctx, mid - k, fr - k, '\\', 0.9, MAGENTA, 1, 0.3); }
  plot(strip, ctx, mid, fr, '•', 0.9, MAGENTA, 1, 0.3);
  for (let k = 0; k < shown.length; k++) plot(strip, ctx, mid - shown.length + 1 + 2 * k, fr + R + 4, shown[k], 0.9, eve && ctx.solved > 0.5 ? GOLD : CYAN, 1, ctx.dark ? 0.4 : 0.3);
  for (let r = fr + R + 7; r < base - 1; r += 2) for (let q = c + 2; q < c + w - 2; q += 2) { plot(strip, ctx, q, r, '■', 0.7, GOLD, 0.9, ctx.dark ? 0.22 : 0.18); panes.push(strip.wrap(q), r); }
  for (let r = top - pole - 2; r < top - 2; r++) plot(strip, ctx, mid, r, '|', 0.7, CYAN, 0.9);
  plot(strip, ctx, mid, top - pole - 3, '+', 0.8, CYAN, 0.95, 0.3);
  return { c: mid, r0: top - pole, r1: top - 4 };
}

function paintMidtown(strip, ctx) {
  const u = unit(ctx), base = stand(ctx, 0.34);
  const crest = ground(strip, ctx, { row: base + 1, bumps: 1, size: 30, seed: 21, ink: 0.5, hue: INDIGO, tint: 0.6, solid: 0.2, fade: 34, texture: 0.5, floor: 0.4, glyphs: '.,·:' });
  const town = skyline(strip, ctx, { base: crest, seed: 23, width: [Math.round(9 * u), Math.round(19 * u)], height: [tall(ctx, 12, 5), tall(ctx, 34, 9)], gap: [0, 4], roofs: ['flat', 'stepped', 'spire', 'stepped', 'flat'], ink: 0.55, hue: INDIGO, tint: 0.75, solid: 0.22, antenna: 0.35, window: { hue: GOLD, lit: 0.6, hot: ctx.dark ? 0.22 : 0.18, pitch: 2 } });
  town.buildings.forEach((b, k) => {
    if (b.c1 - b.c0 < 9) return;
    if (k % 4 === 1) sprite(strip, ctx, b.c0 + 2, b.top - TANK.length + 1, TANK, { ink: 0.55, hue: CYAN, tint: 0.8, solid: 0.22 });
    else if (k % 4 === 3) {
      const w = Math.min(9, b.c1 - b.c0 - 2), r = b.top - 4;
      strip.fill(b.c0 + 1, r, b.c0 + w, r + 2, 0.3, MAGENTA);
      for (let q = b.c0 + 1; q <= b.c0 + w; q++) for (let dr = 0; dr < 3; dr++) plot(strip, ctx, q, r + dr, dr === 1 && q > b.c0 + 1 && q < b.c0 + w ? '*·'[(q + k) & 1] : '▒', 0.65, dr === 1 ? GOLD : k % 8 === 3 ? MAGENTA : CYAN, 0.9, dr === 1 && ctx.dark ? 0.25 : 0.1);
      plot(strip, ctx, b.c0 + 2, r + 3, '|', 0.55, INDIGO, 0.8); plot(strip, ctx, b.c0 + w - 1, r + 3, '|', 0.55, INDIGO, 0.8);
    }
  });
  panes = [];
  const at = Math.round(ctx.cols * 0.4), w = Math.max(11, Math.round(17 * u));
  tower = clockTower(strip, ctx, at, base, w, tall(ctx, 42, 10));
  for (let k = 0; k < town.windows.length; k += 2) if (strip.glyph[town.windows[k + 1] * strip.period + town.windows[k]] === ctx.glyph('■')) panes.push(town.windows[k], town.windows[k + 1]);
}

// the windows of midtown, in three colours, going dark and coming on, and the ball on its pole
function liveMidtown(live, ctx) {
  const t = ctx.time;
  for (let k = 0; k < panes.length; k += 2) {
    const c = panes[k], r = panes[k + 1], v = cellRand(c * 97 + r, 61);
    if (ctx.solved < 0.5 && Math.sin(t * 0.05 + v * 6.28) < -0.15) plot(live, ctx, c, r, '·', 0.4, INDIGO, 0.4);
    else if (v < 0.45) plot(live, ctx, c, r, '■', 0.7, v < 0.25 ? CYAN : MAGENTA, 0.9, ctx.dark ? 0.22 : 0.18);
  }
  if (!tower) return;
  const br = Math.round(tower.r0 + (tower.r1 - tower.r0) * sunk(ctx)), glow = (ctx.dark ? 0.45 : 0.35) + 0.15 * Math.sin(t * 1.3) + 0.2 * ctx.solved;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -2; dc <= 2; dc++) if (Math.abs(dc) < 2 || !dr) plot(live, ctx, tower.c + dc, br + dr, Math.abs(dc) === 2 ? '·' : '●', 0.9, GOLD, 1, Math.abs(dc) === 2 ? glow * 0.5 : glow);
  plot(live, ctx, tower.c, br - 2, '·', 0.6, GOLD, 0.9, glow * 0.5); plot(live, ctx, tower.c, br + 2, '·', 0.6, GOLD, 0.9, glow * 0.5);
}

function paintBridge(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.58), P = strip.period, rise = Math.round(8 * u);
  deckRow = base - rise;
  for (let r = base; r < strip.rows; r++) {
    const k = Math.min(1, (r - base) / 34);
    for (let c = 0; c < P; c++) {
      const i = r * P + c, v = cellRand(i, 31);
      strip.solid[i] = 0.24 * (1 - 0.4 * k); strip.hue[i] = CYAN;
      if (r === base || v < 0.4 - 0.12 * k) plot(strip, ctx, c, r, r === base || v < 0.15 ? '~' : v < 0.28 ? '-' : '.', 0.5, CYAN, 0.75);
    }
  }
  // the waterfront: warehouses on a wall along the bank, outside the span of the bridge
  const s0 = Math.round(P * 0.34), span = Math.round(130 * u), s1 = s0 + span, mast = Math.round(34 * u);
  const sheds = skyline(strip, ctx, { base, seed: 33, width: [Math.round(14 * u), Math.round(26 * u)], height: [Math.round(12 * u), Math.round(21 * u)], gap: [0, 6], roofs: ['flat', 'pitched', 'flat', 'stepped'], ink: 0.6, hue: MAGENTA, tint: 0.8, solid: 0.24, window: { hue: GOLD, lit: 0.4, hot: ctx.dark ? 0.22 : 0.18, pitch: 3 } });
  erase(strip, s0 - 6, base - Math.round(34 * u), s1 + 6, base - 1);
  parties = [];
  sheds.buildings.forEach((b, k) => { if (k % 2 === 0 && (b.c1 < s0 - 8 || b.c0 > s1 + 8)) for (let q = b.c0 + 1; q < b.c1; q += 2) parties.push(q, b.top - 1 - ((q >> 1) & 1), k + q); });
  // the elevated road on its piers, and the suspension bridge over the river
  deckLamps = [];
  for (let c = 0; c < P; c++) {
    const over = c >= s0 && c <= s1;
    strip.fill(c, deckRow, c, deckRow + 1, 0.3, INDIGO);
    plot(strip, ctx, c, deckRow, '=', 0.7, INDIGO, 0.9); plot(strip, ctx, c, deckRow + 1, over ? '-' : '#', 0.55, INDIGO, 0.8);
    if (c % 6 === 0) deckLamps.push(c, deckRow - 1);
    if (!over && c % 12 < 2) for (let r = deckRow + 2; r < base; r++) { strip.fill(c, r, c, r, 0.3, INDIGO); plot(strip, ctx, c, r, '█', 0.55, INDIGO, 0.8); }
    if (over) {
      const x = (c - s0) / span, cable = deckRow - 2 - Math.round(mast * (2 * x - 1) ** 2 * 0.94);
      plot(strip, ctx, c, cable, x < 0.5 ? '\\' : '/', 0.65, CYAN, 0.88);
      if ((c - s0) % 4 === 2) for (let r = cable + 1; r < deckRow; r++) plot(strip, ctx, c, r, '|', 0.4, CYAN, 0.7);
    } else if (c > s0 - 46 * u && c < s0) plot(strip, ctx, c, deckRow - 1 - Math.round(mast * ((c - s0 + 46 * u) / (46 * u))), '/', 0.65, CYAN, 0.88);
    else if (c > s1 && c < s1 + 46 * u) plot(strip, ctx, c, deckRow - 1 - Math.round(mast * (1 - (c - s1) / (46 * u))), '\\', 0.65, CYAN, 0.88);
  }
  for (const c of [s0, s1]) {
    for (let r = deckRow - mast - 3; r < base + 2; r++) { strip.fill(c - 1, r, c + 1, r, 0.3, INDIGO); plot(strip, ctx, c - 1, r, '|', 0.72, INDIGO, 0.92); plot(strip, ctx, c + 1, r, '|', 0.72, INDIGO, 0.92); plot(strip, ctx, c, r, (r - deckRow) % 5 === 0 ? '=' : (r + c) % 2 ? 'x' : ' ', 0.5, INDIGO, 0.8); }
    plot(strip, ctx, c, deckRow - mast - 4, '•', 0.85, MAGENTA, 1, 0.35);
    for (let q = -3; q <= 3; q++) for (const dr of [2, 3]) { strip.fill(c + q, base + dr - 2, c + q, base + dr - 2, 0.3, INDIGO); plot(strip, ctx, c + q, base + dr - 2, '█', 0.55, INDIGO, 0.8); }
  }
}

// the lamps of the road, the lanterns of the roof parties, and the headlights
function liveBridge(live, ctx) {
  const t = ctx.time, ripple = rippleAge < RIPPLE_LIFE ? rippleAge / RIPPLE_LIFE : -1;
  for (let k = 0; k < deckLamps.length; k += 2) {
    const wave = ripple < 0 ? 0 : Math.max(0, 1 - Math.abs(((deckLamps[k] / live.period + 1 - ripple) % 1) - 0.5) * 8);
    plot(live, ctx, deckLamps[k], deckLamps[k + 1], 'o', 0.75, GOLD, 0.95, (ctx.dark ? 0.2 : 0.14) + 0.6 * wave + 0.2 * ctx.solved);
  }
  for (let k = 0; k < parties.length; k += 3) plot(live, ctx, parties[k], parties[k + 1], '●', 0.7, BRIGHT[parties[k + 2] % 3], 0.92, (ctx.dark ? 0.16 : 0.1) * (0.6 + 0.4 * Math.sin(t * 0.8 + k)) + 0.3 * ctx.solved);
  if (ctx.still) return;
  for (let k = 0; k < 14; k++) {
    const dir = k % 2 ? 1 : -1, c = Math.floor(live.period * cellRand(k, 35) + dir * t * (2.2 + 1.6 * cellRand(k, 36)));
    plot(live, ctx, c, deckRow - 1, '■', 0.8, INDIGO, 0.85); plot(live, ctx, c + dir, deckRow - 1, '•', 0.85, dir > 0 ? GOLD : MAGENTA, 1, ctx.dark ? 0.35 : 0.25);
  }
}

function paintRiver(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.82), P = strip.period;
  riverStrip = strip; riverRow = base;
  for (let r = base; r < strip.rows; r++) {
    const k = Math.min(1, (r - base) / 30);
    for (let c = 0; c < P; c++) {
      const i = r * P + c, v = cellRand(i, 41), swell = Math.sin(c * 0.21 + r * 0.9) + Math.sin(c * 0.07 - r * 0.5);
      strip.solid[i] = 0.27 * (1 - 0.3 * k); strip.hue[i] = INDIGO;
      if (r === base) plot(strip, ctx, c, r, swell > 0.4 ? '~' : '-', 0.6, CYAN, 0.85);
      else if (swell > 1.1 || v < 0.3) plot(strip, ctx, c, r, swell > 1.1 ? '~' : v < 0.12 ? '-' : v < 0.2 ? '=' : '.', swell > 1.1 ? 0.6 : 0.5, swell > 1.1 ? CYAN : INDIGO, 0.8);
    }
  }
  glints = [];
  scatter(strip, 43, 7, 19, (c, n, rnd) => {
    const hue = BRIGHT[n % 3], len = 5 + Math.round(16 * u * rnd);
    for (let k = 1; k < len; k++) if (k % 2 || k < 4) { const w = k > len * 0.6 ? 0 : 1; for (let q = 0; q <= w; q++) plot(strip, ctx, c + q, base + k, k < 3 ? '=' : '-', 0.62 - 0.02 * k, hue, 0.88, ctx.dark ? 0.12 : 0.06); }
    glints.push(c, len, n);
  });
  // the mole with the harbour light
  const mc = Math.round(P * 0.12), mh = Math.round(30 * u);
  for (let q = -22; q <= 8; q++) { const h = 2 + Math.round(1.5 * cellRand(q, 44)); for (let k = 0; k < h; k++) { strip.fill(mc + q, base - k, mc + q, base - k, 0.3, INDIGO); plot(strip, ctx, mc + q, base - k, k === h - 1 ? 'o' : '#', 0.6, INDIGO, 0.82); } }
  for (let k = 3; k < mh; k++) {
    const half = k < mh - 4 ? Math.max(1, Math.round(3 - (2 * k) / mh)) : k === mh - 4 ? 3 : 2, r = base - k;
    strip.fill(mc - half, r, mc + half, r, 0.3, k % 8 < 4 ? MAGENTA : INDIGO);
    for (let q = -half; q <= half; q++) plot(strip, ctx, mc + q, r, Math.abs(q) === half ? '|' : k >= mh - 3 ? '■' : k % 8 < 4 ? '▒' : '░', 0.7, k >= mh - 3 && Math.abs(q) < half ? GOLD : k % 8 < 4 ? MAGENTA : INDIGO, 0.9, k >= mh - 3 && Math.abs(q) < half ? (ctx.dark ? 0.35 : 0.25) : 0);
  }
  for (const [dc, ch] of [[-1, '/'], [0, '^'], [1, '\\']]) plot(strip, ctx, mc + dc, base - mh, ch, 0.7, INDIGO, 0.9);
  barges = [];
  scatter(strip, 45, 46, 84, (c, n, rnd) => {
    if (Math.abs(c - mc + 7) < 24) return;
    const r = base + 2 + Math.round(4 * u * rnd);
    sprite(strip, ctx, c, r - 2, BARGE, { ink: 0.7, hue: n % 2 ? MAGENTA : CYAN, tint: 0.9, solid: 0.3 });
    barges.push(c + 5, r - 3);
  });
  scatter(strip, 47, 20, 50, (c, n, rnd) => {
    const r = base + 8 + Math.round(14 * u * rnd);
    for (const [dc, dr, ch] of [[0, -2, '•'], [0, -1, '|'], [-1, 0, '('], [0, 0, '_'], [1, 0, ')']]) plot(strip, ctx, c + dc, r + dr, ch, 0.75, ch === '•' ? MAGENTA : GOLD, 0.95, ch === '•' ? 0.3 : 0);
  });
}

// the shimmer of the reflections, the light of a firework on the water, and the party ferry
function liveRiver(live, ctx) {
  const t = ctx.time, flash = flashAge < FLASH_LIFE ? 1 - flashAge / FLASH_LIFE : 0;
  for (let k = 0; k < glints.length; k += 3) {
    const c = glints[k], len = glints[k + 1], hue = BRIGHT[glints[k + 2] % 3];
    for (let q = 0; q < 3; q++) plot(live, ctx, c + Math.round(1.5 * Math.sin(t * 0.8 + q * 2 + c)), riverRow + 2 + ((q * 5 + Math.floor(t * 0.7)) % len), '~', 0.7, hue, 0.92, (ctx.dark ? 0.22 : 0.12) + 0.3 * ctx.solved);
  }
  if (flash > 0) {
    const mid = riverStrip.col(flashX);
    for (let k = 0; k < 70; k++) plot(live, ctx, mid + Math.round((cellRand(k, 51) - 0.5) * 70), riverRow + 1 + Math.floor(cellRand(k, 52) * (groundRow - riverRow - 2)), cellRand(k, 53) < 0.5 ? '~' : '=', 0.75 * flash, flashHue, 0.95, 0.6 * flash);
  }
  const c = Math.floor(ctx.still ? live.period * 0.55 : t * FERRY_PACE) % live.period, r = riverRow + 5, bob = ctx.still ? 0 : Math.round(0.6 * Math.sin(t * 0.8));
  for (let q = 0; q < 34; q++) {
    plot(live, ctx, c + q, r + bob, q === 0 ? '\\' : q === 33 ? '/' : '█', 0.85, CYAN, 0.92);
    if (q > 1 && q < 32) plot(live, ctx, c + q, r - 1 + bob, q % 2 ? '■' : '_', 0.8, q % 2 ? GOLD : CYAN, 0.95, q % 2 ? (ctx.dark ? 0.3 : 0.2) : 0);
    if (q > 4 && q < 28) plot(live, ctx, c + q, r - 2 + bob, q % 3 ? '_' : '■', 0.8, q % 3 ? CYAN : MAGENTA, 0.95, q % 3 ? 0 : (ctx.dark ? 0.3 : 0.2));
    if (q > 2 && q < 31 && q % 2 === 0) plot(live, ctx, c + q, r - 5 + bob + Math.round(1.6 * Math.sin((Math.PI * (q - 2)) / 28)), '•', 0.8, BRIGHT[(q >> 1) % 3], 0.95, (ctx.dark ? 0.3 : 0.2) * (0.7 + 0.3 * Math.sin(t + q)));
  }
  for (const q of [3, 30]) for (let k = 3; k <= 6; k++) plot(live, ctx, c + q, r - k + bob, '|', 0.7, CYAN, 0.9);
  for (let k = 3; k <= 4; k++) { plot(live, ctx, c + 16, r - k + bob, '█', 0.8, MAGENTA, 0.92); plot(live, ctx, c + 17, r - k + bob, '█', 0.8, MAGENTA, 0.92); }
}

// one of the crowd, from its number: a head, a hat, a body, arms up or down, a balloon or a sparkler
function reveler(strip, ctx, c, base, n) {
  const h = 5 + (n % 4), hue = HUES[n % 4], head = base - h;
  for (let r = head + 1; r <= base; r++) { strip.fill(c, r, c + 1, r, 0.32, hue); plot(strip, ctx, c, r, r === head + 1 ? '/' : '█', 0.72, hue, 0.88); plot(strip, ctx, c + 1, r, r === head + 1 ? '\\' : '█', 0.72, hue, 0.88); }
  plot(strip, ctx, c, head, 'O', 0.85, hue, 0.95); if (n % 3 === 0) plot(strip, ctx, c, head - 1, n % 2 ? '^' : '_', 0.8, BRIGHT[n % 3], 0.95);
  if (n % 5 === 0) { for (let k = 2; k <= 5; k++) plot(strip, ctx, c + 1 + (k > 3 ? 1 : 0), head - k, k > 3 ? '/' : '|', 0.55, GOLD, 0.8); plot(strip, ctx, c + 3, head - 6, 'O', 0.85, BRIGHT[(n / 5) % 3 | 0], 0.95, ctx.dark ? 0.15 : 0.08); plot(strip, ctx, c + 3, head - 7, '_', 0.6, BRIGHT[(n / 5) % 3 | 0], 0.9); }
  else if (n % 5 === 2) { plot(strip, ctx, c + 2, head, '/', 0.75, hue, 0.9); sparklers.push(c + 3, head - 1); }
  else if (n % 5 === 3) { plot(strip, ctx, c - 1, head, '\\', 0.75, hue, 0.9); plot(strip, ctx, c + 2, head, '/', 0.75, hue, 0.9); }
}

function paintQuay(strip, ctx) {
  const u = unit(ctx);
  groundRow = ctx.ground; sparklers = []; quayLamps = [];
  ground(strip, ctx, { row: groundRow, bumps: 0, seed: 61, ink: 0.6, hue: INDIGO, tint: 0.6, solid: 0.3, fade: 12, texture: 0.8, floor: 0.6, glyphs: '#=_:.', edge: '=' });
  scatter(strip, 63, 3, 8, (c, n) => { if (n % 9 < 7) reveler(strip, ctx, c, groundRow - 1, n); });
  for (let c = 0; c < strip.period; c++) { plot(strip, ctx, c, groundRow - 3, c % 6 === 0 ? '+' : '=', 0.72, GOLD, 0.88); if (c % 6 === 0) for (const dr of [1, 2]) plot(strip, ctx, c, groundRow - dr, '|', 0.68, GOLD, 0.85); }
  let last = -1, lastTop = 0;
  scatter(strip, 65, 40, 70, (c, n, rnd) => {
    const top = groundRow - Math.round((30 + 8 * rnd) * u);
    for (let r = top; r <= groundRow; r++) plot(strip, ctx, c, r, '|', 0.78, CYAN, 0.92);
    for (const d of [-1, 1]) { plot(strip, ctx, c + d, top + 1, '_', 0.7, CYAN, 0.9); plot(strip, ctx, c + 2 * d, top + 1, d < 0 ? '(' : ')', 0.7, CYAN, 0.9); quayLamps.push(c + 2 * d, top); }
    plot(strip, ctx, c, top - 1, '^', 0.75, CYAN, 0.9); plot(strip, ctx, c - 1, groundRow, '/', 0.7, CYAN, 0.9); plot(strip, ctx, c + 1, groundRow, '\\', 0.7, CYAN, 0.9);
    if (last >= 0) for (let q = 2; q < c - last - 1; q++) { const r = Math.round(lastTop + 4 + ((top - lastTop) * q) / (c - last) + 5 * Math.sin((Math.PI * q) / (c - last))); plot(strip, ctx, last + q, r, '-', 0.5, CYAN, 0.75); if (q % 3 === 0) plot(strip, ctx, last + q, r + 1, '▼', 0.75, HUES[(q / 3) & 3], 0.92); }
    last = c; lastTop = top;
  });
  scatter(strip, 67, 5, 14, (c, n, rnd) => {
    const r = groundRow + 2 + Math.round(6 * rnd);
    for (let j = 0; j < 3 + (n % 4); j++) plot(strip, ctx, c + j * 2, r + (j & 1), '▒*·'[(n + j) % 3], 0.75, HUES[(n + j) & 3], 0.92, ctx.dark ? 0.12 : 0.06);
  });
}

// the lamps of the quay and the sparklers in the crowd
function liveQuay(live, ctx) {
  const t = ctx.time;
  for (let k = 0; k < quayLamps.length; k += 2) plot(live, ctx, quayLamps[k], quayLamps[k + 1], '●', 0.85, GOLD, 1, (ctx.dark ? 0.3 : 0.25) * (0.8 + 0.2 * Math.sin(t * 0.7 + k)) + 0.3 * ctx.solved);
  for (let k = 0; k < sparklers.length; k += 2) {
    const v = ctx.still ? 0 : Math.floor(t * 3 + k) % 3;
    plot(live, ctx, sparklers[k], sparklers[k + 1], '*', 0.85, GOLD, 1, ctx.dark ? 0.5 : 0.3);
    plot(live, ctx, sparklers[k] + (v - 1), sparklers[k + 1] - 1, '·', 0.7, BRIGHT[k % 3], 0.95, ctx.dark ? 0.4 : 0.2);
  }
}

// send a rocket up from canvas px (x, from) to burst at (x, y) after `delay` seconds
function rocket(ctx, x, from, y, hue, n, speed, delay) {
  if (delay > 0) ctx.emit({ x, y: from, vx: 0, vy: (y - from) / delay, hue, life: 0, span: delay, rocket: true });
  shells.push({ at: clock + delay, x, y, hue, n, speed });
}

// a rocket from the barge nearest canvas px x
function launch(ctx, x, n, speed, hue) {
  let from = x, y0 = yOf(ctx, riverRow);
  for (let k = 0; k < barges.length; k += 2) { const bx = riverStrip.x(barges[k]); if (k === 0 || Math.abs(bx - x) < Math.abs(from - x)) { from = bx; y0 = yOf(ctx, barges[k + 1]); } }
  rocket(ctx, from, y0, yOf(ctx, ctx.top + 5 + 16 * cellRand(++seq, 6)), hue, n, speed, 0.9);
}

/**
 * The scene of New Year's Eve.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'new-years-eve',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky },
    { id: 'skyline', depth: 0.12, period: PERIOD.skyline, paint: paintSkyline, live: liveSkyline },
    { id: 'midtown', depth: 0.34, period: PERIOD.midtown, paint: paintMidtown, live: liveMidtown },
    { id: 'bridge', depth: 0.58, period: PERIOD.bridge, paint: paintBridge, live: liveBridge },
    { id: 'river', depth: 0.82, period: PERIOD.river, paint: paintRiver, live: liveRiver },
    { id: 'quay', depth: 1, period: PERIOD.quay, paint: paintQuay, live: liveQuay },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  date(date) { year = date.slice(0, 4); eve = date.slice(5) === '12-31'; },

  react(kind, d, ctx) {
    if (kind === 'type') launch(ctx, Number.isFinite(d.x) ? d.x : ctx.width / 2, 14, 34, BRIGHT[++seq % 3]);
    else if (kind === 'word') { const x = ctx.width * (0.2 + 0.6 * cellRand(++seq, 5)); launch(ctx, x, 22, 52, d.dir === 'D' ? CYAN : GOLD); launch(ctx, x, 14, 30, MAGENTA); }
    else if (kind === 'check' || kind === 'reveal') rippleAge = 0;
    else if (kind === 'solve') {
      finaleAge = 0; finaleAt = 0; rippleAge = 0;
      for (let i = 0; i < 70; i++) { const k = ++seq; ctx.emit({ x: cellRand(k, 1) * ctx.width, y: -cellRand(k, 2) * ctx.height * 0.3, vy: 26 + 30 * cellRand(k, 3), ph: cellRand(k, 4) * 6.28, hue: HUES[k & 3], life: 0, rain: true }); }
    }
  },

  busy: () => finaleAge < FINALE + 2 || flashAge < FLASH_LIFE || rippleAge < RIPPLE_LIFE || shells.length > 0,

  paint(layer, ctx) {
    const dt = ctx.dt;
    clock += dt; finaleAge += dt; flashAge += dt; rippleAge += dt;
    if (!ctx.still && ctx.time >= farAt) { farAt = ctx.time + FAR_EVERY * (0.7 + 0.6 * cellRand(++farCount, 9)); rocket(ctx, ctx.width * cellRand(farCount, 7), 0, yOf(ctx, ctx.top + 4 + 8 * cellRand(farCount, 8)), BRIGHT[farCount % 3], 12, 16, 0); }
    if (finaleAge < FINALE && finaleAge >= finaleAt) {
      finaleAt = finaleAge + 0.24;
      const k = ++seq, x = ctx.width * (0.06 + 0.88 * cellRand(k, 1));
      rocket(ctx, x, yOf(ctx, riverRow), yOf(ctx, ctx.top + 3 + 20 * cellRand(k, 2)), HUES[k & 3], 20, 44 + 26 * cellRand(k, 3), 0.35);
    }
    for (let i = shells.length - 1; i >= 0; i--) {
      const s = shells[i];
      if (clock < s.at) continue;
      shells.splice(i, 1);
      if (s.n > 12) { flashAge = 0; flashHue = s.hue; flashX = s.x; }
      for (let j = 0; j < s.n; j++) { const k = ++seq, a = (j / s.n) * 6.283 + cellRand(k, 1) * 0.3, v = s.speed * (0.55 + 0.45 * cellRand(k, 2)); ctx.emit({ x: s.x, y: s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8, hue: j % 5 === 4 ? GOLD : s.hue, life: 0, span: 1.1 + 0.5 * cellRand(k, 3), spark: true }); }
    }
  },

  particles: {
    max: MAX_CONFETTI,
    rate: 7,
    spawn(ctx) {
      const k = ++seq, first = spawned++ < MAX_CONFETTI;
      return { x: cellRand(k, 1) * ctx.width, y: first ? cellRand(k, 2) * ctx.height : -4, vy: 7 + 8 * cellRand(k, 3), ph: cellRand(k, 4) * 6.28, hue: HUES[k & 3], life: 0 };
    },
    step(p, dt, ctx) {
      p.life += dt;
      if (p.rocket) { p.y += p.vy * dt; return p.life < p.span; }
      if (p.spark) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 24 * dt; p.vx *= 1 - 0.8 * dt; return p.life < p.span; }
      p.x += Math.sin(p.y * 0.05 + p.ph) * 9 * dt; p.y += p.vy * dt;
      return p.y < yOf(ctx, groundRow + 5);
    },
    sprite(p, ctx) {
      if (p.rocket) return ['|', 0.8, 0.9, ctx.dark ? 0.5 : 0.3, p.hue];
      if (p.spark) return [p.life < p.span * 0.5 ? '*' : p.life < p.span * 0.8 ? '•' : '·', 0.85 * smooth(p.span, p.span * 0.5, p.life), 0.95, (ctx.dark ? 0.6 : 0.35) * (1 - p.life / p.span), p.hue];
      return [Math.sin(p.life * 1.4 + p.ph) > 0 ? '▒' : '-', p.rain ? 0.6 : 0.45, 0.9, ctx.dark ? 0.1 : 0, p.hue];
    },
  },
};
