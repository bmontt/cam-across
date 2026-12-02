// ── field ── the default scene: a living crossword surface across the whole page ──────────────
// A slow two-body wave surface (the brodymontag.com wave sheet) whose height picks the glyph from the
// site's ramp (· ∘ ╌ ┼ ◆) and, with a wandering light, its colour. The cells sit on a square lattice
// with the pitch of the logo's tiles (corner ┼, edges ╌ and ╎), which runs over the whole page: the
// band at the top is alive every frame, the page below it changes slowly and stays very quiet beside
// the board. A few squares are held dark in a 180-degree symmetric scatter that drifts, and every
// second or so a run of squares fills letter by letter anywhere on the page (ramp glyphs decode into a
// letter) and dissolves back, several entries at a time: a cursor square travels along each in the
// primary accent, the squares it has passed hold the entry's accent, and a finished entry flashes in
// the fourth accent. The lattice lines are in ink and the black squares are solid. The surface wave is
// in two accents. It spells only CAM, ACROSS, DOWN, the weekday, the month and the holiday of the date
// shown, the letters the player types, or consonant noise: never a clue or an answer. It answers the
// game: a typed letter appears, as that very letter, in a square of the band near its column; a finished
// entry is a completed entry that flashes while a fill front crosses the page, Check and Reveal send a
// shimmer, the critter's comings and goings a ripple in or out. A solve rolls a wave over the whole
// page and fills it; then ACROSS runs the full width in the crest colour with CAM down from its C, once
// in the band and once along the foot of the page, the lattice takes the primary accent, and all of it
// stays. Pause is the engine's.
import { cellRand } from '../ascii.js';
import { holidayFor } from '../palette.js';
import { clamp, smooth, eachLive } from './kit.js';

const TAU = Math.PI * 2;
const PERIOD = 150; // seconds for the surface to repeat
const WEEKDAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
const NOISE = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels: a run of noise cannot spell an answer
const LETTER_STEP = 0.32, RISE = 0.9, HOLD = 2.6, FALL = 1.0, FALL_STEP = 0.1, FLASH = 1.1, MOST = 9; // seconds, and entries at once
const LOGO_STEP = 0.3, LOGO_RISE = 0.8; // seconds: the letters of the solved logo
const RIPPLE_LIFE = 1.2, FRONT_LIFE = 1.3, SHIMMER_LIFE = 1.1, SOLVE_LIFE = 2.2;
const EDGE_ROWS = 3; // rows under the band that move with it
const [DOT, , DASH, CROSS, , VDASH, SOLID] = [1, 2, 3, 4, 5, 6, 7]; // glyph slots of · ∘ ╌ ┼ ◆ ╎ ■

const levelOf = (a) => (a < 0.05 ? 0 : a < 0.14 ? 1 : a < 0.28 ? 2 : a < 0.46 ? 3 : a < 0.65 ? 4 : 5);

// value noise on a lattice, for the black squares
function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = smooth(0, 1, x - ix), fy = smooth(0, 1, y - iy);
  const h = (i, j) => cellRand(i * 7919 + j * 104729, 31);
  return (h(ix, iy) * (1 - fx) + h(ix + 1, iy) * fx) * (1 - fy) + (h(ix, iy + 1) * (1 - fx) + h(ix + 1, iy + 1) * fx) * fy;
}

let words = ['CAM', 'ACROSS', 'DOWN'];
let nextEntry = 2.2, shimmerAge = 9, clock = 0, seed = 0.31; // the day sets where in its cycle the surface starts
let entries = [], ripples = [], fronts = [];
let darkAt = new Float32Array(0), sqCols = 0, sqRows = 0, cols = 0, rows = 0;
let L = null, C = null, tau = 0, shimmer = 0, flicker = 0, tinted = false, below = 0; // the layer and context that `cell` paints into, the frame's clock, and the first row of the quiet page

// the two-body interference of the wave sheet, its bodies orbiting on a flat ellipse
function wave(x, y, t, ctx) {
  const qx = x - ctx.width * 0.5, qy = y - ctx.band * 0.5;
  const s = (1 - Math.cos(TAU * t * 2)) * 0.5, orbit = ctx.width * (0.16 + 0.14 * s), wf = 0.05 + 0.03 * s;
  const th = TAU * t, psi = TAU * t * 2;
  const bx = orbit * Math.cos(th), by = orbit * 0.3 * Math.sin(th);
  const x1 = qx - bx, y1 = qy - by, x2 = qx + bx, y2 = qy + by;
  return Math.sin(wf * Math.hypot(x1, y1) - psi + Math.atan2(y1, x1)) + Math.sin(wf * Math.hypot(x2, y2) - psi + Math.atan2(y2, x2))
    + 0.7 * Math.sin(x * 0.011 + y * 0.027 + TAU * t * 3);
}

