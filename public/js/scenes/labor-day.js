// ── labor-day ── a city under construction at golden hour, seen from the side in six layers ──────
// One building site as wide as a city, from the low sun down to the street. The sky goes from blue to brass
// toward the horizon, with long rose clouds and a low rose sun. Far back stands a skyline in fog, some of its
// blocks with a small crane on the roof. In front of it rise the towers of the far bank: each is clad up to
// some floor, with windows that light as the sun sinks, a floor of green safety net, and bare steel above it
// with bracing, a hoist car on its side and often a tower crane whose trolley crawls along the jib. Nearer, a
// long steel bridge crosses the river on piers: stretches with a finished truss and stretches of bare deck,
// pylons with fans of cables, barges on the water, and now and then a freight train. On the near bank lies the
// yard: steel frames under a tall crane that rises half the page, gantry cranes with a container on the hook,
// cement silos, stacked site cabins with lit windows, and container stacks, pipes and gravel on the slope. Along
// the bottom runs the street: a green hoarding with gates, mesh fence, lamp posts, an excavator, a mixer, cones
// and barrels, workers who walk and a truck that passes. Every layer drifts sideways at its own speed, the far
// ones slowest, and wraps. Sparks fly at the welds and steam rises from the silos. A typed letter sets a rivet
// (a flash and sparks on the steel nearest to that column), a finished entry has every big crane hoist a beam
// and lights more floors, Check and Reveal flare the beacons of the cranes, and a solve lights every floor in
// a wave from the ground up, hoists the last beam and fires showers of sparks in all four accents over the
// whole sky; afterwards every window stays lit and a topping-out tree stands on each frame. Reduced motion
// shows the site without drift.
import { cellRand } from '../ascii.js';
import { clamp, smooth, plot, yOf, baseRow, unit, ridge, ground, skyline, scatter, celestial, haze, erase, sprite, wrapNoise } from './kit.js';

const BLUE = 0.2, BRASS = 0.5, ROSE = 0.7, GREEN = 0.9; // the accents of the day
const HUES = [BLUE, BRASS, ROSE, GREEN];
const RIVET_LIFE = 0.9, HOIST_LIFE = 1.8, BEACON_LIFE = 1.2, WAVE_LIFE = 3, BURST_LIFE = 3, TRAIN_EVERY = 62; // seconds
const SUN_PERIOD = 300; // seconds for the evening to come on and go once
const WELD_EVERY = 13, WELD_SPAN = 2.4; // seconds between showers of sparks at the welds, and one shower
const TRAIN_SPEED = 9, TRAIN_CARS = 8, CAR = 7; // cells a second, cars, cells a car
const PERIOD = { far: 520, towers: 480, river: 440, yard: 420, street: 380 }; // the least width of each strip in cells
const EXCAVATOR = [
  '        ____     ',
  '  ____ /  __\\    ',
  ' |■■  |/ /   \\\\  ',
  ' |____|_/     \\\\ ',
  '(o=o=o=o)      ▼ ',
];
const MIXER = [
  '    .---.    ',
  '  /▒/▒/▒/\\__ ',
  ' (▒/▒/▒/▒|■ |',
  ' =o=o====o=o=',
];

let seq = 0, spawned = 0, rivetAge = 9, hoistAge = 9, beaconAge = 9, waveAge = 9, burstAge = 9, burstAt = 0, trainAge = 999, trainAt = 20, trainCount = 0, kick = 0;
let farPanes = [], towerPanes = [], yardPanes = [], towerCranes = [], yardCranes = [], cars = [], gantries = [], welds = [], vents = [], lamps = [], tops = [];
let rivet = null, yardStrip = null, deckRow = 0, waterRow = 0, streetRow = 0, lampHeight = 0;

// a straight run of strokes from one cell to another, the stroke chosen by the slope
function line(strip, ctx, c0, r0, c1, r1, ink, hue, tint) {
  const n = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0), 1), slope = (r1 - r0) / (c1 - c0 || 1e-3);
  const ch = Math.abs(slope) > 2.5 ? '|' : Math.abs(slope) < 0.3 ? '-' : slope < 0 ? '/' : '\\';
  for (let k = 0; k <= n; k++) plot(strip, ctx, Math.round(c0 + ((c1 - c0) * k) / n), Math.round(r0 + ((r1 - r0) * k) / n), ch, ink, hue, tint);
}

