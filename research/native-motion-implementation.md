# Native motion recovery and browser application — 2026-10-14

## Tool installation and actual analysis

REA6.4.0 and official Hopper6.6.0-demo are configured for Codex. Hopper lives at `/Users/songhaifan/Applications/Hopper Disassembler.app`; `/Applications/Hopper Disassembler.app` links to it because the official launcher could not discover the user-directory installation through Spotlight. User selected Demo. Setup backed up `/Users/songhaifan/.codex/config.toml` to `.rea.backup`; the later REA-only startup hook edit has `.rea.hopper-timeout.backup`.

Doctor is healthy (`evidence/rea-hopper-final-doctor.json`). This session's client tool catalog cannot dynamically acquire the new MCP registration; CLI/REA bridge was used without restarting the conversation.

Published REA6.4.0 has a fixed120s Hopper startup default and ignores the newer repository's timeout environment setting. Spatial's first full analysis took much longer. `scripts/rea-long-startup.mjs` extends only that default to900s via a version-checked, process-local Node module hook; Codex's REA-only NODE_OPTIONS loads it. No licensing, authentication, permissions, target validation or executable bytes are changed. Future REA versions with a native timeout option should remove this compatibility hook.

The initial CLI timed out before the bridge became ready. After Hopper completed, `scripts/rea-recover-hopper.py` authenticated to this task's original private bridge, verified the original target path and SHA256, queried13 specific `analyze_function` dossiers, and requested `shutdown_document`. Successful closure is retained in `evidence/rea-hopper-recovery-cleanup.json`. Temporary bridge directories and the completed CLI were cleaned up. No unrelated Hopper document or original Spatial process was closed.

The13 JSON files named `evidence/rea-hopper-0x….json` contain real REA/Hopper bridge results with source digest, procedure, pseudocode, assembly, call edges and limitations. They are **raw bridge dossiers**, not canonical REA ledger records; no Evidence IDs were fabricated. The initial REA metadata Evidence ID remains in the detailed reports.

## Applied native behavior

| Operation | Applied recovered behavior |
|---|---|
| Folder contents opening | k240,c20, per-item mass U(.8,.96); zero initial velocity; current painted transform used when interrupted |
| Folder contents closing | k100, mass U(.12,.24), critical damping corresponding to native DBL_MAX with allowsOverdamping=false |
| Folder spacing/gutter |32 canvas units; full native packing remains unresolved |
| Separate front lid opening | perspective2000, X rotation20 degrees, k100,c10,m.64; label and sticker remain separate |
| Front lid closing |100ms delayed start, identity target, k100,m.32, critical damping; reopening cancels pending close |
| Pull before detach | One-to-one tracking, retain membership and original geometry |
| Pull gate | On movement update: elapsed>800ms OR canvas translation length>500/magnification; holding still alone does not trigger |
| Release before gate | Return to saved transform with k400,c24,mass U(.512,.768), zero initial velocity |

Previous guessed0.34 resistance,30/65px thresholds,90ms delay,450/34 catch-up, and lid scale/translation impulse were removed. The general camera/layout400/38 profile remains a reconstruction where this pass did not establish a native call-site-specific replacement.

Browser pointer-drag onset is the chosen analogue of native pull-object construction. The native construction date is proven, but its exact physical pointer-event timing remains unverified. CSS bottom hinge and rotation sign are the explicit native-to-browser coordinate adaptation; native anchor is(.5,0), and this pass did not establish every ancestor layer's flipped geometry. The full native lid-shadow gradient geometry and exact larger Stack packing remain unapplied rather than guessed.

The shared pull gate/cancel path is recovered. Folder handoff's negative translation offset is proven; complete Stack handoff and asynchronous descendants are still partially unresolved. Browser direct canvas coordinates preserve the current position without a reparenting offset; this is equivalent coordinate bookkeeping for the retained-node representation, not a claim of line-for-line native code.

## Verification

22 Node tests and77 browser assertions pass. Browser verification covers native physical profiles,3D matrix continuity, current position versus zero-velocity retargeting, critical close response, delayed close/reopen cancellation, actual card/front-shell overlap, separate stationary label, same-node folder reuse, persisted edits, Stack membership/undo, pointer tracking and both pull gate branches. Tests use isolated storage and leave the user's browser document intact.

Detailed source evidence: `native-folder-logic.md`, `native-pull-logic.md`. Pseudocode is not original source: Hopper mis-types some floating-point Objective-C arguments and mis-folds one MOVK constant, so numeric conclusions require instruction and literal-byte corroboration.
