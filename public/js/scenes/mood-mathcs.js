// ── mood-mathcs ── a campus of mathematics at night, seen from the side in six layers ─────────────
// One place from the constellations down to a measured kerb. The sky holds stars, a pale moon and
// constellations drawn as graphs: nodes joined by dotted edges. Far back stands a range of sharp peaks with
// an observatory dome and two masts. In front of it lies the campus: halls whose windows are bits, 1 where a
// lamp is lit and 0 where it is not, that flip over minutes; a glass pyramid that is a Sierpinski triangle,
// a big wheel that turns like a unit circle with its radii, a geodesic dome, a block of nine towers sorted by
// height with their ranks, and a clock tower. Nearer is the park: pylons that carry wires in catenaries,
// bare trees that branch in two again and again, lecture halls with windows that light and go dark, and a
// long server hall with rows of slow lamps. In front of
// the park runs a viaduct of round arches with numbered piers, and a train of lit cars crosses it; a lattice
// tower with a beacon and a great branching tree rise beside it through a third of the page. At the front
// lies the walk: a kerb marked like a ruler with digits, lamp posts with diamond lanterns, a pair of
// dividers as a monument, benches, and a low wall whose mosaic is a cellular automaton; a small rover rolls
// along it and a walker passes. Every layer drifts sideways at its own speed, the far ones slowest, and
// wraps. Fireflies drift over the park, and now and then a shooting star crosses the sky. A typed letter
// sets the bits over its column and sends two pulses of light along the wires, a finished entry spins the wheel and runs a wave
// of ones through the windows, Check and Reveal sweep a scan line across the sky, and a solve bursts digits
// in all four accents over the whole sky, lights every constellation and sets every bit; they stay.
// Reduced motion shows the lit campus without drift.
import { cellRand } from '../ascii.js';
import { plot, baseRow, unit, ridge, ground, skyline, scatter, stars, celestial, erase, sprite, xOf, yOf } from './kit.js';

const BLUE = 0.2, GREEN = 0.5, PURPLE = 0.7, TAN = 0.9; // the accents of the day
const HUES = [BLUE, GREEN, PURPLE, TAN];
const PULSE_LIFE = 1.3, WAVE_LIFE = 1.4, SCAN_LIFE = 1.4, SHOW_LIFE = 3.2, STAR_LIFE = 2.6, STAR_EVERY = 46; // seconds
const FLIP = 0.045; // how fast the bits flip (radians a second)
const MAX_FLIES = 50;
const PERIOD = { range: 520, campus: 500, park: 480, viaduct: 440, walk: 400 }; // the least width of each strip in cells
// the constellations: nodes as [column, row] and edges as pairs of nodes
const FIGURES = [
  { nodes: [[0, 6], [7, 0], [15, 5], [22, 1], [30, 6]], edges: [[0, 1], [1, 2], [2, 3], [3, 4]] },
  { nodes: [[0, 0], [13, 2], [10, 9], [2, 8]], edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2]] },
  { nodes: [[8, 0], [3, 4], [13, 4], [0, 8], [5, 8], [11, 8], [16, 8]], edges: [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6]] },
  { nodes: [[7, 0], [14, 5], [11, 10], [3, 10], [0, 5]], edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]] },
  { nodes: [[0, 9], [11, 0], [22, 9], [11, 6]], edges: [[0, 1], [1, 2], [2, 0], [3, 0], [3, 1], [3, 2]] },
];
const BENCH = ['=======', '|-----|', '|     |'];
const WALKER = [[' o ', '/█\\', ' █ ', '/ \\'], [' o ', '/█\\', ' █ ', '| |']];
const ROVER = ['  |° ', '[■■■]', 'o-o-o'];

let seq = 0, spawned = 0, pulseAge = 9, pulseX = 0, waveAge = 9, scanAge = 9, showAge = 9, showAt = 0, starAge = 99, starAt = 16, starCount = 0, turn = 0;
let campusStrip = null, parkStrip = null; // the painted strips of two layers: they place a canvas x on a layer column
let libWin = [], edges = [], beacons = [], bits = [], wheel = null, clock = null, wires = [], racks = [], deckRow = 0, waterRow = 0, parkRow = 0, walkRow = 0, lanterns = [], towerLights = [];

// a straight stroke from (x0, y0) to (x1, y1) in the glyph of its slope; `each` is called for every cell
function line(strip, ctx, x0, y0, x1, y1, ink, hue, tint, each) {
  const dx = x1 - x0, dy = y1 - y0, n = Math.max(1, Math.round(Math.max(Math.abs(dx), Math.abs(dy))));
  const ch = Math.abs(dx) > 2.4 * Math.abs(dy) ? '_' : Math.abs(dy) > 2.4 * Math.abs(dx) ? '|' : dx * dy < 0 ? '/' : '\\';
  for (let k = 0; k <= n; k++) {
    const c = Math.round(x0 + (dx * k) / n), r = Math.round(y0 + (dy * k) / n);
    plot(strip, ctx, c, r, ch, ink, hue, tint);
    each?.(c, r);
  }
}

function paintSky(strip, ctx) {
  const horizon = baseRow(ctx, 0.12), u = unit(ctx);
  stars(strip, ctx, { r0: ctx.top, r1: horizon - 2, density: 0.03, seed: 3, ink: 0.45, hue: BLUE });
  edges = [];
  scatter(strip, 5, 36, 62, (c, n, rnd) => {
    const f = FIGURES[n % FIGURES.length], r0 = ctx.top + 1 + Math.round(rnd * Math.max(1, horizon - ctx.top - 16));
    erase(strip, c - 1, r0 - 1, c + 32, r0 + 11);
    for (const [a, b] of f.edges) {
      const [x0, y0] = f.nodes[a], [x1, y1] = f.nodes[b], len = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let k = 1; k < len; k++) { const q = c + Math.round(x0 + ((x1 - x0) * k) / len), r = r0 + Math.round(y0 + ((y1 - y0) * k) / len); edges.push(strip.wrap(q), r, n & 3); plot(strip, ctx, q, r, '·', 0.9, BLUE, 0.9); }
    }
    f.nodes.forEach(([x, y], k) => plot(strip, ctx, c + x, r0 + y, k % 2 ? '+' : '*', 0.95, TAN, 1, ctx.dark ? 0.7 : 0.5));
  });
  const mc = Math.round(ctx.cols * 0.72), mr = ctx.top + 5;
  erase(strip, mc - 13, mr - 8, mc + 13, mr + 8);
  celestial(strip, ctx, { c: mc, r: mr, radius: Math.round(4 * u), hue: TAN, hot: ctx.dark ? 0.25 : 0.35, glyph: '○', halo: 6 });
}

