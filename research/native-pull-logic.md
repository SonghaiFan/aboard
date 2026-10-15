# Spatial native Stack/Folder pull-out: recovered implementation

Inspected 2026-10-14. Read-only ARM64 static analysis of `/Applications/Spatial.app/Contents/MacOS/Spatial`, carrier SHA-256 `8f3fac07b2d23a9357843a9bcb2ba365217708f91c9706dd7b9d482cd9250887`. ARM64 slice starts at carrier offset `0x6544000`. Addresses below are unslid virtual addresses. In `__TEXT`, slice-file offset is VA minus `0x100000000`; add slice start for carrier offset.

The initial findings below came from **supplementary Xcode llvm-objdump disassembly and Objective-C/Swift metadata**. They were subsequently cross-checked against five saved REA Hopper analyze_function dossiers (see final section); those recovered bridge response files have no Evidence ID field, so no ledger ID is invented. They do not assert execution was observed. Raw bytes and decoded instructions are retained in `evidence/pull-focused-disassembly.txt`; class/ivar mapping in `evidence/pull-objc-ivars.txt`. No native GUI interaction, process attachment, injection, or binary modification was used by this worker.

## Recovered constants and ownership

Class metadata `_TtC8Untitled24CanvasMovePullOutInertia` at `0x1064a6e40` links descriptor `0x10638623c` and metadata accessor `0x10004592c`. ObjC ivar metadata establishes offsets, so these constants are not inferred from nearby strings.

| Field | Instance offset | Native value | Machine evidence |
|---|---:|---:|---|
| didBegin | 0x10 | false initially | constructor `0x1000462e8` |
| didSnapOut / didCancel | 0x28 / 0x29 | false initially | `strh wzr,[x20,#0x28]` at `0x1000462f8` |
| pullThreshold | 0x40 | **500.0** | constructor `0x1000462fc–304` loads q0 at literal `0x100c9e620`, bytes `0000000000407f40` |
| inertia | 0x48 | **1.0** | same q0 store; literal `0x100c9e628`, bytes `000000000000f03f` |
| snapOutDelay | 0x50 | **0.8 seconds** | `0x100046308–314` constructs `0x3fe999999999999a` |
| snapInDate | dynamic metadata offset | Date.now at construction | `0x100046374–394` |

Both constructor callers at `0x100035e30` and `0x100035f64` allocate this class and call initializer `0x100046288`, supplying callback `0x10004492c`. These branches correspond to two container contexts; exact Stack-vs-Folder branch naming awaits higher-level decompilation.

## Actual update logic

`0x100038f74` is a move update function. If `CanvasMoveAnimator` has a pull-out object at offset `0x30`, it calls **`0x100046e30`**, passing the selected item views and its d2/d3 translation arguments, then returns without taking its ordinary move path.

Within `0x100046e30`:

1. Require an exit callback and live canvas reference (`0x100046ee4–ef4`).
2. On first update, capture original transforms (`0x100045c1c`) and initialize placeholders (`0x1000463bc`); set didBegin (`0x100046efc–f1c`).
3. Calculate `Date.now.timeIntervalSince(snapInDate)` (`0x100046f20–f4c`).
4. **If elapsed > 0.8 seconds, snap out.** Literal at `0x100c9e1e0` is `9a9999999999e93f`; `fcmp` plus `b.gt` at `0x100046f58–60`. This update uses an inlined constant, not a load of the stored delay field.
5. Otherwise calculate Euclidean translation length `sqrt(dx²+dy²)` (`0x100046f64–7c`). Fetch canvas scroll-view magnification and compare against `pullThreshold / magnification` (`0x100046f80–fb0`). **If length exceeds that limit, snap out.** Thus the threshold is equivalent to **500 screen points** when input translation is in canvas coordinates; this coordinate interpretation is supported by the explicit magnification division but has not been runtime probed.
6. While neither condition is met, apply `CATransform3DTranslate(originalTransform, inertia*dx, inertia*dy, 0)` with implicit animations disabled (`0x1000471ac–258`). With constructor inertia=1, this is **one-to-one tracking**, not 0.34 resistance. Store translation in the pull object (`0x10004726c–270`).

The snap function `0x100045a28` sets didSnapOut=true, invokes exitBlock unless didCancel, then clears exitBlock. The callback thunk `0x10004492c` goes to `0x10003f510`; this eventually clears the owning move animator's pull-out reference (`0x10003f58c–59c`), enabling its normal movement path on subsequent updates.

