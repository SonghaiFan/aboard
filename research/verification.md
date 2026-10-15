# Verification — 2026-10-14

## Local implementation

`npm test`: 19 passing Node tests after the motion iteration. Covers pointer-anchored zoom and clamps, rotated selection geometry, nested folder document round-trip, invalid/cyclic references and geometry, corner-style preservation, media/URL validation, and bounded undo/redo branches.

`node --check src/app.js` and `node --check server.mjs`: passed. Local HTTP root returned 200. This directory was initially empty and is not a Git repository; no commit or deployment was made.

## Initial browser verification (before Stack iteration)

Playwright CLI with installed Chrome, isolated temporary browser contexts. Desktop viewport 1440 × 960; narrow viewport 390 × 844. No existing browser database was cleared. A proposed persistent-store reset was rejected by automatic approval review, so subsequent verification used fresh, separate contexts instead.

Core sequence completed without assertion failure:

1. Drag translation matches pointer movement.
2. Undo restores the original location.
3. Double-click edits the selected note without creating an extra object.
4. Edited note persists after page reload.
5. Corner drag resizes the object.
6. Rotation handle changes its transform.
7. Folder opens its three children.
8. Back returns to the parent canvas.
9. Adding a sticky creates an editable object.
10. Duplicate adds a second object.
11. Delete removes selection.
12. Undo deletion restores it.
13. Search matches note body text.
14. Zoom control changes magnification.
15. Checkbox state survives reload.

Extended sequence returned 11 passing checks and no browser page errors:

1. Shift-click selects two objects.
2. Grouping creates a folder and removes its children from the parent view.
3. Opening that folder shows exactly its selected children.
4. Moving out restores an object to the parent.
5. Local PNG imports successfully.
6. JSON backup downloads.
7. Exported backup imports and restores the previous object count.
8. New space starts with an independent empty canvas.
9. Toolbar fits the 390px viewport.
10. Editor fits the narrow viewport; content can be edited and saved.
11. No `pageerror` events in this sequence.

Screenshots: `output/playwright/desktop.png`, `output/playwright/verified-desktop.png`, `output/playwright/mobile.png`. Export/import fixture: `output/playwright/test-backup.json` (test data only).

## Fixes prompted by verification

- Pointer capture moved from viewport to the actual item so double-click events retain the correct target.
- Aspect-ratio resizing now bounds width and height together.
- Grouping, text paste/drop and asynchronous media import enforce object limits.
- Folder first-entry fitting checks whether a viewport existed before render initializes it.
- Removed the 60 MB import-only restriction that prevented restoring larger valid exports; large imports remain device-memory dependent.
- Save completion clears dirty state only when the completed revision is still current.

## Stack iteration - native comparison and browser verification

Direct native evidence and limitations: `native-comparison.md`. Native single-click Stack opening and outside-click closing were captured successfully in the built-in Demo. No exact animation constants were extracted.

All tests use fresh isolated browser contexts. The Stack iteration passed 38 browser checks across three scenarios:

- `tests/browser-membership.scenario.js`: 12 checks for click/spread, retained nodes, motion, return to original position, unstack, undo, keyboard stacking, persistence, image preview and runtime errors.
- `tests/browser-drag.scenario.js`: 6 checks for drag/dwell merge, spread, member pull-out, singleton dissolution, undo and runtime errors.
- `tests/browser-stack.scenario.js`: 20 checks across 5 isolated contexts. Covers reverse-motion first-frame continuity (<1 px difference in a synchronous before/after sample), partial Stack-to-folder grouping, child membership, folder navigation, reload validation, arrow-key extraction, preview hit-testing above shade, destructive-key suppression in preview, repeated Escape cleanup, editor save/reload, CDP two-pointer pinch, 390px toolbar bounds and reduced-motion behavior.

The continuity sample dispatches a DOM keyboard event synchronously to compare geometry within the same task; the other keyboard/pointer scenarios use Playwright input. Touch evidence is Chrome emulation via CDP, not a physical device.

Screenshots inspected: `output/playwright/stack-desktop.png`, `stack-open.png`, `stack-preview.png`, `stack-mobile.png`.

Fixes prompted by this iteration include stale Stack camera snapshots, partial grouping across folders, keyboard movement hidden by scatter geometry, preview stacking contexts, preview cleanup reentrancy, Escape precedence in the editor, and the fixed-position search button inside a blurred ancestor. The drag test initially raced initial layout; subsequent runs explicitly wait for layout settlement and target the visible top member.

## Motion iteration

See `motion-calibration.md` for video evidence, physical spring tuning, original-canvas folder transitions, and pull-out limitations. The existing 38 browser checks were rerun, plus 16 folder/pull-out checks and 16 actual WAAPI checks. Five additional front-shell checks verify actual opening overlap occlusion, bounded paint layers, subtle shell response, and exact resting-state restoration. The 54 interaction checks were rerun after the paint-layer correction. Total: 75 browser assertions. Folder opening now unfolds children in place; earlier separate-container navigation descriptions are historical.

## Not established

No pixel-equivalence claim. Native folder and shared pull-gate/cancel constants now have instruction-level and Hopper corroboration; see native-motion-implementation.md. Full larger Stack packing, Stack handoff, CSS/native coordinate mapping and runtime dispatch remain incompletely verified. No real touch device test or browser matrix. Imported video playback/codecs were not tested. Full Markdown, semantic search, website snapshot capture and native integrations remain outside the implementation. Cloud sync was explicitly excluded by the user. No deployment was made.


