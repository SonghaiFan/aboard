# Text presentation and folder filing implementation — updated 2026-10-15

Target reverified SHA-256: `8f3fac07b2d23a9357843a9bcb2ba365217708f91c9706dd7b9d482cd9250887`. This pass followed the REA workflow using the retained target identity, earlier Hopper dossiers, and new focused ARM64 instruction/literal analysis. No new Hopper decompilation session or native Spatial UI mutation was performed. Exact source addresses are in `native-text-motion.md` and `native-folder-archive.md`.

## Applied behavior

- Document and imported TXT/MD cards open into a viewport-sized presentation and return to their original card. The canvas object remains mounted. Long titles wrap; resizing, immediate dismissal, oversized source cards and reduced motion are handled.
- Text geometry uses confirmed native stiffness100, opening mass.48 and ordinary closing mass.32; effective critical damping and zero initial velocity on each new target. Current painted geometry is retained when interrupted.
- Markdown headings, paragraphs, emphasis, code blocks, list lines, quotes and safe links render without interpreting raw HTML. Editing retains the exact source string. Done or Command-Enter saves; Escape/close discards unsaved changes. These explicit save semantics are the existing web contract, not a recovered native persistence claim.
- Dragging cards or an intact Stack into a folder commits membership as one undoable operation. Its real DOM nodes remain mounted during collection and are parked afterward. Stack identity and unstack restore coordinates survive filing and reload.
- New folder collection rejects the entire selection if any member is a folder. Creation inside a folder is blocked. Existing legacy nested documents remain loadable to avoid losing user data.
- Pointer cancellation and window blur do not file items. Undo/import cancels in-flight collection without letting delayed callbacks act on replacement data.

## Recovered two-stage filing

1. Gather to the folder mouth: stiffness100, mass `(.24+.08U)*.48`, critical damping, zero initial velocity. Fit uses the recovered height−48, width−24, .96 maximum, .02 quantization and .72 factor.
2. Wait for every first-phase perceptual callback, matching the native shared completion counter. Then lower the whole group behind the folder shell: stiffness100, mass `(.16+.16U)*.48`, critical damping, native scalar initialVelocity2.

A local QuartzCore probe, independent of Spatial, instantiated `CASpringAnimation` with the recovered settings. For masses .1152/.1344/.1536 it returned perceptualDuration .21325838103160155/.2303453782046785/.24624956739107787 seconds and settlingDuration .4 seconds. The browser phase boundary uses `2π√(mass/stiffness)`, which matches these three observed values, and takes the maximum across cards. This is bounded local API corroboration, not a universal implementation claim.

Native first-stage root position is folder.midX, folder.maxY+96. The browser maps that to the folder's horizontal center and 96 canvas units above its top, then sinks to its center. Native root and inner transforms are represented by one browser transform. InitialVelocity2 is mapped to two normalized progress units/second, multiplied by each property displacement. This velocity-unit mapping is an adaptation: [Apple's CASpringAnimation documentation](https://developer.apple.com/documentation/quartzcore/caspringanimation/initialvelocity) confirms direction semantics but does not specify normalization; UIKit's similarly named API is not used as proof for Core Animation.

## Remaining differences

- Direct rich-text editing now replaces preview/source switching. Unchanged blocks preserve original Markdown; edited blocks serialize supported formatting. Full Markdown typing grammar, native formatting toolbar and persistence timing remain incomplete.
- Folder acquisition now uses the full frame intersected with a strict128 radius around native(midX,midY−12), plus gesture speed<200 when no native activeSnapGuidekind1 exists. CSS coordinate/rotation mapping and the browser velocity estimator remain adaptations. The recovered24°/.32 lid response binding to hover remains an adaptation. No dwell or release re-hit was added.
- CSS Y mapping, independent root/inner-layer decomposition, exact shadows, notes margins and secondary opacity channels remain imperfect. Browser spring termination uses the existing position/speed thresholds rather than Core Animation's exact settlingDuration.
- Cloud synchronization remains outside scope.

## Validation

Node tests and isolated browser scenarios cover the applied paths; final counts are recorded in `verification.md`. Browser contexts were created and closed independently of the user's current canvas. Screenshots: `output/playwright/text-fullscreen-desktop.png`, `text-fullscreen-mobile.png`.

## 2026-10-15 REA follow-up

A fresh REA/Hopper session analyzed 0x100002320 (folder acquisition), 0x100481004 (rich paste), and 0x10047b530 (Enter/composition). Canonical Evidence and a replay snapshot are saved under `research/evidence/rea-richtext-hit-2026-10-15*`. The original native app was not modified. Browser direct editing supports selection, undo/redo, block editing and sanitized rich paste. Clipboard sanitization and Markdown serialization are browser adaptations.

## Later 2026-10-15 update

Notes now update their model while editing and save after1000ms without further changes; Escape closes preserving edits. The previous explicit-discard description above is historical for Notes, and still applies to other editor types. Added eight native toolbar actions, nonempty-selection visibility, native documented shortcuts and confirmed space-triggered1–3headings/bullet/task/numbered markers. See native-notes-toolbar.md, native-markdown-input.md and native-note-saving.md for exact chains, canonical evidence and remaining differences.
