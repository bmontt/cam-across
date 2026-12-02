// ── mood-science ── a research station at night, seen from the side in six layers ─────────────────
// One place from the planets down to a boardwalk. The sky holds stars, the band of the galaxy, a ringed
// planet and a small green moon. Far back runs a ridge with observatory domes whose slits glow and a row of
// small dishes. In front of it stand the works: glassware as tall as buildings (conical flasks, round flasks
// on stands, racks of tubes) that hold liquids in the day's accents with bubbles that rise, ball tanks on
// legs, laboratories with lit windows, and a rocket on its pad beside a gantry. Nearer lies the field on
// rolling ground: tall wind turbines whose blades turn, greenhouses, cooling towers that steam, rows of solar
// panels, two glass domes with gardens inside, a big dish on its mount and test plots with numbered signs.
// Then the institute: blocks of offices and labs with lit windows, masts and dishes, an observatory with a
// great dome and its telescope, a long laboratory with pipes on the roof and a tall column, molecules on
// poles, and a double helix that rises a third of the page and turns. At the front runs the boardwalk:
// tall glass columns of liquid, a fence of hexagons, lamp posts whose lamps
// are atoms with an electron in orbit, planters, a small telescope on a tripod, and under it a wall of
// numbered tiles like the table of the elements; a walker and a rover pass. Every layer drifts sideways at
// its own speed, the far ones slowest, and wraps. Bubbles rise from the flasks up the page, and now and then
// a comet crosses the sky. A typed letter releases bubbles from its column and flares the windows over it,
// a finished entry spins the turbines and sends a pulse down the helix, Check and Reveal make every lamp,
// slit and tank glint, and a solve launches a rocket up the sky on a plume of all four accents among bursts
// of sparks, lights the helix rung by rung and the ring of the planet; they stay lit. Reduced motion shows
// the lit station without drift.
import { cellRand } from '../ascii.js';
import { plot, baseRow, unit, ridge, ground, scatter, stars, celestial, erase, sprite, xOf, yOf } from './kit.js';

const TEAL = 0.2, BLUE = 0.5, GREEN = 0.7, TAN = 0.9; // the accents of the day
const HUES = [TEAL, BLUE, GREEN, TAN];
const FLARE_LIFE = 1.2, SPIN_LIFE = 1.6, GLINT_LIFE = 1.1, LAUNCH_LIFE = 3.4, COMET_LIFE = 13, COMET_EVERY = 55; // seconds
const DUSK = 0.045; // how fast the windows come on and go out (radians a second)
const MAX_BUBBLES = 70;
const PERIOD = { ridge: 520, works: 500, field: 480, institute: 440, walk: 400 }; // the least width of each strip in cells
const SYMBOLS = '○●◇◆△▲▽▼';
const HEXAGON = [' __ ', '/  \\', '\\__/'];
const TRIPOD = ['    //', '   // ', '  //° ', '  /|\\ ', ' / | \\'];
const WALKER = [[' o ', '/█\\', ' █ ', '/ \\'], [' o ', '/█\\', ' █ ', '| |']];
const ROVER = [' °   ', '[■■■]', 'O-O-O'];

let seq = 0, spawned = 0, flareAge = 9, flareX = 0, spinAge = 9, glintAge = 9, launchAge = 9, burstAt = 0, cometAge = 99, cometAt = 18, cometCount = 0, turn = 0;
let worksStrip = null; // the painted strip of the works: it places a canvas x on a layer column and a layer column on the screen
let vents = [], ring = [], slits = [], panes = [], flasks = [], tankLights = [], beacon = null, turbines = [], feed = null, domeLamps = [], helix = null, homes = [], column = null, atoms = [], lamps = [], walkRow = 0, worksRow = 0;

// a straight stroke from (x0, y0) to (x1, y1) in the glyph of its slope
function line(strip, ctx, x0, y0, x1, y1, ink, hue, tint, hot = 0) {
  const dx = x1 - x0, dy = y1 - y0, n = Math.max(1, Math.round(Math.max(Math.abs(dx), Math.abs(dy))));
  const ch = Math.abs(dx) > 2.4 * Math.abs(dy) ? '-' : Math.abs(dy) > 2.4 * Math.abs(dx) ? '|' : dx * dy < 0 ? '/' : '\\';
  for (let k = 0; k <= n; k++) plot(strip, ctx, Math.round(x0 + (dx * k) / n), Math.round(y0 + (dy * k) / n), ch, ink, hue, tint, hot);
}

// a disc of radius R centred on (c, cy): a body with its outline; `inner(q, r)` draws each cell inside
function disc(strip, ctx, c, cy, R, hue, solid, ink, inner) {
  for (let r = Math.ceil(cy - R); r <= cy + R; r++) {
    const half = Math.round(Math.sqrt(Math.max(0, R * R - (r - cy) ** 2)) + 0.3);
    strip.fill(c - half, r, c + half, r, solid, hue);
    for (let q = c - half + 1; q < c + half; q++) inner?.(q, r);
    plot(strip, ctx, c - half, r, '(', ink, hue, 0.9); plot(strip, ctx, c + half, r, ')', ink, hue, 0.9);
  }
  for (let q = c - Math.round(R * 0.45); q <= c + Math.round(R * 0.45); q++) plot(strip, ctx, q, Math.ceil(cy - R) - 1, '_', ink, hue, 0.9);
}

// an observatory dome on a drum, with a slit; the slit's cells go to `slits`
function dome(strip, ctx, c, base, R, hue, solid, ink) {
  erase(strip, c - R - 1, base - R - 4, c + R + 1, base);
  strip.fill(c - R, base - 2, c + R, base + 1, solid, hue);
  for (let q = c - R; q <= c + R; q++) plot(strip, ctx, q, base - 2, '=', ink, hue, 0.85);
  for (let r = base - 1; r <= base; r++) { plot(strip, ctx, c - R, r, '|', ink, hue, 0.85); plot(strip, ctx, c + R, r, '|', ink, hue, 0.85); }
  const at = c + Math.round(R * 0.3);
  for (let k = 0; k <= R; k++) {
    const half = Math.round(R * Math.sqrt(1 - (k / (R + 0.5)) ** 2)), r = base - 3 - k;
    strip.fill(c - half, r, c + half, r, solid, hue);
    for (let q = c - half + 1; q < c + half; q++) if (R > 5 && (q + 2 * r) % 4 === 0) plot(strip, ctx, q, r, '·', ink * 0.7, hue, 0.7);
    plot(strip, ctx, c - half, r, k === R ? '_' : '(', ink, hue, 0.85); plot(strip, ctx, c + half, r, k === R ? '_' : ')', ink, hue, 0.85);
    if (at < c + half) { slits.push(strip.wrap(at), r, strip.depth > 0.5 ? 1 : 0); plot(strip, ctx, at, r, '|', 0.8, TAN, 0.95, 0.3); }
  }
}

