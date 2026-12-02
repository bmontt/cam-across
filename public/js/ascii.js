// ── ascii ── glyph-field effects, after the brodymontag.com ASCII engine ─────────
// Same grammar as the site: a six-level glyph vocabulary, a stable hash per cell that
// decides when the cell drops out (assembly = density climbing to 1, dissolve = the
// reverse), and glints that take their colour from a palette coordinate
// (col * 0.7 + row * 0.5 + phase). The palette is the four flat accents of the day
// (js/palette.js) instead of the site's pearl shimmer. Everything resolves at once under
// prefers-reduced-motion.

/** The glyph vocabulary, from empty to full. */
export const RAMP = [' ', '·', '∘', '╌', '┼', '◆'];

/** The four accent colours of the effects. One array for every module: setPalette changes it in place. */
export const PALETTE = ['#397593', '#a67d4e', '#b15964', '#639245'];

/** True when the visitor asked for reduced motion. */
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A stable random number in [0, 1) for a cell index and a salt. */
export function cellRand(i, salt = 0) {
  let x = Math.imul((i + 1) ^ (salt * 0x9e3779b1), 2654435761) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}

const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
/** The value of a CSS custom property on the root element. */
export const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function overlay(rect, z = 80) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const c = document.createElement('canvas');
  c.className = 'ascii-overlay';
  Object.assign(c.style, {
    position: 'fixed', left: `${rect.left}px`, top: `${rect.top}px`,
    width: `${rect.width}px`, height: `${rect.height}px`, pointerEvents: 'none', zIndex: z,
  });
  c.width = Math.max(1, Math.round(rect.width * dpr));
  c.height = Math.max(1, Math.round(rect.height * dpr));
  document.body.append(c);
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  return { c, g };
}

// 4×4 ordered-dither thresholds (Bayer), for feathered edges
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

function opaque(color) {
  if (!color || color === 'transparent') return false;
  const m = /rgba?\(([^)]+)\)/.exec(color);
  if (!m) return true;
  const parts = m[1].split(/[\s,/]+/).filter(Boolean);
  return parts.length < 4 || parseFloat(parts[3]) > 0.05;
}
function luminance(color) {
  const m = /rgba?\(([^)]+)\)/.exec(color || '');
  if (!m) return 1;
  const [r, g, b] = m[1].split(/[\s,/]+/).map(Number);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/**
 * Measure `root` into nodes that each match a real element:
 *  - every element with a visible background is a block, cut into glyph-sized pieces along its
 *    exact edges (a crossword cell becomes 3×3 pieces);
 *  - every visible character of text is one node at its exact box;
 *  - icons (svg) are one node each.
 * Nodes are ordered parents first, so a child shows its parent's colour until it resolves.
 */
/** Elements up to this size (CSS px, both ways) count as tiles when they are cut into pieces. */
const TILE_MAX = 170;

