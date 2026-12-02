// ── critter ── the little crossword guy: his animation library ──────────────────────────────
// Implements docs/critter-contract.md §2 (ANIMATIONS, play, busy, cancel). critter-brain.js
// decides WHEN and WHAT; this module only draws, on one fixed canvas (z-index 85,
// pointer-events none) that exists only while an animation runs. It reads the game's layout but
// never writes to it: every "messing with" effect is a drawn copy on the canvas.
//
// There is one character on every page and in every palette: a numbered crossword square on legs
// (character.js) drawn as glyph cells (┼ ╌ ╎ · ∘) with a face that the engine draws live, in the
// colours of the day. A small accessory that matches the palette (accessories.js) goes with him
// through every animation. The engine owns the choreography: he squashes before a hop, stretches
// in the air, lands with a wobble and leans into the way he moves, and he can carry a letter on
// his face.
//
// He comes out of the grid and goes back into it: he assembles from a few drifting glyphs in 230 ms
// and dissolves into glyphs in 230 ms (a scene on a wall, like `peek`, rises from behind it
// instead). When he forms and when he dissolves the module fires `cam:critter` on window.
//
// Every pose is a pure function of the scene time: a route of hops (`route`) gives the position and
// the squash, and a scene adds its own lean, mood and props. Sizes come from the board: one board
// tile (`scale.u`) sets every length and the body (`scale.s`) is 0.72 of it.
//
// No DOM access at module top level (the module imports cleanly under node).

import { PALETTE, RAMP, reduced, cellRand, cssVar } from './ascii.js';
import { POSES, BODY_COLS, CELL_ASPECT, GLYPH, poseFor, wearCells } from './character.js';
import { accessoryOf } from './accessories.js';

const TAU = Math.PI * 2;
let nowT = 0; // scene time of the frame that is being drawn (blinks, breathing)
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const FORM = 230; // ms to assemble out of glyphs, and to dissolve into them
const rnd = Math.random; // decoration only, never game state

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const EASE = {
  io: (t) => t * t * (3 - 2 * t),
  out: (t) => 1 - (1 - t) ** 3,
  in: (t) => t * t * t,
  lin: (t) => t,
};

/** Keyframes [[ms, value, ease?], ...]: eased between keys, held at both ends. */
function seq(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (t < k[0]) {
      const p = keys[i - 1];
      return p[1] + (k[1] - p[1]) * (EASE[k[2]] || EASE.io)((t - p[0]) / (k[0] - p[0]));
    }
  }
  return keys[keys.length - 1][1];
}

/** One-shot cues inside a scene: once(t, ms, fn) runs fn the first tick t >= ms. */
function cues() {
  const fired = new Set();
  return (t, ms, fn) => { if (t >= ms && !fired.has(ms)) { fired.add(ms); fn(); } };
}

const pick = (a) => a[(rnd() * a.length) | 0];

/** Sizes of the running animation: a board tile and the body (0.72 of a tile). */
const scale = { u: 100, s: 72 };

/** Derive the sizes from a board tile. Called when an animation starts and when the page resizes. */
function resize() {
  const cell = $('board')?.querySelector('.cell');
  const w = cell?.getBoundingClientRect().width || ($('board')?.getBoundingClientRect().width || 0) / 5;
  scale.u = w > 4 ? w : 100;
  scale.s = Math.max(30, scale.u * 0.72);
}

// ── colours ──────────────────────────────────────────────────────────────────────────────────

const C = { bg: '#fffdf8', paper: '#ffffff', ink: '#8a8172', fg: '#202124', block: '#24211d', sans: 'system-ui, sans-serif' };
function refreshColors() {
  C.bg = cssVar('--bg') || C.bg;
  C.paper = cssVar('--paper') || C.paper;
  C.ink = cssVar('--glyph') || C.ink;
  C.fg = cssVar('--fg') || C.fg;
  C.block = cssVar('--block') || C.block;
  C.sans = cssVar('--sans') || C.sans;
}

/** [r, g, b] of a CSS colour written as #rgb, #rrggbb or rgb()/rgba(), or null. */
function rgbOf(c) {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((c || '').trim());
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((x) => x + x).join('') : hex[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  const m = /rgba?\(([^)]+)\)/.exec(c || '');
  if (!m) return null;
  const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  return p.length >= 3 ? p.slice(0, 3) : null;
}

