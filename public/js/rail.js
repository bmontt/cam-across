// Fluid-notch scroll rail: one thin vertical line with a bezel-like bump that follows the list.
// The notch is a spring-driven scroll thumb when the list overflows. When it does not, a main notch
// rests beside the active clue and a smaller sub-notch beside the crossing clue. Both take their
// colours from the day's palette (--a1 … --a4) and leave a short trail whose style follows the
// palette. Drawn on one canvas, only while something moves.

/** Spring constants, one pair per moving part. Each pair is the stiffness and damping of `stepSpring`. */
export const SPRINGS = Object.freeze({
  main: { stiffness: 560, damping: 30 },   // ~7 % overshoot, 90 % of the way in ~105 ms, within 2 % by ~250 ms
  sub: { stiffness: 400, damping: 27 },    // softer and laggier: ~5 % overshoot, 90 % in ~130 ms
  amp: { stiffness: 520, damping: 40 },    // grow and flatten, no visible overshoot
  pop: { stiffness: 900, damping: 24 },    // the small bulge pop on landing
});

/** Notch geometry in px: total height and bulge of each peak, and the ceiling of a merged bulge. */
export const SHAPES = Object.freeze({
  main: { height: 36, bulge: 6 },
  sub: { height: 18, bulge: 3 },
  cap: 8,
});

const STEP = 1 / 120;                             // fixed integration step, seconds
const MAX_FRAME = 0.05;                           // clamp after a hidden tab
const LINE_W = 1.25;
const LINE_INSET = 2;                             // line ends this far from the host edges
const FADE_MS = 110;                              // colour crossfade between bands
const STRETCH_V = 3200;                           // px/s of notch speed that stretches it by 100 %
const STRETCH_MAX = 0.45;
const POP_KICK = 7;                               // pop spring velocity at a full-speed landing
const POP_REF_V = 900;                            // px/s that counts as a full-speed landing
const POP_MIN_V = 250;                            // slower crossings are overshoot wobble, not landings
const RIPPLE_TAU = 0.16;                          // ripple energy decay, seconds
const RIPPLE_AMP = 1;                             // px
const RIPPLE_WAVELENGTH = 38;                     // px
const RIPPLE_SPEED = 170;                         // px/s
const RIPPLE_REACH = 130;                         // px either side of the notch
const IDLE_LINE_ALPHA = 0.55;
const FILL_ALPHA = { main: 0.26, sub: 0.2 };
const HIGHLIGHT_ALPHA = { main: 0.5, sub: 0.42 };
const SNAP_AMP = 0.02;                            // a notch this flat jumps to its new row, then grows
const TRAIL_LIFE = 0.4;                           // seconds a trail mark lives
const TRAIL_MIN_V = 120;                          // px/s below which a notch leaves no trail
const TRAIL_MAX = 160;
const TRAIL_GAP = { glyphs: 16, comet: 3, echo: 24 };   // px of travel between trail marks
const COMET_W = 3;                              // extra line width at the comet head, px
const COMET_ALPHA = 0.5;
const COMET_LEN = 80;                             // px behind the notch where the comet tail ends
const ECHO_COUNT = 3;
const ECHO_HALF = 9;                              // half height of a fresh echo bump, px
const ECHO_BULGE = 2.6;
const ECHO_ALPHA = 0.34;
const GLYPH_ALPHA = 0.6;
const GLYPH_RISE = 14;                            // px/s a glyph mark drifts back along the trail
const GLYPHS = [['·', 7], ['∘', 6], ['◆', 5]];
const REST_EPS = { x: 0.02, v: 0.5, e: 0.01, a: 0.002, pop: 0.004, popV: 0.05 };

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Pure physics: advance a damped spring by one fixed step (semi-implicit Euler).
 * @param {{ x: number, v: number }} state  position and velocity; mutated
 * @param {number} target  rest position
 * @param {number} dt  step in seconds
 * @param {{ stiffness: number, damping: number }} params
 * @returns {{ x: number, v: number }} the same state object
 */
export function stepSpring(state, target, dt, { stiffness, damping }) {
  state.v += (-stiffness * (state.x - target) - damping * state.v) * dt;
  state.x += state.v * dt;
  return state;
}

