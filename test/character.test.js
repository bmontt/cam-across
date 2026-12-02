// The one little crossword guy and his accessories: the art is valid on the glyph grid, every palette
// has an accessory (or an explicit null), an accessory stays small, pinned to a real anchor and off his eyes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POSES, ANCHORS, GLYPH, BODY_COLS, poseFor, wearCells } from '../public/js/character.js';
import { ACCESSORIES, ACCESSORY_MAX, accessoryOf } from '../public/js/accessories.js';
import { PALETTE_IDS } from '../public/js/palette.js';

const ROLES = ['a1', 'a2', 'a3', 'a4', 'fg', 'paper', 'block', 'white', 'ink'];
const BODY_KINDS = ['X', '-', '|', '.', ',', 'K'];
const worn = Object.entries(ACCESSORIES).filter(([, acc]) => acc);

/** True when a line of rows or columns holds three letters in a row. */
function spellsWord(rows) {
  const lines = [...rows, ...[...rows[0]].map((_, c) => rows.map((r) => r[c] ?? ' ').join(''))];
  return lines.some((line) => /[a-z]{3}/i.test(line));
}

test('every palette id has an accessory entry, and no entry is for an unknown palette', () => {
  for (const id of PALETTE_IDS) assert.ok(id in ACCESSORIES, `${id}: no accessory entry (use null for a bare head)`);
  for (const id of Object.keys(ACCESSORIES)) assert.ok(PALETTE_IDS.includes(id), `${id} is not a palette id`);
});

test('an unknown palette id gives a bare head', () => {
  assert.equal(accessoryOf('nope'), null);
  assert.equal(accessoryOf(undefined), null);
});

test('an accessory has a name, a known anchor, art of equal rows, and a colour for every solid cell', () => {
  const names = new Set();
  for (const [id, acc] of worn) {
    assert.ok(acc.name && typeof acc.name === 'string', `${id}: name`);
    assert.ok(!names.has(acc.name), `${id}: the name "${acc.name}" is used twice`);
    names.add(acc.name);
    assert.ok(acc.at in ANCHORS, `${id}: anchor ${acc.at}`);
    assert.ok(acc.art.length > 0 && acc.art.every((row) => typeof row === 'string' && row.length === acc.art[0].length), `${id}: art rows of equal width`);
    for (const ch of acc.art.join('')) {
      if (ch === ' ') continue;
      assert.ok(/\d/.test(ch) || ch in GLYPH, `${id}: "${ch}" is neither a digit nor a glyph`);
      if (/\d/.test(ch)) assert.ok(ch in acc.colors, `${id}: no colour for solid cell ${ch}`);
    }
    for (const [ch, role] of Object.entries(acc.colors)) {
      assert.ok(ROLES.includes(role), `${id}: colour role "${role}" of ${ch}`);
      assert.ok(acc.art.join('').includes(ch), `${id}: colour for ${ch}, which the art does not use`);
    }
  }
});

test('an accessory is a few cells: at most ACCESSORY_MAX, a quarter of the figure', () => {
  for (const [id, acc] of worn) {
    const cells = [...acc.art.join('')].filter((ch) => ch !== ' ').length;
    assert.ok(cells >= 3 && cells <= ACCESSORY_MAX, `${id}: ${cells} cells`);
  }
  assert.ok(ACCESSORY_MAX <= (BODY_COLS * POSES.idle.rows) / 3);
});

