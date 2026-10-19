# Native Folder / internal archive action

2026-10-14, read-only supplementary ARM64 analysis using existing REA-derived target identity and retained LLVM evidence. Target SHA-256 `8f3fac07b2d23a9357843a9bcb2ba365217708f91c9706dd7b9d482cd9250887`. No native UI control, new Hopper session, process injection or source edits. Addresses below are unslid ARM64 VA.

## What “archive” means here

There **is** an internal `archiveButton`; it must not be dismissed as absent. Its owner is `CanvasToolbar`, whose ObjC metadata places `$__lazy_storage_$_archiveButton` at offset variable `0x1064b0080` (`native-objc.txt`, around11402). The lazy accessor loads this variable at `0x1001af5d8–0x1001af5dc`.

The actual button title constructed by this accessor is **Folder**, encoded as Swift small string using low little-endian bytes `46 6f 6c 64 65 72` at `0x1001af7b8–0x1001af7c8`. The title and icon setup goes to button initializer `0x10025224c` at `0x1001af7e0`.

The button's installed action is closure `0x1001b4974` (stored at `0x1001afd64–0x1001afd6c`). That closure branches to `0x1001b3300`; it resolves the toolbar's canvas, obtains selection, and calls `0x1001c55b4` at `0x1001b33c4`. That operation constructs title **Untitled**, passes selected items and their bounding-box midpoint to `0x100010190` at `0x1001c5bec–0x1001c5c1c`, then calls `0x100010c10` at `0x1001c5c30`. The latter has the literal `:: UNDO >>> Queued Create Folder` at `0x100010d28`.

**Conclusion:** this recovered internal archive action is the user-facing **Folder / group selected items into a new folder** operation. It is not evidence of an independent hidden archival library or cloud archive. The separate `CanvasFolderView.isUnarchived` field exists and is initialized false at `0x10015563c–0x100155644`; that alone does not establish a separate user command. Its complete lifecycle remains unresolved.

## Supported user operations

| Operation | Native evidence |
|---|---|
| Create empty folder | Bundled help at `0x106355b70` instructs right-click on Space and choose Folder. |
| Group selection into folder | Toolbar action above. Bundled shortcut text at `0x10635c910` includes Cmd+D = Create a Folder (referenced by instruction `0x10052d324`). |
| Add contents to existing folder | Bundled help at `0x106355c00` explicitly says drag from Space and drop on Folder; dedicated `CanvasFolderDropAnimator`, not Stack grouping. |
| Unfold contents on canvas | `CanvasUnfoldAnimator` entry `0x10004a8c4`, state1→2; see native-folder-logic.md for exact spring, lid and layout evidence. |
| Refold contents | `0x10004ac04`, state2→nonempty flag, independent lid reset and per-item fold transitions. |
| Eject all contents | Bundled shortcut Cmd+Shift+D = Eject all from a Folder, same shortcut resource. Event text `Ejected all from Folder` at `0x10634fd60`. |
| Remove one member | Bundled help title `Remove from a Folder` at `0x106355d90`; move architecture contains pullFromFolderContext, and events `Pulled from an unfolded Folder` at `0x106350060`, `Ejected from an opened Folder` at `0x10634fde0`. Exact current menu label/gesture affordance was not runtime-tested in this pass. |

The user-facing walkthrough should distinguish grouping selected items (new folder) from dragging into an existing folder, and distinguish refolding (membership retained) from ejecting (membership removed).

## No folder nesting: actual code condition

This is proven beyond help text:

1. The drop path beginning `0x100004a88` iterates dragged item views, obtains baseItem and dispatches its virtual method at vtable+`0x458`: `0x100004be0–0x100004bf0`.
2. A false result filters that member out (`tbz` at `0x100004bf4`).
3. The path compares eligible count against total dragged count at `0x100004c50–0x100004c78`, proceeding only when all are eligible; mismatches go to `0x100004cd0` failure/cleanup.
4. `CanvasFolderItem` class metadata is `0x1064a8e10`; slot+`0x458` points to `0x10006f7b4`, which is precisely `mov w0,#0; ret`.
5. Base `CanvasItem` metadata `0x1064a98b0`, same slot, points to `0x10006e8f0`: `mov w0,#1; ret`.
6. New-folder grouping `0x1001c55b4` uses the same virtual predicate at `0x1001c59ac–0x1001c59c0` and requires eligible count==selection count at `0x1001c5a40–0x1001c5a78` before constructing the new folder.

