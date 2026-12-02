// ── valentines-day ── a canal town on the evening of the fair, seen from the side in six layers of depth ──
// One town at dusk, from the first stars down to the rose hedge at the viewer's feet. The sky holds stars, a
// gold moon, banks of rose cloud and a heart-shaped airship that drifts across it. Far back a hill town
// stands on its ridge: small houses, a domed church, terraces with cypresses. In front of it lies the
// fairground: a great wheel whose cabins turn, a carousel whose horses rise and fall, a striped slide
// tower, tents with pennants, and below them a row of flower stalls under strings of lamps where couples
// stroll. Nearer runs the promenade on its stone quay, with blossoming trees, benches, a pavilion and lamps
// whose light lies on the canal below; gondolas with a lantern at the prow glide along the water. Then the
// park: topiary trees clipped into hearts, every one of its own size, a gazebo, a fountain, beds of roses.
// Along the bottom runs the hedge: roses on long stems, a fence of lace scallops, a trellis arch, and tall
// lamp posts that each carry a glowing heart. Every layer is a body down to where the next one covers it
// and drifts sideways at its own speed, the far ones slowest, wrapping. Petals fall over the page and
// balloons shaped like hearts rise through it; now and then an arrow crosses the sky. A typed letter lets a
// small heart go from the park under its column, a finished entry a large one, Check and Reveal make every
// lamp of the fair glint, and a solve lets a whole flight of hearts in every accent rise over the page in a
// burst of petals and lights every window; more hearts drift afterwards. Reduced motion shows the lit town.
import { cellRand } from '../ascii.js';
import { smooth, plot, picture, yOf, colAt, baseRow, unit, ridge, ground, skyline, treeline, stars, celestial, haze, sprite, scatter, erase } from './kit.js';

const ROSE = 0.2, TERRA = 0.5, MAGENTA = 0.7, GOLD = 0.9; // the accents of the day
const HUES = [ROSE, TERRA, MAGENTA, GOLD];
const GLINT_LIFE = 1.2, SOLVE_LIFE = 3, ARROW_LIFE = 7, EVENT_EVERY = 58; // seconds
const MAX_PETALS = 90, RESTING = 6, SOLVED_EXTRA = 6, POOL = 44;
const PERIOD = { town: 520, fair: 480, quay: 440, park: 400, hedge: 360 }; // the least width of each strip in cells
const SMALL = ['● ●', '●●●', ' ● '];
const MID = ['●● ●●', '●●●●●', ' ●●● ', '  ●  '];
const BIG = [' ●● ●● ', '●●●●●●●', '●●●●●●●', ' ●●●●● ', '  ●●●  ', '   ●   '];
const SIZES = [SMALL, MID, BIG];
const BENCH = [' oo  ', '/||\\ ', '=====', '|   |'];

let seq = 0, spawned = 0, petals = 0, glintAge = 9, solveAge = 9, arrowAge = 99, arrowAt = 20, arrowCount = 0;
let parkRow = 0, groundRow = 0, waterRow = 0, waterFoot = 0;
let wheels = [], horses = [], bulbs = [], farPanes = [], quayLamps = [], boats = [], lanterns = [], strollRow = 0;
const hearts = Array.from({ length: POOL }, () => ({ live: false, x: 0, y: 0, vy: 0, size: 0, hue: ROSE, ph: 0 }));

// a page without margins (a phone): only the band and a strip above the dock show
const narrow = (ctx) => Math.max(ctx.margins.left.c1 - ctx.margins.left.c0, ctx.margins.right.c1 - ctx.margins.right.c0) < 5;

// whether a point lies inside a heart: x and y from -1 to 1, y up
const inHeart = (x, y) => { const X = x * 1.15, Y = y * 1.1 + 0.1, a = X * X + Y * Y - 1; return a * a * a - X * X * Y * Y * Y <= 0; };

// a heart of leaves, `w` by `h` cells with its top left at (c0, r0): a body with an edge and a seeded texture
function heart(strip, ctx, c0, r0, w, h, seed, o) {
  const at = (j, k) => j >= 0 && j < w && inHeart((2 * (j + 0.5)) / w - 1, 1 - (2 * (k + 0.5)) / h);
  for (let k = 0; k < h; k++) {
    for (let j = 0; j < w; j++) {
      if (!at(j, k)) continue;
      const v = cellRand(j * 53 + k, seed), edge = !at(j - 1, k) ? '(' : !at(j + 1, k) ? ')' : '';
      strip.fill(c0 + j, r0 + k, c0 + j, r0 + k, o.solid, o.hue);
      plot(strip, ctx, c0 + j, r0 + k, edge || (v < 0.1 ? '@' : v < 0.45 ? '%' : v < 0.7 ? '▒' : '░'), edge ? o.ink : o.ink * 0.85, !edge && v < 0.1 ? o.bloom : o.hue, 0.85, !edge && v < 0.1 ? o.hot : 0);
    }
  }
}

function paintSky(strip, ctx) {
  const horizon = baseRow(ctx, 0.12) + 4, u = unit(ctx);
  for (let r = ctx.top; r < horizon; r++) {
    const e = (r - ctx.top) / (horizon - ctx.top);
    for (let c = 0; c < strip.period; c++) if (cellRand(r * strip.period + c, 3) < 0.04 + 0.32 * e * e) { const i = r * strip.period + c; strip.amp[i] = 0.06 + 0.11 * e; strip.hue[i] = e > 0.6 ? GOLD : MAGENTA; strip.tint[i] = 0.55; }
  }
  stars(strip, ctx, { r0: ctx.top, r1: horizon - 5, density: 0.026, seed: 5, ink: 0.45, hue: MAGENTA });
  haze(strip, ctx, { r0: ctx.top + 6, r1: ctx.top + 14, density: 0.32, seed: 8, ink: 0.4, hue: ROSE, tint: 0.6, run: [10, 30] });
  celestial(strip, ctx, { c: Math.round(ctx.cols * 0.7), r: ctx.top + 5, radius: Math.round(4 * u), hue: GOLD, hot: ctx.dark ? 0.28 : 0.38, halo: 6 });
}

