# Spatial native folder / unfold logic recovered from ARM64

2026-10-14. Read-only analysis under REA investigation workflow. Target: `/Applications/Spatial.app/Contents/MacOS/Spatial`, universal SHA-256 `8f3fac07b2d23a9357843a9bcb2ba365217708f91c9706dd7b9d482cd9250887` (identity carried by existing REA metadata evidence `ev_5a9ce1a76d1a80a5902b6741e717d45aea31fd69701b40884fabc1be6660d740`). The findings below are **supplementary llvm-objdump / Mach-O byte evidence**, not fabricated REA decompilation evidence IDs. Addresses are unslid ARM64 virtual addresses. No native GUI input, injection, binary change, user database access or runtime execution was performed by this worker.

## Verified native constants and call chains

| Behavior | Recovered value | Instruction / data evidence |
|---|---|---|
| Unfold spacing | 32 | Real constructor `0x10004ea30`, stores IEEE64 `0x4040000000000000` to ivar slot `0x1064dafc0` at `0x10004ea90–0x10004ea9c`; ObjC metadata names this `spacing`. |
| Unfold gutter | 32 | Same constant stored through `0x1064dafc8` at `0x10004eaa0–0x10004eaa8`; metadata names `gutter`. |
| Contents unfold spring | stiffness 240, damping 20, mass randomized 0.8–0.96 | Entry `0x10004a8c4` passes multiplier 1 at `0x10004aa90` to animator `0x10004b704`. Damping `20 * multiplier` at `0x10004b800–0x10004b808`; setter `0x10004b958`. Stiffness bits `0x406e000000000000` = 240 at `0x10004b964`, setter `0x10004b970`. Random 53-bit conversion multiplied by 0.16 at `0x10004bd14–0x10004bd38`, then `(0.8 + random) * multiplier` at `0x10004be0c–0x10004be18`, mass setter `0x10004bf80`. Same spring applied to transform and position operations. |
| Contents refold spring | stiffness 100, damping DBL_MAX, randomized mass 0.12–0.24 | Refold entry `0x10004ac04` iterates itemViews, calls `0x100153394` with animated=true at `0x10004b08c–0x10004b0a4`. Random conversion at `0x10015350c–0x10015353c`: `u*0.12+0.12`, upper endpoint0.24. Damping DBL_MAX and stiffness100 loaded at `0x1001536e8–0x1001536f4`, setters `0x100153818`, `0x10015382c`, `0x100153840`; later transform setters repeat same values at `0x100153efc–0x100153f28`. |
| Lid opening target | native positive X rotation20°, perspective m34=-0.0005 | Unfold entry passes angle20 and mass0.64 at `0x10004aa48–0x10004aa58` to `0x10014ea34`. Function builds identity, writes m34 bits`0xbf40624dd2f1a9fc` = -0.0005 at `0x10014eaa0–0x10014eab0`, converts degrees using literal `0x100c9e1c8` = pi/180 and rotates axis(1,0,0) at `0x10014ea98–0x10014eac8`. |
| Lid opening spring | stiffness100, damping10, mass0.64 | `0x10014eda8–0x10014ede0`. Mass passed through d8 from function argument. InitialVelocity=0, allowsOverdamping=false follows. |
| Lid hinge | anchorPoint(.5,0), position(midX,0) in native layer coordinates | `0x10015810c–0x100158150`. x26 tracks lazy lidContainer offset loaded from `0x1064af230` at `0x100157224`, saved stack+0x30 then reloaded at `0x100157e80`. Web origin/sign requires explicit native-to-CSS Y-coordinate conversion; literal native tuple is verified. |
| Lid closing timing | starts after0.1s, mass0.32 | Refold schedules closure `0x10004e07c` with delay loaded from `0x100c9e1d0`=.1 at `0x10004af28–0x10004af3c`. Closure loads `0x100c9e198`=.32, calls `0x10014f4bc` at `0x10004e090–0x10004e094`. |
| Lid closing target / spring | identity transform; stiffness100, damping DBL_MAX, mass0.32 | `0x10014f4bc` gets same lidContainer; identity loaded at `0x10014f74c`; setters `0x10014f828`, `0x10014f840`, `0x10014f854`. InitialVelocity=0; allowsOverdamping=false follows. |
| Open lid shadow | opacity→1, stiffness250, damping10, mass0.64 | Open helper calls accessor `0x100154410` at `0x10014efac`, mapping lazy slot `0x1064af258` (`lidShadowGradient`). Opacity string built, target1 at `0x10014f19c–0x10014f1c8`. Spring setters `0x10014f200–0x10014f230`. Stiffness bits`0x406f400000000000`=250. Model opacity1 at `0x10014f450–0x10014f468`. |

