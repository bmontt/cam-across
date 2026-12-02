// ── mood-world ── an old map, one sheet across the whole page ────────────────────
// The page is the map. Continents with coast lines, brown contour lines, `^` peaks and rivers that run
// from the high ground to the sea stand on a sea of drifting wave marks and elev soundings in digits;
// the date moves the continents. The band is the richest part: a wash of sea, green and ochre land. Down
// the page the land thins to coasts, contours and a hatch of shade; a graticule of faint meridians and
// parallels runs at the pitch of the lattice, very quiet beside the board. A border of ticks runs along the
// four edges inside a ruled frame with a flourish in each corner, a scale bar sits in the bottom corner,
// and a large compass rose in two accents sways on its ring in the roomiest margin (in the band when the
// margins are narrow). Ships and sea monsters rest in open water, and a red dashed route circles the
// board over seven minutes between planted flags, then starts again. Every minute or so a ship crosses the
// foreground sea or a sea monster rises, looks round and sinks. A typed letter drops a pin at its column,
// a finished entry sends the route one leg further, a solve closes the route around the whole map, raises
// every flag, spins the compass once round and throws sparks in all four accents from the route.
import { cellRand } from '../ascii.js';
import { clamp, smooth, plot, picture, eachLive, xOf, yOf } from './kit.js';

const TAU = Math.PI * 2;
const CYCLE = 420; // seconds for the route to circle the board
const SEA = 0.55, STEP = 0.4, BLOB = 300; // sea level of the height field, the height between contour lines, px between continents
const PIN_FALL = 0.35, PIN_LIFE = 1.4, SPIN_LIFE = 2, SPARK_COUNT = 110; // seconds, seconds, seconds, sparks
const SHIP_LIFE = 56, MONSTER_LIFE = 9, EVENT_GAP = 40; // seconds a ship needs to cross, a monster stays, the shortest wait between events
const MAX_WAVES = 700, STILL_SHIP = { kind: 'ship', age: SHIP_LIFE * 0.4 };
const [SEA_K, LAND_K, HIGH_K, CONTOUR_K, COAST_K, PEAK_K] = [0, 1, 2, 3, 4, 5];
const STROKES = ['╌', '\\', '╎', '/'];
const SHIP = ['  |\\  ', '  |_\\ ', '\\_____/'];
const SLOOP = ['  |\\', ' |_\\', '\\___/'];
const MONSTER = ['  __    __     ', ' /  \\  /  \\ __ ', '/    \\/    \\/o )'];
const CORNER = ['◆=~-.', '|\\   ', '~ ◇  ', '-    ', '.    '];
const MIRROR = { '/': '\\', '\\': '/', '(': ')', ')': '(' };

let seed = 0.3, seedKey = 0, built = -1, cols = 0, rows = 0, S = 4;
let terrain = new Uint8Array(0), line = new Uint8Array(0), elev = new Float32Array(0);
let blobs = [], rivers = [], decor = [], waves = [], route = [], stops = [], openLen = 0, lane = null;
let rose = { c: 0, r: 0, R: 4, cells: [] };
let pins = [], boost = 0, boostGoal = 0, spin = 9, lastPhase = 0, event = null, nextEvent = 22, eventCount = 0, struck = 0;
let L = null, X = null;

// the height of the land at a point in canvas px: a few round masses with a rippled coast, falling to sea toward the page's edges
function height(x, y, W, H) {
  let h = 0.05 * Math.sin(x * 0.05 + y * 0.09 + seed * 9) + 0.025 * Math.sin(x * 0.13 - y * 0.12 + seed * 5);
  for (const b of blobs) {
    const dx = (x - b.x) / b.rx, dy = (y - b.y) / b.ry;
    if (dx * dx + dy * dy < 9) h += b.w * Math.exp(-(dx * dx + dy * dy));
  }
  return h - 1.2 * (1 - smooth(0, 90, Math.min(x, W - x, H - y)));
}

// the index in STROKES of the glyph of a line that runs at an angle
function strokeAt(angle) {
  const a = ((angle % Math.PI) + Math.PI) % Math.PI;
  return a < 0.39 || a > 2.75 ? 0 : a < 1.18 ? 1 : a < 1.96 ? 2 : 3;
}

// the glyph of a bold line that runs at an angle: the route
function bold(angle) {
  const a = ((angle % Math.PI) + Math.PI) % Math.PI;
  return a < 0.39 || a > 2.75 ? '=' : a < 1.18 ? '\\' : a < 1.96 ? '|' : '/';
}