// a black square: a 180-degree symmetric scatter whose noise drifts slowly
function blackness(sc, sr) {
  const mirror = sr * 2 + 1 > sqRows || (sr * 2 + 1 === sqRows && sc * 2 + 1 > sqCols);
  const x = mirror ? sqCols - 1 - sc : sc, y = mirror ? sqRows - 1 - sr : sr;
  return smooth(0.72, 0.78, vnoise(x * 0.85 + clock * 0.045 + seed * 40, y * 0.85 + clock * 0.03 + seed * 25));
}

// a square whose cells no content covers, that is not held dark, and lies on the page
function free(sc, sr, ctx) {
  const S = ctx.square, c0 = sc * S, r0 = sr * S;
  if (sc < 1 || c0 + S >= cols || r0 < ctx.top || r0 + S > ctx.page.r1 || blackness(sc, sr) >= 0.05) return false;
  for (let j = 0; j <= S; j++) for (let k = 0; k <= S; k++) if (ctx.open(c0 + k, r0 + j) < 0.94) return false;
  return true;
}

// choose a word and a free run of squares for it; `o` fixes the text, the speed, the square to start near and whether to stay in the band
function place(ctx, o = {}) {
  const seed = Math.floor(clock * 13) + entries.length * 97, S = ctx.square;
  const rnd = (k) => cellRand(seed, k);
  const across = o.text ? true : rnd(1) < 0.7, first = Math.ceil(ctx.top / S);
  const last = o.band ? Math.floor(ctx.bottom / S) : sqRows - 1;
  const room = across ? sqCols - 2 : last - first;
  let text = o.text || '';
  if (!text && rnd(2) < 0.28) {
    const n = 3 + Math.floor(rnd(3) * 3);
    for (let i = 0; i < n; i++) text += NOISE[Math.floor(rnd(10 + i) * NOISE.length)];
  } else if (!text) {
    const pool = words.filter((w) => w.length <= room);
    if (!pool.length) return;
    text = pool[Math.floor(rnd(4) * pool.length)];
  }
  if (text.length > room) return;
  for (let tries = 0; tries < 14; tries++) {
    const near = o.near == null ? null : clamp(o.near + (tries & 1 ? 1 : -1) * (tries >> 1), 1, sqCols - 1 - text.length);
    const sc = near ?? (across ? 1 + Math.floor(cellRand(seed, 20 + tries) * (sqCols - 1 - text.length)) : 1 + Math.floor(cellRand(seed, 20 + tries) * (sqCols - 2)));
    const sr = first + Math.floor(cellRand(seed, 40 + tries) * (last - first + (across ? 1 : 1 - text.length)));
    const squares = [...text].map((_, k) => (across ? [sc + k, sr] : [sc, sr + k]));
    const clear = squares.every(([c, r]) => free(c, r, ctx) && !entries.some((e) => e.squares.some(([a, b]) => Math.abs(a - c) < 2 && Math.abs(b - r) < 2)));
    if (!clear) continue;
    const step = o.fast ? 0.1 : LETTER_STEP, rise = o.fast ? 0.35 : RISE, hold = o.fast ? 1.4 : HOLD;
    entries.push({
      squares, letters: [...text], start: clock, step, rise, hold, hue: ctx.hues[rnd(5) < 0.5 ? 1 : 2], number: !o.fast,
      end: clock + (text.length - 1) * (step + FALL_STEP) + rise + hold + FALL + FLASH,
    });
    return;
  }
}

// ACROSS along a row of squares, spread over the width, and CAM down from its C: the logo of a solve; `first` is the row of squares
function makeLogo(ctx, first, key) {
  const gap = Math.max(1, Math.floor((sqCols - 2) / 6)), c0 = Math.max(0, Math.floor((sqCols - gap * 5 - 1) / 2));
  const squares = [], letters = [], order = [];
  [...'ACROSS'].forEach((ch, k) => { squares.push([c0 + k * gap, first]); letters.push(ch); order.push(k); });
  [...'AM'].forEach((ch, k) => { squares.push([c0 + gap, first + 1 + k]); letters.push(ch); order.push(2 + k * 0.5); });
  return { logo: key, squares, letters, order, start: clock - (ctx.solved > 0.9 ? 10 : 0.9), end: Infinity };
}