function paintRange(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.12), P = strip.period;
  const crest = ridge(strip, ctx, { base: base + 2, height: 13 * u, size: 30, seed: 11, ink: 0.42, hue: BLUE, tint: 0.6, solid: 0.16, fade: 28, texture: 0.4, glyphs: ':.·\'' });
  // sharp peaks on the range, each with a cap of snow
  scatter(strip, 12, 22, 58, (c, n, rnd) => {
    const h = Math.round((5 + 8 * rnd) * u), lean = 1 + cellRand(n, 13);
    for (let k = 0; k <= h + 6; k++) {
      const left = Math.round(k * lean), right = Math.round(k * (3 - lean)), r = crest[c] - h + k;
      strip.fill(c - left, r, c + right, r, 0.16, BLUE);
      plot(strip, ctx, c - left, r, k ? '/' : '^', 0.45, BLUE, 0.6); if (k) plot(strip, ctx, c + right, r, '\\', 0.45, BLUE, 0.6);
      for (let q = c - left + 1; q < c + right; q++) if (k < h * 0.4) plot(strip, ctx, q, r, '^', 0.45, TAN, 0.5); else if (cellRand(q * 31 + r, 14) < 0.3) plot(strip, ctx, q, r, ':', 0.35, BLUE, 0.5);
    }
  });
  beacons = [];
  for (const [f, tall] of [[0.16, 9], [0.61, 7]]) {
    const c = Math.round(P * f), h = Math.round(tall * u), b = crest[c];
    for (let k = 1; k <= h; k++) plot(strip, ctx, c, b - k, k % 3 ? '|' : '+', 0.5, BLUE, 0.6);
    beacons.push(c, b - h - 1);
  }
  const oc = Math.round(P * 0.4), ob = crest[oc];
  sprite(strip, ctx, oc - 3, ob - 4, ['  ___  ', ' /  |\\ ', '|   | |', '|_____|', '|__■__|'], { ink: 0.5, hue: TAN, tint: 0.7, solid: 0.18 });
}

// a hall of the campus: walls, a roof by kind (0 flat with a rail, 1 stepped, 2 a sawtooth), and windows that are bits
function hall(strip, ctx, c, base, w, h, kind, hue) {
  const top = base - h, c1 = c + w - 1;
  strip.fill(c, top, c1, base + 1, 0.22, hue);
  for (let r = top; r <= base; r++) { plot(strip, ctx, c, r, '|', 0.55, hue, 0.75); plot(strip, ctx, c1, r, '|', 0.55, hue, 0.75); }
  for (let q = c; q <= c1; q++) plot(strip, ctx, q, top, kind === 0 && (q - c) % 2 ? '=' : '_', 0.55, hue, 0.75);
  if (kind === 1 && w > 6) {
    const inset = Math.max(2, w >> 2), step = Math.max(2, h >> 2);
    strip.fill(c + inset, top - step, c1 - inset, top - 1, 0.22, hue);
    for (let q = c + inset; q <= c1 - inset; q++) plot(strip, ctx, q, top - step, '_', 0.55, hue, 0.75);
    for (let r = top - step + 1; r <= top; r++) { plot(strip, ctx, c + inset, r, '|', 0.55, hue, 0.75); plot(strip, ctx, c1 - inset, r, '|', 0.55, hue, 0.75); }
    for (let k = 1; k <= 3; k++) plot(strip, ctx, c + (w >> 1), top - step - k, k === 3 ? '·' : '|', 0.55, TAN, 0.8, k === 3 ? 0.3 : 0);
  } else if (kind === 2) {
    for (let q = c; q < c1; q += 3) { strip.fill(q, top - 2, q + 2, top - 1, 0.22, hue); plot(strip, ctx, q, top - 2, '|', 0.55, hue, 0.75); plot(strip, ctx, q + 1, top - 2, '\\', 0.55, hue, 0.75); plot(strip, ctx, q, top - 1, '|', 0.55, hue, 0.75); plot(strip, ctx, q + 2, top - 1, '\\', 0.55, hue, 0.75); }
  }
  for (let r = top + 2; r < base; r += 2) {
    for (let q = c + 2; q <= c1 - 2; q += 2) {
      const lit = cellRand(q * 131 + r, 27) < 0.5;
      if (lit) bits.push(strip.wrap(q), r);
      plot(strip, ctx, q, r, lit ? '1' : '0', lit ? 0.7 : 0.4, lit ? TAN : hue, lit ? 0.9 : 0.5, lit ? (ctx.dark ? 0.2 : 0.15) : 0);
    }
  }
}

// the glass pyramid: a Sierpinski triangle of `rows` rows, which is a power of two
function pyramid(strip, ctx, mid, base, rows) {
  erase(strip, mid - rows - 2, base - rows - 1, mid + rows + 1, base);
  for (let k = 0; k < rows; k++) {
    const r = base - rows + 1 + k;
    strip.fill(mid - k - 1, r, mid + k, r, 0.24, PURPLE);
    for (let j = 0; j <= k; j++) {
      if (j & (k - j)) continue;
      const q = mid - k + 2 * j - 1;
      plot(strip, ctx, q, r, '/', 0.65, PURPLE, 0.9, k < 2 ? 0.2 : 0); plot(strip, ctx, q + 1, r, '\\', 0.65, PURPLE, 0.9, k < 2 ? 0.2 : 0);
    }
  }
}

