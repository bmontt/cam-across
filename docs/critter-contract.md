# Critter contract: the little crossword guy

One character, drawn in the glyph style of the site, with a small accessory that matches the
palette of the day. Two modules, two data files and one interface:

```
solver.js ──(window CustomEvent 'cam:*')──▶ critter-brain.js ──(play(name, target))──▶ critter.js
                                              decides WHEN / WHAT        draws HOW (glyph cells on a canvas)
                                                                                 │ body: character.js
                                                    data-palette ──▶ accessories.js ┘ accessory of the day
```

## 1. Game events (fired by `public/js/solver.js`)

All on `window`, as `CustomEvent('cam:<name>', { detail })`. The brain only listens; it never
changes game state.

| Event | detail | When |
|---|---|---|
| `cam:load` | `{ date, size, weekday, solved }` (`size` is 5) | a puzzle is shown |
| `cam:type` | `{ cell, letter, row, col }` | a letter is typed |
| `cam:erase` | `{ cell }` | backspace |
| `cam:word` | `{ entry, dir, n, cells }` | an entry becomes full (not necessarily correct) |
| `cam:select` | `{ entry, dir, n, cell }` | the cursor or the clue changes |
| `cam:check` | `{ kind, wrong }` | Check is used (`kind`: letter, word or puzzle) |
| `cam:reveal` | `{ kind }` | Reveal is used |
| `cam:scroll` | `{ list: 'A', top, max }` | the clue scroller scrolls |
| `cam:pause` / `cam:resume` | `{ auto }` | the timer pauses or resumes (`auto`: the tab was hidden) |
| `cam:solve` | `{ secs, clean, streak }` | the puzzle is solved (the celebration runs about 1.5 s, then the result card appears) |

Idle time is not an event: the brain measures the gap since the last event.

## 2. Brain to body API (`public/js/critter.js`)

```js
export const ANIMATIONS   // name -> { ms, targets: ['board'|'cell'|'rail'|'cluescroll'|'cluebar'|'bar'] }
export function play(name, target = {})  // -> Promise<void>, resolves when the animation is over
export function busy()                   // -> boolean, true while an animation runs
export function cancel()                 // stop now (pause, solve, page leave)
```

`target` is `{ cell }` (board index, 0 to 24) or empty. The body finds the page itself: `#board
.cell` (`data-i` 0 to 24, black squares are `.cell.black`), `#clueScroll` (one scroller with the
lists `#across` and `#down`), `#rail`, `#cluebar` with `#cbWrap`, and `.bar`. `play` reads the
palette id from `document.documentElement.dataset.palette` when the animation starts, so the lab and
a palette preview change the accessory at once.

### Animations

The tier is the brain's. The body implements each name in 4 s or less.

| Name | Tier | What the body draws |
|---|---|---|
| `peek` | common | rises from behind the bottom edge of the board like a tile over a wall, looks left and right, ducks |
| `wave` | common | hops from the side onto the bottom edge of the board and rocks hello |
| `boop` | common | hops along the row to the tile `target.cell` and bumps it with its corner; the drawn copy of its letter jiggles (drawn, not real) |
| `tickle_rail` | uncommon | hops up beside `#rail`, each landing twangs the line, then it plucks the line and lets go; the line jiggles on the overlay. Without a rail (touch layout) it hops along the clue bar and jiggles its text |
| `scroll_tease` | uncommon | stands on the bottom edge of `#clueScroll` and tugs: the rows slide on the overlay, the list never scrolls. Without the list it tugs the clue bar text |
| `stamp_block` | uncommon | turns into the black square, hops onto an empty tile (a corner first) and stamps a faint black square on it, hops off sheepishly, turns back and wipes the stamp |
| `steal_letter` | rare | hops onto `target.cell`, wears the drawn letter on its face, scampers off and sneaks it back |
| `nap` | rare | on the clue bar it yawns, tips over onto its side and sleeps (`z Z z`); runs up to about 8 s and wakes about 1 s after the next `cam:type` |
| `juggle` | rare | juggles three small glyph tiles (`◆ ┼ ∘`, three colours of the palette) over its head at the bottom of the board |
| `conga` | legendary | three small letter tiles C · A · M hop along the free band of the header; where the header has no clear band (a phone) it plays `wave` |
| `bow` | legendary | after `cam:solve`, hops up, bows, confetti of `◆` |

### Sizes

One board tile (`#board .cell` width: about 107 px on a desktop, 68 px on a phone) sets every
length. The body is 0.72 tiles wide and 0.86 tiles tall; the engine clamps it to 1.3 tiles tall and
1.2 tiles wide, and to the height of the clue bar where it works there. An accessory is drawn in the
same cells, so it adds to the height above the body but never to the width of the body. The mini tiles
of `juggle` are 0.36 of a body, those of `conga` fit the free band of the header.

## 3. The character