// how far a letter of an entry is filled: 0 empty, up to 1; the logo of a solve stays
function fillOf(e, k) {
  const n = e.squares.length, age = clock - e.start;
  if (e.logo) return smooth(0, 1, (age - e.order[k] * LOGO_STEP) / LOGO_RISE);
  return smooth(0, 1, (age - k * e.step) / e.rise) * (1 - smooth(0, 1, (age - (n - 1) * e.step - e.rise - FLASH - e.hold - k * FALL_STEP) / FALL));
}

// one cell of a layer at rest: a letter-free surface cell, a lattice line, or a black square
function put(c, r, slot, ink, hue, tint, hot = 0) {
  const i = r * cols + c;
  L.put(c, r, slot, ink, tint, hot);
  L.hue[i] = hue;
}

// the entries over the surface: the outline of every square that has begun to fill, and the letter in its interior
function drawEntry(layer, ctx, e) {
  const n = e.squares.length, age = clock - e.start, S = ctx.square;
  const reach = e.logo ? -1 : Math.floor(age / e.step), done = e.logo ? 0 : (n - 1) * e.step + e.rise;
  const flash = e.logo || age < done ? 0 : clamp(1 - (age - done) / FLASH, 0, 1);
  const [primary, , , success] = ctx.hues;
  L = layer;
  e.squares.forEach(([sc, sr], k) => {
    const f = fillOf(e, k);
    if (f <= 0.02) return;
    const cursor = !e.logo && k === reach && age < done;
    const hue = e.logo ? ctx.hues[2] : flash > 0 ? success : cursor ? primary : e.hue;
    const tint = e.logo || cursor ? 1 : flash > 0 ? 0.6 + 0.4 * flash : 0.8;
    const hot = e.logo ? f * 0.85 : f * (flash * 0.7 + (cursor ? 0.25 : 0));
    for (let j = 0; j <= S; j++) {
      put(sc * S, sr * S + j, j === 0 ? CROSS : VDASH, 0.38 + 0.4 * f, hue, f * tint);
      put(sc * S + j, sr * S, j === 0 ? CROSS : DASH, 0.38 + 0.4 * f, hue, f * tint);
      put((sc + 1) * S, sr * S + j, j === 0 ? CROSS : VDASH, 0.38 + 0.4 * f, hue, f * tint);
      put(sc * S + j, (sr + 1) * S, j === 0 ? CROSS : DASH, 0.38 + 0.4 * f, hue, f * tint);
    }
    for (let y = 1; y < S; y++) {
      for (let x = 1; x < S; x++) {
        const c = sc * S + x, r = sr * S + y;
        if (f < 0.4) put(c, r, DOT + Math.floor((f / 0.4) * 4.99), 0.2 + 0.5 * f, hue, tint * f);
        else put(c, r, ctx.letter(e.letters[k]), 0.3 + 0.5 * smooth(0.4, 1, f), hue, tint, hot);
      }
    }
    if (e.number && k === 0 && f > 0.4) put(sc * S + 1, sr * S + 1, ctx.glyph('°'), 0.5, hue, tint);
  });
}

// one cell of the surface: the wave's height and accent, the lattice line, or the black square; `shimmer` adds the flicker of a check
function cell(c, r) {
  const S = C.square, size = C.cell, i = r * cols + c, x = C.lines[0] + c * size, y = C.lines[1] + r * size, lx = c % S, ly = r % S;
  const w = wave(x, y, tau, C);
  const flick = shimmer > 0 && cellRand(i, flicker) > 0.84 ? shimmer * 0.7 : 0;
  const amp = clamp(Math.pow(clamp(0.5 + 0.21 * w, 0, 1), 2.8) + flick * 0.6, 0, 1);
  L.amp[i] = amp;
  L.hue[i] = Math.sin(x * 0.0047 + TAU * tau) + Math.sin(y * 0.021 + x * 0.0031 - TAU * tau * 2) > 0 ? C.hues[0] : C.hues[3];
  const black = darkAt[Math.floor(r / S) * sqCols + Math.floor(c / S)];
  const page = r >= below; // the page under the band is much quieter
  if (lx === 0 || ly === 0) {
    L.put(c, r, lx === 0 ? (ly === 0 ? CROSS : VDASH) : DASH, page ? 0.18 + 0.1 * amp : 0.3 + 0.2 * amp, tinted ? 0.55 : 0);
  } else if (black > 0.004) {
    L.put(c, r, SOLID, black * (page ? 0.2 : 0.55));
  } else {
    const lvl = levelOf(amp);
    if (lvl > 0 && cellRand(i, 7) >= (0.35 + 0.2 * lvl) * (page ? 0.55 : 1)) L.put(c, r, C.BLANK, 0);
    else { L.tint[i] = 0.4 + flick * 0.5; L.hot[i] = clamp((flick * 0.8 - 0.25) / 0.45, 0, 1); }
  }
}