/** The colour t of the way from a to b. */
function mix(a, b, t) {
  const x = rgbOf(a) || [128, 128, 128], y = rgbOf(b) || [128, 128, 128];
  return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i], t))).join(',')})`;
}

const lumOf = (c) => { const x = rgbOf(c); return x ? (0.2126 * x[0] + 0.7152 * x[1] + 0.0722 * x[2]) / 255 : 0.5; };
const inkOn = (fill) => (lumOf(fill) > 0.55 ? '#25221e' : '#f5f0e6');

// ── layout reads (read-only) ─────────────────────────────────────────────────────────────────

const $ = (id) => document.getElementById(id);

function alphaOf(c) {
  if (!c || c === 'transparent') return 0;
  const m = /rgba?\(([^)]+)\)/.exec(c);
  if (!m) return 1;
  const parts = m[1].split(/[\s,/]+/).filter(Boolean);
  return parts.length < 4 ? 1 : parseFloat(parts[3]);
}

/** Background layers under `el`, bottom (opaque) first, for knocking out a drawn-over glyph. */
function underOf(el) {
  const layers = [];
  for (let a = el; a && a.nodeType === 1; a = a.parentElement) {
    const bg = getComputedStyle(a).backgroundColor;
    const al = alphaOf(bg);
    if (al > 0.02) layers.push(bg);
    if (al > 0.95) return layers.reverse();
  }
  layers.push(C.bg);
  return layers.reverse();
}

/** The part of `el` that is on screen (viewport and every clipping ancestor), or null. */
function visibleRect(el) {
  if (!el || !el.isConnected) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  let l = Math.max(r.left, 0), t = Math.max(r.top, 0);
  let rt = Math.min(r.right, innerWidth), b = Math.min(r.bottom, innerHeight);
  for (let a = el.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
    const cs = getComputedStyle(a);
    if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
      const c = a.getBoundingClientRect();
      l = Math.max(l, c.left); t = Math.max(t, c.top); rt = Math.min(rt, c.right); b = Math.min(b, c.bottom);
    }
  }
  if (getComputedStyle(el).visibility === 'hidden') return null;
  return rt - l >= 8 && b - t >= 8 ? { left: l, top: t, right: rt, bottom: b, width: rt - l, height: b - t } : null;
}

/**
 * Every visible character under `root` (inside `clip`) as a drawable copy: its box, font,
 * colour, opacity and the background layers under it. Read-only (Ranges, computed styles).
 */
function collectChars(root, clip, max = 200) {
  const out = [];
  if (!root) return out;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const info = new Map();
  for (let node = walker.nextNode(); node && out.length < max; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!el) continue;
    let st = info.get(el);
    if (st === undefined) {
      st = false;
      const cs = getComputedStyle(el);
      const er = el.getBoundingClientRect();
      const inClip = !clip || (er.right >= clip.left && er.left <= clip.right && er.bottom >= clip.top && er.top <= clip.bottom);
      if (inClip && cs.display !== 'none' && cs.visibility !== 'hidden' && er.width > 0) {
        let alpha = 1;
        for (let a = el; a && a !== root.parentElement; a = a.parentElement) alpha *= parseFloat(getComputedStyle(a).opacity) || 0;
        st = {
          font: cs.font || `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`,
          color: cs.color, alpha, layers: underOf(el), upper: cs.textTransform === 'uppercase',
        };
      }
      info.set(el, st);
    }
    if (!st) continue;
    const s = node.data;
    for (let i = 0; i < s.length && out.length < max; i++) {
      const ch = st.upper ? s[i].toUpperCase() : s[i];
      if (ch.trim() === '') continue;
      range.setStart(node, i); range.setEnd(node, i + 1);
      const r = range.getBoundingClientRect();
      if (r.width < 0.5 || r.height < 0.5) continue;
      if (clip && (r.right < clip.left || r.left > clip.right || r.bottom < clip.top || r.top > clip.bottom)) continue;
      out.push({ ch, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, asc: null, ...st });
    }
  }
  return out;
}

/** Fill a rectangle with the background layers (bottom first) that lie under it. */
function paintOver(g, layers, x, y, w, h) {
  g.globalAlpha = 1;
  for (const col of layers) {
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
  }
}

/** Cover a character with what lies under it. */
function knock(g, c, pad = 1.5) {
  paintOver(g, c.layers, c.x - c.w / 2 - pad, c.y - c.h / 2 - pad, c.w + 2 * pad, c.h + 2 * pad);
}

/**
 * The rows of the clue list (clues and headings) under `root` that touch `clip`, as drawable
 * copies: each row's box, the tiles and squares in it (fill and hairline) and its characters.
 */
function collectRows(root, clip) {
  const rows = [];
  for (const el of root.querySelectorAll('li, header')) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.bottom < clip.top || r.top > clip.bottom) continue;
    const boxes = [];
    for (const b of el.matches('li') ? [el, ...el.querySelectorAll('.n, .pat i')] : []) {
      const cs = getComputedStyle(b), br = b.getBoundingClientRect();
      const fill = alphaOf(cs.backgroundColor) > 0.02 ? cs.backgroundColor : null;
      const ring = cs.boxShadow.includes('inset') ? /rgba?\([^)]+\)/.exec(cs.boxShadow)?.[0] : null;
      if (!fill && !ring) continue;
      boxes.push({ x: br.left, y: br.top, w: br.width, h: br.height, r: parseFloat(cs.borderTopLeftRadius) || 0, fill, ring });
    }
    rows.push({ x: r.left, y: r.top, w: r.width, h: r.height, cy: r.top + r.height / 2, boxes, chars: collectChars(el, clip, 120) });
  }
  return rows;
}

/** Draw a collected row moved by (dx, dy). */
function drawRow(g, row, dx, dy) {
  g.globalAlpha = 1;
  for (const b of row.boxes) {
    if (b.fill) {
      g.fillStyle = b.fill;
      g.beginPath();
      g.roundRect(b.x + dx, b.y + dy, b.w, b.h, b.r);
      g.fill();
    }
    if (b.ring) {
      g.strokeStyle = b.ring;
      g.lineWidth = 1;
      g.beginPath();
      g.roundRect(b.x + dx + 0.5, b.y + dy + 0.5, b.w - 1, b.h - 1, Math.max(0, b.r - 0.5));
      g.stroke();
    }
  }
  for (const c of row.chars) glyphAt(g, c, dx, dy);
}

/** Draw a character copy exactly over its own box, then moved by (dx, dy), turned, scaled. */
function glyphAt(g, c, dx = 0, dy = 0, rot = 0, sc = 1, alpha = 1, x = c.x, y = c.y) {
  g.save();
  g.translate(x + dx, y + dy);
  if (rot) g.rotate(rot);
  if (sc !== 1) g.scale(sc, sc);
  g.font = c.font;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  if (c.asc == null) {
    const m = g.measureText(c.ch);
    c.asc = m.fontBoundingBoxAscent != null ? m.fontBoundingBoxAscent : c.h * 0.8;
  }
  g.fillStyle = c.color;
  g.globalAlpha = clamp(alpha * c.alpha, 0, 1);
  g.fillText(c.ch, 0, -c.h / 2 + c.asc);
  g.restore();
}

function boardRect() { return visibleRect($('board')); }
function surface() {
  return boardRect() || visibleRect($('cluebar')) || visibleRect(document.querySelector('.bar'));
}
function cardShown() {
  const m = $('doneModal');
  return !!(m && !m.hidden);
}

/** True for a white, on-screen board tile (that has a letter, when `needLetter`). */
function usable(el, B, needLetter) {
  if (!el || el.classList.contains('black')) return false;
  const r = el.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  if (cx < B.left || cx > B.right || cy < B.top || cy > B.bottom) return false;
  return !needLetter || !!(el.querySelector('.ch')?.textContent || '').trim();
}

/** A white, on-screen cell: `want` when it qualifies, else a random one. */
function pickCell(want, needLetter) {
  const board = $('board');
  const B = boardRect();
  if (!board || !B) return null;
  if (Number.isInteger(want)) {
    const el = board.querySelector(`.cell[data-i="${want}"]`);
    if (usable(el, B, needLetter)) return el;
  }
  const all = [...board.querySelectorAll('.cell')].filter((el) => usable(el, B, needLetter));
  return all.length ? pick(all) : null;
}

/** An empty white tile, a corner one first, or null when every white tile has a letter. */
function pickEmpty() {
  const board = $('board');
  const B = boardRect();
  if (!board || !B) return null;
  const cells = [...board.querySelectorAll('.cell')];
  const N = Math.round(Math.sqrt(cells.length));
  const corner = (i) => Math.min(Math.floor(i / N), N - 1 - Math.floor(i / N)) + Math.min(i % N, N - 1 - (i % N));
  const empty = cells.map((el, i) => ({ el, i })).filter(({ el }) => usable(el, B, false) && !(el.querySelector('.ch')?.textContent || '').trim());
  empty.sort((a, b) => corner(a.i) - corner(b.i) + (rnd() - 0.5) * 1.6);
  return empty.length ? empty[0].el : null;
}

// ── routes: hops as a function of time ───────────────────────────────────────────────────────

/**
 * A route of hops from (x, y), the feet of the tile: steps are `{ wait }` (ms of standing still)
 * and `{ x, y, ms, h?, pre? }` (a crouch of `pre` ms, then an arc of `ms` ms that is `h` px high).
 * `at(t)` is the pose at time t: position, ground line, squash and stretch, lean, and the wobble
 * of the landing before it.
 */
function route(x, y, steps) {
  const segs = [];
  let t = 0, px = x, py = y;
  for (const st of steps) {
    if (st.wait != null) { t += st.wait; continue; }
    const pre = st.pre ?? 110;
    segs.push({ t0: t, t1: t + pre, x0: px, y0: py, x1: px, y1: py, h: 0, crouch: true });
    segs.push({ t0: t + pre, t1: t + pre + st.ms, x0: px, y0: py, x1: st.x, y1: st.y, h: st.h ?? scale.s * 0.3, crouch: false });
    t += pre + st.ms; px = st.x; py = st.y;
  }
  return {
    end: t,
    at(tm) {
      let cur = null, last = null, air = null;
      for (const sg of segs) {
        if (tm >= sg.t0 && tm < sg.t1) cur = sg;
        if (sg.t1 <= tm) { last = sg; if (!sg.crouch) air = sg; }
      }
      const p = { x: last ? last.x1 : x, gy: last ? last.y1 : y, sx: 1, sy: 1, rot: 0, lift: 0 };
      if (cur?.crouch) {
        const k = EASE.out((tm - cur.t0) / (cur.t1 - cur.t0));
        p.sy = 1 - 0.22 * k; p.sx = 1 + 0.14 * k;
        p.x = cur.x0; p.gy = cur.y0;
      } else if (cur) {
        const u = (tm - cur.t0) / (cur.t1 - cur.t0), dir = Math.sign(cur.x1 - cur.x0), sn = Math.sin(u * Math.PI);
        p.x = lerp(cur.x0, cur.x1, u); p.gy = lerp(cur.y0, cur.y1, u);
        p.lift = 4 * cur.h * u * (1 - u);
        p.sy = 1 + 0.16 * sn; p.sx = 1 - 0.1 * sn; p.rot = dir * 0.16 * sn;
      } else if (air) {
        const d = tm - air.t1, dir = Math.sign(air.x1 - air.x0);
        if (d < 700) {
          const a = Math.exp(-d / 105) * Math.cos(d * 0.036);
          p.sy = 1 - 0.26 * a; p.sx = 1 + 0.18 * a;
          p.rot = dir * 0.07 * Math.exp(-d / 170) * Math.sin(d * 0.028);
        }
      }
      p.y = p.gy - p.lift;
      return p;
    },
  };
}

let tileSeq = 0;

// ── the character and the small tiles ───────────────────────────────────────────────────────

const SIZE = 0.72; // body width in board tiles
const EDGE = 3; // the least gap in pixels between the figure and the viewport edge
let wearing = null; // the accessory of the animation that is being made (accessories.js)

class Tile {
  /** @param {{ color?: string, s?: number, maxH?: number, black?: number, letter?: string, mono?: boolean, mini?: boolean, shadow?: boolean }} [o] a `mini` is a small letter tile, not the character */
  constructor({ color = PALETTE[0], s, maxH, black = 0, letter = '', mono = false, mini = false, shadow = true } = {}) {
    this.id = ++tileSeq;
    this.mini = mini;
    let w = s ?? SIZE * scale.u, h = mini ? w : w * ((POSES.idle.rows * CELL_ASPECT) / BODY_COLS);
    const lim = Math.min(maxH ?? 1.3 * scale.u, 1.3 * scale.u);
    if (h > lim) { w *= lim / h; h = lim; }
    if (w > 1.2 * scale.u) { h *= (1.2 * scale.u) / w; w = 1.2 * scale.u; }
    this.w = w; this.h = h; this.s = Math.sqrt(w * h);
    this.color = color; this.black = black; this.letter = letter; this.mono = mono; this.shadow = shadow;
    this.x = 0; this.y = 0; this.gy = 0; this.sx = 1; this.sy = 1; this.rot = 0; this.pivot = 0; this.pivotY = 0;
    this.mood = 'happy'; this.lookX = 0; this.lookY = 0;
    this.blinkAt = 600 + rnd() * 1200; this.blinkUntil = 0;
    this.ph = rnd() * TAU;
    this.formK = 1;
  }

  /** Take a pose from `route(...).at(t)`. */
  pose(p) {
    this.x = p.x; this.y = p.y; this.gy = p.gy; this.sx = p.sx; this.sy = p.sy; this.rot = p.rot;
  }

  /** Schedule the blinks. */
  tick(t) {
    if (t > this.blinkAt) { this.blinkUntil = t + 130; this.blinkAt = t + 1800 + rnd() * 2400; }
  }

  /** The middle of the body on the screen (before the lean). */
  centre() { return { x: this.x, y: this.y - (this.h * this.sy) / 2 }; }
}

/** A small letter tile (the toys of `juggle`, the line of `conga`). */
const mini = (o) => new Tile({ mini: true, shadow: false, ...o });

/** The glyph shadow on the ground line under a tile: smaller and fainter the higher it is. */
function paintShadow(g, T, alpha) {
  const s = T.s, lift = clamp((T.gy - T.y) / (s * 0.8), 0, 1);
  const wf = (1 - 0.35 * lift) * T.sx, a = alpha * 0.55 * (1 - 0.55 * lift);
  g.font = `${Math.round(s * 0.2)}px ${MONO}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = C.ink;
  const row = ['·', '∘', '╌', '∘', '·'], step = T.w * 0.2 * wf;
  row.forEach((ch, i) => { g.globalAlpha = a * (i === 2 ? 1 : i % 2 ? 0.85 : 0.6); g.fillText(ch, T.x + (i - 2) * step, T.gy + s * 0.09); });
  [-1, 0, 1].forEach((i) => { g.globalAlpha = a * 0.45; g.fillText(i ? '·' : '╌', T.x + i * step * 1.1, T.gy + s * 0.2); });
}