Thus a selection containing a folder is not simply partially filed; all-members eligibility is checked in these paths. The virtual predicate's original source name is unavailable, but its folder-specific false return and callsite semantics are clear. Bundled help independently states: “The exception is another Folder - Folders can't be put into Folders.”

## Drop response: bounded recovered facts

`CanvasFolderDropAnimator` metadata lists folderView, contentView, itemsAnimator, move and snapGuide. Its constructor `0x100004a10` initializes inherited `maximumDistance` and `maximumMagnitude` from literal vector `0x100c9c120` at `0x100004a68–0x100004a70`; decoded doubles are **128** and **200** respectively. These names/values do not establish hover dwell milliseconds and must not be substituted for browser dwell timing.

A nearby drop-related state path checks folder state1 at `0x100007024–0x100007038`, then calls the verified lid rotation helper `0x10014ea34` with native angle **24°**, mass **0.32** at `0x100007050–0x10000705c`. This differs from ordinary content unfold's20°/0.64. The broader trigger and every preceding state condition have not been completely recovered, so describe it as a drop-related lid response rather than a precisely proven hover-enter event.

Exact hit-zone geometry, hover dwell, cursor-dependent attraction curve, acceptance moment and full drop spring orchestration remain **Unknown**. They were not guessed from video in this report.

## Evidence files

- `evidence/native-arm64-disassembly.txt`
- `evidence/native-objc.txt`
- Thin binary read-only extraction `/tmp/folder-spatial-arm64` for chained-rebase pointer and literal decoding.
- Prior `native-folder-logic.md` for unfold/refold transitions and REA/Hopper corroboration.

The bounded searches covered executable strings, relevant metadata and the toolbar/drop/create call chains. They do not prove that no other archive-related command exists anywhere in the product.

## Browser filing implementation and remaining adaptations (2026-10-14)

New filing operations now reject an entire selection if any member is a folder, without changing legacy document import/loading validation. Existing non-folder Stacks move together, preserving stack identity and translated restore coordinates. Membership is committed within the drag's existing history checkpoint; the actual card DOM remains mounted during pocket motion and is parked afterward. Pointer cancellation, window blur, and multi-touch termination cannot commit filing; only pointerup can. Filing does not inherit the existing Stack-only 180 ms dwell.

The browser central 18–82% hit region is an adaptation, not a recovered native threshold. Native `0x100007024–0x10000705c` checks state 1, writes state 3, and calls lid helper with angle 24 and mass .32; using this as drag-hover feedback is an interpretation, not proof of exact native entry timing. The browser intake motion reuses recovered refold stiffness100 / critical-clamped damping / mass .12–.24. Native **drop intake spring, entry trigger and dwell remain Unknown**. Do not call the resulting intake motion an exact native parameter reproduction.

Additional bounded caller trace: the state-3/lid-24-degree helper starts at `0x100006e58`. Its direct caller is `0x100002cb0`, immediately after a `highlightForSelectionWithIntensity:borderIntensity:animated:` call with FP arguments 1,1 and animated=true (`0x100002c7c–0x100002c94`). The caller then stores the target via `_swift_unknownObjectWeakAssign` at `0x100002cbc–0x100002cc4`. This strengthens the interpretation of target-acquisition feedback, while still leaving the geometric predicate and timing unproven.

Validation: `npm test`: 23 pass. `tests/browser-folder-filing.scenario.js` ran in fresh browser context on dedicated `spatial-filing` CLI session: 9 assertions pass (whole Stack/no deliberate dwell, stack identity, one-step undo/position, DOM identity across park/undo, blur, pointercancel, mixed selection rejection, Cmd+D rejection, reload persistence). Original user browser context/IndexedDB was not modified.

## Recovered actual drop sequence (supersedes intake-spring Unknown above)