Equivalent recovered core (reconstructed pseudocode, not original source):

```js
if (!exitBlock || !canvas) return;
if (!didBegin) { captureTransforms(); createPlaceholders(); didBegin = true; }
if (now - snapInDate > 0.8 || Math.hypot(dx, dy) > 500 / magnification) {
  didSnapOut = true;
  if (!didCancel) exitBlock();
  exitBlock = null;
  return;
}
for (const item of itemViews) item.transform = translate(original[item], dx, dy);
translation = { x: dx, y: dy };
```

**Important timing boundary:** the timestamp is recorded at pull-object construction, not proven to equal pointer-down time. Threshold is checked on update calls; this code does not schedule an automatic timer when the pointer is stationary. The outer input d2/d3 origin still needs caller-chain/runtime confirmation. Do not describe the 0.8 as an unconditional timer.

## Release before detachment: actual spring return

Move-end entry `0x100039fc0` detects a still-present pull object and calls **`0x100047298`**, rather than its normal release path. This helper marks didCancel (`0x100047304`), gets each saved original transform (`0x100047458`), and animates `transform` from the **presentation layer** (`0x100047544–5c4`) back to that saved transform (`0x1000476dc–754`). Original z-position is restored through `0x100046034` / `setZPosition:` (`0x1000473bc–3d4`).

Actual `CASpringAnimation` parameters:

| Parameter | Value | Location |
|---|---:|---|
| damping | **24** | `fmov d0,#24` at `0x100047784`, setDamping call `0x10004778c` |
| stiffness | **400** | `0x4079000000000000` at `0x100047798`, setStiffness `0x1000477a4` |
| mass | **random 0.512–0.768 per item** | `0x100047488–4a4`; `(U*0.4+0.8)*0.64`, endpoint 0.768 |
| initialVelocity | **0** | `0x1000477c4–7cc` |
| allowsOverdamping | **false** | `0x1000477dc–7e0` |
| duration | **settlingDuration** | `0x100047814–82c` |
| delay | **0** | d13 zero at `0x1000473a4`, added to CACurrentMediaTime at `0x1000477e8` |

Random constants: `0x100c9e630 = 0.3999999999999999`, `0x100c9e1e0 = 0.8`, `0x100c9e1e8 = 0.64`, `0x100c9e638 = 0.768`. The random source returns an integer converted by `ucvtf d0,x0,#53`; the upper endpoint is explicitly handled. The browser can use a stable per-item U for reproducible tests, but that is a browser implementation choice rather than exact native random lifecycle.

## Implementation implications and remaining gaps

- Replace guessed 30/65 px, 90 ms, 0.34 resistance with the recovered gated tracking logic for this path.
- Before gate crossing, retain membership and original transforms. Releasing returns with the recovered 400/24/random-mass spring, not the global camera spring.
- Crossing the gate calls the existing detach path; do not invent a post-release ballistic fling from the word “Inertia”. This function neither integrates velocity nor applies friction.
- Placeholder creation contains its own animation (`0x1000463bc`) and requires separate mapping. Its visible opacity/shape behavior is not fully reconstructed here.
- `0x10003f11c` (called by exit callback) performs membership handoff; exact screen-position/offset preservation across handoff still needs decompilation. Existing browser position continuity may be retained as an implementation safeguard, not claimed as fully recovered native code.
- No runtime proof of active dispatch on the installed app is claimed. The recovered methods are linked from the actual caller and constructor, so confidence is high for this binary's compiled path. Applicability to every Stack interaction (folded versus unfolded, multi-select, modifiers) remains narrower than a universal claim.

## Follow-up: handoff and creation call chain

Additional evidence: `evidence/pull-handoff-disassembly.txt` and `evidence/pull-handoff-rebase.txt`.

**Position rebasing is directly recovered for the folder branch.** The snap callback `0x10003f11c` synchronously calls `0x10003e978` at `0x10003f254`. At `0x10003eaec–0x10003eb08`, this helper loads the current pull object's stored `translation` (dynamic offset cell `0x1064dafa8`), negates both doubles with `fneg.2d`, and stores them at move animator offset `0x38`. Objective-C metadata identifies that slot as `inertiaTranslationOffset`. On the following ordinary move update, `0x100039048` loads those offsets; `0x100039174–178` adds them to incoming translation. Therefore the new movement uses `incoming translation - last pull translation`, preventing the accumulated pre-detachment displacement from being applied twice.