// does a box of cells hold open sea only, and is it free of content?
function openSea(c, r, w, h) {
  for (let q = -1; q <= h; q++) for (let j = -1; j <= w; j++) {
    const cc = c + j, rr = r + q;
    if (cc < 1 || rr < X.bottom + 3 || cc >= cols - 1 || rr >= rows - 1 || terrain[rr * cols + cc] !== SEA_K) return false;
  }
  return X.open(c, r) > 0.9 && X.open(c + w, r + h) > 0.9 && X.open(c + w, r) > 0.9 && X.open(c, r + h) > 0.9;
}

// the rivers: a walk downhill from high ground that reaches the sea
function runRivers() {
  rivers = [];
  for (let n = 0; n < 90 && rivers.length < 14; n++) {
    let c = 1 + Math.floor(cellRand(n + seedKey, 41) * (cols - 2)), r = X.top + Math.floor(cellRand(n + seedKey, 42) * (rows - 1 - X.top));
    if (elev[r * cols + c] < SEA + 0.35) continue;
    const walk = [];
    for (let s = 0; s < 160; s++) {
      let best = -1, low = elev[r * cols + c];
      for (let d = 0; d < 8; d++) {
        const cc = c + [1, 1, 0, -1, -1, -1, 0, 1][d], rr = r + [0, 1, 1, 1, 0, -1, -1, -1][d];
        if (cc < 0 || rr < X.top || cc >= cols || rr >= rows) continue;
        const v = elev[rr * cols + cc] - 0.004 * cellRand(s * 8 + d + n, 43);
        if (v < low) { low = v; best = d; }
      }
      if (best < 0) break;
      const dc = [1, 1, 0, -1, -1, -1, 0, 1][best], dr = [0, 1, 1, 1, 0, -1, -1, -1][best];
      walk.push(r * cols + c, STROKES[strokeAt(Math.atan2(dr, dc))]);
      c += dc; r += dr;
      if (elev[r * cols + c] < SEA) { if (walk.length >= 16) rivers.push(walk); break; }
    }
  }
}

// continents, coasts and contour lines from the height field; rivers; resting ships and monsters; the cells of the drifting waves
function build(ctx) {
  const C = ctx.cols, R = ctx.rows, W = ctx.width, H = ctx.height, lo = yOf(ctx, ctx.top);
  blobs = [];
  for (let j = 0; lo + j * BLOB < H + BLOB * 0.4; j++) {
    for (let i = 0; i < Math.ceil(W / BLOB); i++) {
      const k = j * 31 + i + seedKey;
      if (j > 0 && cellRand(k, 30) > 0.66) continue;
      blobs.push({ x: (i + 0.15 + 0.7 * cellRand(k, 31)) * (W / Math.ceil(W / BLOB)), y: lo + (j * 0.9 + 0.1 + 0.4 * cellRand(k, 32)) * BLOB, rx: 90 + 90 * cellRand(k, 33), ry: 70 + 80 * cellRand(k, 34), w: 1.15 + 0.5 * cellRand(k, 35) });
    }
  }
  terrain = new Uint8Array(C * R); line = new Uint8Array(C * R); elev = new Float32Array(C * R);
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) elev[r * C + c] = height(ctx.lines[0] + c * ctx.cell, ctx.lines[1] + r * ctx.cell, W, H);
  const fg = ctx.ground - 2;
  for (let r = 0; r < R; r++) {
    for (let c = 0; c < C; c++) {
      const i = r * C + c, h = elev[i];
      const gx = c > 0 && c < C - 1 ? elev[i + 1] - elev[i - 1] : 0, gy = r > 0 && r < R - 1 ? elev[i + C] - elev[i - C] : 0, slope = Math.hypot(gx, gy) / 2;
      line[i] = strokeAt(Math.atan2(gx, -gy));
      const level = (h - SEA) / STEP, off = Math.abs(level - Math.round(level)) * STEP, shore = Math.abs(h - SEA) < slope * 0.6;
      terrain[i] = r >= fg ? SEA_K : shore ? COAST_K : h < SEA ? SEA_K : h > SEA + 0.55 ? (cellRand(i, 3) < 0.07 ? PEAK_K : off < slope * 0.5 ? CONTOUR_K : HIGH_K) : off < slope * 0.5 ? CONTOUR_K : LAND_K;
    }
  }
}