// a tower crane: a mast from `base` up `h` rows (a lattice three cells wide with `wide`), a jib of `len` cells toward `dir`, a counter-jib with
// its weight, and an apex with ties. It returns what the live layer needs: the mast's column, the jib's row, the apex and the drop of the hook
function crane(strip, ctx, m, base, h, len, dir, o) {
  const jr = base - h, mid = m + (o.wide ? 1 : 0), back = Math.max(3, Math.round(len * 0.3)), apex = Math.max(2, Math.round(len * 0.16));
  for (let r = jr + 1; r <= base; r++) {
    plot(strip, ctx, m, r, '|', o.ink, o.hue, o.tint);
    if (o.wide) { plot(strip, ctx, m + 2, r, '|', o.ink, o.hue, o.tint); plot(strip, ctx, m + 1, r, r & 1 ? '/' : '\\', o.ink * 0.8, o.hue, o.tint * 0.9); }
  }
  for (let k = 1; k <= len; k++) { plot(strip, ctx, mid + dir * k, jr, k === len ? '+' : '=', o.ink, o.hue, o.tint); if (o.wide && k < len && k % 2) plot(strip, ctx, mid + dir * k, jr - 1, k % 4 === 1 ? '/' : '\\', o.ink * 0.7, o.hue, o.tint * 0.9); }
  for (let k = 1; k <= back; k++) plot(strip, ctx, mid - dir * k, jr, '=', o.ink, o.hue, o.tint);
  for (let k = back - 1; k <= back; k++) plot(strip, ctx, mid - dir * k, jr + 1, '▓', o.ink, o.hue, o.tint);
  plot(strip, ctx, mid, jr, '■', o.ink, o.hue, o.tint);
  for (let k = 1; k <= apex; k++) plot(strip, ctx, mid, jr - k - (o.wide ? 1 : 0), k === apex ? '^' : '|', o.ink, o.hue, o.tint);
  const tip = jr - apex - (o.wide ? 1 : 0);
  line(strip, ctx, mid + dir, tip + 1, mid + dir * Math.round(len * 0.7), jr - (o.wide ? 2 : 1), o.ink * 0.7, o.hue, o.tint * 0.8);
  line(strip, ctx, mid - dir, tip + 1, mid - dir * back, jr - 1, o.ink * 0.7, o.hue, o.tint * 0.8);
  return { m: mid, jr, len, dir, tip, drop: h - 3 };
}

// a building under construction: `clad` floors with a wall and windows, a floor of safety net, bare steel with bracing above. The lit windows go to
// `panes` as column, row and the height above the ground as a share; the joints of the top beam go to `joints`
function frame(strip, ctx, c, base, bays, bay, floors, F, clad, o, panes, joints) {
  const c1 = c + bays * bay, top = base - floors * F, wall = base - clad * F;
  erase(strip, c - 1, top - 2, c1 + 2, base);
  if (clad) strip.fill(c, wall, c1, base, o.solid, o.wall);
  for (let b = 0; b <= bays; b++) for (let r = top - 1; r <= base; r++) plot(strip, ctx, c + b * bay, r, '|', o.ink, r >= wall ? o.wall : o.steel, o.tint);
  for (let k = 1; k <= floors; k++) {
    const r = base - k * F, bare = k > clad;
    for (let q = c; q <= c1; q++) plot(strip, ctx, q, r, (q - c) % bay ? '=' : '+', o.ink, bare ? o.steel : o.wall, o.tint);
    for (let b = 0; b < bays; b++) {
      const q0 = c + b * bay, pick = cellRand(q0 * 17 + k, o.seed);
      if (k === clad && clad > 1) { for (let q = q0 + 1; q < q0 + bay; q++) for (let j = 1; j < F; j++) plot(strip, ctx, q, r + j, '░', o.ink * 0.9, GREEN, 0.85); continue; }
      if (!bare) {
        for (let q = q0 + 2; q < q0 + bay; q += 2) {
          const row = r + 1 + ((F - 2) >> 1);
          if (cellRand(q * 131 + row, o.seed + 1) < o.lit) { panes.push(strip.wrap(q), row, k / floors); plot(strip, ctx, q, row, '■', 0.7, BRASS, 0.9, o.hot); } else plot(strip, ctx, q, row, '·', 0.4, o.wall, 0.5);
        }
      } else if (pick < 0.5) for (let j = 1; j < F; j++) plot(strip, ctx, pick < 0.25 ? q0 + Math.round((j * bay) / F) : q0 + bay - Math.round((j * bay) / F), r + j, pick < 0.25 ? '\\' : '/', o.ink * 0.75, BLUE, 0.8);
    }
  }
  if (joints) for (let b = 0; b <= bays; b++) joints.push(strip.wrap(c + b * bay), top);
  return { c, c1, top, mid: c + (bays >> 1) * bay };
}

function paintSky(strip, ctx) {
  const horizon = baseRow(ctx, 0.12) + 4, u = unit(ctx);
  for (let r = ctx.top; r < horizon; r++) {
    const e = (r - ctx.top) / (horizon - ctx.top);
    for (let c = 0; c < strip.period; c++) if (cellRand(r * strip.period + c, 3) < 0.06 + 0.34 * e * e) { const i = r * strip.period + c; strip.amp[i] = 0.06 + 0.12 * e; strip.hue[i] = e > 0.5 ? BRASS : BLUE; strip.tint[i] = 0.55; }
  }
  haze(strip, ctx, { r0: ctx.top + 1, r1: ctx.top + 6, density: 0.3, seed: 8, ink: 0.4, hue: ROSE, tint: 0.6, run: [10, 30] });
  haze(strip, ctx, { r0: ctx.top + 8, r1: horizon - 2, density: 0.35, seed: 9, ink: 0.4, hue: BRASS, tint: 0.6, run: [8, 26] });
  celestial(strip, ctx, { c: Math.round(ctx.cols * 0.72), r: ctx.top + Math.round(2 + 5 * u), radius: Math.round(4.5 * u), hue: ROSE, hot: ctx.dark ? 0.35 : 0.45, halo: 7 });
}