Further supplementary ARM64 tracing recovered the successful drop callchain and both motion stages. No new Hopper session or runtime interaction was used. Evidence excerpts: `evidence/folder-drop-intake.asm`, `folder-drop-second-stage.asm`, `folder-drop-fit.asm`; source remains the SHA-verified Spatial binary documented above.

`FolderDropAnimator:drop:1` / `drop:2` strings at `0x100005210` / `0x1000052b4` are **missing weak-reference diagnostic paths**, not successful animation calls. The success path continues to `0x100005680–0x1000056a0`, loads `d0` from `0x100c9c110` (double **0.48**) and calls `0x100007280`. Parameters include the dragged views, folder view and completion closure. The multiplier is stored in `[x19+0xe8]` at `0x1000072c4`.

### First stage: gather and shrink above folder

For each dragged item, the function reads folder.frame and computes folder midX/maxY (`0x100007410–0x100007450`). It reads the dragged item's root layer.frame and obtains its midpoint (`0x100007624–0x100007684`). Root translation is:

```
dx = folder.frame.midX - item.layer.frame.midX
dy = folder.frame.maxY + 96 - item.layer.frame.midY
newRootTransform = CATransform3DTranslate(existingRootTransform, dx, dy, 0)
```

96 is the immediate double bits `0x4058000000000000` at `0x100007514`; differences are `0x100007688–0x10000768c`, transform call `0x10000770c`. This targets the **card root-frame center**, not its bottom edge. Native Y-axis orientation has not been proven in this pass; mapping to CSS center `folder.y-96` remains an explicit coordinate adapter.

The inner layer transform is simultaneously scaled, not a sequential second spring at this point. Fit helper `0x10014e154` returns:

```
fit = min(.96, (folder.bounds.height-48)/item.bounds.height,
                (folder.bounds.width-24)/item.bounds.width)
current = norm(first 3 components of existing inner transform)
q(x) = round(x/.02)*.02
factor = q(current) == q(fit) ? .72 : .72*q(fit)
newInnerTransform = CATransform3DScale(existingInnerTransform, factor, factor, 1)
```

Fit constants and divisions: `0x10014e1a8–0x10014e1e8`; `.96` at `0x100c9c108`. `.02` bits built at `0x100007570–0x100007580`; rounding/conditional at `0x100007768–0x100007788`; `.72` literal `0x100c9e1a0`; scale call `0x1000077d4`. Inner layer offset slot is `0x1064aff58`; its exact symbolic name is absent in decoded ObjC metadata, so do not relabel it as `contentLayer` (that is next slot `0x1064aff60`).

Mass is sampled once per item and shared by root-transform, inner-transform and three opacity springs:

```
mass1 = (.24 + U*.08) * .48   // .1152… .1536
stiffness = 100
native damping = DBL_MAX, allowsOverdamping = false
initialVelocity = 0
beginTime = CACurrentMediaTime() + 0
```

Proof of mass: `.24` literal `0x100c9c100`, `.08` literal `0x100c9e1a8`, `.32` endpoint literal `0x100c9e198`; random 53-bit normalization and linear interpolation `0x1000077d8–0x100007800`, multiplier load/multiply `0x100007804–0x100007808`, result `d11`. `d11` is unchanged until all three spring families have consumed it. Setter blocks: opacity `0x1000079e0–0x100007a44`, root transform `0x100008130–0x100008194`, inner transform `0x1000085f0–0x100008654`. Durations use `settlingDuration`; first-stage root/inner/opacity begin offsets are all d8=0 (initialized `0x10000756c`, no later writes). No stagger was found in this loop.

The three opacity layers come from slots `0x1064aff48` (shadowLayer1), `0x1064aff50` (shadowLayer2), `0x1064aff70` (unnamed CALayer). Their opacity target is 0 (`0x10000798c–0x1000079b4`). Do not apply this to entire-card opacity: the visible content is not among these three identified slots.

### Second stage: lower behind shell

The first-stage root spring's `perceptualDuration` schedules a callback: `0x1000081ec–0x100008244` installs closure `0x10003235c`; its thunk forwards captured first/second target centers and multiplier to `0x10000aab8` at `0x1000323c8`. Thus the second stage starts after native **perceptualDuration**, not a fixed 100ms or first-stage settlingDuration. Browser perceptualDuration equivalence remains Unknown.