### 3.1 Anatomy on the glyph grid

He is a crossword square that came alive, made of cells. A cell is 1 unit wide and 1.2 units tall
(`CELL_ASPECT`). The body is 7 columns wide (`BODY_COLS`); rows are counted from the top rim.
`character.js` holds the cells as data, in three poses that the engine picks from the squash of a hop
(`poseFor(sy, plated)`): `squash` (6 rows in all), `idle` (7) and `stretch` (8).

| Cell | Letter in the pose map | Drawn as |
|---|---|---|
| rim corner | `X` | `┼` in the rim colour on a lit cell |
| rim along the top and bottom | `-` | `╌` |
| rim down the sides | `|` | `╎` |
| lit cell with a dot | `.` | a lit cell with `·` |
| plain lit cell | `,` | a lit cell |
| foot | `K` | a black square (two feet of two cells under the bottom rim) |

The lit cells shade in three steps from the top left (light) to the bottom right (darker), so the depth
grammar of the ASCII engine shows in the cells and not in a gradient. Every glyph is drawn as rectangles
that sit on whole device pixels while he stands still, so he is crisp at a pixel ratio of 1, 2 and 3.

The face is not in the map. The engine draws it live on named cells of the pose (`face`):

- `eyes`: two cells (a block each; a thin bar when he blinks; `sleep`, `yawn`, `effort`, `surprise` and `sly` change them), they look left, right, up and down by moving inside their cells;
- `mouth`: one cell, a different mouth for each mood (`happy`, `joy` with cheeks, `sly`, `effort`, `surprise`, `sleep`, `yawn`, `sheepish`);
- `num`: the clue number `1`, in the rim colour;
- `plate`: the 3 × 2 cells of the plate that carries a letter in `steal_letter`, in place of the mouth.

The arms are glyphs beside the body at the row `arm`: `╌` at rest, `╎` one row higher when he is glad
(`joy`, `effort`, `surprise`). Asleep he lies on his side (the whole figure turns a quarter) and his face
stays upright.

His shape never changes. The palette of the day gives the colours: the tint of the lit cells and the
rim come from the first accent (`--a1`, `PALETTE[0]` of `ascii.js`), the black squares and the page tones
from `--block`, `--paper`, `--fg` and `--glyph`, read when the animation starts, so he reads in light and
dark. In `stamp_block` the lit cells turn to the black of a black square and the rim turns light.

### 3.2 Accessories

`accessories.js` is one table: `ACCESSORIES[paletteId]` is an `Accessory` or `null`. A `null` is a bare
head and has a comment with the reason beside it (today no palette needs one). `accessoryOf(id)` is
the lookup; an unknown id gives `null`.

```js
{ name: 'Santa hat', at: 'top', art: ['  2  ', ' 111 ', '11111', '22222'],
  colors: { 1: 'a2', 2: 'white' }, dx: 0 }
```

- **Art.** Rows of equal width. A digit is a solid cell in the colour that `colors` gives it (with a thin
  outline on its free sides, so a white cell reads on a white page). `.` `o` `*` `+` `-` `|` draw the
  glyphs `· ∘ ◆ ┼ ╌ ╎` in that colour. A space is empty.
- **Colour roles.** `a1` to `a4` are the accents of the day (`--a1` to `--a4`), `fg`, `paper`,
  `block`, `white` and `ink` are the page's. A glyph without an entry in `colors` is `ink`.
- **Anchor.** `at` is one of the places in `ANCHORS` (`character.js`): `top` (the row above the top rim,
  the bottom middle cell of the art on the middle column), `brow` (the middle of the art on the second
  row, for headphones), `neck` (the top middle of the art on the bottom rim, for a scarf) and `hand`
  (the bottom left of the art beside the right arm). `dx` shifts the art by whole columns.
- **Limits.** At most `ACCESSORY_MAX` cells (16, about a quarter of the figure with its arms and hat), and
  never on an eye in any pose. A held thing rises one row with the raised arm. Nothing in the art spells a
  word of three letters or more.
- **Following the body.** `wearCells(accessory, pose, raised)` gives the cells in body coordinates for the
  pose of the frame, so a hat squashes, stretches, leans, lies down and bows with him in every animation.
- **Adding one.** Add an entry to `ACCESSORIES` with a name that no other accessory has. `test/character.test.js`
  checks the entry for every palette id, the limits, the anchor, the colours and the eyes. The lab
  (`?lab=on`) shows the name of the accessory of the palette on the page.

### 3.3 Rules for both

- **Never affects the game.** An overlay canvas with `pointer-events: none`. The body never moves
  focus, calls game functions or changes DOM the game owns (no class or text changes on tiles, rail
  or lists). "Messing with" things is drawn on top, as a copy.
- **Never cut by the window.** The engine keeps the whole figure, with its arms, its hat and what it
  holds, at least 3 px inside the left, right and top edges of the viewport.
