// Critter brain: decides WHEN the stray tile appears and WHICH animation it plays.
// Pure core (createState / decide / serialize) has no DOM access; start() is the browser runtime.
// See docs/critter-contract.md. Listens only; never changes game state.

/** localStorage key of the discovery log (visits, animations seen, found-it counter, first day). */
export const STORAGE_KEY = 'camacross:v1:critter';

const S = 1000;

/**
 * Timings and chances, tuned for a mini that takes about a minute to solve: the tile shows
 * up rarely, and a little more often with each visit.
 */
export const CONFIG = {
  spacingMs: 60 * S,          // min gap between appearances (non-priority)
  firstDayMinMs: 40 * S,      // active play needed before the first appearance on a visitor's first day
  laterMinMs: 15 * S,         // same, on later days
  baseChance: 0.0015,         // per 1 s tick
  perActiveSec: 0.00002,      // + per second of active play (capped by activeCapSec)
  activeCapSec: 90,
  perVisit: 0.0002,           // + per visit (capped by visitCap)
  visitCap: 20,
  logMax: 60,
  idleNapMs: 20 * S,          // idle time that sends the tile to nap
  randomNapIdleMs: 10 * S,    // idle time before a random pick may be a nap
  juggleWords: 4,             // entries filled ...
  juggleMs: 12 * S,           // ... within this time
  eraseCount: 5,              // erases in a row ...
  eraseMs: 6 * S,             // ... within this time
  fastSolveSecs: 60,          // a clean solve this quick, on a streak, brings the conga
  fastSolveStreak: 3,
  halfwayWords: 5,            // the fifth distinct entry filled is the halfway mark of a mini
};

/** The pool: tiers with a draw weight and their animation names. `bow` comes only from a solve. */
export const TIERS = {
  common:    { weight: 60, names: ['peek', 'wave', 'boop'] },
  uncommon:  { weight: 28, names: ['tickle_rail', 'scroll_tease', 'stamp_block'] },
  rare:      { weight: 10, names: ['steal_letter', 'nap', 'juggle'] },
  legendary: { weight: 2,  names: ['conga', 'bow'] },
};
const RANDOM_EXCLUDED = new Set(['bow']);

/**
 * Unlock gates of the random roll, by tier: (visits including this one, seconds of active play on
 * this page, number of distinct animations seen) -> boolean.
 */
export const UNLOCKS = {
  common:    () => true,
  uncommon:  (v, a) => v >= 2 || a >= 45,
  rare:      (v, a) => v >= 3 && a >= 30,
  legendary: (v, a, distinct) => v >= 6 && a >= 30 && distinct >= 4,
};

/** Every animation name of the pool. */
export const ALL_NAMES = Object.values(TIERS).flatMap((t) => t.names);

const last = (a, n = 1) => a.slice(Math.max(0, a.length - n));
const within = (state, now, ms) => state.log.filter((e) => now - e.t <= ms);

/**
 * Combos: sequences of game events that call for a specific animation. `on` is the event type
 * that can complete the pattern; check(state, event, now) returns false or a target object.
 * `cooldown` (ms) is per combo; `priority` skips the spacing and first-day gates; `count` adds
 * to the found-it counter.
 */
