# Cam Across

A 5×5 crossword a day. A static site with one precomputed, deterministic mini per day
(2026-12-25 … 2027-12-24). No framework, no runtime generation, no tracking, no dependencies.
Playing needs no server. One optional function (`api/`) syncs the progress of people who sign in
with Google; until it is configured, the site has no server and no database.

| Light | Dark | Phone |
|---|---|---|
| ![The puzzle page in the light theme](docs/img/puzzle-light.png) | ![The puzzle page in the dark theme](docs/img/puzzle-dark.png) | ![The puzzle page on a phone](docs/img/puzzle-phone.png) |
| ![The result card after a solve](docs/img/solved-light.png) | ![The archive in the dark theme](docs/img/archive-dark.png) | ![The About page on a phone](docs/img/about-phone.png) |

![The scene of Christmas behind the page, in the dark theme](docs/img/scene-dark.png)

## Commands

```
npm run dev              local server on http://localhost:4173
npm test                 lint for unseeded randomness, then every unit and data test
npm run build            verify: rebuild all 365 puzzles and compare them byte for byte
npm run smoke            headless Chrome: load, type, solve, navigate (desktop and phone)
npm run generate         make missing puzzles in date order, then the manifest
node scripts/try.js 2027-03-01                         generate one date and print it
node scripts/build-standalone.js --days 14             one self-contained HTML file for review
node scripts/browser/readme-shots.js                   capture the images of this file
node scripts/browser/og-image.js                       make the link-preview image and the icons
npm run shot -- out.png "/?date=2026-12-25" --dark     a screenshot (also --phone)
```

Node 22 or later. The smoke test and the screenshots need Chrome (`CHROME_PATH` selects one).

Future dates are locked. Open any date once with `?preview=on`
(for example `/?date=2026-12-25&preview=on`); the flag is stored in the browser, and
`?preview=off` locks future dates again.

## Layout

| Path | What |
|---|---|
| `public/` | The site: three HTML pages, CSS, ES modules. `public/puzzles/<date>.json` and `manifest.json` are the puzzles. |
| `data/config.json` | Launch date, number of days, bank version, timezone. |
| `data/banks/<version>/` | The frozen word and clue bank (`words.json`, `themes.json`, `bank.lock.json`). |
| `data/raw/` | The reviewable source shards (JSONL) the bank is built from. |
| `api/` | The optional sync: Vercel Functions (`config.js`, `session.js`, `progress.js`) and their parts in `api/_lib/`. See "Accounts and sync". |
| `scripts/generate.js`, `scripts/lib/` | The build-time generator and its parts. |
| `scripts/browser/` | A small headless-Chrome driver, the smoke test and the screenshot script. |
| `test/` | Unit, property, determinism and data tests (`node --test`). |
| `docs/` | Decisions (`adr-log.md`), the easter-egg contract (`critter-contract.md`), the scene guide (`scenes.md`), the animation lab (`animation-lab.md`). |

## Architecture

The browser only reads files. Each page loads `boot.js` before first paint, then one page module.

```mermaid
flowchart LR
  subgraph build["Build time (Node)"]
    bank[("bank<br/>words + clues")] --> gen["generate.js"]
    gen --> files[("puzzles/&lt;date&gt;.json<br/>manifest.json")]
  end

  subgraph pages["Pages"]
    index["index.html<br/>solver.js"]
    archive["archive.html<br/>archive.js"]
    about["about.html<br/>about.js"]
  end
  files -->|fetch| index
  files -->|fetch| archive

  subgraph shared["Shared modules"]
    page["page.js<br/>theme, ambient, transitions"]
    ambient["ambient.js<br/>scene engine"]
    field["ambient-field.js<br/>WebGL glyph renderer"]
    field2d["ambient-field-2d.js<br/>Canvas 2D renderer"]
    scenes["scenes/<br/>38 scenes in depth layers"]
    game["game.js<br/>rules, no DOM"]
    palette["palette.js<br/>date → colours"]
    ascii["ascii.js<br/>glyph engine"]
    rail["rail.js<br/>fluid notch"]
    store["store.js<br/>localStorage"]
    account["account.js<br/>sign-in, sync"]
    sync["sync.js<br/>document, merge"]
  end
  index --> page & game & palette & rail & store & account
  archive --> page & palette & store & account
  account --> store & sync
  store --> sync
  account -. "fetch" .-> fn["api/<br/>Vercel Functions"]
  fn --> sync
  about --> page & palette & rail
  page --> ascii
  page --> ambient
  ambient --> field & field2d
  ambient --> scenes

  index -. "cam:* events" .-> brain["critter-brain.js<br/>when, what"]
  index -. "cam:* events" .-> ambient
  brain --> critter["critter.js<br/>the character"]
  critter --> acc["character.js, accessories.js<br/>one figure, one accessory per palette"]
```

