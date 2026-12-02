// ── presidents-day ── a marble hall and the long reflecting pool, one picture across the whole page ──
// The top band is the hall: a columned building with a pediment and a dome in the middle of the free strip, drawn
// as filled marble masses with blue shadow sides on a stepped base, under a sky that goes from blue to a warm
// brass glow, with a flag in rose and blue on its pole. The mall runs on down the page toward the viewer: the
// reflecting pool widens from the hall's steps to the bottom edge, its edges drawn as stone copings, and two
// rows of cherry and bare trees line it, small and pale far away and tall near the viewer, with lamp posts
// and flag poles between them. In the margins a marble obelisk and a small domed rotunda stand at different
// depths. The bottom edge is the foreground: a balustrade and broad marble steps. Cherry petals drift down
// over the whole page, light ripples run along the water, and every minute or so a soft brass light passes along
// the colonnade and then down the lamps of the mall, one after another. A typed letter lights the column
// nearest to it, a finished entry lights the next column and leaves it glowing, and a solve sweeps the light along
// the colonnade, up the dome and into the flag, lights the obelisk, the rotunda and every lamp, and makes
// the whole pool glitter; the monuments then stay lit.
import { cellRand } from '../ascii.js';
import { clamp, plot, eachLive, xOf } from './kit.js';

const FLAG_ROWS = 3, FLAG_COLS = 7;
const GLOW_LIFE = 1.4, SWEEP_LIFE = 2.2;
const GLIMMER_GAP = 70; // seconds between the soft passes of light
const POOL = 3; // rows of the hall's reflection
const PETALS = 60;
const MARBLE = 0.2, ROSE = 0.7, BRASS = 0.5, GREEN = 0.9; // palette coordinates: the marble's blue, petals and flags, lamps and trunks, lawns

// the layout, worked out from the band, the free strip and the page when they change
const L = { built: -1, pc: 0, W: 0, G: 0, hw0: 4, hw1: 20, x0: 0, x1: 0 };
let cols = 0, rows = 0, petals = 0;
let parts = [], mirror = [], trees = [], flags = [], lamps = [], colX = [];
let glow = new Float32Array(0), kept = new Float32Array(0), lampGlow = new Float32Array(0);
let next = 0, sweep = -1, S = null, X = null;
const at = (c, r, ch, ink, hue, tint, hot = 0) => plot(S, X, c, r, ch, ink, hue, tint, hot);

// half the width of the pool at a row: the width of the hall's base at its steps, and wider as it comes toward the viewer
const half = (r) => L.hw0 + (L.hw1 - L.hw0) * (clamp((r - L.W) / (L.G - L.W), 0, 1) ** 1.15);