function paintFar(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.12), room = base - ctx.top - 1;
  const hill = ridge(strip, ctx, { base: base + 2, height: 3, size: 30, seed: 11, ink: 0.4, hue: BLUE, tint: 0.6, solid: 0.15, fade: 30, texture: 0.4, glyphs: ':.·' });
  const far = skyline(strip, ctx, { base: hill, seed: 13, width: [5, 11], height: [Math.min(Math.round(5 * u), room >> 1), Math.min(Math.round(15 * u), room)], gap: [0, 3], roofs: ['flat', 'stepped', 'flat', 'pitched'], ink: 0.45, hue: BLUE, tint: 0.65, solid: 0.16, antenna: 0.25, window: { hue: BRASS, lit: 0.2, hot: 0.12, pitch: 2 } });
  farPanes = far.windows;
  far.buildings.forEach((b, n) => { if (cellRand(n, 15) < 0.3) crane(strip, ctx, b.c0 + 1 + (n % 3), b.top, 3 + (n % 3), 5 + (n % 4), n % 2 ? 1 : -1, { ink: 0.45, hue: BLUE, tint: 0.65 }); });
}

function paintTowers(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.36), room = base - ctx.top - 1;
  const crest = ground(strip, ctx, { row: base + 1, bumps: 1, size: 30, seed: 21, ink: 0.5, hue: BLUE, tint: 0.6, solid: 0.2, fade: 34, texture: 0.5, floor: 0.4, glyphs: '.,·:' });
  towerPanes = []; towerCranes = []; cars = [];
  const low = skyline(strip, ctx, { base: crest, seed: 23, width: [Math.round(8 * u), Math.round(15 * u)], height: [Math.min(Math.round(5 * u), room >> 2), Math.min(Math.round(12 * u), room >> 1)], gap: [1, 8], roofs: ['flat', 'pitched', 'stepped', 'flat'], ink: 0.55, hue: BLUE, tint: 0.75, solid: 0.22, antenna: 0.2, window: { hue: BRASS, lit: 0.45, hot: ctx.dark ? 0.22 : 0.18, pitch: 2 } });
  for (let k = 0; k < low.windows.length; k += 2) towerPanes.push(low.windows[k], low.windows[k + 1], 0.1);
  scatter(strip, 25, 30, 56, (c, n, rnd) => {
    const h = clamp(Math.round((20 + 26 * cellRand(n, 26)) * u), 4, Math.round(room * (0.6 + 0.4 * rnd))), F = h < 12 ? 2 : 3, floors = Math.max(2, Math.round(h / F));
    const bay = 4 + (n % 2), bays = 2 + Math.round(2 * rnd), clad = Math.round(floors * (0.25 + 0.55 * cellRand(n, 27)));
    const f = frame(strip, ctx, c, crest[c], bays, bay, floors, F, clad, { ink: 0.6, steel: BRASS, wall: BLUE, tint: 0.8, solid: 0.22, lit: 0.6, hot: ctx.dark ? 0.22 : 0.18, seed: 28 }, towerPanes, null);
    for (let r = f.top; r < crest[c]; r++) plot(strip, ctx, f.c1 + 1, r, '╎', 0.45, BRASS, 0.7);
    cars.push({ c: f.c1 + 1, top: f.top, base: crest[c] - 1, ph: rnd * 6.28 });
    if (n % 3 !== 2 && h > 8) towerCranes.push(crane(strip, ctx, c + (1 + (n % bays)) * bay, f.top - 1, Math.round((5 + 5 * rnd) * u), Math.round((12 + 9 * cellRand(n, 29)) * u), n % 2 ? 1 : -1, { ink: 0.6, hue: BRASS, tint: 0.85 }));
  });
}

function paintRiver(strip, ctx) {
  const u = unit(ctx), P = strip.period;
  waterRow = baseRow(ctx, 0.6); deckRow = waterRow - Math.round(11 * u);
  ground(strip, ctx, { row: waterRow, bumps: 0.6, size: 24, seed: 31, ink: 0.55, hue: BLUE, tint: 0.7, solid: 0.22, fade: 36, texture: 0.75, floor: 0.55, glyphs: '~-~·=-', edge: '~' });
  for (let c = 0; c < P; c++) for (let k = 1; k < 5; k++) if (cellRand(c * 7 + k, 32) < 0.3) plot(strip, ctx, c, waterRow + k, '=', 0.5, k < 3 ? ROSE : BRASS, 0.7, k === 1 ? 0.1 : 0);
  const built = (c) => wrapNoise(c, P, 33, 80) > 0.42;
  for (let c = 0; c < P; c++) {
    const done = built(c);
    strip.fill(c, deckRow, c, deckRow + 1, 0.24, ROSE);
    plot(strip, ctx, c, deckRow, done ? '=' : c % 4 ? '-' : '+', done ? 0.7 : 0.55, ROSE, 0.85);
    plot(strip, ctx, c, deckRow + 1, c & 1 ? '/' : '\\', 0.5, ROSE, 0.7);
    if (!done) continue;
    const rail = Math.max(2, Math.round(4 * u));
    plot(strip, ctx, c, deckRow - rail, '_', 0.55, ROSE, 0.8);
    if (c % 6 === 0) for (let k = 1; k < rail; k++) plot(strip, ctx, c, deckRow - k, '|', 0.55, ROSE, 0.8);
    else if (c % 6 === 2 || c % 6 === 4) plot(strip, ctx, c, deckRow - 1 - ((c % 6) >> 2), c % 12 < 6 ? '/' : '\\', 0.45, ROSE, 0.7);
  }
  scatter(strip, 35, 22, 34, (c, n) => {
    const w = 2 + (n % 2);
    strip.fill(c, deckRow + 2, c + w, waterRow + 2, 0.26, ROSE);
    for (let r = deckRow + 2; r <= waterRow + 1; r++) { plot(strip, ctx, c, r, '|', 0.6, ROSE, 0.8); plot(strip, ctx, c + w, r, '|', 0.6, ROSE, 0.8); if (r % 3 === 0) for (let q = c + 1; q < c + w; q++) plot(strip, ctx, q, r, '=', 0.45, ROSE, 0.7); }
    for (let q = c - 2; q <= c + w + 2; q++) plot(strip, ctx, q, waterRow + 1, '▒', 0.55, BRASS, 0.7);
    if (!built(c)) for (let r = deckRow + 2; r < waterRow; r++) for (const q of [c - 2, c - 1, c + w + 1, c + w + 2]) plot(strip, ctx, q, r, '#', 0.4, BRASS, 0.7);
  });
  scatter(strip, 37, 96, 150, (c, n, rnd) => {
    const h = Math.round((26 + 12 * rnd) * u), top = deckRow - h, fan = 5 + (n % 3);
    for (let r = top; r < deckRow; r++) { plot(strip, ctx, c, r, '|', 0.7, ROSE, 0.9); plot(strip, ctx, c + 2, r, '|', 0.7, ROSE, 0.9); if ((deckRow - r) % 5 === 2) plot(strip, ctx, c + 1, r, '=', 0.6, ROSE, 0.85); }
    plot(strip, ctx, c + 1, top - 1, '▲', 0.7, ROSE, 0.9);
    for (let k = 1; k <= fan; k++) for (const dir of [-1, 1]) line(strip, ctx, c + 1 + dir * 2, top + 1 + Math.round(((h * 0.6) * (k - 1)) / fan), c + 1 + dir * Math.round((h * 1.5 * (fan + 1 - k)) / fan), deckRow - 1, 0.45, BRASS, 0.75);
    tops.push(strip, c + 1, top - 1);
  });
}