// the state of the squares at the frame's clock
function darken(ctx, first, last) {
  const S = ctx.square;
  for (let sr = Math.floor(first / S); sr <= Math.min(sqRows - 1, Math.floor(last / S)); sr++) for (let sc = 0; sc < sqCols; sc++) darkAt[sr * sqCols + sc] = blackness(sc, sr);
}

// a ripple or a front as an extra height and light at a point
function reaction(x, y) {
  let r = 0;
  for (const rp of ripples) {
    const u = rp.age / RIPPLE_LIFE, k = u * u * (3 - 2 * u);
    const radius = rp.inward ? 80 * (1 - k) : 10 + 130 * k, d = (Math.hypot(x - rp.x, y - rp.y) - radius) / 20;
    r += rp.strength * Math.sin(Math.PI * Math.min(u, 1)) ** 0.8 * Math.exp(-d * d);
  }
  return r;
}

// the front's strength at a coordinate across it: a crest with a faint tail behind
function front(f, at) {
  const u = f.age / f.life, wide = f.axis ? 26 : 56, along = f.axis ? f.span[1] : f.span[0];
  const centre = -wide + (along + 2 * wide) * (1 - (1 - u) ** 2), d = (at - centre) / wide;
  return f.strength * Math.sin(Math.PI * Math.min(u, 1)) ** 0.6 * (Math.exp(-d * d) + (d < 0 ? 0.25 * Math.exp(d * 0.3) : 0));
}

// lift a surface cell by a reaction of strength v: higher, lit, and shown even where the surface was thinned
function raise(layer, ctx, i, v) {
  if (v < 0.04) return;
  const g = layer.glyph[i];
  if (g && g !== ctx.BLANK) return;
  const k = clamp(v, 0, 1);
  if (g) layer.glyph[i] = 0;
  layer.amp[i] = clamp(layer.amp[i] + k * 0.6, 0, 1);
  layer.tint[i] = Math.max(layer.tint[i], 0.4 + k * 0.5);
  layer.hot[i] = Math.max(layer.hot[i], clamp((k * 0.8 - 0.25) / 0.45, 0, 1));
}

// ripples and fronts over the cells they touch, wherever on the page
function react(layer, ctx) {
  const size = ctx.cell;
  for (const rp of ripples) {
    const u = rp.age / RIPPLE_LIFE, k = u * u * (3 - 2 * u), reach = (rp.inward ? 80 : 10 + 130 * k) + 70;
    const c0 = Math.max(0, Math.floor((rp.x - reach - ctx.lines[0]) / size)), c1 = Math.min(cols - 1, Math.ceil((rp.x + reach - ctx.lines[0]) / size));
    const r0 = Math.max(0, Math.floor((rp.y - reach - ctx.lines[1]) / size)), r1 = Math.min(layer.rows - 1, Math.ceil((rp.y + reach - ctx.lines[1]) / size));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const x = ctx.lines[0] + c * size, y = ctx.lines[1] + r * size;
      raise(layer, ctx, r * cols + c, reaction(x, y));
    }
  }
  for (const f of fronts) {
    const wide = (f.axis ? 26 : 56) * 3, u = f.age / f.life, along = f.axis ? f.span[1] : f.span[0];
    const centre = -(f.axis ? 26 : 56) + (along + 2 * (f.axis ? 26 : 56)) * (1 - (1 - u) ** 2);
    if (f.axis) {
      for (let r = Math.max(0, Math.floor((centre - wide - ctx.lines[1]) / size)); r <= Math.min(layer.rows - 1, Math.ceil((centre + wide - ctx.lines[1]) / size)); r++) {
        const v = front(f, ctx.lines[1] + r * size);
        for (let c = 0; c < cols; c++) raise(layer, ctx, r * cols + c, v);
      }
    } else {
      for (let c = Math.max(0, Math.floor((centre - wide - ctx.lines[0]) / size)); c <= Math.min(cols - 1, Math.ceil((centre + wide - ctx.lines[0]) / size)); c++) {
        const v = front(f, ctx.lines[0] + c * size);
        for (let r = ctx.top; r < layer.rows; r++) raise(layer, ctx, r * cols + c, v);
      }
    }
  }
}

