// The About page: a scroll-driven storybook. The text chapters scroll; one sticky stage stays in
// place and shows the chapter that is active, built from the site's own modules and CSS classes
// (the board, the glyph engine, the rail, the critter, the palettes).
//
// One scroll controller picks the active chapter from where it sits against a reading line and
// hands its scene the reader's progress through the chapter (0 … 1). A scene is an object:
//   enter(root)   build the scene inside `root`, the stage's content for this chapter
//   progress(p)   optional: the position in the chapter, called after enter and on every change
//   leave()       optional: undo what the scene did outside `root`
// What a scene starts (timers, glyph overlays) goes through `live`, which the controller clears on
// every change, so nothing runs for a chapter that is not active.
//
// The scroll picks the chapter, never the colours: the page's seasons (its own palette and three
// others) take turns on a clock, each held for a long while and crossed into the next over seconds,
// so a fast scroll up and down the page changes nothing behind it.
import { initPage, loadManifest } from './page.js';
import { usePalette, showPalette } from './theme.js';
import { store } from './store.js';
import { setPalette } from './ascii.js';
import { nyToday, weekdayOf, longDate, fmtTime } from './dates.js';
import { assemble, dissolve, decode, cellRand, reduced } from './ascii.js';
import { paletteById, paletteCss } from './palette.js';
import { accessoryOf } from './accessories.js';
import { createRail } from './rail.js';
import { WAS_WRONG, buildModel, entryAt, turn, isFull, nextEntry, landingCell, helpText, shareText } from './game.js';

/** The black squares of each corner pattern, as [row, col] in the top half (see scripts/lib/grid.js). */
const PATTERNS = {
  open: [], nw1: [[0, 0]], ne1: [[0, 4]], four: [[0, 0], [0, 4]],
  'nw2-across': [[0, 0], [0, 1]], 'nw2-down': [[0, 0], [1, 0]],
  'ne2-across': [[0, 3], [0, 4]], 'ne2-down': [[0, 4], [1, 4]],
  nw3: [[0, 0], [0, 1], [1, 0]], ne3: [[0, 3], [0, 4], [1, 4]],
};
/** Candidates per date (scripts/lib/puzzle.js). */
const BATCH = 64;
const GATES = ['no junk', 'no repeats', 'no giveaways', '1 name at most', '3 S at most', 'fair crossings'];
/** Three palettes for the scene chapter: a holiday, a mood, an everyday palette. */
const PREVIEWS = ['christmas', 'mood-food', 'day-harbor'];
/** The seasons: how long one stays on the page (visible time), and how long the page takes to cross into the next. */
const SEASON_HOLD_MS = 28000, SEASON_CROSS_MS = 10000;
/** Width over height of the strip that copies the header's canvas on the stage. */
const BAND_RATIO = 3.2;
const SOURCES = { holiday: 'a holiday', mood: 'the mood of its answers', day: 'an everyday palette' };

/** What the page loaded: the manifest, the first puzzle and its model. */
const app = { manifest: null, puzzle: null, model: null };

// ── helpers ──────────────────────────────────────────────────────────────────

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const whiteCells = (model) => model.cells.map((c, i) => (c.black ? -1 : i)).filter((i) => i >= 0);

/** Restart the short pop of a tile. */
function pop(node) {
  if (reduced()) return;
  node.classList.remove('pop');
  void node.offsetWidth;
  node.classList.add('pop');
}

/**
 * Everything a scene has running: timers and glyph overlays. `clear()` stops all of it, and
 * `watch()` returns a check that turns false once it did, for promises that settle later.
 */
const live = {
  timers: new Set(),
  overlays: new Set(),
  epoch: 0,
  after(fn, ms) {
    const id = setTimeout(() => { this.timers.delete(id); fn(); }, ms);
    this.timers.add(id);
  },
  watch() {
    const epoch = this.epoch;
    return () => this.epoch === epoch;
  },
  /** Run a glyph effect and keep its overlays, which would otherwise finish over the next scene. */
  glyphs(effect) {
    const before = new Set(document.querySelectorAll('.ascii-overlay'));
    const done = effect();
    for (const c of document.querySelectorAll('.ascii-overlay')) if (!before.has(c)) this.overlays.add(c);
    return done;
  },
  clear() {
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.overlays.forEach((c) => c.remove());
    this.overlays.clear();
    this.epoch++;
  },
};