// the airship: a heart with a gondola under it, slowly along the sky
function liveSky(live, ctx) {
  const c = Math.round(ctx.cols * 0.25 + (ctx.still ? 0 : ctx.time * 0.25)), r = ctx.top + 3 + Math.round(1.5 * Math.sin(ctx.time * 0.1));
  picture(live, ctx, c, r, BIG, 0.7, ROSE, 0.9, ctx.dark ? 0.12 : 0.06);
  plot(live, ctx, c + 2, r + 6, '\\', 0.5, GOLD, 0.8); plot(live, ctx, c + 4, r + 6, '/', 0.5, GOLD, 0.8); plot(live, ctx, c + 3, r + 7, '■', 0.7, GOLD, 0.9, ctx.dark ? 0.25 : 0.15);
}

function paintTown(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.12);
  const hill = ridge(strip, ctx, { base: base + 2, height: narrow(ctx) ? 3 : 9 * u, size: 44, seed: 11, ink: 0.4, hue: ROSE, tint: 0.6, solid: 0.15, fade: 30, texture: 0.4, glyphs: ':.·' });
  const town = skyline(strip, ctx, { base: hill, seed: 13, width: [4, 9], height: [Math.round(3 * u), Math.round(9 * u)], gap: [0, 3], roofs: ['pitched', 'flat', 'pitched', 'spire', 'stepped'], ink: 0.45, hue: ROSE, tint: 0.65, solid: 0.16, antenna: 0.12, window: { hue: GOLD, lit: 0.28, hot: 0.12, pitch: 2 } });
  farPanes = town.windows;
  const at = Math.round(strip.period * 0.33), w = Math.round(20 * u), b = hill[at], dome = Math.round(6 * u);
  erase(strip, at, b - Math.round(9 * u) - dome - 4, at + w, b);
  strip.fill(at, b - Math.round(9 * u), at + w, b + 3, 0.18, ROSE);
  for (let q = at; q <= at + w; q += 2) for (let r = b - Math.round(9 * u) + 1; r <= b; r++) plot(strip, ctx, q, r, q === at || q >= at + w - 1 ? '|' : r % 3 ? '|' : '■', 0.45, r % 3 || q === at || q >= at + w - 1 ? ROSE : GOLD, 0.7);
  for (let k = 0; k <= dome; k++) {
    const half = Math.round((w / 2.4) * Math.sqrt(1 - (k / (dome + 0.5)) ** 2)), r = b - Math.round(9 * u) - k, mid = at + (w >> 1);
    strip.fill(mid - half, r, mid + half, r, 0.18, ROSE);
    plot(strip, ctx, mid - half, r, k ? '(' : '_', 0.5, ROSE, 0.7); plot(strip, ctx, mid + half, r, k ? ')' : '_', 0.5, ROSE, 0.7);
    if (k === dome) for (let j = 1; j <= 3; j++) plot(strip, ctx, mid, r - j, j === 3 ? '+' : '|', 0.55, GOLD, 0.8, j === 3 ? 0.3 : 0);
  }
  const terrace = ridge(strip, ctx, { base: base + Math.round((baseRow(ctx, 0.34) - base) * 0.55), height: 5 * u, size: 50, seed: 17, ink: 0.42, hue: ROSE, tint: 0.6, solid: 0.16, fade: 20, texture: 0.4, floor: 0.5, glyphs: '.,·:' });
  treeline(strip, ctx, { base: terrace, seed: 19, spacing: [5, 22], height: [Math.round(7 * u), Math.round(13 * u)], ink: 0.45, hue: TERRA, tint: 0.7, solid: 0.17 });
  scatter(strip, 18, 18, 40, (c, n, rnd) => { for (let j = 0; j < 10 + Math.round(14 * rnd); j++) plot(strip, ctx, c + j, terrace[strip.wrap(c + j)] + 3 + (n % 2) * 2, j % 4 === 3 ? '|' : '=', 0.4, TERRA, 0.65); });
}

function liveTown(live, ctx) {
  for (let k = 0; k < farPanes.length; k += 2) {
    const c = farPanes[k], r = farPanes[k + 1];
    if (ctx.solved < 0.5 && Math.sin(ctx.time * 0.03 + cellRand(c * 31 + r, 71) * 6.28) < -0.2) plot(live, ctx, c, r, '·', 0.3, ROSE, 0.4);
  }
}

// the great wheel: a rim, spokes, a hub and two legs; its cabins are live
function wheel(strip, ctx, cx, base, R) {
  const cy = base - R - 3;
  for (let a = 0; a < 6.283; a += 0.5 / R) {
    const c = cx + Math.round(R * Math.cos(a)), r = cy + Math.round(R * Math.sin(a));
    plot(strip, ctx, c, r, 'o', 0.8, ROSE, 0.95);
    plot(strip, ctx, cx + Math.round((R - 1.5) * Math.cos(a)), cy + Math.round((R - 1.5) * Math.sin(a)), '·', 0.65, ROSE, 0.85);
    if (Math.round(a * R * 2) % 3 === 0) plot(strip, ctx, cx + Math.round(R * 0.55 * Math.cos(a)), cy + Math.round(R * 0.55 * Math.sin(a)), 'o', 0.6, TERRA, 0.8);
  }
  for (let k = 0; k < 8; k++) for (let q = 2; q < R; q++) plot(strip, ctx, cx + Math.round(q * Math.cos(k * 0.7854)), cy + Math.round(q * Math.sin(k * 0.7854)), k % 4 === 0 ? '-' : k % 4 === 2 ? '|' : k % 4 === 1 ? '\\' : '/', 0.65, ROSE, 0.85);
  for (let q = 1; q <= base - cy; q++) { plot(strip, ctx, cx - Math.round(q * 0.42), cy + q, '/', 0.7, TERRA, 0.9); plot(strip, ctx, cx + Math.round(q * 0.42), cy + q, '\\', 0.7, TERRA, 0.9); }
  plot(strip, ctx, cx, cy, '◆', 0.85, GOLD, 1, ctx.dark ? 0.35 : 0.25);
  for (let q = -Math.round(R * 0.6); q <= Math.round(R * 0.6); q++) { strip.fill(cx + q, base - 1, cx + q, base, 0.26, TERRA); plot(strip, ctx, cx + q, base - 1, '=', 0.65, TERRA, 0.85); }
  return { cx, cy, R };
}