// the big wheel: an A frame, a rim and a hub; its radii and cabins turn in `liveCampus`
function bigWheel(strip, ctx, cx, base, R) {
  const cy = base - R - 3;
  erase(strip, cx - R - 2, cy - R - 1, cx + R + 2, base);
  line(strip, ctx, cx, cy, cx - R * 0.55, base, 0.6, TAN, 0.85); line(strip, ctx, cx, cy, cx + R * 0.55, base, 0.6, TAN, 0.85);
  for (let a = 0; a < 6.283; a += 0.5 / R) plot(strip, ctx, Math.round(cx + R * Math.cos(a)), Math.round(cy + R * Math.sin(a)), '•', 0.7, PURPLE, 0.9);
  sprite(strip, ctx, cx - 3, base - 1, ['[_____]'], { ink: 0.6, hue: TAN, tint: 0.85, solid: 0.24 });
  wheel = { cx, cy, R };
}

function paintCampus(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.34), P = strip.period;
  campusStrip = strip;
  const crest = ground(strip, ctx, { row: base + 1, bumps: 1, size: 30, seed: 21, ink: 0.5, hue: BLUE, tint: 0.6, solid: 0.2, fade: 30, texture: 0.5, floor: 0.4, glyphs: '.,·:' });
  bits = [];
  for (let c = 0, n = 0; c < P - 6; n++) {
    const w = Math.round((8 + 9 * cellRand(n, 22)) * u), h = Math.round((7 + 17 * cellRand(n, 23)) * u);
    hall(strip, ctx, c, crest[c], w, h, Math.floor(cellRand(n, 24) * 3), n % 5 === 3 ? GREEN : BLUE);
    c += w + Math.round(4 * cellRand(n, 25));
  }
  pyramid(strip, ctx, Math.round(P * 0.09), base, u > 0.85 ? 16 : 8);
  bigWheel(strip, ctx, Math.round(P * 0.3), base, Math.round(13 * u));
  // the geodesic dome on its drum
  const dc = Math.round(P * 0.52), R = Math.round(11 * u);
  erase(strip, dc - R - 2, base - R - 4, dc + R + 2, base);
  for (let k = 0; k <= R; k++) {
    const half = Math.round(R * Math.sqrt(1 - (k / (R + 0.5)) ** 2)), r = base - 3 - k;
    strip.fill(dc - half, r, dc + half, r, 0.24, GREEN);
    for (let q = dc - half + 1; q < dc + half; q++) plot(strip, ctx, q, r, (q + r) % 2 ? '/' : '\\', 0.5, GREEN, 0.8);
    plot(strip, ctx, dc - half, r, k === R ? '_' : '(', 0.65, GREEN, 0.9); plot(strip, ctx, dc + half, r, k === R ? '_' : ')', 0.65, GREEN, 0.9);
  }
  sprite(strip, ctx, dc - R, base - 2, [`|${'='.repeat(2 * R - 1)}|`, `|${' ■'.repeat(R - 1)} |`, `|${'_'.repeat(2 * R - 1)}|`], { ink: 0.6, hue: GREEN, tint: 0.85, solid: 0.24 });
  // nine towers sorted by height, each with its rank
  const bc = Math.round(P * 0.7), bw = Math.max(3, Math.round(4 * u));
  erase(strip, bc - 1, base - Math.round(28 * u), bc + 9 * bw + 1, base);
  for (let k = 0; k < 9; k++) {
    const h = Math.round((5 + 2.3 * k + 1.5 * cellRand(k, 26)) * u), c = bc + k * bw, top = base - h;
    strip.fill(c, top, c + bw - 1, base + 1, 0.24, PURPLE);
    for (let r = top; r <= base; r++) { plot(strip, ctx, c, r, '|', 0.6, PURPLE, 0.85); if (r > top + 1 && r % 2) { bits.push(strip.wrap(c + 1), r); plot(strip, ctx, c + 1, r, '1', 0.7, TAN, 0.9, 0.15); } }
    for (let q = c; q < c + bw; q++) plot(strip, ctx, q, top, '_', 0.6, PURPLE, 0.85);
    plot(strip, ctx, c + (bw >> 1), top - 1, String(k + 1), 0.7, TAN, 0.9, 0.2);
  }
  // the clock tower
  const tc = Math.round(P * 0.88), tw = Math.max(5, Math.round(7 * u) | 1), th = Math.round(29 * u), mid = tc + (tw >> 1);
  erase(strip, tc - 1, base - th - 8, tc + tw, base);
  strip.fill(tc, base - th, tc + tw - 1, base + 1, 0.24, TAN);
  for (let r = base - th; r <= base; r++) { plot(strip, ctx, tc, r, '|', 0.6, TAN, 0.85); plot(strip, ctx, tc + tw - 1, r, '|', 0.6, TAN, 0.85); if ((base - r) % 5 === 4) for (let q = tc + 1; q < tc + tw - 1; q++) plot(strip, ctx, q, r, '-', 0.45, TAN, 0.7); }
  for (let k = 0; k <= tw >> 1; k++) { strip.fill(tc + k, base - th - 1 - k, tc + tw - 1 - k, base - th - 1 - k, 0.24, TAN); plot(strip, ctx, tc + k, base - th - 1 - k, '/', 0.6, TAN, 0.85); plot(strip, ctx, tc + tw - 1 - k, base - th - 1 - k, k === tw >> 1 ? '^' : '\\', 0.6, TAN, 0.85); }
  plot(strip, ctx, mid, base - th - 2 - (tw >> 1), '|', 0.6, TAN, 0.85);
  clock = { c: mid, r: base - th + 3 };
  for (const [x, y, ch] of [[-1, -1, '/'], [0, -1, '-'], [1, -1, '\\'], [-1, 0, '|'], [1, 0, '|'], [-1, 1, '\\'], [0, 1, '-'], [1, 1, '/']]) plot(strip, ctx, mid + x, clock.r + y, ch, 0.7, PURPLE, 0.9, 0.15);
}

