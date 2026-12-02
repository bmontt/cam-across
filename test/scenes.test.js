// Every palette has a scene; no scene spells a puzzle answer; the scenes made of depth layers have a valid shape and paint the same picture every time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/lib/bank.js';
import { PALETTE_IDS } from '../public/js/palette.js';
import { sceneFor } from '../public/js/scenes/index.js';
import { GLYPHS } from '../public/js/ambient-field.js';
import { clamp, smooth, plot, picture, xOf, yOf, colAt, rowAt, wrapNoise, baseRow, unit, ridge, ground, skyline, treeline, haze, scatter, sprite } from '../public/js/scenes/kit.js';
import { createRenderer2d } from '../public/js/ambient-field-2d.js';
import { makeDepth, wipeStrip, periodOf, speedOf, cue, DRIFT, MAX_LAYERS } from '../public/js/scenes/depth.js';

const scenesDir = path.join(ROOT, 'public', 'js', 'scenes');
const puzzlesDir = path.join(ROOT, 'public', 'puzzles');

// words that a scene may spell although some puzzle also has them as an answer: the holiday's or the theme's own word
const ALLOWED = new Set([
  'CAM', 'ACROSS', 'DOWN', 'QED',
  'SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY',
  'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER',
]);

const answers = new Set();
for (const file of readdirSync(puzzlesDir)) {
  if (!/^\d{4}-\d{2}-\d{2}\.json$/.test(file)) continue;
  const p = JSON.parse(readFileSync(path.join(puzzlesDir, file), 'utf8'));
  for (const e of [...p.across, ...p.down]) answers.add(e.a);
}

test('every palette resolves to its own scene', () => {
  for (const id of PALETTE_IDS) {
    const scene = sceneFor(id);
    assert.equal(scene.id, id === 'mood-puzzles' ? 'field' : id, `scene of ${id}`);
    assert.equal(typeof scene.paint, 'function', `${id} has paint`);
  }
  assert.equal(sceneFor('no-such-palette').id, 'field');
});

test('no scene spells a puzzle answer', () => {
  const hits = [];
  for (const file of readdirSync(scenesDir).filter((f) => f.endsWith('.js'))) {
    const text = readFileSync(path.join(scenesDir, file), 'utf8');
    for (const [, word] of text.matchAll(/(['"`])([A-Z]{4,})\1/g)) {
      if (answers.has(word) && !ALLOWED.has(word)) hits.push(`${file}: ${word}`);
    }
  }
  assert.deepEqual(hits, [], 'a scene spells an answer: remove it or, if it is the theme\'s own word, add it to ALLOWED');
});

test('the digits are in the glyph atlas', () => {
  for (const ch of '0123456789') assert.ok(GLYPHS.includes(ch), `digit ${ch}`);
});

test('kit helpers', () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-1, 0, 3), 0);
  assert.equal(smooth(0, 1, 0.5), 0.5);
  assert.equal(smooth(0, 1, 2), 1);
  const ctx = { lines: [10, 20], cell: 7, glyph: (ch) => GLYPHS.indexOf(ch) + 1 };
  assert.equal(xOf(ctx, 3), 31);
  assert.equal(yOf(ctx, 2), 34);
  assert.equal(colAt(ctx, xOf(ctx, 9)), 9);
  assert.equal(rowAt(ctx, yOf(ctx, 4)), 4);
  const layer = { cols: 4, rows: 2, hue: new Float32Array(8), glyphs: [], put(c, r, g, ink, tint, hot) { this.glyphs.push([c, r, g, ink, tint, hot]); } };
  plot(layer, ctx, 1, 1, '·', 0.5, 0.7, 0.4, 0.1);
  plot(layer, ctx, 9, 9, '·', 0.5, 0.7);
  assert.deepEqual(layer.glyphs, [[1, 1, 1, 0.5, 0.4, 0.1]]);
  assert.equal(layer.hue[5], Math.fround(0.7));
  layer.glyphs.length = 0;
  picture(layer, ctx, 0, 0, ['·  ·', ' ◆'], 0.5, 0.2);
  assert.deepEqual(layer.glyphs.map(([c, r]) => [c, r]), [[0, 0], [3, 0], [1, 1]]);
});

