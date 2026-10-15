# Spatial runtime comparison — 2026-10-14

This documents the earlier runtime pass. Motion implementation values below were superseded by `motion-calibration.md` after the user supplied interaction videos.

Target: Spatial 1.0.22 (71), `/Applications/Spatial.app/Contents/MacOS/Spatial`, PID 24690, bundle `com.44x.spatial`, CGWindow 44649. The native window was temporarily resized to 1440 × 960 for inspection. Captures use ScreenCaptureKit's selected-window filter, not a full desktop screenshot.

## Direct observations

- `evidence/native-initial.json`: actual REA `observe-native-ui` output, Evidence ID `ev_7f42e7860195b52184d20cddc386096be2035e3e39f349d28632ed624f1a4720`. Its image is extracted as `native-initial.png`. Custom canvas controls largely expose images/static text without AX actions.
- `native-spaces.png` and `native-demo.png`: navigated from the original frank space to Spatial's built-in Demo. No note text or membership was edited.
- `native-overview-3.png`: Demo after using native Cmd-minus to bring the full arrangement into view.
- `native-stack-open-confirmed.png`: one click on the two-note pile at window-local (1230,350) opens it. The two cards spread horizontally; nonmembers fade strongly; identity/membership remains visually a collection.
- `native-stack-close-confirmed.png`: one click on verified empty space at window-local (700,200) closes the spread and restores the preceding overview. This is the successful outside-click evidence.
- `native-stack-scattered.png`: a separate opening near the viewport edge shows camera movement to accommodate the spread.
- `native-stack-close-900.png`: despite its exploratory filename, this depicts **image detail**, not Stack closure. It shows the native white detail background, back button, image, color samples, resolution/filename/date and bottom actions. It must not be cited as successful Stack-close evidence.

Opening the built-in Stack advanced Spatial's tutorial indicator from 04/10 to 05/10. This was a side effect of the observed native interaction. Screenshot helpers verify process identity and refuse physical clicks if Spatial is not frontmost; such refusals produced no target click.

## Timing limitations

`native-stack-close-frames.json` records actual capture start/end timestamps. The first screenshot call began about 193 ms after the sequence start and finished about 762 ms later; later nominal deadlines had already elapsed. This sequence is unsuitable for deriving spring parameters or claiming frame-by-frame timing equivalence. Its filename also does not identify the eventual view reliably. No exact native spring, duration, drag dwell, or pull-out threshold was recovered.

## Evidence-backed implementation and explicit choices

The browser implements persistent Stack membership separately from temporary spread state, click to spread, outside-click/Escape to close, muted nonmembers, camera accommodation, member extraction, drag-over merging, unstacking, grid layout and undo. Static evidence for drag/drop states and the native keyboard mappings is in `stack-static.md`.

The numeric layout and motion are reconstruction choices: deterministic fan offsets, 28 world-unit grid gaps, 180 ms merge dwell, 4 px drag threshold, and cubic-bezier(.22,.8,.25,1) layout/camera motion (420 ms). Media opens in 440 ms and closes in 360 ms; editor transitions use 380/260 ms. These values were not decoded from Spatial. Three-or-more-member layout, native pull-out inertia, and folder morphing have not been established by runtime comparison.

Each visible object retains its outer DOM node through pile/spread/media states. Interrupted layout/camera effects sample their current transform before retargeting. Reduced-motion preference skips spatial animations. Folder navigation is a separate container change, rather than a proven recreation of native folder transitions.

Cloud sync is outside this iteration. No CloudKit, account, native user database, or cloud API was inspected or modified. Local browser edits persist in IndexedDB.

## Native session cleanup

Returned to the original frank space (`native-restored-frank.png`). Requested the original window position (93,30) and size (3037,1410); macOS constrained the final captured window to 3037 x 1360 (`native-window-restored.png`). Demo zoom changed during inspection; note content and stack membership were not edited.
