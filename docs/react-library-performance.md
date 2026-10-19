# React library performance: how many cards before it stutters

Measured 2026-10-19. No optimisation has been done; this records where the
whiteboard stands and what limits it. Raw numbers, including the production-React
run, the switch-one-thing-off experiments and the profile summaries, are in
`react-library-performance.data.json`.

## Short answer

| Board size | What it feels like (as shipped: development React build) |
|---|---|
| 100 | Smooth. Clicks, drags, pan and zoom all hold 60 fps (sizes between 100 and 500 were not measured). |
| 500 | Gestures are smooth. Every click that changes focus (select, open/close a folder or stack) costs a 110–130 ms hitch (about 7 frames). |
| 750 | Same as 500, hitches 155–180 ms. Pan and zoom still smooth. |
| **1000** | **First size where p95 frame time misses a frame**: wheel-pan and pinch-zoom p95 = 33 ms, 17% of frames dropped. Clicks hitch ~200 ms; an edit takes 143 ms to reach the screen. |
| 2000 | Unusable. Dragging drops 75% of frames, panning 48%, opening a stack freezes for 0.5 s, first paint takes 2.5 s. |
| Images | Storage, not frame rate, is the limit: **one** 1600×1200 PNG (4.9 MB as a data URL) fills the browser's ~5 MB `localStorage`; the second save fails. With 1600×1200 JPEGs (0.58 MB each) **9 fit**, the 10th fails. |

**First N where p95 frame time exceeds 16.7 ms:** strictly, every N, because rAF
timestamps on a 60 Hz display jitter to 17–18 ms even on an idle board. Counting a
p95 of two vsyncs or more (≥ 33 ms) as stutter, the first size is **N = 1000**
(wheel-pan and pinch-zoom). Discrete actions stutter earlier: from **N = 500** each
open/close/select produces a single long frame of > 100 ms, which p95 hides because
it is one frame in a 1.2 s window.

A production React build (`process.env.NODE_ENV = "production"`, minified) roughly
halves the click hitches (N = 1000: ~115 ms instead of ~200 ms) and makes the
N = 2000 drag usable (p95 33 ms instead of 216 ms), but does not change pan/zoom or
edit cost, which are not React-bound (see bottlenecks). The playground currently
ships the development build because `scripts/build-library.mjs` neither minifies
nor defines `NODE_ENV`.

## Setup

- Apple M4, 16 GB, macOS 26; Chrome 155 (stable channel) driven by Playwright in a
  **visible** window, 1440 × 873 CSS px viewport, DPR 1, 60 Hz display
  (median idle rAF interval 16.7 ms). Fresh browser profile each run.
- Stress mode: `/?stress=N` (and `&images=K`) on a localhost origin. It seeds
  exactly N items — about one folder of 5–10 cards per 60 items, one 2–6 card stack
  per 15, a quarter documents (rich text), the rest sticky notes — on a grid from the
  origin, deterministically per N. It saves through the real whiteboard save path to
  the throwaway key `franklin-whiteboard-stress`, cleared on load and on `pagehide`;
  the user's `franklin-whiteboard-v1` is never read or written. Images are generated
  canvas photos (gradients, shapes, grain) at 1600 × 1200.
- Harness: `scripts/measure-stress.mjs` (see its header for how to run it). Each
  interaction is real CDP input (mouse, wheel, Control+wheel for pinch, Escape)
  while a rAF sampler records frame timestamps and a `long-animation-frame` (LoAF)
  observer records frames over 50 ms with script attribution.
  - Drag: pointer down on a card, 120 moves along a 440 × 240 px loop at ~60 Hz,
    release. Drag statistics cover the gesture; the frame after release is reported
    separately.
  - Wheel-pan: 120 wheel events (6, 9 px) at zoom 1, and again after "fit all".
    Pinch-zoom: 80 Control+wheel events.
  - Open/close: click a folder or stack centred on screen, sample 1.2 s, then Escape.
  - Edit: ten programmatic `moveMany` commits on one card; median of the
    synchronous cost (store + subscribers + save) and of the time to the second
    following rAF (the edit is on screen).
- CPU profiles (V8 sampling profiler, 200 µs) and Chrome timeline traces were taken
  at N = 2000 for drag one card, wheel-pan and open stack.

## Results (development React, as shipped)