The callback checks a shared completion gate (`0x10000ab54`, helper `0x100049db4`) before iterating all views. It computes the inverse delta between the first-stage center and folder center (`0x10000abdc–0x10000abf0`). It reorders the view behind the folder with `addSubview:positioned:relativeTo:` using -1 (`0x10000b120–0x10000b134`), then sets root zPosition to `min(currentZ, folderZ-1)` (`0x10000b140–0x10000b17c`). Root-transform translation uses that center delta at `0x10000b1e8–0x10000b1fc`.

Second-stage root spring:

```
mass2 = (.16 + U*.16) * .48  // .0768… .1536
stiffness = 100
native damping = DBL_MAX, allowsOverdamping = false
initialVelocity = 2
beginTime = CACurrentMediaTime() + 0
```

`.16` literal `0x100c9e1d8` loaded into d15 at `0x10000ac08`; random interpolation `0x10000b228–0x10000b248`; multiplier d8 captured from d4 at `0x10000aaf4`, multiplied at `0x10000aca0`; mass setter `0x10000ad94–0x10000ada0`. Remaining setters `0x10000ad64–0x10000adc8`; velocity **2** immediate specifically at `0x10000adac`. Native API velocity units are not established by this disassembly; browser physical units need a separately justified conversion, not a literal 2px/s. Begin offset d14 initialized0 at `0x10000ac00` and used `0x10000add0`.

A .1-second dispatch also appears in this second-stage procedure (`0x10000b0f0–0x10000b108`, closure `0x100032404`, and trailing `0x10000b4cc–0x10000b4e4`), but it is separate from spring beginTime and should not be promoted to a general animation delay without tracing its callback semantics.

The browser can now replace provisional refold mass with actual first-stage drop mass. Exact two-stage rendering additionally needs a perceptualDuration adapter, native-to-CSS coordinate conversion, and velocity-unit conversion; those remain explicit implementation boundaries, not reasons to discard the recovered parameters.

### First-stage group barrier (confirmed)

All items switch to sink together after the **last** first-stage perceptual callback, not independently and not at the first callback. The shared gate object is allocated at `0x1000074a4–0x1000074cc`: offset0x10 counter=0, offset0x18 expected=dragged count (x20), optional completion=nil. Every first-stage per-item callback captures this same object from `[x19+0xb0]` (`0x100007ddc–0x100007de4`). `0x10000aab8` calls the gate at `0x10000ab54`; false branches directly to return at `0x10000ab58`.

Gate `0x100049db4` is an arrival counter: load/increment/store count at `0x100049dc8–0x100049dd4`, compare to expected at `0x100049dd8–0x100049de0`, return exactly-equal at `0x100049e34–0x100049e38`. This is an all-items barrier. Browser mapping: wait for max of individual first-stage perceptual durations, then schedule the entire set's sink motion. If a native item lacks a layer, the initialization still uses the full count; do not reproduce that edge case as a browser hang.

## Folder target acquisition predicate (2026-10-15)

Recovered function entry is `0x100002320`. It requests an item at point d0,d1 via `0x10017c56c` with kind=3 at `0x10000268c–0x10000269c`, then casts to CanvasFolderView (`0x1000026b0–0x1000026c4`). Target lookup first filters views using `CGRectContainsPoint(view.frame, point)` (`0x10017c784–0x10017c79c`), then baseItem.kind==3 (`0x10017c890–0x10017c8a4`), then takes the last remaining item (`0x10017caac–0x10017cae8`). It does not filter by an invented central inset.

The candidate then must satisfy `hypot(point.x-frame.midX, point.y-(frame.midY-12)) < maximumDistance` (`0x1000026d0–0x100002734`). Constructor `0x100004a68–0x100004a70` initializes maximumDistance=128, maximumMagnitude=200 using adjacent doubles at `0x100c9c120`. Thus geometry is the **intersection of the full frame with a radius128 circle centered 12 native points below the frame midpoint**; not an expanded circular target. Exactly128 rejects.

