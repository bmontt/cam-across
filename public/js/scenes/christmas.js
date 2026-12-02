// ── christmas ── a snowy valley at night, seen from the side in six layers of depth ─────────────
// One valley, from the stars down to the lane. The sky holds stars, a thin haze at the horizon and a large
// ochre moon that hardly moves. Behind everything stands a pale blue range of mountains with snow on the
// peaks, and in front of it a dense ridge of small firs. A village sits on a snow slope in front of the
// forest: houses with pitched roofs, chimneys and lit windows, a church with a spire, firs between them.
// Nearer, tall firs strung with lights in the four accents stand on a deep snow slope, with a cabin
// between them. Along the bottom runs the lane: a snowbank, a picket fence, tall lamp posts whose lamps
// glow, and a walker with a lantern. Every layer is a solid body down to where the next one covers it,
// with banks of mist between them, and drifts sideways at its own speed, the far ones slowest, wrapping.
// Snow falls over the whole page in two depths. Now and then a sleigh crosses the sky or a shooting star
// crosses the page. A typed letter shakes the snow off the nearest tall fir, a finished entry sends a gust
// through the snowfall, and a solve lights every window, flares the lamps and throws a shooting star and a
// gust of snow; the windows stay lit afterwards. Reduced motion shows the lit valley without drift.
import { cellRand } from '../ascii.js';
import { smooth, plot, yOf, baseRow, unit, ridge, ground, skyline, treeline, stars, celestial, haze, sprite, scatter } from './kit.js';

const GUST_LIFE = 1.4, SHAKE_LIFE = 1.2, SOLVE_LIFE = 3.2, STAR_LIFE = 1.8, SLEIGH_LIFE = 56, EVENT_EVERY = 70; // seconds
const MAX_FLAKES = 190;
const GREEN = 0.2, ROSE = 0.5, OCHRE = 0.7, BLUE = 0.9; // the accents of the day
const WALK = 1.1; // cells a second
const PERIOD = { mountains: 560, forest: 480, village: 440, firs: 400, lane: 360 }; // the width of each strip in cells (a multiple of 4): wide enough that nothing repeats on a screen
const CHURCH = [
  '       +       ',
  '       |       ',
  '       ^       ',
  '      /|\\      ',
  '     / | \\     ',
  '    /  |  \\    ',
  '    |  o  |    ',
  '    |     |    ',
  '    | ■ ■ |    ',
  '    |     |    ',
  '  __|_____|__  ',
  '  |         |  ',
  '  |  ■ ■ ■  |  ',
  '  |         |  ',
  '  |_________|  ',
];

let seq = 0, spawned = 0, wind = 0, gustAge = 9, gustDir = 1, shakeAge = 9, solveAge = 9, eventAge = 99, eventAt = 25, eventCount = 0;
let firs = [], lamps = [], panes = [], nearStrip = null, groundRow = 0, lampHeight = 0;

// the sky: a haze of dots that thickens toward the horizon, stars, and the moon
function paintSky(strip, ctx) {
  const horizon = baseRow(ctx, 0.12) + 4, u = unit(ctx);
  for (let r = ctx.top; r < horizon; r++) {
    const e = (r - ctx.top) / (horizon - ctx.top);
    for (let c = 0; c < strip.period; c++) if (cellRand(r * strip.period + c, 3) < 0.05 + 0.3 * e * e) { const i = r * strip.period + c; strip.amp[i] = 0.06 + 0.1 * e; strip.hue[i] = BLUE; strip.tint[i] = 0.5; }
  }
  stars(strip, ctx, { r0: ctx.top, r1: horizon - 4, density: 0.034, seed: 5, ink: 0.45, hue: GREEN });
  haze(strip, ctx, { r0: ctx.top + 8, r1: ctx.top + 16, density: 0.35, seed: 9, ink: 0.35, hue: ROSE, run: [8, 26] });
  celestial(strip, ctx, { c: Math.round(ctx.cols * 0.8), r: ctx.top + 5, radius: Math.round(4.5 * u), hue: OCHRE, hot: ctx.dark ? 0.3 : 0.4, halo: 6 });
}

function paintMountains(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.12);
  const crest = ridge(strip, ctx, { base, height: 34 * u, size: 30, seed: 11, ink: 0.4, hue: BLUE, tint: 0.7, solid: 0.14, fade: 34, texture: 0.4, glyphs: ':.·' });
  for (let c = 0; c < strip.period; c++) {
    if (crest[c] > base - 22 * u) continue;
    for (let k = 1; k <= 2; k++) plot(strip, ctx, c, crest[c] + k, k === 1 ? '∘' : '·', 0.5, OCHRE, 0.5);
  }
}

