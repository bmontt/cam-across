// ── day-rose ── the rose garden of a country house in late afternoon, seen from the side in six layers ──
// One wide garden from the sky down to the box hedge at the viewer's feet. The sky holds long thin clouds, a
// low gold sun and a few swifts. Far parkland carries poplars, small temples and the towers of a distant
// house in haze. In front of it stands the orangery: long stone fronts with tall arched windows that light
// one by one, a balustrade and a pediment or a dome, behind a clipped hedge with topiary cones, balls and tiers and
// statues on plinths; below it the slope is laid out in lawns, gravel and borders. Nearer runs the rose walk:
// pergolas of arches hung with climbers, a domed pavilion, fountains whose jets play, standard roses, benches
// and lamps, and a walker with a parasol. Then the court: trellis obelisks covered in roses that rise a third
// of the page, an iron gateway between stone piers, yew columns, lamp posts and tall standards. Along the
// bottom runs the nearest border: box hedge, rose bushes with full blooms, urns, a bench and a sundial on
// gravel. Every layer drifts sideways at its own speed, the far ones slowest, and wraps. Petals drift over the
// page, and now and then a pair of butterflies crosses it. A typed letter opens a rose under its column, a
// finished entry opens the roses in a wave across the garden, Check and Reveal make the fountains leap, and a
// solve opens every rose from left to right under a shower of petals in all four accents and lights every
// window and lamp; the roses stay open and the lights stay on. Reduced motion shows the garden in bloom
// without drift.
import { cellRand } from '../ascii.js';
import { smooth, plot, yOf, baseRow, unit, wrapNoise, ridge, ground, treeline, scatter, celestial, sprite, haze } from './kit.js';

const ROSE = 0.2, GREEN = 0.5, GOLD = 0.7, BLUE = 0.9; // the accents of the day: roses, leaves, stone and light, glass, iron and water
const HUES = [ROSE, GREEN, GOLD, BLUE];
const DEPTH = { park: 0.14, house: 0.36, walk: 0.6, court: 0.82 };
const PERIOD = { park: 520, house: 580, walk: 500, court: 460, front: 380 }; // the least width of each strip in cells
const OPEN_LIFE = 1.5, WAVE_LIFE = 2.4, SHOWER_LIFE = 2.8, LEAP_LIFE = 1.6, PAIR_EVERY = 58; // seconds
const MAX_PETALS = 90;
const LAWNS = [[GREEN, '.,·'], [GREEN, ',;\''], [ROSE, '@o*,'], [GOLD, ':.·'], [GREEN, '&%,'], [BLUE, '*·,']]; // a plot's accent and the glyphs of its planting
const WALKER = [' /▓▓▓\\', '   |  ', '  o|  ', ' /█/  ', ' /▓\\  ', ' /▓▓\\ '];

let seq = 0, spawned = 0, stepAge = 9, stepX = 0, stepCol = -1, waveAge = 9, showerAge = 9, showerAt = 0, leapAge = 9, pairAt = 26, pairCount = 0;
let crests = { walk: null }, roses = { house: [], walk: [], court: [], front: [] }, panes = [], lamps = { walk: [], court: [] }, fountains = [], frontRow = 0;

// the lowest ground under a thing `w` cells wide, so that it never floats
const foot = (crest, c, w) => { let b = 0; for (let q = c; q < c + w; q++) b = Math.max(b, crest[((q % crest.length) + crest.length) % crest.length]); return b; };

// a soft round mass (a crown, a bush, a cloud): the rows of a seeded ellipse, each a body with edge strokes and a sparse texture
function blob(strip, ctx, c, r, rx, ry, seed, o) {
  for (let dr = -ry; dr <= (o.flat ? 0 : ry); dr++) {
    const half = Math.max(1, Math.round(rx * Math.sqrt(1 - (dr / (ry + 0.6)) ** 2) * (0.8 + 0.26 * cellRand(dr + 64, seed)))), mid = c + Math.round((cellRand(dr + 64, seed + 1) - 0.5) * rx * 0.3);
    strip.fill(mid - half, r + dr, mid + half, r + dr, o.solid, o.hue);
    for (let q = mid - half; q <= mid + half; q++) {
      if (q === mid - half || q === mid + half) plot(strip, ctx, q, r + dr, q < mid ? '(' : ')', o.ink, o.hue, o.tint);
      else if (cellRand(q * 37 + dr, seed + 2) < o.density) plot(strip, ctx, q, r + dr, o.fill[Math.floor(cellRand(q * 41 + dr, seed + 3) * o.fill.length)], o.ink * 0.8, o.hue, o.tint * 0.85);
    }
  }
}

// a rose that can open: one cell, or three cells wide when `big`; half are open at rest, the others are buds until `bloom` opens them
function rose(strip, ctx, list, c, r, big) {
  const n = list.length / 3, open = cellRand(c * 53 + r, 71) < 0.5, hue = n % 4 === 3 ? GOLD : ROSE;
  list.push(strip.wrap(c), r, big ? 1 : 0);
  if (!open) { plot(strip, ctx, c, r, '°', 0.6, hue, 0.8); return; }
  plot(strip, ctx, c, r, '@', 0.85, hue, 0.95, 0.1);
  if (big) { plot(strip, ctx, c - 1, r, '(', 0.8, hue, 0.95); plot(strip, ctx, c + 1, r, ')', 0.8, hue, 0.95); }
}