Cells are frame time p50 / p95 in ms / dropped frames (share of vsyncs missed).
"LoAF" is the longest animation frame in the window when it is ≥ 50 ms.

| Interaction | 100 | 500 | 750 | 1000 | 2000 |
|---|---|---|---|---|---|
| Drag 1 card | 17 / 18 / 2 (1%), LoAF 65 | 17 / 17 / 6 (2%), LoAF 123 | 17 / 18 / 11 (4%), LoAF 182 | 17 / 18 / 12 (4%), LoAF 187 | 17 / 216 / 1107 (75%), LoAF 1461 |
| Drag 10-card selection | 17 / 18 / 0 (0%) | 17 / 18 / 0 (0%) | 17 / 17 / 1 (0%) | 17 / 18 / 3 (1%) | 50 / 117 / 1081 (76%), LoAF 818 |
| Wheel-pan, zoom 1 | 17 / 18 / 0 (0%) | 17 / 18 / 2 (0%) | 17 / 18 / 2 (1%) | 17 / 33 / 64 (17%) | 18 / 51 / 270 (48%) |
| Ctrl/pinch-zoom | 17 / 18 / 0 (0%) | 17 / 18 / 0 (0%) | 17 / 18 / 1 (0%) | 17 / 33 / 53 (17%) | 17 / 50 / 164 (40%) |
| Wheel-pan, zoomed out to fit all | 17 / 18 / 0 (0%) | 17 / 18 / 0 (0%) | 17 / 18 / 2 (0%) | 17 / 18 / 1 (0%) | 17 / 34 / 74 (20%), LoAF 52 |
| Open folder (veil + push + arc fan) | 17 / 18 / 1 (1%) | 17 / 18 / 11 (13%), LoAF 130 | 17 / 19 / 17 (19%), LoAF 161 | 17 / 18 / 23 (24%), LoAF 202 | 17 / 50 / 62 (52%), LoAF 712 |
| Close folder | 17 / 18 / 0 (0%) | 17 / 18 / 5 (6%), LoAF 114 | 17 / 18 / 10 (12%), LoAF 178 | 17 / 18 / 13 (15%), LoAF 213 | 17 / 18 / 21 (23%), LoAF 323 |
| Open stack (veil + push + scatter) | 17 / 18 / 1 (1%) | 17 / 18 / 10 (12%), LoAF 122 | 17 / 18 / 16 (18%), LoAF 156 | 17 / 18 / 21 (22%), LoAF 190 | 17 / 83 / 70 (55%), LoAF 505 |
| Close stack | 17 / 18 / 0 (0%) | 17 / 18 / 5 (6%), LoAF 112 | 17 / 18 / 9 (11%), LoAF 175 | 17 / 18 / 13 (15%), LoAF 216 | 17 / 33 / 34 (35%), LoAF 441 |
| Frame after releasing a drag (1 card / 10 cards) | 18 / 18 | 33 / 33 | 50 / 50 | 83 / 83 | 83 / 83 |

The dropped frames in "Drag 1 card" up to N = 1000 are almost all one long frame at
pointer-down (LoAF attributed to the controller's `down` handler: the selection
change re-renders the board). The gesture itself stays at 60 fps until N = 2000.

| Load and commit | 100 | 500 | 750 | 1000 | 2000 |
|---|---|---|---|---|---|
| Seed document (ms) | 0 | 1 | 2 | 1 | 2 |
| React mount + card registration (ms) | 116 | 331 | 544 | 799 | 2228 |
| Seed → first painted frame (ms) | 131 | 392 | 596 | 916 | 2454 |
| Navigation → first painted frame (ms) | 160 | 424 | 642 | 961 | 2513 |
| DOM elements | 1,442 | 7,058 | 10,593 | 13,974 | 27,729 |
| JS heap (MB) | 21 | 62 | 50 | 119 | 159 |
| Edit: synchronous store + subscribers + save (ms) | 2.0 | 11.0 | 21.2 | 33.7 | 109.8 |
| Edit → on screen (ms) | 28 | 58 | 96 | 143 | 397 |
| … of which `JSON.stringify` in save (ms) | 0.1 | 0.2 | 0.2 | 0.3 | 0.7 |
| … of which `localStorage.setItem` (ms) | 0.0 | 0.1 | 0.2 | 0.1 | 0.2 |
| Saved document | 0.03 MB | 0.13 MB | 0.21 MB | 0.28 MB | 0.55 MB |

