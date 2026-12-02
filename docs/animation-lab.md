# Animation lab

A floating panel that plays every animation of the site on demand: transitions, page hand-off,
pause and resume, the celebration and the card, each critter animation, the reactions of the scene behind the header, and every palette. It is
a temporary tool. The normal page never shows it and never loads it.

## Open it

Add `?lab=on` to any page address, for example
`http://localhost:4173/?date=2026-12-27&preview=on&lab=on`.

While the lab is open, a click on a same-site link adds `lab=on` to the link first, so the lab
follows the page hand-off to Today, Archive and About. The tab remembers it in
`sessionStorage` under `camacross:lab`, together with the panel's position, size and collapsed
state. **Close lab** clears that key, puts the page's own palette back and removes the panel.

## The panel

- Drag the title bar to move it. It stays inside the window.
- Drag the corner grip to resize it (desktop).
- **Collapse** shrinks it to the title bar.
- Under 600 px wide it docks to the bottom of the screen as a sheet. It does not move or resize
  there, but it collapses.
- Its root has `data-critter`, so page transitions and the critter leave it alone. Keys typed
  inside it do not reach the game, and a mouse click on a button does not take the game's focus.
- The status line at the top shows the running animation, then the last one and its duration.
  A new click may interrupt a running animation.
- If the device asks for reduced motion, the panel says so: no animation plays.

## Controls

Sections that need a part of the game appear only where that part exists.

**Transitions.**
- **Duration** 0.5×, 1× or 2×: multiplies every duration of this section.
- **Origin** Centre, or At pointer (the last place the pointer touched the page outside the panel).
- One row per region: Page, Board, Clue list, Clue bar, Toolbar, Result card (opened first when it
  is closed) and, on the Archive and About pages, Page content. **Assemble** plays the assemble.
  **Dissolve** plays a dissolve, a short hold, then an assemble of the same region, so the page is
  never left broken.

**Page hand-off.** Today, Archive and About click the real header link, so the real transition
runs and the lab opens on the next page. On its own page a button says so and does nothing.

**Pause and resume** (puzzle page). **Pause and resume** runs both choreographies with a hold
between. **Pause** and **Resume** run one each. They click the real buttons, so they change the
timer state of the puzzle, as a player would.

**Celebration** (puzzle page). None of these change the saved letters or the solved state.
- **Sweep and bursts**: `celebrate` on the board as it is.
- **Card**: the result card with the sample values 0:47, "no help · 3-day streak", fastest solve.
- **Full solve sequence**: the sweep and bursts, then the card.
- **Close card**.
- **Letter decode**: decodes the first eight letters on the board (needs letters).
- **Entry ripple**: the `pop` ripple along the current entry.
- **Burst at click**: a toggle. While it is on, a click on the page bursts at that point.

**Critter** (puzzle page). One button for each name in `ANIMATIONS` of `js/critter.js`, built when
the lab opens. A cell animation targets the cursor cell, or cell 12 when there is none. **Stop**
cancels the running one. The status line reports the duration of the last one.

**Scene.** The names of the scene and of its character (`js/scenes/`) for the current palette, then
buttons that send the scene one reaction each: **Type** (a column and a letter, one step further on each
press), **Word across**, **Word down**, **Check**, **Reveal**, **Solve**, **Pause**, **Resume** and
**Reset** (a `load`, which clears the solved and paused states). **Previous scene** and **Next scene**
step through the palettes in the order of `PALETTE_IDS`. The buttons call `sceneReact` in
`js/ambient.js`, not `cam:*` events on the window, so the game, the timer and the critter's brain do not
hear them; **Solve** shows the solve moment and the solved state of the scene, and **Reset** puts it
back. Under reduced motion the scene is a still frame and the buttons do nothing.

**Palette.** One square per palette, grouped as holidays, moods and everyday (the name shows on
hover), with previous and next buttons, the name of the current palette and its four accents. **Palette of the day** puts back the palette the page chose.
**Cycle all** steps through every palette every 1.2 s until the button is pressed again.
**Light or dark** clicks the header's theme button.

## Remove it

One step: delete these three files and the two hook lines in `public/js/page.js`.

```sh
rm public/js/lab.js public/css/lab.css docs/animation-lab.md
```

The two lines in `initPage()` of `public/js/page.js`:

```js
  // the animation lab: a temporary tool, loaded only with ?lab=on (docs/animation-lab.md)
  if (new URLSearchParams(location.search).get('lab') === 'on') import('./lab.js');
```

Nothing else refers to the lab. Check with
`grep -rn "lab" public/*.html public/js/*.js | grep -v "label\|aria-label"`: the only match left
should be the palette named Labor Day.