// leaves and roses of a climber beside one cell of a frame
function climb(strip, ctx, list, c, r, seed, big) {
  const v = cellRand(c * 31 + r * 7, seed);
  if (v < 0.2) rose(strip, ctx, list, c, r, big);
  else if (v < 0.7) plot(strip, ctx, c, r, '&%;'[Math.floor(v * 40) % 3], 0.65, GREEN, 0.85);
}

// a clipped shape of yew or box: a cone, a ball on a stem, or three tiers
function topiary(strip, ctx, c, base, h, kind, seed) {
  const o = { ink: 0.65, hue: GREEN, tint: 0.85, solid: 0.26, density: 0.5, fill: '▒░▒%' };
  if (kind === 0) { for (let k = 0; k < h; k++) { const half = Math.round((k / h) * h * 0.3); sprite(strip, ctx, c - half, base - h + k, [half ? `/${(k % 2 ? '▒' : '░').repeat(2 * half - 1)}\\` : '^'], o); } return; }
  const stem = Math.round(h * (kind === 1 ? 0.4 : 0.15));
  for (let k = 1; k <= stem; k++) plot(strip, ctx, c, base - k, '|', 0.7, GOLD, 0.75);
  if (kind === 1) { const ry = Math.max(1, Math.round(h * 0.3)); blob(strip, ctx, c, base - stem - ry, Math.max(2, Math.round(h * 0.36)), ry, seed, o); return; }
  for (let t = 0, r = base - stem; t < 3; t++) { const ry = Math.max(1, Math.round(h * (0.16 - 0.035 * t))); blob(strip, ctx, c, r - ry, Math.max(1, Math.round(h * (0.3 - 0.08 * t))), ry, seed + t, o); r -= 2 * ry + 1; plot(strip, ctx, c, r + 1, '|', 0.7, GOLD, 0.75); }
}

// a garden arch: two pillars and a round head of trellis, hung with a climber on its outside
function arch(strip, ctx, c, base, w, h, seed, list, big) {
  const R = w / 2, mid = c + R, spring = base - (h - Math.round(R));
  for (let r = base; r >= spring; r--) {
    for (const q of [c, c + w]) { strip.fill(q, r, q, r, 0.28, GOLD); plot(strip, ctx, q, r, (base - r) % 3 === 1 ? 'x' : '|', 0.7, GOLD, 0.85); }
    climb(strip, ctx, list, c - 1, r, seed, big); climb(strip, ctx, list, c + w + 1, r, seed + 1, big);
    if (big) { climb(strip, ctx, list, c + 1, r, seed + 2, false); climb(strip, ctx, list, c + w - 1, r, seed + 3, false); }
  }
  for (let a = 0; a <= Math.PI; a += 0.5 / R) {
    const dx = Math.cos(a), dy = Math.sin(a), q = Math.round(mid + dx * R), r = Math.round(spring - dy * R);
    plot(strip, ctx, q, r, dy > 0.92 ? '_' : dy > 0.5 ? (dx > 0 ? '\\' : '/') : dx > 0 ? ')' : '(', 0.7, GOLD, 0.85);
    climb(strip, ctx, list, Math.round(mid + dx * (R + 1)), Math.round(spring - dy * (R + 1)), seed + 4, big);
    if (big) climb(strip, ctx, list, Math.round(mid + dx * (R + 2)), Math.round(spring - dy * (R + 2)), seed + 5, false);
  }
}

// a rose tree: a stem and a round head with roses in it
function standard(strip, ctx, c, base, h, seed, list, big) {
  const ry = Math.max(1, Math.round(h * 0.24)), rx = Math.max(2, Math.round(h * 0.32)), stem = h - 2 * ry;
  for (let k = 1; k <= stem; k++) plot(strip, ctx, c, base - k, '|', 0.7, GOLD, 0.8);
  blob(strip, ctx, c, base - stem - ry, rx, ry, seed, { ink: 0.65, hue: GREEN, tint: 0.85, solid: 0.26, density: 0.45, fill: '&%░' });
  for (let k = 0; k < 2 + rx; k++) rose(strip, ctx, list, c + Math.round((cellRand(k, seed + 5) - 0.5) * 1.3 * rx), base - stem - ry + Math.round((cellRand(k, seed + 6) - 0.5) * 1.4 * ry), big && k % 2 === 0);
}

// a lamp post with a lantern, which `glow` lights
function lamp(strip, ctx, c, base, h, list) {
  for (let k = 1; k < h; k++) plot(strip, ctx, c, base - k, '|', 0.75, BLUE, 0.9);
  sprite(strip, ctx, c - 1, base - h - 1, [' ^ ', '[●]'], { ink: 0.8, hue: BLUE, tint: 0.9, solid: 0.2 });
  plot(strip, ctx, c - 1, base - 1, '/', 0.7, BLUE, 0.85); plot(strip, ctx, c + 1, base - 1, '\\', 0.7, BLUE, 0.85);
  list.push(strip.wrap(c), base - h);
}