Mass interval notation states numerical bounds; exact endpoint inclusion depends on RNG helper `0x100264d84`, not fully decoded. There is a specific equality branch for the upper endpoint in each conversion.

### Class identity and state machine

Swift/ObjC metadata identifies `CanvasUnfoldAnimator` at class metadata `0x1064a7320`, descriptor `0x106386478`, and `CanvasFolderView` at metadata `0x106489650`, descriptor `0x10638975c`.

The live constructor provenance is stronger than an unused coder initializer: `CanvasFolderView` lazy accessor `0x1001541fc` allocates `CanvasUnfoldAnimator` then calls constructor `0x10004ea30` at `0x100154244`.

Unfold entry `0x10004a8c4` checks folder state byte==1 (`0x10004a97c–0x10004a984`), sets state2 (`0x10004a9f4–0x10004a9f8`), captures Date.now, unhighlights, calculates layout via `0x10004f0ac`, adjusts alignment via `0x10004b3c8`, adds shadow intensity.5/mass.16, rotates lid, and animates contents. Failure branch embeds `unfoldContent:fail:1` at `0x10004ab70`.

Refold entry `0x10004ac04` checks state2, clears unfoldDate, updates folder's views under CATransaction disabled actions, changes state to0 or1 depending whether contents remain, unhighlights, resets labels/content chrome, schedules lid reset after.1s, and calls the per-item fold transform helper. These are direct state-transition instructions; names folded/unfolded are supported by control flow and existing metadata, not inferred from strings alone.

### Layer ownership

`0x1001543bc` gets lazy slot `0x1064af230` = lidContainer. `0x100154410` gets slot `0x1064af258` = lidShadowGradient. The lid is independently transformed, not the whole folder including text/sticker/back shell. This directly supports separating the browser front lid from the body and contents.

### Timing and interruption semantics

Native helpers read `presentationLayer` then `valueForKeyPath` for fromValue when no explicit override is supplied, e.g. `0x10014ebb4–0x10014ec28`. Animation initialVelocity is set to0. Thus current visual position is recovered on replacement; this does **not** establish physical velocity preservation. Browser velocity carry-over is a deliberate continuity behavior unless runtime evidence proves otherwise.

The helpers use `settlingDuration` to assign duration (multiple paths), set allowsOverdamping=false, and may apply named CAMediaTimingFunction objects. DBL_MAX damping is observed setter input. A browser should not numerically integrate DBL_MAX; treating it as critical damping is a platform-compatibility interpretation requiring CA semantics validation, not an extracted literal damping value.

## Literal table, read directly from ARM64 slice

| Address | Double |
|---|---:|
|0x100c9c100|0.24|
|0x100c9c110|0.48|
|0x100c9e198|0.32|
|0x100c9e1c8|0.017453292519943295|
|0x100c9e1d0|0.1|
|0x100c9e1d8|0.16|
|0x100c9e1e0|0.8|
|0x100c9e1e8|0.64|
|0x100c9e228|0.12|

## Retained evidence and reproducibility

- `evidence/native-arm64-disassembly.txt`: full shared `xcrun llvm-objdump --macho --arch=arm64 --disassemble` output.
- `evidence/native-objc.txt`: ObjC metadata, ivar names and lazy storage mappings.
- `evidence/folder-unfold-init.asm`: constructor and surrounding code.
- `evidence/folder-unfold-animation.asm`: unfolding animation, bounded excerpt.
- `evidence/folder-shell-open.asm`: lid open/reset helpers, bounded excerpt.
- `evidence/folder-open-motion.asm`: includes refold item helper `0x100153394` despite early exploratory filename.
- `evidence/folder-lid-motion.asm`: label/chrome reset, not the primary lid transform despite early exploratory filename.
- `evidence/folder-view-arm64.asm`: folder layer setup, including hinge.
- `evidence/folder-layout-arm64.asm`: main unfold layout/refinement, not fully reconstructed.