function layout(ctx) {
  const f = ctx.free[0] ?? { c0: 0, c1: cols - 1 }, pc = (f.c0 + f.c1) >> 1, room = f.c1 - f.c0 + 1;
  const W = ctx.bottom - POOL, G = ctx.ground;
  parts = []; mirror = []; trees = []; flags = []; lamps = []; colX = [];
  // group: a column's index, -1 the base and the walls, -2 the dome, -3 the flag, -4 the obelisk, -5 the rotunda
  const add = (c, r, ch, ink, tint, hue, group) => parts.push({ c, r, ch, ink, tint, hue, group });
  const marble = (c, r, group = -1) => add(c, r, '▒', 0.5, 0.2, MARBLE, group);
  const shade = (c, r, group = -1) => add(c, r, '▓', 0.5, 0.8, MARBLE, group);
  const n = clamp(Math.floor(room / 8), 4, 8), x0 = pc - 3 * ((n - 1) >> 1) - ((n - 1) & 1), x1 = x0 + 3 * (n - 1);
  for (let c = x0 - 3; c <= x1 + 3; c++) marble(c, W);
  for (let c = x0 - 1; c <= x1 + 1; c++) marble(c, W - 1);
  for (let i = 0; i < n; i++) {
    const c = x0 + 3 * i;
    colX.push(c);
    for (let r = W - 3; r <= W - 2; r++) {
      add(c, r, '█', 0.6, 0.1, MARBLE, i);
      if (i < n - 1) { add(c + 1, r, '░', 0.4, 0.75, MARBLE, -1); add(c + 2, r, '░', 0.4, 0.75, MARBLE, -1); }
    }
  }
  for (let c = x0 - 1; c <= x1 + 1; c++) marble(c, W - 4);
  for (let c = x0; c <= x1; c++) c < pc ? shade(c, W - 5) : marble(c, W - 5);
  const hw = clamp(((x1 - x0) >> 1) - 1, 4, 6);
  for (let c = pc - hw; c <= pc + hw; c++) {
    const arc = Math.round(3 * Math.sqrt(Math.max(0, 1 - ((c - pc) / hw) ** 2)));
    for (let r = W - 5 - arc; r < W - 5; r++) (c < pc ? shade : marble)(c, r, -2);
  }
  add(pc, W - 9, '|', 0.7, 0.3, MARBLE, -2);
  add(pc, W - 10, '◆', 0.8, 0.9, BRASS, -2);
  for (const p of parts) if (W - p.r < POOL * 2 && p.r <= W) mirror.push({ c: p.c, r: W + 1 + ((W - p.r) >> 1), group: p.group, hue: p.hue, tint: p.tint });
  // the band's flag and its pole, right of the hall
  const fc = x1 + 9, fh = 8;
  for (let r = W - fh; r <= W; r++) add(fc, r, '|', 0.55, 0.5, BRASS, -3);
  add(fc, W - fh - 1, '◆', 0.8, 0.9, BRASS, -3);
  flags.push({ c: fc + 1, r: W - fh, cols: FLAG_COLS, rows: FLAG_ROWS });

  Object.assign(L, { built: ctx.layout, pc, W, G, hw0: x1 - x0 + 6 >> 1, x0, x1 });
  L.hw1 = Math.max(L.hw0 + 4, Math.min(cols * 0.36, pc - 3, cols - pc - 4));

  // the two rows of trees along the pool: more crowded and smaller far away, taller and wider apart near
  const N = clamp(Math.round((G - W) / 8), 4, 12);
  for (let k = 1; k <= N; k++) {
    const u = (k / N) ** 1.7, r = Math.round(W + 2 + (G - W - 4) * u), h = 3 + Math.round(8 * u);
    for (const side of [-1, 1]) {
      const c = Math.round(pc + side * (half(r) + 4 + h * 0.7));
      if (c > -h && c < cols + h) trees.push({ c, r, h, bloom: cellRand(k * 2 + side, 21) > 0.35 });
    }
  }

  // a second, looser grove in each margin: trees at every depth, small and pale far away
  for (const m of [ctx.margins.left, ctx.margins.right]) {
    const w = m.c1 - m.c0 + 1;
    if (w < 8) continue;
    for (let k = 0; k < Math.min(Math.round(w / 3), 24); k++) {
      const u = cellRand(k + m.c0, 25), r = Math.round(W + 6 + (G - W - 9) * u), h = 3 + Math.round(8 * u), c = m.c0 + 2 + Math.floor(cellRand(k + m.c0, 26) * (w - 4));
      if (!trees.some((q) => Math.abs(q.c - c) < h && Math.abs(q.r - r) < 5)) trees.push({ c, r, h, bloom: cellRand(k + m.c0, 27) > 0.35 });
    }
  }

  // lamp posts along the pool's edges and flag poles between them
  for (let k = 0; k < 4; k++) {
    const u = 0.14 + 0.2 * k, r = Math.round(W + (G - W) * u), post = 2 + Math.round(u * 3);
    for (const side of [-1, 1]) lamps.push({ c: Math.round(pc + side * (half(r) + 2)), r, post, order: k * 2 + (side > 0 ? 1 : 0) });
  }
  for (const side of [-1, 1]) {
    const r = Math.round(W + (G - W) * 0.72), c = Math.round(pc + side * (half(r) + 7));
    for (let q = r - 6; q <= r; q++) add(c, q, '|', 0.5, 0.5, BRASS, -3);
    add(c, r - 7, '◆', 0.7, 0.9, BRASS, -3);
    flags.push({ c: c + (side > 0 ? 1 : -4), r: r - 6, cols: 4, rows: 2, rev: side < 0 });
  }

  // the monuments of the margins: an obelisk on the left, a small rotunda on the right (when the margin is wide enough)
  const { left, right } = ctx.margins, wideOf = (m) => m.c1 - m.c0 + 1;
  if (wideOf(left) >= 14) {
    const c = left.c0 + (wideOf(left) >> 1), base = Math.round(W + (G - W) * 0.5), h = 12;
    for (let q = 0; q < h; q++) { add(c, base - 3 - q, '▒', 0.5, 0.25, MARBLE, -4); if (q < 4) add(c - 1, base - 3 - q, '░', 0.4, 0.75, MARBLE, -4); }
    add(c, base - 3 - h, '▲', 0.7, 0.4, MARBLE, -4);
    add(c, base - 4 - h, '◆', 0.8, 0.9, BRASS, -4);
    for (let q = 0; q < 3; q++) for (let d = -2 - q; d <= 2 + q; d++) add(c + d, base - 2 + q, q === 2 ? '▓' : '▒', 0.5, 0.3 + 0.2 * q, MARBLE, -4);
  }
  if (wideOf(right) >= 14) {
    const c = right.c0 + (wideOf(right) >> 1), base = Math.round(W + (G - W) * 0.34), w = 5;
    for (let q = 0; q < 2; q++) for (let d = -w - 1 + q; d <= w + 1 - q; d++) add(c + d, base + q, '▒', 0.5, 0.25, MARBLE, -5);
    for (let d = -w; d <= w; d += 2) for (let q = 1; q <= 3; q++) add(c + d, base - q, '█', 0.6, 0.1, MARBLE, -5);
    for (let d = -w; d <= w; d++) add(c + d, base - 4, '▓', 0.5, 0.8, MARBLE, -5);
    for (let d = -w + 1; d <= w - 1; d++) { const arc = Math.round(3 * Math.sqrt(1 - (d / w) ** 2)); for (let q = 0; q < arc; q++) add(c + d, base - 5 - q, d < 0 ? '▓' : '▒', 0.5, d < 0 ? 0.8 : 0.2, MARBLE, -5); }
    add(c, base - 9, '|', 0.6, 0.4, MARBLE, -5);
    add(c, base - 10, '◆', 0.8, 0.9, BRASS, -5);
  }
  for (const p of parts) if (p.group <= -4) p.ink *= 0.7;
  if (glow.length !== n) { glow = new Float32Array(n); kept = new Float32Array(n); next = 0; }
  if (lampGlow.length !== lamps.length) lampGlow = new Float32Array(lamps.length);
}