// the garden of a slope: strips that follow the crest, each cut into lawns, gravel and borders, between gravel paths
function parterre(strip, ctx, crest, seed, band) {
  const P = strip.period;
  for (let c = 0; c < P; c++) {
    const wob = 3 * (wrapNoise(c, P, seed, 40) - 0.5);
    for (let r = crest[c] + 2; r < strip.rows; r++) {
      const d = r - crest[c] + wob, k = Math.floor(d / band), i = r * P + c, plotW = 26 + Math.round(34 * cellRand(k, seed + 1)), along = c + k * 17;
      if (Math.floor((d - 1) / band) < k || along % plotW === 0) { strip.hue[i] = GOLD; if (cellRand(i, seed + 3) < 0.55) plot(strip, ctx, c, r, ':.·'[i % 3], 0.5, GOLD, 0.7); continue; }
      const [hue, tex] = LAWNS[Math.floor(cellRand(k * 31 + Math.floor(along / plotW), seed + 2) * LAWNS.length)];
      strip.hue[i] = hue;
      if (cellRand(i, seed + 4) < 0.42) plot(strip, ctx, c, r, tex[Math.floor(cellRand(i, seed + 5) * tex.length)], 0.5, hue, 0.75);
    }
  }
}

function paintSky(strip, ctx) {
  const u = unit(ctx), horizon = baseRow(ctx, DEPTH.park) + 2, P = strip.period;
  for (let r = ctx.top; r < horizon; r++) {
    const e = (r - ctx.top) / Math.max(1, horizon - ctx.top);
    for (let c = 0; c < P; c++) if (cellRand(r * P + c, 3) < 0.05 + 0.2 * e * e) { const i = r * P + c; strip.amp[i] = 0.06 + 0.08 * e; strip.hue[i] = e > 0.6 ? ROSE : BLUE; strip.tint[i] = 0.65; }
  }
  celestial(strip, ctx, { c: Math.round(ctx.cols * 0.72), r: ctx.top + 7, radius: Math.round(4 * u), hue: GOLD, hot: ctx.dark ? 0.4 : 0.5, halo: 6 });
  scatter(strip, 5, 16, 42, (c, n, rnd) => Math.abs(c - ctx.cols * 0.72) > 34 && blob(strip, ctx, c, ctx.top + 2 + Math.round(cellRand(n, 6) * Math.max(0, horizon - ctx.top - 8)), Math.round((12 + 16 * rnd) * u), 1 + (n % 2), 7 + n, { ink: 0.6, hue: n % 3 ? ROSE : BLUE, tint: 0.8, solid: 0.13, density: 0.35, fill: '~∘·-', flat: true }));
}

function paintPark(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.park);
  const crest = ridge(strip, ctx, { base: base + 1, height: Math.max(12 * u, base - ctx.bottom + 6), size: 54, seed: 11, ink: 0.55, hue: GREEN, tint: 0.8, solid: 0.18, fade: 30, texture: 0.45, floor: 0.5, glyphs: ':.·,' });
  treeline(strip, ctx, { base: crest, seed: 12, spacing: [3, 16], height: [2, Math.max(3, Math.round(5 * u))], kind: 'round', ink: 0.55, hue: GREEN, tint: 0.8, solid: 0.2 });
  scatter(strip, 15, 9, 40, (c, n, rnd) => { const h = 4 + Math.round(5 * rnd * u), b = crest[c]; for (let k = 1; k <= h; k++) sprite(strip, ctx, c, b - k, [k === h ? '^' : '▒'], { ink: 0.55, hue: GREEN, tint: 0.8, solid: 0.22 }); });
  scatter(strip, 13, 60, 130, (c, n) => {
    const b = foot(crest, c, 19);
    if (n % 3 === 0) sprite(strip, ctx, c, b - 4, ['   ^         ^', '  /▓\\   _   /▓\\', '  |■|__/▓\\__|■|', '  |■|■▒■▒■▒■|■|', '__|■|■▒■▒■▒■|■|__'], { ink: 0.6, hue: GOLD, tint: 0.85, solid: 0.24 });
    else sprite(strip, ctx, c, b - 2, n % 3 === 1 ? [' _^_ ', '|■|■|', '=====' ] : ['  _  ', ' (▒) ', ' |■| '], { ink: 0.6, hue: n % 2 ? ROSE : GOLD, tint: 0.85, solid: 0.24 });
  });
  haze(strip, ctx, { r0: base + 2, r1: base + 8, density: 0.4, seed: 14, ink: 0.4, hue: ROSE, run: [8, 26] });
}