// the carousel: a striped roof with a fringe on poles over a deck; it returns where its horses ride
function carousel(strip, ctx, c, base, w, h) {
  const rh = Math.round(h * 0.45), mid = c + (w >> 1), eave = base - h + rh, ride = [];
  erase(strip, c - 1, base - h - 3, c + w + 1, base);
  for (let k = 0; k < rh; k++) {
    const half = Math.round(((w / 2) * (k + 1)) / rh), r = base - h + k;
    strip.fill(mid - half, r, mid + half, r, 0.28, MAGENTA);
    for (let q = mid - half + 1; q < mid + half; q++) plot(strip, ctx, q, r, '▒', 0.6, (q - c) % 6 < 3 ? MAGENTA : GOLD, 0.85);
    plot(strip, ctx, mid - half, r, '/', 0.7, MAGENTA, 0.9); plot(strip, ctx, mid + half, r, '\\', 0.7, MAGENTA, 0.9);
  }
  for (let q = c; q <= c + w; q++) plot(strip, ctx, q, eave, '▼', 0.7, HUES[(q - c) & 3], 0.9);
  plot(strip, ctx, mid, base - h - 1, '|', 0.7, GOLD, 0.9); plot(strip, ctx, mid, base - h - 2, '◆', 0.8, GOLD, 1, 0.3);
  for (let q = c + 2; q < c + w - 1; q += 4) { for (let r = eave + 1; r < base; r++) plot(strip, ctx, q, r, '|', 0.5, GOLD, 0.8); ride.push(q, eave + 1, base - 1); }
  for (let q = c - 1; q <= c + w + 1; q++) { strip.fill(q, base, q, base, 0.28, MAGENTA); plot(strip, ctx, q, base, '=', 0.7, MAGENTA, 0.9); }
  return ride;
}

// the slide tower: a cone with a spiral stripe, a small roof and a pennant
function tower(strip, ctx, c, base, w, h) {
  erase(strip, c - 1, base - h - 5, c + w + 1, base);
  for (let k = 0; k < h; k++) {
    const inset = Math.round(((w - 3) / 2) * (k / h)), r = base - k;
    strip.fill(c + inset, r, c + w - 1 - inset, r, 0.28, ROSE);
    for (let q = c + inset + 1; q < c + w - 1 - inset; q++) plot(strip, ctx, q, r, (q + k) % 5 < 2 ? '/' : '░', 0.6, (q + k) % 5 < 2 ? GOLD : ROSE, 0.85);
    plot(strip, ctx, c + inset, r, '/', 0.7, ROSE, 0.9); plot(strip, ctx, c + w - 1 - inset, r, '\\', 0.7, ROSE, 0.9);
  }
  const mid = c + (w >> 1);
  sprite(strip, ctx, mid - 2, base - h - 2, ['  ^  ', ' /_\\ ', '/___\\'], { ink: 0.7, hue: MAGENTA, tint: 0.9, solid: 0.28 });
  plot(strip, ctx, mid, base - h - 3, '|', 0.7, GOLD, 0.9); plot(strip, ctx, mid + 1, base - h - 3, '>', 0.7, GOLD, 0.9);
}