function measure(root, skip = '') {
  const R = root.getBoundingClientRect();
  const clipCache = new Map();
  // only what is on screen counts: R cut to the viewport
  const V = { l: Math.max(R.left, 0), t: Math.max(R.top, 0), r: Math.min(R.right, innerWidth), b: Math.min(R.bottom, innerHeight) };
  const skipped = (el) => !!skip && !!el.closest(skip);
  const clipOf = (el) => {
    // the visible part of el: V intersected with every scrolling/clipping ancestor up to root
    let box = { ...V };
    for (let a = el.parentElement; a && a !== root.parentElement; a = a.parentElement) {
      let c = clipCache.get(a);
      if (c === undefined) {
        const cs = getComputedStyle(a);
        c = cs.overflowX !== 'visible' || cs.overflowY !== 'visible' ? a.getBoundingClientRect() : null;
        clipCache.set(a, c);
      }
      if (c) box = { l: Math.max(box.l, c.left), t: Math.max(box.t, c.top), r: Math.min(box.r, c.right), b: Math.min(box.b, c.bottom) };
      if (a === root) break;
    }
    return box;
  };
  const cut = (rect, box) => {
    const l = Math.max(rect.left, box.l), t = Math.max(rect.top, box.t);
    const r = Math.min(rect.right, box.r), b = Math.min(rect.bottom, box.b);
    return r - l > 0.5 && b - t > 0.5 ? { x: l - R.left, y: t - R.top, w: r - l, h: b - t } : null;
  };

  // the colour under root (its own background or the first opaque ancestor's)
  let base = null;
  for (let a = root; a && !base; a = a.parentElement) {
    const bg = getComputedStyle(a).backgroundColor;
    if (opaque(bg)) base = bg;
  }
  base ||= cssVar('--bg') || '#fff';

  const blocks = [];
  const blockOf = new Map();
  const all = [root, ...root.querySelectorAll('*')];
  const depthOf = new Map([[root, 0]]);
  for (const el of all) {
    if (el instanceof HTMLCanvasElement || el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    const d = el === root ? 0 : (depthOf.get(el.parentElement) ?? 0) + 1;
    depthOf.set(el, d);
    if (el !== root && skipped(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.05) continue;
    const isSvg = el.tagName.toLowerCase() === 'svg';
    const bg = cs.backgroundColor;
    if (!isSvg && !(opaque(bg) && el !== root)) continue;
    const rect = cut(el.getBoundingClientRect(), clipOf(el));
    if (!rect) continue;
    blockOf.set(el, blocks.length);
    blocks.push({ el, rect, depth: d, color: isSvg ? null : bg, ink: cs.color, svg: isSvg, radius: cs.borderRadius });
  }
  const parentBlock = (el) => {
    for (let a = el.parentElement; a && a !== root.parentElement; a = a.parentElement) {
      if (blockOf.has(a)) return blockOf.get(a);
      if (a === root) break;
    }
    return -1;
  };

  // glyph size: about 3000 block pieces at most
  let area = 0;
  for (const b of blocks) if (!b.svg) area += b.rect.w * b.rect.h;
  const G = Math.max(8, Math.min(16, Math.sqrt(area / 3000)));

  const nodes = [];
  blocks.forEach((b, bi) => {
    const pb = parentBlock(b.el);
    if (b.svg) {
      nodes.push({ ...b.rect, kind: 'ink', fg: b.ink, parent: pb, depth: b.depth, gx: Math.round(b.rect.x / 8), gy: Math.round(b.rect.y / 8) });
      return;
    }
    // a tile (a board cell, a number tile) is cut 3×3 at most, so it reads as one square forming
    const tile = b.rect.w <= TILE_MAX && b.rect.h <= TILE_MAX;
    const cols = Math.max(1, Math.min(tile ? 3 : Infinity, Math.round(b.rect.w / G)));
    const rows = Math.max(1, Math.min(tile ? 3 : Infinity, Math.round(b.rect.h / G)));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x0 = b.rect.x + (b.rect.w * c) / cols, x1 = b.rect.x + (b.rect.w * (c + 1)) / cols;
        const y0 = b.rect.y + (b.rect.h * r) / rows, y1 = b.rect.y + (b.rect.h * (r + 1)) / rows;
        nodes.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, kind: 'block', block: bi, color: b.color, dark: luminance(b.color) < 0.45, parent: pb, depth: b.depth, gx: Math.round(x0 / G), gy: Math.round(y0 / G) });
      }
    }
  });

  // characters
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (t) => (t.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  const range = document.createRange();
  let count = 0;
  for (let t = walker.nextNode(); t && count < 5000; t = walker.nextNode()) {
    const host = t.parentElement;
    if (!host || host.closest('svg') || (host !== root && skipped(host))) continue;
    const hostRect = host.getBoundingClientRect();
    if (hostRect.bottom < V.t || hostRect.top > V.b || hostRect.right < V.l || hostRect.left > V.r) continue; // off screen
    const cs = getComputedStyle(host);
    if (cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) continue;
    const box = clipOf(t.parentElement === root ? root.firstElementChild || root : host);
    const hbox = { l: Math.max(box.l, hostRect.left - 1), t: Math.max(box.t, hostRect.top - 1), r: Math.min(box.r, hostRect.right + 1), b: Math.min(box.b, hostRect.bottom + 1) };
    if (cs.overflow === 'visible') Object.assign(hbox, box);
    const pb = blockOf.has(host) ? blockOf.get(host) : parentBlock(host);
    const depth = (depthOf.get(host) ?? 1) + 1;
    const v = t.nodeValue;
    for (let i = 0; i < v.length; i++) {
      if (v[i] === ' ' || v[i] === '\n' || v[i] === '\t') continue;
      range.setStart(t, i);
      range.setEnd(t, i + 1);
      const rc = cut(range.getBoundingClientRect(), hbox);
      if (!rc) continue;
      nodes.push({ ...rc, kind: 'char', fg: cs.color, parent: pb, depth, gx: Math.round(rc.x / 8), gy: Math.round(rc.y / 8) });
      count++;
    }
  }
  nodes.sort((p, q) => p.depth - q.depth);
  return { R, nodes, blocks, base, G };
}