// three silos on legs with a ladder and a filler pipe; steam leaves the tallest
function silos(strip, ctx, c, base, h, n) {
  for (let k = 0; k < 3; k++) {
    const tall = h - ((k + n) % 3) * 2, q = c + k * 7, rows = [' .---. ', ...Array.from({ length: tall - 5 }, (_, j) => (j % 4 === 1 ? '|=====|' : '|▒▒▒▒▒|')), ' \\▒▒▒/ ', '  \\▒/  ', ' /| |\\ ', ' || || '];
    sprite(strip, ctx, q, base - tall + 1, rows, { ink: 0.65, hue: k === 1 ? BLUE : BRASS, tint: 0.85, solid: 0.28 });
    if (k === 0) vents.push(strip, q + 3, base - tall);
  }
  line(strip, ctx, c + 21, base, c + 26, base - h + 3, 0.6, ROSE, 0.85);
  line(strip, ctx, c + 26, base - h + 3, c + 17, base - h - 1, 0.6, ROSE, 0.85);
}

// site cabins stacked in two or three storeys with a stair; their windows are lit
function cabins(strip, ctx, c, base, n) {
  const wide = 2 + (n % 2), storeys = 2 + ((n >> 1) % 2);
  for (let s = 0; s < storeys; s++) for (let k = 0; k < wide - (s === 2 ? 1 : 0); k++) {
    const q = c + k * 10, r = base - 3 - s * 4, hue = [GREEN, ROSE, BLUE][(s + k + n) % 3];
    sprite(strip, ctx, q, r, ['+--------+', '|        |', '|        |', '+--------+'], { ink: 0.65, hue, tint: 0.85, solid: 0.28 });
    for (let j = 2; j < 8; j += 3) { yardPanes.push(strip.wrap(q + j), r + 1, 0.05 + 0.05 * s); plot(strip, ctx, q + j, r + 1, '■', 0.75, BRASS, 0.95, ctx.dark ? 0.25 : 0.2); }
  }
  for (let k = 0; k < storeys * 4; k++) plot(strip, ctx, c - 1 - k, base - storeys * 4 + 1 + k, '\\', 0.6, BRASS, 0.8);
}

// a gantry crane: two lattice legs and a double girder; the trolley and its container are live
function gantry(strip, ctx, c, base, w, h) {
  const top = base - h;
  for (const q of [c, c + w]) for (let r = top + 2; r <= base; r++) { plot(strip, ctx, q, r, '|', 0.65, BRASS, 0.85); plot(strip, ctx, q + 2, r, '|', 0.65, BRASS, 0.85); plot(strip, ctx, q + 1, r, r & 1 ? '/' : '\\', 0.5, BLUE, 0.8); }
  for (let q = c - 5; q <= c + w + 7; q++) { plot(strip, ctx, q, top, '=', 0.7, BRASS, 0.9); plot(strip, ctx, q, top + 1, q % 2 ? '/' : '\\', 0.5, BRASS, 0.8); plot(strip, ctx, q, top + 2, '=', 0.65, BRASS, 0.85); }
  plot(strip, ctx, c + 1, top - 1, '■', 0.7, ROSE, 0.9); plot(strip, ctx, c + 2, top - 1, '■', 0.7, ROSE, 0.9);
  gantries.push({ c: c + 3, w: w - 4, top: top + 3, drop: h - 6, ph: cellRand(c, 44) * 6.28 });
}