// the orangery: a stone front with bays of tall arched windows, a balustrade with urns, and a pediment over the door or a dome between two end roofs
function orangery(strip, ctx, c, base, w, tall, n) {
  const bays = Math.floor((w - 2) / 5), span = bays * 5 + 1, mid = c + (span >> 1);
  strip.fill(c, base - tall, c + span - 1, base, 0.28, GOLD);
  for (let q = c; q < c + span; q++) {
    const at = (q - c) % 5, pier = at === 0;
    for (let r = base - tall; r <= base; r++) {
      const k = base - r;
      if (k === 0) plot(strip, ctx, q, r, '=', 0.7, GOLD, 0.85);
      else if (pier) plot(strip, ctx, q, r, k === tall ? '+' : '|', 0.7, GOLD, 0.85);
      else if (k === tall) plot(strip, ctx, q, r, '_', 0.7, GOLD, 0.85);
      else if (k === tall - 1) plot(strip, ctx, q, r, at === 1 ? '/' : at === 4 ? '\\' : '-', 0.6, GOLD, 0.8);
      else if (at === 1 || at === 4) plot(strip, ctx, q, r, '|', 0.5, GOLD, 0.7);
      else { plot(strip, ctx, q, r, k % 3 === 0 ? '+' : '■', 0.6, BLUE, 0.8); if (k % 3) panes.push(strip.wrap(q), r); }
    }
    plot(strip, ctx, q, base - tall - 1, at === 0 ? 'O' : at % 2 ? '=' : 'o', 0.7, at === 0 ? ROSE : GOLD, 0.85);
    strip.fill(q, base - tall - 1, q, base - tall - 1, 0.2, GOLD);
  }
  if (n % 2) {
    for (let k = 0; k < 5; k++) { const half = Math.round(7 * Math.sqrt(1 - (k / 5.4) ** 2)); sprite(strip, ctx, mid - half, base - tall - 2 - k, [`(${(k % 2 ? '▒' : '▓').repeat(2 * half - 1)})`], { ink: 0.7, hue: BLUE, tint: 0.9, solid: 0.3 }); }
    for (const q of [c, c + span - 5]) sprite(strip, ctx, q, base - tall - 3, [' /▓\\ ', '/▓▓▓\\'], { ink: 0.7, hue: ROSE, tint: 0.9, solid: 0.3 });
    plot(strip, ctx, mid, base - tall - 7, 'o', 0.8, GOLD, 0.95, 0.2);
    return;
  }
  for (let k = 0; k < 4; k++) sprite(strip, ctx, mid - 8 + 2 * k, base - tall - 2 - k, [`/${'▓'.repeat(Math.max(0, 15 - 4 * k))}\\`], { ink: 0.7, hue: ROSE, tint: 0.9, solid: 0.3 });
  plot(strip, ctx, mid, base - tall - 6, '^', 0.75, ROSE, 0.9); plot(strip, ctx, mid, base - tall - 3, 'O', 0.8, BLUE, 0.9, 0.2);
}

function paintHouse(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.house), P = strip.period;
  roses.house = []; panes = [];
  const crest = ridge(strip, ctx, { base: base + 2, height: 6 * u, size: 62, seed: 21, ink: 0.6, hue: GREEN, tint: 0.8, solid: 0.2, fade: 44, foot: 0.6, texture: 0 });
  parterre(strip, ctx, crest, 22, Math.round(5 * u) + 3);
  for (let c = 0; c < P; c++) {
    const tall = 2 + (wrapNoise(c, P, 25, 14) > 0.5 ? 1 : 0), b = crest[c];
    strip.fill(c, b - tall, c, b, 0.26, GREEN);
    for (let k = 0; k <= tall; k++) plot(strip, ctx, c, b - k, k === tall ? '_' : '▒░%▒'[Math.floor(cellRand(c * 7 + k, 26) * 4)], 0.6, GREEN, 0.8);
    if (cellRand(c, 27) < 0.1) rose(strip, ctx, roses.house, c, b - 1, false);
  }
  const fronts = [];
  scatter(strip, 24, 150, 230, (c, n, rnd) => { const w = Math.round((40 + 22 * rnd) * u) + 12; fronts.push(c, w); });
  scatter(strip, 28, 9, 26, (c, n, rnd) => {
    for (let k = 0; k < fronts.length; k += 2) if (c > fronts[k] - 5 && c < fronts[k] + fronts[k + 1] + 5) return;
    const b = crest[c] - 3;
    if (n % 5 === 4) sprite(strip, ctx, c - 1, b - 5, [' o ', '/█\\', ' █ ', '[▒]', '[▒]', '[▒]'], { ink: 0.7, hue: GOLD, tint: 0.9, solid: 0.28 });
    else topiary(strip, ctx, c, b + 1, Math.round((5 + 6 * rnd) * u) + 2, n % 3, 200 + n);
  });
  for (let k = 0; k < fronts.length; k += 2) orangery(strip, ctx, fronts[k], foot(crest, fronts[k], fronts[k + 1]), fronts[k + 1], Math.round(6 * u) + 4 + (k % 4 ? 2 : 0), k >> 1);
}

// a fountain: three bowls on a stem over a basin of water; its jets play in `liveWalk`
function fountain(strip, ctx, c, base, big) {
  const rows = big ? ['    \\_/    ', '     █     ', '  \\_____/  ', '     █     ', '     █     ', '(~~~~~~~~~)', '[=========]'] : ['   \\_/   ', '    █    ', ' \\_____/ ', '    █    ', '(~~~~~~~)', '[=======]'];
  sprite(strip, ctx, c, base - rows.length + 1, rows, { ink: 0.75, hue: GOLD, tint: 0.9, solid: 0.28 });
  for (let q = 1; q < rows[0].length - 1; q++) plot(strip, ctx, c + q, base - 1, '~', 0.75, BLUE, 0.9);
  fountains.push({ c: c + (rows[0].length >> 1), r: base - rows.length, h: big ? 7 : 5 });
}