function paintSky(strip, ctx) {
  const horizon = baseRow(ctx, 0.12), u = unit(ctx), P = strip.period;
  stars(strip, ctx, { r0: ctx.top, r1: horizon - 2, density: 0.03, seed: 3, ink: 0.5, hue: BLUE });
  // the band of the galaxy: dots that are densest along a slow wave
  for (let c = 0; c < P; c++) {
    const mid = ctx.top + 7 + 4 * Math.sin((6.283 * c) / P * 2);
    for (let r = ctx.top; r < horizon - 3; r++) { const d = (r - mid) / 3.2; if (cellRand(r * P + c, 4) < 0.42 * Math.exp(-d * d)) plot(strip, ctx, c, r, cellRand(c, r + 5) < 0.2 ? '∘' : '·', 0.85, TEAL, 0.9); }
  }
  const pc = Math.round(ctx.cols * 0.3), pr = ctx.top + 6, R = Math.max(2, Math.round(4 * u));
  erase(strip, pc - 3 * R - 2, pr - R - 3, pc + 3 * R + 2, pr + R + 3);
  celestial(strip, ctx, { c: pc, r: pr, radius: R, hue: TAN, hot: ctx.dark ? 0.25 : 0.35, glyph: '●', halo: 2 });
  for (let r = pr - R + 1; r < pr + R; r += 2) for (let q = pc - 1.6 * R; q <= pc + 1.6 * R; q++) if (Math.hypot((q - pc) / 1.6, r - pr) < R - 0.5) plot(strip, ctx, Math.round(q), r, '○', 0.7, TAN, 0.9, 0.1);
  ring = [];
  for (let a = 0; a < 6.283; a += 0.04) {
    const x = 3.1 * R * 1.6 * Math.cos(a) * 0.62, y = 0.7 * R * Math.sin(a) - 0.1 * x, q = Math.round(pc + x), r = Math.round(pr + y);
    if (Math.sin(a) < 0 && Math.hypot(x / 1.6, y) < R + 0.4) continue; // the far half passes behind the planet
    ring.push(strip.wrap(q), r);
    plot(strip, ctx, q, r, '-', 0.95, TEAL, 1, 0.3);
  }
  const mc = Math.round(ctx.cols * 0.8), mr = ctx.top + 3;
  erase(strip, mc - 7, mr - 4, mc + 7, mr + 4);
  celestial(strip, ctx, { c: mc, r: mr, radius: Math.max(1, Math.round(2 * u)), hue: GREEN, hot: 0.3, glyph: '○', halo: 3 });
}

function paintRidge(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.12), P = strip.period;
  const crest = ridge(strip, ctx, { base: base + 2, height: 12 * u, size: 38, seed: 11, ink: 0.42, hue: BLUE, tint: 0.6, solid: 0.16, fade: 28, texture: 0.4, glyphs: ':.·\'' });
  slits = [];
  for (const [f, R] of [[0.13, 4], [0.5, 3], [0.82, 5]]) { const c = Math.round(P * f); dome(strip, ctx, c, Math.max(crest[c - 3], crest[c + 3]), Math.max(2, Math.round(R * u)), BLUE, 0.18, 0.5); }
  for (let c = Math.round(P * 0.26), k = 0; k < 7; k++, c += 7 + (k % 3)) { const b = crest[c]; plot(strip, ctx, c, b - 1, '|', 0.5, TEAL, 0.6); plot(strip, ctx, c - 1, b - 2, '\\', 0.5, TEAL, 0.6); plot(strip, ctx, c, b - 2, '_', 0.5, TEAL, 0.6); plot(strip, ctx, c + 1, b - 2, '/', 0.5, TEAL, 0.6); }
}

// a conical flask as tall as a building: a neck, a cone, a liquid with its surface
function flask(strip, ctx, mid, base, w, h, hue) {
  const neck = Math.round(h * 0.3), level = Math.round(h * 0.5);
  for (let k = 0; k < h; k++) {
    const r = base - h + 1 + k, half = k < neck ? 1 : 1 + Math.round(((w >> 1) - 1) * ((k - neck + 1) / (h - neck)));
    strip.fill(mid - half, r, mid + half, r, 0.22, TEAL);
    for (let q = mid - half + 1; q < mid + half; q++) {
      if (k === h - 1) plot(strip, ctx, q, r, '_', 0.6, TEAL, 0.85);
      else if (k === level) plot(strip, ctx, q, r, '~', 0.75, hue, 0.95, 0.15);
      else if (k > level) plot(strip, ctx, q, r, cellRand(q * 37 + r, 21) < 0.5 ? '▒' : '░', 0.55, hue, 0.85);
    }
    plot(strip, ctx, mid - half, r, k < neck ? '|' : '/', 0.65, TEAL, 0.9); plot(strip, ctx, mid + half, r, k < neck ? '|' : '\\', 0.65, TEAL, 0.9);
  }
  for (let q = mid - 2; q <= mid + 2; q++) plot(strip, ctx, q, base - h, '=', 0.65, TEAL, 0.9);
  flasks.push({ c0: mid - (w >> 2), c1: mid + (w >> 2), top: base - h + 2 + level, bottom: base - 1, hue, mid, neck: base - h - 1 });
}

// a round flask on a stand
function roundFlask(strip, ctx, mid, base, R, hue) {
  const cy = base - R - 1;
  disc(strip, ctx, mid, cy, R, TEAL, 0.22, 0.65, (q, r) => { if (r === Math.round(cy)) plot(strip, ctx, q, r, '~', 0.75, hue, 0.95, 0.15); else if (r > cy) plot(strip, ctx, q, r, cellRand(q * 37 + r, 22) < 0.5 ? '▒' : '░', 0.55, hue, 0.85); });
  const top = Math.ceil(cy - R) - 1;
  for (let r = top - 5; r <= top; r++) { strip.fill(mid - 1, r, mid + 1, r, 0.22, TEAL); plot(strip, ctx, mid - 1, r, '|', 0.65, TEAL, 0.9); plot(strip, ctx, mid + 1, r, '|', 0.65, TEAL, 0.9); }
  for (let q = mid - 2; q <= mid + 2; q++) plot(strip, ctx, q, top - 6, '=', 0.65, TEAL, 0.9);
  sprite(strip, ctx, mid - R, base, [`[${'_'.repeat(2 * R - 1)}]`], { ink: 0.6, hue: TAN, tint: 0.8, solid: 0.24 });
  flasks.push({ c0: mid - (R >> 1), c1: mid + (R >> 1), top: Math.round(cy) + 1, bottom: base - 2, hue, mid, neck: top - 7 });
}

// a rack of test tubes of different heights
function tubes(strip, ctx, c, base, count, u, n) {
  const bar = base - Math.max(3, Math.round(4 * u));
  for (let k = 0; k < count; k++) {
    const x = c + 1 + k * 4, h = Math.round((14 + 14 * cellRand(n * 7 + k, 23)) * u), hue = HUES[(n + k) & 3], level = base - Math.round(h * (0.4 + 0.4 * cellRand(n * 5 + k, 24)));
    strip.fill(x, base - h, x + 2, base, 0.22, TEAL);
    for (let r = base - h; r < base; r++) { plot(strip, ctx, x, r, '|', 0.65, TEAL, 0.9); plot(strip, ctx, x + 2, r, '|', 0.65, TEAL, 0.9); if (r === level) plot(strip, ctx, x + 1, r, '~', 0.75, hue, 0.95, 0.15); else if (r > level) plot(strip, ctx, x + 1, r, '▒', 0.6, hue, 0.9); }
    plot(strip, ctx, x, base, '\\', 0.65, TEAL, 0.9); plot(strip, ctx, x + 1, base, '_', 0.65, TEAL, 0.9); plot(strip, ctx, x + 2, base, '/', 0.65, TEAL, 0.9);
    for (let q = x - 1; q <= x + 3; q++) plot(strip, ctx, q, base - h - 1, q === x - 1 || q === x + 3 ? '-' : '=', 0.65, TEAL, 0.9);
    flasks.push({ c0: x + 1, c1: x + 1, top: level + 1, bottom: base - 1, hue, mid: x + 1, neck: base - h - 2 });
  }
  for (let q = c - 1; q <= c + count * 4 + 1; q++) if ((q - c - 1) % 4 >= 3 || q < c + 1 || q > c + count * 4 - 1) plot(strip, ctx, q, bar, '=', 0.65, TAN, 0.85);
  for (const q of [c - 1, c + count * 4 + 1]) for (let r = bar + 1; r <= base; r++) plot(strip, ctx, q, r, '|', 0.6, TAN, 0.8);
}