export const COMBOS = [
  { id: 'juggle_words', name: 'juggle', on: 'cam:word', cooldown: 120 * S,
    check(st, ev, now) {
      const keys = new Set(within(st, now, CONFIG.juggleMs).filter((e) => e.type === 'cam:word').map((e) => `${e.detail.entry}${e.detail.dir}`));
      return keys.size >= CONFIG.juggleWords ? {} : false;
    } },
  { id: 'erase_streak', name: 'steal_letter', on: 'cam:erase', cooldown: 90 * S,
    check(st, ev, now) {
      const recent = last(st.log.filter((e) => e.type !== 'cam:select'), CONFIG.eraseCount);
      const ok = recent.length === CONFIG.eraseCount && recent.every((e) => e.type === 'cam:erase') && now - recent[0].t <= CONFIG.eraseMs;
      return ok ? cellTarget(ev.detail.cell ?? st.lastCell) : false;
    } },
  { id: 'scroll_yoyo', name: 'scroll_tease', on: 'cam:scroll', cooldown: 60 * S,
    check(st, ev, now) {
      const marks = [];
      for (const e of within(st, now, 6 * S)) {
        if (e.type !== 'cam:scroll') continue;
        const { top, max } = e.detail;
        const m = top <= 2 ? 'T' : max > 0 && top >= max - 2 ? 'B' : null;
        if (m && marks[marks.length - 1] !== m) marks.push(m);
      }
      return marks.join('').includes('TBT') ? {} : false;
    } },
  { id: 'idle_nap', name: 'nap', on: 'tick', cooldown: 120 * S,
    check(st, ev, now) {
      return st.loaded && !st.solved && st.lastEventAt != null && now - st.lastEventAt >= CONFIG.idleNapMs ? {} : false;
    } },
  { id: 'cam_typed', name: 'wave', on: 'cam:type', cooldown: 60 * S, count: true,
    check(st, ev) {
      const t = last(st.log.filter((e) => e.type === 'cam:type'), 3).map((e) => e.detail);
      if (t.length < 3 || t.map((d) => String(d.letter).toUpperCase()).join('') !== 'CAM') return false;
      const across = t.every((d, i) => d.row === t[0].row && d.col === t[0].col + i);
      const down = t.every((d, i) => d.col === t[0].col && d.row === t[0].row + i);
      return across || down ? cellTarget(ev.detail.cell) : false;
    } },
  { id: 'clean_fast_streak', name: 'conga', on: 'cam:solve', cooldown: 0, priority: true,
    check: (st, ev) => ev.detail.clean && ev.detail.secs < CONFIG.fastSolveSecs && ev.detail.streak >= CONFIG.fastSolveStreak ? {} : false },
  { id: 'clean_solve', name: 'bow', on: 'cam:solve', cooldown: 0, priority: true,
    check: (st, ev) => (ev.detail.clean ? {} : false) },
  { id: 'nosy_double_check', name: 'peek', on: 'cam:check', cooldown: 90 * S,
    check(st, ev, now) {
      if (ev.detail.kind !== 'word' || !st.selKey) return false;
      const prev = st.log.filter((e) => e.type === 'cam:check' && e !== st.log[st.log.length - 1]
        && e.detail.kind === 'word' && e.selKey === st.selKey && now - e.t <= 60 * S);
      return prev.length ? {} : false;
    } },
  { id: 'halfway', name: 'boop', on: 'cam:word', cooldown: 300 * S,
    check(st) {
      return st.freshEntry && st.entries.size === CONFIG.halfwayWords ? cellTarget(st.lastCell) : false;
    } },
  { id: 'peeked_reveal', name: 'stamp_block', on: 'cam:reveal', cooldown: 120 * S,
    check: () => ({}) },
];

function cellTarget(cell) {
  return Number.isInteger(cell) ? { cell } : {};
}

/**
 * A fresh brain state from the saved discovery log (anything malformed is ignored).
 * @param {unknown} saved  the parsed localStorage value, or null
 * @returns {object} the state that decide() reads and updates
 */
export function createState(saved) {
  const s = saved && typeof saved === 'object' ? saved : {};
  const seen = {};
  if (s.seen && typeof s.seen === 'object') {
    for (const [k, v] of Object.entries(s.seen)) if (ALL_NAMES.includes(k) && v > 0) seen[k] = Math.floor(v);
  }
  return {
    visits: Math.max(0, Math.floor(s.visits) || 0),
    seen,
    found: Math.max(0, Math.floor(s.found) || 0),
    firstDate: typeof s.firstDate === 'string' ? s.firstDate : null,
    today: null,
    // runtime-only
    flags: { reduced: false, overlay: false, card: false, paused: false },
    paused: false,
    loaded: false,
    solved: false,
    activeMs: 0,
    lastTickAt: null,
    lastEventAt: null,
    lastAppear: null,
    lastCell: null,
    selKey: null,
    entries: new Set(),
    freshEntry: false,
    comboAt: {},
    log: [],
  };
}

/**
 * The part of the state that is stored between visits.
 * @param {object} state  a brain state
 * @returns {{ v: number, visits: number, seen: object, found: number, firstDate: (string|null) }}
 */
export function serialize(state) {
  return { v: 1, visits: state.visits, seen: { ...state.seen }, found: state.found, firstDate: state.firstDate };
}

/**
 * Count this page load as a visit and record the date of the first one.
 * @param {object} state  a brain state
 * @param {string} today  the date, YYYY-MM-DD
 * @returns {object} the same state
 */