function paintYard(strip, ctx) {
  const u = unit(ctx), base = baseRow(ctx, 0.82);
  yardStrip = strip; yardPanes = []; yardCranes = []; gantries = []; welds = []; vents = []; tops = tops.filter((_, k) => tops[k - (k % 3)] !== strip);
  const crest = ground(strip, ctx, { row: base, bumps: 2.4, size: 26, seed: 41, ink: 0.55, hue: BRASS, tint: 0.6, solid: 0.26, fade: 26, texture: 0.6, floor: 0.5, glyphs: '.,·:;' });
  scatter(strip, 43, 46, 74, (c, n, rnd) => {
    const b = crest[c], kind = n % 4;
    if (kind === 0 || kind === 2) {
      const bay = kind ? 7 : 6, bays = Math.max(2, Math.round((2 + 3 * rnd) * u)), F = Math.max(3, Math.round((kind ? 6 : 5) * u)), floors = 3 + Math.round(2 * cellRand(n, 45)), clad = kind ? 2 : 0;
      const f = frame(strip, ctx, c + 8, b, bays, bay, floors, F, clad, { ink: 0.7, steel: ROSE, wall: BLUE, tint: 0.9, solid: 0.26, lit: 0.7, hot: ctx.dark ? 0.25 : 0.2, seed: 46 }, yardPanes, welds);
      if (ctx.solved > 0.5) { plot(strip, ctx, f.mid, f.top - 2, '|', 0.7, GREEN, 0.9); plot(strip, ctx, f.mid, f.top - 3, '▲', 0.8, GREEN, 0.95, 0.2); plot(strip, ctx, f.mid, f.top - 4, '^', 0.8, GREEN, 0.95, 0.2); }
      const cr = crane(strip, ctx, kind ? f.c1 + 4 : c, b, Math.round((48 + 16 * rnd) * u), Math.round((30 + 10 * cellRand(n, 47)) * u), kind ? -1 : 1, { ink: 0.75, hue: BRASS, tint: 0.95, wide: true });
      yardCranes.push(cr); tops.push(strip, cr.m, cr.tip);
    } else if (kind === 1) gantry(strip, ctx, c + 4, b, Math.round((22 + 10 * rnd) * u), Math.round((22 + 8 * rnd) * u));
    else if (n % 8 === 3) silos(strip, ctx, c + 4, b, Math.round((20 + 6 * rnd) * u), n);
    else cabins(strip, ctx, c + 12, b, n);
  });
  scatter(strip, 49, 7, 16, (c, n, rnd) => {
    const r = Math.min(ctx.ground - 3, crest[c] + 4 + Math.round(22 * u * cellRand(n, 50)));
    if (r < crest[c] + 3) return;
    if (n % 5 === 4) { sprite(strip, ctx, c, r - 2, ['  /▒\\  ', ' /▒▒▒\\ ', '/▒▒▒▒▒\\'], { ink: 0.6, hue: BRASS, tint: 0.8, solid: 0.28 }); return; }
    if (n % 5 === 2) { sprite(strip, ctx, c, r - 1, [' OOO ', 'OOOO'], { ink: 0.65, hue: BLUE, tint: 0.85, solid: 0.28 }); return; }
    const w = 5 + Math.round(3 * rnd), tall = 1 + Math.round(2 * cellRand(n, 51));
    for (let k = 0; k < tall; k++) sprite(strip, ctx, c + (k === 2 ? 1 : 0), r - k, [`▓${(k + n) % 2 ? '▒' : '░'}`.padEnd(w - 1, (k + n) % 2 ? '▒' : '░') + '▓'], { ink: 0.65, hue: HUES[(n + k * 3) % 4], tint: 0.9, solid: 0.3 });
  });
}

function paintStreet(strip, ctx) {
  const u = unit(ctx), P = strip.period;
  streetRow = ctx.ground; lampHeight = Math.round(34 * u);
  const crest = ground(strip, ctx, { row: streetRow, bumps: 1, size: 20, seed: 61, ink: 0.6, hue: BLUE, tint: 0.6, solid: 0.3, fade: 12, texture: 0.8, floor: 0.6, glyphs: '.,·:=-' });
  for (let c = 0; c < P; c++) {
    const kind = wrapNoise(c, P, 63, 36), gate = wrapNoise(c, P, 64, 18) > 0.8, b = crest[c];
    if (gate) { if (c % 5 === 0) plot(strip, ctx, c, b - 1, '▲', 0.75, ROSE, 0.95, 0.15); continue; }
    if (kind > 0.45) {
      strip.fill(c, b - 4, c, b - 1, 0.3, GREEN);
      for (let k = 1; k <= 4; k++) plot(strip, ctx, c, b - k, c % 9 === 0 ? '|' : k === 4 ? '=' : k === 2 && c % 9 > 2 && c % 9 < 7 ? '░' : '▒', k === 4 ? 0.75 : 0.6, k === 4 ? BRASS : GREEN, 0.85);
    } else for (let k = 1; k <= 3; k++) plot(strip, ctx, c, b - k, c % 7 === 0 ? '|' : k === 3 ? '-' : '#', c % 7 === 0 ? 0.7 : 0.45, BRASS, 0.8);
  }
  lamps = [];
  scatter(strip, 65, 40, 72, (c, n) => {
    const h = lampHeight - (n % 3) * 3;
    lamps.push(c + 2, streetRow - h);
    for (let r = streetRow - h; r < streetRow; r++) plot(strip, ctx, c, r, '|', 0.75, BRASS, 0.9);
    plot(strip, ctx, c + 1, streetRow - h, '_', 0.7, BRASS, 0.9); plot(strip, ctx, c + 2, streetRow - h, '●', 0.85, BRASS, 1, ctx.dark ? 0.3 : 0.25);
  });
  scatter(strip, 67, 12, 30, (c, n, rnd) => {
    const r = streetRow + 2 + Math.round(4 * rnd) + (u < 0.6 ? 4 : 0), kind = n % 6; // a phone shows only the rows under the ground line
    if (kind === 0) sprite(strip, ctx, c, r - 4, EXCAVATOR, { ink: 0.7, hue: BRASS, tint: 0.9, solid: 0.3 });
    else if (kind === 3) sprite(strip, ctx, c, r - 3, MIXER, { ink: 0.7, hue: ROSE, tint: 0.9, solid: 0.3 });
    else if (kind === 1) for (let k = 0; k < 3 + (n % 3); k++) { plot(strip, ctx, c + k * 3, r, '▲', 0.75, ROSE, 0.95, 0.1); plot(strip, ctx, c + k * 3, r + 1, '=', 0.6, ROSE, 0.8); }
    else if (kind === 2) sprite(strip, ctx, c, r - 2, ['[==]  [==]', '[▒▒][==][▒▒]', '[▒▒][▒▒][▒▒]'], { ink: 0.65, hue: n % 4 ? BLUE : GREEN, tint: 0.85, solid: 0.3 });
    else if (kind === 4) sprite(strip, ctx, c, r - 1, [' OOOOO ', 'OOOOOO'], { ink: 0.65, hue: BRASS, tint: 0.85, solid: 0.3 });
    else { sprite(strip, ctx, c, r - 3, ['/▲\\', ' | ', ' | '], { ink: 0.7, hue: ROSE, tint: 0.9, solid: 0.3 }); sprite(strip, ctx, c + 5, r - 1, ['(▒)(▒)', '(▒)(▒)'], { ink: 0.65, hue: BLUE, tint: 0.85, solid: 0.3 }); }
  });
}