function paintForest(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.3);
  const crest = ridge(strip, ctx, { base, height: 12 * u, size: 30, seed: 21, ink: 0.4, hue: BLUE, tint: 0.6, solid: 0.15, fade: 26, texture: 0.3, glyphs: '.·:' });
  treeline(strip, ctx, { base: crest, seed: 23, spacing: [2, 4], height: [Math.round(6 * u), Math.round(11 * u)], ink: 0.45, hue: GREEN, tint: 0.7, solid: 0.16, snow: true });
}

function paintVillage(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.5);
  const crest = ground(strip, ctx, { row: base, bumps: 7 * u, size: 44, seed: 31, ink: 0.45, hue: BLUE, tint: 0.6, solid: 0.17, fade: 30, texture: 0.4, glyphs: '.,·' });
  haze(strip, ctx, { r0: base - 5, r1: base + 2, density: 0.5, seed: 37, ink: 0.4, hue: BLUE });
  treeline(strip, ctx, { base: crest, seed: 33, spacing: [10, 24], height: [Math.round(9 * u), Math.round(15 * u)], ink: 0.5, hue: GREEN, tint: 0.8, solid: 0.17, snow: true });
  const town = skyline(strip, ctx, {
    base: crest, seed: 35, width: [Math.round(11 * u), Math.round(17 * u)], height: [Math.round(6 * u), Math.round(10 * u)], gap: [6, 22], roofs: ['pitched', 'pitched', 'pitched', 'spire'], ink: 0.6, hue: ROSE, tint: 0.85, solid: 0.2,
    window: { hue: OCHRE, lit: 0.5, hot: ctx.dark ? 0.25 : 0.2, pitch: 3 },
  });
  panes = town.windows;
  const at = Math.round(strip.period * 0.37), low = Math.max(crest[at - 6], crest[at], crest[at + 6]);
  sprite(strip, ctx, at - 7, low - CHURCH.length + 1, CHURCH, { ink: 0.6, hue: ROSE, tint: 0.8, solid: 0.24 });
  for (const [dc, dr] of [[6, 8], [8, 8], [5, 12], [7, 12], [9, 12]]) plot(strip, ctx, at - 7 + dc, low - CHURCH.length + 1 + dr, '■', 0.8, OCHRE, 0.95, 0.3);
}

function paintNear(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.8);
  const crest = ridge(strip, ctx, { base, height: 8 * u, size: 36, seed: 41, ink: 0.5, hue: BLUE, tint: 0.5, solid: 0.2, fade: 34, texture: 0.55, floor: 0.45, glyphs: '.,·:' });
  haze(strip, ctx, { r0: base - 6, r1: base + 1, density: 0.45, seed: 47, ink: 0.45, hue: BLUE });
  skyline(strip, ctx, {
    base: crest, seed: 45, width: [Math.round(18 * u), Math.round(24 * u)], height: [Math.round(9 * u), Math.round(13 * u)], gap: [60, 110], roofs: ['pitched'], ink: 0.65, hue: ROSE, tint: 0.9, solid: 0.24,
    window: { hue: OCHRE, lit: 0.7, hot: ctx.dark ? 0.3 : 0.22, pitch: 3 },
  });
  firs = treeline(strip, ctx, { base: crest, seed: 43, spacing: [14, 30], height: [Math.round(22 * u), Math.round(38 * u)], ink: 0.55, hue: GREEN, tint: 0.85, solid: 0.24, snow: true });
  nearStrip = strip;
  scatter(strip, 57, 4, 10, (c, n, rnd) => {
    const r = Math.min(ctx.ground - 4, crest[c] + 5 + Math.round(24 * u * rnd));
    if (r < crest[c] + 4) return;
    const h = 2 + (n % 3);
    strip.fill(c - 1, r - h, c + 1, r, 0.24, BLUE);
    for (let k = 0; k < h; k++) plot(strip, ctx, c, r - k, k === h - 1 ? '^' : '|', 0.55, GREEN, 0.8);
    plot(strip, ctx, c - 1, r, '/', 0.5, GREEN, 0.7); plot(strip, ctx, c + 1, r, '\\', 0.5, GREEN, 0.7);
  });
  firs.forEach((t, n) => {
    for (let k = 3; k < t.h - 2; k++) {
      const r = t.base - t.h + k, half = Math.round(((k + 1) / t.h) * t.h * 0.36);
      for (let c = t.c - half + 1; c < t.c + half; c++) if (cellRand(c * 31 + r, 47) < 0.05) plot(strip, ctx, c, r, '●', 0.7, ctx.hues[(c + r + n) % 4], 0.9, (ctx.dark ? 0.12 : 0.06) + 0.4 * ctx.solved);
    }
  });
}