// the compass rose, the route round the board with the flags at its stops, the resting ships and monsters, and the cells of the waves
function place(ctx) {
  built = ctx.layout; cols = ctx.cols; rows = ctx.rows; S = ctx.square; X = ctx;
  if (terrain.length !== cols * rows) build(ctx);
  const { left, right } = ctx.margins, G = ctx.ground, B = ctx.bottom, zone = ctx.free[0] ?? { c0: Math.floor(cols * 0.3), c1: Math.floor(cols * 0.7), r0: ctx.top, r1: B };
  const wl = left.c1 - left.c0 + 1, wr = right.c1 - right.c0 + 1, wide = Math.max(wl, wr);
  // the rose: large in the roomiest margin, otherwise small in the band
  if (wide >= 24) {
    const m = wl >= wr ? left : right;
    rose.R = clamp(Math.floor(wide / 2) - 3, 6, 12);
    rose.c = (m.c0 + m.c1) >> 1; rose.r = G - rose.R - 7;
  } else {
    const tall = zone.r1 - zone.r0 + 1;
    rose.R = clamp(Math.floor((tall - 2) / 2), 2, 5);
    rose.c = Math.max(zone.c1 - rose.R - 2, zone.c0 + rose.R); rose.r = zone.r0 + (tall >> 1);
  }
  rose.cells = [];
  for (let r = rose.r - rose.R - 2; r <= rose.r + rose.R + 2; r++) for (let c = rose.c - rose.R - 2; c <= rose.c + rose.R + 2; c++) if (r >= 0 && c >= 0 && c < cols && r < rows && (c - rose.c) ** 2 + (r - rose.r) ** 2 <= (rose.R + 1.5) ** 2) rose.cells.push(r * cols + c);
  // the route round the board
  const lc = wl > 0 ? (left.c0 + left.c1) >> 1 : 3, rc = wr > 0 ? (right.c0 + right.c1) >> 1 : cols - 4, mid = cols >> 1, midRow = (B + G) >> 1;
  const pts = [[zone.c0 + 3, zone.r0 + 4], [(zone.c0 + zone.c1) >> 1, zone.r0 + 2], [zone.c1 - 4, zone.r0 + 4], [rc, B + 8], [rc, midRow], [rc, G - 5], [mid, G + 2], [lc, G - 5], [lc, midRow], [lc, B + 10], [zone.c0 + 3, zone.r0 + 4]];
  route = []; stops = [{ c: pts[0][0], r: pts[0][1], at: 0 }];
  for (let k = 0; k < pts.length - 1; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[k + 1], n = Math.max(Math.ceil(Math.hypot(bx - ax, by - ay)), 1), ch = bold(Math.atan2(by - ay, bx - ax));
    let last = -1;
    for (let s = 0; s < n; s++) {
      const u = s / n, c = Math.round(ax + (bx - ax) * u), r = Math.round(ay + (by - ay) * u + Math.sin(u * Math.PI) * (k % 2 ? 1.4 : -1.4)), i = r * cols + c;
      if (r < 0 || r >= rows || c < 0 || c >= cols || i === last) continue;
      last = i;
      if (s % 3 !== 2) route.push({ i, ch });
    }
    stops.push({ c: bx, r: by, at: route.length });
    if (k === pts.length - 3) openLen = route.length;
  }
  stops.pop();
  runRivers();
  // the ships and the sea monsters that rest in open water
  decor = [];
  const kinds = [SHIP, MONSTER, SLOOP, SHIP, MONSTER, SLOOP];
  for (let n = 0, k = 0; n < 160 && decor.length < kinds.length; n++) {
    const art = kinds[decor.length], w = art[0].length + 1, h = art.length, c = 2 + Math.floor(cellRand(n + seedKey, 51) * (cols - 6 - w)), r = B + 4 + Math.floor(cellRand(n + seedKey, 52) * (G - B - 8));
    if (openSea(c, r, w, h) && !decor.some((d) => Math.abs(d.c - c) < 22 && Math.abs(d.r - r) < 8) && (c + w < rose.c - rose.R - 3 || c > rose.c + rose.R + 3 || Math.abs(r - rose.r) > rose.R + 4)) decor.push({ art, c, r, hue: k++ });
  }
  // the cells of the drifting wave marks: open sea that the static picture leaves blank
  waves = [];
  for (let r = ctx.top; r < rows && waves.length < MAX_WAVES; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const i = r * cols + c;
      if (terrain[i] !== SEA_K || c % (2 * S) === 0 || r % (2 * S) === 0 || ctx.open(c, r) < 0.5) continue;
      if (cellRand(i, 8) < (r <= B ? 0.11 : 0.022) && waves.length < MAX_WAVES) waves.push(i);
    }
  }
  lane = { r: clamp(G + 3, G, ctx.page.r1 - 2) };
}