// how lit the site is: more floors as the sun sinks and with every finished entry, all of them once solved; during a solve a wave from the ground up
function unlit(c, r, level, ctx) {
  if (ctx.solved > 0.5) return waveAge < WAVE_LIFE && level > waveAge / WAVE_LIFE * 1.3;
  const dusk = 0.5 - 0.5 * Math.cos((6.283 * ctx.time) / SUN_PERIOD);
  return cellRand(c * 97 + r, 61) > 0.3 + 0.5 * dusk + kick;
}

function livePanes(live, ctx, list, step, hue) {
  for (let k = 0; k < list.length; k += step) if (unlit(list[k], list[k + 1], step === 3 ? list[k + 2] : 0.2, ctx)) plot(live, ctx, list[k], list[k + 1], '·', 0.4, hue, 0.4);
}

// the trolley of a crane with its hook and load, and the beacon on its apex
function liveCrane(live, ctx, cr, n, big) {
  const t = ctx.time, out = 0.5 + 0.4 * Math.sin(t * 0.08 + n * 2.1), x = cr.m + cr.dir * Math.round(2 + (cr.len - 3) * out);
  const k = hoistAge / HOIST_LIFE, rest = cr.drop * (0.5 + 0.3 * Math.sin(t * 0.11 + n * 1.7));
  const hang = Math.max(2, Math.round(big && k < 1 ? rest + (cr.drop * (1 - 0.9 * smooth(0.1, 0.8, k)) - rest) * smooth(0, 0.1, k) * smooth(1, 0.9, k) : Math.min(rest, big ? cr.drop : 6)));
  const flare = beaconAge < BEACON_LIFE ? Math.sin((Math.PI * beaconAge) / BEACON_LIFE) : 0;
  plot(live, ctx, x, cr.jr + 1, '■', 0.7, BRASS, 0.9);
  for (let q = 2; q <= hang; q++) plot(live, ctx, x, cr.jr + q, '|', 0.5, BRASS, 0.7);
  for (let q = -(big ? 3 : 1); q <= (big ? 3 : 1); q++) plot(live, ctx, x + q, cr.jr + hang + 1, '=', 0.8, big ? ROSE : BRASS, 0.95, big && k < 1 ? 0.4 : 0.1);
  plot(live, ctx, cr.m, cr.tip, '●', 0.8, ROSE, 1, (ctx.dark ? 0.2 : 0.15) * (0.6 + 0.4 * Math.sin(t * 0.9 + n)) + 0.6 * flare);
}

function liveFar(live, ctx) {
  for (let k = 0; k < farPanes.length; k += 2) if (cellRand(farPanes[k] * 31 + farPanes[k + 1], 71) > 0.35 + 0.65 * Math.max(ctx.solved, 0.5 - 0.5 * Math.cos((6.283 * ctx.time) / SUN_PERIOD))) plot(live, ctx, farPanes[k], farPanes[k + 1], '·', 0.3, BLUE, 0.4);
}

function liveTowers(live, ctx) {
  livePanes(live, ctx, towerPanes, 3, BLUE);
  towerCranes.forEach((cr, n) => liveCrane(live, ctx, cr, n, false));
  for (const car of cars) plot(live, ctx, car.c, Math.round(car.base - (0.5 + 0.5 * Math.sin(ctx.time * 0.2 + car.ph)) * (car.base - car.top - 1)), '■', 0.7, ROSE, 0.95, 0.1);
}

