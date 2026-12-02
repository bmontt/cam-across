// ── mood-music ── a concert-hall quarter and festival ground at night, seen from the side in six layers ──
// One place from the stars down to the front row. The sky holds stars, a large pale moon and thin banks of
// cloud, and the notes of the music rise through it as small coloured lights. A long skyline stands far
// back in fog with a few lit windows and antennas. In front of it, the quarter: tall flats with windows
// that light and go dark one by one, and concert halls with a colonnade, a dome and a marquee whose bulbs
// chase; searchlights from the domes sweep the sky. Nearer lies the festival ground: bandshells with an arch
// of stage lights, tents with pennants, and poles that carry strings of lamps. Then the crowd, a packed line
// of silhouettes with raised arms that sway, between light towers and speaker stacks that rise a third of
// the page. At the front, a barrier, cables and the heads and shoulders of the nearest people. Every layer
// drifts sideways at its own speed, the far ones slowest, and wraps. A typed letter sends a note up from the
// crowd and flashes the stage lights, a finished entry sends a chord of three lights up the page, Check and
// Reveal swing the searchlights wide, and a solve fires a burst of notes in all four accents over the whole
// sky, lights every window and swings the beams; the windows stay lit afterwards. Reduced motion shows the
// lit quarter without drift.
import { cellRand } from '../ascii.js';
import { smooth, plot, baseRow, unit, ridge, ground, skyline, scatter, stars, celestial, haze, erase, sprite, yOf } from './kit.js';

const PURPLE = 0.2, TAN = 0.5, ROSE = 0.7, BLUE = 0.9; // the accents of the day
const HUES = [PURPLE, TAN, ROSE, BLUE];
const FLASH_LIFE = 1.0, CHORD_LIFE = 1.4, SWING_LIFE = 2.2, BURST_LIFE = 3.0, RUN_LIFE = 40, EVENT_EVERY = 64; // seconds
const MAX_NOTES = 70;
const PERIOD = { skyline: 520, quarter: 480, stage: 440, crowd: 400, front: 360 }; // the least width of each strip in cells

let seq = 0, spawned = 0, flashAge = 9, chordAge = 9, swingAge = 9, burstAge = 9, runAge = 99, runAt = 22, runCount = 0, burstAt = 0;
let panes = [[], []], halls = [], shells = [], lamps = [], truss = [], crowdRow = 0, frontRow = 0, crowd = [], farWindows = [], quarterRow = 0;

function paintSky(strip, ctx) {
  const horizon = baseRow(ctx, 0.12);
  stars(strip, ctx, { r0: ctx.top, r1: horizon - 3, density: 0.034, seed: 5, ink: 0.45, hue: BLUE });
  haze(strip, ctx, { r0: ctx.top + 7, r1: ctx.top + 14, density: 0.3, seed: 8, ink: 0.35, hue: ROSE, run: [8, 24] });
  celestial(strip, ctx, { c: Math.round(ctx.cols * 0.6), r: ctx.top + 5, radius: Math.round(4 * unit(ctx)), hue: TAN, hot: ctx.dark ? 0.25 : 0.35, halo: 6 });
}

function paintFar(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.12);
  const hill = ridge(strip, ctx, { base: base + 2, height: 3, size: 30, seed: 11, ink: 0.4, hue: BLUE, tint: 0.6, solid: 0.15, fade: 30, texture: 0.4, glyphs: ':.·' });
  const far = skyline(strip, ctx, { base: hill, seed: 13, width: [5, 11], height: [Math.round(6 * u), Math.round(17 * u)], gap: [0, 2], roofs: ['flat', 'flat', 'stepped'], ink: 0.45, hue: BLUE, tint: 0.65, solid: 0.16, antenna: 0.4, window: { hue: TAN, lit: 0.22, hot: 0.12, pitch: 2 } });
  farWindows = far.windows;
}