function paintFair(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.34), span = strip.period, taken = [];
  const crest = ground(strip, ctx, { row: base, bumps: 1.2, size: 30, seed: 21, ink: 0.5, hue: TERRA, tint: 0.6, solid: 0.2, fade: 34, texture: 0.5, floor: 0.45, glyphs: '.,·:' });
  const R = Math.round(17 * u), cw = Math.round(28 * u), tw = Math.round(11 * u);
  wheels = [wheel(strip, ctx, Math.round(span * 0.16), base, R), wheel(strip, ctx, Math.round(span * 0.71), base, Math.round(R * 0.7))];
  for (const w of wheels) taken.push(w.cx - w.R - 2, w.cx + w.R + 2);
  horses = carousel(strip, ctx, Math.round(span * 0.4), base, cw, Math.round(13 * u));
  taken.push(Math.round(span * 0.4) - 3, Math.round(span * 0.4) + cw + 3);
  tower(strip, ctx, Math.round(span * 0.9), base, tw, Math.round(24 * u));
  taken.push(Math.round(span * 0.9) - 3, Math.round(span * 0.9) + tw + 3);
  scatter(strip, 27, 16, 34, (c, n, rnd) => {
    const w = Math.round((10 + 12 * rnd) * u), h = Math.round(w * (0.5 + 0.3 * cellRand(n, 28))), hue = HUES[n % 4], mid = c + (w >> 1), b = crest[c];
    for (let k = 0; k < taken.length; k += 2) if (c + w > taken[k] && c < taken[k + 1]) return;
    for (let k = 0; k < h; k++) {
      const half = Math.round((w / 2) * (1 - k / h) ** (n % 2 ? 1 : 0.6)), r = b - 1 - k;
      strip.fill(mid - half, r, mid + half, r, 0.26, hue);
      for (let q = mid - half + 1; q < mid + half; q++) if ((q - mid + 40) % 4 < 2) plot(strip, ctx, q, r, '░', 0.5, hue, 0.8);
      plot(strip, ctx, mid - half, r, '/', 0.7, hue, 0.9); plot(strip, ctx, mid + half, r, '\\', 0.7, hue, 0.9);
    }
    plot(strip, ctx, mid, b - h - 1, '|', 0.7, GOLD, 0.9); plot(strip, ctx, mid + 1, b - h - 1, '>', 0.65, HUES[(n + 2) % 4], 0.9);
  });
  // the row of flower stalls below, under strings of lamps
  strollRow = base + Math.round(15 * u);
  scatter(strip, 31, 13, 34, (c, n, rnd) => {
    const w = 6 + Math.round(8 * rnd), hue = HUES[n % 4], r = strollRow - 1, kind = n % 3;
    const rows = kind === 0 ? [`/${'▒'.repeat(w - 2)}\\`, '▼'.repeat(w), `|${' '.repeat(w - 2)}|`, `|${'@'.repeat(w - 2)}|`, `|${'='.repeat(w - 2)}|`]
      : kind === 1 ? [` ${'_'.repeat(w - 2)} `, `(${'░'.repeat(w - 2)})`, `|${'@'.repeat(w - 2)}|`, `\\${'_'.repeat(w - 2)}/`, ` O${' '.repeat(w - 4)}O `]
        : [`  ${'_'.repeat(w - 4)}  `, ` /${'▒'.repeat(w - 4)}\\ `, `/${'▒'.repeat(w - 2)}\\`, `|${'*'.repeat(w - 2)}|`, `|${'#'.repeat(w - 2)}|`];
    sprite(strip, ctx, c, r - 4, rows, { ink: 0.6, hue, tint: 0.85, solid: 0.26 });
    for (let q = 1; q < w - 1; q++) plot(strip, ctx, c + q, r - (kind === 1 ? 2 : 1), q % 2 ? '@' : '*', 0.65, HUES[(n + q) % 4], 0.9, ctx.dark ? 0.12 : 0.06);
  });
  bulbs = [];
  let last = -1, lastTop = 0;
  scatter(strip, 32, 16, 34, (c, n, rnd) => {
    const top = strollRow - Math.round((8 + 5 * rnd) * u);
    for (let r = top; r < strollRow; r++) plot(strip, ctx, c, r, '|', 0.6, TERRA, 0.8);
    if (last >= 0) for (let q = 1; q < c - last; q++) { const r = Math.round(lastTop + ((top - lastTop) * q) / (c - last) + 2.4 * Math.sin((Math.PI * q) / (c - last))); if (q % 3 === 0) bulbs.push(last + q, r); else plot(strip, ctx, last + q, r, '·', 0.45, TERRA, 0.6); }
    last = c; lastTop = top;
  });
}

// the cabins of the wheels, the horses, the lamps on their strings, and the couples who stroll
function liveFair(live, ctx) {
  const t = ctx.time, glint = glintAge < GLINT_LIFE ? Math.sin(Math.PI * glintAge / GLINT_LIFE) : 0, glow = (ctx.dark ? 0.2 : 0.12) + 0.3 * ctx.solved + 0.5 * glint;
  wheels.forEach((w, n) => {
    const cabins = Math.round(w.R * 0.5);
    for (let k = 0; k < cabins; k++) {
      const a = (k * 6.283) / cabins + t * 0.07 * (n ? -1 : 1), c = w.cx + Math.round(w.R * Math.cos(a)), r = w.cy + Math.round(w.R * Math.sin(a));
      plot(live, ctx, c, r, '|', 0.6, TERRA, 0.8);
      for (const [dc, dr] of [[0, 1], [1, 1], [0, 2], [1, 2]]) plot(live, ctx, c + dc, r + dr, '■', 0.8, HUES[k & 3], 0.95, glow);
    }
  });
  for (let k = 0; k < horses.length; k += 3) {
    const r = Math.round((horses[k + 1] + horses[k + 2]) / 2 + Math.sin(t * 1.1 + k) * 1.2);
    plot(live, ctx, horses[k], r, '&', 0.8, HUES[(k / 3) & 3], 0.95, glow * 0.6);
  }
  for (let k = 0; k < bulbs.length; k += 2) plot(live, ctx, bulbs[k], bulbs[k + 1], '●', 0.75, HUES[(k >> 1) & 3], 0.95, glow * (0.6 + 0.4 * Math.sin(t * 0.9 + k)));
  for (let k = 0; k < 9; k++) {
    const dir = k % 2 ? 1 : -1, c = Math.floor(live.period * cellRand(k, 33) + dir * t * (0.5 + 0.3 * cellRand(k, 34))), hue = HUES[k & 3];
    plot(live, ctx, c, strollRow - 2, 'o', 0.75, hue, 0.9); plot(live, ctx, c + 1, strollRow - 2, 'o', 0.75, HUES[(k + 2) & 3], 0.9);
    plot(live, ctx, c, strollRow - 1, '|', 0.75, hue, 0.9); plot(live, ctx, c + 1, strollRow - 1, '|', 0.75, HUES[(k + 2) & 3], 0.9);
    plot(live, ctx, c, strollRow, Math.floor(t * 2 + k) % 2 ? '/' : '|', 0.7, hue, 0.9); plot(live, ctx, c + 1, strollRow, Math.floor(t * 2 + k) % 2 ? '\\' : '|', 0.7, HUES[(k + 2) & 3], 0.9);
  }
}