// the swell of the river, two barges, and the freight train on the deck
function liveRiver(live, ctx) {
  if (ctx.still) return;
  const t = ctx.time, P = live.period;
  for (let k = 0; k < 90; k++) {
    const c = Math.floor(cellRand(k, 81) * P + t * (0.4 + 0.5 * cellRand(k, 82))), r = waterRow + 1 + Math.floor(cellRand(k, 83) * 16), glint = Math.sin(t * 0.5 + k);
    if (glint > 0.2) { plot(live, ctx, c, r, '~', 0.6, k % 3 ? BLUE : ROSE, 0.85, 0.2 * glint); plot(live, ctx, c + 1, r, '-', 0.5, BLUE, 0.7); }
  }
  for (let b = 0; b < 2; b++) {
    const c = Math.floor(P * (0.2 + 0.5 * b) + t * (0.45 + 0.2 * b)), r = waterRow + 3 + b * 6 + Math.round(0.6 * Math.sin(t * 0.6 + b)), hue = b ? GREEN : BRASS;
    const rows = b ? ['      |\\      ', '  ▒▒▒ | \\  __ ', '\\▓▓▓▓▓▓▓▓▓▓▓▓/'] : ['  /▒▒\\/▒▒▒\\  _■_ ', '\\▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓/'];
    rows.forEach((row, j) => { for (let q = 0; q < row.length; q++) if (row[q] !== ' ') plot(live, ctx, c + q, r - rows.length + 1 + j, row[q], 0.7, row[q] === '▓' ? hue : row[q] === '▒' ? BRASS : ROSE, 0.9, row[q] === '■' ? 0.3 : 0); });
  }
  if (trainAge * TRAIN_SPEED > P + TRAIN_CARS * CAR + 8) return;
  const head = Math.floor(trainAge * TRAIN_SPEED) - 4;
  for (let k = 0; k < TRAIN_CARS * CAR + 5; k++) {
    const c = head - k, car = Math.floor((k - 5) / CAR), gap = k >= 5 && (k - 5) % CAR === CAR - 1;
    plot(live, ctx, c, deckRow - 1, gap ? '-' : k < 5 ? '█' : '▓', 0.75, k < 5 ? BRASS : HUES[car % 4], 0.95, k === 0 ? 0.5 : 0);
    if (!gap && (k < 4 && k > 0 || k >= 5 && car % 3 !== 2)) plot(live, ctx, c, deckRow - 2, k < 5 ? '▓' : '▒', 0.7, k < 5 ? BRASS : HUES[car % 4], 0.9);
  }
}

function liveYard(live, ctx) {
  const t = ctx.time;
  livePanes(live, ctx, yardPanes, 3, BLUE);
  yardCranes.forEach((cr, n) => liveCrane(live, ctx, cr, n + 5, true));
  for (const g of gantries) {
    const x = g.c + Math.round(g.w * (0.5 + 0.5 * Math.sin(t * 0.1 + g.ph))), hang = 2 + Math.round((g.drop - 4) * (0.5 + 0.5 * Math.sin(t * 0.17 + g.ph * 2)));
    plot(live, ctx, x, g.top, '■', 0.7, ROSE, 0.9); plot(live, ctx, x + 1, g.top, '■', 0.7, ROSE, 0.9);
    for (let q = 1; q <= hang; q++) plot(live, ctx, x, g.top + q, '|', 0.5, BRASS, 0.7);
    for (let q = -2; q <= 3; q++) { plot(live, ctx, x + q, g.top + hang + 1, '▓', 0.7, GREEN, 0.9); plot(live, ctx, x + q, g.top + hang + 2, '▓', 0.7, GREEN, 0.9); }
  }
  if (rivet && rivetAge < RIVET_LIFE) {
    const k = Math.sin((Math.PI * rivetAge) / RIVET_LIFE);
    plot(live, ctx, rivet[0], rivet[1], '*', 0.9, BRASS, 1, k);
    for (const dc of [-1, 1]) plot(live, ctx, rivet[0] + dc, rivet[1] - 1, '·', 0.7 * k, BRASS, 0.9, 0.6 * k);
  }
}

// the lamps, two workers who walk against each other, and a truck that passes
function liveStreet(live, ctx) {
  const t = ctx.time, P = live.period, dusk = 0.5 - 0.5 * Math.cos((6.283 * t) / SUN_PERIOD);
  for (let k = 0; k < lamps.length; k += 2) plot(live, ctx, lamps[k], lamps[k + 1], '●', 0.85, BRASS, 1, (ctx.dark ? 0.3 : 0.25) * (0.5 + 0.5 * dusk) + 0.3 * ctx.solved);
  if (ctx.still) return;
  for (let w = 0; w < 2; w++) {
    const c = w ? P - (Math.floor(t * 0.8) % P) : Math.floor(t * 1.1 + 40) % P, step = Math.floor(t * 1.6 + w) % 2, r = streetRow + 1 + w * 5;
    [' ▄ ', ' ● ', '/|\\', step ? '/ \\' : ' | '].forEach((row, j) => { for (let q = 0; q < 3; q++) if (row[q] !== ' ') plot(live, ctx, c + q, r - 3 + j, row[q] === '▄' ? '_' : row[q], 0.8, j < 1 ? BRASS : w ? GREEN : ROSE, 0.95, j === 0 ? 0.3 : 0); });
  }
  const c = Math.floor(t * 2.4) % P, r = streetRow + 7;
  ['  ▒▒▒▒▒▒ __ ', ' /▒▒▒▒▒▒|■ \\', '=o==o=====o='].forEach((row, j) => { for (let q = 0; q < row.length; q++) if (row[q] !== ' ') plot(live, ctx, c + q, r - 2 + j, row[q], 0.8, row[q] === '▒' ? BRASS : GREEN, 0.95, row[q] === '■' ? 0.3 : 0); });
}