// one cell of the static map: sea wash and graticule, land shade, coasts, contours, peaks, soundings
function cell(c, r) {
  const i = r * cols + c, k = terrain[i], band = r <= X.bottom, o = band ? 1 : X.open(c, r), e = cellRand(i, 7), d = band ? 1 : 0.17 * (0.3 + 0.7 * o);
  const [sea, clay, green, ochre] = X.hues, mer = c % (2 * S) === 0, par = r % (2 * S) === 0;
  if (k === SEA_K) {
    if (band) { L.amp[i] = 0.2; L.hue[i] = sea; L.tint[i] = 0.7; }
    if (mer || par) {
      if (band) L.put(c, r, X.glyph(mer ? (par ? '┼' : '╎') : '╌'), par && mer ? 0.2 : 0.12, 0.5);
      else if (o > 0.7 && (mer && par ? true : (c + r) % 2 === 0)) { plot(L, X, c, r, mer && par ? '┼' : mer ? '╎' : '╌', mer && par ? 0.14 : 0.07, sea, 0.5); }
    } else if (elev[i] > SEA - 0.2 && elev[i] < SEA - 0.12 && e < 0.45) plot(L, X, c, r, '·', 0.3, sea, 0.8);
    else if (e < (band ? 0.012 : 0.007)) plot(L, X, c, r, String(clamp(Math.round((SEA - elev[i]) * 12), 1, 9)), 0.4, sea, 0.9);
  } else if (k === COAST_K) {
    L.amp[i] = band ? 0.14 : 0; L.hue[i] = clay; L.put(c, r, X.glyph(STROKES[line[i]]), band ? 0.6 : 0.5, 0.85);
  } else if (k === CONTOUR_K) {
    L.amp[i] = 0; L.hue[i] = clay; L.put(c, r, X.glyph(STROKES[line[i]]), band ? 0.2 : 0.15, 0.5);
  } else if (k === PEAK_K) {
    L.hue[i] = ochre; L.put(c, r, X.glyph('^'), 0.55, 0.95);
  } else {
    const high = k === HIGH_K;
    if (e < d) { L.amp[i] = high ? 0.3 : 0.2; L.hue[i] = high ? ochre : green; L.put(c, r, X.glyph('░'), band ? (high ? 0.18 : 0.12) : 0.1, 0.95); }
    else if (e > 0.997) plot(L, X, c, r, k === HIGH_K ? '▲' : '○', 0.55, ochre, 0.9);
    else if (!band && mer && par) plot(L, X, c, r, '┼', 0.12, green, 0.5);
  }
}

// a flourish in one corner of the frame, mirrored to fit it
function flourish(c0, r0, sx, sy) {
  for (let q = 0; q < CORNER.length; q++) {
    for (let j = 0; j < CORNER[q].length; j++) {
      let ch = CORNER[q][j];
      if (ch === ' ') continue;
      if (sx < 0 !== sy < 0) ch = MIRROR[ch] ?? ch;
      plot(L, X, c0 + sx * (j + 1), r0 + sy * q, ch, 0.6, X.hues[1], 0.95, ch === '◆' ? 0.3 : 0);
    }
  }
}