The threshold-crossing update calls the callback **before** writing its own current translation; the stored value is from the previous successful tracked update. This small frame distinction is present in the compiled path and should not be silently replaced by a guessed velocity spring.

The call chain for creation is now bounded to:

```text
CanvasView helper 0x1001bd9d8
  cancelActivityInItemViewsWithExcept:nil
  convert canvas point to content view, hit test, ensure selection
  CanvasMoveAnimator helper 0x10003563c (call 0x1001bdb30)
    chooses container branch
    allocation + initializer 0x100046288
      snapInDate = Date.now
```

The helper itself accepts a point (d0/d1), not NSEvent. Its direct caller was not found by branch search; it may be invoked through Swift protocol/vtable dispatch. **Pointer-down versus recognizer-began timing remains unproven**. The defensible timestamp is “at movement/pull-object creation”, and a browser should begin this clock at its own corresponding drag-start stage rather than claim native pointer-down semantics.

`0x10003e978` calls `0x10001c3e4` for each item with **zPosition 99**, not a spring stiffness: `0x10001c5dc–5ec` consumes that supplied double with `setZPosition:`. The same helper converts/reparents the view, sets its frame, and sets its layer transform to identity at `0x10001c704`. The immediate helper `0x10001c3e4–0x10001c74c` has no CASpring parameter setup. This provides stronger support for a reparent/rebase handoff than for the prior invented 450/34 catch-up.

However, handoff also dispatches a callback to `0x10001dcac` and a delayed callback after **0.2 s** (`0x10003ef8c–98`, literal `0x100c9e250`) through `0x100044b4c → 0x10001c7d0`. These callbacks are not fully traced here; their surrounding content/folder ownership changes and animation roles must remain unknown. Consequently this report does **not** assert that absolutely no animation participates in any handoff descendant. It establishes the exact rebasing and absence of velocity integration/catch-up constants in the recovered gate and immediate reparent helper.


## REA Hopper corroboration and scope correction

The completed Hopper analysis was inspected through task-owned REA `analyze_function` responses saved as:

- `evidence/rea-hopper-0x100046288.json` — constructor.
- `evidence/rea-hopper-0x100046e30.json` — gated update.
- `evidence/rea-hopper-0x100047298.json` — cancellation spring.
- `evidence/rea-hopper-0x10003f11c.json` — handoff dispatcher.
- `evidence/rea-hopper-0x10003e978.json` — folder handoff.

All five identify the same carrier SHA-256. Their caller graphs corroborate `0x10003563c → constructor`, `0x100038f74 → gated update`, `0x100039fc0 → cancel`, `0x10003f510 → handoff dispatcher → 0x10003e978`. The update pseudocode preserves the 0.8 elapsed comparison and magnification division. Cancellation pseudocode preserves random-mass literals 0.8/0.64/0.768 and native spring setter calls. No numeric correction to the disassembly-derived constants is required.

**Do not use pseudocode as the numerical authority:** Hopper's constructor output folds the three MOV/MOVK operations into erroneous `0xbff999999999999b`, while decoded machine instructions unambiguously produce `0x3fe999999999999a` (0.8). It also presents mixed-width `r20[index]` expressions and renders Objective-C floating-point setter arguments as untyped `r2`. The original instruction bytes, constant pool and actual d-register preparation establish the values in this report. These are known decompilation limitations, not contradictory native behavior.

**Scope correction:** Hopper resolves `folderWhereMoveBegan`, `pullFromFolderContext` and `CanvasFolderView_folder` inside `0x10003e978`. Therefore the negative-translation rebasing and z=99 immediate reparent helper above are specifically established for **folder extraction**. They must not be claimed as universally proven for Stack extraction. The dispatcher first conditionally invokes `0x100036890`, which appears to prepare Stack-related selection/context, but a bounded inspection of `0x100036890–0x100036b8c` did not find the same negative translation store. Exact Stack handoff positioning remains unresolved. The shared pull constructor/update/cancel routines and their parameters are still established independently of this narrower handoff branch.

Provider limitations retained from the dossiers: complete function-body ranges are unavailable via Hopper's public Python API; unresolved native calls are not represented as graph edges; detailed reference flags and external/thunk classification remain unknown. Pseudocode is a provider reconstruction, not original Swift source. No runtime interaction is established by these static dossiers.