/**
 * Run [action, wait] steps one after another, then `done`. Under reduced motion all the actions
 * run at once, so the scene shows its final state.
 */
function playSteps(steps, done) {
  if (reduced()) { steps.forEach(([run]) => run()); return; }
  let k = 0;
  const next = () => {
    if (k === steps.length) { done?.(); return; }
    const [run, wait] = steps[k++];
    run();
    live.after(next, wait);
  };
  next();
}

/** Run a scene's script again and again: `build()` returns its steps, a short pause ends each round. */
function loopSteps(build) {
  const round = () => playSteps(build(), () => { live.clear(); round(); });
  round();
}

/** A real board: `.board` and `.cell` tiles built from the puzzle model, with a few helpers. */
function boardView(model) {
  const wrap = el('div', 'boardwrap');
  const board = el('div', 'board');
  board.id = 'board'; // the critter finds the grid by this id
  board.style.setProperty('--n', model.size);
  const cells = model.cells.map((cell) => {
    const node = el('div', cell.black ? 'cell black' : 'cell');
    if (!cell.black) {
      if (cell.num) node.append(el('span', 'num', cell.num));
      node.append(el('span', 'ch'));
    }
    board.append(node);
    return node;
  });
  wrap.append(board);
  const slot = (i) => cells[i].querySelector('.ch');
  return {
    wrap,
    cells,
    /** Put a letter in a cell; `typed` plays the decode and pop of a typed letter. */
    letter(i, ch, typed = false) {
      if (typed && ch) { decode(slot(i), ch, 2, 24); pop(cells[i]); } else slot(i).textContent = ch;
    },
    /** Light an entry and the cursor in it. */
    focus(cursor, entryCells) {
      const inWord = new Set(entryCells);
      cells.forEach((node, i) => {
        node.classList.toggle('word', inWord.has(i) && i !== cursor);
        node.classList.toggle('cur', i === cursor);
      });
    },
    clear() {
      cells.forEach((node, i) => {
        if (model.cells[i].black) return;
        slot(i).textContent = '';
        node.classList.remove('word', 'cur', 'wrong', 'revealed', 'pop');
      });
    },
  };
}

/** The real clue bar without its step buttons: the clue shrinks, then scrolls, to fit. */
function clueBar() {
  const root = el('div', 'cluebar');
  const text = el('p', 'text');
  const inner = el('span', 'inner');
  const num = el('b');
  const words = el('span');
  inner.append(num, ' ', words);
  text.append(inner);
  root.append(text);
  return {
    el: root,
    show(entry) {
      num.textContent = `${entry.n}${entry.dir}`;
      words.textContent = entry.clue;
      text.classList.remove('marquee');
      const room = text.clientWidth - 12;
      let size = 18;
      text.style.setProperty('--fs', `${size}px`);
      while (inner.offsetWidth > room && size > 14) text.style.setProperty('--fs', `${--size}px`);
      if (inner.offsetWidth <= room || reduced()) return;
      const shift = room - inner.offsetWidth;
      text.style.setProperty('--mq-shift', `${shift}px`);
      text.style.setProperty('--mq-time', `${Math.max(4, -shift / 30).toFixed(1)}s`);
      text.classList.add('marquee');
    },
  };
}

/** A column of parts, as wide as the scene's board. */
function column(...parts) {
  const col = el('div', 'ab-col');
  col.append(...parts);
  return col;
}

const LOGO = '<span class="xw ab-logo" style="--cols:6;--rows:3"><b data-n="1" style="--r:1;--c:1">A</b><b class="y" data-n="2" style="--r:1;--c:2">C</b><b style="--r:1;--c:3">R</b><b style="--r:1;--c:4">O</b><b style="--r:1;--c:5">S</b><b style="--r:1;--c:6">S</b><b class="s" style="--r:2;--c:2">A</b><b class="s" style="--r:3;--c:2">M</b><b class="k" style="--r:2;--c:1"></b><b class="k" style="--r:2;--c:3"></b></span>';