The synchronous edit cost grows by about 3.2× per doubling of N (≈ N^1.7), i.e.
quadratic work, while the save itself stays under 1 ms without images.

### Production React (N = 1000 and 2000)

| Interaction | 1000 | 2000 |
|---|---|---|
| Drag 1 card | 17 / 19 / 8 (2%), LoAF 114 | 17 / 33 / 88 (16%), LoAF 168 |
| Drag 10-card selection | 17 / 19 / 2 (1%) | 17 / 33 / 117 (21%), LoAF 112 |
| Wheel-pan, zoom 1 | 17 / 19 / 13 (3%) | 17 / 100 / 618 (68%) |
| Ctrl/pinch-zoom | 17 / 19 / 9 (4%) | 17 / 100 / 338 (57%) |
| Open folder | 17 / 34 / 14 (16%), LoAF 115 | 17 / 100 / 55 (53%), LoAF 303 |
| Open stack | 17 / 19 / 12 (14%), LoAF 117 | 17 / 67 / 44 (42%), LoAF 300 |
| Mount → first paint (ms) | 548 | 1646 |
| Edit: synchronous / on screen (ms) | 33.5 / 69 | 107.3 / 228 |

Run-to-run spread is large for pan/zoom at N = 2000 (p95 51 ms in one run, 100 ms
in two others, development and production alike); treat those cells as "badly
dropping", not as exact values.

### With images (N = 500)

| | 5 PNG photos | 20 PNG photos |
|---|---|---|
| Seed (generate photos, ms) | 389 | 1444 |
| Seed → first painted frame (ms) | 602 | 1342 |
| JS heap (MB) | 112 | 363 |
| Pan / zoom / drag | as without images (p95 17–18 ms) | as without images, one 291 ms frame while zooming (image re-raster) |
| Frame after releasing a drag (ms) | 100 | 317 |
| Edit: synchronous / on screen (ms) | 75 / 166 | 276 / 439 |
| … `JSON.stringify` in save / `setItem` (ms) | 13.6 / 2.0 | 55.9 / 7.9 |
| Document size | 23.5 MB — **save fails** | 95.2 MB — **save fails** |

Images do not slow rendering much; they make every edit slow (the whole document,
data URLs included, is cloned and stringified three times per commit — see
bottleneck 4) and they cannot be saved at all.

### Where storage fails

Chrome's `localStorage` quota on this origin measured **5,213,184 characters**
(probe with 1-char strings; quota is per origin, shared with any other key on it).
Inserting generated photos one at a time through the real insert → commit → save path:

| Format (1600 × 1200) | Data URL per image | Fits | First failing save |
|---|---|---|---|
| PNG | 4.72–4.86 M chars | 1 image (4.89 M chars saved) | 2nd image (9.61 M chars) |
| JPEG, quality 0.85 | 0.57–0.58 M chars | 9 images (5.22 M chars) | 10th image (5.81 M chars) |

A real phone photo is usually a 2–4 MB JPEG, i.e. 2.7–5.4 M chars as a data URL, so
in practice **one or two photos** fill the board's storage. When the save fails the
board keeps working in memory and the status line says "Browser storage is full —
download a backup"; every later commit still pays the stringify cost and fails again.

## Bottlenecks

Ranked by how much of the measured stutter each explains.

### 1. Every store change re-renders and re-styles every card (O(n) components × O(n) scans)

Selecting, opening a folder/stack, closing, and every commit change the store
snapshot. Then:

- `Board` re-renders all items, and for each stacked item filters the whole item
  list for its members (`react/Board.tsx:84`).
- Every card's content subscribes to the whole snapshot (`useBoardSnapshot` in
  `EditableText.tsx:16`, `RichText.tsx:16`, `Cards.tsx:16`, `Containers.tsx:8`) and
  then does `items.find` for its own item, so each change re-renders every card body
  with an O(n) lookup: O(n²).
- `presentation.sync` calls `style()` for every item, which again filters all items
  for stack membership twice and `findIndex`es the folder (`react/presentation.ts:67`,
  `:78`, `:83`), and `focus()` walks all items for the veil push; every spring frame
  also re-runs `projectDocument` (`presentation.ts:401`).