// the rocket on its pad beside a gantry
function rocket(strip, ctx, mid, base, h) {
  const top = base - h, g = mid + 6;
  erase(strip, mid - 5, top - 4, g + 5, base);
  plot(strip, ctx, mid, top, '^', 0.75, TAN, 0.95, 0.2);
  for (let r = top + 1; r <= base - 1; r++) {
    const fin = Math.max(0, r - (base - 4)), half = r < top + 3 ? 1 : 1 + fin;
    strip.fill(mid - half, r, mid + half, r, 0.28, TAN);
    plot(strip, ctx, mid - half, r, r < top + 3 || fin ? '/' : '|', 0.7, TAN, 0.9); plot(strip, ctx, mid + half, r, r < top + 3 || fin ? '\\' : '|', 0.7, TAN, 0.9);
    plot(strip, ctx, mid, r, (r - top) % 5 === 0 ? '=' : (r - top) % 5 === 2 && r < base - 5 ? 'o' : '░', 0.65, (r - top) % 5 === 0 ? TEAL : TAN, 0.9, (r - top) % 5 === 2 ? 0.2 : 0);
    if (fin) { plot(strip, ctx, mid - 1, r, '|', 0.7, TAN, 0.9); plot(strip, ctx, mid + 1, r, '|', 0.7, TAN, 0.9); }
  }
  for (let q = mid - 1; q <= mid + 1; q++) plot(strip, ctx, q, base, '▼', 0.7, TEAL, 0.9);
  for (let r = top - 3; r <= base; r++) { plot(strip, ctx, g, r, '|', 0.65, BLUE, 0.85); plot(strip, ctx, g + 3, r, '|', 0.65, BLUE, 0.85); plot(strip, ctx, g + 1 + (r & 1), r, r & 1 ? '\\' : '/', 0.5, BLUE, 0.75); if ((r - top) % 7 === 3) for (let q = mid + 2; q < g; q++) plot(strip, ctx, q, r, '=', 0.6, BLUE, 0.85); }
  for (let q = mid - 6; q <= g + 5; q++) plot(strip, ctx, q, base + 1, q === mid - 6 ? '[' : q === g + 5 ? ']' : '=', 0.7, BLUE, 0.9);
  beacon = { c: g + 1, r: top - 4 };
}

function paintWorks(strip, ctx) {
  const u = unit(ctx), P = strip.period;
  worksStrip = strip;
  worksRow = baseRow(ctx, 0.34);
  const crest = ground(strip, ctx, { row: worksRow + 1, bumps: 1, size: 30, seed: 21, ink: 0.5, hue: TEAL, tint: 0.6, solid: 0.2, fade: 30, texture: 0.5, floor: 0.4, glyphs: '.,·:' });
  panes = []; flasks = []; tankLights = [];
  const pad = Math.round(P * 0.3);
  for (let c = 3, n = 0; c < P - 22 * u; n++) {
    if (c > pad - 26 * u && c < pad + 16 * u) { c = pad + Math.ceil(16 * u) + 1; continue; }
    const kind = Math.floor(cellRand(n, 25) * 5), rnd = cellRand(n, 26), b = worksRow;
    let w;
    if (kind === 0) {
      // a laboratory: a block with lit windows and vents on its roof
      w = Math.round((12 + 9 * rnd) * u); const h = Math.round((10 + 11 * cellRand(n, 27)) * u), top = b - h;
      strip.fill(c, top, c + w - 1, b + 1, 0.22, BLUE);
      for (let r = top; r <= b; r++) { plot(strip, ctx, c, r, '|', 0.55, BLUE, 0.75); plot(strip, ctx, c + w - 1, r, '|', 0.55, BLUE, 0.75); }
      for (let q = c; q < c + w; q++) plot(strip, ctx, q, top, (q - c) % 5 === 2 ? '^' : '_', 0.55, BLUE, 0.75);
      for (let r = top + 2; r < b; r += 2) for (let q = c + 2; q < c + w - 2; q += 2) { const lit = cellRand(q * 131 + r, 28) < 0.5; if (lit) panes.push(strip.wrap(q), r); plot(strip, ctx, q, r, lit ? '■' : '·', lit ? 0.7 : 0.4, lit ? GREEN : BLUE, lit ? 0.9 : 0.5, lit ? 0.2 : 0); }
    } else if (kind === 1) { w = Math.round((13 + 6 * rnd) * u) | 1; flask(strip, ctx, c + (w >> 1), b, w, Math.round((22 + 10 * cellRand(n, 27)) * u), HUES[n & 3]); }
    else if (kind === 2) { const R = Math.max(3, Math.round((7 + 4 * rnd) * u)); w = 2 * R + 1; roundFlask(strip, ctx, c + R, b, R, HUES[(n + 2) & 3]); }
    else if (kind === 3) { const count = 3 + (n % 2); w = count * 4 + 3; tubes(strip, ctx, c + 1, b, count, u, n); }
    else {
      // a ball tank on legs with a lamp on top
      const R = Math.max(3, Math.round((6 + 4 * rnd) * u)), cy = b - R - 4; w = 2 * R + 3;
      disc(strip, ctx, c + R + 1, cy, R, TAN, 0.24, 0.6, (q, r) => { if (r === Math.round(cy)) plot(strip, ctx, q, r, '=', 0.55, TAN, 0.8); });
      for (let r = Math.round(cy + R) + 1; r <= b; r++) for (const q of [c + 2, c + R + 1, c + 2 * R]) plot(strip, ctx, q, r, '|', 0.6, TAN, 0.8);
      tankLights.push(strip.wrap(c + R + 1), Math.ceil(cy - R) - 2);
    }
    c += w + 2 + Math.round(4 * cellRand(n, 29));
  }
  rocket(strip, ctx, pad, worksRow, Math.round(32 * u));
}