// a concert hall: a body with a dome, a colonnade and a marquee whose bulbs are the cells it returns
function hall(strip, ctx, c, base, w, h) {
  const top = base - h, c1 = c + w - 1, mid = c + (w >> 1), dome = Math.round(w / 3);
  erase(strip, c - 1, top - dome - 3, c1 + 1, base);
  strip.fill(c, top, c1, base, 0.24, PURPLE);
  for (let r = top; r <= base; r++) { plot(strip, ctx, c, r, '|', 0.65, PURPLE, 0.85); plot(strip, ctx, c1, r, '|', 0.65, PURPLE, 0.85); }
  for (let q = c; q <= c1; q++) plot(strip, ctx, q, top, '_', 0.65, PURPLE, 0.85);
  for (let k = 0; k < dome; k++) {
    const half = Math.round((w / 2.6) * Math.sqrt(1 - ((k + 1) / (dome + 1)) ** 2)), r = top - 1 - k;
    strip.fill(mid - half, r, mid + half, r, 0.24, PURPLE);
    plot(strip, ctx, mid - half, r, '(', 0.6, PURPLE, 0.85); plot(strip, ctx, mid + half, r, ')', 0.6, PURPLE, 0.85);
  }
  for (let r = top - dome - 3; r < top - dome; r++) plot(strip, ctx, mid, r, r === top - dome - 3 ? '^' : '|', 0.7, TAN, 0.95, r === top - dome - 3 ? 0.3 : 0);
  for (let q = c + 2; q <= c1 - 2; q += 3) for (let r = top + 5; r < base; r++) plot(strip, ctx, q, r, '|', 0.45, PURPLE, 0.6);
  const bulbs = [];
  for (let q = c + 1; q <= c1 - 1; q++) { bulbs.push(q, top + 3); plot(strip, ctx, q, top + 3, '■', 0.7, TAN, 0.95, 0.2); }
  for (let q = c + 2; q <= c1 - 2; q += 3) plot(strip, ctx, q, top + 4, '▒', 0.6, ROSE, 0.85);
  return { c, mid, top: top - dome - 3, bulbs };
}

function paintQuarter(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.34);
  quarterRow = base;
  const crest = ground(strip, ctx, { row: base + 1, bumps: 1, size: 30, seed: 21, ink: 0.5, hue: PURPLE, tint: 0.6, solid: 0.2, fade: 34, texture: 0.5, floor: 0.4, glyphs: '.,·:' });
  const town = skyline(strip, ctx, { base: crest, seed: 23, width: [Math.round(10 * u), Math.round(18 * u)], height: [Math.round(10 * u), Math.round(26 * u)], gap: [1, 5], roofs: ['flat', 'stepped', 'pitched'], ink: 0.55, hue: PURPLE, tint: 0.75, solid: 0.22, antenna: 0.4, window: { hue: TAN, lit: 0.5, hot: ctx.dark ? 0.22 : 0.18, pitch: 2 } });
  panes[0] = town.windows;
  halls = [];
  const span = strip.period;
  for (let c = Math.round(span * 0.1); c < span - 50; c += Math.round(span * 0.4)) halls.push(hall(strip, ctx, c, base, Math.round(34 * u), Math.round(18 * u)));
}

// a bandshell: an arch of stage lights over a stage floor
function shell(strip, ctx, c, base, w, h) {
  const mid = c + (w >> 1), lights = [];
  erase(strip, c, base - h - 1, c + w, base + 1);
  for (let k = 0; k <= h; k++) {
    const half = Math.round((w / 2) * Math.sqrt(Math.max(0, 1 - (k / (h + 0.5)) ** 2))), r = base - k;
    strip.fill(mid - half, r, mid + half, r, 0.28, ROSE);
    plot(strip, ctx, mid - half, r, k === h ? '_' : '(', 0.7, ROSE, 0.9); plot(strip, ctx, mid + half, r, k === h ? '_' : ')', 0.7, ROSE, 0.9);
    if (k > 1 && k < h) { lights.push(mid - half + 1, r); lights.push(mid + half - 1, r); }
  }
  for (let q = mid - (w >> 1) + 2; q < mid + (w >> 1) - 1; q++) plot(strip, ctx, q, base, '=', 0.65, TAN, 0.85);
  for (let q = mid - 6; q <= mid + 6; q += 3) plot(strip, ctx, q, base - 3, q === mid ? 'o' : '|', 0.55, PURPLE, 0.75);
  for (let q = mid - 8; q <= mid + 8; q += 4) plot(strip, ctx, q, base - 1, '■', 0.6, BLUE, 0.85);
  return lights;
}