function paintWalk(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.walk), P = strip.period;
  roses.walk = []; lamps.walk = []; fountains = [];
  const crest = crests.walk = ridge(strip, ctx, { base: base + 2, height: 5 * u, size: 64, seed: 31, ink: 0.65, hue: GREEN, tint: 0.85, solid: 0.24, fade: 44, foot: 0.6, texture: 0 });
  parterre(strip, ctx, crest, 32, Math.round(7 * u) + 3);
  for (let c = 0; c < P; c++) { strip.fill(c, crest[c] - 1, c, crest[c], 0.28, GREEN); if (cellRand(c, 36) < 0.16) rose(strip, ctx, roses.walk, c, crest[c] - 1, false); else plot(strip, ctx, c, crest[c] - 1, '%&░&'[Math.floor(cellRand(c, 37) * 4)], 0.65, GREEN, 0.85); }
  scatter(strip, 33, 22, 50, (c, n, rnd) => {
    const b = crest[c] - 1, kind = Math.floor(cellRand(n, 34) * 6);
    if (kind === 0 || kind === 5) {
      const w = Math.round(8 * u) + 5, h = Math.round((10 + 4 * rnd) * u) + 5, count = 3 + (n % 3), f = foot(crest, c, count * w) - 1;
      for (let k = 0; k < count; k++) arch(strip, ctx, c + k * w, f, w, h, 300 + n * 9 + k, roses.walk, false);
    } else if (kind === 1) {
      const w = Math.round(12 * u) + 6, ry = Math.round(w / 3.4), tall = Math.round(6 * u) + 3, f = foot(crest, c, w + 1) - 1, mid = c + (w >> 1);
      for (let k = 0; k <= ry; k++) { const half = Math.round((w / 2 + 1) * Math.sqrt(1 - (k / (ry + 0.6)) ** 2)); sprite(strip, ctx, mid - half, f - tall - k, [`(${(k % 2 ? '▒' : '▓').repeat(Math.max(0, 2 * half - 1))})`], { ink: 0.7, hue: ROSE, tint: 0.9, solid: 0.3 }); }
      plot(strip, ctx, mid, f - tall - ry - 1, 'o', 0.8, GOLD, 0.95, 0.2); plot(strip, ctx, mid, f - tall - ry - 2, '^', 0.75, GOLD, 0.9);
      for (let q = 0; q <= w; q += 3) for (let k = 0; k < tall; k++) plot(strip, ctx, c + q, f - k, '|', 0.75, GOLD, 0.9);
      for (let q = 1; q < w; q++) { if (q % 3) plot(strip, ctx, c + q, f - 1, 'x', 0.6, GOLD, 0.8); plot(strip, ctx, c + q, f, '=', 0.7, GOLD, 0.85); }
    } else if (kind === 2) fountain(strip, ctx, c, foot(crest, c, 11) - 1, n % 2 === 0);
    else if (kind === 3) for (let k = 0; k < 3 + (n % 3); k++) standard(strip, ctx, c + k * Math.round(6 * u + 4), crest[strip.wrap(c + k * Math.round(6 * u + 4))] - 1, Math.round((7 + 3 * cellRand(n * 5 + k, 35)) * u) + 3, 340 + n * 7 + k, roses.walk, false);
    else { sprite(strip, ctx, c, b - 2, ['|=====|', '|-----|', '|     |'], { ink: 0.7, hue: BLUE, tint: 0.9, solid: 0 }); lamp(strip, ctx, c + 10, crest[strip.wrap(c + 10)] - 1, Math.round(9 * u) + 4, lamps.walk); }
  });
}