// A 64-step loop through the four accents, for fronts and glints
const GRAD = new Array(64);
function buildGradient() {
  const rgb = PALETTE.map((h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16)));
  for (let i = 0; i < 64; i++) {
    const f = (i / 64) * 4, a = Math.floor(f), t = f - a;
    const p = rgb[a % 4], q = rgb[(a + 1) % 4];
    GRAD[i] = `rgb(${p.map((v, k) => Math.round(v + (q[k] - v) * t)).join(',')})`;
  }
}
buildGradient();

/** A colour of the accent loop for a phase `t` (any number; the loop repeats every 1). */
export const gradient = (t) => GRAD[((Math.floor(t * 64) % 64) + 64) % 64];

/**
 * Set the four accent colours of every glyph effect.
 * @param {string[]} colors four #rrggbb colours; anything else is ignored
 */
export function setPalette(colors) {
  if (colors.length !== 4 || !colors.every((c) => /^#[0-9a-f]{6}$/i.test(c))) return;
  colors.forEach((c, i) => { PALETTE[i] = c; });
  buildGradient();
}

const easeOutCubic = (t) => 1 - (1 - t) ** 3;

// ── seamless hand-offs ────────────────────────────────────────────────────────
// A page starts with its content held (html.ca-hold, set by the inline <head> script) and,
// after a page-to-page move, with the previous page's last swarm frame drawn on a boot canvas
// (window.__caBoot). The first assemble takes over that swarm and releases the hold in the same
// task as its own first frame, so no frame is ever painted without a cover.
const HOLD = 'ca-hold';
/** What a whole-page transition leaves alone: the header (same on every page) and floating UI. */
export const PAGE_SKIP = '.bar, .toast, .modal, .ascii-ambient, .critter, [data-critter]';

/** Show the held page content and drop the boot cover. Safe to call more than once. */
export function releaseHold() {
  document.documentElement.classList.remove(HOLD);
  const b = window.__caBoot;
  if (b) { window.__caBoot = null; try { b.stop(); } catch { /* already gone */ } }
}

const active = new Map(); // element → the compose running on it (a newer one takes it over)
const noop = { remove() {}, particles: () => [] };

/**
 * Compose `el` from glyph nodes that match its elements (mode 'assemble'), or break it back
 * into them (mode 'dissolve', the same timeline run backwards). One timeline, four phases that
 * overlap along a front travelling out from `origin`:
 *   swarm    glyphs drift in a flow field around the element, coloured by a moving gradient;
 *   converge each glyph flies to its own node (an exact cell piece or character box), with
 *            motion trails, behind a bright gradient wavefront;
 *   lock     the node takes its own colour and place (black squares go black, cells go white,
 *            letters show as dots in their ink), then an ordered-dither reveal shows the element;
 *   glint    a short pass of gradient dust settles over the finished view.
 * Each run differs: a new swarm seed, a lobed and jittered front, a random flow direction and
 * spin. `origin` is [fx, fy] (fractions of the element) or { x, y } (a viewport point, such as
 * the button that was pressed). `from` is a handle or particle list from the segment before:
 * With `gather` the swarm lives at the origin instead of around each node: an assemble radiates
 * out of that point, a dissolve is drawn into it. `from` is as above:
 * its glyphs become this run's first swarm frame, and a handle is removed after this run's first
 * frame, so two segments never leave a gap. Frame cost adapts: slow frames drop trails and glints.
 * Resolves with a handle { remove(), particles() }.
 */
export function compose(el, { mode = 'assemble', ms = 1500, origin = [0.5, 0.5], keep = false, gather = false, from, seed, skip } = {}) {
  const assembling = mode !== 'dissolve';
  // segments this run takes over: the given handle and whatever still runs on this element
  const prev = active.get(el);
  const takeover = [];
  if (from && typeof from.particles === 'function') takeover.push(from);
  if (prev && prev !== from) takeover.push(prev);
  let parts = Array.isArray(from) ? from : takeover.flatMap((h) => h.particles());
  const dropTaken = () => takeover.forEach((h) => h.remove());
  const boot = assembling && !from && window.__caBoot;
  if (boot && !parts?.length) {
    parts = boot.parts;
    if (boot.origin) origin = { x: boot.origin[0], y: boot.origin[1] };
  }
  const rect0 = el.getBoundingClientRect();
  if (reduced() || rect0.width < 4 || rect0.height < 4) {
    dropTaken();
    if (assembling) releaseHold();
    return Promise.resolve(noop);
  }
  if (skip === undefined && el === document.body) skip = PAGE_SKIP;
  const { R, nodes, blocks, base } = measure(el, skip);
  // the canvas reaches past the element so the swarm can fly in from outside it
  const reach = Math.min(200, Math.max(60, 0.3 * Math.max(Math.min(R.width, innerWidth), Math.min(R.height, innerHeight))));
  const vx0 = Math.max(0, R.left - reach), vy0 = Math.max(0, R.top - reach);
  const vx1 = Math.min(innerWidth, R.right + reach), vy1 = Math.min(innerHeight, R.bottom + reach);
  const { c, g } = overlay({ left: vx0, top: vy0, width: vx1 - vx0, height: vy1 - vy0 });
  const ox = R.left - vx0, oy = R.top - vy0; // element origin inside the canvas
  const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
  const ink = cssVar('--glyph') || '#8a8172';

  // this run's character: seed, origin jitter, front lobes, flow direction, spin, squash
  const rand = Math.random;
  const S = (seed ?? Math.floor(rand() * 4096)) * 97 + 7;
  const rnd = (i, salt) => cellRand(i, salt + S);
  let [fx, fy] = Array.isArray(origin) ? origin : [(origin.x - R.left) / (R.width || 1), (origin.y - R.top) / (R.height || 1)];
  fx = Math.max(-0.3, Math.min(1.3, fx + (rand() - 0.5) * 0.08));
  fy = Math.max(-0.3, Math.min(1.3, fy + (rand() - 0.5) * 0.08));
  const lobes = 2 + Math.floor(rand() * 4), lobePhase = rand() * Math.PI * 2, lobeAmp = 0.08 + rand() * 0.14;
  const spinDir = rand() < 0.5 ? 1 : -1, squash = 0.62 + rand() * 0.38;
  const flowA = rand() * Math.PI * 2, fdx = Math.cos(flowA), fdy = Math.sin(flowA);
  const flowAmp = 6 + rand() * 10, flowK = 0.02 + rand() * 0.025, flowV = (0.0015 + rand() * 0.0015) * (rand() < 0.5 ? 1 : -1);

  const N = nodes.length;
  const ofx = fx * R.width, ofy = fy * R.height;
  const maxD = Math.hypot(Math.max(fx, 1 - fx) * R.width, Math.max(fy, 1 - fy) * R.height) || 1;
  const keys = new Float32Array(N), ang = new Float32Array(N), rad = new Float32Array(N), hue = new Float32Array(N);
  const spin = new Int8Array(N), flowP = new Float32Array(N);
  let kMax = 0;
  nodes.forEach((n, i) => {
    const dx = n.x + n.w / 2 - ofx, dy = n.y + n.h / 2 - ofy;
    const th = Math.atan2(dy, dx);
    keys[i] = 0.6 * (Math.hypot(dx, dy) / maxD) * (1 + lobeAmp * Math.sin(lobes * th + lobePhase)) + 0.2 * rnd(i, 5) + 0.14 * bayer(n.gx, n.gy) + 0.03 * Math.min(n.depth, 6);
    if (keys[i] > kMax) kMax = keys[i];
    ang[i] = rnd(i, 41) * Math.PI * 2;
    rad[i] = reach * (0.25 + 0.75 * rnd(i, 42) ** 0.7);
    hue[i] = (th / (Math.PI * 2) + 1) % 1;
    spin[i] = rnd(i, 43) < 0.72 ? spinDir : -spinDir;
    flowP[i] = ((n.x + n.w / 2) * -fdy + (n.y + n.h / 2) * fdx) * flowK;
  });
  const band = 0.28;       // width of one node's lock + reveal, in timeline units
  const FLIGHT = 1.05;     // flight length, in bands
  const GLINT = 0.55;      // glint length, in bands
  const KMAX = 0.56;       // the front's spread
  const END_FADE = 0.84;   // where an assembly's overlay starts to fade out (fraction of its time)
  for (let i = 0; i < N; i++) keys[i] = (keys[i] / (kMax || 1)) * KMAX;
  const LEAD = band * FLIGHT + 0.05;                 // swarm time before the first arrival
  const END = KMAX + band * (1 + GLINT);
  const stage = new Float32Array(N);
  const blockStage = new Float32Array(blocks.length);
  const showAt = new Float32Array(N);
  for (let i = 0; i < N; i++) showAt[i] = rnd(i, 9);

  // hand-off: each glyph of the previous segment becomes one of this run's swarm glyphs (paired
  // by angle around the element, so each one keeps flying the way it was going), then eases from
  // where it was to its own swarm path. Glyphs left over fade out where they are.
  const HB = 280;                                     // ms to blend from the old swarm into this one
  const pair = new Int32Array(N).fill(-1);
  let extra = [];
  if (parts && parts.length && !assembling) extra = parts; // a dissolve starts whole: old glyphs just fade
  else if (parts && parts.length) {
    const cx = R.left + R.width / 2, cy = R.top + R.height / 2;
    const order = [];
    for (let i = 0; i < N; i++) if (showAt[i] < 0.12) order.push(i);
    for (let i = 0; i < N && order.length < parts.length; i++) if (showAt[i] >= 0.12) order.push(i);
    const take = order.slice(0, parts.length);
    const nAng = (i) => {
      const n = nodes[i];
      return Math.atan2(R.top + n.y + n.h / 2 + Math.sin(ang[i]) * rad[i] * squash - cy, R.left + n.x + n.w / 2 + Math.cos(ang[i]) * rad[i] - cx);
    };
    take.sort((p, q) => nAng(p) - nAng(q));
    const pIdx = parts.map((_, k) => k).sort((p, q) => Math.atan2(parts[p][1] - cy, parts[p][0] - cx) - Math.atan2(parts[q][1] - cy, parts[q][0] - cx));
    const used = take.length;
    // spread the pairs evenly when there are more glyphs than nodes
    for (let k = 0; k < used; k++) pair[take[k]] = pIdx[Math.floor((k * pIdx.length) / used)];
    if (pIdx.length > used) {
      const mark = new Uint8Array(parts.length);
      for (let k = 0; k < used; k++) mark[pIdx[Math.floor((k * pIdx.length) / used)]] = 1;
      extra = parts.filter((_, k) => !mark[k]);
    }
  }

  const fonts = new Map();
  const font = (px, bold) => {
    const k = Math.max(7, Math.min(30, Math.round(px))) * (bold ? -1 : 1);
    let f = fonts.get(k);
    if (!f) { f = `${bold ? '700 ' : ''}${Math.abs(k)}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`; fonts.set(k, f); }
    return f;
  };
  g.textAlign = 'center';
  g.textBaseline = 'middle';

  // with `gather`, a glyph's path starts at the origin, in a small orbit around it
  const gatherX = ox + ofx, gatherY = oy + ofy, spread = gather ? 0.3 : 1;
  const start = performance.now();
  let raf = 0, removed = false, finished = false, failsafe = 0, lite = false, lastNow = start, drawnAt = start, blendK = 1;
  let settle = null;
  // one swarm glyph, computed the same way for drawing and for the hand-off
  const G1 = { x: 0, y: 0, size: 0, ch: '', col: '', alpha: 0, front: false, a: 0 };
  const glyphAt = (i, s, now, swarmIn) => {
    const n = nodes[i];
    const tx = ox + n.x + n.w / 2, ty = oy + n.y + n.h / 2;
    const a = easeOutCubic(Math.min(1, Math.max(0, 1 + s / FLIGHT)));
    const p = pair[i];
    if (p < 0 && !(showAt[i] < 0.12 + 0.88 * Math.max(swarmIn, a))) return null;
    const swirl = ang[i] + now * 0.0011 * spin[i] * (1 - a) * 2.2;
    const r = rad[i] * (1 - a) * spread;
    const flow = Math.sin(flowP[i] + now * flowV) * flowAmp * (1 - a);
    let px = tx + Math.cos(swirl) * r + fdx * flow, py = ty + Math.sin(swirl) * r * squash + fdy * flow;
    if (gather) { px += (gatherX - tx) * (1 - a); py += (gatherY - ty) * (1 - a); }
    const front = s > -0.14;
    let size = Math.min(n.h, n.w * 1.5) * (front ? 1.35 : 0.8 + 0.25 * a);
    const lvl = front ? 5 : 2 + Math.floor(rnd(i, Math.floor(now / 60)) * 3);
    let col = front || rnd(i, 4) < 0.55 ? gradient(hue[i] + (1 - a) * 0.35 + now / 2600) : ink;
    let ch = RAMP[lvl], alpha = front ? 1 : 0.25 + 0.65 * a;
    if (p >= 0 && blendK < 1) {
      const P = parts[p], k = blendK;
      px = P[0] - vx0 + (px - (P[0] - vx0)) * k;
      py = P[1] - vy0 + (py - (P[1] - vy0)) * k;
      size = P[2] + (size - P[2]) * k;
      alpha = P[5] + (alpha - P[5]) * k;
      if (k < 0.55) { ch = P[3]; col = P[4]; }
    }
    G1.x = px; G1.y = py; G1.size = size; G1.ch = ch; G1.col = col; G1.alpha = alpha; G1.front = front; G1.a = a;
    return G1;
  };
  const timeline = (now) => {
    const t = Math.min(1, Math.max(0, (now - start) / ms));
    // crisp easing: an assembly starts fast and settles; a dissolve gathers, then goes
    const te = assembling ? 1 - (1 - t) ** 1.35 : t ** 1.25;
    const tt = assembling ? te : 1 - te;
    return { t, e: tt * (END + LEAD) - LEAD, swarmIn: Math.min(1, Math.max(0, (tt * (END + LEAD)) / LEAD)) };
  };

  const draw = (now) => {
    if (now - lastNow > 28 && now - start > 120) lite = true; // slow device: simplify
    lastNow = now;
    drawnAt = now;
    const { t, e, swarmIn } = timeline(now);
    const kb = Math.min(1, Math.max(0, (now - start) / HB));
    blendK = parts && parts.length ? (kb < 0.5 ? 2 * kb * kb : 1 - (-2 * kb + 2) ** 2 / 2) : 1;
    g.clearRect(0, 0, c.width, c.height);
    // a soft landing: over the last sixth of an assembly the whole overlay fades on a Gaussian
    // curve, so the finished view is already showing through when the overlay goes
    if (assembling) c.style.opacity = t > END_FADE ? Math.exp(-((((t - END_FADE) / (1 - END_FADE)) * 1.8) ** 2)) : 1;

    blockStage.fill(-9);
    for (let i = 0; i < N; i++) {
      const s = (e - keys[i]) / band;
      stage[i] = s;
      const n = nodes[i];
      if (n.kind === 'block' && blockStage[n.block] < s) blockStage[n.block] = s;
    }

    // pass 1: covers and compositions, clipped to the element (and its rounded corners)
    g.save();
    g.beginPath();
    if (g.roundRect && radius) g.roundRect(ox, oy, R.width, R.height, radius);
    else g.rect(ox, oy, R.width, R.height);
    g.clip();
    let curFont = '';
    for (let i = 0; i < N; i++) {
      const s = stage[i];
      if (s >= 1) continue;
      const n = nodes[i];
      const under = n.parent >= 0 && blockStage[n.parent] >= 0 ? blocks[n.parent].color : base;
      const x = ox + n.x, y = oy + n.y;
      if (s < 0) {
        g.globalAlpha = 1;
        g.fillStyle = under || base;
        g.fillRect(x - 0.5, y - 0.5, n.w + 1, n.h + 1);
        continue;
      }
      let alpha = 1;
      if (s >= 0.5) {
        const u = (s - 0.5) * 2;
        if (bayer(n.gx + i, n.gy) < u) continue;
        alpha = Math.exp(-((u * 1.5) ** 2)); // a Gaussian tail instead of a cut
      }
      const cx = x + n.w / 2, cy = y + n.h / 2;
      const f = font(Math.min(n.h, n.w * 1.5) * 0.9);
      if (f !== curFont) { g.font = f; curFont = f; }
      g.globalAlpha = alpha;
      if (n.kind === 'block') {
        g.fillStyle = n.color;
        g.fillRect(x - 0.5, y - 0.5, n.w + 1, n.h + 1);
        g.globalAlpha = alpha * 0.35;
        g.fillStyle = n.dark ? '#ffffff' : ink;
        g.fillText(RAMP[Math.max(1, 5 - Math.floor(s * 10))], cx, cy);
      } else {
        g.fillStyle = under || base;
        g.fillRect(x - 0.5, y - 0.5, n.w + 1, n.h + 1);
        g.globalAlpha = alpha * 0.9;
        g.fillStyle = s < 0.2 ? gradient(hue[i] + now / 2400) : n.fg;
        g.fillText(s < 0.25 ? '∘' : '·', cx, cy);
      }
    }
    g.restore();

    // pass 2: flying glyphs, the wavefront and the glints (not clipped: the swarm goes outside)
    for (let i = 0; i < N; i++) {
      const s = stage[i];
      const n = nodes[i];
      if (s < 0) {
        const q = glyphAt(i, s, now, swarmIn);
        if (!q) continue;
        const a = q.a;
        if (!lite && blendK >= 1 && a > 0.02 && a < 0.97 && (i & 1) === 0) {
          // motion trail: two ghosts back along the path
          const tx = ox + n.x + n.w / 2, ty = oy + n.y + n.h / 2;
          for (const [back, ga] of [[0.12, 0.28], [0.24, 0.12]]) {
            const b = Math.max(0, a - back);
            const sw = ang[i] + now * 0.0011 * spin[i] * (1 - b) * 2.2;
            g.globalAlpha = ga * (0.4 + a);
            g.fillStyle = q.col;
            g.font = font(q.size * 0.85);
            const pull = gather ? 1 - b : 0;
            g.fillText(RAMP[q.front ? 3 : 1], tx + (gatherX - tx) * pull + Math.cos(sw) * rad[i] * (1 - b) * spread, ty + (gatherY - ty) * pull + Math.sin(sw) * rad[i] * (1 - b) * squash * spread);
          }
        }
        g.globalAlpha = q.alpha;
        g.fillStyle = q.col;
        g.font = font(q.size, q.front);
        g.fillText(q.ch, q.x, q.y);
      } else if (!lite && s >= 1 && s < 1 + GLINT && rnd(i, 44) < 0.3) {
        const u = (s - 1) / GLINT;
        g.globalAlpha = 0.5 * (1 - u);
        g.fillStyle = gradient(hue[i] + now / 1800);
        g.font = font(Math.min(n.h, n.w * 1.5) * 0.7);
        g.fillText(u < 0.4 ? '∘' : '·', ox + n.x + n.w / 2, oy + n.y + n.h / 2 - u * 6);
      }
    }
    // the previous segment's leftover glyphs fade where they are
    if (extra.length && blendK < 1) {
      for (const P of extra) {
        g.globalAlpha = P[5] * (1 - blendK);
        g.fillStyle = P[4];
        g.font = font(P[2]);
        g.fillText(P[3], P[0] - vx0, P[1] - vy0);
      }
    }
    g.globalAlpha = 1;
    return t;
  };

  /** The swarm glyphs of the last frame, in viewport coordinates: [x, y, size, glyph, colour, alpha]. */
  const particles = () => {
    if (removed && !keep) return [];
    const out = [];
    const { swarmIn } = timeline(drawnAt);
    for (let i = 0; i < N; i++) {
      const s = stage[i];
      if (s >= 0) continue;
      const q = glyphAt(i, s, drawnAt, swarmIn);
      if (q) out.push([q.x + vx0, q.y + vy0, q.size, q.ch, q.col, q.alpha]);
    }
    return out;
  };
  const remove = () => {
    if (removed) return;
    removed = true;
    cancelAnimationFrame(raf);
    clearTimeout(failsafe);
    c.remove();
    if (active.get(el) === handle) active.delete(el);
    settle?.();
  };
  const handle = { remove, particles };
  active.set(el, handle);

  return new Promise((resolve) => {
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(failsafe);
      cancelAnimationFrame(raf);
      if (!assembling && keep) {
        if (drawnAt < start + ms) draw(start + ms); // frames stalled: still end on the full cover
        resolve(handle);
        return;
      }
      remove();
      resolve({ remove() {}, particles: () => [] });
    };
    settle = () => { if (!finished) { finished = true; resolve(noop); } };
    failsafe = setTimeout(finish, ms + 500);
    const frame = (now) => {
      if (removed || finished) return;
      if (draw(now) < 1) raf = requestAnimationFrame(frame);
      else finish();
    };
    draw(start); // the first frame now, so the element never shows uncovered
    // ...and only then drop the segment before and the page hold, in this same task
    dropTaken();
    if (assembling) releaseHold();
    raf = requestAnimationFrame(frame);
  });
}

/** Show `el` by composing it from glyph nodes that match its elements. */
export function assemble(el, opts = {}) {
  return compose(el, { ...opts, mode: 'assemble' });
}

/** Break `el` into glyph nodes; the glyphs stay until remove() when keep is set. */
export function dissolve(el, opts = {}) {
  return compose(el, { ...opts, mode: 'dissolve' });
}

/**
 * Celebration: a lit band travels across the given cells (one node per cell, centred on it),
 * each cell flashing a glyph in an accent colour with a dithered edge.
 */
export function sweep(cellsEls, { ms = 1100, origin = [0, 0] } = {}) {
  if (reduced() || !cellsEls.length) return Promise.resolve();
  const parent = cellsEls[0].parentElement;
  const R = parent.getBoundingClientRect();
  const { c, g } = overlay(R);
  const nodes = cellsEls.map((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left - R.left, y: r.top - R.top, w: r.width, h: r.height };
  });
  const keys = nodes.map((n, i) => 0.8 * ((n.x / R.width - origin[0]) ** 2 + (n.y / R.height - origin[1]) ** 2) ** 0.5 / 1.42 + 0.2 * cellRand(i, 17));
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const start = performance.now();
  return new Promise((resolve) => {
    let done = false;
    const end = () => { if (!done) { done = true; c.remove(); resolve(); } };
    setTimeout(end, ms + 400);
    const frame = (now) => {
      if (done) return;
      const t = Math.min(1, (now - start) / ms);
      const p = t * 1.4 - 0.2;
      g.clearRect(0, 0, R.width, R.height);
      nodes.forEach((n, i) => {
        const dlt = (p - keys[i]) / 0.22;
        if (dlt < -1 || dlt > 1) return;
        const a = 1 - Math.abs(dlt);
        if (bayer(i, i >> 2) > a + 0.2) return;
        const col = PALETTE[(((n.x / n.w) * 0.7 + (n.y / n.h) * 0.5) | 0) % 4];
        g.globalAlpha = a * 0.35;
        g.fillStyle = col;
        g.fillRect(n.x, n.y, n.w, n.h);
        g.globalAlpha = a;
        g.font = `700 ${Math.round(n.h * 0.6)}px ui-monospace, "SF Mono", Menlo, monospace`;
        g.fillText(RAMP[Math.max(1, Math.round(a * 5))], n.x + n.w / 2, n.y + n.h / 2);
      });
      g.globalAlpha = 1;
      if (t < 1) requestAnimationFrame(frame);
      else end();
    };
    requestAnimationFrame(frame);
  });
}