function paintStage(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.6);
  const crest = ground(strip, ctx, { row: base, bumps: 1.6, size: 24, seed: 31, ink: 0.55, hue: ROSE, tint: 0.6, solid: 0.22, fade: 34, texture: 0.55, floor: 0.45, glyphs: '.,·:o' });
  haze(strip, ctx, { r0: base - 5, r1: base + 1, density: 0.4, seed: 32, ink: 0.4, hue: BLUE });
  shells = [];
  const span = strip.period, sw = Math.round(46 * u);
  for (let c = Math.round(span * 0.04); c < span - sw - 10; c += Math.round(span * 0.5)) shells.push({ c, lights: shell(strip, ctx, c, crest[c + (sw >> 1)], sw, Math.round(22 * u)) });
  scatter(strip, 37, 18, 34, (c, n, rnd) => {
    if (shells.some((s) => Math.abs(s.c + sw / 2 - c) < sw * 0.7)) return;
    const w = Math.round((14 + Math.round(rnd * 8)) * u), b = crest[c], hue = HUES[n % 4], h = Math.round(w * 0.55);
    for (let k = 0; k < h; k++) {
      const half = Math.round((w / 2) * (1 - k / h)), r = b - 1 - k;
      strip.fill(c + (w >> 1) - half, r, c + (w >> 1) + half, r, 0.26, hue);
      plot(strip, ctx, c + (w >> 1) - half, r, '/', 0.7, hue, 0.9); plot(strip, ctx, c + (w >> 1) + half, r, '\\', 0.7, hue, 0.9);
      if (k % 2 === 0) for (let q = c + (w >> 1) - half + 1; q < c + (w >> 1) + half; q += 2) plot(strip, ctx, q, r, '░', 0.5, hue, 0.8);
    }
    plot(strip, ctx, c + (w >> 1), b - h - 1, '^', 0.75, hue, 0.95, 0.2); plot(strip, ctx, c + (w >> 1) + 1, b - h - 1, '>', 0.6, TAN, 0.9);
    for (let q = 0; q < w; q += 3) plot(strip, ctx, c + q, b, '|', 0.65, hue, 0.85);
  });
  scatter(strip, 77, 9, 20, (c, n, rnd) => {
    const w = 6 + Math.round(3 * rnd), r = crest[c] + 5 + Math.round(15 * u * cellRand(n, 78)), hue = HUES[n % 4];
    sprite(strip, ctx, c, r - 3, [`${'▒'.repeat(w)}`, `/${' '.repeat(w - 2)}\\`], { ink: 0.6, hue, tint: 0.85, solid: 0.26 });
    for (let q = 1; q < w - 1; q += 2) plot(strip, ctx, c + q, r - 1, '■', 0.6, HUES[(n + q) % 4], 0.9, 0.1);
    plot(strip, ctx, c, r, '|', 0.6, PURPLE, 0.8); plot(strip, ctx, c + w - 1, r, '|', 0.6, PURPLE, 0.8);
  });
  lamps = [];
  const pole = Math.round(22 * u);
  for (let c = 6; c < span - 6; c += 26) {
    const b = crest[c];
    lamps.push({ c, r: b - pole });
    for (let r = b - pole + 1; r < b; r++) plot(strip, ctx, c, r, '|', 0.65, PURPLE, 0.8);
    plot(strip, ctx, c, b - pole, '●', 0.85, TAN, 1, 0.25);
    for (let q = 1; q < 26; q++) { const sag = Math.round(3 * Math.sin((Math.PI * q) / 26)); plot(strip, ctx, c + q, b - pole + sag, q % 3 === 0 ? '●' : '·', q % 3 === 0 ? 0.75 : 0.45, HUES[(q / 3 + c) & 3], q % 3 === 0 ? 0.95 : 0.55, q % 3 === 0 ? 0.15 : 0); }
  }
}