// a bare tree that splits in two at every branch; its tips carry a bud
function branch(strip, ctx, x, y, len, ang, depth, seed, hue) {
  const x1 = x + Math.sin(ang) * len, y1 = y - Math.cos(ang) * len;
  line(strip, ctx, x, y, x1, y1, 0.5 + 0.06 * depth, depth > 1 ? TAN : hue, 0.8);
  if (!depth) { plot(strip, ctx, Math.round(x1), Math.round(y1), seed % 3 ? 'o' : '*', 0.7, seed % 3 ? hue : PURPLE, 0.95, 0.12); return; }
  const spread = 0.4 + 0.22 * cellRand(seed, depth);
  branch(strip, ctx, x1, y1, len * 0.72, ang - spread, depth - 1, seed * 2 + 1, hue);
  branch(strip, ctx, x1, y1, len * 0.72, ang + spread * 0.9, depth - 1, seed * 2 + 2, hue);
}

// a lattice tower that tapers from `half` cells at its foot to a point, with cross arms of the given half widths at shares of its height
function lattice(strip, ctx, c, base, h, half, arms, hue) {
  for (let k = 0; k <= h; k++) {
    const w = Math.round(half * (1 - k / h) ** 1.5), r = base - k;
    if (w === 0) { plot(strip, ctx, c, r, '|', 0.65, hue, 0.85); continue; }
    plot(strip, ctx, c - w, r, '/', 0.65, hue, 0.85); plot(strip, ctx, c + w, r, '\\', 0.65, hue, 0.85);
    if (k % 3 === 0) for (let q = c - w + 1; q < c + w; q++) plot(strip, ctx, q, r, '-', 0.5, hue, 0.75);
    else if (w > 1) plot(strip, ctx, c + ((k % 2 ? 1 : -1) * (w - 1)) % w, r, k % 2 ? '\\' : '/', 0.45, hue, 0.7);
  }
  for (const [share, reach] of arms) {
    const r = base - Math.round(h * share);
    for (let q = -reach; q <= reach; q++) plot(strip, ctx, c + q, r, q === 0 ? '+' : '=', 0.65, hue, 0.85);
    plot(strip, ctx, c - reach, r + 1, '\'', 0.6, TAN, 0.8); plot(strip, ctx, c + reach, r + 1, '\'', 0.6, TAN, 0.8);
  }
}

function paintPark(strip, ctx) {
  const u = unit(ctx), P = strip.period;
  parkStrip = strip;
  parkRow = baseRow(ctx, 0.6);
  const crest = ridge(strip, ctx, { base: parkRow + 1, height: 5 * u, size: 60, seed: 31, ink: 0.55, hue: GREEN, tint: 0.65, solid: 0.22, fade: 34, texture: 0.55, floor: 0.45, glyphs: '.,;\'":' });
  wires = []; racks = [];
  libWin = skyline(strip, ctx, { base: crest, seed: 77, width: [Math.round(14 * u), Math.round(26 * u)], height: [Math.round(12 * u), Math.round(26 * u)], gap: [12, 30], roofs: ['pitched', 'stepped', 'flat'], ink: 0.55, hue: PURPLE, tint: 0.75, solid: 0.24, window: { hue: TAN, lit: 0.5, hot: ctx.dark ? 0.2 : 0.15, pitch: 2 } }).windows;
  const tall = Math.round(27 * u), reach = Math.max(3, Math.round(5 * u)), pylons = [];
  scatter(strip, 33, Math.round(58 * u), Math.round(92 * u), (c) => pylons.push(c));
  pylons.forEach((c, k) => {
    const b = crest[c], next = pylons[(k + 1) % pylons.length] + (k + 1 === pylons.length ? P : 0), nb = crest[strip.wrap(next)];
    for (const [share, side] of [[0.92, reach - 1], [0.74, reach]]) {
      const x0 = c + side, x1 = next - side, y0 = b - Math.round(tall * share) + 1, y1 = nb - Math.round(tall * share) + 1, sag = (x1 - x0) * 0.13;
      for (let q = x0; q <= x1; q++) {
        const t = (q - x0) / (x1 - x0), y = (v) => y0 + (y1 - y0) * v + sag * 4 * v * (1 - v), r = Math.round(y(t)), d = y(t + 0.01) - y(t - 0.01);
        wires.push(strip.wrap(q), r);
        plot(strip, ctx, q, r, d * (x1 - x0) > 60 ? '\\' : d * (x1 - x0) < -60 ? '/' : '_', 0.65, TAN, 0.85);
      }
    }
  });
  // the trees between the pylons, and the server hall
  const hallAt = Math.round(P * 0.44), hw = Math.round(46 * u), hh = Math.round(9 * u);
  scatter(strip, 35, Math.round(16 * u), Math.round(34 * u), (c, n, rnd) => {
    if (c > hallAt - 6 && c < hallAt + hw + 6) return;
    const h = (11 + 9 * rnd) * u;
    branch(strip, ctx, c, crest[c], h * 0.36, (cellRand(n, 36) - 0.5) * 0.2, u > 0.8 ? 4 : 3, 40 + n, n % 2 ? GREEN : BLUE);
  });
  const hb = Math.max(crest[strip.wrap(hallAt)], crest[strip.wrap(hallAt + hw)]);
  erase(strip, hallAt - 1, hb - hh - 3, hallAt + hw, hb);
  strip.fill(hallAt, hb - hh, hallAt + hw - 1, hb + 2, 0.26, BLUE);
  for (let q = hallAt; q < hallAt + hw; q++) { plot(strip, ctx, q, hb - hh, '=', 0.6, BLUE, 0.85); if ((q - hallAt) % 6 < 3) plot(strip, ctx, q, hb - hh - 1, '_', 0.55, BLUE, 0.8); }
  for (let r = hb - hh; r <= hb; r++) { plot(strip, ctx, hallAt, r, '|', 0.6, BLUE, 0.85); plot(strip, ctx, hallAt + hw - 1, r, '|', 0.6, BLUE, 0.85); }
  for (let r = hb - hh + 2; r < hb; r += 2) for (let q = hallAt + 2; q < hallAt + hw - 2; q++) { if ((q - hallAt) % 5 === 0) plot(strip, ctx, q, r, '|', 0.45, BLUE, 0.7); else { racks.push(strip.wrap(q), r); plot(strip, ctx, q, r, '·', 0.5, BLUE, 0.6); } }
  pylons.forEach((c) => lattice(strip, ctx, c, crest[c], tall, Math.max(2, Math.round(4 * u)), [[0.92, reach - 1], [0.74, reach]], PURPLE));
}