// a SceneCtx with the fields that a layer's `paint` reads, for a 2005 x 1100 page
const mockCtx = (dark) => ({
  cols: 286, rows: 157, top: 0, bottom: 14, ground: 148, hues: [0.2, 0.5, 0.7, 0.9], dark, solved: 0, still: false, time: 0, cell: 7, lines: [3, 3],
  glyph: (ch) => GLYPHS.indexOf(ch) + 1, BLANK: 255,
  margins: { left: { c0: 0, c1: 56, r0: 18, r1: 140 }, right: { c0: 229, c1: 285, r0: 18, r1: 140 } },
  page: { c0: 0, c1: 285, r0: 0, r1: 156 }, free: [{ c0: 10, c1: 100, r0: 3, r1: 12 }],
});
const LAYERED = ['christmas', 'day-harbor', 'mood-music'];
const ACCEPTED = ['mood-world', 'presidents-day', 'mood-puzzles'];

// every cell array of a painted strip, joined, for comparing two paintings
const picture0 = (strip) => [strip.amp, strip.hue, strip.glyph, strip.ink, strip.tint, strip.hot, strip.solid].map((a) => Array.from(a).join()).join('|');

function paintLayers(scene, dark) {
  const ctx = mockCtx(dark);
  return scene.layers.map((spec) => {
    const d = makeDepth(spec, ctx.cols, ctx.rows);
    wipeStrip(d.strip);
    spec.paint(d.strip, ctx);
    return d.strip;
  });
}

test('depth helpers wrap seamlessly at the period', () => {
  const period = 200;
  for (const [seed, size] of [[1, 30], [7, 12], [3, 55]]) {
    for (const x of [0, 17.3, 99, 199.9]) assert.equal(wrapNoise(x, period, seed, size), wrapNoise(x + period, period, seed, size), `wrapNoise ${seed} ${x}`);
    assert.ok(Math.abs(wrapNoise(period - 0.5, period, seed, size) - wrapNoise(0, period, seed, size)) < 0.15, `wrapNoise is continuous across the seam (${seed})`);
  }
  const spec = { id: 'x', depth: 0.5, paint() {} }, ctx = mockCtx(true), strip = makeDepth(spec, ctx.cols, ctx.rows).strip, P = strip.period;
  strip.put(P + 3, 5, 1, 0.5);
  strip.put(-1, 6, 1, 0.5);
  assert.equal(strip.glyph[5 * P + 3], 1);
  assert.equal(strip.glyph[6 * P + P - 1], 1);
  const crest = ridge(strip, ctx, { base: 60, height: 20, size: 30, seed: 5, ink: 0.4, hue: 0.2 });
  const steps = Array.from(crest, (v, i) => Math.abs(v - crest[(i + 1) % P]));
  assert.ok(steps[P - 1] <= Math.max(...steps.slice(0, P - 1)), 'the crest is as smooth across the seam as anywhere');
  for (const r of [60, 90]) assert.ok(strip.solid[r * P] > 0 && strip.solid[r * P + P - 1] > 0, `the body reaches both ends of row ${r}`);
  wipeStrip(strip);
  const town = skyline(strip, ctx, { base: 80, seed: 2, width: [8, 12], height: [6, 10], gap: [1, 4], roofs: ['flat', 'pitched', 'spire', 'stepped'], ink: 0.5, hue: 0.5, window: { hue: 0.7, lit: 0.5 } });
  assert.ok(town.buildings.length > 5 && town.windows.length > 20, 'a skyline fills the strip');
  assert.ok(treeline(strip, ctx, { base: 100, seed: 3, spacing: [4, 9], height: [5, 9], ink: 0.5, hue: 0.2 }).length > 10);
  ground(strip, ctx, { row: 120, bumps: 2, seed: 6, ink: 0.5, hue: 0.2 });
  haze(strip, ctx, { r0: 30, r1: 36, density: 0.5, seed: 8, ink: 0.4, hue: 0.5 });
  sprite(strip, ctx, P - 2, 50, ['/\\', '||'], { ink: 0.5, hue: 0.5 });
  let n = 0;
  scatter(strip, 4, 5, 9, () => n++);
  assert.ok(n > P / 9 - 2 && n < P / 5 + 2, 'scatter keeps its spacing');
});