function paintCourt(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, DEPTH.court);
  roses.court = []; lamps.court = [];
  const crest = ridge(strip, ctx, { base: base + 1, height: 4 * u, size: 50, seed: 41, ink: 0.65, hue: GREEN, tint: 0.85, solid: 0.26, fade: 30, foot: 0.7, texture: 0.55, floor: 0.6, glyphs: ',.;\'·' });
  scatter(strip, 42, 6, 18, (c, n, rnd) => { const r = crest[c] + 2 + Math.round(rnd * 14 * u); plot(strip, ctx, c, r, n % 3 ? '@' : '*', 0.75, n % 4 === 1 ? GOLD : n % 4 === 3 ? BLUE : ROSE, 0.95, 0.12); plot(strip, ctx, c, r + 1, '|', 0.5, GREEN, 0.7); });
  scatter(strip, 43, 26, 58, (c, n, rnd) => {
    const b = crest[c] + 1, kind = n % 5;
    if (kind === 0) {
      const h = Math.round((32 + 10 * rnd) * u) + 5, w = Math.max(3, Math.round(h * 0.13));
      for (let k = 0; k <= h; k++) {
        const half = Math.round((k / h) * w), r = b - h + k;
        if (k < 2) { plot(strip, ctx, c, r, k ? 'o' : '^', 0.8, GOLD, 0.95, 0.15); continue; }
        strip.fill(c - half, r, c + half, r, 0.24, GREEN);
        for (let q = c - half; q <= c + half; q++) { const v = cellRand(q * 31 + r * 7, 420 + n); if (v < 0.12) rose(strip, ctx, roses.court, q, r, half > 2 && q > c - half + 1 && q < c + half - 1 && v < 0.07); else plot(strip, ctx, q, r, q === c - half ? '/' : q === c + half ? '\\' : v < 0.5 ? '&%;'[Math.floor(v * 40) % 3] : (q + r) % 2 ? 'x' : '+', 0.7, q === c - half || q === c + half || v >= 0.5 ? GOLD : GREEN, 0.88); }
      }
    } else if (kind === 1) {
      const h = Math.round(15 * u) + 5, w = Math.round(16 * u) + 8;
      for (const q of [c, c + w]) { for (let k = 0; k < h; k++) sprite(strip, ctx, q - 1, b - k, [k % 4 === 3 ? '[=]' : '[▒]'], { ink: 0.75, hue: GOLD, tint: 0.9, solid: 0.3 }); sprite(strip, ctx, q - 2, b - h - 2, [' \\@/ ', ' _█_ ', '[===]'], { ink: 0.8, hue: GOLD, tint: 0.9, solid: 0.3 }); rose(strip, ctx, roses.court, q, b - h - 3, false); }
      arch(strip, ctx, c + 2, b - h + Math.round(w / 2) + 1, w - 4, Math.round(w / 2) + 2, 430 + n, roses.court, true);
      for (let q = c + 2; q < c + w - 1; q += 2) for (let k = 0; k < h - 2 - Math.abs(q - c - (w >> 1)) % 3; k++) plot(strip, ctx, q, b - k, k % 5 === 4 ? '+' : '|', 0.6, BLUE, 0.85);
      plot(strip, ctx, c + (w >> 1), b - h - 1, '●', 0.85, GOLD, 1, 0.2); lamps.court.push(strip.wrap(c + (w >> 1)), b - h - 1);
    } else if (kind === 2) for (let k = 0; k < 2 + (n % 2); k++) standard(strip, ctx, c + k * Math.round(11 * u + 5), crest[strip.wrap(c + k * Math.round(11 * u + 5))] + 1, Math.round((15 + 6 * cellRand(n * 5 + k, 45)) * u) + 4, 440 + n * 7 + k, roses.court, true);
    else if (kind === 3) lamp(strip, ctx, c, b, Math.round(20 * u) + 5, lamps.court);
    else topiary(strip, ctx, c, b, Math.round((24 + 12 * rnd) * u) + 4, n % 10 === 4 ? 0 : 2, 450 + n);
  });
}

function paintFront(strip, ctx) {
  const P = strip.period;
  frontRow = ctx.ground;
  roses.front = [];
  ground(strip, ctx, { row: frontRow, bumps: 1, size: 24, seed: 51, ink: 0.65, hue: GOLD, tint: 0.8, solid: 0.3, fade: 12, texture: 0.8, floor: 0.7, glyphs: ':.·,.o' });
  for (let c = 0; c < P; c++) {
    const tall = wrapNoise(c, P, 52, 22) > 0.42 ? 2 + (wrapNoise(c, P, 53, 60) > 0.5 ? 1 : 0) : 0;
    if (!tall) { if (cellRand(c, 54) < 0.4) plot(strip, ctx, c, frontRow - 1, ',;\''[c % 3], 0.65, GREEN, 0.85); continue; }
    strip.fill(c, frontRow - tall, c, frontRow, 0.3, GREEN);
    for (let k = 1; k <= tall; k++) plot(strip, ctx, c, frontRow - k, k === tall ? '_' : '▒░%▒&'[Math.floor(cellRand(c * 7 + k, 56) * 5)], 0.7, GREEN, 0.9);
  }
  scatter(strip, 55, 12, 30, (c, n, rnd) => {
    const kind = n % 5, b = frontRow;
    if (kind === 0 || kind === 2) {
      const rx = 4 + Math.round(3 * rnd), ry = 2 + (n % 2);
      blob(strip, ctx, c, b - 1, rx, ry + 1, 500 + n, { ink: 0.7, hue: GREEN, tint: 0.9, solid: 0.3, density: 0.5, fill: '&%;░', flat: true });
      for (let k = 0; k < 3 + (n % 3); k++) rose(strip, ctx, roses.front, c - rx + 2 + Math.round(cellRand(k, 510 + n) * (2 * rx - 4)), b - 1 - Math.round(cellRand(k, 520 + n) * ry), true);
    } else if (kind === 1) { sprite(strip, ctx, c, b - 4, [' &%& ', '\\▒▒▒/', ' \\▒/ ', ' _█_ '], { ink: 0.8, hue: GOLD, tint: 0.95, solid: 0.3 }); rose(strip, ctx, roses.front, c + 2, b - 5, true); plot(strip, ctx, c + 1, b - 4, '&', 0.75, GREEN, 0.9); plot(strip, ctx, c + 3, b - 4, '&', 0.75, GREEN, 0.9); }
    else if (kind === 3) sprite(strip, ctx, c, b - 4, ['|=======|', '|-------|', '+=======+', '|       |'], { ink: 0.8, hue: BLUE, tint: 0.95, solid: 0 });
    else sprite(strip, ctx, c, b - 5, ['  /  ', ' (o) ', '  █  ', '  █  ', ' [▒] '], { ink: 0.8, hue: n % 2 ? BLUE : GOLD, tint: 0.95, solid: 0.3 });
  });
}