function paintViaduct(strip, ctx) {
  const u = unit(ctx), P = strip.period;
  waterRow = baseRow(ctx, 0.82) + 2;
  // the canal that the viaduct crosses, with swell that widens toward the near bank
  ground(strip, ctx, { row: waterRow, bumps: 0, seed: 41, ink: 0.55, hue: BLUE, tint: 0.75, solid: 0.26, foot: 0.6, fade: 30, texture: 0.3, floor: 0.6, glyphs: '-~·-', edge: '~' });
  for (let r = waterRow + 2; r < strip.rows; r += 1 + Math.floor((r - waterRow) / 8)) {
    const near = Math.min(1, (r - waterRow) / (28 * u));
    scatter(strip, 43 + r, 6 + 9 * near, 18 + 22 * near, (c, n, rnd) => { const len = 2 + Math.round((3 + 8 * near) * rnd); for (let j = 0; j < len; j++) plot(strip, ctx, c + j, r, j % 3 === 2 ? '-' : '~', 0.6, BLUE, 0.85, near * 0.08); });
  }
  deckRow = waterRow - Math.round(21 * u);
  const count = Math.round(P / (18 * u)), S = P / count, pier = Math.max(2, Math.round(3 * u)), rad = (S - pier) / 2;
  for (let c = 0; c < P; c++) {
    const pos = c % S, x = pos - pier - rad + 0.5, open = pos >= pier ? deckRow + 2 + Math.round(rad - Math.sqrt(Math.max(0, rad * rad - x * x))) : strip.rows;
    strip.fill(c, deckRow - 1, c, Math.min(open - 1, waterRow + 1), 0.28, PURPLE);
    plot(strip, ctx, c, deckRow - 1, '=', 0.7, PURPLE, 0.9); plot(strip, ctx, c, deckRow, c % 3 ? '▒' : '|', 0.55, PURPLE, 0.8);
    if (pos < pier) {
      for (let r = deckRow + 1; r <= waterRow + 1; r++) plot(strip, ctx, c, r, r > waterRow ? '▓' : pos < 1 || pos >= pier - 1 ? '|' : (r - deckRow) % 4 ? '░' : '=', 0.6, PURPLE, 0.85);
      for (let k = 2; k < 3 + Math.round(7 * u); k++) if ((c + k) % 2) plot(strip, ctx, c, waterRow + k, '╎', 0.6 - 0.04 * k, PURPLE, 0.85); // the pier on the water
      continue;
    }
    for (let r = deckRow + 1; r < open - 1; r++) if ((c + r) % 3 === 0) plot(strip, ctx, c, r, '░', 0.45, PURPLE, 0.7);
    if (open - 1 > deckRow) plot(strip, ctx, c, open - 1, Math.abs(x) < rad * 0.35 ? '_' : x < 0 ? '/' : '\\', 0.65, PURPLE, 0.9);
  }
  for (let k = 0; k < count; k++) plot(strip, ctx, Math.round(k * S) + (pier >> 1), deckRow + 3, String((k % 9) + 1), 0.75, TAN, 0.95, 0.2);
}

// a clipped shrub of the walk in the shape of a solid: 0 a cone, 1 a sphere on a stem, 2 a cube
function topiary(strip, ctx, c, base, size, kind, seed) {
  const cell = (q, r, edge) => { strip.fill(q, r, q, r, 0.32, GREEN); const v = cellRand(q * 37 + r, seed); plot(strip, ctx, q, r, edge || (v < 0.5 ? '░' : v < 0.85 ? '▒' : 'o'), edge ? 0.7 : 0.55, GREEN, edge ? 0.9 : 0.85); };
  if (kind === 0) {
    for (let k = 0; k < size; k++) { const half = Math.round(k * 0.42), r = base - size + k; if (!half) { cell(c, r, '^'); continue; } for (let q = c - half; q <= c + half; q++) cell(q, r, q === c - half ? '/' : q === c + half ? '\\' : ''); }
  } else if (kind === 1) {
    const R = Math.max(2, Math.round(size * 0.4)), cy = base - 3 - R;
    for (let r = cy - R; r <= cy + R; r++) { const half = Math.round(Math.sqrt(R * R - (r - cy) ** 2) + 0.3); for (let q = c - half; q <= c + half; q++) cell(q, r, q === c - half ? '(' : q === c + half ? ')' : ''); }
    for (let r = cy + R + 1; r <= base; r++) plot(strip, ctx, c, r, '|', 0.7, TAN, 0.85);
  } else {
    const half = Math.round(size * 0.45), top = base - Math.round(size * 0.7);
    for (let r = top; r <= base; r++) for (let q = c - half; q <= c + half; q++) cell(q, r, q === c - half ? '[' : q === c + half ? ']' : r === top ? '=' : '');
  }
}

