# Native Notes presentation and return spring evidence

Read-only audit 2026-10-14. Carrier `/Applications/Spatial.app/Contents/MacOS/Spatial`, SHA-256 `8f3fac07b2d23a9357843a9bcb2ba365217708f91c9706dd7b9d482cd9250887`; ARM64 slice starts at carrier offset `0x6544000`. Addresses are unslid VA. Sources: existing `evidence/native-arm64-disassembly.txt`, `evidence/native-objc.txt`, and direct read-only literal decoding from the carrier. No new Hopper session, attachment, UI operation or implementation edit. These findings are supplemental static evidence, not new REA Evidence IDs or observed execution.

## The real Notes constructor, not fatal coder initialization

The proven text dispatcher calls Notes initializer `0x100339f38` at `0x1001ca11c` (see `native-text-presentation.md`). This functioning initializer establishes:

| Field | ObjC offset variable | Actual constructor write |
|---|---|---|
| massMultiplier | `0x1064db450` | `1.0` at `0x10033a828–838` |
| dampingIn | `0x1064db470` | `DBL_MAX`, bits `0x7fefffffffffffff`, at `0x10033a8a0–8b0` |
| massIn | `0x1064db478` | `0.48`, bits `0x3fdeb851eb851eb8`, at `0x10033a8b4–8d0` |
| dampingOut | `0x1064db488` | `DBL_MAX` at `0x10033a8e4–8f0` |

The names are independently bound by ObjC metadata (around lines6717–6766), not guessed from surrounding strings. Constructor values alone are not sufficient: the live presentation/dismissal helpers below independently consume or directly encode the parameters.

## Presentation parameters consumed by actual animation setters

`present` wrapper `0x1001199a4` calls `0x100118fc4`. That schedules thunk `0x100124908` → `0x1001199cc`, whose completion chain invokes thunk `0x100124900` → `0x100119438`. The actual present dispatch at `0x100119934–940` calls `0x10011a2dc`, `0x10011a7d8`, `0x10011aee8`, and `0x10011cefc`.

- Geometry setup helper `0x10011aee8` reads `containerFrame`, `itemCanvasFrame`, computes scale and centered position at `0x10011af90–0x10011b048`. Its parameter registers are explicitly set at `0x10011b0a4–0x10011b0b8`: **damping DBL_MAX, stiffness100, mass0.48**. CASpringAnimation setters consume these at `0x10011b1d4–0x10011b208`. Initial velocity is0 (`0x10011b214–21c`), allowsOverdamping false (`0x10011b228–234`), duration is settlingDuration (`0x10011b264–27c`). This is direct geometry evidence, not a coder default.
- Sibling present helper `0x10011a7d8` explicitly sets the same DBL_MAX/100/0.48 at `0x10011a998–9ac`, consumed by setters `0x10011aad0–0x10011ab04`.
- Present opacity helper `0x10011a2dc` uses100/DBL_MAX/0.48 at `0x10011a564–5a4`.
- Other visual channels differ: helper `0x10011cefc` operates on opacity and contains a100/DBL_MAX/**0.24** spring (`0x10011d1f0–230`). A later channel uses0.48 (`0x10011d81c–85c`); another nearby channel uses0.528 (`0x10011b870–8b0`). Do not flatten every visual channel into a single claim of native0.48.

Literal verification: `0x100c9c110` bytes `b81e85eb51b8de3f` =0.48; `0x100c9c100` =0.24; `0x100ca1c38` =0.528. The full mapping of those secondary layer channels is not completed by this bounded audit.

## Dismissal: mass0.32 multiplied by the caller's multiplier

`dismissWithMassMultiplier:completion:` implementation `0x100120f38` preserves supplied d0, forwards it to `0x10011dfdc` at `0x100120fa0–fac`; that stores it in massMultiplier at `0x10011e1ac–1b4`.

`dismissContent` wrapper `0x100121c08` calls `0x1001215b8`. This reads original itemCanvasFrameExcludingScaling, obtains current presentation-layer position, then animates `position.y` back to the original content position:

- dampingOut loaded at `0x100121680–688`;
- massMultiplier loaded at `0x10012168c–694`;
- literal0.32 loaded at `0x100121698–69c`, multiplied into mass at **`0x100121804`**;
- damping setter `0x100121904–910`, stiffness100 setter `0x100121918–928`, multiplied mass setter `0x100121930–93c`;
- initialVelocity0 at `0x100121944–954`, allowsOverdamping false at `0x10012195c–968`, zero delay at `0x100121948` / `0x10012196c–980`, settlingDuration at `0x10012199c–9b4`.

`dismissContainerWithCompletion:` wrapper `0x1001237dc` calls `0x100122234`. This uses presentationLayer (`0x1001222ac–2bc`) and original card frame (`0x1001222f0–358`). The same massMultiplier ×0.32 is explicitly computed at **`0x100122944`**, with100/DBL_MAX/mass setters at `0x1001229bc–9f0`. Another return channel computes ×0.32 at `0x1001233e8` and sets its mass at `0x100123488–494`.

Literal `0x100c9e198` bytes `7b14ae47e17ad43f` = **0.32**. Missing this multiplication would incorrectly report return mass1.0.

The common close route `0x10057568c` supplies **multiplier1.0** at `0x1005756ac`, calls `0x1001cac7c` at `0x1005756bc`, then dispatches `dismissWithMassMultiplier:completion:` at `0x1001cada0–db0`. The existing Escape path reaches `0x10057568c` (`native-text-presentation.md`). Therefore ordinary routed Escape return uses mass **0.32**. A separate caller sets multiplier8 at `0x1005501b8–1c0`; its UI meaning is not established here, and the default must not be applied universally to every dismissal.

## Browser mapping and limitations

With `allowsOverdamping=false`, the SDK-documented critically damped behavior for an overdamped input applies (already established in `native-folder-logic.md`). Thus geometry mapping is:

- open: stiffness100, mass0.48, effective damping `2*sqrt(100*0.48)`;
- ordinary close: stiffness100, mass0.32, effective damping `2*sqrt(100*0.32)`;
- both: initial velocity0, start from the current presentation geometry, duration from native settlingDuration.

The browser engine currently samples analytical springs at120Hz with1/2/4ms initial samples and uses its own position/speed settling threshold. Those sampling/termination choices are not decoded Core Animation's internal numerical solver or settlingDuration implementation. Existing global400/38 tuning is not the native text presentation profile. Presentation-layer position continuity is proven; carrying physical velocity across replacement is not established and would conflict with these explicit zero-initialVelocity assignments.

No runtime claim is made about every branch. Text columns, scroll-transfer internals and secondary opacity-channel timing require separate mapping. The actual initializer and geometry setter chain above suffice to replace guessed text geometry spring constants without relying on fatal coder initialization.