// the roses of a layer: all open after a solve, and opening in a wave behind the front of a finished entry or of a solve
function bloom(live, ctx, list) {
  const P = live.period, age = showerAge < SHOWER_LIFE ? showerAge / SHOWER_LIFE : waveAge < WAVE_LIFE ? waveAge / WAVE_LIFE : -1;
  const front = age < 0 ? -1 : live.col(age * (ctx.width + 70 * ctx.cell)), all = ctx.solved > 0.5 || ctx.still, keep = showerAge < SHOWER_LIFE;
  if (front < 0 && !all) return;
  for (let k = 0; k < list.length; k += 3) {
    const behind = front < 0 ? 99 : (front - list[k] + P) % P, wave = behind < 70 ? Math.sin((Math.PI * behind) / 70) : 0, open = front < 0 || (keep ? behind < ctx.cols + 75 : all) ? 1 : keep ? 0 : wave;
    if (open < 0.1) continue;
    const hue = (k / 3) % 4 === 3 ? GOLD : ROSE, hot = (ctx.dark ? 0.22 : 0.16) + 0.4 * wave;
    plot(live, ctx, list[k], list[k + 1], open > 0.5 ? '@' : 'o', 0.9, hue, 1, hot);
    if (list[k + 2] && open > 0.5) { plot(live, ctx, list[k] - 1, list[k + 1], '(', 0.85, hue, 1, hot * 0.6); plot(live, ctx, list[k] + 1, list[k + 1], ')', 0.85, hue, 1, hot * 0.6); }
  }
}

// the lanterns of a layer
function glow(live, ctx, list) {
  for (let k = 0; k < list.length; k += 2) plot(live, ctx, list[k], list[k + 1], '●', 0.9, GOLD, 1, (ctx.dark ? 0.35 : 0.25) * (0.75 + 0.25 * Math.sin(ctx.time * 0.7 + list[k])) + 0.35 * ctx.solved);
}

// swifts high over the park
function liveSky(live, ctx) {
  const t = ctx.time, P = live.period;
  for (let g = 0; g < 5; g++) plot(live, ctx, Math.floor(t * (1.4 + 0.3 * g) + g * 83) % P, ctx.top + 2 + g * 2 + Math.round(1.6 * Math.sin(t * 0.4 + g * 2)), Math.sin(t * 3 + g) > 0 ? '^' : '~', 0.8, BLUE, 0.6);
}

// the windows of the orangery light one by one toward evening; a solve lights them all
function liveHouse(live, ctx) {
  const share = 0.25 + 0.2 * Math.sin(ctx.time * 0.02) + ctx.solved;
  for (let k = 0; k < panes.length; k += 2) if (cellRand((panes[k] / 5 | 0) * 31, 81) + 0.15 * Math.sin(ctx.time * 0.05 + panes[k]) < share) plot(live, ctx, panes[k], panes[k + 1], '■', 0.85, GOLD, 0.95, ctx.dark ? 0.3 : 0.2);
  bloom(live, ctx, roses.house);
}

// the jets of the fountains, the walker with the parasol, the lanterns and the roses of the walk
function liveWalk(live, ctx) {
  const t = ctx.time, leap = leapAge < LEAP_LIFE ? Math.sin((Math.PI * leapAge) / LEAP_LIFE) : 0;
  for (const f of fountains) {
    const h = f.h * (1 + 1.2 * leap);
    for (let j = 0; j < 9; j++) {
      const u = (t * 0.9 + j / 9) % 1, rise = 4 * u * (1 - u) * h;
      for (const side of [-1, 1]) plot(live, ctx, f.c + side * Math.round(u * (f.h - 1)), f.r - Math.round(rise) + (u > 0.5 ? Math.round((u - 0.5) * 4) : 0), u < 0.5 ? '°' : '·', 0.85, BLUE, 0.9, (ctx.dark ? 0.3 : 0.15) + 0.4 * leap);
    }
  }
  const c = live.period - 1 - (Math.floor(t * 0.7) % live.period);
  sprite(live, ctx, c, crests.walk[c] - 7, WALKER, { ink: 0.85, hue: ROSE, tint: 0.95, solid: 0 });
  plot(live, ctx, c + 2, crests.walk[c] - 5, 'o', 0.85, GOLD, 0.95);
  glow(live, ctx, lamps.walk);
  bloom(live, ctx, roses.walk);
}

function liveCourt(live, ctx) {
  glow(live, ctx, lamps.court);
  bloom(live, ctx, roses.court);
}