test('the layout helpers put every layer on the page', () => {
  const ctx = mockCtx(true), narrow = { ...ctx, ground: 67, bottom: 10, margins: { left: { c0: 0, c1: -1 }, right: { c0: 53, c1: 52 } } };
  for (const c of [ctx, narrow]) {
    let last = -1;
    for (const d of [0, 0.12, 0.3, 0.5, 0.7, 0.9, 1]) {
      const r = baseRow(c, d);
      assert.ok(r >= c.bottom - 8 && r <= c.ground, `baseRow ${d} is on the page`);
      assert.ok(r >= last, 'baseRow does not go back up');
      last = r;
    }
    assert.equal(baseRow(c, 1), c.ground);
  }
  assert.ok(unit(ctx) > 0.95 && unit(ctx) < 1.1, 'a wide page draws features at their natural size');
  assert.ok(unit({ ground: 60, bottom: 10 }) >= 0.55 && unit({ ground: 400, bottom: 10 }) <= 1.4);
  assert.equal(periodOf(286) % 4, 0);
  assert.ok(periodOf(286) >= 286 * 1.5 && periodOf(286, 560) === 560);
  assert.ok(speedOf(1) === 1 && speedOf(0) < 0.05 && speedOf(0.6) < speedOf(0.8));
  assert.ok(2005 / (DRIFT * speedOf(1)) >= 60, 'the foreground takes a minute or more to cross a wide window');
  assert.ok(cue(0).ink < cue(1).ink && cue(0).tint < cue(1).tint && cue(0).solid < cue(1).solid);
});

test('a layered scene has a valid shape', () => {
  for (const id of LAYERED) {
    const scene = sceneFor(id);
    assert.equal(scene.fullPage, true, `${id} is a full-page scene`);
    assert.ok(scene.layers.length >= 4 && scene.layers.length <= MAX_LAYERS, `${id}: 4 to ${MAX_LAYERS} layers`);
    assert.equal(new Set(scene.layers.map((l) => l.id)).size, scene.layers.length, `${id}: layer ids are unique`);
    scene.layers.forEach((l, k) => {
      assert.ok(l.depth >= 0 && l.depth <= 1, `${id}/${l.id}: depth`);
      if (k) assert.ok(l.depth > scene.layers[k - 1].depth, `${id}/${l.id}: layers are listed far to near`);
      assert.equal(typeof l.paint, 'function', `${id}/${l.id}: paint`);
      assert.ok(l.live === undefined || typeof l.live === 'function', `${id}/${l.id}: live`);
      assert.ok(l.speed === undefined || (l.speed > 0 && l.speed <= 1), `${id}/${l.id}: speed`);
      assert.ok(l.period === undefined || l.period % 4 === 0, `${id}/${l.id}: the period is a multiple of 4`);
    });
    assert.equal(scene.layers[0].depth, 0, `${id}: the sky is the farthest layer`);
    assert.equal(scene.layers.at(-1).depth, 1, `${id}: the foreground is the nearest layer`);
    assert.ok(!('character' in scene) && !scene.paintStatic, `${id}: no character, no static layer`);
    assert.equal(typeof scene.lift, 'function', `${id} lifts its foreground strip`);
  }
});