- **Never blocks.** No animation while `cam:pause` is active or while a page transition runs
  (`.ascii-overlay` canvases exist). Everything is cancelled at once on `cam:solve` (except `bow`),
  `cam:pause` and `pagehide`.
- **Off under `prefers-reduced-motion: reduce`.**
- **Forms and leaves.** In 230 ms he assembles from drifting glyphs (`· ∘ ╌ ┼`), and he dissolves into
  them in his last 230 ms (`peek` rises from behind the board edge instead). When he forms and when he
  dissolves, `cam:critter` fires (section 3.4). Every pose is a function of the scene time: he squashes
  before a hop, stretches in the air, lands with a wobble and leans into his way.
- **Cheap.** One canvas, only while an animation runs; nothing runs when idle. The canvas has the
  pixel ratio of the screen (up to 3).
- **The body's canvas has the class `.critter`, never `.ascii-overlay`.** The brain reads
  `.ascii-overlay` as a page transition in progress and stays quiet while one exists.
- **`bow` finishes within about 1.45 s**, because the result card appears about 1.5 s after the
  solve. Any other animation stops as soon as `#doneModal` is visible.
- **`ANIMATIONS[name].ms` is an upper bound** for information; the brain does not schedule on it.
- **No dependence on the page.** Nothing else may listen to or require `cam:critter` or the ambient
  field for the game to work.
- **z-index 85**: above the board and the transition overlays (80). No animation plays while the
  result card (modal, z-index 60) is visible; `bow` plays in the 1.5 s before it appears.

### 3.4 The `cam:critter` event

`window` gets `CustomEvent('cam:critter', { detail: { phase, name, x, y } })`:

| Field | Value |
|---|---|
| `phase` | `'enter'` when he starts to form, `'leave'` when he starts to dissolve (also when the animation is cancelled, so the two always pair) |
| `name` | the animation (`peek`, `boop`, ...) |
| `x`, `y` | viewport pixels of the point where he forms or dissolves (the middle of the body; the board edge for `peek`) |

A listener (for example the ambient field) may react to it; the game and the engine do not wait for
one.

## 4. Brain rules (`public/js/critter-brain.js`)

Times are for a mini that takes about a minute to solve. The values live in `CONFIG`.

- **Pool.** Tiers common (weight 60), uncommon (28), rare (10), legendary (2). `bow` is never drawn
  at random.
- **Rare and earned.**
  - The first appearance comes after 40 s of active play on a visitor's first day, and after 15 s on
    later days. Paused time does not count.
  - At most one appearance per 60 s, except the solve combos.
  - The chance per 1 s tick is 0.0015, plus 0.00002 for each second of active play (up to 90 s),
    plus 0.0002 for each visit (up to 20). That is about 1 mini in 20 on a first visit and about 1
    in 5 after ten visits. No random roll happens once the puzzle is solved.
  - Unlocks grow with visits (`v`), seconds of active play on the page (`a`) and distinct animations
    seen (`d`): uncommon `v >= 2` or `a >= 45`; rare `v >= 3` and `a >= 30`; legendary `v >= 6` and
    `a >= 30` and `d >= 4`. An animation not yet seen is three times as likely.
  - A visit is a page load; the discovery log is stored in `localStorage` under
    `camacross:v1:critter`.
- **Combos** (each has its own cooldown; the spacing and first-day gates apply except to `priority`):

  | Pattern | Animation | Cooldown |
  |---|---|---|
  | 4 different entries filled within 12 s | `juggle` | 120 s |
  | 5 erases in a row within 6 s | `steal_letter` on the last cell | 90 s |
  | the clue scroller goes top, bottom, top within 6 s | `scroll_tease` | 60 s |
  | 20 s idle with the puzzle unsolved | `nap` | 120 s |
  | the letters C, A, M typed in three consecutive cells (across or down) | `wave` on the last cell, and the found-it counter | 60 s |
  | the same word checked twice within 60 s | `peek` | 90 s |
  | the fifth distinct entry filled (the halfway mark of a mini) | `boop` on the last typed cell | 300 s |
  | Reveal used | `stamp_block` | 120 s |
  | clean solve | `bow` (priority) | none |
  | clean solve under 60 s on a streak of 3 or more | `conga` (priority) | none |

  The scroll combo needs an overflowing list, so it is rare on a desktop. A random `nap` needs 10 s
  of idle time; `boop` and `steal_letter` need a typed cell.
- **Discovery log.** The brain remembers which animations a visitor has seen, so that the
  legendary ones feel earned. `window.camCritter = { seen(), force(name) }` is for the console:
  `seen()` returns the counts, `force(name, target?)` plays one animation now.
- **Pure core.** `decide(state, event, now, rand) -> { name, target } | null` has no DOM and no
  clock; the random source is passed in. Tests are in `test/critter-brain.test.js` and run under
  `node --test`.