// the ruled border: ticks along the four edges, an inner line, the corners and a scale bar
function frame(ctx) {
  const { c0, c1, r0, r1 } = ctx.page, clay = ctx.hues[1];
  for (let c = c0; c <= c1; c++) {
    if (c % S === 0) { plot(L, ctx, c, r1, c % (5 * S) === 0 ? '┼' : '|', 0.5, clay, 0.9); plot(L, ctx, c, r0, c % (5 * S) === 0 ? '┼' : '|', 0.5, clay, 0.9); }
    plot(L, ctx, c, r1 - 2, '-', 0.3, clay, 0.9);
  }
  for (let r = r0; r <= r1; r++) {
    if (r % S === 0) { plot(L, ctx, c0, r, r % (5 * S) === 0 ? '┼' : '-', 0.5, clay, 0.9); plot(L, ctx, c1, r, r % (5 * S) === 0 ? '┼' : '-', 0.5, clay, 0.9); }
    if (r > ctx.bottom) { plot(L, ctx, c0 + 3, r, '|', 0.26, clay, 0.9); plot(L, ctx, c1 - 3, r, '|', 0.26, clay, 0.9); }
  }
  flourish(c0 + 2, r1 - 2, 1, -1); flourish(c1 - 3, r1 - 2, -1, -1);
  flourish(c1 - 3, ctx.bottom + 2, -1, 1);
  const bar = c1 - 32, br = r1 - 5;
  picture(L, ctx, bar, br, ['|====|====|====|====|', '0    1    2    3    '], 0.6, clay, 0.9);
}

// the open page stays quieter than the band: from below the band down to row `to`, thin the ink, the accent, the crest and the height of every cell
function calm(layer, ctx, k, to) {
  const { ink, tint, hot, amp } = layer;
  for (let i = (ctx.bottom + 1) * cols; i < to * cols; i++) { ink[i] *= k; tint[i] *= 0.65; hot[i] *= 0.5; amp[i] *= 0.6; }
}

// the roomy, still parts of the map
function paintStatic(layer, ctx) {
  if (built !== ctx.layout) place(ctx);
  L = layer; X = ctx;
  eachLive(ctx, ctx.top, rows - 1, cell);
  const [sea, clay, green, ochre] = ctx.hues;
  for (const walk of rivers) for (let k = 0; k < walk.length; k += 2) plot(layer, ctx, walk[k] % cols, (walk[k] / cols) | 0, walk[k + 1], 0.55, sea, 1);
  for (const d of decor) {
    if (d.art === MONSTER) { picture(layer, ctx, d.c, d.r, d.art, 0.6, green, 0.95); plot(layer, ctx, d.c + 14, d.r + 2, 'o', 0.8, green, 1, 0.5); }
    else { picture(layer, ctx, d.c + 1, d.r, d.art.slice(0, -1), 0.7, d.hue % 2 ? ochre : green, 0.9); picture(layer, ctx, d.c, d.r + d.art.length - 1, d.art.slice(-1), 0.75, clay, 0.9); }
    for (let k = 1; k <= 4; k++) plot(layer, ctx, d.c - k, d.r + d.art.length - 1, k % 2 ? '~' : '·', 0.4 * (1 - k / 5), sea, 0.9);
  }
  frame(ctx);
  calm(layer, ctx, 0.4, ctx.ground - 1);
}

// the compass rose: eight arms from a hub, the long ones in the second accent and the short ones in the first,
// inside a ring; it sways on the ring and turns when it is spun
function drawRose(layer, ctx, angle, lit) {
  const { c: cx, r: cy, R } = rose, [sea, clay, , ochre] = ctx.hues;
  for (const i of rose.cells) layer.put(i % cols, (i / cols) | 0, ctx.BLANK, 0);
  for (let k = 0; k < 28 + 4 * R; k++) {
    const a = (k / (28 + 4 * R)) * TAU, c = cx + Math.round(Math.sin(a) * (R + 1)), r = cy - Math.round(Math.cos(a) * (R + 1));
    if (c >= 0 && r >= 0 && c < cols) { layer.hue[r * cols + c] = ochre; layer.put(c, r, ctx.glyph('∘'), 0.55, 0.9); }
  }
  for (let k = 0; k < 8; k++) {
    const a = angle + (k * TAU) / 8, long = k % 2 === 0, len = long ? R : Math.max(Math.round(R * 0.6), 1), ch = STROKES[strokeAt(Math.atan2(-Math.cos(a), Math.sin(a)))];
    for (let s = 1; s <= len; s++) {
      const c = cx + Math.round(Math.sin(a) * s), r = cy - Math.round(Math.cos(a) * s);
      if (c >= 0 && r >= 0 && c < cols) { layer.hue[r * cols + c] = long ? clay : sea; layer.put(c, r, ctx.glyph(ch), long ? 0.85 : 0.7, 1, lit * (s === len ? 0.35 : 0)); }
    }
  }
  const nc = cx + Math.round(Math.sin(angle) * (R + 1)), nr = cy - Math.round(Math.cos(angle) * (R + 1));
  plot(layer, ctx, nc, nr, '▲', 0.7, clay, 1, 0.6 + 0.3 * lit);
  plot(layer, ctx, cx, cy, '◆', 0.7, sea, 1, 0.5 + 0.3 * lit);
}