test('the body is valid on the glyph grid in every pose', () => {
  for (const [name, pose] of Object.entries(POSES)) {
    const at = new Set();
    for (const { c, r, k } of pose.cells) {
      assert.ok(BODY_KINDS.includes(k), `${name}: kind ${k}`);
      assert.ok(c >= 0 && c < BODY_COLS && r >= 0 && r < pose.rows, `${name}: cell ${c},${r} is on the grid`);
      assert.ok(!at.has(`${c},${r}`), `${name}: cell ${c},${r} twice`);
      at.add(`${c},${r}`);
    }
    const kind = (c, r) => pose.cells.find((q) => q.c === c && q.r === r)?.k;
    for (const [c, r] of [...pose.face.eyes, pose.face.mouth, pose.face.num]) assert.ok(['.', ','].includes(kind(c, r)), `${name}: face cell ${c},${r} is a lit cell`);
    const [pc, pr] = pose.face.plate;
    for (let r = pr; r < pr + 2; r++) for (let c = pc; c < pc + 3; c++) assert.ok(['.', ','].includes(kind(c, r)), `${name}: plate cell ${c},${r} is a lit cell`);
    assert.equal(kind(0, 0), 'X');
    assert.equal(kind(BODY_COLS - 1, pose.rim), 'X');
    assert.equal(pose.cells.filter((q) => q.k === 'K').length, 4, `${name}: two feet of two cells`);
    assert.ok(pose.cells.filter((q) => q.k === 'K').every((q) => q.r === pose.rows - 1));
    assert.ok(pose.arm > 0 && pose.arm < pose.rim);
  }
  assert.deepEqual(Object.values(POSES).map((p) => p.rows), [6, 7, 8]);
});

test('nothing in the art spells a word of three letters or more', () => {
  for (const [name, pose] of Object.entries(POSES)) {
    const grid = Array.from({ length: pose.rows }, () => Array(BODY_COLS).fill(' '));
    for (const { c, r, k } of pose.cells) grid[r][c] = k;
    assert.ok(!spellsWord(grid.map((row) => row.join(''))), `the ${name} pose spells a word`);
  }
  for (const [id, acc] of worn) assert.ok(!spellsWord(acc.art), `${id}: the art spells a word`);
});

test('an accessory never covers an eye, in any pose, raised arm or not', () => {
  for (const [name, pose] of Object.entries(POSES)) {
    const eyes = new Set(pose.face.eyes.map(([c, r]) => `${c},${r}`));
    for (const [id, acc] of worn) {
      for (const raised of [false, true]) {
        for (const q of wearCells(acc, pose, raised)) assert.ok(!eyes.has(`${q.c},${q.r}`), `${id}: covers an eye in the ${name} pose`);
      }
    }
  }
});

test('worn things stay near the body and held things are beside the arm', () => {
  for (const [id, acc] of worn) {
    for (const [name, pose] of Object.entries(POSES)) {
      const cells = wearCells(acc, pose);
      assert.equal(cells.length, [...acc.art.join('')].filter((ch) => ch !== ' ').length, `${id}: every cell lands`);
      for (const { c, r } of cells) {
        if (acc.at === 'hand') assert.ok(c >= BODY_COLS + 1 && r <= pose.arm, `${id}: ${name} held cell ${c},${r}`);
        assert.ok(c >= -3 && c <= BODY_COLS + 5 && r >= -6 && r <= pose.rows, `${id}: ${name} cell ${c},${r} is within reach of the body`);
      }
    }
  }
});

test('a raised arm lifts a held thing one row and leaves a worn one alone', () => {
  const held = ACCESSORIES['mood-science'], hat = ACCESSORIES.christmas;
  const rows = (cells) => cells.map((q) => q.r);
  assert.deepEqual(rows(wearCells(held, POSES.idle, true)), rows(wearCells(held, POSES.idle, false)).map((r) => r - 1));
  assert.deepEqual(rows(wearCells(hat, POSES.idle, true)), rows(wearCells(hat, POSES.idle, false)));
  assert.deepEqual(wearCells(null, POSES.idle), []);
});

test('the squash of a hop picks the pose, and a letter keeps him out of the squash', () => {
  assert.equal(poseFor(1), POSES.idle);
  assert.equal(poseFor(0.78), POSES.squash);
  assert.equal(poseFor(1.16), POSES.stretch);
  assert.equal(poseFor(0.78, true), POSES.idle);
});