| Module (`public/js/`) | One responsibility |
|---|---|
| `boot.js` | Before first paint: theme, cached palette, the hold on the page content, the previous page's last swarm frame. |
| `page.js` | What every page starts with; the manifest. |
| `solver.js` | The puzzle page: DOM, saved state, timer. |
| `game.js` | The rules as pure functions (model, movement, check scope, grid state, share text). |
| `celebrate.js` | The solve celebration and the result card. |
| `archive.js`, `about.js` | The calendar; the storybook (the scroll picks the chapter; the seasons change on a clock). |
| `palette.js` | Holiday table, mood and everyday palettes, contrast, CSS custom properties. |
| `theme.js` | Light or dark; puts the palette of the day on the page. |
| `ascii.js` | Glyph engine: element-matched assemble and dissolve, sweep, burst, decode. |
| `transitions.js` | Page-to-page hand-off. |
| `ambient.js` | The scene engine behind the whole page: the fixed canvas, grid, clock, the depth layers and their drift, the mask around the content (it follows a scroll and its soft edge keeps its shape), the long cross-fade of the About page's seasons, presence by depth, the calm level (a contrast ceiling below the band), colours, particles, the frame rate (lower on battery, none in a hidden tab), the scene switch, the calls into a scene and the reactions to `cam:*` events. |
| `ambient-field.js` | The WebGL renderer of glyph cells and the glyph atlas. |
| `ambient-field-2d.js` | The Canvas 2D renderer of the same cells, for browsers without WebGL: the scene looks the same, and only the cells that changed are redrawn. |
| `scenes/` | One scene per palette: a place seen from the side in four to six depth layers that drift at different speeds, with its reactions and its solve moment. `depth.js` holds the layer model, `kit.js` the helpers (ridges, skylines, treelines), `field.js` the crossword field. See `docs/scenes.md`. |
| `rail.js` | The clue list's rail: a notch beside the current clue, a smaller one beside the crossing clue. |
| `critter-brain.js`, `critter.js` | The easter egg: decisions; the engine that plays its 11 animations. |
| `character.js`, `accessories.js` | The one character (a numbered crossword square on two feet, drawn in glyphs) and its accessory for each palette. See `docs/critter-contract.md`. |
| `stats.js` | The numbers of the Archive's statistics card, as pure functions. Times count only solves without help. |
| `dates.js`, `store.js`, `ui.js` | Dates in New York time; local storage, and this device's progress as a sync document; one-line text and the toast. |
| `sync.js` | The progress document and its merge, as pure functions. The browser and the function import this one file. |
| `account.js`, `account-dialog.js` | The session and the sync with the server, and the menu item and archive row that open the account window; the window (loaded when it opens). |
| `lab.js` | The animation lab (`?lab=on`); temporary, see `docs/animation-lab.md`. |

## Generation

`puzzle(date, bank, earlier puzzles)` is a pure function. The date string seeds xmur3 →
mulberry32; `scripts/lib` uses no clock and no `Math.random` (the build fails if they appear),
and every search is bounded by node counts, not time.