// the ship or the monster of the event, on the sea of the foreground
function drawEvent(layer, ctx, ev) {
  const [sea, clay, green, ochre] = ctx.hues, ship = ev.kind === 'ship', age = ev.age;
  if (ship) {
    const u = age / SHIP_LIFE, env = smooth(0, 0.05, u) * (1 - smooth(0.95, 1, u)), c0 = Math.round(-10 + u * (cols + 10));
    picture(layer, ctx, c0 + 1, lane.r - 2, [SHIP[0], SHIP[1]], 0.75 * env, ochre, 0.9);
    picture(layer, ctx, c0, lane.r, [SHIP[2]], 0.8 * env, clay, 0.9);
    plot(layer, ctx, c0 + 3, lane.r - 3, '▲', 0.7 * env, clay, 1, 0.5 * env);
    for (let k = 1; k <= 7; k++) plot(layer, ctx, c0 - k, lane.r, k % 2 ? '~' : '·', 0.4 * env * (1 - k / 8), sea, 0.9);
  } else {
    const u = ev.age / MONSTER_LIFE, up = smooth(0, 0.22, u) * (1 - smooth(0.78, 1, u)), mid = Math.round(cols * (0.2 + 0.5 * cellRand(eventCount, 2))), n = Math.ceil(up * 3);
    for (let k = 3 - n; k < 3; k++) picture(layer, ctx, mid, lane.r - 2 + k, [MONSTER[k]], 0.7, green, 0.95);
    if (up > 0.7) plot(layer, ctx, mid + 14, lane.r, 'o', 0.8, green, 1, 0.7);
    for (let k = -2; k < 18; k += 2) plot(layer, ctx, mid + k, lane.r + 1, '~', 0.45 * up, sea, 0.9);
  }
}