// the entry of `list` (triples of strip, column, row) nearest to canvas x on the screen, as [x, row, column], or null
function nearest(list, x, step) {
  let best = null;
  for (let k = 0; k < list.length; k += step) {
    const at = (step === 3 ? list[k] : yardStrip).x(list[k + step - 2]);
    if (!best || Math.abs(at - x) < Math.abs(best[0] - x)) best = [at, list[k + step - 1], list[k + step - 2]];
  }
  return best;
}

function sparks(ctx, x, y, n, speed, hue) {
  for (let i = 0; i < n; i++) { const k = ++seq, a = cellRand(k, 1) * 6.283, v = speed * (0.5 + 0.5 * cellRand(k, 2)); ctx.emit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - speed * 0.3, life: 0, span: 0.7 + cellRand(k, 3), hue: hue ?? HUES[k & 3], spark: true }); }
}

/**
 * The scene of Labor Day.
 * @type {import('../ambient.js').Scene}
 */
export default {
  id: 'labor-day',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: paintSky },
    { id: 'far', depth: 0.12, period: PERIOD.far, paint: paintFar, live: liveFar },
    { id: 'towers', depth: 0.36, period: PERIOD.towers, paint: paintTowers, live: liveTowers },
    { id: 'river', depth: 0.6, period: PERIOD.river, paint: paintRiver, live: liveRiver },
    { id: 'yard', depth: 0.82, period: PERIOD.yard, paint: paintYard, live: liveYard },
    { id: 'street', depth: 1, period: PERIOD.street, paint: paintStreet, live: liveStreet },
  ],

  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],

  react(kind, d, ctx) {
    if (kind === 'type' && yardStrip) {
      const at = nearest(welds, Number.isFinite(d.x) ? d.x : ctx.width / 2, 2);
      if (!at) return;
      rivet = [at[2], at[1]]; rivetAge = 0;
      sparks(ctx, at[0], yOf(ctx, at[1]), 7, 34, BRASS);
    } else if (kind === 'word') { hoistAge = 0; kick = Math.min(kick + 0.08, 0.3); }
    else if (kind === 'check' || kind === 'reveal') beaconAge = 0;
    else if (kind === 'solve') { waveAge = 0; burstAge = 0; burstAt = 0; hoistAge = 0; beaconAge = 0; }
    else if (kind === 'load') kick = 0;
  },

  busy: () => rivetAge < RIVET_LIFE || hoistAge < HOIST_LIFE || beaconAge < BEACON_LIFE || waveAge < WAVE_LIFE || burstAge < BURST_LIFE,

  paint(layer, ctx) {
    const dt = ctx.dt, t = ctx.time;
    rivetAge += dt; hoistAge += dt; beaconAge += dt; waveAge += dt; burstAge += dt; trainAge += dt;
    if (!ctx.still && trainAge * TRAIN_SPEED > 600 && t >= trainAt) { trainAge = 0; trainAt = t + TRAIN_EVERY * (0.8 + 0.5 * cellRand(++trainCount, 9)); }
    if (burstAge < BURST_LIFE && burstAge >= burstAt) {
      burstAt = burstAge + 0.2;
      const k = ++seq, top = tops.length ? nearest(tops, ctx.width * cellRand(k, 4), 3) : null;
      sparks(ctx, ctx.width * (0.06 + 0.88 * cellRand(k, 1)), yOf(ctx, ctx.top + 3 + Math.round(10 * cellRand(k, 2))), 20, 46);
      if (top && top[0] > 0 && top[0] < ctx.width) sparks(ctx, top[0], yOf(ctx, top[1]), 8, 30);
    }
  },

  particles: {
    max: 60,
    rate: 9,
    spawn(ctx) {
      const n = ++spawned;
      if (n % 3 === 0 && vents.length) {
        const k = 3 * (n % (vents.length / 3));
        return { x: vents[k].x(vents[k + 1]), y: yOf(ctx, vents[k + 2]), vy: -(6 + cellRand(n, 2) * 4), ph: cellRand(n, 4) * 6.28, life: 0, span: 5 + cellRand(n, 3) * 3 };
      }
      if (ctx.time % WELD_EVERY > WELD_SPAN || !welds.length) return { x: -9, y: -9, life: 9, span: 1 };
      const k = 2 * (Math.floor(ctx.time / WELD_EVERY) * 7 % (welds.length / 2));
      return { x: yardStrip.x(welds[k]), y: yOf(ctx, welds[k + 1]), vx: (cellRand(n, 1) - 0.5) * 38, vy: -8 - cellRand(n, 2) * 16, life: 0, span: 0.5 + cellRand(n, 3) * 0.5, hue: BRASS, spark: true, heavy: true };
    },
    step(p, dt) {
      p.life += dt;
      if (p.spark) { p.vy += (p.heavy ? 55 : 24) * dt; p.x += p.vx * dt; p.y += p.vy * dt; } else { p.y += p.vy * dt; p.x += Math.sin(p.life + p.ph) * 4 * dt; }
      return p.life < p.span;
    },
    sprite(p, ctx) {
      if (p.spark) return [p.life < p.span * 0.6 ? '*' : '·', 0.75 * (1 - 0.6 * p.life / p.span), 0.95, ctx.dark ? 0.5 : 0.3, p.hue];
      return [p.life < p.span * 0.5 ? 'o' : '·', 0.45 * (1 - p.life / p.span) + 0.1, 0.3, 0, BLUE];
    },
  },
};