/** @type {import('../ambient.js').Scene} */
export default {
  id: 'field',
  fullPage: true,
  staticEvery: 4,

  init(ctx) {
    cols = ctx.cols; rows = ctx.rows;
    sqCols = Math.ceil(cols / ctx.square); sqRows = Math.ceil(rows / ctx.square);
    darkAt = new Float32Array(sqCols * sqRows);
    entries = []; ripples = []; fronts = [];
  },

  date(date) {
    const d = new Date(`${date}T12:00:00`);
    if (Number.isNaN(d.getTime())) return;
    const holiday = holidayFor(date);
    seed = cellRand(Math.floor(d.getTime() / 864e5), 11);
    words = ['CAM', 'ACROSS', 'DOWN', WEEKDAYS[d.getDay()], MONTHS[d.getMonth()]];
    if (holiday) words.push(...holiday.name.toUpperCase().split(/[^A-Z]+/).filter((w) => w.length >= 3));
  },

  light(ctx) {
    const t = (ctx.time / PERIOD + seed) % 1;
    return { angle: TAU * t + 1.2 * Math.sin(TAU * t * 2), strength: 0.55, relief: 35 };
  },

  react(kind, d, ctx) {
    const reach = ctx.band * 0.85;
    if (kind === 'type') {
      ripples.push({ x: d.x, y: reach, age: 0, strength: 0.4, inward: false });
      place(ctx, { text: d.letter || NOISE[Math.floor(cellRand(Math.floor(clock * 31), 5) * NOISE.length)], fast: true, band: true, near: Math.round((d.x - ctx.lines[0]) / ctx.cell / ctx.square) });
    }
    else if (kind === 'critter') ripples.push({ x: d.x, y: clamp(d.y, 0, ctx.height), age: 0, strength: 0.45, inward: d.phase === 'enter' });
    else if (kind === 'word') {
      fronts.push({ axis: d.dir === 'D' ? 1 : 0, age: 0, strength: 0.4, life: FRONT_LIFE, span: [ctx.width, ctx.height] });
      place(ctx, { fast: true, band: true, text: ['CAM', 'DOWN', 'ACROSS'][Math.floor(cellRand(Math.floor(clock * 17), 6) * 3)] });
    }
    else if (kind === 'solve') fronts.push({ axis: 0, age: 0, strength: 0.9, life: SOLVE_LIFE, span: [ctx.width, ctx.height] });
    else if (kind === 'check' || kind === 'reveal') shimmerAge = 0;
    ripples = ripples.slice(-6); fronts = fronts.slice(-2);
  },

  busy: () => ripples.length > 0 || fronts.length > 0 || shimmerAge < SHIMMER_LIFE,

  paintStatic(layer, ctx) {
    clock = ctx.still ? 0 : ctx.time;
    L = layer; C = ctx; tau = (clock / PERIOD + seed) % 1; shimmer = 0; tinted = ctx.solved > 0.5; below = ctx.bottom + EDGE_ROWS + 1;
    darken(ctx, 0, rows);
    eachLive(ctx, ctx.top, rows - 1, cell);
  },

  paint(layer, ctx) {
    clock = ctx.time;
    const dt = ctx.dt, S = ctx.square;
    shimmerAge += dt;
    for (const r of ripples) r.age += dt;
    for (const f of fronts) f.age += dt;
    ripples = ripples.filter((r) => r.age < RIPPLE_LIFE); fronts = fronts.filter((f) => f.age < f.life);
    if (!ctx.still) {
      entries = entries.filter((e) => clock < e.end);
      nextEntry -= dt;
      if (nextEntry <= 0 && entries.length < MOST && ctx.calm < 0.5) {
        nextEntry = (ctx.solved > 0.5 ? 0.8 : 1.3) + cellRand(Math.floor(clock * 7), 3) * 1.6;
        place(ctx);
      }
    }
    for (const key of ['band', 'foot']) {
      const at = entries.findIndex((e) => e.logo === key);
      if (ctx.solved > 0.02 && at < 0) entries.push(makeLogo(ctx, key === 'band' ? Math.ceil(ctx.top / S) : Math.floor((ctx.page.r1 - 2 * S - 2) / S) - 1, key));
      else if (ctx.solved < 0.02 && at >= 0) entries.splice(at, 1);
    }
    // the band moves every frame: the surface, the lines and the dark squares
    L = layer; C = ctx; tau = (clock / PERIOD + seed) % 1; tinted = ctx.solved > 0.5; below = ctx.bottom + EDGE_ROWS + 1;
    shimmer = clamp(1 - shimmerAge / SHIMMER_LIFE, 0, 1); flicker = Math.floor(clock * 5);
    const last = Math.min(layer.rows - 1, ctx.bottom + EDGE_ROWS);
    darken(ctx, ctx.top, last);
    eachLive(ctx, ctx.top, last, cell);
    react(layer, ctx);
    for (const e of entries) drawEntry(layer, ctx, e);
  },
};