/** @type {import('../ambient.js').Scene} */
export default {
  id: 'mood-world',
  fullPage: true,

  init() {
    built = -1; terrain = new Uint8Array(0);
  },

  date(date) {
    seed = cellRand(Math.floor(new Date(`${date}T12:00:00`).getTime() / 864e5), 17);
    seedKey = Math.floor(seed * 1e4);
    built = -1; terrain = new Uint8Array(0);
  },

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  light: (ctx) => ({ angle: -0.8 + 0.5 * Math.sin(ctx.time * 0.03), strength: 0.55 }),

  particles: {
    max: SPARK_COUNT + 10,
    rate: 0,
    spawn: () => ({ x: 0, y: 0, age: 9, life: 0 }),
    step(p, dt) {
      p.age += dt;
      p.vy += 36 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      return p.age < p.life;
    },
    sprite: (p, ctx) => [p.ch, 0.75 * (1 - smooth(0.6, 1, p.age / p.life)), 1, p.age < 0.4 ? 0.4 : 0, ctx.hues[p.k & 3]],
  },

  react(kind, d, ctx) {
    if (kind === 'type') pins.push({ c: ctx.toCell(d.x, 0)[0], age: 0 });
    else if (kind === 'word') boostGoal = Math.min(boostGoal + 1 / (stops.length || 1), 1);
    else if (kind === 'solve') {
      boostGoal = 1; spin = 0;
      for (let k = 0; k < SPARK_COUNT; k++) {
        const i = ++struck, at = route.length ? route[Math.floor(cellRand(i, 1) * route.length)].i : 0;
        ctx.emit({ x: xOf(ctx, at % ctx.cols), y: yOf(ctx, Math.floor(at / ctx.cols)), vx: (cellRand(i, 2) - 0.5) * 70, vy: -(20 + cellRand(i, 3) * 50), age: 0, life: 1.6 + cellRand(i, 4) * 1.1, k: i, ch: ['*', '+', '◆', '•', '▲'][i % 5] });
      }
    }
    pins = pins.slice(-6);
  },

  busy: () => pins.length > 0 || spin < SPIN_LIFE || Math.abs(boost - boostGoal) > 0.004,

  paintStatic,

  paint(layer, ctx) {
    if (built !== ctx.layout) place(ctx);
    const t = ctx.still ? 90 : ctx.time, [sea, clay] = ctx.hues;
    for (const p of pins) p.age += ctx.dt;
    pins = pins.filter((p) => p.age < PIN_FALL + PIN_LIFE);
    spin += ctx.dt;
    boost += (boostGoal - boost) * Math.min(ctx.dt * 2.2, 1);
    const phase = (0.1 + seed * 0.4 + t / CYCLE) % 1;
    if (phase < lastPhase) boost = boostGoal = 0;
    lastPhase = phase;
    if (!ctx.still && !event) {
      nextEvent -= ctx.dt;
      if (nextEvent <= 0 && ctx.calm < 0.5) { event = { kind: eventCount++ % 2 ? 'monster' : 'ship', age: 0 }; nextEvent = EVENT_GAP + cellRand(eventCount, 9) * 40; }
    }
    if (event) { event.age += ctx.dt; if (event.age > (event.kind === 'ship' ? SHIP_LIFE : MONSTER_LIFE)) event = null; }
    const solved = ctx.solved;
    // the waves drift
    for (let k = 0; k < waves.length; k++) {
      const i = waves[k], env = Math.sin(Math.PI * clamp(((cellRand(i, 4) + t * 0.02) % 1) * 9, 0, 1));
      if (env > 0.02) { layer.hue[i] = sea; layer.put(i % cols, (i / cols) | 0, ctx.glyph('~'), 0.4 * env, 0.85 * env); }
    }
    const shown0 = event ?? (ctx.still ? STILL_SHIP : null);
    if (shown0) drawEvent(layer, ctx, shown0);
    // the route and its head, and the flags planted at its stops
    const frac = ctx.still ? 0.65 : Math.max(clamp(phase / 0.92 + boost, 0, 1), solved > 0.5 ? 1 : 0), fade = ctx.still ? 1 : 1 - smooth(0.94, 1, phase) * (1 - solved);
    const closing = solved > 0.05 ? smooth(0.1, 1, solved) : 0, total = route.length;
    const shown = Math.min(total, Math.floor(frac * openLen + closing * (total - openLen))), wave = t * (1.2 + 3 * (spin < SPIN_LIFE ? 1 : 0));
    for (let k = 0; k < shown; k++) {
      const { i, ch } = route[k], head = k === shown - 1 && frac < 1;
      layer.hue[i] = clay;
      layer.put(i % cols, (i / cols) | 0, ctx.glyph(ch), 0.85 * fade, fade, head ? 0.6 * fade : 0);
    }
    for (let k = 0; k < stops.length; k++) {
      const s = stops[k], grown = clamp((shown - s.at) / 5, 0, 1) * fade;
      if (grown <= 0 && !(k === 0 && shown === 0)) continue;
      const a = k === 0 && shown === 0 ? 0.4 : grown, h = ctx.hues[(k + 2) & 3], up = Math.max(Math.round(3 * a), 1), w = Math.floor(wave + k * 0.7) % 3;
      plot(layer, ctx, s.c, s.r, '●', 0.7 * a, clay, 1, 0.3 * a);
      for (let q = 1; q <= up; q++) plot(layer, ctx, s.c, s.r - q, '|', 0.65 * a, clay, 0.7);
      if (a > 0.6) {
        plot(layer, ctx, s.c + 1, s.r - up, '■', 0.7 * a, h, 1, solved * 0.3);
        plot(layer, ctx, s.c + 2, s.r - up + (w === 2 ? 1 : 0), ['>', '}', ')'][w], 0.7 * a, h, 1);
      }
    }
    // the pins dropped by typing
    for (const p of pins) {
      const row = ctx.top + Math.round((ctx.bottom - ctx.top) * 0.5), u = p.age / PIN_FALL, y = u < 1 ? ctx.top + Math.round((row - ctx.top) * u * u) : row;
      const a = u < 1 ? 1 : 1 - smooth(0, 1, (p.age - PIN_FALL) / PIN_LIFE);
      plot(layer, ctx, p.c, y, '●', 0.75 * a, clay, 1, u >= 1 ? 0.5 * a : 0);
      if (u >= 1 && a > 0.3) plot(layer, ctx, p.c, y + 1, '·', 0.4 * a, clay, 0.8);
    }
    const turn = spin < SPIN_LIFE ? smooth(0, 1, spin / SPIN_LIFE) * TAU : 0;
    drawRose(layer, ctx, 0.25 * Math.sin(t * 0.07) + turn, spin < SPIN_LIFE ? 1 : solved * 0.5);
  },
};