function paintLane(strip, ctx) {
  const u = unit(ctx);
  groundRow = ctx.ground; lampHeight = Math.round(34 * u);
  const crest = ground(strip, ctx, { row: groundRow, bumps: 3.4, size: 14, seed: 51, ink: 0.6, hue: BLUE, tint: 0.6, solid: 0.28, fade: 14, texture: 0.85, floor: 0.6, glyphs: '.,·:~' });
  treeline(strip, ctx, { base: groundRow + 3, seed: 55, spacing: [80, 150], height: [Math.round(44 * u), Math.round(62 * u)], ink: 0.6, hue: GREEN, tint: 0.9, solid: 0.3, snow: true });
  for (let c = 0; c < strip.period; c += 4) {
    for (const dr of [1, 2, 3]) plot(strip, ctx, c, crest[c] - dr, dr === 3 ? '^' : '|', 0.62, ROSE, 0.8);
    for (const dc of [1, 2, 3]) plot(strip, ctx, c + dc, crest[c] - 2, '=', 0.5, ROSE, 0.7);
  }
  lamps = [];
  for (let c = 9; c < strip.period - 20; c += 44 + Math.round(30 * cellRand(c, 53))) {
    lamps.push(c);
    for (let r = groundRow - lampHeight; r < groundRow; r++) plot(strip, ctx, c, r, '|', 0.75, ROSE, 0.9);
    for (const dc of [-1, 1]) plot(strip, ctx, c + dc, groundRow - lampHeight + 1, '_', 0.7, ROSE, 0.9);
    plot(strip, ctx, c, groundRow - lampHeight - 1, '●', 0.8, OCHRE, 1, ctx.dark ? 0.3 : 0.25);
  }
}

// the lit windows breathe in and out one by one over minutes; a solve lights them all
function paneOn(c, r, t, solved) {
  return solved > 0.5 || Math.sin(t * 0.04 + cellRand(c * 97 + r, 61) * 6.28) > -0.15;
}

function liveVillage(live, ctx) {
  for (let k = 0; k < panes.length; k += 2) {
    const c = panes[k], r = panes[k + 1];
    if (!paneOn(c, r, ctx.time, ctx.solved)) plot(live, ctx, c, r, '·', 0.4, ROSE, 0.4);
  }
}

function liveLane(live, ctx) {
  const flare = solveAge < SOLVE_LIFE ? Math.sin(Math.PI * solveAge / SOLVE_LIFE) : 0, t = ctx.time;
  for (const c of lamps) {
    const glow = 0.5 + 0.2 * Math.sin(t * 0.7 + c) + 0.6 * flare + 0.3 * ctx.solved;
    plot(live, ctx, c, groundRow - lampHeight - 1, '●', 0.85, OCHRE, 1, (ctx.dark ? 0.3 : 0.25) * glow + 0.5 * flare);
    for (const [dc, dr] of [[-1, 0], [1, 0], [0, -1]]) plot(live, ctx, c + dc, groundRow - lampHeight - 1 + dr, '·', 0.3 * glow, OCHRE, 0.8 * glow);
  }
  if (ctx.still) return;
  const c = Math.floor(t * WALK) % live.period, step = Math.floor(t * 1.6) % 2;
  const body = [' ●', '/|\\', step ? '/ \\' : ' | '];
  body.forEach((line, k) => { for (let j = 0; j < line.length; j++) if (line[j] !== ' ') plot(live, ctx, c + j, groundRow - 4 + k, line[j], 0.8, ROSE, 0.9, line[j] === '●' ? 0.5 : 0); });
}

function liveSky(live, ctx) {
  if (ctx.still || eventAge > SLEIGH_LIFE || eventCount % 2 !== 1) return;
  const u = eventAge / SLEIGH_LIFE, env = smooth(0, 0.08, u) * smooth(1, 0.92, u), c = Math.floor(u * live.period), r = ctx.top + 4 + Math.round(1.5 * Math.sin(u * 9));
  plot(live, ctx, c, r, '*', 0.6 * env, OCHRE, 0.95 * env, 0.7 * env);
  for (let k = 1; k <= 8; k++) plot(live, ctx, c - k, r + (k > 2 ? k % 2 : 0), k < 3 ? '=' : k < 5 ? '∘' : '·', 0.5 * env * (1 - k / 10), k < 3 ? ROSE : OCHRE, 0.9 * env);
}