function paintQuay(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.58), P = strip.period;
  waterRow = base + 5; waterFoot = baseRow(ctx, 0.82) - Math.round(6 * u);
  for (let r = base; r < strip.rows; r++) {
    const wall = r < waterRow, k = Math.min(1, (r - waterRow) / 30);
    for (let c = 0; c < P; c++) {
      const i = r * P + c, v = cellRand(i, 41);
      strip.solid[i] = wall ? 0.28 : 0.26 * (1 - 0.4 * k); strip.hue[i] = wall ? TERRA : MAGENTA;
      if (r === base) plot(strip, ctx, c, r, '=', 0.65, TERRA, 0.85);
      else if (wall) plot(strip, ctx, c, r, (c + (r & 1) * 2) % 4 ? '_' : '|', 0.45, TERRA, 0.7);
      else if (v < 0.42 - 0.12 * k) plot(strip, ctx, c, r, v < 0.16 ? '~' : v < 0.3 ? '-' : '.', 0.5, MAGENTA, 0.75);
    }
  }
  treeline(strip, ctx, { base, seed: 43, spacing: [10, 34], height: [Math.round(8 * u), Math.round(13 * u)], kind: 'round', ink: 0.55, hue: ROSE, tint: 0.85, solid: 0.22 });
  const at = Math.round(P * 0.5), w = Math.round(22 * u), wall = Math.round(8 * u), dome = Math.round(5 * u);
  erase(strip, at - 1, base - wall - dome - 4, at + w + 1, base - 1);
  strip.fill(at, base - wall, at + w, base - 1, 0.26, GOLD);
  for (let q = at; q <= at + w; q += 3) for (let r = base - wall + 1; r < base; r++) plot(strip, ctx, q, r, '|', 0.6, GOLD, 0.85);
  for (let q = at - 1; q <= at + w + 1; q++) plot(strip, ctx, q, base - wall, '=', 0.65, GOLD, 0.9);
  for (let k = 1; k <= dome; k++) {
    const half = Math.round((w / 2) * Math.sqrt(1 - (k / (dome + 0.5)) ** 2)), r = base - wall - k, mid = at + (w >> 1);
    strip.fill(mid - half, r, mid + half, r, 0.26, GOLD);
    plot(strip, ctx, mid - half, r, '(', 0.65, GOLD, 0.9); plot(strip, ctx, mid + half, r, ')', 0.65, GOLD, 0.9);
    if (k === dome) picture(strip, ctx, mid - 1, r - 3, SMALL, 0.8, ROSE, 0.95, ctx.dark ? 0.3 : 0.2);
  }
  scatter(strip, 45, 18, 44, (c, n) => {
    if (c > at - 8 && c < at + w + 3) return;
    sprite(strip, ctx, c, base - 4, BENCH, { ink: 0.65, hue: n % 2 ? MAGENTA : ROSE, tint: 0.9, solid: 0.26 });
  });
  quayLamps = [];
  scatter(strip, 47, 15, 32, (c, n, rnd) => {
    if (c > at - 3 && c < at + w + 3) return;
    const h = Math.round((10 + 4 * rnd) * u);
    quayLamps.push(c, base - h - 1);
    for (let r = base - h; r < base; r++) plot(strip, ctx, c, r, '|', 0.65, TERRA, 0.85);
    plot(strip, ctx, c - 1, base - h, '(', 0.6, TERRA, 0.8); plot(strip, ctx, c + 1, base - h, ')', 0.6, TERRA, 0.8);
    for (let k = 0; k < Math.round(12 * u); k++) if (k % 2 === 0 || k < 4) plot(strip, ctx, c + (k % 4 === 2 ? 1 : 0), waterRow + k, k < 3 ? '=' : '-', 0.6 - 0.03 * k, GOLD, 0.85, ctx.dark ? 0.15 : 0.08);
  });
  boats = [];
  scatter(strip, 49, 44, 90, (c, n, rnd) => boats.push({ c, r: waterRow + 7 + Math.round(Math.max(2, waterFoot - waterRow - 10) * rnd), v: (n % 2 ? 1 : -1) * (0.3 + 0.4 * cellRand(n, 50)), hue: HUES[n & 3] }));
}

// the lamps of the quay, the shimmer of the canal, and the gondolas
function liveQuay(live, ctx) {
  const t = ctx.time, glint = glintAge < GLINT_LIFE ? Math.sin(Math.PI * glintAge / GLINT_LIFE) : 0;
  for (let k = 0; k < quayLamps.length; k += 2) {
    const c = quayLamps[k], r = quayLamps[k + 1], glow = 0.6 + 0.2 * Math.sin(t * 0.7 + c) + 0.4 * ctx.solved + 0.6 * glint;
    plot(live, ctx, c, r, '●', 0.85, GOLD, 1, (ctx.dark ? 0.3 : 0.25) * glow);
    for (let q = 0; q < 3; q++) plot(live, ctx, c + Math.round(2 * Math.sin(t * 0.8 + q * 2 + c)), waterRow + 5 + q * 3 + Math.floor((t * 0.6 + q) % 3), '~', 0.6, GOLD, 0.9, ctx.dark ? 0.25 : 0.12);
  }
  for (const b of boats) {
    const c = Math.floor(b.c + t * b.v), r = b.r + Math.round(0.6 * Math.sin(t * 0.9 + b.c)), d = b.v > 0 ? 1 : -1;
    for (let q = -8; q <= 8; q++) { plot(live, ctx, c + q, r, '█', 0.8, b.hue, 0.9); plot(live, ctx, c + q, r - 1, Math.abs(q) === 8 ? (q * d > 0 ? '/' : '\\') : '_', 0.8, b.hue, 0.9); }
    for (let k = 1; k <= 3; k++) { plot(live, ctx, c + (8 + k) * d, r - 1 - k, d > 0 ? '/' : '\\', 0.8, b.hue, 0.9); if (k < 3) plot(live, ctx, c - (8 + k) * d, r - 1 - k, d > 0 ? '\\' : '/', 0.8, b.hue, 0.9); }
    plot(live, ctx, c + 11 * d, r - 5, '*', 0.85, GOLD, 1, ctx.dark ? 0.45 : 0.3);
    plot(live, ctx, c - 6 * d, r - 5, 'O', 0.85, TERRA, 0.95);
    for (let k = 2; k <= 4; k++) plot(live, ctx, c - 6 * d, r - k, '|', 0.85, TERRA, 0.95);
    for (let k = 0; k < 6; k++) plot(live, ctx, c - (7 + Math.round(k * 0.5)) * d, r - 4 + k, d > 0 ? '/' : '\\', 0.6, GOLD, 0.8);
    plot(live, ctx, c, r - 3, 'O', 0.85, ROSE, 0.95); plot(live, ctx, c + 2 * d, r - 3, 'O', 0.85, MAGENTA, 0.95);
    plot(live, ctx, c, r - 2, '█', 0.8, ROSE, 0.9); plot(live, ctx, c + 2 * d, r - 2, '█', 0.8, MAGENTA, 0.9); plot(live, ctx, c + d, r - 2, '*', 0.7, GOLD, 0.95, ctx.dark ? 0.3 : 0.15);
  }
}