/** The glyphs that gather into a tile (k 0 to 1) or scatter from it (k 1 to 0). */
function paintDrift(g, T, k) {
  const s = T.s, c = T.centre(), n = 14;
  g.font = `bold ${Math.round(s * 0.2)}px ${MONO}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < n; i++) {
    const ang = cellRand(i, T.id) * TAU, rad = s * (0.75 + 0.55 * cellRand(i, 7));
    const sx = c.x + Math.cos(ang) * rad, sy = c.y + Math.sin(ang) * rad * 0.8 - s * 0.1 * (1 - k);
    const tx = c.x + (cellRand(i, 11) - 0.5) * T.w * 0.7, ty = c.y + (cellRand(i, 13) - 0.5) * T.h * 0.7;
    const e = EASE.out(k);
    g.globalAlpha = clamp((1 - k) * 1.5, 0, 0.95) * (0.4 + 0.6 * clamp(k * 4, 0, 1));
    g.fillStyle = i % 3 ? T.color : C.ink;
    g.fillText(RAMP[1 + (i % 4)], lerp(sx, tx, e), lerp(sy, ty, e));
  }
}

/** A colour moved toward the readable ink of `bg` until it has enough contrast with it. */
function legible(color, bg) {
  const ratio = (a, b) => (Math.max(lumOf(a), lumOf(b)) + 0.05) / (Math.min(lumOf(a), lumOf(b)) + 0.05);
  let out = color;
  for (let i = 1; i <= 5 && ratio(out, bg) < 2.6; i++) out = mix(color, inkOn(bg), i * 0.2);
  return out;
}

/** The colour of a role of an accessory (accessories.js): `a1` to `a4` are the accents of the day. */
function roleColor(role) {
  const dark = lumOf(C.paper) < 0.5;
  switch (role) {
    case 'a1': case 'a2': case 'a3': case 'a4': return PALETTE[+role[1] - 1];
    case 'fg': return C.fg;
    case 'paper': return C.paper;
    case 'white': return dark ? mix('#ffffff', C.paper, 0.1) : C.paper;
    case 'block': return dark ? mix(C.block, '#ffffff', 0.3) : C.block;
    default: return C.ink;
  }
}

/**
 * A pen that fills rectangles on whole device pixels. `snap` is the device pixels of a local unit when
 * the figure sits square on the pixel grid, else 0 and nothing is rounded.
 */
function pen(g, snap) {
  const e = snap ? (v) => Math.round(v * snap) / snap : (v) => v;
  const min = snap ? 1 / snap : 0;
  return {
    g,
    rect(x0, y0, x1, y1) {
      const x = e(x0), y = e(y0);
      g.fillRect(x, y, Math.max(min, e(x1) - x), Math.max(min, e(y1) - y));
    },
  };
}

/**
 * One glyph of the site's vocabulary drawn as rectangles in the cell (c, r): a dash is 62% of the cell,
 * a cross 80%, so they stay crisp at every size. M is the metrics of the figure.
 */
function paintGlyph(P, M, ch, c, r, color, alpha = 1) {
  const { g } = P, { cw, rh, lw } = M;
  const cx = M.ox + (c + 0.5) * cw, cy = M.oy + (r + 0.5) * rh, t = lw / 2;
  g.fillStyle = color; g.strokeStyle = color; g.globalAlpha = M.a * alpha;
  if (ch === '┼') {
    P.rect(cx - cw * 0.4, cy - t, cx + cw * 0.4, cy + t);
    P.rect(cx - t, cy - rh * 0.4, cx + t, cy + rh * 0.4);
  } else if (ch === '╌') {
    P.rect(cx - cw * 0.31, cy - t, cx + cw * 0.31, cy + t);
  } else if (ch === '╎') {
    P.rect(cx - t, cy - rh * 0.31, cx + t, cy + rh * 0.31);
  } else if (ch === '·') {
    P.rect(cx - lw * 0.6, cy - lw * 0.6, cx + lw * 0.6, cy + lw * 0.6);
  } else if (ch === '∘') {
    g.lineWidth = lw * 0.8;
    g.beginPath(); g.arc(cx, cy, cw * 0.2, 0, TAU); g.stroke();
  } else {
    g.beginPath();
    g.moveTo(cx, cy - rh * 0.34); g.lineTo(cx + cw * 0.36, cy); g.lineTo(cx, cy + rh * 0.34); g.lineTo(cx - cw * 0.36, cy);
    g.closePath(); g.fill();
  }
}

/** The cells of an accessory: a digit is a solid cell with a thin outline on its free sides, the rest are glyphs. */
function paintWorn(P, M, cells) {
  const { g } = P, { cw, rh, lw } = M;
  const solid = new Set(cells.filter((q) => /\d/.test(q.k)).map((q) => `${q.c},${q.r}`));
  const dark = lumOf(C.bg) < 0.5;
  for (const q of cells) {
    const color = roleColor(q.role);
    if (!/\d/.test(q.k)) { paintGlyph(P, M, GLYPH[q.k], q.c, q.r, color); continue; }
    const x = M.ox + q.c * cw, y = M.oy + q.r * rh, edge = dark ? mix(color, '#ffffff', 0.32) : mix(color, '#1c1915', 0.4), o = lw * 0.8;
    g.globalAlpha = M.a; g.fillStyle = color;
    P.rect(x, y, x + cw, y + rh);
    g.fillStyle = edge;
    if (!solid.has(`${q.c},${q.r - 1}`)) P.rect(x, y, x + cw, y + o);
    if (!solid.has(`${q.c},${q.r + 1}`)) P.rect(x, y + rh - o, x + cw, y + rh);
    if (!solid.has(`${q.c - 1},${q.r}`)) P.rect(x, y, x + o, y + rh);
    if (!solid.has(`${q.c + 1},${q.r}`)) P.rect(x + cw - o, y, x + cw, y + rh);
  }
}

/** The eyes of a mood centred at (x, y); `sg` is -1 for the left eye and 1 for the right. */
function paintEye(P, M, mood, sg, x, y, blink, look) {
  const { g } = P, { cw, rh, lw } = M, hw = Math.max(lw, cw * 0.25), hh = rh * 0.26;
  if (mood === 'sleep') {
    P.rect(x - hw * 1.3, y, x + hw * 1.3, y + lw);
    P.rect(x - hw * 1.3, y - lw, x - hw * 1.3 + lw, y); P.rect(x + hw * 1.3 - lw, y - lw, x + hw * 1.3, y);
  } else if (mood === 'yawn') {
    P.rect(x - hw * 1.3, y - lw / 2, x + hw * 1.3, y + lw / 2);
  } else if (mood === 'effort') {
    g.lineWidth = lw; g.lineCap = 'square'; g.lineJoin = 'miter'; g.strokeStyle = g.fillStyle;
    g.beginPath(); g.moveTo(x - sg * hw, y - hh); g.lineTo(x + sg * hw, y); g.lineTo(x - sg * hw, y + hh); g.stroke();
  } else if (mood === 'surprise') {
    g.lineWidth = lw; g.strokeStyle = g.fillStyle;
    g.strokeRect(x - hw * 1.35, y - hh * 1.2, hw * 2.7, hh * 2.4);
    P.rect(x + look.x * 0.4 - hw * 0.5, y + look.y * 0.4 - hh * 0.5, x + look.x * 0.4 + hw * 0.5, y + look.y * 0.4 + hh * 0.5);
  } else {
    const hy = blink ? lw / 2 : hh * (mood === 'sly' && sg > 0 ? 0.62 : 1);
    P.rect(x - hw, y - hy, x + hw, y + hy);
  }
}

/** The mouth of a mood centred at (x, y). */
function paintMouth(P, M, mood, x, y) {
  const { g } = P, { cw, rh, lw } = M, m = cw * 0.65;
  if (mood === 'joy') {
    P.rect(x - m * 1.05, y - rh * 0.3, x + m * 1.05, y + rh * 0.2);
  } else if (mood === 'sly') {
    P.rect(x - m, y - lw * 0.2, x, y + lw * 0.8);
    P.rect(x, y - lw * 1.4, x + m, y - lw * 0.4);
    P.rect(x + m - lw, y - lw * 2.4, x + m, y - lw * 1.4);
  } else if (mood === 'effort') {
    g.lineWidth = lw; g.lineCap = 'butt'; g.lineJoin = 'miter'; g.strokeStyle = g.fillStyle;
    g.beginPath(); g.moveTo(x - m, y); g.lineTo(x - m / 2, y - rh * 0.2); g.lineTo(x, y); g.lineTo(x + m / 2, y - rh * 0.2); g.lineTo(x + m, y); g.stroke();
  } else if (mood === 'surprise') {
    g.lineWidth = lw; g.strokeStyle = g.fillStyle;
    g.strokeRect(x - cw * 0.26, y - rh * 0.28, cw * 0.52, rh * 0.56);
  } else if (mood === 'sleep') {
    P.rect(x - lw * 0.8, y - lw * 0.8, x + lw * 0.8, y + lw * 0.8);
  } else if (mood === 'yawn') {
    P.rect(x - cw * 0.4, y - rh * 0.36, x + cw * 0.4, y + rh * 0.36);
  } else if (mood === 'sheepish') {
    P.rect(x - m, y - lw * 1.2, x, y - lw * 0.2);
    P.rect(x, y + lw * 0.2, x + m, y + lw * 1.2);
  } else {
    P.rect(x - m, y, x + m, y + lw);
    P.rect(x - m, y - lw * 1.4, x - m + lw, y); P.rect(x + m - lw, y - lw * 1.4, x + m, y);
  }
}

/** The face: eyes, mouth, cheeks, the clue number, or the plate with the letter he carries. Asleep, it stays upright on his turned body. */
function paintFace(g, P, M, T, pose, blink, ink) {
  const { cw, rh } = M, look = { x: T.lookX * cw * 0.28, y: T.lookY * rh * 0.18 };
  const asleep = T.mood === 'sleep', F = pose.face;
  const spot = ([c, r]) => [M.ox + (c + 0.5) * cw, M.oy + (r + 0.5) * rh];
  const put = ([x, y], draw) => {
    if (!asleep) { draw(P, x, y); return; }
    g.save(); g.translate(x, y); g.rotate(-T.rot);
    draw(pen(g, 0), 0, 0);
    g.restore();
  };
  const shut = blink && T.mood !== 'surprise';
  g.globalAlpha = M.a; g.fillStyle = ink;
  F.eyes.forEach((e, i) => {
    const [x, y] = spot(e);
    put([x + look.x, y + look.y], (Q, px, py) => { Q.g.fillStyle = ink; paintEye(Q, M, T.mood, i ? 1 : -1, px, py, shut, look); });
  });
  put(spot(F.num), (Q, px, py) => {
    Q.g.fillStyle = M.rim; Q.g.globalAlpha = M.a * 0.9; Q.g.textAlign = 'center'; Q.g.textBaseline = 'middle';
    Q.g.font = `700 ${Math.round(rh * 0.92 * 10) / 10}px ${MONO}`;
    Q.g.fillText('1', px, py + rh * 0.04);
  });
  if (T.letter) {
    const x = M.ox + F.plate[0] * cw, y = M.oy + F.plate[1] * rh;
    g.globalAlpha = M.a; g.fillStyle = C.paper;
    P.rect(x, y, x + 3 * cw, y + 2 * rh);
    g.fillStyle = M.rim; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `700 ${Math.round(rh * 1.45)}px ${C.sans}`;
    g.fillText(T.letter, x + 1.5 * cw, y + rh + rh * 0.04);
    return;
  }
  put(spot(F.mouth), (Q, px, py) => {
    Q.g.fillStyle = ink; Q.g.globalAlpha = M.a;
    if (T.mood === 'joy') {
      Q.g.fillStyle = T.color; Q.g.globalAlpha = M.a * 0.45;
      for (const sg of [-1, 1]) Q.rect(px + sg * cw * 1.75 - cw * 0.3, py - rh * 0.3, px + sg * cw * 1.75 + cw * 0.3, py + rh * 0.05);
      Q.g.fillStyle = ink; Q.g.globalAlpha = M.a;
    }
    paintMouth(Q, M, T.mood, px + look.x * 0.5, py + look.y * 0.5);
  });
}

/** Whether his arms are up: he is glad (and a held accessory rises with them). */
const armsUp = (T) => T.mood === 'joy' || T.mood === 'effort' || T.mood === 'surprise';

/**
 * How far the figure with its arms and its accessory reaches past its body box, in screen pixels at the
 * tile's size: the left, right and top reach of the box that holds all of it, turned with the lean. A
 * hat reaches up, a held thing reaches right; `dx` and `dy` of the result move the figure so that all of
 * it stays inside the viewport.
 */
function keepInView(T, w, h) {
  const pose = poseFor(T.sy, !!T.letter), cw = w / BODY_COLS, rh = h / pose.rows;
  const cells = wearCells(wearing, pose, armsUp(T));
  const cols = [-1, BODY_COLS, ...cells.flatMap((q) => [q.c, q.c + 1])], rows = [0, ...cells.map((q) => q.r)];
  const x0 = Math.min(...cols) * cw, x1 = Math.max(...cols) * cw, y0 = Math.min(...rows) * rh - h, y1 = 0;
  const cos = Math.cos(T.rot), sin = Math.sin(T.rot), ax = T.x + T.pivot, ay = T.y - T.pivotY;
  const pts = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => {
    const px = x - T.pivot, py = y + T.pivotY;
    return [ax + px * cos - py * sin, ay + px * sin + py * cos];
  });
  const left = Math.min(...pts.map((p) => p[0])), right = Math.max(...pts.map((p) => p[0])), top = Math.min(...pts.map((p) => p[1]));
  return {
    dx: left < EDGE ? EDGE - left : right > innerWidth - EDGE ? innerWidth - EDGE - right : 0,
    dy: top < EDGE ? EDGE - top : 0,
  };
}

/** Draw the character in a w × h body: cells of the pose, arms, accessory, face. */
function paintFigure(g, T, w, h, a, blink, snap) {
  const pose = poseFor(T.sy, !!T.letter);
  const cw = w / BODY_COLS, rh = h / pose.rows, unit = snap || 1;
  const k = T.black, dark = lumOf(C.paper) < 0.5;
  const tint = mix(C.paper, T.color, dark ? 0.3 : 0.2);
  const shades = [mix(mix(tint, '#ffffff', dark ? 0.1 : 0.4), C.block, k), mix(tint, C.block, k), mix(mix(tint, T.color, 0.3), C.block, k)];
  const rim = legible(mix(mix(T.color, C.fg, 0.4), mix(T.color, '#ffffff', 0.4), k), shades[1]);
  const M = { cw, rh, ox: -w / 2, oy: -h, lw: Math.max(1, Math.round(cw * 0.16 * unit)) / unit, a, rim };
  const P = pen(g, snap);
  const feet = roleColor('block');
  for (const { c, r, k: kind } of pose.cells) {
    const x = M.ox + c * cw, y = M.oy + r * rh;
    g.globalAlpha = a;
    if (kind === 'K') { g.fillStyle = feet; P.rect(x, y, x + cw, y + rh); continue; }
    const t = (c / (BODY_COLS - 1) + r / pose.rim) / 2;
    g.fillStyle = shades[t < 0.28 ? 0 : t > 0.72 ? 2 : 1];
    P.rect(x, y, x + cw, y + rh);
    if (kind === '.') paintGlyph(P, M, '·', c, r, mix(shades[1], rim, 0.5));
    else if (kind !== ',') paintGlyph(P, M, GLYPH[kind], c, r, rim);
  }
  const raised = armsUp(T);
  for (const c of [-1, BODY_COLS]) {
    if (raised) paintGlyph(P, M, '╎', c, pose.arm - 1, rim);
    else paintGlyph(P, M, '╌', c, pose.arm, rim);
  }
  paintWorn(P, M, wearCells(wearing, pose, raised));
  paintFace(g, P, M, T, pose, blink, inkOn(shades[1]));
}

/** A small letter tile on a 3 × 3 grid of glyph cells: ┼ at the corners, ╌ and ╎ on the sides, the letter in the middle. */
function paintMini(g, T, w, h, a, snap) {
  const k = T.black, unit = snap || 1, cw = w / 3, rh = h / 3;
  const fill = mix(mix(C.paper, T.color, lumOf(C.paper) < 0.5 ? 0.3 : 0.22), C.block, k);
  const rim = legible(mix(T.color, C.fg, 0.4), fill);
  const M = { cw, rh, ox: -w / 2, oy: -h, lw: Math.max(1, Math.round(cw * 0.16 * unit)) / unit, a, rim };
  const P = pen(g, snap);
  g.globalAlpha = a; g.fillStyle = fill;
  P.rect(M.ox, M.oy, M.ox + w, M.oy + h);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (r === 1 && c === 1) continue;
      paintGlyph(P, M, r !== 1 && c !== 1 ? '┼' : r === 1 ? '╎' : '╌', c, r, rim);
    }
  }
  g.fillStyle = inkOn(fill); g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = T.mono ? `bold ${Math.round(h * 0.5)}px ${MONO}` : `700 ${Math.round(h * 0.52)}px ${C.sans}`;
  g.fillText(T.letter, 0, -h / 2 + h * 0.03);
}

/** Draw one tile: shadow, body, and its drift while it forms or dissolves. */
function paintTile(g, T) {
  const k = T.formK;
  if (k <= 0) return;
  const a = k < 1 ? clamp((k - 0.2) / 0.8, 0, 1) : 1;
  if (T.shadow) paintShadow(g, T, a);
  if (a > 0) {
    const breath = T.mini ? 1 : 1 + 0.012 * Math.sin(nowT * 0.006 + T.ph);
    const grow = k < 1 ? 0.62 + 0.38 * EASE.out(k) : 1;
    const w = T.w * T.sx * grow, h = T.h * T.sy * breath * grow;
    const blink = nowT < T.blinkUntil && T.mood !== 'sleep' && T.mood !== 'yawn';
    const view = T.mini ? { dx: 0, dy: 0 } : keepInView(T, w, h);
    g.save();
    g.translate(T.x + T.pivot + view.dx, T.y - T.pivotY + view.dy);
    g.rotate(T.rot);
    g.translate(-T.pivot, T.pivotY);
    // a figure that sits square on the pixel grid is drawn on whole device pixels
    const m = g.getTransform(), square = Math.abs(Math.sin(2 * T.rot)) < 1e-3;
    if (square) g.setTransform(m.a, m.b, m.c, m.d, Math.round(m.e), Math.round(m.f));
    const snap = square ? Math.hypot(m.a, m.b) : 0;
    if (T.mini) paintMini(g, T, w, h, a, snap);
    else paintFigure(g, T, w, h, a, blink, snap);
    g.restore();
  }
  if (k < 1) paintDrift(g, T, k);
}

// ── scenes: one factory per animation name ───────────────────────────────────────────────────
// A scene is { dur, tiles, measure(), update(t), clip?, wall?, point?(), under?(g, t),
// over?(g, t), cleanup?() }. measure() re-reads the layout (start, resize, scroll); update(t)
// sets the pose, mood and props of every tile at scene time t (ms); setting dur = 0 ends the scene
// (a target went away). `wall` means the tile rises from behind an edge instead of assembling.
// The last FORM ms of `dur` are the dissolve, so a scene is finished doing things by dur - FORM.

/** A tile for a scene, sized to the board. */
const mk = (o) => new Tile(o);

/** Which side of a board cell to come from: the side of the board that has more room. */
function sideOf(B, R) { return R.left + R.width / 2 - B.left >= B.right - (R.left + R.width / 2) ? -1 : 1; }

const keepOn = (x, s) => clamp(x, s / 2 + 3, innerWidth - s / 2 - 3);

const SCENES = {
  peek() {
    const T = mk({ shadow: false });
    const f = 0.22 + rnd() * 0.56;
    const sc = { dur: 2450, tiles: [T], wall: true };
    sc.measure = () => { sc.S = surface(); };
    sc.point = () => ({ x: T.x, y: sc.S ? sc.S.bottom : T.y });
    sc.update = (t) => {
      const S = sc.S;
      if (!S) { sc.dur = 0; return; }
      const s = T.s;
      const hid = seq(t, [[0, 1.08], [180, 1.08], [500, 0.28, 'out'], [640, 0.34], [1650, 0.34], [1760, 0.2, 'out'], [2300, 1.08, 'in']]);
      const look = seq(t, [[780, 0], [980, -1], [1250, -1], [1400, 1], [1640, 1], [1720, 0]]);
      T.x = S.left + S.width * f + look * s * 0.05;
      T.gy = T.y = S.bottom + T.h * hid;
      T.sy = seq(t, [[180, 1], [330, 1.13], [500, 1], [560, 0.92], [700, 1], [1650, 1], [1760, 1.1], [1900, 0.95], [2050, 1]]);
      T.sx = 1 + (1 - T.sy) * 0.6;
      T.rot = look * 0.07;
      T.lookX = look; T.lookY = t > 1650 && t < 1900 ? -1 : 0;
      T.mood = t > 1700 && t < 2050 ? 'surprise' : 'happy';
      sc.clip = { left: 0, top: 0, right: innerWidth, bottom: S.bottom };
    };
    sc.measure();
    return sc;
  },

  wave() {
    const T = mk();
    const side = rnd() < 0.5 ? -1 : 1; // -1: the left edge
    const sc = { dur: 2800, tiles: [T] };
    sc.measure = () => { sc.S = surface(); };
    sc.update = (t) => {
      const S = sc.S;
      if (!S) { sc.dur = 0; return; }
      const s = T.s, y = S.bottom - 4;
      const xe = side < 0 ? S.left + s * 0.62 : S.right - s * 0.62;
      const xs = keepOn(xe + side * s * 1.5, s);
      sc.route ||= route(xs, y, [{ wait: FORM }, { x: xe, y, ms: 450, h: s * 0.4 }, { wait: 1250 }, { x: xs, y, ms: 420, h: s * 0.25 }]);
      T.pose(sc.route.at(t));
      const env = seq(t, [[820, 0], [950, 1], [1950, 1], [2060, 0]]);
      const rock = Math.sin((t - 820) * 0.015) * env;
      T.rot += rock * 0.2;
      T.sy *= 1 - 0.025 * Math.abs(rock) * env;
      T.lookX = -side * 0.6;
      T.mood = env > 0.2 ? 'joy' : 'happy';
    };
    sc.measure();
    return sc;
  },

  boop(target) {
    const T = mk();
    const once = cues();
    const cell = pickCell(target.cell, false);
    if (!cell) return SCENES.peek();
    const sc = { dur: 2400, tiles: [T], hit: null };
    sc.measure = () => {
      sc.B = boardRect();
      sc.C = cell.isConnected ? cell.getBoundingClientRect() : null;
      sc.chars = collectChars(cell.querySelector('.ch'), null, 2);
    };
    sc.update = (t) => {
      const B = sc.B, R = sc.C;
      if (!B || !R) { sc.dur = 0; return; }
      const s = T.s, u = scale.u;
      sc.side ||= sideOf(B, R); // -1: comes from the left
      const dir = sc.side, y = R.bottom - 0.07 * u;
      const xa = dir < 0 ? R.left - s / 2 - 0.05 * u : R.right + s / 2 + 0.05 * u;
      const xf = keepOn(xa + dir * 1.8 * u, s), xm = (xa + xf) / 2;
      sc.route ||= route(xf, y, [{ wait: FORM }, { x: xm, y, ms: 330 }, { x: xa, y, ms: 330 }, { wait: 590 }, { x: xf, y, ms: 380, pre: 100 }]);
      T.pose(sc.route.at(t));
      const wind = seq(t, [[1130, 0], [1230, -0.17, 'out'], [1340, 0.4, 'in'], [1400, 0.4], [1700, 0, 'out']]);
      T.rot += (dir < 0 ? 1 : -1) * wind;
      T.x += (dir < 0 ? 1 : -1) * seq(t, [[1230, 0], [1340, 0.1 * u, 'in'], [1400, 0.1 * u], [1700, 0, 'out']]);
      T.lookX = dir < 0 ? 1 : -1;
      T.mood = t < 1340 ? 'sly' : t < 1750 ? 'joy' : 'happy';
      once(t, 1340, () => { sc.hit = t; });
      sc.px = R.left + R.width / 2; sc.py = R.top + R.height * 0.58;
    };
    sc.under = (g, t) => {
      if (sc.hit == null) return;
      const dt = t - sc.hit;
      if (dt > 1150) return;
      const amp = Math.exp(-dt / 380), k = scale.u / 40;
      if (sc.chars.length) {
        const c = sc.chars[0];
        knock(g, c, 2 * k);
        glyphAt(g, c, Math.sin(dt * 0.03) * 2.5 * k * amp, -Math.abs(Math.sin(dt * 0.022)) * 5 * k * amp,
          Math.sin(dt * 0.035) * 0.45 * amp, 1 + 0.16 * amp * Math.sin(dt * 0.05));
      } else {
        // an empty tile ripples instead
        const p = dt / 900;
        if (p >= 1) return;
        g.font = `${Math.round(scale.u * 0.16)}px ${MONO}`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = T.color;
        g.globalAlpha = 0.8 * (1 - p);
        const rad = scale.u * (0.08 + p * 0.5);
        for (let i = 0; i < 14; i++) {
          const ang = (i / 14) * TAU;
          g.fillText(i % 2 ? '·' : '∘', sc.px + Math.cos(ang) * rad, sc.py + Math.sin(ang) * rad * 0.8);
        }
      }
    };
    sc.measure();
    return sc;
  },

  tickle_rail() {
    const rail = $('rail'), bar = $('cluebar');
    const mode = visibleRect(rail) ? 'rail' : visibleRect(bar) ? 'bar' : null;
    if (!mode) return SCENES.peek();
    const el = mode === 'rail' ? rail : bar;
    const T = mk(mode === 'bar' ? { maxH: (visibleRect(bar).height - 8) * 0.9 } : {});
    const sc = { dur: mode === 'rail' ? 3000 : 2500, tiles: [T], ticks: 0, env: 0, tug: 0 };
    sc.measure = () => {
      sc.R = visibleRect(el);
      sc.layers = underOf(el);
      if (mode === 'rail') sc.H = rail.getBoundingClientRect();
      else { const w = $('cbWrap'); sc.chars = collectChars(w, visibleRect(w), 90); }
    };
    sc.update = (t) => {
      const R = sc.R;
      if (!R) { sc.dur = 0; return; }
      const s = T.s;
      if (mode === 'rail') {
        // hops up beside the line, each landing twangs it; the last one plucks it and lets go
        const line = R.right - 6.5, x = Math.min(line + s * 0.5 + 3, innerWidth - s / 2 - 2);
        const y0 = R.bottom - 6, up = Math.min(scale.u * 0.95, (R.height * 0.7) / 3);
        sc.route ||= route(x, y0, [{ wait: FORM }, { x, y: y0 - up, ms: 380 }, { wait: 60 }, { x, y: y0 - 2 * up, ms: 380 }, { wait: 60 }, { x, y: y0 - 3 * up, ms: 380 },
          { wait: 530 }, { x, y: y0 - 3 * up, ms: 380, pre: 100, h: s * 0.35 }]);
        T.pose(sc.route.at(t));
        const pull = seq(t, [[1950, 0], [2300, 1, 'io']]), rel = t - 2300;
        T.rot += seq(t, [[1950, 0], [2300, 0.2], [2420, -0.22, 'out'], [2700, 0, 'out']]);
        T.x += seq(t, [[1950, 0], [2300, s * 0.1], [2420, -s * 0.04, 'out'], [2700, 0, 'out']]);
        // the string: a twang for each landing, then the pull and its release
        let amp = 0;
        for (const tl of [720, 1270, 1820]) if (t > tl) amp += 5 * (s / 78) * Math.exp(-(t - tl) / 240) * Math.cos((t - tl) * 0.04);
        amp += t < 2300 ? pull * 15 * (s / 78) : 15 * (s / 78) * Math.exp(-rel / 330) * Math.cos(rel * 0.045);
        sc.tug = amp; sc.env = 1;
        sc.cy = T.y - s * 0.45;
        T.lookX = -1;
        T.mood = t > 1950 && t < 2300 ? 'effort' : t > 2300 ? 'joy' : 'happy';
      } else {
        const xs = R.right - s * 1.3, far = clamp(R.width * 0.4, 90, 190), y = R.bottom - 5;
        const step = (far - s * 0.2) / 2;
        sc.route ||= route(xs, y, [{ wait: FORM }, { x: xs - step, y, ms: 330, h: s * 0.3 }, { wait: 40 }, { x: xs - 2 * step, y, ms: 330, h: s * 0.3 }, { wait: 100 },
          { x: xs - 2 * step, y, ms: 260, pre: 90, h: s * 0.25 }, { wait: 40 }, { x: xs - 2 * step, y, ms: 260, pre: 90, h: s * 0.25 }]);
        T.pose(sc.route.at(t));
        if (++sc.ticks % 6 === 0) { const w = $('cbWrap'); sc.chars = collectChars(w, visibleRect(w), 90); }
        sc.env = seq(t, [[1150, 0], [1250, 1], [2050, 1], [2200, 0]]);
        sc.tug = (0.5 + 0.5 * Math.sin((t - 1150) * 0.016)) * 8 * sc.env;
        sc.tipX = T.x;
        T.lookX = -1;
        T.mood = sc.env > 0.3 ? 'effort' : t > 2200 ? 'joy' : 'sly';
      }
    };
    sc.under = (g, t) => {
      if (!sc.env || !sc.R) return;
      if (mode === 'rail') {
        const R = sc.R, H = sc.H, reach = scale.u * 1.1, cv = rail.querySelector('canvas');
        if (!cv) return;
        const k = cv.width / H.width, y0 = sc.cy;
        for (let y = Math.max(R.top, y0 - reach); y < Math.min(R.bottom, y0 + reach); y += 2) {
          const fall = (1 - Math.abs(y + 1 - y0) / reach) ** 2;
          if (fall < 0.02) continue;
          paintOver(g, sc.layers, H.left - 1, y, H.width + 2, 2);
          const dx = (sc.tug + Math.sin(t * 0.05 + y * 0.09) * 0.15 * Math.abs(sc.tug)) * fall;
          g.globalAlpha = 1;
          g.drawImage(cv, 0, (y - H.top) * k, H.width * k, 2 * k, H.left + dx, y, H.width, 2);
        }
        return;
      }
      const moved = [];
      sc.chars.forEach((c, i) => {
        const dist = Math.abs(c.x - sc.tipX) / 140;
        const fall = (1 - dist) ** 2 * sc.env;
        if (dist >= 1 || fall < 0.02) return;
        moved.push([c, i, fall]);
      });
      for (const [c] of moved) knock(g, c, 1);
      for (const [c, i, fall] of moved) {
        const dx = (sc.tug * 0.5 + Math.sin(t * 0.05 + i * 1.7) * 2.2 * fall) * fall;
        const dy = Math.sin(t * 0.04 + i) * 1.8 * fall - Math.abs(Math.sin(t * 0.03 + i * 0.8)) * 2.5 * fall;
        glyphAt(g, c, dx, dy, Math.sin(t * 0.03 + i) * 0.18 * fall);
      }
    };
    sc.measure();
    return sc;
  },

  scroll_tease() {
    const list = $('clueScroll');
    const mode = visibleRect(list) ? 'list' : visibleRect($('cluebar')) ? 'bar' : null;
    if (!mode) return SCENES.peek();
    const T = mk(mode === 'bar' ? { maxH: (visibleRect($('cluebar')).height - 8) * 0.9 } : {});
    const xf = 0.35 + rnd() * 0.3;
    const sc = { dur: 3200, tiles: [T], ticks: 0, pull: 0 };
    sc.measure = () => {
      if (mode === 'list') {
        sc.R = visibleRect(list);
        if (!sc.R) return;
        sc.clip = sc.R;
        sc.layers = underOf(list);
        sc.rows = collectRows(list, sc.R);
      } else {
        sc.R = visibleRect($('cluebar'));
        const w = visibleRect($('cbWrap'));
        sc.zone = w;
        sc.chars = collectChars($('cbWrap'), w, 90);
      }
    };
    sc.update = (t) => {
      const R = sc.R;
      if (!R) { sc.dur = 0; return; }
      const s = T.s;
      if (mode === 'bar' && ++sc.ticks % 6 === 0) sc.measure();
      const P = (t < 2200
        ? seq(t, [[1000, 0], [1250, 10, 'out'], [1450, 6], [1750, 22, 'out'], [1950, 17], [2150, 26, 'out']])
        : 26 * Math.exp(-(t - 2200) / 170) * Math.cos((t - 2200) * 0.028)) * (s / 78);
      sc.pull = P;
      const amount = clamp(P / (26 * (s / 78)), -0.6, 1);
      if (mode === 'list') {
        const x = R.left + R.width * xf, y = R.bottom - 3;
        const xs = clamp(x - s * 1.6, R.left + s / 2, R.right - s / 2);
        sc.route ||= route(xs, y, [{ wait: FORM }, { x, y, ms: 400 }, { wait: 1710 }, { x: xs, y, ms: 380, pre: 100 }]);
        T.pose(sc.route.at(t));
        T.y += P * 0.9; T.gy += P * 0.9;
        T.sy *= 1 - 0.14 * Math.max(0, amount); T.sx *= 1 + 0.08 * Math.max(0, amount);
        T.lookY = t > 900 && t < 2250 ? 1 : 0;
      } else {
        const y = R.bottom - 5, xe = R.right - s * 1.1, xs = xe - s * 1.8;
        sc.route ||= route(xs, y, [{ wait: FORM }, { x: xe, y, ms: 400 }, { wait: 1710 }, { x: xs, y, ms: 380, pre: 100 }]);
        T.pose(sc.route.at(t));
        T.x += P * 0.9; T.rot += amount * 0.25;
        T.lookX = -1;
      }
      T.mood = t < 1000 ? 'sly' : t < 2200 ? 'effort' : t < 2700 ? 'surprise' : 'joy';
    };
    sc.under = (g) => {
      const P = sc.pull, R = sc.R;
      if (Math.abs(P) < 0.3 || !R) return;
      g.save();
      g.beginPath();
      const Z = mode === 'list' ? sc.clip : sc.zone;
      if (!Z) { g.restore(); return; }
      g.rect(Z.left, Z.top, Z.width, Z.height);
      g.clip();
      const moved = [];
      if (mode === 'list') {
        // each row of the lists slides with the pull, strongest near the tile
        for (const row of sc.rows) {
          const k = clamp(1 - (R.bottom - row.cy) / (R.height * 0.65), 0, 1) ** 1.4;
          if (k * Math.abs(P) >= 0.3) moved.push([row, k]);
        }
        for (const [row] of moved) paintOver(g, sc.layers, row.x - 1, row.y - 1, row.w + 2, row.h + 2);
        for (const [row, k] of moved) drawRow(g, row, 0, P * k);
      } else {
        for (const c of sc.chars) {
          const k = clamp(1 - (R.right - c.x) / (R.width * 0.8), 0, 1) ** 1.4;
          if (k * Math.abs(P) >= 0.3) moved.push([c, k]);
        }
        for (const [c] of moved) knock(g, c, 1);
        for (const [c, k] of moved) glyphAt(g, c, P * k, 0);
      }
      g.restore();
    };
    sc.measure();
    return sc;
  },

  stamp_block() {
    const cell = pickEmpty();
    if (!cell) return SCENES.peek();
    const T = mk();
    const once = cues();
    const sc = { dur: 3200, tiles: [T] };
    sc.measure = () => {
      sc.B = boardRect();
      sc.C = cell.isConnected ? cell.getBoundingClientRect() : null;
    };
    sc.update = (t) => {
      const B = sc.B, R = sc.C;
      if (!B || !R) { sc.dur = 0; return; }
      const s = T.s, u = scale.u;
      const cx = R.left + R.width / 2, y = R.bottom - 0.07 * u;
      const dir = cx - B.left < B.right - cx ? 1 : -1; // wait toward the middle of the board
      const xa = keepOn(cx + dir * 1.6 * u, s);
      sc.route ||= route(xa, y, [{ wait: 500 }, { x: cx, y, ms: 380, h: s * 0.35, pre: 100 }, { wait: 70 }, { x: cx, y, ms: 320, h: s * 0.55, pre: 120 },
        { wait: 70 }, { x: xa, y, ms: 320, h: s * 0.3, pre: 100 }, { wait: 320 }, { x: cx, y, ms: 340, h: s * 0.3, pre: 100 }]);
      T.pose(sc.route.at(t));
      T.black = seq(t, [[300, 0], [470, 1], [2050, 1], [2260, 0]]);
      const flip = seq(t, [[300, 0], [370, 1], [470, 0]]);
      T.sx *= 1 + 0.12 * flip; T.sy *= 1 - 0.1 * flip;
      const scrub = t > 2740 && t < 3010 ? Math.sin((t - 2740) * 0.048) * 0.1 * u * seq(t, [[2740, 0], [2800, 1], [2950, 1], [3010, 0]]) : 0;
      T.x += scrub;
      T.rot += scrub / u * 0.5;
      T.lookX = t > 1600 && t < 2300 ? -dir : dir * 0.3;
      T.lookY = t > 1600 && t < 2300 ? 0.6 : 0;
      T.mood = t < 300 ? 'happy' : t < 1500 ? 'sly' : t < 2740 ? 'sheepish' : 'effort';
      once(t, 1490, () => { sc.at = t; });
      sc.cx = cx; sc.cy = R.top + R.height / 2;
    };
    sc.under = (g, t) => {
      const R = sc.C;
      if (sc.at == null || !R) return;
      const born = clamp((t - sc.at) / 110, 0, 1), gone = 1 - clamp((t - 2740) / 270, 0, 1);
      const a = (lumOf(C.paper) < 0.5 ? 0.55 : 0.3) * born * gone;
      if (a <= 0) return;
      g.globalAlpha = a;
      g.fillStyle = C.block;
      g.beginPath(); g.roundRect(R.left + 2, R.top + 2, R.width - 4, R.height - 4, R.width * 0.07); g.fill();
      // a few glyphs fly off the corners of the stamp
      const dt = t - sc.at;
      if (dt < 520) {
        g.font = `bold ${Math.round(scale.u * 0.16)}px ${MONO}`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = C.ink;
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * TAU + 0.4, p = EASE.out(dt / 520);
          g.globalAlpha = (1 - p) * 0.9;
          g.fillText(i % 2 ? '·' : '∘', sc.cx + Math.cos(ang) * scale.u * (0.5 + 0.35 * p), sc.cy + Math.sin(ang) * scale.u * (0.5 + 0.35 * p));
        }
      }
    };
    sc.measure();
    return sc;
  },

  steal_letter(target) {
    const T = mk();
    const cell = pickCell(target.cell, true);
    if (!cell) return SCENES.boop(target);
    const sc = { dur: 3800, tiles: [T] };
    sc.measure = () => {
      sc.B = boardRect();
      sc.C = cell.isConnected ? cell.getBoundingClientRect() : null;
      sc.ch = collectChars(cell.querySelector('.ch'), null, 1)[0] || null;
    };
    sc.update = (t) => {
      const B = sc.B, R = sc.C;
      if (!B || !R || !sc.ch) { sc.dur = 0; return; }
      const s = T.s, u = scale.u;
      sc.side ||= sideOf(B, R);
      const dir = sc.side, cx = R.left + R.width / 2, y = R.bottom - 0.07 * u;
      const x1 = keepOn(cx + dir * 1.0 * u, s), x2 = keepOn(cx + dir * 1.9 * u, s);
      sc.route ||= route(x2, y, [{ wait: FORM }, { x: cx, y, ms: 420, h: s * 0.4 }, { wait: 390 }, { x: x1, y, ms: 260, pre: 60, h: s * 0.35 }, { wait: 40 },
        { x: x2, y, ms: 260, pre: 60, h: s * 0.35 }, { wait: 480 }, { x: x1, y, ms: 260, pre: 90, h: s * 0.14 }, { wait: 60 }, { x: cx, y, ms: 260, pre: 90, h: s * 0.14 }]);
      T.pose(sc.route.at(t));
      const worn = t >= 1100 && t < 3070;
      T.letter = worn ? sc.ch.ch : '';
      const looking = t > 1830 && t < 2310;
      T.lookX = looking ? Math.sin((t - 1830) * 0.013) : -dir;
      T.lookY = 0;
      T.mood = t < 1100 ? 'sly' : t < 2310 ? 'joy' : t < 3070 ? 'sly' : 'happy';
      sc.worn = worn;
    };
    sc.under = (g) => {
      if (sc.worn && sc.ch) knock(g, sc.ch, 2); // the tile looks empty while its letter is away
    };
    sc.measure();
    return sc;
  },

  nap() {
    let el = $('cluebar');
    if (!visibleRect(el)) el = $('board');
    if (!visibleRect(el)) return SCENES.peek();
    const onBar = el.id === 'cluebar';
    const T = mk(onBar ? { maxH: (visibleRect(el).height - 6) * 0.95 } : {});
    const sc = { dur: 7650, tiles: [T], wake: null, wakeReq: false, zs: [] };
    const onType = () => { sc.wakeReq = true; };
    addEventListener('cam:type', onType);
    sc.cleanup = () => removeEventListener('cam:type', onType);
    sc.measure = () => { sc.R = visibleRect(el); };
    sc.update = (t) => {
      const R = sc.R;
      if (!R) { sc.dur = 0; return; }
      const s = T.s, y = R.bottom - (onBar ? 4 : 5);
      // the tile stands, yawns, tips over onto its side and sleeps; its corner is the pivot
      const xr = R.left + R.width * (onBar ? 0.78 : 0.82);
      const x = xr - (T.w + T.h) / 2, xs = keepOn(x + s * 1.6, s);
      sc.route ||= route(xs, y, [{ wait: FORM }, { x, y, ms: 380 }]);
      if ((sc.wakeReq || t > 6400) && sc.wake == null && t > 900) {
        sc.wake = t; sc.self = !sc.wakeReq;
        sc.up = route(x, y, [{ wait: 260 }, { x, y, ms: 280, pre: 90, h: s * 0.3 }]);
        sc.dur = t + (sc.self ? 1250 : 950);
      }
      let down = seq(t, [[1000, 0], [1380, 1, 'in'], [1470, 0.93], [1560, 1]]);
      T.pose(sc.route.at(t));
      if (sc.wake != null) {
        const w = t - sc.wake;
        down = seq(w, [[0, 1], [220, -0.06, 'out'], [320, 0]]);
        const p = sc.up.at(w);
        T.pose({ ...p, rot: 0 });
        T.sy = p.sy; T.sx = p.sx;
      }
      T.pivot = T.w / 2;
      T.rot += down * (Math.PI / 2);
      T.mood = sc.wake != null ? 'surprise' : t < 720 ? 'happy' : t < 1050 ? 'yawn' : 'sleep';
      if (sc.wake == null) {
        const br = down >= 1 ? 1 + 0.035 * Math.sin((t - 1560) * 0.0035) : 1;
        T.sx *= br;
        if (t > 1700 && (sc.zs.length === 0 || t - sc.zs[sc.zs.length - 1].t0 > 650)) sc.zs.push({ t0: t, ch: ['z', 'Z', 'z'][sc.zs.length % 3] });
      }
      sc.zx = xr + s * 0.5; sc.zy = y - s * 0.9; sc.sz = s;
    };
    sc.over = (g, t) => {
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const z of sc.zs) {
        const dt = t - z.t0;
        if (dt > 1700) continue;
        const k = dt / 1700;
        g.font = `bold ${Math.round(sc.sz * (0.34 + k * 0.26))}px ${MONO}`;
        g.fillStyle = C.ink;
        g.globalAlpha = (sc.wake != null ? 0.4 : 0.85) * Math.sin(Math.PI * Math.min(1, k * 1.15));
        g.fillText(z.ch, sc.zx + k * sc.sz * 0.55 + Math.sin(dt * 0.006) * sc.sz * 0.1, sc.zy - k * sc.sz * 0.8);
      }
    };
    sc.measure();
    return sc;
  },

  juggle() {
    const T = mk();
    const color = T.color;
    const others = PALETTE.filter((c) => c !== color).sort(() => rnd() - 0.5);
    const beat = 300, start = 900, F = 720, lastLand = 2950;
    const toys = ['◆', '┼', '∘'].map((ch, i) => ({
      tile: mini({ color: [color, others[0], others[1]][i], s: scale.s * 0.36, letter: ch, mono: true }),
      air: false, hand: i % 2, x0: 0, y0: 0, t0: 0, hk: 0.9 + i * 0.1,
    }));
    toys.forEach((b) => { b.tile.pivotY = b.tile.s / 2; });
    const f = 0.38 + rnd() * 0.24;
    const sc = { dur: 3600, tiles: [T] };
    sc.measure = () => { sc.S = surface(); };
    sc.update = (t) => {
      const S = sc.S;
      if (!S) { sc.dur = 0; return; }
      const s = T.s, y = S.bottom - 6, x = S.left + S.width * f;
      sc.route ||= route(x, y, [{ wait: 3000 }, { x, y, ms: 400, h: s * 0.3, pre: 110 }]);
      T.pose(sc.route.at(t));
      const on = t > start && t < 3000;
      const env = seq(t, [[start, 0], [start + 200, 1], [2800, 1], [3000, 0]]);
      if (on) {
        const bob = Math.sin((Math.PI * (t - start)) / beat);
        T.sy *= 1 - 0.05 * Math.abs(bob) * env; T.sx *= 1 + 0.03 * Math.abs(bob) * env;
        T.rot += Math.cos((Math.PI * (t - start)) / beat) * 0.05 * env;
      }
      T.lookY = on ? -1 : 0; T.lookX = 0;
      T.mood = t >= 2950 ? 'joy' : on ? 'happy' : 'sly';
      const rest = T.y - T.h * T.sy - T.s * 0.2; // the middle of a toy that sits on the head
      const hands = [T.x - T.w * 0.3, T.x + T.w * 0.3];
      const pop = EASE.out(clamp((t - 880) / 160, 0, 1));
      const held = [0, 0];
      toys.forEach((b, i) => {
        const ph = t - start - i * beat;
        let air = false, from = b.hand;
        if (ph >= 0) {
          const m = Math.floor(ph / (3 * beat)), loc = ph - m * 3 * beat, at = start + i * beat + m * 3 * beat, k = i + 3 * m;
          from = k % 2;
          air = loc < F && at + F <= lastLand;
          if (air && !b.air) { b.x0 = hands[from]; b.y0 = rest; b.t0 = at; }
          if (!air) b.hand = (k + (loc >= F ? 1 : 0)) % 2;
        }
        b.air = air;
        const B = b.tile;
        let cy;
        if (air) {
          const u = clamp((t - b.t0) / F, 0, 1);
          B.x = lerp(b.x0, hands[1 - from], u);
          cy = lerp(b.y0, rest, u) - 4 * b.hk * scale.u * u * (1 - u);
          B.rot = (from ? -1 : 1) * u * Math.PI;
        } else {
          B.x = hands[b.hand] + (held[b.hand] ? (b.hand ? 1 : -1) * B.s * 0.2 : 0);
          cy = rest - held[b.hand] * B.s * 0.35;
          B.rot = 0;
          held[b.hand]++;
        }
        B.gy = B.y = cy + B.s / 2;
        B.formK = pop;
      });
    };
    sc.over = (g) => { for (const b of toys) paintTile(g, b.tile); };
    sc.measure();
    return sc;
  },

  conga() {
    const bar = document.querySelector('.bar');
    if (!visibleRect(bar)) return SCENES.wave();
    // The line walks along the bottom of the header, under the controls: the clear band starts
    // below the lowest control and right of every logo tile that reaches it.
    const rects = (sel) => [...document.querySelectorAll(sel)].map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0 && r.top < bar.getBoundingClientRect().bottom);
    const sc = { dur: 3800, tiles: [] };
    sc.measure = () => {
      const R = visibleRect(bar);
      sc.R = R;
      if (!R) return;
      sc.top = Math.max(R.top + R.height * 0.3, ...rects('.bar .nav, .toolbar .tl, .toolbar .tr').map((r) => r.bottom + 6));
      sc.left = Math.max(R.left, ...rects('.bar .logo > b').filter((r) => r.bottom > sc.top - 4).map((r) => r.right + 8));
      sc.H = R.bottom - sc.top - 4;
    };
    sc.measure();
    if (!sc.R || sc.H < 30) return SCENES.wave();
    const sn = clamp(Math.round(sc.H * 0.72), 16, 34);
    sc.tiles = [...'CAM'].map((ch, i) => mini({ color: PALETTE[i], s: sn, letter: ch }));
    const gap = sn * 1.9, hop = Math.max(3, (sc.H - sn - 3) * 0.8);
    sc.update = (t) => {
      const R = sc.R;
      if (!R) { sc.dur = 0; return; }
      const span = 2 * gap + sn, x0 = sc.left + sn / 2 + 10, x1 = innerWidth - span + sn / 2 - 14;
      const prog = clamp((t - FORM) / 3300, 0, 1);
      const bt = t / 230;
      sc.tiles.forEach((T, i) => {
        const ph = bt - i * 0.18, arc = Math.abs(Math.sin(ph * Math.PI)), land = (1 - arc) ** 6;
        T.x = lerp(x0, x1, prog) + i * gap;
        T.gy = R.bottom - 3;
        T.y = T.gy - hop * arc;
        T.sy = 1 + 0.08 * arc - 0.16 * land; T.sx = 1 - 0.05 * arc + 0.1 * land;
        T.rot = Math.cos(ph * Math.PI) * 0.09;
      });
      sc.clip = { left: sc.left - 2, top: sc.top - 8, right: innerWidth, bottom: R.bottom + 1 };
    };
    sc.over = (g) => {
      g.font = `bold ${Math.round(sn * 0.6)}px ${MONO}`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = C.ink;
      g.globalAlpha = 0.9 * sc.tiles[0].formK;
      for (let i = 0; i < 2; i++) g.fillText('·', (sc.tiles[i].x + sc.tiles[i + 1].x) / 2, sc.tiles[i].gy - sn * 0.35);
    };
    return sc;
  },

  bow() {
    const T = mk();
    const once = cues();
    const f = 0.4 + rnd() * 0.2;
    const sc = { dur: 1450, tiles: [T], bits: [] };
    sc.measure = () => { sc.S = surface(); };
    sc.update = (t) => {
      const S = sc.S;
      if (!S) { sc.dur = 0; return; }
      const s = T.s, y = S.bottom - 6, x = S.left + S.width * f;
      sc.route ||= route(x, y, [{ wait: 220 }, { x, y, ms: 330, h: s * 0.5, pre: 90 }, { wait: 440 }, { x, y, ms: 220, h: s * 0.22, pre: 70 }]);
      T.pose(sc.route.at(t));
      const bow = seq(t, [[680, 0], [880, 1, 'io'], [1040, 1], [1160, 0, 'out']]);
      T.rot += bow * 0.52;
      T.sy *= 1 - 0.08 * bow; T.sx *= 1 + 0.05 * bow;
      T.lookY = bow; T.lookX = 0;
      T.mood = t < 640 ? 'happy' : 'joy';
      once(t, 820, () => {
        const z = scale.s / 78;
        for (let i = 0; i < 26; i++) {
          sc.bits.push({ x: T.x + Math.sin(T.rot) * T.s * 0.6, y: T.y - T.h * 0.95, vx: (rnd() - 0.5) * 0.5 * z, vy: -(0.22 + rnd() * 0.35) * z, t0: t, col: PALETTE[i & 3] });
        }
      });
    };
    sc.over = (g, t) => {
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `${Math.round(scale.s * 0.28)}px ${MONO}`;
      for (const b of sc.bits) {
        const dt = t - b.t0;
        if (dt > 620) continue;
        g.globalAlpha = 1 - dt / 620;
        g.fillStyle = b.col;
        g.fillText('◆', b.x + b.vx * dt, b.y + b.vy * dt + 0.0006 * (scale.s / 78) * dt * dt);
      }
    };
    sc.measure();
    return sc;
  },
};

// ── public API (docs/critter-contract.md) ─────────────────────────────────────────────────────────────────

/** Every animation: its longest run in ms and the parts of the page it works on. */
export const ANIMATIONS = {
  peek: { ms: 2600, targets: ['board'] },
  wave: { ms: 2800, targets: ['board'] },
  boop: { ms: 2400, targets: ['cell'] },
  tickle_rail: { ms: 3000, targets: ['rail', 'cluebar'] },
  scroll_tease: { ms: 3200, targets: ['cluescroll', 'cluebar'] },
  stamp_block: { ms: 3200, targets: ['board'] },
  steal_letter: { ms: 3800, targets: ['cell'] },
  nap: { ms: 7800, targets: ['cluebar'] }, // ends early on cam:type (~1 s after the key)
  juggle: { ms: 3600, targets: ['board'] },
  conga: { ms: 3800, targets: ['bar'] },
  bow: { ms: 1450, targets: ['board'] },
};

let run = null;

/** True while an animation runs. */
export function busy() {
  return !!run;
}

/** Stop the running animation now and remove its canvas. */
export function cancel() {
  if (run) finish(run);
}

/**
 * Play one animation on a fixed overlay canvas.
 * @param {string} name  a key of ANIMATIONS
 * @param {{ cell?: number }} [target]  `cell` is the board index that `boop` and `steal_letter` work on
 * @returns {Promise<void>} resolves when the animation is over (at once if it cannot play)
 */
export async function play(name, target = {}) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const make = Object.prototype.hasOwnProperty.call(SCENES, name) ? SCENES[name] : null;
  if (!make || reduced() || cardShown() && name !== 'bow') return;
  if (run) finish(run);
  await new Promise((resolve) => {
    let scene = null;
    try {
      refreshColors();
      resize();
      wearing = accessoryOf(document.documentElement.dataset.palette);
      scene = make(target || {});
    } catch (err) {
      console.warn('[critter]', err);
      scene = null;
    }
    if (!scene || !(scene.dur > 0)) { scene?.cleanup?.(); resolve(); return; }
    const c = document.createElement('canvas');
    c.className = 'critter';
    c.setAttribute('aria-hidden', 'true');
    Object.assign(c.style, { position: 'fixed', left: '0', top: '0', pointerEvents: 'none', zIndex: '85' });
    document.body.append(c);
    const R = {
      name, scene, resolve, c, g: c.getContext('2d'), raf: 0, timer: 0, t0: 0, last: 0, simT: 0,
      dirty: false, done: false, entered: false, left: false, w: 0, h: 0, dpr: 0,
    };
    R.onDirty = () => { R.dirty = true; };
    addEventListener('resize', R.onDirty);
    addEventListener('scroll', R.onDirty, { capture: true, passive: true });
    // removes itself even if frames stop (hidden tab)
    R.timer = setTimeout(() => finish(R), Math.max(ANIMATIONS[name].ms, scene.dur) + 1500);
    fit(R);
    run = R;
    R.raf = requestAnimationFrame(frame);
  });
}

function fit(R) {
  const dpr = Math.min(devicePixelRatio || 1, 3), w = innerWidth, h = innerHeight;
  if (R.w === w && R.h === h && R.dpr === dpr) return;
  R.w = w; R.h = h; R.dpr = dpr;
  R.c.width = Math.max(1, Math.round(w * dpr));
  R.c.height = Math.max(1, Math.round(h * dpr));
  R.c.style.width = `${w}px`;
  R.c.style.height = `${h}px`;
  R.g.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/** Tell the page where the tile forms (`enter`) or dissolves (`leave`): `cam:critter` on window. */
function announce(R, phase) {
  if (phase === 'enter') R.entered = true; else R.left = true;
  try {
    const p = R.scene.point ? R.scene.point() : centreOf(R.scene.tiles);
    window.dispatchEvent(new CustomEvent('cam:critter', { detail: { phase, name: R.name, x: Math.round(p.x), y: Math.round(p.y) } }));
  } catch { /* ignore */ }
}

function centreOf(tiles) {
  let x = 0, y = 0;
  for (const T of tiles) { const c = T.centre(); x += c.x; y += c.y; }
  return { x: x / tiles.length, y: y / tiles.length };
}

function finish(R) {
  if (R.done) return;
  R.done = true;
  cancelAnimationFrame(R.raf);
  clearTimeout(R.timer);
  removeEventListener('resize', R.onDirty);
  removeEventListener('scroll', R.onDirty, { capture: true });
  if (R.entered && !R.left) announce(R, 'leave');
  try { R.scene.cleanup?.(); } catch { /* ignore */ }
  R.c.remove();
  if (run === R) run = null;
  R.resolve();
}

function frame(now) {
  const R = run;
  if (!R || R.done) return;
  R.raf = requestAnimationFrame(frame);
  try {
    if (!R.t0) { R.t0 = now; R.last = now; }
    if (R.dirty) { R.dirty = false; fit(R); resize(); R.scene.measure(); }
    if (R.name !== 'bow' && cardShown()) { finish(R); return; }
    R.simT += Math.min(now - R.last, 100);
    R.last = now;
    const sc = R.scene;
    sc.update(R.simT);
    for (const T of sc.tiles) T.tick(R.simT);
    if (!R.entered) announce(R, 'enter');
    if (!R.left && R.simT >= sc.dur - FORM) announce(R, 'leave');
    if (R.simT >= sc.dur) { finish(R); return; }
    render(R);
  } catch (err) {
    console.warn('[critter]', err);
    finish(R);
  }
}

function render(R) {
  const { g, scene } = R;
  nowT = R.simT;
  const e = EASE.io(clamp(R.simT / FORM, 0, 1)), l = EASE.io(clamp((scene.dur - R.simT) / FORM, 0, 1));
  const form = scene.wall ? 1 : Math.min(e, l);
  for (const T of scene.tiles) T.formK = form;
  g.globalAlpha = 1;
  g.clearRect(0, 0, R.w, R.h);
  scene.under?.(g, R.simT);
  g.save();
  if (scene.clip) {
    g.beginPath();
    g.rect(scene.clip.left, scene.clip.top, scene.clip.right - scene.clip.left, scene.clip.bottom - scene.clip.top);
    g.clip();
  }
  for (const T of scene.tiles) paintTile(g, T);
  g.restore();
  scene.over?.(g, R.simT);
  g.globalAlpha = 1;
}