// the lit share of a part from its group
const litOf = (group, t, solved, dome) => {
  if (group >= 0) return Math.max(glow[group], 0.85 * solved, 0.55 * Math.max(0, 1 - Math.abs(((t % GLIMMER_GAP) - 8 - group * 0.5) / 1.4)));
  if (group === -2 || group === -3) return Math.max(dome, 0.85 * solved);
  return group === -1 ? 0.5 * solved : Math.max(dome, 0.9 * solved);
};

// a tree: a trunk, then a crown of blossom (rose) or of bare boughs (brass), standing on row `r`
function tree(c, r, h, bloom) {
  const trunk = Math.max(1, Math.round(h * 0.4)), cw = Math.max(1, Math.round(h * 0.45)), ch = h - trunk;
  for (let k = 1; k <= trunk; k++) at(c, r - k, '|', 0.32, BRASS, 0.55);
  for (let dy = 0; dy < ch; dy++) {
    const w = Math.round(cw * Math.sqrt(1 - ((dy - ch * 0.45) / (ch * 0.6)) ** 2 || 0)) || 0;
    for (let dx = -w; dx <= w; dx++) {
      const q = cellRand(c * 7 + dx, r + dy);
      if (bloom) { if (q < 0.78) at(c + dx, r - trunk - ch + dy, q > 0.4 ? '*' : '∘', 0.34, ROSE, 0.62); }
      else if (dx === 0 || q > 0.62) at(c + dx, r - trunk - ch + dy, dx === 0 ? '|' : dx < 0 ? '\\' : '/', 0.28, BRASS, 0.5);
    }
  }
}