// a glass hall with a ridged roof, ribs and a bed of plants inside
function greenhouse(strip, ctx, c, b, w, h) {
  const c1 = c + w - 1, mid = c + (w >> 1), roof = Math.max(3, h >> 2), wall = h - roof;
  erase(strip, c - 1, b - h - 2, c1 + 1, b + 1);
  strip.fill(c, b - wall, c1, b, 0.18, TEAL);
  for (let r = b - wall; r <= b; r++) { plot(strip, ctx, c, r, '|', 0.65, TEAL, 0.9); plot(strip, ctx, c1, r, '|', 0.65, TEAL, 0.9); }
  for (let q = c + 4; q < c1; q += 4) for (let r = b - wall + 1; r < b; r++) plot(strip, ctx, q, r, '╎', 0.4, TEAL, 0.75);
  for (let k = 0; k < roof; k++) {
    const half = Math.round(((w + 1) / 2) * (1 - (k + 1) / (roof + 1))), r = b - wall - 1 - k;
    strip.fill(mid - half, r, mid + half, r, 0.18, TEAL);
    plot(strip, ctx, mid - half, r, '/', 0.65, TEAL, 0.9); plot(strip, ctx, mid + half, r, '\\', 0.65, TEAL, 0.9);
  }
  for (let q = c + 1; q < c1; q++) for (let r = b - 3; r < b; r++) { const v = cellRand(q * 29 + r, 72); if (v < 0.6) plot(strip, ctx, q, r, v < 0.12 ? '*' : v < 0.3 ? 'o' : v < 0.45 ? '"' : '░', 0.6, v < 0.12 ? TAN : GREEN, 0.9); }
  for (let q = c; q <= c1; q++) plot(strip, ctx, q, b, '=', 0.65, BLUE, 0.85);
}

// a cooling tower: a waisted shell of ribs with a lamp on its rim
function coolingTower(strip, ctx, c, b, R, h) {
  erase(strip, c - R - 2, b - h - 8, c + R + 2, b);
  for (let k = 0; k < h; k++) {
    const half = Math.round(R * (1 - 0.32 * Math.sin((Math.PI * Math.min(1, k / h * 1.15)))) ), r = b - k;
    strip.fill(c - half, r, c + half, r, 0.24, BLUE);
    for (let q = c - half + 1; q < c + half; q++) if ((q - c + 40) % 3 === 0) plot(strip, ctx, q, r, '░', 0.45, BLUE, 0.7);
    plot(strip, ctx, c - half, r, k % 6 === 5 ? '=' : '(', 0.65, BLUE, 0.9); plot(strip, ctx, c + half, r, k % 6 === 5 ? '=' : ')', 0.65, BLUE, 0.9);
  }
  vents.push(c, b - h - 1);
}

// a row of tilted solar panels on posts
function panels(strip, ctx, c, b, count, n) {
  for (let k = 0; k < count; k++) {
    const x = c + k * 7;
    sprite(strip, ctx, x, b - 3, ['  _▒▒/', ' /▒▒/ ', '/▒▒/  '].slice(0, 3), { ink: 0.65, hue: n & 1 ? BLUE : TEAL, tint: 0.85, solid: 0.24 });
    plot(strip, ctx, x + 3, b, '|', 0.6, TAN, 0.8);
  }
}

function paintField(strip, ctx) {
  const u = unit(ctx), P = strip.period, base = baseRow(ctx, 0.6);
  const crest = ridge(strip, ctx, { base: base + 1, height: 12 * u, size: 48, seed: 31, ink: 0.55, hue: GREEN, tint: 0.65, solid: 0.22, fade: 34, texture: 0.55, floor: 0.45, glyphs: '.,;\'":' });
  turbines = []; domeLamps = []; vents = [];
  // test plots with numbered signs
  scatter(strip, 33, 30, 58, (c, n, rnd) => {
    const len = 9 + Math.round(10 * rnd), b = crest[c] + 2 + (n % 3) * 2;
    sprite(strip, ctx, c - 4, b - 2, [`[${(n % 9) + 1}]`, ' | '], { ink: 0.65, hue: TAN, tint: 0.9, solid: 0.26 });
    for (let j = 0; j < len; j++) { plot(strip, ctx, c + j, b - 1, j % 2 ? '"' : '\'', 0.65, GREEN, 0.9); plot(strip, ctx, c + j, b, j % 3 ? ';' : '|', 0.6, GREEN, 0.85); }
  });
  // the two glass domes with gardens inside
  for (const [f, size] of [[0.2, 14], [0.68, 10]]) {
    const c = Math.round(P * f), R = Math.round(size * u), b = Math.max(crest[strip.wrap(c - R)], crest[strip.wrap(c + R)]);
    erase(strip, c - R - 1, b - R - 2, c + R + 1, b);
    for (let k = 0; k <= R; k++) {
      const half = Math.round(R * Math.sqrt(1 - (k / (R + 0.5)) ** 2)), r = b - k;
      strip.fill(c - half, r, c + half, r, 0.2, TEAL);
      for (let q = c - half + 1; q < c + half; q++) {
        const v = cellRand(q * 41 + r, 34);
        if (k < R * 0.42 && v < 0.75) plot(strip, ctx, q, r, k === 0 ? (v < 0.4 ? '|' : '"') : v < 0.2 ? 'o' : v < 0.4 ? '*' : v < 0.6 ? '░' : '▒', 0.6, v < 0.4 && v >= 0.2 ? TAN : GREEN, 0.9);
        else if ((q - c + 2 * k) % 6 === 0) plot(strip, ctx, q, r, '/', 0.45, TEAL, 0.75); else if ((q - c - 2 * k) % 6 === 0) plot(strip, ctx, q, r, '\\', 0.45, TEAL, 0.75);
      }
      plot(strip, ctx, c - half, r, k === R ? '_' : '(', 0.65, TEAL, 0.9); plot(strip, ctx, c + half, r, k === R ? '_' : ')', 0.65, TEAL, 0.9);
    }
    domeLamps.push(strip.wrap(c), b - R - 1);
    plot(strip, ctx, c, b - R - 1, '°', 0.8, TAN, 0.95, 0.3);
  }
  // the big dish on its mount, turned to the sky
  const dc = Math.round(P * 0.45), db = crest[dc], R = Math.round(9 * u), high = Math.round(8 * u), tilt = -0.6;
  line(strip, ctx, dc - 3, db, dc, db - high, 0.65, BLUE, 0.85); line(strip, ctx, dc + 3, db, dc, db - high, 0.65, BLUE, 0.85);
  const turnTo = (s, v) => [dc + s * Math.cos(tilt) - v * Math.sin(tilt), db - high - (s * Math.sin(tilt) + v * Math.cos(tilt))];
  for (let s = -R; s < R; s++) { const [x0, y0] = turnTo(s, (s * s) / (1.5 * R)), [x1, y1] = turnTo(s + 1, ((s + 1) ** 2) / (1.5 * R)); line(strip, ctx, x0, y0, x1, y1, 0.7, BLUE, 0.9); }
  const [fx, fy] = turnTo(0, R * 0.7);
  for (const s of [-R * 0.6, R * 0.6]) { const [x, y] = turnTo(s, (s * s) / (1.5 * R)); line(strip, ctx, x, y, fx, fy, 0.45, BLUE, 0.7); }
  feed = { c: Math.round(fx), r: Math.round(fy) };
  const keep = [0.2, 0.45, 0.68].map((f) => Math.round(P * f));
  scatter(strip, 71, Math.round(30 * u), Math.round(52 * u), (c, n, rnd) => {
    if (keep.some((k) => Math.abs(k - c) < Math.round(22 * u))) return;
    const b = crest[c], h = Math.round((20 + 10 * rnd) * u);
    if (n % 3 === 0) greenhouse(strip, ctx, c, b, Math.round((26 + 12 * rnd) * u), h);
    else if (n % 3 === 1) coolingTower(strip, ctx, c, b, Math.round((11 + 4 * rnd) * u), Math.round((30 + 8 * rnd) * u));
    else panels(strip, ctx, c, b, Math.round(5 * u) + 2, n);
  });
  scatter(strip, 37, Math.round(54 * u), Math.round(96 * u), (c, n, rnd) => {
    const h = Math.round((36 + 12 * rnd) * u), b = crest[c];
    for (let r = b - h; r <= b; r++) plot(strip, ctx, c, r, r > b - 2 ? '▲' : '|', 0.7, TAN, 0.85);
    plot(strip, ctx, c + 1, b - h, '■', 0.7, TAN, 0.9);
    turbines.push({ c, r: b - h, len: Math.max(4, Math.round(13 * u)), ph: rnd * 6.28 });
  });
}