## Native parameter recovery pass

REA6.4.0/Hopper6.6.0-demo recovered13 focused function dossiers. `native-motion-implementation.md` links installation/recovery and application evidence. 22 Node tests pass. Current browser checks: membership12, drag6, Stack20, folder/pull18, native motion10, folder shell11 =77 assertions. The added500-point branch initially exposed a test setup omission (undo collapses the Stack); reopening before pulling fixed the scenario, with no weakening of the threshold assertion. Earlier motion counts are historical.
# Text / folder filing follow-up — 2026-10-14

- 24 Node tests pass; `node --check` passes for app, text-editor, motion and server modules.
- 126 isolated browser assertions pass across text-editor22, folder-filing11, folder-pull18, folder-shell11, stack20, membership12, drag6, native-motion10 and motion-engine16. Relevant suites were rerun after the two-stage filing update.
- Two-stage filing checks observe `gather` then `sink`, actual lower z-order beneath the shell, intact Stack identity, one-step undo, reload persistence, mixed-folder rejection, pointercancel and blur.
- Text checks cover real viewport geometry, safe Markdown and links, exact source preservation, save/discard, long-title resize, oversized source cards, quick dismissal and reduced motion. Desktop1440×960 and mobile390×844 screenshots were inspected; the preview toggle and close button have separate hit areas.
- A fixture startup timeout was resolved by waiting for the seeded canvas to mount before replacing isolated IndexedDB data. A manual visual check initially used an obsolete close-button selector; it was corrected to `#close-editor`. Neither failure was reported as an application pass.
- User browser storage was not cleared. No deployment or cloud synchronization was performed.

Details and remaining native mapping boundaries: [text-folder-implementation.md](text-folder-implementation.md).


## 2026-10-15 — direct rich text and native folder acquisition

- `npm test`: 26/26 passing.
- Nine isolated browser scenarios: 133 reported assertions passing (text26, filing14, drag6, folder-pull18, shell11, membership12, motion16, native-motion10, stack20).
- Rich-text coverage includes direct selection/input, save/discard, unchanged-source preservation, undo/redo, list continuation, synthetic composition guard, safe formatted paste and serialization/reopening. Synthetic composition is not a physical macOS IME acceptance test.
- Folder coverage includes fast-pass rejection, slow movement acquisition through the native left edge, cancellation, atomic mixed-folder rejection, Undo and persistence.
- Stack regression initially timed out on the obsolete default folder name `A few things`; updated its locator to the already implemented native `Untitled`, then all20 assertions passed.
- Screenshot inspected: `output/playwright/direct-rich-text-desktop.png`. User's current IndexedDB was not touched.
- Fresh REA/Hopper dossiers for folder acquisition, attributed paste and composition-aware Enter were exported with a provider-neutral snapshot; REA session closed successfully. Native runtime behavior was not mutated or claimed as tested.
- Remaining differences: browser contenteditable/undo and velocity estimator are adaptations; full native Markdown typing grammar, formatting toolbar, save timing and activeSnapGuide kind1 behavior are not reconstructed.

## Later 2026-10-15 — native toolbar, marker input and saving

-26/26 Node tests pass. Updated editor26 and Stack20 browser assertions pass. New native-text scenario36 assertions pass, covering selection formatting and undo, native documented shortcuts, three heading prefixes and task/bullet/numbered space conversions, synthetic composition bypass, checkbox state, underline/strike/highlight/code roundtrips and live1-second debounce/restart/close/reload persistence. Total82 assertions across these three scenarios; other previously verified scenes were not rerun for this editor-only update.
- Screenshot native-text-toolbar.png inspected. Tests use fresh browser contexts, preserving user storage.
- REA canonical bundle rea-notes-editing-2026-10-15.json contains80 Evidence records; replay snapshot retains70 primitive entries. Session successfully closed. Native static evidence, browser validation and UI placement adaptations remain distinct.
- Remaining limits: complete inline Markdown delimiter grammar, arrow/autolink conversion, native toolbar exact geometry/motion and CoreData-vs-browser unload behavior.

## Final 2026-10-15 — continuous text, inline conversions and native Toolbar motion

-26 Node tests pass. Five browser scenarios pass with136 reported assertions: inline/Toolbar33, native-text36, editor26, continuity21 (desktop, phone, rotated source), Stack20. Fresh contexts preserve the user's current IndexedDB.
- Actual body/title DOM identity is retained through open, close, repeated open and scrolled close. First glyph position changes by less than1px at opening; text column width stays fixed through the open transition. No duplicate ghost is created. These measurements do not constitute a native-vs-browser frame-rate comparison.
- Inline tests cover completed and nested emphasis, highlight, underline, strike, code, safe links, subsequent plain input, conversion Undo/Redo, literal code and intraword underscores. Preview checkbox edits still persist into the opened document. Native Unicode/flanking and undo coalescing equivalence remain bounded.
- Toolbar desktop settled geometry verifies436×58, horizontal center and32 bottom inset; visibility retains the element during the recovered hide spring and hides only afterward. Viewport cap/horizontal overflow on phones and DOM hit geometry are adaptations.
- Original task-owned REA/Hopper recovery produced12 function dossiers and a SHA256 manifest. Native source SHA stayed unchanged; REA session is closed. See native-inline-toolbar-continuity.md for constants and coverage limits.