Evidence: pointer-down on a card (a selection change) is a 100–330 ms long frame
from N = 500 to 2000, attributed by LoAF to the controller's `down`. The N = 2000
open-stack profile spends 845 ms in one synchronous React render
(`processRootScheduleInMicrotask → renderRootSync`), with `EditableText` 203 ms,
`Board` 179 ms, `RichText` 43 ms self, plus `presentation.sync` 205 ms (`style`
73 ms self, `projectDocument` 119 ms). The edit cost grows ≈ N^1.7 while the save
inside it stays below 1 ms. A production React build halves the hitches but the
shape is the same. There is no virtualisation: all N cards are mounted, re-rendered
and styled even when 20 are on screen.

### 2. The always-mounted focus veil's `backdrop-filter`

`.fboard-scrim` (`styles.css:331`) is a 200 000 × 200 000 px element inside the
world with `backdrop-filter: blur(10px)`. It stays in the tree at `opacity: 0` when
no folder or stack is open. When the camera transform changes, Chrome has to
re-layerize every card under the backdrop-filter's effect node.

Evidence: the N = 2000 wheel-pan profile has no measurable JavaScript (≈ 40 ms total
over the gesture); the main thread is `Layerize` at ~100 ms per frame (120 frames
in the timeline trace). Removing only the backdrop-filter (CSS injected by the
harness) takes N = 2000 wheel-pan from p95 100 ms / 68% dropped to **p95 18 ms /
0.7% dropped**. Turning off all card box-shadows changes nothing (p95 100 ms);
promoting the world layer with `will-change: transform` helps a little (p95 83 ms).
The veil is also why pan/zoom is the first thing to stutter (N = 1000).

### 3. Snap guides during a drag force a full-board style recalc every frame

Each drag frame (`controller.ts:86` `flush`) clears and re-inserts guide lines
(`controller.ts:105–110`), runs `snapPosition` against every visible item
(`destination`), then `trackDrop` calls `worldPoint`, whose
`root.getBoundingClientRect()` (`controller.ts:48`, `:72`) forces a synchronous style
recalc of the whole board.

Evidence: in the N = 2000 one-card drag profile, `getBoundingClientRect` is 3.15 s
of self time, all from `worldPoint ← trackDrop ← flush`; the trace shows ~120
`UpdateLayoutTree` events touching 17,366 elements (the whole board) at 26–60 ms
each. A MutationObserver shows the only DOM writes outside the dragged card are
the guide lines (321 child-list changes in one drag). Holding Alt (snap off, no
guides) makes the same N = 2000 drag smooth: p95 33 → 17.5 ms, dropped 14% → 2%.

### 4. Whole-document clone and stringify on every commit (only with images)

Each transaction `structuredClone`s the document and compares
`JSON.stringify(valid) === JSON.stringify(document)` (`core/store.ts:42`, `:49`);
the whiteboard save then stringifies it again and writes all of it to
`localStorage`. Without images this is cheap (0.7 ms stringify for 0.55 MB at
N = 2000) and is **not** a bottleneck. With images inlined as data URLs it
dominates: 20 photos make every edit cost 276 ms synchronously (save stringify
alone 56 ms, ×3 in the pipeline), and storage fails after one or two photos.

### Not bottlenecks (measured)

- Layered box-shadows and the cursor-light shadow offsets: switching all shadows
  off changes no measured interaction.
- Per-card spring motion: springs only run for cards that move. The dropped frames
  when opening or closing a folder or stack come from the one or two long frames at
  the click (bottleneck 1), not from the arc fan, scatter or neighbour-push animation
  that follows.
- `localStorage.setItem`: ≤ 0.2 ms without images, ≤ 8 ms with 95 MB (it fails
  fast at the quota).

## Reproduce

```sh
npm run build
PLAYWRIGHT=/path/to/node_modules/playwright-core OUT=/tmp/franklin node scripts/measure-stress.mjs sizes images storage
PLAYWRIGHT=… OUT=/tmp/franklin node scripts/measure-stress.mjs experiments
PLAYWRIGHT=… OUT=/tmp/franklin PROFILE_SCENARIO=dragOne node scripts/measure-stress.mjs profile
```

The harness starts its own server on port 4187 and opens a visible Chrome window;
keep it on screen (an occluded or hidden page throttles rAF and invalidates the
numbers). `SIZES=750`, `IMAGES=500:5` and `BUNDLE=/path/to/main.js` (serve another
build, e.g. production React) adjust the run. Open `/?stress=1000` on
`npm run dev` to feel a size by hand.