export function beginVisit(state, today) {
  state.visits += 1;
  state.today = today || null;
  if (!state.firstDate && today) state.firstDate = today;
  return state;
}

function isFirstDay(state) {
  return !state.firstDate || !state.today || state.firstDate === state.today;
}

function suppressed(state) {
  const f = state.flags;
  return !!(f.reduced || f.overlay || f.card || f.paused || state.paused);
}

function record(state, event, now) {
  const d = event.detail || {};
  switch (event.type) {
    case 'cam:load': state.loaded = true; state.solved = !!d.solved; state.log = []; state.selKey = null; state.entries = new Set(); state.freshEntry = false; break;
    case 'cam:pause': state.paused = true; break;
    case 'cam:resume': state.paused = false; break;
    case 'cam:solve': state.solved = true; break;
    case 'cam:type': if (Number.isInteger(d.cell)) state.lastCell = d.cell; break;
    case 'cam:word': {
      const key = `${d.entry}${d.dir || ''}`;
      state.freshEntry = !state.entries.has(key);
      state.entries.add(key);
      break;
    }
    case 'cam:select': state.selKey = d.entry != null ? `${d.entry}${d.dir || ''}` : null; if (Number.isInteger(d.cell)) state.lastCell = state.lastCell ?? d.cell; break;
    default: break;
  }
  if (event.type !== 'tick') {
    state.lastEventAt = now;
    state.log.push({ t: now, type: event.type, detail: d, selKey: state.selKey });
    if (state.log.length > CONFIG.logMax) state.log.splice(0, state.log.length - CONFIG.logMax);
  }
}

function fire(state, name, target, now) {
  state.lastAppear = now;
  state.seen[name] = (state.seen[name] || 0) + 1;
  return { name, target: target || {} };
}

function spacingOk(state, now) {
  return state.lastAppear == null || now - state.lastAppear >= CONFIG.spacingMs;
}

function warmedUp(state) {
  return state.activeMs >= (isFirstDay(state) ? CONFIG.firstDayMinMs : CONFIG.laterMinMs);
}

/**
 * The chance of a random appearance on one 1 s tick: it rises with active play and with visits.
 * @param {object} state  a brain state
 * @returns {number} a probability between 0 and 1
 */
export function chanceFor(state) {
  const a = Math.min(state.activeMs / S, CONFIG.activeCapSec);
  const v = Math.min(Math.max(state.visits, 1), CONFIG.visitCap);
  return CONFIG.baseChance + CONFIG.perActiveSec * a + CONFIG.perVisit * v;
}

/**
 * The tiers that the random roll may draw from now.
 * @param {object} state  a brain state
 * @returns {string[]} tier names
 */
export function unlockedTiers(state) {
  const a = state.activeMs / S, v = Math.max(state.visits, 1), d = Object.keys(state.seen).length;
  return Object.keys(TIERS).filter((t) => UNLOCKS[t](v, a, d));
}

function pickRandom(state, now, rand) {
  const idle = state.lastEventAt == null ? 0 : now - state.lastEventAt;
  const tiers = unlockedTiers(state);
  const total = tiers.reduce((n, t) => n + TIERS[t].weight, 0);
  let r = rand() * total, tier = tiers[0];
  for (const t of tiers) { r -= TIERS[t].weight; if (r < 0) { tier = t; break; } }
  const names = TIERS[tier].names.filter((n) => !RANDOM_EXCLUDED.has(n)
    && !(n === 'nap' && idle < CONFIG.randomNapIdleMs)
    && !((n === 'boop' || n === 'steal_letter') && !Number.isInteger(state.lastCell)));
  if (!names.length) return null;
  // unseen animations are three times as likely
  const w = names.map((n) => (state.seen[n] ? 1 : 3));
  let x = rand() * w.reduce((a, b) => a + b, 0), idx = 0;
  for (; idx < names.length - 1; idx++) { x -= w[idx]; if (x < 0) break; }
  const name = names[idx];
  let target = {};
  if (name === 'boop' || name === 'steal_letter') target = cellTarget(state.lastCell);
  return { name, target };
}

