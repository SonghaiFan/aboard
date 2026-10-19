# Current library validation

Worktree: `/private/tmp/franklin-board-react-library`  
Branch: `codex/react-library-foundation`  
Legacy comparison baseline: `d10e490`

## Routine checks

```sh
npm run typecheck:library
npm run test:library
npm test
npm run build
```

`test:library` builds ESM/declarations and runs 38 core tests. They cover immutable
transactions/history, container membership/layout, resize anchors, rich Markdown
and JSON sidecars, and image zoom anchoring/letterbox bounds. Rich list history
specifically covers Lexical's optional undefined fields crossing the JSON boundary.
Presentation tests now advance both the typed motion and the actual legacy
`createPresentationMotion` over opening, dismissal and reversal; this replaces
the earlier parameter-only test. The 29 original legacy tests remain unchanged.

## One optional browser smoke

Seven phase-specific browser files were removed after the combined workflow
passed. `library-tests/browser-smoke.scenario.js` is the only retained browser
scenario; it is not a growing archive of every assertion from earlier phases.

With `npm run dev:library` running:

```sh
playwright-cli -s=franklin-library open http://127.0.0.1:4180 --headed
playwright-cli -s=franklin-library run-code --filename library-tests/browser-smoke.scenario.js
```

The smoke uses a fresh context and checks marquee/group drag/resize, folder/stack
roundtrips, sharp/rounded image clipping, window-sized text/image views, rich formatting and undo/redo, image import/preview/zoom/pan/Fit,
Chromium touch-emulated pinch at 390px, retained editable/img/parent identities,
React local state, cleanup and persistence. One shared frame-audit helper checks
text/image first frames, intermediate bounds/radius, reversal and exact return
at non-unit camera zoom on a scrolled board. It runs the actual retained legacy
presentation motion beside the DOM animation, with a .08px tolerance. It closes its own context and leaves
existing user tabs/storage alone. Detailed numeric geometry is tested in core.

## Package and visual checks

The tarball is also compiled and server-rendered from an isolated consumer:
base/root and core imports remain DOM-free; rich editing is imported separately
from `@franklin-board/react/rich-text`. Lexical dependencies use matching 0.48.0
versions. No nested React roots or portals are used for editors or previews.

Screenshots: `output/playwright/library-rich-text.png` and
`output/playwright/library-image-view.png` (ignored generated artifacts).

Evidence is local Chromium, including touch emulation and reduced motion, plus
core/build/consumer checks. Physical devices, Safari/Firefox, large-scene
performance, collaboration and production asset storage are outside this run.
Legacy source is retained for comparison; syuze is not integrated in this worktree.

## Recorded result — 2026-10-17

Typecheck, 33 core tests, 29 unchanged legacy tests, both builds and the single
36-assertion browser smoke passed. The packed root/core/content/rich entries
compiled and server-rendered in a separate consumer workspace.
`git diff --check` passed; legacy source paths match the worktree baseline.

### Full-view reading and motion

The syuze reference fits and centres the fixed 210 × 297 document aspect ratio and one window-sized vertical
scroller. The shared smoke checks both text and image flight channels against the
retained legacy spring at 80/160ms, reversal and return under non-unit camera zoom.
Image checks measure the lead image viewport, independently of caption and note.
Bounds/radius tolerance is .08px. Text target layout follows syuze documentReadingLayout.

The long-document case scrolls 650px with no nested paper scroll, checks the first
closing frame within .1px, and verifies the retained editor's return position.
The image case writes a long rich note, scrolls with a plain wheel without zooming,
closes from that scroll position, and reopens the original img/parent. Narrow
390px layout, reduced motion and custom pinch remain in the same smoke.

Ignored screenshots: `library-document-scroll.png`, `library-image-scroll.png`,
`library-image-view.png` in `output/playwright/`. Evidence is local Chromium; no
universal perceptual-parity claim is made.

### Schema/command consumer

The task consumer uses the same public registry for React content and core data
validation. Core checks reject invalid initialization/load/import/data updates and
custom commands without document/history/focus changes, preserve redo, capture
registry policy, and reject async/reentrant transactions. Browser checks reject an
invalid task without any storage write, apply geometry and data as one undo step,
retain the task shell and local scratch input, and reload validated task data.
Screenshot: `output/playwright/library-task-schema.png`.

The current tarball was extracted into
`/private/tmp/franklin-library-schema-consumer` and compiled with strict TypeScript,
then server-rendered using only public root/core/rich imports. React/Lexical
dependencies were linked from the installed local versions; no private library
source alias or network install was used. Schema errors, custom transaction and
undo also passed in this consumer.

### Direct visible comparison

Opened legacy and React in headed Chromium at 1400 × 1100, using the same legacy
sample document. Inspected card and expanded screenshots: title wraps on the
same line, paragraph positions match, and card content is a scaled first page.
Legacy measured content width stays 760; projection changes from .225 on the
card to .833333 expanded. The core browser scenario also checks retained content
layout dimensions across expansion. Comparison captures are under
`output/playwright/{legacy,react}-document-*`; image comparisons use the same
legacy source asset. This is local desktop evidence, not universal motion parity.

## Object lifecycle stage

38 core tests and the 29 unchanged legacy tests pass. Typecheck and both builds
pass. The single browser scenario includes the two deletion choices, one-step
undo, retained child/editor identity, creation, copying and grid arrangement.
The old content/container flows were rerun alongside these actions. Temporary
focused runs diagnose failures without adding more permanent scenario files.

Legacy was also opened in an isolated browser context: F creates a folder,
Duplicate makes a second object, Backspace deletes the copy, Undo restores it,
and Mod+G invokes grid arrangement. The source baseline stays unchanged.
`output/playwright/library-delete-options.png` records the new choice surface.

Deletion intentionally ends a removed component's lifetime. Undo restores its
serialized data; only the keep-contents branch promises retained child nodes and
local component state throughout the operation.

## Navigation stage

The consolidated browser smoke passes with no runtime errors, including the earlier
content/container flows and the new navigation/menu chain. Core tests remain in
one file (38 tests); browser checks remain in one scenario. Same-fixture legacy
Fit comparison and optional camera API consumer results are documented in
`react-library-navigation.md`. Temporary diagnostic fixtures are not shipped.

## Interaction states and compact controls

The browser core scenario now verifies nested folder -> stacked pile -> expanded
stack -> closed stack -> closed folder, including clicking the parent folder while
the stack is expanded. This click is consumed at the stack focus level. Retained
child/editor identity survives the entire chain. Compact controls keep the same
accessible names; creation is reached through the plus menu. See
`react-library-interaction-states.md` for the state contract. Core tests (38),
typecheck, library build and the consolidated browser regression pass.