function paintCrowd(strip, ctx) {
  const u = unit(ctx);
  crowdRow = baseRow(ctx, 0.82);
  const crest = ground(strip, ctx, { row: crowdRow, bumps: 1.2, size: 20, seed: 41, ink: 0.55, hue: PURPLE, tint: 0.55, solid: 0.26, fade: 24, texture: 0.6, floor: 0.5, glyphs: '.,·:' });
  crowd = [];
  for (let c = 1; c < strip.period - 4; c += 3 + Math.round(2 * cellRand(c, 53))) {
    const arms = cellRand(c, 55) < 0.55, b = crest[c], tall = 6 + Math.round(2 * cellRand(c, 56));
    crowd.push(c, b, arms ? 1 : 0);
    plot(strip, ctx, c + 1, b - tall, '●', 0.75, HUES[c % 4], 0.9);
    for (let r = b - tall + 1; r <= b; r++) plot(strip, ctx, c + 1, r, r === b - tall + 1 && arms ? '|' : '█', 0.65, PURPLE, 0.75);
    strip.fill(c, b - tall + 2, c + 2, b, 0.3, PURPLE);
    plot(strip, ctx, c, b - tall + 2, '\\', 0.6, PURPLE, 0.7); plot(strip, ctx, c + 2, b - tall + 2, '/', 0.6, PURPLE, 0.7);
  }
  truss = [];
  const tower = Math.round(38 * u);
  scatter(strip, 47, 60, 110, (c) => {
    const b = crest[c], wide = 5;
    erase(strip, c - 1, b - tower - 3, c + wide + 1, b);
    for (let r = 0; r < tower; r++) { plot(strip, ctx, c, b - r, '|', 0.7, TAN, 0.9); plot(strip, ctx, c + wide, b - r, '|', 0.7, TAN, 0.9); if (r % 3 === 1) for (let q = 1; q < wide; q++) plot(strip, ctx, c + q, b - r, q % 2 ? '/' : '\\', 0.5, TAN, 0.8); }
    for (let q = -3; q <= wide + 3; q++) { plot(strip, ctx, c + q, b - tower, '=', 0.7, TAN, 0.9); if (q % 2 === 0) truss.push(c + q, b - tower - 1); }
    sprite(strip, ctx, c + wide + 4, b - 6, ['████', '█o█', '████', '█o█', '████'], { ink: 0.65, hue: ROSE, tint: 0.8, solid: 0.3 });
  });
}

function paintFront(strip, ctx) {
  const u = unit(ctx);
  frontRow = ctx.ground;
  ground(strip, ctx, { row: frontRow, bumps: 1, size: 20, seed: 61, ink: 0.6, hue: ROSE, tint: 0.6, solid: 0.3, fade: 12, texture: 0.8, floor: 0.6, glyphs: '.,·:=' });
  for (let c = 0; c < strip.period; c++) plot(strip, ctx, c, frontRow - 3, c % 8 === 0 ? '+' : '=', 0.7, TAN, 0.85);
  for (let c = 0; c < strip.period; c += 8) for (let r = frontRow - 2; r < frontRow; r++) plot(strip, ctx, c, r, '|', 0.65, TAN, 0.8);
  scatter(strip, 67, 10, 24, (c, n, rnd) => {
    const w = Math.round((4 + 3 * rnd) * Math.max(0.9, u)), hue = HUES[(n + 1) % 4], b = frontRow + 3 + Math.round(2 * cellRand(n, 68));
    sprite(strip, ctx, c + (w >> 1) - 1, b - 8, ['▒▒▒', '▒▒▒▒▒', '▒▒▒'], { ink: 0.6, hue, tint: 0.85, solid: 0.26 });
    sprite(strip, ctx, c, b - 5, [`/${'▒'.repeat(w)}\\`, `${'▒'.repeat(w + 2)}`, `${'▒'.repeat(w + 2)}`, `${'▒'.repeat(w + 2)}`, `${'▒'.repeat(w + 2)}`], { ink: 0.5, hue: PURPLE, tint: 0.7, solid: 0.26 });
    if (n % 3 === 0) { plot(strip, ctx, c + w + 2, b - 9, '|', 0.7, hue, 0.95, 0.3); plot(strip, ctx, c + w + 2, b - 8, '|', 0.7, hue, 0.95); }
  });
}

function liveFar(live, ctx) {
  for (let k = 0; k < farWindows.length; k += 2) {
    const c = farWindows[k], r = farWindows[k + 1];
    if (Math.sin(ctx.time * 0.03 + cellRand(c * 31 + r, 71) * 6.28) < -0.2) plot(live, ctx, c, r, '·', 0.3, BLUE, 0.4);
  }
}