/**
 * Feed one event to the brain. Pure apart from updating `state`: no DOM, no clock, no globals.
 * @param {object} state  a brain state from createState()
 * @param {{ type: string, detail?: object, flags?: object }} event  a `cam:*` event or `{ type: 'tick' }` once a second
 * @param {number} now  time in ms
 * @param {() => number} rand  random source returning [0, 1)
 * @returns {{ name: string, target: object } | null} the animation to play, or null
 */
export function decide(state, event, now, rand) {
  if (event.flags) state.flags = { ...state.flags, ...event.flags };
  if (event.type === 'tick') {
    if (state.lastTickAt != null && !suppressed(state) && state.loaded) {
      state.activeMs += Math.min(Math.max(now - state.lastTickAt, 0), 5 * S);
    }
    state.lastTickAt = now;
  }
  record(state, event, now);

  // Pattern checks run even when suppressed so that counters (found-it) stay right.
  let hit = null;
  for (const c of COMBOS) {
    if (c.on !== event.type) continue;
    const target = c.check(state, event, now);
    if (!target) continue;
    if (c.count) state.found += 1;
    const cd = state.comboAt[c.id];
    if (cd != null && now - cd < c.cooldown) continue;
    if (!hit) hit = { c, target };
  }

  if (state.flags.reduced) return null;
  if (suppressed(state)) return null;

  if (hit) {
    const { c, target } = hit;
    if (c.priority || (spacingOk(state, now) && warmedUp(state))) {
      state.comboAt[c.id] = now;
      return fire(state, c.name, target, now);
    }
  }

  if (event.type === 'tick' && state.loaded && !state.solved && spacingOk(state, now) && warmedUp(state)) {
    if (rand() < chanceFor(state)) {
      const pick = pickRandom(state, now, rand);
      if (pick) return fire(state, pick.name, pick.target, now);
    }
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Browser runtime
// ---------------------------------------------------------------------------------------------

const EVENTS = ['load', 'type', 'erase', 'word', 'select', 'check', 'reveal', 'scroll', 'pause', 'resume', 'solve'];

/**
 * Start the browser runtime: listens to the game's `cam:*` events, ticks once a second, loads the
 * body on demand and exposes `window.camCritter = { seen(), force(name) }`. Does nothing under
 * reduced motion or outside a browser.
 * @returns {{ seen: () => object, force: (name: string, target?: object) => boolean } | null}
 */
export function start() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  if (window.camCritter) return window.camCritter;
  const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  if (mq && mq.matches) return null;

  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch { /* ignore */ }
  const state = createState(saved);
  const today = new Date().toISOString().slice(0, 10);
  beginVisit(state, today);
  const save = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(serialize(state))); } catch { /* ignore */ } };
  save();

  let body = null, failed = false;
  const load = () => {
    if (failed) return Promise.resolve(null);
    if (!body) body = import('./critter.js').catch(() => { failed = true; return null; });
    return body;
  };

  const flags = () => {
    const card = document.getElementById('doneModal');
    return {
      reduced: !!(mq && mq.matches),
      overlay: !!document.querySelector('.ascii-overlay'),
      card: !!(card && !card.hidden),
    };
  };

  const run = async (name, target) => {
    const m = await load();
    if (!m) return;
    try {
      if (m.busy()) return;
      await m.play(name, target || {});
    } catch { /* silent */ }
  };

  const handle = (event) => {
    const d = decide(state, { ...event, flags: flags() }, Date.now(), Math.random);
    if (d) {
      if (event.type === 'cam:solve' && d.name !== 'bow') load().then((m) => m && m.cancel());
      save();
      run(d.name, d.target);
    } else if (event.type === 'cam:solve') {
      load().then((m) => m && m.cancel());
    }
  };

  for (const n of EVENTS) {
    window.addEventListener(`cam:${n}`, (e) => {
      if (n === 'pause') load().then((m) => m && m.cancel());
      handle({ type: `cam:${n}`, detail: e.detail || {} });
    });
  }
  window.addEventListener('pagehide', () => { if (body) body.then((m) => m && m.cancel()); save(); });
  setInterval(() => handle({ type: 'tick' }), 1000);

  window.camCritter = {
    seen: () => ({ ...state.seen }),
    force: (name, target) => {
      if (!ALL_NAMES.includes(name)) return false;
      state.lastAppear = Date.now();
      state.seen[name] = (state.seen[name] || 0) + 1;
      save();
      run(name, target || {});
      return true;
    },
  };
  return window.camCritter;
}