// the shooting star over the whole page
function streak(layer, ctx) {
  if (eventAge >= STAR_LIFE || eventCount % 2 !== 0) return;
  const u = eventAge / STAR_LIFE, env = smooth(0, 0.1, u) * smooth(1, 0.8, u), end = ctx.page.r1 * 0.75, cols = ctx.cols;
  const hc = Math.round(cols * (0.95 - 0.85 * u)), hr = Math.round(ctx.top + 1 + (end - ctx.top) * u);
  plot(layer, ctx, hc, hr, '*', 0.6 * env, ROSE, 0.9 * env, 0.9 * env);
  for (let k = 1; k <= 9; k++) plot(layer, ctx, hc + Math.round(k * 1.1), hr - Math.round(k * 0.55), k < 4 ? '-' : '·', (0.6 - 0.05 * k) * env, OCHRE, 0.8 * env, (0.5 - 0.05 * k) * env);
}

// begin a gust of wind through the snowfall and add a handful of flakes to it
function gust(ctx, dir, flakes) {
  gustAge = 0; gustDir = dir;
  for (let i = 0; i < flakes; i++) {
    const k = ++seq;
    ctx.emit({ x: cellRand(k, 1) * ctx.width, y: cellRand(k, 2) * ctx.height * 0.7, vy: 16 + cellRand(k, 3) * 10, ph: cellRand(k, 4) * 6.28, near: true });
  }
}

/**
 * The scene of Christmas.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'christmas',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'mountains', depth: 0.12, period: PERIOD.mountains, paint: paintMountains },
    { id: 'forest', depth: 0.3, period: PERIOD.forest, paint: paintForest },
    { id: 'village', depth: 0.5, period: PERIOD.village, paint: paintVillage, live: liveVillage },
    { id: 'firs', depth: 0.8, period: PERIOD.firs, paint: paintNear },
    { id: 'lane', depth: 1, period: PERIOD.lane, paint: paintLane, live: liveLane },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') {
      let best = null;
      for (const t of firs) if (!best || Math.abs(nearStrip.x(t.c) - d.x) < Math.abs(nearStrip.x(best.c) - d.x)) best = t;
      if (!best) return;
      shakeAge = 0;
      for (let i = 0; i < 7; i++) {
        const k = ++seq;
        ctx.emit({ x: nearStrip.x(best.c) + (cellRand(k, 1) - 0.5) * ctx.cell * best.h * 0.5, y: yOf(ctx, best.base - best.h * (0.2 + 0.6 * cellRand(k, 2))), vx: (cellRand(k, 3) - 0.5) * 22, vy: 12 + cellRand(k, 4) * 16, kind: 'clump' });
      }
    } else if (kind === 'word') gust(ctx, d.dir === 'D' ? -1 : 1, 24);
    else if (kind === 'solve') { solveAge = 0; eventCount = 0; eventAge = 0; gust(ctx, 1, 90); }
  },

  busy: () => gustAge < GUST_LIFE || shakeAge < SHAKE_LIFE || solveAge < SOLVE_LIFE || eventAge < (eventCount % 2 ? SLEIGH_LIFE : STAR_LIFE),

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time;
    gustAge += dt; shakeAge += dt; solveAge += dt; eventAge += dt;
    wind = gustAge < GUST_LIFE ? gustDir * 46 * Math.sin(Math.PI * gustAge / GUST_LIFE) : 0;
    if (!ctx.still && eventAge > (eventCount % 2 ? SLEIGH_LIFE : STAR_LIFE) && t >= eventAt) { eventCount++; eventAge = 0; eventAt = t + EVENT_EVERY * (0.7 + 0.6 * cellRand(eventCount, 9)); }
    streak(layer, ctx);
  },

  particles: {
    max: MAX_FLAKES,
    rate: 14,
    spawn(ctx) {
      const k = ++seq, near = cellRand(k, 5) < 0.3, first = spawned++ < MAX_FLAKES;
      return { x: cellRand(k, 1) * ctx.width, y: first ? cellRand(k, 8) * ctx.height : -4, vy: near ? 18 + cellRand(k, 2) * 10 : 8 + cellRand(k, 2) * 5, ph: cellRand(k, 3) * 6.28, near, rest: cellRand(k, 9) * 8 };
    },
    step(p, dt, ctx) {
      if (p.kind === 'clump') p.x += (p.vx + wind * 0.3) * dt;
      else p.x += (Math.sin(p.y * 0.05 + p.ph) * (p.near ? 7 : 3) + wind * (p.near ? 1 : 0.45)) * dt;
      p.y += p.vy * dt;
      return p.y < yOf(ctx, groundRow + 2 + (p.rest ?? 3));
    },
    sprite(p, ctx) {
      if (p.kind === 'clump') return ['°', 0.55, 0, ctx.dark ? 0.3 : 0];
      return p.near ? ['*', 0.55, 0, ctx.dark ? 0.2 : 0] : ['·', 0.4];
    },
  },
};