// one cell of the page below the band's base: the lawn, the water of the pool and its coping, and the steps in front
function ground(c, r) {
  const i = r * cols + c, G = L.G;
  if (r >= G) return steps(c, r, i);
  const w = half(r), d = Math.abs(c - L.pc), wn = half(r + 1);
  if (d <= w) {
    S.hue[i] = MARBLE; S.amp[i] = 0.07;
    if (d > w - 1) { S.put(c, r, X.glyph('▒'), 0.4, 0.5, 0); S.hue[i] = BRASS; return; }
    if (Math.sin(c * 0.3 + r * 1.1) + Math.sin(c * 0.11 - r * 0.4) > 1.45) S.put(c, r, X.glyph('~'), 0.3, 0.8, 0);
    else if (cellRand(i, 7) < 0.45) S.glyph[i] = X.BLANK;
  } else {
    S.hue[i] = GREEN; S.amp[i] = 0.05;
    if (d <= Math.max(w, wn) + 1 && d > w) S.put(c, r, X.glyph('-'), 0.34, 0.5, 0.5);
    else if (cellRand(i, 8) < 0.12) S.put(c, r, X.glyph(cellRand(i, 9) < 0.5 ? '"' : ','), 0.26, 0.7, 0.8);
    else S.glyph[i] = X.BLANK;
  }
}

// the foreground: a balustrade and broad marble steps
function steps(c, r, i) {
  const k = r - L.G;
  S.hue[i] = MARBLE; S.amp[i] = 0.05;
  if (k === 0) S.put(c, r, X.glyph('='), 0.5, 0.35, 0);
  else if (k === 1) S.put(c, r, X.glyph(c % 4 === 0 ? '|' : ' '), 0.5, 0.35, 0);
  else if (k === 2) S.put(c, r, X.glyph('▒'), 0.45, 0.3, 0);
  else if (k % 3 === 0) S.put(c, r, X.glyph('='), 0.3, 0.35, 0);
  else if (cellRand(i, 12) < 0.55) S.put(c, r, X.glyph(k % 3 === 1 ? '░' : '▒'), 0.14, 0.3, 0);
  else S.glyph[i] = X.BLANK;
}

// the sky, the lawn and the pool, the hall, the trees, the posts and the monuments: everything that does not move
function paintStatic(layer, ctx) {
  if (L.built !== ctx.layout) layout(ctx);
  S = layer; X = ctx;
  const { top } = ctx, { W } = L, H = W - top, t = ctx.still ? 0 : ctx.time, dusk = 0.5 + 0.5 * Math.sin(t * 0.02);
  for (let r = top; r <= W; r++) {
    const u = clamp((r - top) / Math.max(H, 1), 0, 1);
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      layer.hue[i] = u < 0.55 ? MARBLE : BRASS;
      layer.amp[i] = 0.04 + 0.07 * u;
      layer.tint[i] = u < 0.55 ? 0.3 + 0.3 * u : 0.35 + 0.3 * dusk * u;
    }
  }
  eachLive(ctx, W + 1, rows - 1, ground);
  for (const tr of trees) tree(tr.c, tr.r, tr.h, tr.bloom);
  for (const l of lamps) for (let q = 1; q <= l.post; q++) at(l.c, l.r - q, '|', 0.5, BRASS, 0.6);
  const dark = ctx.dark ? 0 : 0.1;
  for (const p of parts) plot(layer, ctx, p.c, p.r, p.ch, p.ink + dark, p.hue, p.tint);
  for (const m of mirror) plot(layer, ctx, m.c, m.r, '░', 0.45, m.hue, 0.75);
}