/**
 * Pure: the colour band (0 … n-1) for a track position 0…1.
 * @param {number} pos  position along the track, clamped to 0…1
 * @param {number} n  number of equal bands
 * @returns {number}
 */
export function bandAt(pos, n) {
  return Math.min(n - 1, Math.max(0, Math.floor(pos * n)));
}

/**
 * Pure: the sideways bulge of one notch at a distance from its centre. A raised cosine, so the
 * peak and both feet are flat. The half heights may differ above and below the centre (squash).
 * @param {number} d  signed distance from the notch centre, px (negative is above)
 * @param {number} up  half height above the centre, px
 * @param {number} down  half height below the centre, px
 * @param {number} bulge  height of the peak, px
 * @returns {number} 0 … bulge
 */
export function bumpProfile(d, up, down, bulge) {
  const half = d < 0 ? up : down;
  if (!(half > 0) || Math.abs(d) >= half) return 0;
  return bulge * 0.5 * (1 + Math.cos((Math.PI * d) / half));
}

/**
 * Pure: a soft ceiling. The value passes unchanged up to `knee`, then bends toward `cap` with a
 * matching slope, so there is no kink where it starts and it never reaches `cap`.
 * @param {number} s  the value
 * @param {number} knee  where the bend starts
 * @param {number} cap  the ceiling
 * @returns {number}
 */
export function softCap(s, knee, cap) {
  if (s <= knee) return s;
  const room = cap - knee;
  return knee + room * Math.tanh((s - knee) / room);
}

/**
 * Pure: two bulges side by side as one smooth bulge. Their sum, softly capped at `SHAPES.cap`
 * above the main notch's own height.
 * @param {number} main  the main notch's bulge at this point
 * @param {number} sub  the sub-notch's bulge at this point
 * @returns {number}
 */
export function mergeProfile(main, sub) {
  return softCap(main + sub, SHAPES.main.bulge, SHAPES.cap);
}

/**
 * Pure: the trail style for a palette id. Mood palettes (`mood-…`) draw a comet, everyday
 * palettes (`day-…`) draw echoes, a missing id draws echoes, any other id is a holiday and
 * draws a sprinkle of glyphs.
 * @param {string | undefined} id
 * @returns {'glyphs' | 'comet' | 'echo'}
 */
export function trailStyle(id) {
  if (!id || id.startsWith('day-')) return 'echo';
  return id.startsWith('mood-') ? 'comet' : 'glyphs';
}

const parseColor = (c) => {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim());
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((d) => d + d).join('') : hex[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  const rgb = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(c.trim());
  return rgb ? [+rgb[1], +rgb[2], +rgb[3]] : null;
};