// ── seasons ──────────────────────────────────────────────────────────────────

/** A hex colour `t` of the way from `a` to `b`. */
function mixHex(a, b, t) {
  const ch = (h, k) => parseInt(h.slice(1 + 2 * k, 3 + 2 * k), 16);
  return `#${[0, 1, 2].map((k) => Math.round(ch(a, k) + (ch(b, k) - ch(a, k)) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** One theme of a palette `t` of the way to another: fills blend, the colours of text on them (`on…`) change at the middle. */
function mixTheme(a, b, t) {
  const out = {};
  for (const [key, v] of Object.entries(b)) {
    if (Array.isArray(v)) out[key] = v.map((c, i) => mixHex(a[key][i], c, t));
    else if (typeof v === 'string' && v.startsWith('#')) out[key] = key.startsWith('on') ? (t < 0.5 ? a[key] : v) : mixHex(a[key], v, t);
    else out[key] = v;
  }
  return out;
}

/**
 * The page's seasons: its own palette first, then the scene chapter's three, in turn on a clock that
 * counts only while the page is visible. The root's `data-crossfade` makes the scene engine cross the
 * old scene into the new one over SEASON_CROSS_MS, and the page's colours blend over the same time.
 * Under reduced motion, or with the scene switched off, the page keeps its own palette.
 */
const seasons = {
  list: [],
  at: 0,
  listeners: new Set(),
  get current() { return this.list[this.at]; },
  /** Call `fn(palette)` at each change; returns the way to stop. */
  watch(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
  start() {
    const root = document.documentElement;
    const home = paletteById(root.dataset.palette);
    this.list = [home, ...PREVIEWS.map(paletteById).filter((p) => p && p.id !== home?.id)].filter(Boolean);
    if (reduced() || store.get('scene', 'on') === 'off' || this.list.length < 2) return;
    root.dataset.crossfade = SEASON_CROSS_MS;
    let due = SEASON_HOLD_MS, since = 0, timer = 0;
    const arm = () => { clearTimeout(timer); since = performance.now(); timer = setTimeout(turn, due); };
    const pause = () => { clearTimeout(timer); due = Math.max(0, due - (performance.now() - since)); };
    const turn = () => {
      const from = this.current;
      this.at = (this.at + 1) % this.list.length;
      this.cross(from, this.current);
      due = SEASON_HOLD_MS + SEASON_CROSS_MS;
      arm();
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else arm(); });
    if (!document.hidden) arm();
  },
  /** Blend the page's colours from one palette to the next; the scene engine crosses the scenes in step. */
  cross(from, to) {
    const style = document.getElementById('ca-palette');
    const accents = to[document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'].accents;
    document.documentElement.dataset.palette = to.id; // the engine starts the cross-fade of the scenes
    setPalette([...accents]); // the new scene comes in with its own accents
    this.listeners.forEach((fn) => fn(to));
    let t = 0, last = 0;
    const step = (now) => {
      t = Math.min(1, t + (last ? Math.min(now - last, 100) : 0) / SEASON_CROSS_MS);
      last = now;
      if (t < 1 && style) {
        style.textContent = paletteCss({ light: mixTheme(from.light, to.light, t), dark: mixTheme(from.dark, to.dark, t) });
        requestAnimationFrame(step);
      } else showPalette(to, false); // the exact colours, the glyph accents and the tab icon
    };
    requestAnimationFrame(step);
  },
};

// ── scenes ───────────────────────────────────────────────────────────────────

/** 1. The crossing logo, and the year of puzzles as one small square each. */
const open = {
  enter(root) {
    const { manifest } = app;
    root.insertAdjacentHTML('beforeend', LOGO);
    const year = el('div', 'ab-year');
    for (let i = 0; i < manifest.count; i++) {
      const day = el('i');
      day.style.setProperty('--i', i);
      year.append(day);
    }
    year.firstChild.style.setProperty('--r', weekdayOf(manifest.launch) + 1); // a week is a column: start on the weekday
    const when = (date) => longDate(date, { month: 'short', day: 'numeric', year: 'numeric' });
    const range = el('div', 'ab-dates');
    range.append(el('span', '', when(manifest.launch)), el('span', '', when(manifest.last)));
    root.append(year, range);
  },
};

/** 2. The board and its clue bar break into glyphs and form again, as on a page change. */
const compose = {
  enter(root) {
    const { model } = app;
    const view = boardView(model);
    const bar = clueBar();
    const col = column(view.wrap, bar.el);
    root.append(col);
    bar.show(model.entries[0]);
    if (reduced()) return;
    const origin = [0.5, 0.5];
    const form = (from) => {
      const alive = live.watch();
      live.glyphs(() => assemble(col, { ms: from ? 900 : 1100, origin, from })).then(() => { if (alive()) live.after(cut, 2800); });
    };
    const cut = () => {
      const alive = live.watch();
      live.glyphs(() => dissolve(col, { ms: 560, keep: true, origin })).then((handle) => {
        if (alive()) form(handle); else handle.remove();
      });
    };
    form();
  },
};

/** 3. Letters type themselves in, with the real cursor, entry highlight and ripple. */
const typing = {
  enter(root) {
    const { model } = app;
    const { entries } = model;
    const view = boardView(model);
    const bar = clueBar();
    const timer = el('span', 'timer', fmtTime(0));
    const keys = new Map([['letters', 'A–Z'], ['turn', 'Space'], ['next', 'Tab'], ['back', '⌫']].map(([id, label]) => [id, el('kbd', '', label)]));
    const hints = el('span', 'ab-keys');
    hints.append(...keys.values());
    const meta = el('div', 'ab-meta');
    meta.append(timer, hints);
    root.append(column(meta, view.wrap, bar.el));

    let letters = [];
    let cursor = 0;
    let dir = 'A';
    const light = (id) => {
      if (reduced()) return;
      keys.get(id).classList.add('on');
      live.after(() => keys.get(id).classList.remove('on'), 320);
    };
    const select = (i, d = dir) => {
      cursor = i;
      dir = d;
      const entry = entries[entryAt(model, i, d)];
      view.focus(i, entry.cells);
      bar.show(entry);
    };
    const go = (idx) => select(landingCell(entries[idx], letters), entries[idx].dir);
    const next = (delta, needEmpty) => {
      const idx = nextEntry(model, letters, entryAt(model, cursor, dir), delta, needEmpty);
      if (idx >= 0) go(idx);
    };
    const type = () => {
      light('letters');
      const at = cursor;
      const cell = model.cells[at];
      const before = [cell.across, cell.down].map((idx) => isFull(entries[idx], letters));
      letters[at] = cell.sol;
      view.letter(at, cell.sol, true);
      [cell.across, cell.down].forEach((idx, k) => {
        if (before[k] || !isFull(entries[idx], letters)) return;
        entries[idx].cells.forEach((i, n) => live.after(() => pop(view.cells[i]), n * 35)); // the entry ripple
      });
      const entry = entries[entryAt(model, cursor, dir)];
      const pos = entry.cells.indexOf(cursor);
      if (pos < entry.cells.length - 1) select(entry.cells[pos + 1]);
      else if (isFull(entry, letters)) next(1, true);
    };
    const turnEntry = () => { light('turn'); select(cursor, turn(dir)); };
    const back = () => {
      light('back');
      const entry = entries[entryAt(model, cursor, dir)];
      const pos = entry.cells.indexOf(cursor);
      if (!letters[cursor] && pos > 0) select(entry.cells[pos - 1]);
      letters[cursor] = '';
      view.letter(cursor, '');
    };
    const tab = () => { light('next'); next(1, false); };

    // fill the first entry, two letters of the next, turn, type, take it back, then Tab
    const script = () => {
      letters = model.cells.map(() => '');
      view.clear();
      select(entries[0].cells[0], 'A');
      let secs = 0;
      timer.textContent = fmtTime(0);
      const tick = () => { timer.textContent = fmtTime(++secs); live.after(tick, 1000); };
      if (!reduced()) live.after(tick, 1000);
      const first = entries[0].cells.length;
      return [
        ...entries[0].cells.map((_, k) => [type, k === first - 1 ? 1000 : 430]),
        [type, 430], [type, 600],
        [turnEntry, 700],
        [type, 600],
        [back, 800],
        [tab, 2600],
      ];
    };
    if (reduced()) playSteps(script()); else loopSteps(script);
  },
};

/** 4. A wrong letter gets the slash, a revealed letter the corner; the card names the help used. */
const check = {
  enter(root) {
    const { model } = app;
    const view = boardView(model);
    const pills = ['Check', 'Reveal'].map((label) => el('span', 'text ab-pill', label));
    const note = el('div', 'ab-note');
    const help = el('b');
    note.append('On the result card: ', help);
    const pillRow = el('div', 'ab-pills');
    pillRow.append(...pills);
    root.append(column(pillRow, view.wrap, note));

    const white = whiteCells(model);
    const slip = white.find((i) => i >= model.size && !model.cells[i].num); // a wrong letter in the second row
    const hole = white[white.length - 1];            // an empty cell for Reveal
    const wrongFor = (ch) => String.fromCharCode(65 + (ch.charCodeAt(0) - 64) % 26);
    const set = (use) => {
      pills.forEach((p, k) => p.classList.toggle('on', k === use));
      help.textContent = helpText({ checks: use === 0 ? 1 : 0, reveals: use === 1 ? 1 : 0 });
    };
    const script = () => {
      view.clear();
      set(-1);
      for (const i of white) if (i < 2 * model.size) view.letter(i, i === slip ? wrongFor(model.cells[i].sol) : model.cells[i].sol);
      return [
        [() => {}, 1100],
        [() => { set(0); view.cells[slip].classList.add('wrong'); }, 2000],
        [() => {
          set(1);
          view.letter(hole, model.cells[hole].sol, true);
          view.cells[hole].classList.add('revealed');
        }, 3800],
      ];
    };
    if (reduced()) playSteps(script()); else loopSteps(script);
  },
};

/** The small grid of one corner pattern: its black squares, mirrored through the centre. */
function patternTile(id, size) {
  const black = new Set();
  for (const [r, c] of PATTERNS[id]) { black.add(r * size + c); black.add((size - 1 - r) * size + (size - 1 - c)); }
  const tile = el('div', 'ab-pat');
  tile.dataset.id = id;
  for (let i = 0; i < size * size; i++) tile.append(el('i', black.has(i) ? 'k' : ''));
  return tile;
}

/** 5. Generation as a diagram that builds with the reader's progress, with one real puzzle's numbers. */
const made = {
  enter(root) {
    const { puzzle, model } = app;
    const ids = Object.keys(PATTERNS);
    const step = (label) => {
      const section = el('section', 'ab-step');
      section.append(el('div', 'ab-label', label));
      return section;
    };

    const patterns = step(`${ids.length} corner patterns`);
    const pats = el('div', 'ab-pats');
    pats.append(...ids.map((id) => patternTile(id, model.size)));
    patterns.append(pats);

    // which candidates failed a gate is not stored; the scatter is a picture, the counts are real
    const winner = puzzle.candidate;
    const order = [...Array(BATCH).keys()].filter((i) => i !== winner).sort((a, b) => cellRand(a, 61) - cellRand(b, 61));
    const failed = new Set(order.slice(0, BATCH - puzzle.passed));
    const candidates = step(`${BATCH} candidates for the date`);
    const cands = el('div', 'ab-cands');
    for (let i = 0; i < BATCH; i++) {
      const tile = el('i', failed.has(i) ? 'out' : i === winner ? 'win' : '');
      tile.style.setProperty('--i', i);
      cands.append(tile);
    }
    candidates.append(cands);

    const gates = step(`${puzzle.passed} of ${BATCH} pass every gate`);
    const chips = el('div', 'ab-chips');
    chips.append(...GATES.map((g) => el('span', '', g)));
    gates.append(chips);

    const result = step('The hardest one wins');
    const score = el('div', 'ab-score');
    score.append(el('b', '', puzzle.difficulty.score), el('span', '', 'of 100'));
    const facts = el('div', 'ab-facts');
    facts.append(el('span', '', `Candidate ${puzzle.candidate}, the hardest of ${puzzle.passed}`), el('span', '', `Pattern ${puzzle.pattern}`));
    const row = el('div', 'ab-result');
    row.append(score, facts);
    result.append(row, el('div', 'ab-seed', puzzle.seed));

    const sections = [patterns, candidates, gates, result];
    root.append(...sections);
    this.sections = sections;
    this.root = root;
    this.winning = pats.querySelector(`[data-id="${puzzle.pattern}"]`);
  },
  progress(p) {
    const shown = reduced() ? this.sections.length : [0.04, 0.18, 0.44].filter((t) => p >= t).length + 1;
    this.sections.forEach((s, k) => s.classList.toggle('on', k < shown));
    this.root.classList.toggle('sifted', shown >= 3);
    this.root.classList.toggle('won', shown >= 4);
    this.winning.classList.toggle('pick', shown >= 4);
  },
};

/**
 * 6. The stage names the season on the page (its own palette, then a holiday, a mood and an everyday
 * palette, on the seasons' clock) and shows what the top of the page does: the engine's canvas fires
 * `frame` after each draw, and the stage copies its top part (the header band) into a small strip,
 * with the old scene's picture on it while the page crosses into the next season.
 */
const palette = {
  enter(root) {
    const { model } = app;
    const view = boardView(model);
    const head = el('div', 'ab-head');
    head.insertAdjacentHTML('beforeend', LOGO);
    const name = el('strong');
    const source = el('span');
    const accessory = el('span');
    const dots = el('span', 'ab-dots');
    dots.append(...[1, 2, 3, 4].map(() => el('i')));
    const tint = el('div', 'ab-tint');
    tint.append(name, source, accessory, dots);
    head.append(tint);
    const parts = [head];

    const field = document.querySelector('.ascii-ambient');
    if (field) {
      const strip = el('canvas', 'ab-band');
      const g = strip.getContext('2d');
      strip.style.maskImage = strip.style.webkitMaskImage = 'linear-gradient(to bottom, #000 72%, transparent)';
      // the top of the page (the header band and its soft edge), in the middle and as wide as the strip needs: the art keeps its size, the sides are cut
      this.copy = () => {
        if (!field.width) return;
        const top = (document.querySelector('.bar')?.offsetHeight ?? 0) + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar-drop')) || 0);
        const sh = Math.min(field.height, Math.round(top * (field.width / field.clientWidth))), sw = Math.min(field.width, Math.round(sh * BAND_RATIO));
        const w = Math.round(strip.clientWidth * (devicePixelRatio || 1)), h = Math.round((w * sh) / sw);
        if (strip.width !== w || strip.height !== h) { strip.width = w; strip.height = h; }
        g.clearRect(0, 0, w, h);
        const sx = Math.round((field.width - sw) / 2);
        const ghost = document.querySelector('.ascii-ghost');
        if (ghost && ghost.style.display !== 'none' && ghost.width === field.width) {
          g.globalAlpha = +ghost.style.opacity || 0;
          g.drawImage(ghost, sx, 0, sw, sh, 0, 0, w, h);
          g.globalAlpha = 1;
        }
        g.drawImage(field, sx, 0, sw, sh, 0, 0, w, h);
      };
      this.field = field;
      field.addEventListener('frame', this.copy);
      parts.unshift(strip);
    }
    root.append(...parts, column(view.wrap));

    const first = model.entries[0];
    const second = model.entries[1];
    first.cells.forEach((i) => { view.letter(i, model.cells[i].sol); view.cells[i].classList.add('ab-done'); });
    const cursor = second.cells[Math.min(1, second.cells.length - 1)];
    second.cells.forEach((i) => { if (!view.cells[i].classList.contains('ab-done')) view.letter(i, i < cursor ? model.cells[i].sol : ''); });
    view.focus(cursor, second.cells);

    const label = (chosen) => {
      if (!chosen) return;
      name.textContent = chosen.name;
      source.textContent = SOURCES[chosen.source];
      accessory.textContent = `Accessory: ${accessoryOf(chosen.id)?.name ?? 'none'}`;
    };
    label(seasons.current);
    this.unwatch = seasons.watch(label);
  },
  leave() {
    this.field?.removeEventListener('frame', this.copy);
    this.field = null;
    this.unwatch?.();
  },
};

/** 7. The real rail beside a small clue list: its notch follows the active clue and can be dragged. */
const rail = {
  enter(root) {
    const { model } = app;
    const entries = model.entries.filter((e) => e.dir === 'A');
    const list = el('div', 'ab-list');
    const section = el('section', 'cluelist');
    const header = el('header');
    header.append(el('h2', '', 'Across'));
    const ol = el('ol');
    const rows = entries.map((entry, k) => {
      const li = el('li');
      const pat = el('span', 'pat');
      entry.cells.forEach((i) => pat.append(el('i', k === 0 ? 'on' : '', k === 0 ? model.cells[i].sol : '')));
      li.append(el('b', 'n', entry.n), el('span', 'clue', entry.clue), pat);
      if (k === 0) li.classList.add('done');
      return li;
    });
    ol.append(...rows);
    section.append(header, ol);
    list.append(section);
    const host = el('div', 'rail');
    const clues = el('div', 'ab-clues');
    clues.append(list, host);
    root.append(clues);

    this.rows = rows;
    this.at = -1;
    this.rail = createRail(list, host, {
      active: () => rows[this.at] ?? null,
      rows: () => rows,
      onPick: (row) => this.set(rows.indexOf(row)),
    });
  },
  set(k) {
    this.at = k;
    this.rows.forEach((li, i) => li.classList.toggle('active', i === k));
    this.rail.refresh();
  },
  progress(p) {
    const k = clamp(Math.floor(((p - 0.1) / 0.8) * this.rows.length), 0, this.rows.length - 1);
    if (k !== this.at) this.set(k);
  },
  leave() {
    this.rail.destroy();
  },
};

/** 8. The stray tile looks out from behind the stage board now and then. */
const critter = {
  enter(root) {
    const { model } = app;
    const view = boardView(model);
    const white = whiteCells(model);
    white.forEach((i) => { if (i < 3 * model.size) view.letter(i, model.cells[i].sol); });
    root.append(column(view.wrap));
    if (reduced()) return;
    const alive = live.watch();
    import('./critter.js').then((mod) => {
      if (!alive()) return;
      this.mod = mod;
      let n = 0;
      const show = () => mod.play(n++ % 2 ? 'wave' : 'peek').then(() => { if (alive()) live.after(show, 3600); });
      live.after(show, 700);
    });
  },
  leave() {
    this.mod?.cancel();
    this.mod = null;
  },
};

/** 9. Midnight in New York: the clock turns over, the next day opens, and Share shows no answers. */
const day = {
  enter(root) {
    const { manifest, model } = app;
    const clock = el('span', 'xw ab-clock');
    clock.style.setProperty('--cols', 5);
    clock.style.setProperty('--rows', 1);
    const tiles = [0, 1, 2, 3, 4].map((c) => {
      const tile = el('b', c === 2 ? 'ab-colon' : '', c === 2 ? ':' : '');
      tile.style.setProperty('--r', 1);
      tile.style.setProperty('--c', c + 1);
      return tile;
    });
    clock.append(...tiles);
    const digits = [0, 1, 3, 4].map((c) => tiles[c]);

    const dates = Array.from({ length: 5 }, (_, k) => {
      const [y, m, d] = manifest.launch.split('-').map(Number);
      return new Date(Date.UTC(y, m - 1, d + k)).getUTCDate();
    });
    const days = el('div', 'ab-days');
    const tilesOfDays = dates.map((d) => days.appendChild(el('span', 'day', d)));

    const white = whiteCells(model);
    const slip = white.find((i) => i >= model.size && !model.cells[i].num);
    const share = el('pre', 'ab-share', shareText({
      model,
      letters: model.cells.map((c) => (c.black ? '' : c.sol)),
      flags: model.cells.map((_, i) => (i === slip ? WAS_WRONG : 0)),
      prog: { secs: 147, solved: true, checks: 1, reveals: 0 },
      heading: `Cam Across · ${longDate(manifest.launch, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}`,
      time: fmtTime(147),
      streak: 3,
      url: `${location.origin}/?date=${manifest.launch}`,
    }));
    root.append(el('div', 'ab-caption', 'Midnight in New York'), clock, days, share);

    const time = (text) => digits.forEach((tile, k) => decode(tile, text.replace(':', '')[k], 2, 30));
    const script = () => {
      digits.forEach((tile, k) => { tile.textContent = '2358'[k]; });
      tilesOfDays.forEach((tile, k) => { tile.className = k === 0 ? 'day solved' : 'day locked'; });
      share.classList.remove('on');
      return [
        [() => {}, 1200],
        [() => time('23:59'), 1300],
        [() => time('00:00'), 700],
        [() => { tilesOfDays[1].className = 'day today'; }, 900],
        [() => share.classList.add('on'), 4200],
      ];
    };
    if (reduced()) playSteps(script()); else loopSteps(script);
  },
};

const SCENES = { open, compose, type: typing, check, made, palette, rail, critter, day };

// ── the scroll controller ────────────────────────────────────────────────────

/**
 * Show the scene of the chapter at the reading line. The line is the middle of the window, or on a
 * phone (where the stage is stuck to the top) the middle of the room under the stage. One passive
 * scroll listener schedules one frame of work; nothing runs while the page is still.
 */
function startStory(chapters, stage) {
  const narrow = matchMedia('(max-width: 899px)');
  let index = -1;
  let last = -1;
  let scene = null;
  let frame = 0;

  const line = () => {
    if (!narrow.matches) return innerHeight / 2;
    const { bottom } = stage.getBoundingClientRect();
    return (bottom + innerHeight) / 2;
  };
  const locate = () => {
    const at = line();
    const rects = chapters.map((c) => c.getBoundingClientRect());
    let i = 0;
    rects.forEach((r, k) => { if (r.top <= at) i = k; });
    return { index: i, progress: clamp((at - rects[i].top) / rects[i].height, 0, 1) };
  };
  const leave = () => {
    scene?.leave?.();
    live.clear();
    stage.replaceChildren();
    scene = null;
    index = -1;
  };
  const show = (i, still) => {
    leave();
    index = i;
    last = -1;
    const root = el('div', still ? 'ab-scene ab-still' : 'ab-scene');
    root.dataset.scene = chapters[i].dataset.scene;
    stage.append(root);
    scene = SCENES[chapters[i].dataset.scene];
    scene.enter(root);
    chapters.forEach((c, k) => c.classList.toggle('is-active', k === i));
  };
  const update = (still = false) => {
    frame = 0;
    if (document.hidden) return;
    const at = locate();
    if (at.index !== index) show(at.index, still);
    if (scene.progress && at.progress !== last) { last = at.progress; scene.progress(at.progress); }
  };
  const schedule = () => { frame ||= requestAnimationFrame(() => update()); };

  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else schedule(); });
  addEventListener('pagehide', leave);
  update(true); // the first scene stands still: the page's own entrance is its entrance
}

// ── start ────────────────────────────────────────────────────────────────────

async function main() {
  initPage();
  const today = nyToday();
  app.manifest = await loadManifest().catch(() => null);
  usePalette(today, app.manifest?.puzzles.find((p) => p.date === today)?.mood ?? null);
  seasons.start();
  if (app.manifest) {
    app.puzzle = await fetch(`/puzzles/${app.manifest.launch}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  }
  const main = document.querySelector('main');
  if (app.puzzle) {
    app.model = buildModel(app.puzzle);
    startStory([...main.querySelectorAll('.ab-chapter')], document.getElementById('stage'));
  } else {
    main.classList.add('ab-plain'); // without the puzzle there is nothing to show: the text stands alone
  }
  assemble(document.body, { ms: 950, origin: [0.5, 0.15] });
}

main();