`nativeFolderDropContains` in model.js expresses that geometry in native coordinates. trackDrop explicitly reflects browser Y into native Y-up coordinates, making the midpoint offset CSS+12, and supplies `selectedBounds([displayItem])` for a rotated AABB. Native code reads NSView.frame, not layer.frame in this predicate; whether its NSView.frame contains the same rotation-induced extent is not established. Y reflection and rotation-AABB equivalence remain documented rendering adapters. Stack hit behavior remains unchanged.

Input provenance: `0x100039198–0x1000391b4` converts d0/d1 through `convertPoint:fromView:` with nil view, then passes the resulting d0/d1 to acquisition at `0x1000391cc–0x1000391e4`. The vector d4/d5 passes through wrappers `0x1001bddd0` → `0x100038f74` unchanged; wrapper `0x1001bde40/48` divides d2/d3 by magnification but does not divide d4/d5. The 200-magnitude gate therefore **must not yet be mapped to browser pointer velocity units**.

At `0x100002738–0x100002760` native compares hypot(d4,d5) with200. If >=200 and dragged item's activeSnapGuide is nil, it rejects (`0x1000027bc`). If activeSnapGuide exists (at either magnitude), its `kind` must equal1 (`0x1000027c0–0x1000027d4`). The exact producer/units of d4/d5 and semantics of kind1 are not yet proven; browser code intentionally applies only the confirmed geometry, preserving these as Unknown rather than guessing 200px/sec.

Validation: geometry unit cases cover newly accepted left-edge strip, rejected distant corners, max-edge exclusion, points outside frame but inside circle, and strict radius128. All25 unit tests pass.

### Velocity producer resolved

The 200 gate's vector is now traced to native gesture velocity. `0x100062380–0x100062388` calls `velocityInView:`; `0x10006238c–0x100062390` copies returned d0/d1 directly into d4/d5. `0x100062394` loads protocol witness slot+0x30 and calls it at `0x1000623b0`. The binary witness table at `0x106417170` has slot+0x30 (`0x1064171a0`) encoded chained rebase `0x00100000001bddd0`, resolving to wrapper `0x1001bddd0`. The subsequent wrappers preserve d4/d5, establishing the complete chain to the200 comparison. The adjacent witness slot+0x38 resolves `0x1001bdea0` (different lifecycle callback).

`nativeFolderDropMotionAllows` now records the exact branch: with no active guide, hypot(velocity)<200; with a guide, kind must be1, irrespective of speed. No dwell is present in this branch. Browser pointer-velocity integration must use the recognizer-equivalent view/screen scale rather than zoomed world velocity, and update acquisition after a fast move slows/stops; these are integration details beyond the pure predicate. Numerical tests cover strict200, combined120/160 components, allowed kind1 at high speed, and rejection of other kinds at zero speed.

Browser integration now uses an independent client-coordinate velocity tracker during pointermove and the strict200 predicate with no active-guide exception (the web alignment guides are not native snap guides). No hover timer or pointerup re-acquisition was added. Traced native ended path: witness+0x38 → `0x1001bdea0` → call `0x100039fc0` at `0x1001be094` → `0x100004a88` drop at `0x10003a418`; this path contains no direct call to acquisition `0x100002320` or its update wrapper `0x100038f74`. Stationary recognition outside this path remains unproven.

Updated isolated browser filing scenario passed14 assertions including repeated fast-pass rejection, slow final motion through the former excluded left strip, whole-Stack membership, undo, DOM identity, cancellation, mixed-selection refusal and persistence. All26 unit tests passed. Native recognizer velocity smoothing and browser85ms pointer sampling are different implementations; the recovered threshold and view-space intent are exact, the estimator equivalence is not claimed.

### Gather lift regression repair (2026-10-15)

The browser gather destination had drifted to `folder.y + folder.height * .05`, making the two stages appear almost flat. Restored the documented CSS adapter `folder.y - 96` for the root-frame center. Existing gather/sink masses, shared perceptual-duration barrier, and sink velocity mapping remain unchanged. Sink still returns to the retained pocket layout behind the shell. The filing browser scenario now checks the actual painted upward/downward path; its former phase checks were unreachable because an earlier fast-pass assertion had already incremented `checks.length`. The native 96 constant is confirmed; its CSS coordinate adapter and final pocket geometry remain browser adaptations.
