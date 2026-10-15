# Motion iteration — supplied-video calibration

> Historical video-calibration pass. Numeric estimates and resistance described below are superseded by `native-motion-implementation.md`, `native-folder-logic.md` and `native-pull-logic.md`.

The user supplied six local press-kit MP4s on 2026-10-14. `video-stacks.md` and `video-folders.md` preserve source hashes, frame times, screenshots and limitations. The clips are stable visual references; they do not establish the installed build or native input-to-frame latency.

## Implemented from visual evidence

- Folder single-click unfolds children **on the existing parent canvas**, rather than navigating to a new canvas. Children grow/travel out from the folder mouth, form a horizontal bottom-aligned row above the retained shell, and shrink back into it on outside-click/Escape. Nonmembers fade; the camera accommodates the revealed content. This matches Spatial.mp4 approximately 0.55–0.85s and 1.20–1.45s.
- One to three Stack members spread horizontally with aligned lower edges, as in Spatial.mp4 around 2.2–2.5s. Larger groups retain a deterministic row/column fallback; the exact variable-size packing in Stacks.mp4 is not yet reproduced.
- Layout and camera effects now use a sampled analytic damped oscillator rather than cubic-bezier easing. Interrupted transitions inherit both current painted position and current physical velocity. The same object nodes survive folder parking/reopening and Stack spread/refold.
- Stacks.mp4 shows fast travel with strongly damped settling, without prominent bounce. Reconstruction parameters are stiffness 400, damping 38, mass 1. A zero-velocity 100-unit move completes 99.128% by 300ms and 99.949% by 400ms. These are implementation measurements, **not recovered native constants**. Exact settling continues through the faint tail.

## Stack pull-out: architecture-backed reconstruction

Static names establish pull thresholds, delayed snap-out, original transforms, placeholders and an inertia object (`motion-static.md`). Supplied videos show no member pull-out. Consequently these values remain deliberate tuning choices:

- Short pull moves the card by 34% of pointer displacement and leaves membership unchanged.
- Detach requires 30 screen pixels plus 90ms; a decisive 65px pull can detach immediately.
- A temporary placeholder preserves the original slot. Crossing the threshold hands the rubber-band velocity to a faster spring (450/34/1) that catches up to the pointer; the spring retains velocity when released or retargeted.
- Release below threshold returns to the slot with no persisted edit. A completed extraction is one undo operation. No long post-release ballistic fling was added without evidence.

## Verification

19 Node tests pass, including analytical spring initial conditions, all damping regimes, position/velocity reversal, exact settlement, bounded projection, velocity expiry and first-millisecond regression coverage.

`tests/browser-motion-engine.scenario.js`: 16 actual WAAPI checks passed in normal/reduced-motion isolated contexts. A real first-segment interpolation error was found: 8.33ms linear segments lost about 22% of reversal velocity. Additional 1/2/4ms samples fixed it; the first 1ms interval now matches the analytic trajectory within 1px/s.

`tests/browser-folder-pull.scenario.js`: 16 browser checks passed for original-shell retention, bottom-aligned rows, above-folder geometry, interrupted reversal (<1px), same child nodes after reopening, editable/persisted content, short-pull resistance, membership retention, snap-back, detachment, placeholder cleanup and one-step undo.

Existing membership (12), drag/drop (6), and broader Stack regression (20) checks were rerun against the new implementation. All contexts use separate temporary storage; no user browser data was cleared.

## Native capture boundary

`evidence/folder-close-stream/` contains a selected-window 60fps-requested capture and actual timestamps. The native view/content changed between prior observation and recording, so this exploratory sequence is **not used as a clean folder or inertia measurement**. Native input was paused, and the supplied videos became the reference. No further native input or attempts to restore concurrent user changes were made after the video handoff.

Remaining uncertainty: exact native spring constants, true drag threshold/delay/velocity curve, larger mixed-size Stack packing, and performance on physical touch devices. Cloud synchronization remains excluded.

## Folder front-shell correction

The supplied close-up requires the front shell to occlude cards during emergence and return. The previous item z-indices exceeded the CSS signed integer range and clamped to the same value, allowing later child nodes to paint above the shell. Render now assigns bounded relative paint ranks, with unfolded children below the retained folder shell and previews above both. These priorities are also preserved during drag positioning.

The front surface has its own spring (480/32/1), with a small opening impulse and a 2px/1.5% compressed resting response; closing restores its exact original transform. It uses the same current-frame/velocity interruption mechanism as cards. These are reference-guided tuning choices, not measured native constants.

`tests/browser-folder-shell.scenario.js` passes five checks: a real opening overlap at 60ms, front-shell hit/paint precedence at overlapping card positions, bounded distinct layers, subtle shell displacement/compression, and exact closed-state restoration. The captured frame is `../output/playwright/folder-shell-midframe.png` and was visually inspected. Browser contexts remain isolated from user storage.