const mix = (a, b, t) => {
  const pa = parseColor(a);
  const pb = parseColor(b);
  if (!pa || !pb) return t < 1 ? a : b;
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(',')})`;
};

const withAlpha = (c, a) => {
  const p = parseColor(c);
  return p ? `rgba(${p.join(',')},${a})` : c;
};

/**
 * Attach a fluid-notch scroll rail to a list.
 * @param {HTMLElement} list  the scrolling element
 * @param {HTMLElement} host  an empty element beside it, as tall as the list; the rail draws inside it
 * @param {{
 *   colors?: () => (string[] | null),
 *   active?: () => (HTMLElement|null),
 *   cross?: () => (HTMLElement|null),
 *   rows?: () => HTMLElement[],
 *   onPick?: (row: HTMLElement) => void,
 *   trail?: () => ('glyphs' | 'comet' | 'echo' | 'none'),
 * }} [opts]  `colors` overrides the palette read from --a1 … --a4; `active` is the row beside the
 *   main notch and `cross` the row beside the sub-notch (none: it flattens); `trail` overrides the
 *   style chosen from the palette id
 * @returns {{ refresh(): void, destroy(): void }}  refresh re-measures after the list's content, size or active row changed
 */
export function createRail(list, host, opts = {}) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  host.setAttribute('aria-hidden', 'true');
  host.append(canvas);

  const notch = { x: 0, v: 0 };
  const sub = { x: 0, v: 0 };
  const amp = { x: 0, v: 0 };
  const subAmp = { x: 0, v: 0 };
  const pop = { x: 0, v: 0 };
  const hues = { main: { idx: -1, from: '', to: '', fade: 1 }, sub: { idx: -1, from: '', to: '', fade: 1 } };
  const trail = [];
  let ampTarget = 0;
  let subAmpTarget = 0;
  let target = 0;
  let subTarget = 0;
  let w = 0;
  let h = 0;
  let dpr = 1;
  let dir = -1;              // which way the bump leans: toward the list
  let overflow = false;
  let dragging = false;
  let dragTarget = null;     // notch target while dragging in idle mode
  let lastPick = null;
  let energy = 0;
  let clock = 0;
  let raf = 0;
  let last = 0;
  let acc = 0;
  let lastEmit = 0;
  let prevX = 0;             // notch position and clock at the previous emitTrail
  let prevClock = 0;
  let seed = 7;
  let lineColor = '#999';
  let monoFont = 'monospace';
  let pal = [lineColor];
  let primed = false;

  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const half = () => Math.min(SHAPES.main.height / 2, Math.max(4, h / 2 - LINE_INSET));
  const subHalf = () => half() * (SHAPES.sub.height / SHAPES.main.height);
  const span = () => Math.max(1, h - 2 * half());

  function readTheme() {
    const cs = getComputedStyle(host);
    lineColor = cs.getPropertyValue('--rail-line').trim() || cs.getPropertyValue('--glyph').trim() || '#999';
    monoFont = cs.getPropertyValue('--mono').trim() || 'monospace';
    const custom = opts.colors?.();
    const read = custom?.length ? custom : [1, 2, 3, 4].map((i) => cs.getPropertyValue(`--a${i}`).trim()).filter(Boolean);
    pal = read.length ? read : [lineColor];
  }

  const trailKind = () => {
    const k = opts.trail?.() ?? trailStyle(document.documentElement.dataset.palette);
    return k in TRAIL_GAP ? k : 'none';
  };

  const rowCenter = (el) => {
    const hr = host.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    return er.top + er.height / 2 - hr.top;
  };

  function computeTarget() {
    const pad = half();
    if (overflow) {
      const max = list.scrollHeight - list.clientHeight;
      return pad + clamp(list.scrollTop / max, 0, 1) * span();
    }
    if (dragging && dragTarget != null) return dragTarget;
    const el = opts.active?.();
    return el ? clamp(rowCenter(el), pad, h - pad) : null;
  }

  function computeSubTarget() {
    if (overflow) return null;
    const el = opts.cross?.();
    return el ? clamp(rowCenter(el), subHalf(), h - subHalf()) : null;
  }

  function retarget() {
    const t = computeTarget();
    const s = computeSubTarget();
    ampTarget = t == null ? 0 : 1;
    subAmpTarget = s == null ? 0 : 1;
    if (t != null) {
      if (amp.x < SNAP_AMP) { notch.x = t; notch.v = 0; }
      target = t;
    }
    if (s != null) {
      if (subAmp.x < SNAP_AMP) { sub.x = s; sub.v = 0; }
      subTarget = s;
    }
    if (!primed) {
      primed = true;
      notch.x = target;
      sub.x = subTarget;
      amp.x = ampTarget;
      subAmp.x = subAmpTarget;
    }
    kick();
  }

  function measure() {
    w = host.clientWidth;
    h = host.clientHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    overflow = list.scrollHeight - list.clientHeight > 1;
    host.classList.toggle('is-idle', !overflow);
    const lr = list.getBoundingClientRect();
    const hr = host.getBoundingClientRect();
    dir = lr.left + lr.width / 2 < hr.left + hr.width / 2 ? -1 : 1;
    readTheme();
    retarget();
  }

  function setHue(t, i, instant) {
    const c = pal[i];
    if (t.idx < 0 || instant) {
      t.idx = i;
      t.from = c;
      t.fade = 1;
    } else if (i !== t.idx) {
      t.from = mix(t.from, t.to, t.fade);
      t.idx = i;
      t.fade = 0;
    }
    t.to = c;
  }

  const hueNow = (t) => (t.fade >= 1 ? t.to : mix(t.from, t.to, t.fade));

  // Flat colour per band: the main notch walks the palette down the track, the sub-notch stays two
  // accents further on, and never shares the main notch's accent.
  function trackColors(instant) {
    const n = pal.length;
    const iMain = bandAt((notch.x - half()) / span(), n);
    let iSub = (bandAt((sub.x - subHalf()) / span(), n) + 2) % n;
    if (n > 1 && iSub === iMain) iSub = (iSub + 1) % n;
    setHue(hues.main, iMain, instant);
    setHue(hues.sub, iSub, instant);
  }

  // Marks are placed every `gap` px of travel; each is born at the moment the notch passed it, so a
  // fast frame still gives a smooth fade along the trail.
  function emitTrail() {
    const kind = trailKind();
    if (kind === 'none') { trail.length = 0; return; }
    const gap = TRAIL_GAP[kind];
    if (Math.abs(notch.v) < TRAIL_MIN_V) lastEmit = notch.x;
    const dx = notch.x - prevX;
    while (dx !== 0 && Math.abs(notch.x - lastEmit) >= gap) {
      lastEmit += Math.sign(notch.x - lastEmit) * gap;
      const f = clamp((lastEmit - prevX) / dx, 0, 1);
      trail.push({ y: lastEmit, born: prevClock + f * (clock - prevClock), a: rand(), b: rand(), up: dx < 0, color: hueNow(hues.main) });
    }
    while (trail.length > TRAIL_MAX) trail.shift();
    prevX = notch.x;
    prevClock = clock;
  }

  const lifeOf = (p) => Math.max(0, 1 - (clock - p.born) / TRAIL_LIFE);

  // Squash and stretch along the direction of travel: the tail half grows, the head half shortens.
  function shapeOf(state, halfH, bulge, grow, pump, stretch) {
    const k = Math.min(STRETCH_MAX, Math.abs(state.v) / STRETCH_V) * stretch;
    const tail = halfH * (1 + k);
    const lead = halfH * (1 - 0.25 * k);
    const down = state.v > 0;
    return {
      y: state.x,
      up: down ? tail : lead,
      down: down ? lead : tail,
      bulge: Math.max(0, bulge * clamp(grow, 0, 1.15) * (1 + pump)) / (1 + 0.6 * k),
    };
  }

  function drawTrail(base, lineX) {
    const kind = trailKind();
    if (kind === 'none' || !trail.length) return;
    ctx.save();
    if (kind === 'comet') {
      ctx.lineCap = 'butt';
      const pts = [...trail, { y: notch.x, born: clock, color: hueNow(hues.main) }];
      for (let i = 0; i < pts.length - 1; i++) {
        const p = pts[i];
        const q = pts[i + 1];
        if (Math.abs(p.y - q.y) > 24) continue;
        const y = (p.y + q.y) / 2;
        const taper = Math.max(0, 1 - Math.abs(y - notch.x) / COMET_LEN) ** 2;
        const life = ((lifeOf(p) + lifeOf(q)) / 2) * taper;
        if (life <= 0) continue;
        ctx.strokeStyle = withAlpha(p.color, COMET_ALPHA * life);
        ctx.lineWidth = LINE_W + COMET_W * life;
        ctx.beginPath();
        ctx.moveTo(base + lineX(p.y), p.y);
        ctx.lineTo(base + lineX(y), y);
        ctx.lineTo(base + lineX(q.y), q.y);
        ctx.stroke();
      }
    } else if (kind === 'echo') {
      ctx.lineCap = 'round';
      ctx.lineWidth = LINE_W + 0.2;
      for (const p of trail.slice(-ECHO_COUNT)) {
        const life = lifeOf(p);
        if (life <= 0) continue;
        const hh = ECHO_HALF * (0.45 + 0.55 * life);
        const bulge = ECHO_BULGE * life;
        ctx.strokeStyle = withAlpha(p.color, ECHO_ALPHA * life);
        ctx.beginPath();
        for (let y = p.y - hh; y <= p.y + hh + 0.01; y += 0.5) {
          const x = base + dir * bumpProfile(y - p.y, hh, hh, bulge);
          y === p.y - hh ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    } else {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const p of trail) {
        const life = lifeOf(p);
        if (life <= 0) continue;
        const [glyph, size] = GLYPHS[p.a < 0.5 ? 0 : p.a < 0.8 ? 1 : 2];
        const y = p.y + (p.up ? 1 : -1) * GLYPH_RISE * (clock - p.born);
        ctx.font = `${size}px ${monoFont}`;
        ctx.fillStyle = withAlpha(pal[Math.floor(p.b * pal.length) % pal.length], GLYPH_ALPHA * life * life);
        ctx.fillText(glyph, base + (p.b * 2 - 1) * 3.5, y);
      }
    }
    ctx.restore();
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (h < 8) return;
    const reduced = reducedMotion();
    const base = Math.round(dir < 0 ? w - 7 : 7) + 0.5;
    const y0 = LINE_INSET;
    const y1 = h - LINE_INSET;
    const m = shapeOf(notch, half(), SHAPES.main.bulge, amp.x, reduced ? 0 : pop.x, 1);
    const s = shapeOf(sub, subHalf(), SHAPES.sub.bulge, subAmp.x, 0, 0.6);
    const ripple = reduced ? 0 : RIPPLE_AMP * energy;
    const k = (2 * Math.PI) / RIPPLE_WAVELENGTH;
    const own = (sh, y) => bumpProfile(y - sh.y, sh.up, sh.down, sh.bulge);
    const lineX = (y) => {
      let x = dir * mergeProfile(own(m, y), own(s, y));
      const d = Math.abs(y - m.y);
      if (ripple > 0.001 && d < RIPPLE_REACH) x += ripple * Math.exp(-d / 60) * Math.sin(k * d - k * RIPPLE_SPEED * clock);
      return x;
    };
    const trace = (a, b) => {
      for (let y = a; y <= b + 0.01; y += 0.5) {
        const x = base + lineX(y);
        y === a ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
    };

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = LINE_W;
    ctx.strokeStyle = lineColor;
    ctx.globalAlpha = overflow ? 0.7 : IDLE_LINE_ALPHA;
    ctx.beginPath();
    trace(y0, y1);
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (!reduced) drawTrail(base, lineX);

    const lobe = (sh, grow, color, fillA, lineA, width) => {
      if (grow < 0.01) return;
      const a = Math.max(y0, sh.y - sh.up);
      const b = Math.min(y1, sh.y + sh.down);
      if (b - a < 1) return;
      const g = clamp(grow, 0, 1);
      ctx.beginPath();
      ctx.moveTo(base, a);
      for (let y = a; y <= b + 0.01; y += 0.5) ctx.lineTo(base + dir * own(sh, y), y);
      ctx.lineTo(base, b);
      ctx.closePath();
      ctx.fillStyle = withAlpha(color, fillA * g);
      ctx.fill();

      const grad = ctx.createLinearGradient(0, sh.y - sh.up, 0, sh.y + sh.down);
      for (let i = 0; i <= 16; i++) {
        const y = sh.y - sh.up + ((sh.up + sh.down) * i) / 16;
        const d = y - sh.y;
        const hh = d < 0 ? sh.up : sh.down;
        grad.addColorStop(i / 16, withAlpha(color, lineA * 0.5 * (1 + Math.cos((Math.PI * d) / hh)) * g));
      }
      ctx.strokeStyle = grad;
      ctx.lineWidth = width;
      ctx.beginPath();
      trace(a, b);
      ctx.stroke();
    };
    lobe(s, subAmp.x, hueNow(hues.sub), FILL_ALPHA.sub, HIGHLIGHT_ALPHA.sub, LINE_W + 0.3);
    lobe(m, amp.x, hueNow(hues.main), FILL_ALPHA.main, HIGHLIGHT_ALPHA.main, LINE_W + 0.6);
  }

  function atRest() {
    const still = (s, t) => Math.abs(s.x - t) < REST_EPS.x && Math.abs(s.v) < REST_EPS.v;
    const grown = (s, t) => Math.abs(s.x - t) < REST_EPS.a && Math.abs(s.v) < REST_EPS.v;
    return still(notch, target) && still(sub, subTarget) && grown(amp, ampTarget) && grown(subAmp, subAmpTarget)
      && Math.abs(pop.x) < REST_EPS.pop && Math.abs(pop.v) < REST_EPS.popV
      && energy < REST_EPS.e && hues.main.fade >= 1 && hues.sub.fade >= 1 && !trail.length;
  }

  function settle() {
    notch.x = target;
    sub.x = subTarget;
    amp.x = ampTarget;
    subAmp.x = subAmpTarget;
    for (const s of [notch, sub, amp, subAmp, pop]) s.v = 0;
    pop.x = 0;
    energy = 0;
    hues.main.fade = 1;
    hues.sub.fade = 1;
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      clock += STEP;
      const side = Math.sign(notch.x - target);
      stepSpring(notch, target, STEP, SPRINGS.main);
      stepSpring(sub, subTarget, STEP, SPRINGS.sub);
      stepSpring(amp, ampTarget, STEP, SPRINGS.amp);
      stepSpring(subAmp, subAmpTarget, STEP, SPRINGS.amp);
      if (side && side !== Math.sign(notch.x - target) && Math.abs(notch.v) > POP_MIN_V) {
        pop.v = Math.min(POP_KICK, pop.v + POP_KICK * Math.min(1, Math.abs(notch.v) / POP_REF_V));
      }
      stepSpring(pop, 0, STEP, SPRINGS.pop);
      energy = Math.max(energy * Math.exp(-STEP / RIPPLE_TAU), Math.min(1, Math.abs(notch.v) / 2400));
      for (const t of [hues.main, hues.sub]) t.fade = Math.min(1, t.fade + (STEP * 1000) / FADE_MS);
    }
    while (trail.length && clock - trail[0].born > TRAIL_LIFE) trail.shift();
    emitTrail();
    trackColors(false);
    if (atRest()) {
      settle();
      draw();
      return;
    }
    draw();
    raf = requestAnimationFrame(frame);
  }

  function kick() {
    if (reducedMotion()) {
      settle();
      trail.length = 0;
      trackColors(true);
      draw();
      return;
    }
    if (raf) return;
    readTheme();
    last = performance.now();
    acc = 0;
    lastEmit = notch.x;
    prevX = notch.x;
    prevClock = clock;
    raf = requestAnimationFrame(frame);
  }

  const pointerY = (e) => e.clientY - host.getBoundingClientRect().top;

  function nearestRow(y) {
    const rows = opts.rows?.() ?? [];
    let best = null;
    let bestD = Infinity;
    for (const row of rows) {
      const c = rowCenter(row);
      const d = Math.abs(c - y);
      if (d < bestD) { bestD = d; best = { row, c }; }
    }
    return best;
  }

  function dragTo(y, smooth) {
    if (overflow) {
      const frac = clamp((y - half()) / span(), 0, 1);
      list.scrollTo({ top: frac * (list.scrollHeight - list.clientHeight), behavior: smooth && !reducedMotion() ? 'smooth' : 'instant' });
      target = half() + frac * span();
      kick();
      return;
    }
    const hit = nearestRow(y);
    if (!hit) return;
    dragTarget = clamp(hit.c, half(), h - half());
    if (hit.row !== lastPick) {
      lastPick = hit.row;
      opts.onPick?.(hit.row);
    }
    retarget();
  }

  function onDown(e) {
    if (e.button > 0) return;
    e.preventDefault();
    host.setPointerCapture(e.pointerId);
    dragging = true;
    lastPick = null;
    host.classList.add('is-dragging');
    const y = pointerY(e);
    dragTo(y, overflow && Math.abs(y - notch.x) > half());
  }

  function onMove(e) {
    if (dragging) dragTo(pointerY(e), false);
  }

  function onUp() {
    if (!dragging) return;
    dragging = false;
    dragTarget = null;
    host.classList.remove('is-dragging');
    retarget();
  }

  const onScroll = () => { if (overflow) retarget(); };
  const ro = new ResizeObserver(measure);
  const mo = new MutationObserver(() => { readTheme(); kick(); });
  ro.observe(host);
  ro.observe(list);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-palette'] });
  list.addEventListener('scroll', onScroll, { passive: true });
  host.addEventListener('pointerdown', onDown);
  host.addEventListener('pointermove', onMove);
  host.addEventListener('pointerup', onUp);
  host.addEventListener('pointercancel', onUp);
  measure();

  return {
    refresh() {
      overflow = list.scrollHeight - list.clientHeight > 1;
      host.classList.toggle('is-idle', !overflow);
      readTheme();
      retarget();
    },
    destroy() {
      cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      mo.disconnect();
      list.removeEventListener('scroll', onScroll);
      host.removeEventListener('pointerdown', onDown);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerup', onUp);
      host.removeEventListener('pointercancel', onUp);
      host.classList.remove('is-idle', 'is-dragging');
      canvas.remove();
    },
  };
}