test('a layered scene paints the same picture every time, in both themes', () => {
  for (const id of LAYERED) {
    for (const dark of [true, false]) {
      const a = paintLayers(sceneFor(id), dark).map(picture0), b = paintLayers(sceneFor(id), dark).map(picture0);
      assert.deepEqual(a, b, `${id} (${dark ? 'dark' : 'light'}) is deterministic`);
    }
    const strips = paintLayers(sceneFor(id), true);
    strips.slice(1).forEach((strip, k) => {
      const filled = strip.solid.reduce((n, v) => n + (v > 0 ? 1 : 0), 0);
      assert.ok(filled > strip.period * 8, `${id}: layer ${k + 1} has a body`);
    });
  }
});

test('the accepted scenes are not made of layers', () => {
  for (const id of ACCEPTED) assert.equal(sceneFor(id).layers, undefined, `${id} draws as it always did`);
});

// the Canvas 2D renderer on a recording canvas: what each drawImage onto the page canvas was drawn with
function drawLayeredFrame2d() {
  const log = [];
  const fake = (main) => {
    const c = { width: 0, height: 0, style: {}, addEventListener() {} };
    const g = { canvas: c, globalAlpha: 1, globalCompositeOperation: 'source-over', fillStyle: '' };
    for (const m of ['setTransform', 'clearRect', 'fillRect', 'putImageData', 'beginPath', 'arc', 'fill', 'stroke', 'moveTo', 'lineTo', 'rect', 'clip', 'save', 'restore', 'fillText']) g[m] = () => {};
    g.drawImage = (src) => { if (main) log.push({ op: g.globalCompositeOperation, alpha: g.globalAlpha, width: src.width }); };
    g.createImageData = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
    c.getContext = () => g;
    return c;
  };
  const had = 'document' in globalThis, before = globalThis.document;
  globalThis.document = { createElement: () => fake(false) };
  try {
    const canvas = fake(true);
    canvas.width = 32; canvas.height = 24;
    const r = createRenderer2d(canvas), cols = 8, rows = 6, period = 12, cell = 4, n = period * rows * 4;
    r.layout({ cols, rows, cell, origin: [0, 0], mono: 'monospace' });
    r.planes([{ cols: period, rows }, { cols: period, rows }]);
    const plane = (live) => {
      const base0 = new Uint8Array(n), base1 = new Uint8Array(n);
      if (live) { base1[0] = 1; base1[1] = 100; } // a glyph cell, drawn each frame, with an alpha under 1
      return { cols: period, rows, base0, base1, cur0: base0, cur1: base1, version: 1, offset: 3, span: [0, rows - 1], blocks: [], full: rows, limit: rows, liveIdx: Int32Array.of(0), liveN: live ? 1 : 0 };
    };
    const data0 = new Uint8Array(cols * rows * 4).fill(255);
    r.draw({ data0, data1: new Uint8Array(cols * rows * 4), alpha: 1, solved: 0, lit: 0, surge: 0, dark: false, key: 'k', ink: [0.5, 0.5, 0.5], hot: [1, 1, 1], acc: Array.from({ length: 4 }, () => [0.2, 0.4, 0.8]), calm: [0.4, 0.5], planes: [plane(true), plane(false)] });
    return { log, period: period * cell };
  } finally {
    if (had) globalThis.document = before; else delete globalThis.document;
  }
}

test('the Canvas 2D renderer draws each layer and the page cover at full alpha, whatever the last live cell was drawn with', () => {
  const { log, period } = drawLayeredFrame2d();
  const strips = log.filter((d) => d.width === period), cover = log.filter((d) => d.op === 'destination-in');
  assert.equal(strips.length, 2, 'each of the two layers is drawn once');
  assert.equal(cover.length, 1, 'one cover pass');
  for (const d of [...strips, ...cover]) assert.equal(d.alpha, 1);
});