/** A glyph burst: particles walk down the vocabulary (◆ → ┼ → ╌ → ∘ → ·) as they fade. */
export function burst(x, y, { count = 90, spread = 1, ms = 1700 } = {}) {
  if (reduced()) return Promise.resolve();
  const W = innerWidth, H = innerHeight;
  const { c, g } = overlay({ left: 0, top: 0, width: W, height: H }, 90);
  const parts = [];
  for (let i = 0; i < count; i++) {
    const a = cellRand(i, 11) * Math.PI * 2;
    const v = (2.2 + cellRand(i, 12) * 5.5) * spread;
    parts.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 3.2 * spread,
      size: 12 + Math.round(cellRand(i, 13) * 12),
      color: PALETTE[i % 4],
      life: 0.65 + cellRand(i, 14) * 0.35,
      spin: cellRand(i, 15) < 0.5,
    });
  }
  const start = performance.now();
  return new Promise((resolve) => {
    let done = false;
    const end = () => { if (!done) { done = true; c.remove(); resolve(); } };
    setTimeout(end, ms + 400);
    let last = start;
    const frame = (now) => {
      const t = (now - start) / ms;
      const dt = Math.min(2.5, (now - last) / 16.7);
      last = now;
      g.clearRect(0, 0, W, H);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (const pt of parts) {
        const age = t / pt.life;
        if (age >= 1) continue;
        pt.vy += 0.16 * dt;
        pt.vx *= 0.985;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        const lvl = Math.max(1, 5 - Math.floor(age * 5));
        g.globalAlpha = Math.min(1, (1 - age) * 1.6);
        g.fillStyle = pt.color;
        g.font = `700 ${pt.size}px ui-monospace, "SF Mono", Menlo, monospace`;
        g.fillText(pt.spin && lvl === 4 ? '╳' : RAMP[lvl], pt.x, pt.y);
      }
      g.globalAlpha = 1;
      if (done) return;
      if (t < 1) requestAnimationFrame(frame);
      else end();
    };
    requestAnimationFrame(frame);
  });
}

/** A letter decodes: a few glyphs from the vocabulary, then the letter. */
export function decode(el, finalText, steps = 3, stepMs = 26) {
  clearTimeout(el._decode);
  if (reduced() || !finalText) { el.textContent = finalText; return; }
  let n = 0;
  const tick = () => {
    if (n >= steps) { el.textContent = finalText; return; }
    el.textContent = RAMP[5 - n] || '·';
    n++;
    el._decode = setTimeout(tick, stepMs);
  };
  tick();
}