function paintPark(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.82);
  parkRow = base;
  const crest = ridge(strip, ctx, { base, height: narrow(ctx) ? 3 : 6 * u, size: 40, seed: 51, ink: 0.5, hue: TERRA, tint: 0.55, solid: 0.22, fade: 30, texture: 0.55, floor: 0.5, glyphs: '.,·:;' });
  const at = Math.round(strip.period * 0.44), gw = Math.round(22 * u), gb = Math.max(crest[at], crest[at + gw]), gh = Math.round(11 * u);
  scatter(strip, 53, 15, 36, (c, n, rnd) => {
    if (c > at - 12 && c < at + gw + 12) return;
    const h = Math.round((9 + 9 * rnd) * u), w = Math.round(h * (1.05 + 0.3 * cellRand(n, 54))), stem = Math.round((5 + 7 * cellRand(n, 55)) * u), b = crest[c] + 1;
    for (let k = 0; k <= stem; k++) { strip.fill(c, b - k, c + 1, b - k, 0.3, TERRA); plot(strip, ctx, c, b - k, '|', 0.65, TERRA, 0.85); plot(strip, ctx, c + 1, b - k, '|', 0.65, TERRA, 0.85); }
    heart(strip, ctx, c - (w >> 1) + 1, b - stem - h + 1, w, h, n * 7 + 53, { ink: 0.65, hue: n % 3 ? ROSE : MAGENTA, bloom: GOLD, solid: 0.28, hot: ctx.dark ? 0.2 : 0.1 });
  });
  // the gazebo: a dome on columns over a deck
  erase(strip, at - 1, gb - gh - Math.round(6 * u) - 3, at + gw + 1, gb);
  for (let q = at; q <= at + gw; q += Math.max(3, Math.round(gw / 5))) for (let r = gb - gh; r < gb; r++) plot(strip, ctx, q, r, '|', 0.7, GOLD, 0.9);
  for (let q = at - 1; q <= at + gw + 1; q++) { strip.fill(q, gb, q, gb, 0.3, GOLD); plot(strip, ctx, q, gb, '=', 0.7, GOLD, 0.9); plot(strip, ctx, q, gb - 2, q % 2 ? 'x' : '-', 0.45, GOLD, 0.75); }
  for (let k = 0; k <= Math.round(6 * u); k++) {
    const half = Math.round((gw / 2 + 1) * Math.sqrt(1 - (k / (6 * u + 0.5)) ** 2)), r = gb - gh - k, mid = at + (gw >> 1);
    strip.fill(mid - half, r, mid + half, r, 0.28, MAGENTA);
    for (let q = mid - half + 1; q < mid + half; q++) plot(strip, ctx, q, r, k ? '▒' : '▼', 0.6, k ? MAGENTA : HUES[q & 3], 0.85);
    plot(strip, ctx, mid - half, r, '(', 0.7, MAGENTA, 0.9); plot(strip, ctx, mid + half, r, ')', 0.7, MAGENTA, 0.9);
    if (k === Math.round(6 * u)) picture(strip, ctx, mid - 1, r - 3, SMALL, 0.8, GOLD, 0.95, ctx.dark ? 0.3 : 0.2);
  }
  // the lawn below: beds of roses, small clipped hearts and a fountain
  scatter(strip, 57, 10, 26, (c, n, rnd) => {
    const r = Math.min(ctx.ground - 4, crest[c] + 5 + Math.round(22 * u * rnd));
    if (n % 3 === 0) heart(strip, ctx, c, r - 5, 7, 6, n * 3 + 57, { ink: 0.6, hue: n % 2 ? ROSE : MAGENTA, bloom: GOLD, solid: 0.28, hot: 0 });
    else for (let k = 0; k < 2; k++) for (let j = k; j < 9 + (n % 7) - k; j++) plot(strip, ctx, c + j, r - k, (j + k) % 3 ? '@' : '%', 0.6, (j + k) % 3 ? HUES[(n + k) % 4] : TERRA, 0.85, ctx.dark && (j + k) % 3 ? 0.1 : 0);
  });
  const fc = Math.round(strip.period * 0.82), fr = crest[fc] + Math.round(14 * u);
  sprite(strip, ctx, fc, fr - 5, ['    \'|\'    ', '   \' | \'   ', '  .__|__.  ', '   \\___/   ', '\\____|____/', ' \\_______/ '], { ink: 0.65, hue: GOLD, tint: 0.9, solid: 0.28 });
}