// a flag: stripes of rose and white behind a blue canton, a wave running along it
function flagAt(layer, ctx, f, t, solved) {
  for (let k = 0; k < f.cols * f.rows; k++) {
    const col = k % f.cols, row = (k / f.cols) | 0, canton = Math.max(2, f.cols >> 1) - 1, back = f.rev ? f.cols - 1 - col : col;
    const lift = back > canton ? Math.floor((Math.sin(back * 0.9 - t * 1.5) + 1) * 0.99) : 0;
    if (back <= canton) plot(layer, ctx, f.c + col, f.r + row + lift, '#', 0.7, MARBLE, 0.9);
    else plot(layer, ctx, f.c + col, f.r + row + lift, row % 2 ? '=' : '~', 0.6, row % 2 ? MARBLE : ROSE, row % 2 ? 0.1 : 0.9, solved * 0.15);
  }
}

/**
 * The scene of Presidents' Day.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'presidents-day',
  fullPage: true,
  staticEvery: 20,

  init(ctx) { cols = ctx.cols; rows = ctx.rows; L.built = -1; },

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  light: () => ({ angle: -0.8, strength: 0.4, relief: 25 }),

  react(kind, d, ctx) {
    if (!colX.length) return;
    const nearest = (x) => colX.reduce((best, cx, i) => (Math.abs(xOf(ctx, cx) - x) < Math.abs(xOf(ctx, colX[best]) - x) ? i : best), 0);
    if (kind === 'type' || kind === 'critter') {
      const i = nearest(d.x); glow[i] = Math.max(glow[i], 0.7);
      let best = -1;
      lamps.forEach((l, j) => { if (best < 0 || Math.abs(xOf(ctx, l.c) - d.x) < Math.abs(xOf(ctx, lamps[best].c) - d.x)) best = j; });
      if (best >= 0) lampGlow[best] = 1;
    } else if (kind === 'word') { glow[next % colX.length] = 1; kept[next % colX.length] = 0.5; next++; }
    else if (kind === 'solve') {
      sweep = 0;
      for (let i = 0; i < 80; i++) ctx.emit({ x: ctx.width * (0.03 + 0.94 * cellRand(i, 5)), y: ctx.height * (0.1 + 0.8 * cellRand(i, 6)), vx: (cellRand(i, 7) - 0.5) * 30, vy: -(10 + 30 * cellRand(i, 8)), age: -0.8 * cellRand(i, 9), kind: 'star', hue: ctx.hues[i % 4] });
    } else if (kind === 'load') { kept.fill(0); glow.fill(0); lampGlow.fill(0); next = 0; sweep = -1; }
  },

  busy: () => sweep >= 0 || glow.some((g, i) => g > kept[i] + 0.01) || lampGlow.some((g) => g > 0.01),

  particles: {
    max: PETALS,
    rate: 3,
    spawn: (ctx) => {
      const k = ++petals;
      return { x: cellRand(k, 1) * ctx.width, y: k <= PETALS ? cellRand(k, 4) * ctx.height : -4, vy: 6 + cellRand(k, 2) * 5, ph: cellRand(k, 3) * 6.28 };
    },
    step(p, dt, ctx) {
      p.age = (p.age ?? 0) + dt;
      if (p.kind === 'star') { if (p.age < 0) return true; p.vy += 30 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return p.age < 2; }
      p.y += p.vy * dt; p.x += Math.sin(p.y * 0.07 + p.ph) * 6 * dt;
      return p.y < ctx.height;
    },
    sprite: (p) => (p.kind === 'star' ? (p.age < 0 ? [' ', 0] : ['*', 0.65, 1, p.age < 1.2 ? 0.7 : 0.2, p.hue]) : p.vy > 9 ? ['*', 0.55, 0.8, 0, ROSE] : ['·', 0.6, 0.8, 0, ROSE]),
  },

  paintStatic,

  paint(layer, ctx) {
    if (L.built !== ctx.layout) layout(ctx);
    const { dt, time: t, still } = ctx, n = colX.length, { W, G, pc } = L;
    let dome = 0;
    if (sweep >= 0) {
      sweep += dt / SWEEP_LIFE;
      for (let i = 0; i < n; i++) if (sweep * (n + 3) > i) glow[i] = 1;
      dome = clamp(sweep * (n + 3) - n, 0, 1);
      if (sweep >= 1) sweep = -1;
    }
    for (let i = 0; i < n; i++) glow[i] = Math.max(glow[i] - dt / GLOW_LIFE, kept[i]);
    for (let i = 0; i < lampGlow.length; i++) lampGlow[i] = Math.max(0, lampGlow[i] - dt / GLOW_LIFE);

    // the parts of the hall and the monuments that the light is on
    for (const p of parts) {
      const l = litOf(p.group, t, ctx.solved, dome);
      if (l < 0.03) continue;
      plot(layer, ctx, p.c, p.r, p.ch, p.ink + (ctx.dark ? 0 : 0.1), l > 0.3 ? BRASS : p.hue, p.tint + l * (0.95 - p.tint), l > 0.75 ? (l - 0.75) * 2.4 : 0);
    }
    // the pool: the hall mirrored and broken by ripples
    for (const m of mirror) {
      const wave = Math.sin(m.c * 0.9 + t * 1.3 + m.r * 2), l = litOf(m.group, t, ctx.solved, dome);
      if (!still && wave < -0.35) { layer.put(m.c, m.r, ctx.BLANK, 0); continue; }
      if (l > 0.03) plot(layer, ctx, m.c, m.r, '░', 0.45, l > 0.3 ? BRASS : m.hue, 0.75 + l * 0.2, l > 0.75 ? 0.5 : 0);
    }
    for (const f of flags) flagAt(layer, ctx, f, still ? 0 : t, ctx.solved);

    // the lamps: lit a little at rest, by a typed letter, by the pass of light along the mall, and all for a solve
    const pass = still ? -9 : (t % GLIMMER_GAP) - 12;
    lamps.forEach((l, j) => {
      const bump = pass >= 0 && pass < 12 ? Math.max(0, 1 - Math.abs(pass * 0.8 - l.order) / 1.5) : 0;
      const lit = Math.max(lampGlow[j], bump, 0.85 * ctx.solved, ctx.dark ? 0.25 : 0.12);
      plot(layer, ctx, l.c, l.r - l.post - 1, '●', 0.6, BRASS, 1, lit);
    });
    if (still) return;

    // light runs along the water: short lanes of ripples that crawl toward the viewer, quicker the nearer they are
    for (let r = W + 4; r < G; r += 3) {
      const depth = (r - W) / (G - W), w = half(r), lanes = 2 + Math.round(3 * depth), speed = 0.4 + 1.4 * depth;
      for (let k = 0; k < lanes; k++) {
        const along = ((k + cellRand(r, 81)) / lanes + (t * speed) / (2 * w)) % 1, c = Math.round(pc - w + 2 + along * (2 * w - 4)), len = 2 + Math.round(2 * depth);
        if (ctx.open(c, r) < 0.5) continue;
        for (let j = 0; j < len; j++) plot(layer, ctx, c + j, r, j === 0 || j === len - 1 ? '╌' : '~', 0.34 + 0.1 * depth, MARBLE, 0.8);
      }
    }
    // a solve makes every ripple of the pool glitter
    if (ctx.solved > 0.05 || sweep >= 0) {
      const g = Math.max(ctx.solved, sweep >= 0 ? 0.8 : 0), tick = Math.floor(t * 4);
      for (let k = 0; k < 240; k++) {
        const r = W + 1 + Math.floor(cellRand(k, 91 + tick) * (G - W - 1)), w = half(r), c = Math.round(pc + (cellRand(k, 92 + tick) * 2 - 1) * (w - 1));
        if (cellRand(k, 93 + tick) < g) plot(layer, ctx, c, r, '·', 0.6, cellRand(k, 94) > 0.5 ? BRASS : MARBLE, 0.9, 0.9 * g);
      }
    }
  },
};