// the windows of the quarter go on and off over a few minutes; a solve lights them all
function liveQuarter(live, ctx) {
  const t = ctx.time, swing = swingAge < SWING_LIFE ? Math.sin(Math.PI * swingAge / SWING_LIFE) : 0, burst = burstAge < BURST_LIFE ? 1 : 0;
  const list = panes[0];
  for (let k = 0; k < list.length; k += 2) {
    const c = list[k], r = list[k + 1];
    if (ctx.solved < 0.5 && Math.sin(t * 0.05 + cellRand(c * 97 + r, 61) * 6.28) < -0.1) plot(live, ctx, c, r, '·', 0.4, PURPLE, 0.4);
  }
  halls.forEach((h, n) => {
    for (let k = 0; k < h.bulbs.length; k += 2) {
      const on = ctx.still || (Math.floor(t * 3) + k / 2 + n) % 3 !== 0;
      plot(live, ctx, h.bulbs[k], h.bulbs[k + 1], on ? '■' : '·', on ? 0.7 : 0.4, HUES[((k >> 1) + n) & 3], on ? 0.95 : 0.4, on ? (ctx.dark ? 0.25 : 0.2) + 0.3 * swing : 0);
    }
    // two searchlights from the dome, swinging against each other
    for (let s = -1; s <= 1; s += 2) {
      const a = s * (0.5 + 0.28 * Math.sin(t * 0.22 + n * 2 + s) + 0.3 * swing + 0.2 * burst), len = 34 + 8 * swing;
      for (let q = 3; q < len; q++) {
        const r = Math.round(h.top - q * Math.cos(a)), c = Math.round(h.mid + q * Math.sin(a) * 1.6);
        if (r < ctx.top) break;
        plot(live, ctx, c, r, q % 3 ? '·' : '+', (0.5 - q * 0.011) * (0.7 + 0.5 * swing), s < 0 ? TAN : ROSE, 0.8 - q * 0.015, q % 6 === 0 ? 0.25 : 0);
      }
    }
  });
}

function liveStage(live, ctx) {
  const t = ctx.time, flash = flashAge < FLASH_LIFE ? 1 - flashAge / FLASH_LIFE : 0;
  shells.forEach((s, n) => {
    for (let k = 0; k < s.lights.length; k += 2) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 1.2 + k + n * 3), hue = HUES[((k >> 1) + n + Math.floor(t / 4)) & 3];
      plot(live, ctx, s.lights[k], s.lights[k + 1], '●', 0.8, hue, 0.95, (ctx.dark ? 0.15 : 0.1) * pulse + 0.2 + 0.5 * flash + 0.3 * ctx.solved);
    }
  });
  for (const l of lamps) plot(live, ctx, l.c, l.r, '●', 0.85, TAN, 1, (ctx.dark ? 0.3 : 0.25) * (0.7 + 0.3 * Math.sin(t * 0.8 + l.c)) + 0.3 * ctx.solved);
}

function liveCrowd(live, ctx) {
  const t = ctx.time, flash = flashAge < FLASH_LIFE ? 1 - flashAge / FLASH_LIFE : 0;
  for (let k = 0; k < truss.length; k += 2) plot(live, ctx, truss[k], truss[k + 1], '●', 0.8, HUES[(k >> 1) & 3], 0.95, (ctx.dark ? 0.2 : 0.12) * (0.6 + 0.4 * Math.sin(t * 1.5 + k)) + 0.4 * flash + 0.3 * ctx.solved);
  if (ctx.still) return;
  for (let k = 0; k < crowd.length; k += 3) {
    if (!crowd[k + 2]) continue;
    const c = crowd[k], b = crowd[k + 1], up = Math.sin(t * 2.2 + c * 0.7) > 0;
    plot(live, ctx, c, b - 4, up ? '\\' : '/', 0.6, PURPLE, 0.7); plot(live, ctx, c + 2, b - 4, up ? '/' : '\\', 0.6, PURPLE, 0.7);
  }
}

function liveFront(live, ctx) {
  if (ctx.still) return;
  const t = ctx.time;
  for (let c = 4; c < live.period; c += 17) plot(live, ctx, c, frontRow - 4 - Math.round(Math.sin(t * 2 + c)), '●', 0.6, HUES[c & 3], 0.9, ctx.dark ? 0.2 : 0.1);
}