function paintHedge(strip, ctx) {
  const u = unit(ctx);
  groundRow = ctx.ground;
  const crest = ground(strip, ctx, { row: groundRow, bumps: 2.4, size: 16, seed: 61, ink: 0.6, hue: MAGENTA, tint: 0.65, solid: 0.3, fade: 14, texture: 0.85, floor: 0.6, glyphs: '%&;:,.' });
  for (let c = 0; c < strip.period; c++) {
    const k = c % 8, b = crest[c - k] - 1;
    if (k === 0) { plot(strip, ctx, c, b - 3, '◇', 0.8, TERRA, 0.95, ctx.dark ? 0.2 : 0.12); plot(strip, ctx, c, b - 2, '|', 0.7, GOLD, 0.9); plot(strip, ctx, c, b - 1, '|', 0.7, GOLD, 0.9); plot(strip, ctx, c, b, '|', 0.7, GOLD, 0.9); }
    else plot(strip, ctx, c, b - (k === 1 || k === 7 ? 2 : k === 2 || k === 6 ? 1 : 0), k < 3 ? '\\' : k > 5 ? '/' : '_', 0.65, GOLD, 0.85);
    if (k === 4) plot(strip, ctx, c, b - 2, 'o', 0.6, GOLD, 0.8);
  }
  scatter(strip, 63, 3, 9, (c, n, rnd) => {
    const h = 2 + Math.round(5 * rnd), b = n % 3 ? crest[c] - 1 : groundRow + 3 + Math.round(5 * cellRand(n, 64));
    for (let k = 0; k < h; k++) plot(strip, ctx, c, b - k, k === h - 1 ? '@' : '|', 0.75, k === h - 1 ? HUES[n % 4] : TERRA, 0.9, k === h - 1 ? (ctx.dark ? 0.2 : 0.1) : 0);
    if (h > 3) { plot(strip, ctx, c + 1, b - 2, '%', 0.6, TERRA, 0.8); plot(strip, ctx, c - 1, b - 1, '%', 0.6, TERRA, 0.8); }
  });
  // the trellis arch with its climbing roses
  const at = Math.round(strip.period * 0.62), span = Math.round(18 * u), tall = Math.round(22 * u);
  for (let k = 0; k <= span; k++) {
    const top = groundRow - tall - Math.round((span / 2) * Math.sqrt(Math.max(0, 1 - ((2 * k) / span - 1) ** 2)));
    for (let r = top; r <= (k < 2 || k > span - 2 ? groundRow : top + 1); r++) {
      const v = cellRand(k * 31 + r, 65);
      plot(strip, ctx, at + k, r, v < 0.3 ? '@' : v < 0.55 ? '%' : k < 2 || k > span - 2 ? (k % 2 ? 'X' : '|') : '=', 0.75, v < 0.3 ? HUES[(k + r) % 4] : v < 0.55 ? TERRA : GOLD, 0.9, v < 0.3 && ctx.dark ? 0.15 : 0);
    }
  }
  lanterns = [];
  scatter(strip, 67, 44, 78, (c, n, rnd) => {
    if (c > at - 10 && c < at + span + 4) return;
    const h = Math.round((30 + 8 * rnd) * u), top = groundRow - h;
    for (let r = top; r <= groundRow; r++) plot(strip, ctx, c, r, '|', 0.75, GOLD, 0.9);
    plot(strip, ctx, c, top - 1, '^', 0.75, GOLD, 0.9);
    for (let q = 1; q <= 4; q++) plot(strip, ctx, c + q, top + 1, q === 4 ? ')' : '_', 0.7, GOLD, 0.9);
    plot(strip, ctx, c + 4, top + 2, '|', 0.6, GOLD, 0.85);
    lanterns.push(c + 2, top + 3, n);
    plot(strip, ctx, c - 1, groundRow, '/', 0.7, GOLD, 0.9); plot(strip, ctx, c + 1, groundRow, '\\', 0.7, GOLD, 0.9);
  });
}

// the hearts that hang from the lamp posts glow
function liveHedge(live, ctx) {
  const glint = glintAge < GLINT_LIFE ? Math.sin(Math.PI * glintAge / GLINT_LIFE) : 0;
  for (let k = 0; k < lanterns.length; k += 3) picture(live, ctx, lanterns[k], lanterns[k + 1], MID, 0.85, HUES[lanterns[k + 2] % 3 === 2 ? 2 : 0], 0.95, (ctx.dark ? 0.2 : 0.14) * (0.8 + 0.2 * Math.sin(ctx.time * 0.8 + k)) + 0.3 * ctx.solved + 0.4 * glint);
}

// let a heart balloon go at canvas px (x, y)
function release(x, y, size, hue, vy) {
  const h = hearts.find((q) => !q.live);
  if (h) Object.assign(h, { live: true, x, y, vy, size, hue, ph: cellRand(++seq, 7) * 6.28 });
}

// the heart balloons: each rises on its string and sways
function balloons(layer, ctx) {
  const want = RESTING + Math.round(SOLVED_EXTRA * ctx.solved);
  let alive = 0;
  for (const h of hearts) {
    if (!h.live) continue;
    alive++;
    h.y -= h.vy * ctx.dt;
    const rows = SIZES[h.size], c = colAt(ctx, h.x + Math.sin(ctx.time * 0.5 + h.ph) * 10) - (rows[0].length >> 1), r = Math.round((h.y - ctx.lines[1]) / ctx.cell);
    if (r < ctx.top - 8) { h.live = false; continue; }
    picture(layer, ctx, c, r, rows, 0.75, h.hue, 0.9, ctx.dark ? 0.15 : 0.08);
    for (let k = 0; k < 2 + h.size; k++) plot(layer, ctx, c + (rows[0].length >> 1) + (k % 2), r + rows.length + k, k % 2 ? ')' : '(', 0.45, TERRA, 0.6);
  }
  if (ctx.still) { for (let k = 0; k < RESTING; k++) picture(layer, ctx, Math.round(ctx.cols * cellRand(k, 21)), ctx.top + 3 + Math.round((ctx.ground - ctx.top) * cellRand(k, 22)), SIZES[k % 3], 0.75, HUES[k & 3], 0.9, ctx.dark ? 0.15 : 0.08); return; }
  if (alive < want && cellRand(Math.floor(ctx.time * 2), 23) < 0.12) { const k = ++seq; release(cellRand(k, 1) * ctx.width, spawned++ < RESTING ? ctx.height * cellRand(k, 2) : ctx.height + 20, k % 3, HUES[k & 3], 6 + 5 * cellRand(k, 3)); }
}

