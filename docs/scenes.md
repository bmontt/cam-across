# Scenes

Every palette of the day has a scene: a stylised place of glyph cells behind the page, fixed to the
viewport and drawn as one picture over the whole viewport, around the content, richest in the header band
at the top. Every scene is a full-page scene (`fullPage: true`). The engine keeps the page below the band
calm with a contrast ceiling that it owns (see "The calm level"). A scene carries no character: the one
character of the site and its accessory for each palette are defined centrally (`docs/critter-contract.md`).
Scenes are seen from the side: a vast, wide view in depth layers that drift at their own speeds (see
"Depth layers"); three scenes (`presidents-day`, `mood-world`, `mood-puzzles`) are one picture across the page without layers. This file is
the authoring guide. The typedefs in the code are the source of truth for the interface; this file says how
to use them.

## Where things live

| Path (`public/js/`) | What |
|---|---|
| `ambient.js` | The engine: the fixed canvas, grid, clock, mask, presence by depth, static layers, depth layers, colours, particles, the scene switch, the frame rate, the calls into a scene. The typedefs `Layer`, `SceneCtx`, `Particles`, `Scene`, `Lift` and `Rect` are at its top. |
| `ambient-field.js` | The WebGL renderer (one shader for the screen's own cells, one that lays the depth layers under them), the glyph atlas and `GLYPHS`, the characters a cell may show (the digits 0 to 9 are in it). |
| `ambient-field-2d.js` | The Canvas 2D renderer with the same interface, used where WebGL is missing. A scene does not know which one draws it. |
| `scenes/<palette-id>.js` | One scene per palette id, named after it. It default-exports one `Scene` object. |
| `scenes/index.js` | Maps a palette id to its scene (`sceneFor`). A palette without a scene gets the field. |
| `scenes/field.js` | The default crossword field, the scene of `mood-puzzles`: a full-page scene. |
| `scenes/mood-music.js`, `scenes/christmas.js`, `scenes/day-harbor.js` | Three scenes made of depth layers to copy from (see "Depth layers"). All scenes but three are made of layers. |
| `scenes/depth.js` | The model of depth layers: the strip a layer paints into, the depth cues, the bake into byte planes, the live cells. Shared by the engine and both renderers. |
| `scenes/kit.js` | Helpers: `clamp`, `smooth`, `plot`, `picture`, `eachLive`, `xOf`, `yOf`, `colAt`, `rowAt` (none allocates), and for layers `wrapNoise`, `baseRow`, `unit`, `scatter`, `ridge`, `ground`, `skyline`, `treeline`, `haze`, `stars`, `celestial`, `erase`, `sprite`. |

A scene file imports at most `../ascii.js`, `../palette.js`, `./kit.js` and `./depth.js`, touches no DOM at import
time, and keeps its state in module variables that `init` sizes.

## The scene

`Scene` needs `id` and `paint(layer, ctx)`. The rest is optional: `fullPage`, `layers`, `init`, `date`,
`paintStatic`, `staticEvery`, `still`, `lift`, `light`, `particles`, `react`, `busy`. The engine clears the `Layer` before every `paint`, then calls `light`,
steps the particles, and turns the layer into two byte textures for the renderer. `paint` runs on every
frame over every cell, so it does simple maths and allocates nothing; precompute per column and per row
in `init`. `init` runs when the cell grid changes, not after a solve, and never resets a flourish.

### Colour

Each cell has a height and a palette coordinate, and may carry an explicit glyph.

- `amp` (0 to 1) is the height. It picks the ramp glyph (`·` `∘` `╌` `┼` `◆`) and takes the light.
- `hue` is the palette coordinate: flat bands for the four accents of the day. `ctx.hues` holds the
  four exact values (.2, .5, .7, .9).
- `ink` is the alpha of an explicit glyph in the fog ink (the page's glyph colour). `tint` moves it
  from the fog ink to the full accent of its `hue`. Both are eased: .3 shows as .63, .5 as .86.
- `hot` is the one crest channel: white-hot in the dark theme, a deep version of the accent in the
  light theme. Use it for suns, stars, lamps and sparks.
- `layer.put(c, r, glyph, ink, tint, hot)` sets an explicit glyph; `plot` and `picture` in the kit set
  the `hue` as well. A particle sprite may return its own hue as a fifth element.

Most cells stay in fog (low `amp`, ink only), a few are lit, crests are rare. Show at least three of the
four accents. The scene must look designed in both themes: check `ctx.dark`.

### Geometry

The canvas covers the viewport on every page and never takes pointer events. The cell grid keeps the
pitch of the logo's tiles (four cells to a square) and is anchored at the top left, so the band is the
same on every page. What a person reads or uses is kept clear of cells: the logo, the timer and
controls, the dateline and the text of a page, the board and its gaps, the pause screen, the clue
list, the clue bar, the phone's dock, the archive's months and key, and the About column and stage. The
mask keeps a strict clear of 4 px around each element (and up to half a cell more, see "Scrolling") and then dissolves into a feather: about 36 px
around content (20 px on a phone) and 14 px around the header's controls (10 px on a phone), so the band
stays dense between them. In the feather an ordered (Bayer) dither thins the cells while their alpha
and, for ramp glyphs, their height rise together. The contour wobbles with a stable noise, so it is
irregular. The noise and the dither are fixed to each box, not to the screen, so the edge keeps its
shape when the box moves. The vignette of presence starts inside the feather and ends 72 px past it.
The mask is computed when the layout changes, when a menu opens and while the page scrolls (see "Scrolling").
`ctx.open(c, r)` gives the smooth feather field (0 over content, 1 outside it), not the dithered cover.
The result card, the toast and the menus are opaque and sit above the canvas, so they need no mask.
A line of text that is clipped for screen readers has no box and is not masked.

These parts of `SceneCtx` mean the same for every scene:

- `ctx.top` and `ctx.bottom` are the first and last rows that lie wholly in the band.
- `ctx.fade` is the first row where the lower edge of a scene without `fullPage` thins cells; a full-page scene has no such edge.
- `ctx.free` holds up to three rectangles of cells that no content covers in the band, biggest first
  when they are made. Compose the centrepiece into `ctx.free[0]`: on a desktop it is the long strip
  under the controls, on a phone the free left part. The array and its rectangles are the same objects
  until the grid changes (a resize) or content moves onto a rectangle by more than a cell; then they
  change once. The result card, the toast and a shift of a cell or two never change them.
- `ctx.open(c, r)` says how free one cell is, `ctx.toCell(x, y)` converts canvas px to a cell. `xOf`,
  `yOf`, `colAt` and `rowAt` in the kit convert the other way.

A scene without `fullPage` sees only the band and its soft edge (its `ctx.rows` and `ctx.height` end
there); every scene of the site sets `fullPage: true`, and this file describes that case.

### Full-page scenes

A scene with `fullPage: true` fills the whole viewport. Its layer, `ctx.rows` and `ctx.height` cover the
page, and the engine gives it this layout (all in cells, recomputed when the layout changes):

| Property | Meaning |
|---|---|
| `ctx.page` | `{c0, c1, r0, r1}`: the first and last column and row wholly inside the canvas (`r0` is `top`). |
| `ctx.ground` | A row near the bottom for a ground line, above the phone's dock where there is one, with room under it for a foreground. |
| `ctx.margins` | `{left, right}`: the free columns beside the content, from the first row clear of the header controls to the last row above the dock. `left` starts at column 0, `right` ends at the last column. A margin with `c1 < c0` is empty (a phone has none). |
| `ctx.content` | The bounding `Rect`s of the masked content below the header, nearby boxes merged, biggest first, at most eight. The cells in them are hidden. Frame them: hills behind them, a skyline beside them. |
| `ctx.spans` | `{at, c}`: the runs of live cells in each row. Row `r` has the runs `at[r]` to `at[r + 1] - 1`, each from column `c[2k]` to `c[2k + 1]`. Loop over these, or call `eachLive(ctx, r0, r1, fn)` of the kit, and never over all cells. |
| `ctx.layout` | A counter that moves when the grid, the content, the margins or the ground change. Lay out again when it differs from the value you saw. It waits for a scroll to stop. |

`init` runs when the grid changes. A scene lays out its page from the contract when `ctx.layout`
changes, in `paintStatic` and `paint`. Hold on to what the page needs (pine positions, boat rows) in
module variables, not in the layer.

**Static layers.** Most of a full-page picture does not move. `paintStatic(layer, ctx)` paints it
once into a layer that the engine keeps; `paint` then starts from a copy and draws only what moves.
The engine paints the static layer again when `ctx.layout`, `ctx.dark` or the date changes, and every
`staticEvery` seconds (a slow tick, for what changes over minutes: the sun, the settling snow, a
drifting dark square). It reads no reaction state. Under reduced motion both run once.

**Presence by depth.** The engine keeps the page calmer than the band so that it never competes with
the puzzle: full presence in the band, about 60% in the rest of the page, falling to about 37% in a
vignette toward the content. A reaction lifts the page toward full presence for a moment: a solve to
full for about 2.5 s, a finished entry to 55% for a moment (`ctx.surge`). A scene moves a region to
another presence with `lift(ctx)`, which returns `[{r0, r1, c0?, c1?, to}]`: `to` may be above the
page's presence (the ground strip: `[{r0: ctx.ground, r1: ctx.page.r1, to: 0.8}]`) or below it (a
region that should be fainter still). The engine holds `to` between .1 and .85 and feathers the edge
over three cells. Fog cells stay at 1.25:1 or less in the quiet page.

**The calm level.** Below the band the engine, not the scene, holds the loudest glyphs of the page to
one ceiling, after the scene has drawn and for static and moving cells and particles alike. For each
cell it works out how far its solid pixels would stand from the page in luminance (the ink of the
cell, its accent, its crest and the light on it, for the theme in force, scaled by how much of its
cell the glyph inks, so a block is held lower than a dot). If that is over the ceiling (a contrast
ratio of 3.3 in the light theme and 10 in the dark theme, set by the loudest scene, Presidents' Day) the
cell's cover is lowered to it, and its accent, crest and light are thinned by the share that it was over.
A cell under the ceiling is not touched, so a scene that is quiet already stays as it is. The ceiling
holds fully beside and below the content and eases off by 40% toward the left, right and bottom
edges of the page and wherever a scene lifts a region up. It is nothing in the band. A solve lifts the
page to full presence and the ceiling goes with it. A scene needs to do nothing for it; it must not
dim its own glyphs a second time to be quiet, only to compose.

**The static layer is current.** The engine paints it again at the load of a puzzle and at the solve
(the next frame), and each time `ctx.solved` has moved by a quarter or has settled at 1, so
`paintStatic` may read `ctx.solved` (0 to 1) and show a solved resting state in it.

**Budget.** At 2005 by 1100 the grid has about 45,000 cells. Keep scene and engine under 2 ms a frame
at rest with WebGL and 4 ms with Canvas 2D, at 30 fps: put what does not move in `paintStatic`, loop
over live cells only, keep moving things to a few hundred cells (lanes, crests, boats, lamps), cap
particles at about 200, allocate nothing in `paint`. A reaction may cost more for its 1.5 to 3 s.

### Reactions and the solve moment

`react(kind, detail, ctx)` receives what the game sends, as a modulation that is over in about 1.5 s.
Return true from `busy()` while one animates, so the engine draws at up to 60 frames a second.

| Kind | Detail |
|---|---|
| `type` | `x`, the canvas px of the typed column; `letter`, the letter the player typed (`A` to `Z`). It is the player's own keystroke, not an answer, so a scene may show it. |
| `word` | `dir`, `'A'` or `'D'`: an entry is full. |
| `check`, `reveal` | none |
| `pause`, `resume` | The engine already dims and slows (`ctx.calm`). |
| `solve` | The big moment: the signature flourish, 2 to 3 s, then a richer resting state that stays (`ctx.solved` rises to 1). |
| `critter` | `phase` (`'enter'` or `'leave'`), `x`, `y` in canvas px. |
| `load` | The puzzle opened; `ctx.solved` is already set. |

The result card leaves the top band clear (its backdrop starts below the band), so the solve flourish
plays in full view above it. A scene does not need to react to the card. A full-page scene may use the
whole page at full strength for the 1.5 to 3 s of a reaction: the engine lifts the presence.

### Rules

- Never spell a puzzle answer or clue. Allowed: the holiday's or theme's own words, `CAM`, `ACROSS`,
  `DOWN`, the weekday and month of the date (`date(date, ctx)` gives it), and the letters the player
  types. `test/scenes.test.js` checks every scene file against every answer of every puzzle.
- Calm at rest: fog at about 1.25:1 against the page or less, sparse brighter cells, nothing blinks,
  nothing moves faster than a slow drift except short reactions and small particles. The scene never
  reduces the legibility of the timer, the controls or the dateline.
- Alive at rest: something drifts across the width, a second look a minute later differs, and a rare
  event (a shooting star, a flock) comes every 30 to 90 s. A full-page event may cross the whole page.
- Reduced motion: `ctx.still` is true, there are no particles, and the engine draws one frame. Give
  `still` a good static frame, or let `paint` check `ctx.still`.

## Depth layers

A layered scene is a place seen from the side: a stack of 4 to 6 depth layers, back to front, each painted
once into its own wide strip of cells and laid over the others every frame, each shifted sideways by its own
offset. The farthest layer drifts slowest and the nearest fastest, so the world pans slowly and endlessly
past the page. Set `layers` on a full-page scene; the scene keeps its `paint` for what lives on the screen
itself (a shooting star, a gust) and its `particles`, `react`, `light`, `lift` and `busy`.

### The model

- **Strip.** A layer paints into a `Strip`: a `Layer` that is `period` cells wide and as tall as the page,
  whose column wraps (`put(c, ...)` with `c` beyond the period lands at `c mod period`), with a body
  channel `solid`. The period is the width where the picture repeats. It is at least one and a half screens,
  a multiple of 4, and a layer may ask for more with `period`. Everything a layer draws wraps with it, so the
  seam is invisible; use `wrapNoise` and the helpers below, which wrap.
- **Body and opacity.** A cell with `solid` above 0 is a body: it hides every layer behind it, and washes its
  cell in the accent of its `hue` (strongest for `solid` near 1; .1 to .3 reads as a tinted silhouette in
  both themes). A cell with a glyph and no body shows over what is behind it. So a nearer layer's
  silhouette is opaque, and a lamp post or a mast (a glyph column) is not.
- **Drift.** A layer moves by `ctx.time x 18 px x speed` (css px), taken in whole device pixels, with the
  speed by default `.02 + .98 x depth^2`: the foreground (depth 1) crosses a 2005 px window in about two
  minutes, a layer at depth .5 in about seven, the sky (depth 0) hardly moves (.4 px a second). The offset
  depends on time only, so it stays smooth at any frame rate. Under reduced motion `ctx.time` stands still
  and nothing drifts. `?t=<seconds>` starts the scene clock there (for a check of the seam).
- **Depth cues.** The engine pales a far layer by its `depth`: ink `.42 + .58 d`, accent `1 - .75 (1 - d)^1.4`,
  crest `ink^2`, body `.55 + .45 d`. A layer paints at full strength and the cues do the rest, so the same
  helper call is pale far away and strong near.
- **Pixels.** The strips are made of the same cells as the page's own: the same glyph atlas, cell size and
  font metrics, drawn at device pixels (WebGL samples the layer at the pixel plus the offset; Canvas 2D
  rasterises each layer once into an offscreen canvas of device pixels and copies it at a whole-pixel
  offset, twice for the wrap). Nothing is scaled. A resize or a change of pixel ratio paints the strips
  again.
- **After compositing.** The keep-clear mask, the feather, the calm level, the presence by depth and the
  vignette, `lift`, and the solve surge apply to the finished picture, so no cell of any layer lies
  inside content (the pixels of the canvas inside it are 0). The calm level cannot know where on the
  screen a drifting cell will be, so a layer takes the presence and the calm of the open page in its row.

### The interface

```js
layers: [
  { id: 'sky', depth: 0, paint(strip, ctx) {}, live(live, ctx) {} },
  // id, depth 0 (far) to 1 (nearest), paint, and optionally:
  //   speed   drift against the foreground (default from depth)
  //   period  the least width of the strip in cells
  //   every   seconds after which the strip is painted again (a slow tick)
  //   live    every frame: put the cells that move or change
]
```

`paint(strip, ctx)` runs when the layer must be painted: the grid, the layout, the theme, the date or the
solve step changes, and every `every` seconds. It starts from an empty strip, draws the whole layer with
`strip.put` / `plot` / the helpers, and must be deterministic: seed every random choice with `cellRand`, so
that a date always draws the same picture. `ctx` is the usual `SceneCtx`, with `ctx.time` current.

`live(live, ctx)` runs every frame on a second strip of the same shape: the cells it puts replace the glyph
of the layer's cell (the body stays) and go back to the painted cell on the next frame. It is how a window
lights, a lamp glows, a boat bobs and a ferry crosses without painting the layer again; only the rows it
touches go to the renderer. Keep it to a few hundred cells. Cells of `live` move with the layer and hide
behind nearer layers, which is what an actor of that layer should do. An actor of the screen (a bird in
front of everything, a falling flake) is a particle or a cell of `paint(layer, ctx)`.

A `Strip` has `period`, `rows`, `amp`, `hue`, `glyph`, `ink`, `tint`, `hot` and `solid` like a `Layer`,
`put(c, r, glyph, ink, tint, hot)` (the column wraps), `fill(c0, r0, c1, r1, solid, hue)` for a body,
`x(c)` (the canvas px of column `c` as it is now) and `col(x)` (the column under canvas px `x`), which turn
a layer cell into a place on the screen for a reaction.

### The helpers (`scenes/kit.js`)

They run when a layer is painted, wrap at the period, and are seeded.

| Helper | What it draws |
|---|---|
| `baseRow(ctx, depth)` | The row where a layer of this depth stands (see the vertical layout). |
| `unit(ctx)` | The scale of a feature: 1 on a 2005 x 1100 page, .7 at 1280 x 800, .55 on a phone. |
| `wrapNoise(x, period, seed, size)` | Smooth noise 0 to 1 that repeats exactly at `period`. |
| `ridge(strip, ctx, o)` | Hills or mountains: a crest from noise, a wash that thins down the body, a texture of glyphs that thins to a floor, never an empty stretch. Returns the crest row of every column. |
| `ground(strip, ctx, o)` | A nearly level `ridge`: a lane, a quay, water (give it `edge: '~'` and wave `glyphs`). |
| `skyline(strip, ctx, o)` | Buildings with roofs (flat, pitched, spire, stepped), antennas and windows. Returns the lit windows (`[c, r, ...]`) for `live`, and the buildings. |
| `treeline(strip, ctx, o)` | Firs or round crowns on a ridge or at one row, with snow. Returns the trees. |
| `haze(strip, ctx, o)` | Wisps of mist in some rows, to soften where a layer meets the one behind it. |
| `stars`, `celestial` | Stars, and a sun or moon with a halo. |
| `scatter(strip, seed, min, max, fn)` | Calls `fn(c, n, rnd)` along the strip at seeded spacings: for things that must not touch. |
| `sprite(strip, ctx, c, r, rows, o)` | Rows of characters with a body under them, so the shape hides what is behind. |
| `erase(strip, c0, r0, c1, r1)` | Clears a rectangle, for a shape drawn over what is under it. |

### The vertical layout

The page is tall and the content sits in its middle, so a picture is read in the top band, in both
margins and in the strip along the bottom. A layer stands on its base row, `baseRow(ctx, depth)`: from
`ctx.bottom + 4` (far) to `ctx.ground` (nearest), `far + (ground - far) x depth^1.3`, so that every layer
shows in a margin, closer together near the top as in a receding plane. Where a page has no margins
(a phone) the far layers stand in the band and the near ones in the strip above the dock. In rows (about):

| Window | Cells | Band bottom, ground | Depth .12, .2, .4, .62, .82, 1 | `unit` |
|---|---|---|---|---|
| Wide desktop 2005 x 1100 | 286 x 161 | 14, 148 | 26, 34, 57, 88, 118, 148 | 1.0 |
| Desktop 1280 x 800 | 183 x 115 | 14, 104 | 23, 29, 44, 64, 84, 104 | .7 |
| Phone 375 x 812 | 53 x 116 | 10, 67 | 4, 5, 7, 61, 64, 67 | .55 |

At 1280 a margin is about 9 cells wide and the layers show in it as a narrow stack, with the whole band
and the strip along the bottom. On a phone only the band (sky, the far layers' tops, the highest things)
and the strip above the dock (the nearest layers and the foreground) show, with slivers between them,
which is right: the same code draws them. A layer's body fills from its crest down to the strip's last
row, so a layer is never cut off at the foot.

### The art rules

- **One camera.** Everything stands on a ground, hangs from something, flies or falls. Nothing is seen
  from above: no map, no floor plan, no table top. A subject that is abstract is a place seen from the
  side with the subject's objects in it as buildings, signs, machines and people.
- **Overlap.** Each layer's tops rise in front of the lower part of the layer behind; its body is filled
  (a wash, a texture, a slope, a snowfield, water) down to where the next layer covers it, so that from the
  band to the bottom edge the margins are one continuous receding ground. No flat empty gap.
- **Scale grows with nearness.** Near firs are 2 to 3 times the mid ones; a near house, mast, crane or
  lamp post rises through a third to a half of the margin (about 40 rows at 2005 x 1100); far things are
  small and pale.
- **No visible repetition.** Wide periods, varied sizes and spacings; the same ship or house is never on
  one screen twice.
- **A rich band, a readable foreground.** The band holds the sky objects and the highest tops; the strip
  along the bottom holds the strongest glyphs of the picture (use `lift` for it).
- **Accents and calm.** Show all four accents. The engine owns the calm beside the board: do not dim
  your own glyphs a second time.

### A worked example

```js
import { cellRand } from '../ascii.js';
import { plot, baseRow, unit, ridge, ground, skyline, stars } from './kit.js';

const BLUE = 0.2, ROSE = 0.5, OCHRE = 0.7;
let panes = [];

export default {
  id: 'example',
  fullPage: true,
  layers: [
    { id: 'sky', depth: 0, paint: (strip, ctx) => stars(strip, ctx, { r0: ctx.top, r1: baseRow(ctx, 0.2), density: 0.03, seed: 1, ink: 0.4, hue: BLUE }) },
    { id: 'hills', depth: 0.2, paint: (strip, ctx) => ridge(strip, ctx, { base: baseRow(ctx, 0.2), height: 20 * unit(ctx), size: 36, seed: 2, ink: 0.4, hue: BLUE, tint: 0.7, solid: 0.14, fade: 30 }) },
    {
      id: 'town', depth: 0.6,
      paint(strip, ctx) {
        const crest = ground(strip, ctx, { row: baseRow(ctx, 0.6), bumps: 4, seed: 3, ink: 0.5, hue: ROSE, tint: 0.6, solid: 0.2, fade: 34, glyphs: '.,·' });
        panes = skyline(strip, ctx, { base: crest, seed: 4, width: [10, 16], height: [8, 16], gap: [3, 12], ink: 0.55, hue: ROSE, tint: 0.8, solid: 0.22, window: { hue: OCHRE, lit: 0.5, pitch: 3 } }).windows;
      },
      live(live, ctx) { // a window goes dark now and then
        for (let k = 0; k < panes.length; k += 2) if (Math.sin(ctx.time * 0.05 + cellRand(panes[k], 7) * 6.28) < -0.2) plot(live, ctx, panes[k], panes[k + 1], '·', 0.4, ROSE, 0.4);
      },
    },
    { id: 'road', depth: 1, paint: (strip, ctx) => ground(strip, ctx, { row: ctx.ground, bumps: 1, seed: 5, ink: 0.6, hue: BLUE, tint: 0.6, solid: 0.28, fade: 12, texture: 0.8, glyphs: '.,·:=' }) },
  ],
  lift: (ctx) => [{ r0: ctx.ground, r1: ctx.page.r1, to: 0.8 }],
  paint() {},
};
```

### Converting a scene

1. Choose the place and seen from the side. List its layers back to front: sky, far, middle, near,
   foreground (4 to 6), with the base `depth` of each (about 0, .12, .35, .6, .8, 1).
2. Move the picture into `layers`: one `paint` per layer with the helpers; the tops of each layer must rise
   in front of the layer behind, and each body must reach the foot. Size features by `unit(ctx)`.
3. Put what changes in `live` (windows, lamps, boats, beams), not in a repaint; keep the cell lists the
   painting returns in module variables, reset at the start of each `paint`.
4. Keep `react`, `busy`, `particles` and `lift`. Reactions that need a place read `strip.x(c)`; a ring on
   water uses `strip.col(x)`. Remove `character`, `paintStatic` and `staticEvery`.
5. Check light and dark, WebGL and `?renderer=2d`, 2005 x 1100, 1280 x 800 and 375 x 812, with `?t=0`,
   `?t=600` and `?t=3000` for the seam, and `?lab=on` for the reactions. Put the new scene's name in the
   table below.

## Scrolling

The content moves under the fixed canvas, so the mask must follow it at once. The scroll handler computes
the mask again before the next paint (it does not wait for a frame) and draws. Nothing grows, shrinks or
settles back: the edges stay as they are while the page scrolls. Each box is moved onto the lattice (by
half a cell at most) and grown by half a cell at its top and bottom, so it still holds its element, and
the wobble of its contour and the dither of its feather are reckoned from its own top row. So the soft
edge of a box moves with it, a whole cell at a time, and keeps its shape. (Until 2026-12 every box grew by
the distance scrolled and shrank back when the page stopped, so the edges frayed on every scroll.) The
free rectangles, the margins and the `ctx.layout` counter do not change while the page scrolls (they
wait for 150 ms of stillness), and the scene is never blank. Pixels of the canvas inside a box that a person reads are 0 at rest and at every step of a
scroll. A box is clipped to the viewport before it is counted: its top is negative while the page is
scrolled.

## The cross-fade

A new `data-palette` swaps the scene through a short fade (out over 250 ms, in over 400 ms). When the
root has `data-crossfade="<ms>"`, the swap is a cross-fade over that time instead: the engine draws the
old scene once more with nothing kept clear, keeps that picture on a second canvas (`.ascii-ghost`, above
the live one) and fades it out while the new scene fades in. While it fades, the picture is cleared again
wherever the live scene is clear, so content that moves under it (a scroll) stays clear. A new grid (a
resize) ends it at once. Reduced motion has no cross-fade: the scene changes in one frame.

The About page uses it for its seasons: its own palette, then Christmas, Coffee and Harbor, in turn on a
clock (each held for 28 s of visible time, then crossed into the next over 10 s), never on the scroll.
Its colours blend over the same 10 s (the colours of text on a fill change at the middle). Chapter 6
names the season on the page. Under reduced motion, or with the scene switched off, the page keeps its
own palette.

## The scene switch

The preference is `store.get('scene', 'on')`, `'on'` or `'off'`. The More menu of the puzzle page
(`#sceneBtn`) writes it and fires `cam:scene` on `document` with `detail: { on: boolean }`. The engine
listens: on, the scene fades in over 300 ms; off, it fades out over 300 ms, the canvas is hidden, the loop
stops and `data-scene` on the root is `off`. Under reduced motion both are instant. When the preference is
`'off'` at the start the engine draws nothing, adds no listener but this one, and loads no scene module
(`scenes/index.js` and the scenes load when the scene is first turned on). `data-scene` is also `off`
when the page has no canvas.

## Battery and frame rate

No frame is drawn while `document.hidden`. A scene with depth layers draws at 60 fps; another scene draws
at 30 fps at rest and 60 while it reacts. A device on battery that is not charging (`navigator.getBattery`
where it exists), or one with `navigator.connection.saveData`, draws at 30 fps. The engine also measures
the cost of a frame (the mean over 60 frames; the budget is 2 ms for WebGL, 4 ms for Canvas 2D): after two
windows over 1.25 times the budget it steps down, 60 to 30 to 20 fps, and after four windows under half of
the budget it steps back up. Drift stays smooth at every rate because the offsets depend on time only.

## Preview

- `http://localhost:4173/?date=2026-12-28&preview=on&palette=<id>` shows any palette and its scene.
- `?lab=on` opens the animation lab. Its Scene section sends the scene every reaction without touching
  the game, and steps through the scenes (`docs/animation-lab.md`).
- `node scripts/browser/shot.js out.png "/?date=2026-12-28&preview=on&palette=<id>" --size 1280x260 --scale 2 --wait 7000 [--dark]`
  captures the band; leave out `--size` for the whole page, or use `--size 2005x1100` for a wide one.
  Add `--phone` for 375 px, or `--no-webgl` to start Chrome without WebGL.
- The engine draws with WebGL, and with Canvas 2D where the browser has no WebGL (or loses the context
  for more than a second). `data-scene` on the root says which one: `webgl`, `2d`, or `off` when the
  page has no canvas. `?renderer=2d` forces Canvas 2D, to check a scene in it.
- `?t=<seconds>` starts the scene clock at that time (every layer is then at its drift offset for it): use it to check the seam of a layer. Under reduced motion nothing drifts.
- The Scene section of `?lab=on` also turns the scene on and off.
- In the console, `camCritter.force('peek')` plays an animation of the character now.

## The 38 scenes

| Palette id | Name | Scene |
|---|---|---|
| `new-years-day` | New Year's Day | The first sunrise over a frozen lake: a town that wakes, skaters, fishing huts, frosted trees |
| `mlk-day` | Martin Luther King Jr. Day | A mountain valley at dawn: a jagged range, tree rows, a town on the hills, a great near tree |
| `valentines-day` | Valentine's Day | A canal town on the evening of the fair: a skyline with a big wheel, a promenade, heart trees, a rose hedge |
| `presidents-day` | Presidents' Day | A marble hall and its long reflecting pool (one picture across the page, no layers) |
| `st-patricks-day` | St. Patrick's Day | Green country on the Irish coast after rain: a rainbow, cliffs, a ruined abbey, a pub, a stone bridge, a great oak |
| `easter` | Easter | A spring village in blossom with an egg hunt: a stone church, orchards, a tulip farm with a windmill, rabbits |
| `memorial-day` | Memorial Day | A hillside of remembrance at first light: a colonnade, a bell tower, marker rows, a flag at half-staff, poppies |
| `juneteenth` | Juneteenth | A celebration ground at sunrise: a star in the dawn sky, cane fields, a bandstand and stalls, live oaks with lanterns |
| `independence-day` | Independence Day | A harbor on a summer night with fireworks: a stepped skyline, sailboats and a tall ship, a quay with a crowd |
| `labor-day` | Labor Day | A city under construction at golden hour: tower cranes, a steel bridge, a yard of frames and gantries, a street |
| `columbus-day` | Columbus / Indigenous Peoples' Day | A coast at night seen from a village on a bluff: a Milky Way, islands with fires, ships and canoes, great firs |
| `halloween` | Halloween | A haunted hill under a harvest moon: a far village, mansions, a graveyard in fog, old trees, a pumpkin patch |
| `veterans-day` | Veterans Day | A memorial park on a hill at dusk: stars in ranks, a town, flags, a monument, big trees, a field of poppies |
| `thanksgiving` | Thanksgiving | Harvest country under a low gold sun: wooded hills, a farm with a barn, autumn trees, a pumpkin patch |
| `christmas-eve` | Christmas Eve | A snowbound town under a pale moon: snow hills, a church spire, houses with lit windows, a market, a garden wall |
| `christmas` | Christmas | A snowy valley at night: an ochre moon, mountains, a forest ridge, a village with a church, tall firs with lights, a lane with lamp posts |
| `new-years-eve` | New Year's Eve | A river city at midnight: a skyline with a clock tower and the ball, a suspension bridge, a party ferry, a crowd on the quay |
| `mood-home` | Home | A river city at dusk: far hills and a skyline, two bridges, ferries and barges, tenements, plane trees, a promenade |
| `mood-puzzles` | Puzzles | The crossword field: a glyph wave on the logo's lattice over the whole page, with entries that fill letter by letter (no layers) |
| `mood-mathcs` | Math & CS | A campus of mathematics at night: constellations drawn as graphs, halls with windows of bits, a Sierpinski pyramid, a viaduct, a cellular-automaton wall |
| `mood-music` | Music | A concert-hall quarter and festival ground at night: a skyline, halls with domes and marquees, bandshells, a crowd between light towers, the front row |
| `mood-science` | Science | A research station at night: a ringed planet, observatory domes, glassware as tall as buildings, a rocket, wind turbines, an institute with a double helix |
| `mood-world` | World | An old map, one sheet across the whole page (no layers) |
| `mood-food` | Coffee | A coffee quarter at dawn: a terraced coffee ridge, roasteries that smoke, a café street, a market, a pavement with tables |
| `mood-film` | Film | A studio town on the night of a premiere: hills with a sign, sound stages, a movie palace and a drive-in screen, a camera crane, a rope line |
| `mood-sport` | Sport | A sports park on a match night: floodlight masts, the great stadium, stands with a crowd, a pitch with a scoreboard, a running track |
| `mood-travel` | Travel | A railway journey through a valley at golden hour: snow mountains, a hill town, balloons, a viaduct along a lake, a station platform |
| `day-harbor` | Harbor | A harbor at first light: a headland with a banded lighthouse, moored ships of four kinds, water with swell, a dockside with cranes, a pier |
| `day-moss` | Moss | An old forest on a hillside: shafts of light, far conifers, huge near trunks and canopies, a floor of mushrooms and logs |
| `day-clay` | Clay | Mesa country in the late afternoon: stepped mesas, rock bands, tall saguaros, cracked earth |
| `day-plum` | Plum | An orchard country at dusk: a treeline and houses, blossom trees, a great plum tree, a wall by the lane |
| `day-indigo` | Indigo | A night of aurora over mountains and a lake: constellations, pines, a cabin, the reeds of the near bank |
| `day-ochre` | Ochre | Farm country at harvest under a blue sky: green hills, striped fields with barns and a windmill, oaks and poplars, wheat with sunflowers |
| `day-sage` | Sage | A walled kitchen garden on a hillside in light rain: misty hills, a brick wall with espaliers, glasshouses, bean poles, a front bed |
| `day-rose` | Rose | The rose garden of a country house in late afternoon: parkland, orangeries, a rose walk with pergolas and a pavilion, an iron gateway |
| `day-copper` | Copper | A town of clockmakers at dusk: a skyline of spires, the great clock tower, works with wheels that turn, a street clock, gas lamps |
| `day-lavender` | Lavender | Provence in the light of late afternoon: violet mountains, a hill village, cypresses, rows of lavender |
| `day-pine` | Pine | A mountain forest at dawn above a lake: sharp snow peaks, a pine forest, one huge pine, a camp, the water |