```mermaid
flowchart TD
  date["date"] --> plan["plan<br/>weekday flavour"]
  hist["earlier puzzles"] --> rules["history<br/>answers of the last 120 days<br/>every earlier answer list"]
  plan --> cand
  rules --> cand
  subgraph batch["64 candidates"]
    cand["candidate k<br/>pattern k of 10, seeded word preference<br/>(unfamiliar first, on-flavour, jitter)"] --> fill["fill<br/>backtracking, ≤ 4,000 nodes"]
    fill --> gates{"quality gates"}
    gates -->|pass| score["difficulty score 0–100"]
    gates -->|fail| drop["dropped"]
    fill -->|no fill| drop
  end
  score --> pick["highest score<br/>tie: more on-flavour, then lower k"]
  pick --> json["puzzles/&lt;date&gt;.json"]
  json --> validate["validate.js<br/>independent check"]
  validate --> manifest["manifest.json<br/>score, label, mood, sha256"]
```

**Grid.** 5×5, 180° symmetry, black squares only in the corners (10 patterns, from no blocks
to three per corner), every entry 3 letters or longer.

**Gates.** No junk fill. No duplicate answer and no two forms of one word. No clue that contains
another answer of the grid. At most 1 name, abbreviation or foreign word. At most 3 entries that
end in S. Fair crossings: two unfamiliar entries (tier 4 or above, or a name, abbreviation or
foreign word) never cross. A puzzle shares fewer than 3 answers with any earlier puzzle, and an
answer does not come back within 120 days.

**Difficulty.** Every clue is the harder of the bank's two. The score is 80% the mean
familiarity tier of the answers (by letters) and 20% how open the grid is. The puzzle file and
the manifest carry the score and its label (Tricky, Hard, Fiendish).

**Verification.** `npm run build` rebuilds every date from the files before it and fails on a
one-byte difference. CI runs it on a second machine.

### Changing content after launch

Never edit a frozen bank. To change words or clues: edit `data/raw/`, set a new `bankVersion` in
`data/config.json`, run `npm run bank -- --freeze`, then `npm run generate`. Dates already in
`manifest.json` keep the bank they shipped with. A puzzle depends on the puzzles before it, so to
regenerate a date that is not out yet, delete its file and every later file, then run
`npm run generate`.

## Colour and scenes

Each date has a palette (`palette.js`): its holiday's, else the palette of the tag that 3 or
more of its answers share (`mood` in the puzzle file), else one of 11 everyday palettes. A
palette has a primary, four accents and soft tints for the cursor, the current entry and
success, for light and for dark; the tests hold every palette to WCAG AA. The page takes it as
CSS custom properties (`--accent`, `--a1` … `--a4`, `--hl-*`), and the glyph effects read the
accents from there. `?palette=<id>` previews any palette.

Each of the 38 palettes has a scene (`scenes/<palette-id>.js`): a place seen from the side, far
away and very wide, in the accents of the day. It is built from four to six depth layers (sky, far,
middle, near, foreground). Far layers are small and pale; near layers are large and strong; each
hides what is behind it, and the layers drift sideways at different speeds. The engine draws it
behind the whole page, keeps it clear of everything a person reads or uses, and holds it calm
beside the board. A scene reacts to typing and has a moment for the solve. "Scene: on / off" in
the More menu turns it off for a browser.

The easter-egg character is the same in every scene: a numbered crossword square on two feet. A
scene changes only its small accessory (a Santa hat, a sailor cap, headphones).
`docs/scenes.md` is the guide for writing one.

## Using the puzzle page

- The chevrons beside Pause, and the first row of the More menu, open the day before and the day
  after. `[` and `]` do the same. They do nothing while a menu or the result card is open.
- On a touch phone the short date shows between the chevrons.
- A page that shows the latest puzzle gets a quiet "A new puzzle is out" note when the day changes
  in New York.
- Keyboard: Tab and Shift+Tab move between clues while the focus is on the board; Escape moves the
  focus between the grid and the toolbar. The grid is a `role="grid"` with a label for every cell,
  a polite live region announces clues and results, and the result card is a modal dialog.
- Print gives one sheet: the name, the date and difficulty, an empty numbered grid and both clue
  lists.

## Offline and sharing