function paintInstitute(strip, ctx) {
  const u = unit(ctx), P = strip.period, base = baseRow(ctx, 0.82);
  const crest = ridge(strip, ctx, { base: base + 2, height: 5 * u, size: 64, seed: 41, ink: 0.55, hue: TEAL, tint: 0.65, solid: 0.24, fade: 26, texture: 0.55, floor: 0.5, glyphs: '.,:;\'"' });
  homes = []; atoms = [];
  const lot = (c, w) => { let b = 0; for (let q = c; q < c + w; q++) b = Math.max(b, crest[strip.wrap(q)]); return b; };
  // a building with windows two cells square, which go to `homes`
  const block = (c, w, h, hue) => {
    const b = lot(c, w), top = b - h;
    strip.fill(c, top, c + w - 1, b + 2, 0.27, hue);
    for (let r = top; r <= b; r++) { plot(strip, ctx, c, r, '|', 0.65, hue, 0.85); plot(strip, ctx, c + w - 1, r, '|', 0.65, hue, 0.85); }
    for (let q = c - 1; q <= c + w; q++) plot(strip, ctx, q, top, '=', 0.65, hue, 0.85);
    for (let r = top + 2; r + 1 < b; r += 4) for (let q = c + 2; q + 1 < c + w - 2; q += 4) {
      const lit = cellRand(q * 71 + r, 47) < 0.6;
      homes.push(strip.wrap(q), r);
      for (let j = 0; j < 4; j++) plot(strip, ctx, q + (j & 1), r + (j >> 1), lit ? '■' : '░', lit ? 0.75 : 0.45, lit ? GREEN : hue, lit ? 0.95 : 0.5, lit ? (ctx.dark ? 0.22 : 0.16) : 0);
    }
    return top;
  };
  // the observatory: a hall under a great dome, with its telescope out of the slit
  const oc = Math.round(P * 0.12), ow = Math.round(36 * u), R = Math.round(13 * u), otop = block(oc, ow, Math.round(11 * u), BLUE), om = oc + (ow >> 1);
  dome(strip, ctx, om, otop, R, BLUE, 0.28, 0.65);
  for (const d of [0, 1]) line(strip, ctx, om + Math.round(R * 0.3) + d, otop - 3 - Math.round(R * 0.5), om + Math.round(R * 0.3) + d - Math.round(R * 0.9), otop - 3 - Math.round(R * 1.5), 0.75, TAN, 0.95, 0.1);
  // the double helix on its plinth: the strands turn in `liveInstitute`
  const hc = Math.round(P * 0.5), hb = crest[hc], tall = Math.round(44 * u);
  sprite(strip, ctx, hc - 5, hb - 2, ['  [=====]  ', ' [=======] ', '[=========]'], { ink: 0.7, hue: TAN, tint: 0.85, solid: 0.3 });
  helix = { c: hc, top: hb - tall, bottom: hb - 3, half: Math.max(3, Math.round(5 * u)) };
  plot(strip, ctx, hc, hb - tall - 1, '◆', 0.8, TAN, 0.95, 0.3);
  // the long laboratory with pipes on its roof, and its column
  const lc = Math.round(P * 0.7), lw = Math.round(54 * u), ltop = block(lc, lw, Math.round(12 * u), TAN);
  for (let q = lc + 2; q < lc + lw - 2; q++) { plot(strip, ctx, q, ltop - 2, (q - lc) % 9 === 4 ? 'o' : '=', 0.65, TEAL, 0.9); if ((q - lc) % 9 === 1) plot(strip, ctx, q, ltop - 1, '|', 0.6, TEAL, 0.85); }
  const cc = lc + lw + 3, cb = lot(cc - 1, 3), ch = Math.round(36 * u);
  strip.fill(cc - 1, cb - ch, cc + 1, cb + 2, 0.3, TEAL);
  for (let r = cb - ch; r <= cb; r++) { plot(strip, ctx, cc - 1, r, '|', 0.7, TEAL, 0.9); plot(strip, ctx, cc + 1, r, '|', 0.7, TEAL, 0.9); plot(strip, ctx, cc, r, (cb - r) % 5 === 4 ? '=' : '░', 0.55, TEAL, 0.8); if ((cb - r) % 10 === 9) { plot(strip, ctx, cc - 2, r, '-', 0.65, TAN, 0.85); plot(strip, ctx, cc + 2, r, '-', 0.65, TAN, 0.85); plot(strip, ctx, cc + 3, r, '+', 0.65, TAN, 0.85); } }
  plot(strip, ctx, cc, cb - ch - 1, '^', 0.7, TEAL, 0.9);
  column = { c: cc, r: cb - ch - 2 };
  for (let q = lc + lw; q < cc - 1; q++) plot(strip, ctx, q, ltop - 2, '=', 0.65, TEAL, 0.9);
  const zones = [[oc - 3, oc + ow + 3], [hc - 14, hc + 14], [lc - 3, cc + 6]];
  for (let c = 2, n = 0; c < P - 34 * u; n++) {
    const w = Math.round((16 + 16 * cellRand(n, 71)) * Math.max(0.8, u)), zone = zones.find(([a, e]) => c + w > a && c < e);
    if (zone) { c = zone[1] + 2; continue; }
    const top = block(c, w, Math.round((12 + 18 * cellRand(n, 72)) * u), [BLUE, TAN, TEAL][n % 3]), mid = c + (w >> 1);
    if (n % 3 === 0) for (let k = 1; k <= Math.round(7 * u) + 2; k++) plot(strip, ctx, mid, top - k, k === Math.round(7 * u) + 2 ? '◆' : '|', 0.7, BLUE, 0.9, k === Math.round(7 * u) + 2 ? 0.2 : 0);
    else if (n % 3 === 1) sprite(strip, ctx, mid - 3, top - 4, ['(▒▒▒)', ' \\|/ ', '  |  '], { ink: 0.7, hue: TAN, tint: 0.9, solid: 0.26 });
    c += w + 3 + Math.round(9 * cellRand(n, 73));
  }
  // molecules on poles in the open ground
  scatter(strip, 43, Math.round(16 * u) + 4, Math.round(30 * u) + 6, (c, n, rnd) => {
    if ((c > oc - 8 && c < oc + ow + 8) || Math.abs(c - hc) < 12 || (c > lc - 8 && c < cc + 10)) return;
    const b = crest[c], pole = Math.round((6 + 5 * rnd) * u);
    for (let r = b - pole; r <= b; r++) plot(strip, ctx, c, r, '|', 0.65, BLUE, 0.85);
    sprite(strip, ctx, c - 2, b - pole - 3, HEXAGON, { ink: 0.7, hue: HUES[n & 3], tint: 0.9, solid: 0.26 });
    for (const [x, y] of [[-3, -2], [3, -2], [0, -4]]) { atoms.push(strip.wrap(c + x), b - pole + y, n & 3); plot(strip, ctx, c + x, b - pole + y, 'O', 0.75, HUES[(n + 1) & 3], 0.95, 0.15); }
  });
}