function paintWalk(strip, ctx) {
  const u = unit(ctx), P = strip.period;
  walkRow = ctx.ground;
  ground(strip, ctx, { row: walkRow, bumps: 0, seed: 61, ink: 0.6, hue: BLUE, tint: 0.6, solid: 0.3, fade: 12, texture: 0.5, floor: 0.6, glyphs: '.,:-', edge: '_' });
  // the kerb is a ruler: a tick on every fifth cell, a long one with its digit on every tenth
  for (let c = 0; c < P; c++) {
    if (c % 10 === 0) { plot(strip, ctx, c, walkRow, '|', 0.75, TAN, 0.9); plot(strip, ctx, c, walkRow + 1, '|', 0.75, TAN, 0.9); plot(strip, ctx, c + 1, walkRow + 1, String(((c / 10) % 9) + 1), 0.75, TAN, 0.95, 0.15); } else if (c % 5 === 0) plot(strip, ctx, c, walkRow, '|', 0.65, TAN, 0.85);
  }
  // the wall: eight generations of the automaton of rule 30, from seeded cells
  let cells = new Uint8Array(P), next = new Uint8Array(P);
  scatter(strip, 63, 9, 70, (c, n, rnd) => { cells[c] = 1; if (rnd < 0.4) for (let j = 1; j < 2 + Math.round(10 * rnd); j++) cells[(c + j) % P] = cellRand(c + j, 64) < 0.5 ? 1 : 0; });
  strip.fill(0, walkRow + 3, P - 1, walkRow + 10, 0.34, PURPLE);
  for (let g = 0; g < 8; g++) {
    for (let c = 0; c < P; c++) if (cells[c]) plot(strip, ctx, c, walkRow + 3 + g, g % 2 ? '■' : '█', 0.7, g < 4 ? PURPLE : BLUE, 0.9, g === 0 ? 0.15 : 0); else if ((c + g) % 4 === 0) plot(strip, ctx, c, walkRow + 3 + g, '·', 0.45, PURPLE, 0.6);
    for (let c = 0; c < P; c++) next[c] = (30 >> ((cells[(c + P - 1) % P] << 2) | (cells[c] << 1) | cells[(c + 1) % P])) & 1;
    [cells, next] = [next, cells];
  }
  lanterns = []; towerLights = [];
  const post = Math.round(30 * u), towerAt = Math.round(P * 0.3), treeAt = Math.round(P * 0.76);
  scatter(strip, 65, Math.round(16 * u) + 6, Math.round(30 * u) + 8, (c, n, rnd) => {
    if (Math.abs(c - towerAt) < 16 * u || Math.abs(c - treeAt) < 16 * u) return;
    if (n % 3) { topiary(strip, ctx, c, walkRow - 1, Math.round((12 + 9 * rnd) * u), n % 3 === 1 ? (n >> 1) % 2 : 2, 66 + n); return; }
    if (n % 12 === 6) {
      // the dividers: two legs from a hinge, with the arc that they draw
      const h = Math.round(36 * u), half = Math.round(9 * u);
      line(strip, ctx, c, walkRow - h, c - half, walkRow - 1, 0.75, TAN, 0.9); line(strip, ctx, c, walkRow - h, c + half, walkRow - 1, 0.75, TAN, 0.9);
      plot(strip, ctx, c, walkRow - h - 1, 'O', 0.8, TAN, 0.95, 0.25); plot(strip, ctx, c, walkRow - h - 2, '|', 0.75, TAN, 0.9);
      for (let q = -half + 2; q <= half - 2; q++) plot(strip, ctx, c + q, walkRow - Math.round(h * 0.45) + Math.round((q * q) / (half * 2.5)), '·', 0.6, PURPLE, 0.85);
      sprite(strip, ctx, c - half - 1, walkRow - 1, [`[${'_'.repeat(2 * half + 1)}]`], { ink: 0.7, hue: BLUE, tint: 0.85, solid: 0.3 });
      return;
    }
    for (let r = walkRow - post + 2; r < walkRow; r++) plot(strip, ctx, c, r, (walkRow - r) % 8 === 7 ? '+' : '▓', 0.7, BLUE, 0.85);
    sprite(strip, ctx, c - 1, walkRow - 1, ['▓▓▓'], { ink: 0.7, hue: BLUE, tint: 0.85, solid: 0.3 });
    plot(strip, ctx, c - 1, walkRow - post + 1, '/', 0.7, BLUE, 0.9); plot(strip, ctx, c + 1, walkRow - post + 1, '\\', 0.7, BLUE, 0.9);
    celestial(strip, ctx, { c, r: walkRow - post, radius: 0.5, hue: TAN, hot: ctx.dark ? 0.4 : 0.35, glyph: '◇', halo: 3.5 });
    lanterns.push(strip.wrap(c), walkRow - post);
    if (n % 2) sprite(strip, ctx, c + 5, walkRow - 3, BENCH, { ink: 0.7, hue: GREEN, tint: 0.85, solid: 0.3 });
  });
  // the lattice tower with its beacon, and the great tree
  const th = Math.round(50 * u);
  lattice(strip, ctx, towerAt, walkRow - 1, th, Math.max(3, Math.round(9 * u)), [[0.55, Math.round(5 * u)], [0.8, Math.round(3 * u)]], TAN);
  for (const share of [1, 0.8, 0.55]) towerLights.push(towerAt, walkRow - 2 - Math.round(th * share));
  branch(strip, ctx, treeAt, walkRow - 1, 13 * u, 0.05, u > 0.8 ? 5 : 4, 7, GREEN);
  for (let r = walkRow - Math.round(13 * u); r < walkRow; r++) { strip.fill(treeAt - 1, r, treeAt + 1, r, 0.3, TAN); plot(strip, ctx, treeAt - 1, r, '|', 0.7, TAN, 0.85); plot(strip, ctx, treeAt, r, '▒', 0.55, TAN, 0.75); plot(strip, ctx, treeAt + 1, r, '|', 0.7, TAN, 0.85); }
}

// rows of characters as an actor of a layer: a space inside a row is an empty cell, so that the actor hides the glyphs under it
function stamp(live, ctx, c, r, rows, ink, hue, tint, hot = 0) {
  rows.forEach((row, k) => {
    const first = row.search(/\S/), last = row.trimEnd().length - 1;
    for (let j = first; first >= 0 && j <= last; j++) { if (row[j] === ' ') live.put(c + j, r + k, ctx.BLANK, 0); else plot(live, ctx, c + j, r + k, row[j], ink, hue, tint, hot); }
  });
}