`sw.js` asks the network first and falls back to its kept copy, so a deploy or a new day reaches
the next load, and the site opens without a connection. It keeps the files the pages load, every
puzzle that was opened and the next seven. It does not register on a development host unless the
URL has `?sw=on`. `manifest.webmanifest` makes the site installable. Every page carries an Open
Graph card (`og.png`); `public/404.html` answers unknown paths.

## Accounts and sync

Signing in is optional. Without it, progress stays in the browser's local storage, as before. With
it, letters, times and solves follow a person to every device that signs in as the same Google
account. The site shows no sign-in control, and makes no request to the API or to Google, until the
function is configured and a person opens the sign-in window.

**Flow.** The More menu of a puzzle ("Sign in", then the first name) and a row on the Archive's
statistics card open one window. Google's script (`accounts.google.com/gsi/client`) loads when the
window opens, and it renders Google's own button. The credential goes to `POST /api/session`, which
checks it and sets a session cookie. Then the page pulls, merges with the local progress, writes the
result to local storage and pushes. After that it syncs when the page loads, two seconds after a
change, at once on a solve, when the page is hidden (a `keepalive` request) and when it becomes
visible again. A failed sync is silent and retried with a growing wait; the window says "Not synced
yet — will retry". Local storage stays the source the page reads. A pull that changes the open
puzzle updates the board only if nothing was typed since the page loaded. Signing out keeps the
progress on the device.

**Endpoints** (`api/*.js`, Node runtime, Web `Request` and `Response`, no dependencies):

| Request | Answer |
|---|---|
| `GET /api/config` | `{ enabled, clientId? }`; `enabled` is false until every variable below is set. Every other endpoint answers 404 then. |
| `GET /api/session` | `{ signedIn }`; renews the cookie. |
| `POST /api/session` `{ credential }` | Checks the Google ID token (RS256 signature against Google's published keys, `aud`, `iss`, `exp`, `iat`, `sub`) with Web Crypto. Sets the cookie; answers `{ signedIn, name }`. The name is for display and is not stored. |
| `DELETE /api/session` | Clears the cookie. |
| `GET /api/progress` | The stored document, or an empty one. |
| `PUT /api/progress` | Merges the sent document into the stored one and answers the merge. |
| `DELETE /api/progress` | Deletes the stored document. |

The cookie is `__Host-ca_session` (`ca_session`, without Secure, on plain http for local work):
`base64url({ sub, exp }).HMAC-SHA256` keyed by `SESSION_SECRET`, `HttpOnly; Secure; SameSite=Lax;
Path=/`, 180 days, renewed on use. Every change needs an `Origin` header that names the site's host.
Bodies are JSON, at most 256 KB. A person may write 60 times a minute; one address may sign in 30
times in ten minutes. Every answer is `Cache-Control: no-store`, and `sw.js` never touches `/api`.

**What is stored.** One value per person in Upstash Redis, under `ca:v1:u:<sha256(Google sub) in
hex>`, plus short-lived counters for the limits. Nothing else: no name, no email, no photo, and no
token. The value is the document `{ v, puzzles, solved, critter }`:

- `puzzles`: per date `{ letters, flags, secs, solved, checks, reveals, updated }` (the saved
  state of `solver.js`; `updated` is the time in ms of the last change to the letters or the help).
- `solved`: the solved map `{ [date]: { on, secs, clean } }`.
- `critter`: the easter egg's discovery log. Theme, palette, scene, preview, the lab, the
  best-time cache and the sign-in marker are personal to a device and are not synced.

The server reads every document through `normalize`: known keys only, dates inside the puzzle
range (so at most 365 entries), letters `A`–`Z` or `.`, digits `0`–`7` for flags, bounded numbers.
A year of full states (365 puzzles, 365 solves, a full discovery log) is about 80 KB, a third of
the limit, so the stored form is not compacted.

**Merge** (`public/js/sync.js`; commutative, associative and idempotent, tested with seeded random
documents). Per puzzle date a whole state wins, never a cell-wise mix: a solved state beats an
unsolved one; two solved states keep the quicker; two unsolved states keep the later `updated`
(none counts as oldest), then the longer time. The solved map keeps the earlier solve (`on`); on
one day a helped solve beats a clean one, so help is never forgotten. The discovery log takes the
larger counts, the union of the animations and the earlier first day. A state that is still empty
has `updated` 0, so opening a puzzle never beats progress made elsewhere.

**Configuration** (Vercel environment variables; with any of them missing the feature is off):

| Variable | Value |
|---|---|
| `GOOGLE_CLIENT_ID` | The OAuth client id (a web client; public). |
| `SESSION_SECRET` | At least 32 random characters; the HMAC key of the cookie. |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Set by the Upstash Redis integration of the Vercel Marketplace. `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` work too. |

In the Google Cloud console the OAuth client lists the site's origin (for example
`https://camacross.dev`) under "Authorised JavaScript origins", and `http://localhost:4173` for
local work with a real client id.