function paintWalk(strip, ctx) {
  const u = unit(ctx), P = strip.period;
  walkRow = ctx.ground;
  ground(strip, ctx, { row: walkRow, bumps: 0, seed: 61, ink: 0.6, hue: BLUE, tint: 0.6, solid: 0.3, fade: 12, texture: 0.5, floor: 0.6, glyphs: '.,:-', edge: '=' });
  // the fence: a mesh of hexagons between posts
  for (let c = 0; c < P; c++) {
    const k = c % 6;
    if (c % 18 === 0) { for (let r = walkRow - 4; r < walkRow; r++) plot(strip, ctx, c, r, r === walkRow - 4 ? '▲' : '█', 0.65, TEAL, 0.85); continue; }
    if (k === 1 || k === 2) { plot(strip, ctx, c, walkRow - 4, '_', 0.7, TEAL, 0.85); plot(strip, ctx, c, walkRow - 2, '_', 0.7, TEAL, 0.85); } else if (k === 4 || k === 5) plot(strip, ctx, c, walkRow - 3, '_', 0.7, TEAL, 0.85);
    else { plot(strip, ctx, c, walkRow - 3, k ? '\\' : '/', 0.7, TEAL, 0.85); plot(strip, ctx, c, walkRow - 2, k ? '/' : '\\', 0.7, TEAL, 0.85); plot(strip, ctx, c, walkRow - 1, k ? '\\' : '/', 0.7, TEAL, 0.85); }
  }
  // the wall under the walk: two rows of numbered tiles in blocks of the four accents
  strip.fill(0, walkRow + 3, P - 1, walkRow + 9, 0.34, BLUE);
  for (let row = 0; row < 2; row++) {
    for (let c = 0; c < P; c++) {
      const k = c % 6, n = Math.floor(c / 6), hue = HUES[Math.floor(cellRand(Math.floor((n + row * 3) / (2 + (row ? 3 : 1))), 62 + row) * 4)], y = walkRow + 3 + row * 3;
      strip.fill(c, y, c, y + 2, 0.34, hue);
      plot(strip, ctx, c, y, k ? '-' : '+', 0.6, hue, 0.85);
      if (!k) { plot(strip, ctx, c, y + 1, '|', 0.6, hue, 0.85); plot(strip, ctx, c, y + 2, '|', 0.6, hue, 0.85); } else if (k === 1) plot(strip, ctx, c, y + 1, String(((n * 7 + row * 4) % 9) + 1), 0.75, hue, 0.95, 0.1); else if (k === 3) plot(strip, ctx, c, y + 2, SYMBOLS[(n * 5 + row * 3) % SYMBOLS.length], 0.8, hue, 0.95, 0.15);
    }
  }
  scatter(strip, 81, Math.round(46 * u), Math.round(90 * u), (c, n, rnd) => {
    const h = Math.round((22 + 12 * rnd) * u), hue = HUES[(n + 1) & 3], level = walkRow - Math.round(h * (0.35 + 0.35 * cellRand(n, 82)));
    erase(strip, c - 1, walkRow - h - 3, c + 6, walkRow);
    strip.fill(c, walkRow - h, c + 4, walkRow - 1, 0.24, TEAL);
    for (let r = walkRow - h; r < walkRow; r++) {
      plot(strip, ctx, c, r, '|', 0.7, TEAL, 0.9); plot(strip, ctx, c + 4, r, '|', 0.7, TEAL, 0.9);
      for (let q = c + 1; q < c + 4; q++) { if (r === level) plot(strip, ctx, q, r, '~', 0.8, hue, 1, 0.15); else if (r > level) plot(strip, ctx, q, r, cellRand(q * 31 + r, 83) < 0.5 ? '▒' : '░', 0.65, hue, 0.9); else if ((walkRow - r) % 5 === 0) plot(strip, ctx, q, r, '-', 0.4, TEAL, 0.8); }
    }
    for (let q = c - 1; q <= c + 5; q++) plot(strip, ctx, q, walkRow - h - 1, '=', 0.75, TEAL, 0.9);
    sprite(strip, ctx, c - 1, walkRow, ['[▓▓▓▓▓▓▓]'], { ink: 0.7, hue: TAN, tint: 0.85, solid: 0.3 });
  });
  lamps = [];
  const post = Math.round(29 * u);
  scatter(strip, 65, Math.round(18 * u) + 6, Math.round(32 * u) + 8, (c, n, rnd) => {
    if (n % 3 === 1) {
      // a planter: a box of fronds with a few flowers and reeds
      const w = 7 + Math.round(6 * rnd);
      sprite(strip, ctx, c, walkRow - 2, [`[${'='.repeat(w)}]`, `[${'_'.repeat(w)}]`], { ink: 0.7, hue: TAN, tint: 0.85, solid: 0.3 });
      for (let q = c + 1; q <= c + w; q++) { const h = 2 + Math.floor(cellRand(q, 66 + n) * (4 + 8 * u)); for (let k = 1; k <= h; k++) { const v = cellRand(q * 13 + k, 67); plot(strip, ctx, q, walkRow - 2 - k, k === h ? (v < 0.3 ? '*' : '\'') : v < 0.5 ? '|' : v < 0.8 ? ';' : '"', 0.7, k === h && v < 0.3 ? TAN : GREEN, 0.9, k === h && v < 0.3 ? 0.15 : 0); } }
      return;
    }
    if (n % 6 === 2) { sprite(strip, ctx, c, walkRow - 5, TRIPOD, { ink: 0.8, hue: TAN, tint: 0.95 }); return; }
    if (n % 3 === 2) return;
    // an atom lamp: a nucleus in an orbit on a post
    for (let r = walkRow - post + 2; r < walkRow; r++) plot(strip, ctx, c, r, (walkRow - r) % 8 === 7 ? '+' : '▓', 0.7, BLUE, 0.85);
    sprite(strip, ctx, c - 1, walkRow - 1, ['▓▓▓'], { ink: 0.7, hue: BLUE, tint: 0.85, solid: 0.3 });
    celestial(strip, ctx, { c, r: walkRow - post, radius: 0.5, hue: TAN, hot: ctx.dark ? 0.4 : 0.35, halo: 4 });
    lamps.push(strip.wrap(c), walkRow - post);
  });
}

// rows of characters as an actor of a layer: a space inside a row is an empty cell, so that the actor hides the glyphs under it
function stamp(live, ctx, c, r, rows, ink, hue, tint, hot = 0) {
  rows.forEach((row, k) => {
    const first = row.search(/\S/), last = row.trimEnd().length - 1;
    for (let j = first; first >= 0 && j <= last; j++) { if (row[j] === ' ') live.put(c + j, r + k, ctx.BLANK, 0); else plot(live, ctx, c + j, r + k, row[j], ink, hue, tint, hot); }
  });
}

const glint = () => (glintAge < GLINT_LIFE ? Math.sin((Math.PI * glintAge) / GLINT_LIFE) : 0);