// the constellations light up at a solve and stay lit
function liveSky(live, ctx) {
  const lit = Math.max(ctx.solved, showAge < SHOW_LIFE ? 1 : 0);
  if (lit < 0.3) return;
  for (let k = 0; k < edges.length; k += 3) plot(live, ctx, edges[k], edges[k + 1], '•', 0.7, HUES[edges[k + 2]], 0.95, 0.2 + 0.15 * Math.sin(ctx.time * 0.8 + k));
}

function liveRange(live, ctx) {
  for (let k = 0; k < beacons.length; k += 2) plot(live, ctx, beacons[k], beacons[k + 1], '•', 0.7, PURPLE, 0.9, 0.25 + 0.2 * Math.sin(ctx.time * 0.9 + k));
}

// the bits flip over minutes; a typed letter sets the ones over its column, a finished entry runs a wave of ones through them; the wheel turns and the clock goes
function liveCampus(live, ctx) {
  const t = ctx.time, front = waveAge < WAVE_LIFE ? campusStrip.col(xOf(ctx, 0) + (waveAge / WAVE_LIFE) * ctx.width) : -1, above = pulseAge < PULSE_LIFE ? campusStrip.col(pulseX) : -99;
  for (let k = 0; k < bits.length; k += 2) {
    const c = bits[k], r = bits[k + 1], d = front < 0 ? 99 : Math.min(Math.abs(c - front), live.period - Math.abs(c - front));
    if (d < 9) plot(live, ctx, c, r, '1', 0.85, TAN, 1, 0.6 * (1 - d / 9));
    else if (Math.abs(c - above) < 6) plot(live, ctx, c, r, '1', 0.85, TAN, 1, 0.7 * (1 - pulseAge / PULSE_LIFE));
    else if (ctx.solved < 0.5 && Math.sin(t * FLIP + cellRand(c * 97 + r, 61) * 6.28) < -0.2) plot(live, ctx, c, r, '0', 0.4, BLUE, 0.5);
  }
  if (wheel) {
    const { cx, cy, R } = wheel;
    plot(live, ctx, cx, cy, '+', 0.8, TAN, 0.95, 0.3);
    for (let k = 0; k < 8; k++) {
      const a = turn + (k * Math.PI) / 4, x = Math.cos(a), y = Math.sin(a);
      for (let q = 2; q < R - 1; q += 2) plot(live, ctx, Math.round(cx + x * q), Math.round(cy + y * q), '·', 0.7, TAN, 0.9);
      plot(live, ctx, Math.round(cx + x * R), Math.round(cy + y * R), '■', 0.8, HUES[k & 3], 0.95, (ctx.dark ? 0.2 : 0.12) + 0.3 * ctx.solved);
    }
  }
  if (clock) {
    const a = (t / 60) * 6.283, x = Math.round(Math.sin(a)), y = -Math.round(Math.cos(a));
    plot(live, ctx, clock.c, clock.r, x && y ? (x * y < 0 ? '/' : '\\') : x ? '-' : '|', 0.85, TAN, 1, 0.3);
  }
}

function livePark(live, ctx) {
  const t = ctx.time, P = live.period;
  for (let k = 0; k < libWin.length; k += 2) if (ctx.solved < 0.5 && Math.sin(t * 0.04 + cellRand(libWin[k] * 71 + libWin[k + 1], 63) * 6.28) < -0.2) plot(live, ctx, libWin[k], libWin[k + 1], '·', 0.4, PURPLE, 0.4);
  for (let k = 0; k < racks.length; k += 2) {
    const v = Math.sin(t * 0.35 + cellRand(racks[k] * 13 + racks[k + 1], 62) * 6.28);
    if (v > 0.2 || ctx.solved > 0.5) plot(live, ctx, racks[k], racks[k + 1], '•', 0.7, HUES[(racks[k] + racks[k + 1]) & 3], 0.9, (ctx.dark ? 0.25 : 0.15) * Math.min(1, v + 0.8));
  }
  if (pulseAge < PULSE_LIFE) {
    const c0 = parkStrip.col(pulseX), reach = pulseAge * 84, fade = 1 - pulseAge / PULSE_LIFE;
    for (let k = 0; k < wires.length; k += 2) {
      const d = Math.min(Math.abs(wires[k] - c0), P - Math.abs(wires[k] - c0));
      if (Math.abs(d - reach) < 4) plot(live, ctx, wires[k], wires[k + 1], '●', 0.85 * fade, k % 4 ? TAN : PURPLE, 1, 0.6 * fade);
    }
  }
}

function liveViaduct(live, ctx) {
  if (ctx.still) return;
  const t = ctx.time, head = Math.floor(live.period * 0.2 + t * 3.4);
  for (let k = 0; k < 6; k++) {
    const c = head - k * 9;
    stamp(live, ctx, c, deckRow - 3, k ? [' ______ ', '[■ ■ ■]-'] : ['  ____▓ ', '[■ ■■■■\\'], 0.85, k ? GREEN : TAN, 0.95);
    if (k) for (const q of [1, 3, 5]) plot(live, ctx, c + q, deckRow - 2, '■', 0.85, TAN, 1, ctx.dark ? 0.3 : 0.2);
    for (let j = 0; j < 3; j++) plot(live, ctx, c + 1 + 2 * j + (Math.floor(t * 2 + j) & 1), waterRow + 2 + j * 2, '-', 0.7, TAN, 0.9, 0.2); // its windows on the water
  }
  plot(live, ctx, head + 8, deckRow - 2, '•', 0.9, TAN, 1, 0.5);
}