// an arrow across the sky
function arrow(layer, ctx) {
  if (arrowAge >= ARROW_LIFE) return;
  const u = arrowAge / ARROW_LIFE, env = smooth(0, 0.08, u) * smooth(1, 0.92, u), dir = arrowCount % 2 ? -1 : 1;
  const hc = Math.round(dir > 0 ? u * (ctx.cols + 30) - 15 : ctx.cols + 15 - u * (ctx.cols + 30)), r = ctx.top + 4 + Math.round(5 * cellRand(arrowCount, 4) + 4 * (u - 0.5) ** 2 * 4);
  plot(layer, ctx, hc, r, dir > 0 ? '>' : '<', 0.85 * env, GOLD, 1, 0.5 * env);
  for (let k = 1; k <= 9; k++) plot(layer, ctx, hc - dir * k, r, k > 7 ? (dir > 0 ? '>' : '<') : '-', 0.7 * env, k > 7 ? ROSE : GOLD, 0.9, 0.2 * env);
}

/**
 * The scene of Valentine's Day.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'valentines-day',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'town', depth: 0.12, period: PERIOD.town, paint: paintTown, live: liveTown },
    { id: 'fair', depth: 0.34, period: PERIOD.fair, paint: paintFair, live: liveFair },
    { id: 'quay', depth: 0.58, period: PERIOD.quay, paint: paintQuay, live: liveQuay },
    { id: 'park', depth: 0.82, period: PERIOD.park, paint: paintPark },
    { id: 'hedge', depth: 1, period: PERIOD.hedge, paint: paintHedge, live: liveHedge },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') release(Number.isFinite(d.x) ? d.x : ctx.width / 2, yOf(ctx, parkRow - 4), 0, HUES[++seq & 3], 34);
    else if (kind === 'word') release(ctx.width * (0.15 + 0.7 * cellRand(++seq, 5)), yOf(ctx, groundRow), 2, d.dir === 'D' ? MAGENTA : ROSE, 44);
    else if (kind === 'check' || kind === 'reveal') glintAge = 0;
    else if (kind === 'solve') {
      solveAge = 0; glintAge = 0;
      for (let i = 0; i < 16; i++) { const k = ++seq; release(ctx.width * ((i + cellRand(k, 1)) / 16), yOf(ctx, groundRow) - cellRand(k, 2) * ctx.height * 0.5, k % 3, HUES[i & 3], 40 + 40 * cellRand(k, 3)); }
      for (let i = 0; i < 12; i++) { const k = ++seq; release(ctx.width * ((i + cellRand(k, 1)) / 12), yOf(ctx, ctx.top + 6 + 30 * cellRand(k, 2)), k % 3, HUES[(i + 1) & 3], 5 + 6 * cellRand(k, 3)); }
      for (let i = 0; i < 140; i++) { const k = ++seq; ctx.emit({ x: cellRand(k, 1) * ctx.width, y: yOf(ctx, ctx.top) + cellRand(k, 2) * ctx.height * 0.4, vx: (cellRand(k, 3) - 0.5) * 40, vy: 10 + 30 * cellRand(k, 4), ph: cellRand(k, 5) * 6.28, hue: HUES[k & 3], life: 0, burst: true }); }
    }
  },

  busy: () => glintAge < GLINT_LIFE || solveAge < SOLVE_LIFE || arrowAge < ARROW_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time;
    glintAge += dt; solveAge += dt; arrowAge += dt;
    if (!ctx.still && arrowAge > ARROW_LIFE && t >= arrowAt) { arrowAge = 0; arrowCount++; arrowAt = t + EVENT_EVERY * (0.7 + 0.6 * cellRand(arrowCount, 9)); }
    balloons(layer, ctx);
    arrow(layer, ctx);
  },

  particles: {
    max: MAX_PETALS,
    rate: 5,
    spawn(ctx) {
      const k = ++seq, first = petals++ < MAX_PETALS;
      return { x: cellRand(k, 1) * ctx.width, y: first ? cellRand(k, 2) * ctx.height : -4, vx: 0, vy: 6 + 6 * cellRand(k, 3), ph: cellRand(k, 4) * 6.28, hue: k % 3 ? ROSE : MAGENTA, life: 0 };
    },
    step(p, dt, ctx) {
      p.life += dt;
      p.x += (p.vx + Math.sin(p.y * 0.05 + p.ph) * 7) * dt; p.y += p.vy * dt;
      return p.burst ? p.life < 3 : p.y < yOf(ctx, groundRow + 4);
    },
    sprite(p, ctx) {
      if (p.burst) return [p.life < 1.8 ? '●' : '°', 0.8 * (1 - p.life / 3.2), 0.95, ctx.dark ? 0.5 : 0.3, p.hue];
      return [Math.sin(p.life * 0.8 + p.ph) > 0 ? '°' : ',', 0.45, 0.85, ctx.dark ? 0.1 : 0, p.hue];
    },
  },
};