// the ring of the planet glows after a solve
function liveSky(live, ctx) {
  const lit = Math.max(ctx.solved, launchAge < LAUNCH_LIFE ? 1 : 0);
  if (lit < 0.3) return;
  for (let k = 0; k < ring.length; k += 2) plot(live, ctx, ring[k], ring[k + 1], '•', 0.95, HUES[(k >> 3) & 3], 1, 0.5 + 0.2 * Math.sin(ctx.time * 0.8 + k * 0.2));
}

function liveSlits(live, ctx) {
  const near = live.depth > 0.5 ? 1 : 0;
  for (let k = 0; k < slits.length; k += 3) if (slits[k + 2] === near) plot(live, ctx, slits[k], slits[k + 1], '|', 0.8, TAN, 0.95, 0.25 + 0.15 * Math.sin(ctx.time * 0.5 + slits[k]) + 0.5 * glint() + 0.2 * ctx.solved);
}

// the windows come on and go out over minutes, and flare over a typed column; bubbles rise in the glassware
function liveWorks(live, ctx) {
  const t = ctx.time, above = flareAge < FLARE_LIFE ? worksStrip.col(flareX) : -99;
  for (let k = 0; k < panes.length; k += 2) {
    const c = panes[k], r = panes[k + 1];
    if (Math.abs(c - above) < 7) plot(live, ctx, c, r, '■', 0.85, GREEN, 1, 0.7 * (1 - flareAge / FLARE_LIFE));
    else if (ctx.solved < 0.5 && Math.sin(t * DUSK + cellRand(c * 97 + r, 61) * 6.28) < -0.2) plot(live, ctx, c, r, '·', 0.4, BLUE, 0.5);
  }
  flasks.forEach((f, n) => {
    const deep = f.bottom - f.top + 1, wide = f.c1 - f.c0 + 1, hot = 0.15 + (Math.abs(f.mid - above) < 9 ? 0.5 * (1 - flareAge / FLARE_LIFE) : 0) + 0.2 * ctx.solved;
    if (deep < 1) return;
    for (let k = 0; k < Math.min(3, wide); k++) {
      const rise = ctx.still ? cellRand(n, k) * deep : (t * (1.2 + 0.5 * k) + cellRand(n, k) * 20) % deep;
      plot(live, ctx, f.c0 + Math.floor(cellRand(n * 3 + k, Math.floor(t * (1.2 + 0.5 * k) / deep)) * wide), f.bottom - Math.floor(rise), rise > deep * 0.6 ? 'O' : 'o', 0.8, f.hue, 1, hot);
    }
  });
  for (let k = 0; k < tankLights.length; k += 2) plot(live, ctx, tankLights[k], tankLights[k + 1], '•', 0.8, GREEN, 0.95, 0.25 + 0.15 * Math.sin(t * 0.7 + k) + 0.5 * glint());
  if (beacon) plot(live, ctx, beacon.c, beacon.r, '●', 0.85, TAN, 1, 0.3 + 0.25 * Math.sin(t * 1.1) + 0.4 * glint());
}

function liveField(live, ctx) {
  const t = ctx.time;
  for (const m of turbines) {
    plot(live, ctx, m.c, m.r, '●', 0.85, TAN, 0.95, 0.15 + 0.4 * glint());
    for (let k = 0; k < 3; k++) { const a = turn * (0.8 + 0.3 * Math.sin(m.ph)) + m.ph + (k * 6.283) / 3; line(live, ctx, m.c + 1.2 * Math.sin(a), m.r - 1.2 * Math.cos(a), m.c + m.len * Math.sin(a), m.r - m.len * Math.cos(a), 0.8, TAN, 0.9); }
  }
  if (!ctx.still) {
    for (let k = 0; k < vents.length; k += 2) {
      for (let j = 0; j < 6; j++) {
        const age = ((t * 0.7 + j * 1.9 + vents[k] * 0.17) % 10) / 10;
        plot(live, ctx, vents[k] + Math.round(Math.sin(age * 5 + vents[k]) * (1 + 2 * age) + 2 * age), vents[k + 1] - Math.round(age * 10), age < 0.3 ? '°' : age < 0.7 ? '~' : '·', 0.55 * (1 - age), BLUE, 0.4);
      }
    }
  }
  if (feed) plot(live, ctx, feed.c, feed.r, '°', 0.85, GREEN, 1, 0.3 + 0.2 * Math.sin(t * 0.9) + 0.4 * glint());
  for (let k = 0; k < domeLamps.length; k += 2) plot(live, ctx, domeLamps[k], domeLamps[k + 1], '°', 0.8, TAN, 0.95, 0.3 + 0.15 * Math.sin(t * 0.6 + k) + 0.4 * glint());
}

// the helix turns: two strands that cross, joined by rungs; a finished entry sends a pulse down it, a solve lights it rung by rung
function liveInstitute(live, ctx) {
  const t = ctx.time;
  liveSlits(live, ctx);
  for (let k = 0; k < homes.length; k += 2) {
    const c = homes[k], r = homes[k + 1];
    if (ctx.solved < 0.5 && Math.sin(t * DUSK * 1.3 + cellRand(c * 53 + r, 62) * 6.28) < -0.45) for (let j = 0; j < 4; j++) plot(live, ctx, c + (j & 1), r + (j >> 1), '░', 0.45, BLUE, 0.5);
  }
  for (let k = 0; k < atoms.length; k += 3) plot(live, ctx, atoms[k], atoms[k + 1], 'O', 0.8, HUES[(atoms[k + 2] + 1) & 3], 0.95, 0.15 + 0.5 * glint());
  if (column) plot(live, ctx, column.c, column.r, '●', 0.85, GREEN, 1, 0.3 + 0.2 * Math.sin(t * 0.8) + 0.4 * glint());
  if (!helix) return;
  const { c, top, bottom, half } = helix, deep = bottom - top, pulse = spinAge < SPIN_LIFE ? top + (spinAge / SPIN_LIFE) * deep : -99;
  const lit = launchAge < LAUNCH_LIFE ? launchAge / (LAUNCH_LIFE * 0.7) : ctx.solved;
  for (let r = top; r <= bottom; r++) {
    const a = (r - top) * 0.42 + turn * 0.5, x = Math.round(half * Math.sin(a)), front = Math.cos(a) > 0, on = (bottom - r) / deep < lit, near = Math.abs(r - pulse) < 3;
    const hot = (on ? 0.3 : 0.1) + (near ? 0.5 : 0);
    if ((r - top) % 2 === 0) for (let q = -Math.abs(x) + 1; q < Math.abs(x); q++) plot(live, ctx, c + q, r, '-', 0.6, on ? HUES[((r - top) >> 1) & 3] : TAN, on ? 0.95 : 0.7, on || near ? 0.25 : 0);
    plot(live, ctx, c - x, r, front ? '○' : '●', 0.8, GREEN, 0.95, hot);
    plot(live, ctx, c + x, r, front ? '●' : '○', 0.85, TEAL, 0.95, hot);
  }
}