function liveWalk(live, ctx) {
  const t = ctx.time, P = live.period;
  for (let k = 0; k < lanterns.length; k += 2) plot(live, ctx, lanterns[k], lanterns[k + 1], '◇', 0.85, TAN, 1, (ctx.dark ? 0.4 : 0.35) + 0.1 * Math.sin(t * 0.6 + k) + 0.2 * ctx.solved);
  for (let k = 0; k < towerLights.length; k += 2) plot(live, ctx, towerLights[k], towerLights[k + 1], k ? '•' : '●', 0.85, k ? PURPLE : TAN, 1, 0.3 + 0.25 * Math.sin(t * 0.9 + k));
  if (ctx.still) return;
  stamp(live, ctx, Math.floor(P * 0.25 + t * 1.5), walkRow - 4, WALKER[Math.floor(t * 2.4) & 1], 0.85, GREEN, 0.95);
  const rc = Math.floor(P * 0.7 - t * 2.2);
  stamp(live, ctx, rc, walkRow - 3, ROVER, 0.85, PURPLE, 0.95);
  plot(live, ctx, rc + 3, walkRow - 3, '°', 0.9, TAN, 1, 0.3 + 0.3 * Math.sin(t * 2));
}

/**
 * The scene of Math & CS.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'mood-mathcs',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'range', depth: 0.12, period: PERIOD.range, paint: paintRange, live: liveRange },
    { id: 'campus', depth: 0.34, period: PERIOD.campus, paint: paintCampus, live: liveCampus },
    { id: 'park', depth: 0.6, period: PERIOD.park, paint: paintPark, live: livePark },
    { id: 'viaduct', depth: 0.82, period: PERIOD.viaduct, paint: paintViaduct, live: liveViaduct },
    { id: 'walk', depth: 1, period: PERIOD.walk, paint: paintWalk, live: liveWalk },
  ],

  lift: (ctx) => [{ r0: ctx.ground - 5, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') { pulseAge = 0; pulseX = Number.isFinite(d.x) ? d.x : ctx.width / 2; }
    else if (kind === 'word') waveAge = 0;
    else if (kind === 'check' || kind === 'reveal') scanAge = 0;
    else if (kind === 'solve') { showAge = 0; showAt = 0; waveAge = 0; }
  },

  busy: () => pulseAge < PULSE_LIFE || waveAge < WAVE_LIFE || scanAge < SCAN_LIFE || showAge < SHOW_LIFE || starAge < STAR_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time, sky = baseRow(ctx, 0.34);
    pulseAge += dt; waveAge += dt; scanAge += dt; showAge += dt; starAge += dt;
    turn += dt * (0.12 + (waveAge < WAVE_LIFE ? 2.4 * Math.sin((Math.PI * waveAge) / WAVE_LIFE) : 0));
    if (!ctx.still && starAge > STAR_LIFE && t >= starAt) { starAge = 0; starCount++; starAt = t + STAR_EVERY * (0.7 + 0.6 * cellRand(starCount, 9)); }
    if (starAge < STAR_LIFE) {
      // a shooting star: a head and a tail that thins, on a slant across the sky
      const p = starAge / STAR_LIFE, c0 = ctx.cols * (0.15 + 0.5 * cellRand(starCount, 7)), head = p * ctx.cols * 0.34;
      for (let k = 0; k < 16; k++) {
        const q = head - k * 1.6;
        if (q >= 0) plot(layer, ctx, Math.round(c0 + q), ctx.top + 1 + Math.round(q * 0.3), k ? (k < 6 ? '-' : '·') : '*', 0.8 * (1 - k / 16) * Math.sin(Math.PI * p), TAN, 0.9, k ? 0.2 * (1 - k / 16) : 0.6);
      }
    }
    if (scanAge < SCAN_LIFE) {
      // the scan line of Check and Reveal: a dashed column that crosses the sky
      const c = Math.round((scanAge / SCAN_LIFE) * ctx.cols), fade = Math.sin((Math.PI * scanAge) / SCAN_LIFE);
      for (let r = ctx.top; r < sky; r++) { plot(layer, ctx, c, r, '╎', 0.8 * fade, GREEN, 0.95, 0.4 * fade); if (r % 3 === 0) plot(layer, ctx, c - 1, r, '·', 0.5 * fade, GREEN, 0.8); }
    }
    while (showAge < SHOW_LIFE - 0.6 && showAge >= showAt) {
      // a burst of digits somewhere in the sky, five a second
      showAt += 0.2;
      const k = ++seq, x = ctx.width * (0.06 + 0.88 * cellRand(k, 1)), y = yOf(ctx, ctx.top + 3 + Math.round((sky - ctx.top) * cellRand(k, 2)));
      for (let i = 0; i < 36; i++) { const a = (i / 36) * 6.283, v = (i % 3 ? 62 : 34) + 16 * cellRand(k + i, 3); ctx.emit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8, hue: HUES[(k + (i % 3 ? 0 : 2)) & 3], life: 0, digit: i & 1 ? '1' : '0' }); }
    }
  },

  particles: {
    max: MAX_FLIES,
    rate: 4,
    spawn(ctx) {
      const n = ++spawned;
      return { x: cellRand(n, 1) * ctx.width, y: yOf(ctx, parkRow - 6 + cellRand(n, 2) * (walkRow - parkRow)), ph: cellRand(n, 3) * 6.28, life: 0, span: 8 + 8 * cellRand(n, 4) };
    },
    step(p, dt) {
      p.life += dt;
      if (p.digit) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 24 * dt; return p.life < 1.7; }
      p.x += Math.sin(p.life * 0.7 + p.ph) * 7 * dt; p.y += Math.cos(p.life * 0.5 + p.ph) * 4 * dt;
      return p.life < p.span;
    },
    sprite(p, ctx) {
      if (p.digit) return [p.life < 1.2 ? p.digit : '·', 0.9 * (1 - (p.life / 1.7) ** 2), 1, ctx.dark ? 0.25 : 0.3, p.hue];
      const glow = Math.sin((Math.PI * p.life) / p.span) * (0.6 + 0.4 * Math.sin(p.life * 2 + p.ph));
      return ['·', 0.6 * glow, 0.9, (ctx.dark ? 0.5 : 0.25) * glow, GREEN];
    },
  },
};