Commands: `lipo /Applications/Spatial.app/Contents/MacOS/Spatial -thin arm64 -output /tmp/folder-spatial-arm64`; virtual addresses in the cited __TEXT region map to thin-file offset `VA-0x100000000`; doubles read using Python struct.unpack_from('<d', bytes, offset). LLVM's ObjC message annotation can carry stale selector labels across branches; selector-reference loads and actual addresses are preferred over a stray propagated message comment.

## Remaining unknowns

Full packing/refinement algorithm, native-to-browser lid transform coordinate mapping, exact CA settling/timing-function behavior, random generator endpoint behavior, all hover/semi-unfolded paths, and runtime interruption velocity were not fully established. Layout includes collision refinement and line wrapping; spacing/gutter32 alone is not a claim to have recovered the complete layout. No video timing was used to derive the values above.

## REA / Hopper corroboration after provider recovery

The task-owned REA bridge subsequently completed Hopper analysis, and the following recovered `analyze_function` dossiers have now been cross-checked against the instruction trace above. Each JSON wrapper binds the same source SHA-256 and procedure address. They contain provider-specific pseudocode, assembly, references and limitations; no new fabricated ledger Evidence ID is assigned here.

| Retained dossier | Corroborated claim |
|---|---|
| `evidence/rea-hopper-0x10004ea30.json` | Constructor names `CanvasUnfoldAnimator_spacing` and `gutter` explicitly, both assigned `0x4040000000000000` (32). |
| `evidence/rea-hopper-0x10004a8c4.json` | State1→2; calls layout04f0ac, lid14ea34, contents04b704. |
| `evidence/rea-hopper-0x10004b704.json` | Iterates unfoldedItems; damping multiplier and random mass arithmetic; transform/position spring setup. |
| `evidence/rea-hopper-0x10004ac04.json` | State2→nonempty flag; schedules closure04e07c; iterates folder itemViews through153394(animated1). |
| `evidence/rea-hopper-0x100153394.json` | Fold geometry fits content to folder bounds; mass arithmetic0.12+random*0.12; critical-request damping bits and stiffness100. |
| `evidence/rea-hopper-0x10014ea34.json` | Independent lid accessor1543bc and perspective bits, rotation operation, second shadow opacity animation. |
| `evidence/rea-hopper-0x10014f4bc.json` | Same independent lid accessor, presentation-layer start values and reset animation. |

**Decompiler limitation:** Hopper often renders floating-point Objective-C arguments as stale `r2` and loses AArch64 floating-point register ABI in function signatures. For example it prints `[r19 addShadowWithIntensity:0x1 mass:0x0 animated:r4]` where disassembly explicitly sets d0=.5, d1=.16, w2=1. Likewise spring setters appear `setDamping:r2`. Therefore exact numerical claims remain grounded in register loads and literal decoding, not blindly translated pseudocode. The dossiers support call structure and ownership; they do not replace the instruction evidence.

Hopper reports that complete function body ranges are unavailable through its public Python API and unresolved native calls are not exhaustively represented. This is not original Swift source recovery. No contradiction to the constants above was found in the seven reviewed dossiers. These dossiers do not establish layer Y-axis flipping or runtime coordinate-system orientation; native anchor(.5,0) remains the verified fact and CSS bottom/sign mapping remains an explicit adaptation.

## Core Animation compatibility check

The installed Apple SDK `QuartzCore.framework/Headers/CAAnimation.h`, lines284–287, explicitly states that `allowsOverdamping=false` treats overdamping as critical damping. The browser therefore maps the observed DBL_MAX setter to `2 * sqrt(stiffness * mass)` rather than integrating DBL_MAX. This is platform-documented behavior; exact compositor sampling and settling heuristics remain different. Official reference: https://developer.apple.com/documentation/quartzcore/caspringanimation/allowsoverdamping.