function liveWalk(live, ctx) {
  const t = ctx.time, P = live.period;
  for (let k = 0; k < lamps.length; k += 2) {
    const c = lamps[k], r = lamps[k + 1], a = ctx.still ? 1 : t * 0.9 + k;
    plot(live, ctx, c, r, '●', 0.85, TAN, 1, (ctx.dark ? 0.4 : 0.35) + 0.5 * glint() + 0.2 * ctx.solved);
    plot(live, ctx, c + Math.round(3.2 * Math.cos(a)), r + Math.round(1.6 * Math.sin(a)), '•', 0.85, TEAL, 1, 0.35);
  }
  if (ctx.still) return;
  stamp(live, ctx, Math.floor(P * 0.3 + t * 1.5), walkRow - 4, WALKER[Math.floor(t * 2.4) & 1], 0.85, TAN, 0.95);
  const rc = Math.floor(P * 0.75 - t * 2.1);
  stamp(live, ctx, rc, walkRow - 3, ROVER, 0.85, GREEN, 0.95);
  plot(live, ctx, rc + 1, walkRow - 3, '°', 0.9, TAN, 1, 0.3 + 0.3 * Math.sin(t * 2));
}

// sparks in all four accents from a point: a burst (round) or the plume of the rocket (downward)
function sparks(ctx, x, y, count, plume) {
  const k = ++seq;
  for (let i = 0; i < count; i++) {
    const a = plume ? 1.57 + (cellRand(k + i, 5) - 0.5) * 1.2 : (i / count) * 6.283, v = plume ? 20 + 40 * cellRand(k + i, 3) : (i % 3 ? 62 : 34) + 16 * cellRand(k + i, 3);
    ctx.emit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * (plume ? 1 : 0.8), hue: HUES[plume ? (k + i) & 3 : (k + (i % 3 ? 0 : 2)) & 3], life: 0, spark: true });
  }
}

/**
 * The scene of Science.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'mood-science',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'ridge', depth: 0.12, period: PERIOD.ridge, paint: paintRidge, live: liveSlits },
    { id: 'works', depth: 0.34, period: PERIOD.works, paint: paintWorks, live: liveWorks },
    { id: 'field', depth: 0.6, period: PERIOD.field, paint: paintField, live: liveField },
    { id: 'institute', depth: 0.82, period: PERIOD.institute, paint: paintInstitute, live: liveInstitute },
    { id: 'walk', depth: 1, period: PERIOD.walk, paint: paintWalk, live: liveWalk },
  ],

  lift: (ctx) => [{ r0: ctx.ground - 5, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') {
      flareAge = 0; flareX = Number.isFinite(d.x) ? d.x : ctx.width / 2;
      for (let i = 0; i < 4; i++) { const k = ++seq; ctx.emit({ x: flareX + (cellRand(k, 1) - 0.5) * ctx.cell * 4, y: yOf(ctx, worksRow) - i * ctx.cell * 2, vy: -(46 + 30 * cellRand(k, 2)), ph: cellRand(k, 3) * 6.28, hue: HUES[k & 3], life: 0, big: true }); }
    } else if (kind === 'word') spinAge = 0;
    else if (kind === 'check' || kind === 'reveal') glintAge = 0;
    else if (kind === 'solve') { launchAge = 0; burstAt = 0.5; glintAge = 0; spinAge = 0; }
  },

  busy: () => flareAge < FLARE_LIFE || spinAge < SPIN_LIFE || glintAge < GLINT_LIFE || launchAge < LAUNCH_LIFE || cometAge < COMET_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time, horizon = baseRow(ctx, 0.34);
    flareAge += dt; spinAge += dt; glintAge += dt; launchAge += dt; cometAge += dt;
    turn += dt * (0.5 + (spinAge < SPIN_LIFE ? 5 * Math.sin((Math.PI * spinAge) / SPIN_LIFE) : 0));
    if (!ctx.still && cometAge > COMET_LIFE && t >= cometAt) { cometAge = 0; cometCount++; cometAt = t + COMET_EVERY * (0.7 + 0.6 * cellRand(cometCount, 9)); }
    if (cometAge < COMET_LIFE) {
      // a comet: a head and a long tail that thins, slowly across the sky on a slant
      const p = cometAge / COMET_LIFE, head = -6 + p * (ctx.cols + 50), fade = Math.sin(Math.PI * p);
      for (let k = 0; k < 26; k++) {
        const q = head - k * 1.5;
        plot(layer, ctx, Math.round(q), ctx.top + 2 + Math.round(q * 0.04 + k * 0.12), k ? (k < 8 ? '=' : k < 16 ? '-' : '·') : '●', 0.85 * (1 - k / 26) * fade, k % 2 ? TEAL : TAN, 0.9, k ? 0.25 * (1 - k / 26) : 0.6);
      }
    }
    if (launchAge < LAUNCH_LIFE) {
      // the rocket of a solve: it climbs from behind the ridge and leaves the sky by the top, on a plume
      const p = launchAge / LAUNCH_LIFE, c = Math.round(ctx.cols * (0.86 - 0.1 * p * p)), r = Math.round(horizon - (horizon - ctx.top + 10) * p * p * 1.25);
      ['^', '█', '█', '▼'].forEach((ch, k) => plot(layer, ctx, c, r + k, ch, 0.9, k === 3 ? TEAL : TAN, 1, k === 3 ? 0.7 : 0.3));
      plot(layer, ctx, c - 1, r + 2, '/', 0.9, TAN, 1); plot(layer, ctx, c + 1, r + 2, '\\', 0.9, TAN, 1);
      if (r > ctx.top - 6) sparks(ctx, xOf(ctx, c), yOf(ctx, r + 4), 3, true);
      while (launchAge >= burstAt && burstAt < LAUNCH_LIFE - 0.8) {
        burstAt += 0.22;
        sparks(ctx, ctx.width * (0.05 + 0.75 * cellRand(seq, 1)), yOf(ctx, ctx.top + 3 + Math.round((horizon - ctx.top) * cellRand(seq, 2))), 36, false);
      }
    }
  },

  particles: {
    max: MAX_BUBBLES,
    rate: 5,
    spawn(ctx) {
      const n = ++spawned, f = flasks.length && worksStrip ? flasks[Math.floor(cellRand(n, 1) * flasks.length)] : null, first = spawned <= MAX_BUBBLES;
      const x = f ? worksStrip.x(f.mid) : cellRand(n, 1) * ctx.width, y = f ? yOf(ctx, f.neck) : ctx.height;
      return { x, y: first ? y * cellRand(n, 2) : y, vy: -(8 + 8 * cellRand(n, 3)), ph: cellRand(n, 4) * 6.28, hue: f ? f.hue : TEAL, life: 0 };
    },
    step(p, dt) {
      p.life += dt;
      if (p.spark) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 24 * dt; return p.life < 1.7; }
      p.x += Math.sin(p.life * 0.9 + p.ph) * 6 * dt; p.y += p.vy * dt;
      return p.y > -8 && p.life < 26;
    },
    sprite(p, ctx) {
      if (p.spark) return [p.life < 0.7 ? '●' : p.life < 1.2 ? '*' : '·', 0.9 * (1 - (p.life / 1.7) ** 2), 1, ctx.dark ? 0.25 : 0.3, p.hue];
      if (p.big) return [p.life < 0.6 ? 'O' : 'o', 0.85 * Math.max(0, 1 - p.life / 2.2), 1, ctx.dark ? 0.4 : 0.3, p.hue];
      return [p.life % 3 < 1.5 ? 'o' : '°', 0.5 * Math.min(1, p.life), 0.85, ctx.dark ? 0.1 : 0, p.hue];
    },
  },
};