**Locally.** `scripts/dev-server.js` runs the same handlers with a database in memory. With
`GOOGLE_CLIENT_ID` and `SESSION_SECRET` set, a real Google sign-in works on `http://localhost:4173`.
With `CA_TEST_AUTH=1` the accounts are on with a test identity: `POST /api/session` also takes
`{ "test": "<any id>" }`, a path that exists only in the dev server. A development host asks the
API only after `?account=on` (kept for the tab; `?account=off` stops). For example:

```
CA_TEST_AUTH=1 PORT=4188 node scripts/dev-server.js
# open http://localhost:4188/archive?account=on, then in the console:
#   fetch('/api/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"test":"amy"}' })
#   localStorage.setItem('camacross:v1:account', '{"name":"Amy"}')
```

`test/api.test.js` calls the handlers with fake requests, a store in memory and a key pair made in
the test that stands in for Google; no network and no real credentials are used.

## Transitions

Every major change of view is one timeline: the view breaks into glyphs that match its own
elements (a board tile is 3×3 pieces, each character is one glyph), and the next view forms
from the same swarm.

```mermaid
sequenceDiagram
  participant U as Visitor
  participant A as Page A
  participant S as sessionStorage
  participant B as Page B
  U->>A: click a link
  A->>A: press feedback, dissolve from the click point (520 ms)
  A->>S: last swarm frame (≤ 900 glyphs)
  A->>B: navigate
  B->>B: boot.js: theme and palette, hold content, redraw the swarm
  B->>B: page module loads its data
  B->>B: assemble: swarm → converge → lock → dither reveal → glint (about 1 s)
  Note over B: the hold is released in the same task as the first assembled frame
```

Under `prefers-reduced-motion` every view appears at once.

## Tests

| File | Covers |
|---|---|
| `test/prng.test.js` | Seeded randomness and calendar arithmetic. |
| `test/generator.test.js` | Patterns, numbering, gates, difficulty, candidates, selection, history, the validator. |
| `test/puzzles.test.js` | The 365 files: valid, unique, checksums, the 120-day rule, byte-for-byte regeneration, frozen banks. |
| `test/palette.test.js` | Holiday dates, the order holiday → mood → day, contrast of every palette. |
| `test/game.test.js` | The solver's rules without a DOM. |
| `test/rail.test.js`, `test/client.test.js` | The rail's springs, notch profiles and trail styles; dates and the streak. |
| `test/critter-brain.test.js` | The easter egg's decisions. |
| `test/about.test.js` | The About page's numbers and patterns match the generator. |
| `test/scenes.test.js` | Every palette has a scene; layered scenes are valid and deterministic; the helpers wrap at the period; no scene spells a puzzle answer. |
| `test/character.test.js` | Every palette has an accessory; the character's art is valid on the glyph grid. |
| `test/stats.test.js` | Streaks, averages and the empty state of the statistics card. |
| `test/sync.test.js` | The progress document: normalising, the merge laws on seeded random documents, the size of a year, and how `store.js` reads and writes it. |
| `test/api.test.js` | The endpoints: the off switch, token and cookie checks, the same-origin rule, validation, limits, and the Redis client. |
| `test/site.test.js` | The link preview and the manifest on every page; the service worker's file list matches what the pages load. |
| `scripts/browser/smoke.js` | The real pages in headless Chrome. |
