// Deterministic backtracking fill. Budgeted by node count, never by time.

function popcount(a) {
  let n = 0;
  for (let i = 0; i < a.length; i++) {
    let v = a[i];
    v = v - ((v >>> 1) & 0x55555555);
    v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
    n += (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }
  return n;
}

/**
 * Index words (already in preference order, best first) by length/position/letter.
 * words: [{a, kind}] ; returns Map len -> { list, masks[pos][letter], all }
 */
export function buildIndex(words) {
  const byLen = new Map();
  for (const w of words) {
    if (!byLen.has(w.a.length)) byLen.set(w.a.length, []);
    byLen.get(w.a.length).push(w);
  }
  const index = new Map();
  for (const [len, list] of byLen) {
    const n32 = Math.ceil(list.length / 32);
    const masks = [];
    for (let p = 0; p < len; p++) {
      const row = [];
      for (let l = 0; l < 26; l++) row.push(new Uint32Array(n32));
      masks.push(row);
    }
    const all = new Uint32Array(n32);
    list.forEach((w, i) => {
      all[i >>> 5] |= 1 << (i & 31);
      for (let p = 0; p < len; p++) masks[p][w.a.charCodeAt(p) - 65][i >>> 5] |= 1 << (i & 31);
    });
    index.set(len, { list, masks, all });
  }
  return index;
}

/**
 * slots: [{cells, len, fixed?: 'WORD'}] ; cells are grid indices.
 * caps: { junk, glue } max counts for non-fixed slots.
 * Returns { answers: words per slot or null, nodes: search steps used }.
 */
export function fillGrid(total, slots, index, caps, budget) {
  const letters = new Int8Array(total).fill(-1);
  const cellSlots = Array.from({ length: total }, () => []);
  slots.forEach((s, si) => s.cells.forEach((c, p) => cellSlots[c].push([si, p])));

  const assigned = new Array(slots.length).fill(null);
  const cand = new Array(slots.length).fill(null);
  const count = new Int32Array(slots.length);
  const used = new Set();
  let junk = 0, glue = 0, nodes = 0;
  let capHit = false; // once a cap blocks a word, conflict sets are not exact: stop jumping

  for (let si = 0; si < slots.length; si++) {
    const s = slots[si];
    if (s.fixed) {
      assigned[si] = { a: s.fixed, kind: 'theme' };
      used.add(s.fixed);
      s.cells.forEach((c, p) => { letters[c] = s.fixed.charCodeAt(p) - 65; });
    }
  }
  for (let si = 0; si < slots.length; si++) {
    const s = slots[si];
    if (s.fixed) continue;
    const ix = index.get(s.len);
    if (!ix) return { answers: null, nodes: 0 };
    let cur = ix.all;
    for (let p = 0; p < s.len; p++) {
      const l = letters[s.cells[p]];
      if (l < 0) continue;
      const m = ix.masks[p][l];
      const next = new Uint32Array(cur.length);
      for (let k = 0; k < cur.length; k++) next[k] = cur[k] & m[k];
      cur = next;
    }
    cand[si] = cur;
    count[si] = popcount(cur);
    if (!count[si]) return { answers: null, nodes: 0 };
  }

  // slots that cross a slot, for conflict sets
  const crossing = slots.map((s, si) => {
    const set = new Set();
    for (const c of s.cells) for (const [xi] of cellSlots[c]) if (xi !== si) set.add(xi);
    return [...set];
  });
  const addAssignedCrossers = (si, into) => {
    for (const xi of crossing[si]) if (assigned[xi] && !slots[xi].fixed) into.add(xi);
  };

  // Try word w in slot si. Returns { ok, undoCells, undoCand, wiped, spread }.
  function place(si, w) {
    const s = slots[si];
    const undoCells = [];
    const undoCand = [];
    let wiped = -1;
    let spread = 0;
    for (let p = 0; p < s.len && wiped < 0; p++) {
      const c = s.cells[p];
      if (letters[c] >= 0) continue;
      const l = w.a.charCodeAt(p) - 65;
      letters[c] = l;
      undoCells.push(c);
      for (const [xi, xp] of cellSlots[c]) {
        if (xi === si || assigned[xi]) continue;
        const m = index.get(slots[xi].len).masks[xp][l];
        const old = cand[xi];
        const next = new Uint32Array(old.length);
        for (let q = 0; q < old.length; q++) next[q] = old[q] & m[q];
        undoCand.push([xi, old, count[xi]]);
        cand[xi] = next;
        count[xi] = popcount(next);
        if (!count[xi]) { wiped = xi; break; }
        spread += Math.log(count[xi]);
      }
    }
    return { undoCells, undoCand, wiped, spread };
  }
  function unplace(pl) {
    for (let u = pl.undoCand.length - 1; u >= 0; u--) {
      cand[pl.undoCand[u][0]] = pl.undoCand[u][1];
      count[pl.undoCand[u][0]] = pl.undoCand[u][2];
    }
    for (const c of pl.undoCells) letters[c] = -1;
  }

  const LOOKAHEAD = 10;

  // Conflict-directed backjumping. Returns null on success, else the set of
  // assigned slots that caused the failure (the caller jumps past slots not in it).
  function solve() {
    // most constrained open slot; ties go to the lower index
    let best = -1, bestCount = Infinity;
    for (let si = 0; si < slots.length; si++) {
      if (assigned[si]) continue;
      if (count[si] < bestCount) { bestCount = count[si]; best = si; }
    }
    if (best < 0) return null;
    const s = slots[best];
    const ix = index.get(s.len);
    const bits = cand[best];
    const conflict = new Set();
    addAssignedCrossers(best, conflict);

    // candidates in preference order
    const list = [];
    for (let k = 0; k < bits.length; k++) {
      let v = bits[k];
      while (v) {
        const low = v & -v;
        list.push(ix.list[(k << 5) + (31 - Math.clz32(low))]);
        v ^= low;
      }
    }
    // look ahead on the first few: try first the word that leaves the crossings most open
    const head = [];
    for (let i = 0; i < list.length && head.length < LOOKAHEAD; i++) {
      const w = list[i];
      if (used.has(w.a)) continue;
      const pl = place(best, w);
      unplace(pl);
      if (pl.wiped >= 0) { addAssignedCrossers(pl.wiped, conflict); list[i] = null; continue; }
      head.push({ w, i, spread: pl.spread });
      list[i] = null;
    }
    head.sort((x, y) => y.spread - x.spread || x.i - y.i);
    const order = head.map((h) => h.w).concat(list.filter(Boolean));

    for (const w of order) {
      if (used.has(w.a)) { for (let x = 0; x < slots.length; x++) if (assigned[x] && assigned[x].a === w.a && !slots[x].fixed) conflict.add(x); continue; }
      const isJunk = w.kind === 'junk';
      const isGlue = w.kind === 'abbr' || w.kind === 'foreign' || w.kind === 'proper' || isJunk;
      if ((isJunk && junk >= caps.junk) || (isGlue && glue >= caps.glue)) { capHit = true; continue; }
      if (++nodes > budget) return conflict;
      const pl = place(best, w);
      if (pl.wiped >= 0) {
        addAssignedCrossers(pl.wiped, conflict);
        unplace(pl);
        continue;
      }
      assigned[best] = w;
      used.add(w.a);
      if (isJunk) junk++;
      if (isGlue) glue++;
      const sub = solve();
      assigned[best] = null;
      used.delete(w.a);
      if (isJunk) junk--;
      if (isGlue) glue--;
      unplace(pl);
      if (sub === null) { assigned[best] = w; return null; }
      if (nodes > budget) return conflict;
      if (!sub.has(best) && !capHit && !globalThis.NOJUMP) return sub; // this slot is not to blame: jump back past it
      for (const x of sub) if (x !== best) conflict.add(x);
    }
    return conflict;
  }

  // on success each level puts its word back, so every slot is assigned
  const answers = solve() === null ? assigned.map((w) => w.a) : null;
  return { answers, nodes };
}