// a run of notes across the sky on a slant
function liveSky(live, ctx) {
  if (ctx.still || runAge >= RUN_LIFE) return;
  const u = runAge / RUN_LIFE, env = smooth(0, 0.06, u) * smooth(1, 0.94, u);
  for (let k = 0; k < 12; k++) {
    const c = Math.floor(u * live.period) - k * 3, r = ctx.top + 4 + Math.round(k * 0.35 + 2 * Math.sin(k * 0.8));
    plot(live, ctx, c, r, '●', 0.6 * env, HUES[k & 3], 0.95 * env, 0.3 * env);
    plot(live, ctx, c + 1, r - 1, '|', 0.5 * env, HUES[k & 3], 0.8 * env);
  }
}

// the note for the typed letter: a few lights from the crowd up the page
function lights(ctx, x, y, n, vy) {
  for (let i = 0; i < n; i++) { const k = ++seq; ctx.emit({ x: x + (cellRand(k, 1) - 0.5) * ctx.cell * 3, y, vy: -(vy + cellRand(k, 2) * 20), ph: cellRand(k, 3) * 6.28, hue: HUES[k & 3], life: 0, note: true }); }
}

/**
 * The scene of Music.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'mood-music',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'skyline', depth: 0.12, period: PERIOD.skyline, paint: paintFar, live: liveFar },
    { id: 'quarter', depth: 0.34, period: PERIOD.quarter, paint: paintQuarter, live: liveQuarter },
    { id: 'stage', depth: 0.6, period: PERIOD.stage, paint: paintStage, live: liveStage },
    { id: 'crowd', depth: 0.82, period: PERIOD.crowd, paint: paintCrowd, live: liveCrowd },
    { id: 'front', depth: 1, period: PERIOD.front, paint: paintFront, live: liveFront },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') { flashAge = 0; lights(ctx, Number.isFinite(d.x) ? d.x : ctx.width / 2, yOf(ctx, crowdRow - 4), 3, 50); }
    else if (kind === 'word') { chordAge = 0; for (const f of [0.3, 0.5, 0.7]) lights(ctx, ctx.width * f, yOf(ctx, crowdRow - 4), 4, 60); }
    else if (kind === 'check' || kind === 'reveal') swingAge = 0;
    else if (kind === 'solve') { burstAge = 0; burstAt = 0; swingAge = 0; }
  },

  busy: () => flashAge < FLASH_LIFE || chordAge < CHORD_LIFE || swingAge < SWING_LIFE || burstAge < BURST_LIFE || runAge < RUN_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time;
    flashAge += dt; chordAge += dt; swingAge += dt; burstAge += dt; runAge += dt;
    if (!ctx.still && runAge > RUN_LIFE && t >= runAt) { runAge = 0; runCount++; runAt = t + EVENT_EVERY * (0.7 + 0.6 * cellRand(runCount, 9)); }
    if (burstAge < BURST_LIFE && burstAge >= burstAt) {
      burstAt = burstAge + 0.22;
      const k = ++seq, x = ctx.width * (0.1 + 0.8 * cellRand(k, 1)), y = yOf(ctx, ctx.top + 4 + Math.round(8 * cellRand(k, 2)));
      for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283, v = 30 + 20 * cellRand(k + i, 3); ctx.emit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, hue: HUES[(i + k) & 3], life: 0, spark: true }); }
    }
  },

  particles: {
    max: MAX_NOTES,
    rate: 3,
    spawn(ctx) {
      const n = ++spawned, first = spawned <= MAX_NOTES;
      return { x: cellRand(n, 1) * ctx.width, y: first ? cellRand(n, 2) * ctx.height : yOf(ctx, crowdRow - 4), vy: -(7 + cellRand(n, 3) * 7), ph: cellRand(n, 4) * 6.28, hue: HUES[n & 3], life: 0, note: true };
    },
    step(p, dt) {
      p.life += dt;
      if (p.spark) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 22 * dt; return p.life < 1.6; }
      p.x += Math.sin(p.y * 0.04 + p.ph) * 6 * dt; p.y += p.vy * dt;
      return p.y > -8 && p.life < 30;
    },
    sprite(p, ctx) {
      if (p.spark) return [p.life < 0.9 ? '●' : '·', 0.7 * (1 - p.life / 1.6), 0.9, ctx.dark ? 0.5 : 0.3, p.hue];
      return [p.life % 2 < 1 ? '●' : 'o', 0.45, 0.8, ctx.dark ? 0.12 : 0, p.hue];
    },
  },
};