// the rose that a typed letter opens on a new stem, and the roses of the border
function liveFront(live, ctx) {
  bloom(live, ctx, roses.front);
  if (stepAge >= OPEN_LIFE) return;
  if (stepCol < 0) stepCol = live.col(stepX);
  const e = stepAge / OPEN_LIFE, h = Math.round(7 * smooth(0, 0.45, e)), fade = 1 - smooth(0.75, 1, e), r = frontRow - h - 1;
  for (let k = 1; k <= h; k++) plot(live, ctx, stepCol, frontRow - k, '|', 0.9 * fade, GREEN, 1, 0.3 * fade);
  if (h > 3) { plot(live, ctx, stepCol - 1, frontRow - 3, '<', 0.9 * fade, GREEN, 1); plot(live, ctx, stepCol + 1, frontRow - 5, '>', 0.9 * fade, GREEN, 1); }
  plot(live, ctx, stepCol, r, e < 0.3 ? '°' : e < 0.5 ? 'o' : '@', 0.95 * fade, ROSE, 1, 0.6 * fade);
  if (e >= 0.5) { plot(live, ctx, stepCol - 1, r, '(', 0.9 * fade, ROSE, 1, 0.4 * fade); plot(live, ctx, stepCol + 1, r, ')', 0.9 * fade, ROSE, 1, 0.4 * fade); }
}

function petals(ctx, n, at) {
  for (let i = 0; i < n; i++) { const k = ++seq, [x, y, vx, vy] = at(k); ctx.emit({ x, y, vx, vy, ph: cellRand(k, 4) * 6.28, hue: HUES[k & 3], life: 0, burst: true }); }
}

/**
 * The scene of Rose.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'day-rose',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky, live: liveSky },
    { id: 'park', depth: DEPTH.park, period: PERIOD.park, paint: paintPark },
    { id: 'house', depth: DEPTH.house, period: PERIOD.house, paint: paintHouse, live: liveHouse },
    { id: 'walk', depth: DEPTH.walk, period: PERIOD.walk, paint: paintWalk, live: liveWalk },
    { id: 'court', depth: DEPTH.court, period: PERIOD.court, paint: paintCourt, live: liveCourt },
    { id: 'front', depth: 1, period: PERIOD.front, paint: paintFront, live: liveFront },
  ],

  lift: (ctx) => [{ r0: ctx.ground - 8, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type') {
      stepAge = 0; stepCol = -1; stepX = Number.isFinite(d.x) ? d.x : ctx.width / 2;
      petals(ctx, 4, (k) => [stepX + (cellRand(k, 1) - 0.5) * ctx.cell * 6, yOf(ctx, frontRow - 8), 8 + 16 * cellRand(k, 2), -(20 + 24 * cellRand(k, 3))]);
    } else if (kind === 'word') waveAge = 0;
    else if (kind === 'check' || kind === 'reveal') leapAge = 0;
    else if (kind === 'solve') { showerAge = 0; showerAt = 0; leapAge = 0; }
  },

  busy: () => stepAge < OPEN_LIFE || waveAge < WAVE_LIFE || showerAge < SHOWER_LIFE || leapAge < LEAP_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt;
    stepAge += dt; waveAge += dt; showerAge += dt; leapAge += dt;
    if (!ctx.still && ctx.time >= pairAt) {
      pairCount++; pairAt = ctx.time + PAIR_EVERY * (0.7 + 0.6 * cellRand(pairCount, 9));
      for (let i = 0; i < 2; i++) ctx.emit({ fly: true, x: -6 - i * 26, y: ctx.height * (0.25 + 0.4 * cellRand(pairCount, 8)), ph: i * 2.1, hue: i ? GOLD : BLUE, life: 0 });
    }
    if (showerAge < SHOWER_LIFE && showerAge >= showerAt) {
      showerAt = showerAge + 0.1;
      const x = (showerAge / SHOWER_LIFE) * ctx.width;
      petals(ctx, 10, (k) => [x + (cellRand(k, 1) - 0.6) * 260, ctx.height * cellRand(k, 2) ** 2 * 0.9, 10 + 26 * cellRand(k, 3), 14 + 40 * cellRand(k, 5)]);
    }
  },

  particles: {
    max: MAX_PETALS,
    rate: 3,
    spawn(ctx) {
      const n = ++spawned, first = spawned <= MAX_PETALS;
      return { x: cellRand(n, 1) * ctx.width, y: first ? cellRand(n, 2) * ctx.height : -4, vx: 5 + 8 * cellRand(n, 3), vy: 7 + 7 * cellRand(n, 5), ph: cellRand(n, 4) * 6.28, hue: n % 5 ? ROSE : GOLD, life: 0 };
    },
    step(p, dt, ctx) {
      p.life += dt;
      if (p.fly) { p.x += (34 + 12 * Math.sin(p.life * 0.5 + p.ph)) * dt; p.y += Math.cos(p.life * 0.8 + p.ph) * 16 * dt; return p.x < ctx.width + 8; }
      p.x += (p.vx + Math.sin(p.life * 0.9 + p.ph) * 7) * dt; p.y += p.vy * dt;
      if (p.burst) { p.vy += 10 * dt; return p.life < 3.2; }
      return p.y < ctx.height + 6 && p.x < ctx.width + 6;
    },
    sprite(p, ctx) {
      if (p.fly) return [Math.floor(p.life * 3) % 2 ? 'x' : '%', 0.8, 0.95, ctx.dark ? 0.3 : 0.2, p.hue];
      if (p.burst) return [p.life < 1.6 ? '*' : '\'', 0.8 * (1 - p.life / 3.2), 0.95, ctx.dark ? 0.45 : 0.3, p.hue];
      return [p.life % 3 < 1.5 ? '\'' : ',', 0.5, 0.85, 0, p.hue];
    },
  },
};
