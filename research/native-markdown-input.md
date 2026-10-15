# Native live Markdown input: bounded ARM64 findings

Read-only investigation of existing Spatial ARM64 dump and local extracted slice `/private/tmp/spatial-arm64`. Original carrier SHA256 `8f3fac07b2d23a9357843a9bcb2ba365217708f91c9706dd7b9d482cd9250887`. No GUI operation or independent REA/Hopper session. Bounded extracts: `evidence/markdown-input.asm`, `markdown-validation.asm`, `markdown-process.asm`, `markdown-undo.asm`.

## Actual typed-input chain

ObjC `insertText:replacementRange:` entry `0x10047b4ac` bridges incoming object and calls actual Swift handler `0x1004763b8` at `0x10047b508` (bytes `ac eb ff 97`). The handler checks `hasMarkedText` at `0x100476460–468`, preserves range/composition paths and dispatches conversion predicates in order:

1. `0x100477368` via `0x100476a30` — identity unresolved.
2. `0x100477700` via `0x100476a44` — task marker candidates.
3. `0x100477c94` via `0x100476a58` — bullet candidates.
4. `0x1004783e8` via `0x100476a6c` — numbered candidates.
5. `0x100478a2c` via `0x100476a80` — additional styling conversion, exact grammar unresolved.
6. `0x10047a350` via `0x100476a94` — arrow-like marker candidates.

Each true result branches to common handled tail `0x100476a9c`; false proceeds to next predicate. The tail calls the retained style processor `0x1004af6a8` at `0x100476afc`. It is not correct to say every inserted character is blindly reparsed from the full source by a textarea renderer.

## Confirmed trigger and candidate evidence

For the task handler `0x100477700`, `0x100477784` compares incoming Swift string first word to `0x20`; `0x10047778c–794` compares the second word to Swift one-byte small-string discriminator `0xe100000000000000`. Fallback string equality at `0x100477798–7a8` compares the same single-space string. A nonmatching character returns false. Selected range length is retained from `selectedRange`; nonzero length exits (`0x10047781c/82c`). It checks UTF16 selection bounds (`0x100477860–874`), converts UTF16 position to Swift string index (`0x1004778a4–8c4`), obtains neighboring bounds via `0x1004998bc`, `0x10049a700`, `0x10049a820`, trims whitespace (`0x100477a4c–6c`), and tests a candidate array.

These neighboring-bound helpers are not yet named: do not assert the exact accepted indentation/newline boundary beyond the verified whitespace trim and collapsed range.

| Handler | Constant address / instruction | Decoded candidate set |
|---|---|---|
| Task `0x100477700` | array `0x106400ac0`, passed at `0x100477af4–b00` | `- [ ]`, `[ ]`, `[]` |
| Bullet `0x100477c94` | array `0x106400b50`, passed at `0x1004780fc–108` | `-`, `+`, `*` |
| Numbered `0x1004783e8` | MOV/MOVK `0x1004787f4–810` | regex `^\d{1,9}[.)]$` |
| Arrow-like `0x10047a350` | array `0x106400f00`, passed at `0x10047a550–55c` | `->`, `-->`, `>>` |

Array layouts are Swift static arrays with 3 elements and 16-byte small strings at base+0x20/+0x30/+0x40. Task strings raw hex: `2d205b205d00000000000000000000e5`, `5b205d000000000000000000000000e3`, `5b5d00000000000000000000000000e2`. Bullet elements: `2d0000000000000000000000000000e1`, `2b0000000000000000000000000000e1`, `2a0000000000000000000000000000e1`. Numbered regex words are `0x7d392c317b645c5e` and `0xed0000245d292e5b`, little-endian text `^\d{1,9}[.)]$` (length13).

Candidate predicate callback `0x1000e3a10` wraps `0x1000e3840`, which calls `0x1004cff34`. Generic array predicate `0x100255430` is used. Task/bullet semantic attribution is strongly supported by these literals and existing attachment classes; exact transformation/removal and undo boundary need parent-owned REA decompilation of these handlers and the called mutation helpers.

Auto-link body `0x10047a5dc` explicitly compares single space at `0x10047a7f4` and newline at `0x10047a820`, contains `www.` and `https://` small strings (`0x10047aabc–ae8`) and log text `:: addLinkForMatchingInput:word:` at `0x10047ae38`. URL validation, punctuation and word-boundary acceptance are not completely decoded.

## Validation, processed edits and undo

`shouldChangeTextInRange:replacementString:` wrapper `0x100480080` calls `0x10047ff90` at `0x1004800e0`. The body checks storage length and range, adjusts start by max(0,start−1) on its overflow-range path, then forwards to superclass at `0x100480048`. No Markdown grammar check was found in this small validation body.

`textStorage:willProcessEditing:…` at `0x1004890c0` is only `ret` (bytes `c0 03 5f d6`). Actual did-process body `0x1004890c4` acquires processor via `0x100489264`, creates it via `0x1004baa14` when necessary, and calls `0x1004b0024` at `0x100489208`, forwarding edited mask/range/change. That processor intersects NSRanges at `0x1004b0088`, enumerates attributes, consults undoManager/isUndoing/isRedoing (`0x1004b0540–584`), disables undo registration around helper `0x1004b0d74` (`0x1004b0624–648`), and continues to `0x1004b1c90`. This proves differentiated processing for undo, not a particular keyboard undo UX.

Explicit undo/redo wrappers `0x10048b970` / `0x10048bac0` use common `0x10048ba14`: invoke selected undo/redo selector on undoManager (`0x10048ba2c–48`), then refresh retained processor with textStorage via `0x1004b0720` at `0x10048ba90`. Separate input helper `0x100476efc` invokes `breakUndoCoalescing` at `0x100476ff0` and `0x1004771b8`. Whether a conversion is undone separately from its trigger character is still unknown.

## Parent-owned REA priorities

- `0x1004763b8`: real input handler and composition routing.
- `0x100477700`, `0x100477c94`, `0x1004783e8`: task/bullet/numbered conversion removal, range and undo registration.
- `0x100478a2c`: unresolved format grammar (likely richer styles; do not assume headings).
- `0x100477368`: first conversion in dispatcher.
- `0x1004b0024`, `0x1004af6a8`, `0x1004b0720`: edit processing and undo refresh.
- `0x1004998bc`, `0x10049a700`, `0x10049a820`: range boundaries.
- `0x1004cff34`: candidate comparison callback body.

Unknown: complete inline-marker grammar and closure characters, heading trigger counts, checkbox checked marker support, automatic removal ranges, conversion undo granularity, indentation rules, save cadence. Presence of MarkdownParser active-style ivars is not enough to fill these gaps.

## Fresh REA corroboration and headings

REA input0x1004763b8 Evidence ev_839b49bb2bd97636cdb85d23ac255e91b1ea3731cf02d6d74b761b4253c95953; task0x100477700 ev_110c9395334c96dbfb0af468302e7711cb7d67256cda01c8894de04caded6a4a; numbered0x1004783e8 ev_f5058012fba8e58dbe37bd13e105f3e2ec0a24efeec53c1d433b5c99dd7fa553.0x100478a2c ev_575e2954b330d8649488e9396b310af7f216855cd5a15957a11178f2ccf3e75c proves space/collapsed-selection gate, retrieves styleDelegate pack and loops three prefix-bearing styles before deleting source characters and applying styled attributes.

Default CanvasNotesItem initializer0x100083520 loads pack initialized by0x10050c140 (ev_6ffe588bd938556e75d90dd2a0d9a28d6b92050e37e208c54e668f632e87c0d1). That initializer reads Swift strings from100cac240,100cac290,100cac2e0 into Display/Headline/Subheader style slots. REA read_bytes decodes respectively `#` (e1), `##` (e2), `###` (e3). Combined with the space handler this supports live1–3heading conversions. Browser implementation covers these plus the verified task/bullet/numbered candidates.

Browser conversion restricts its prefix to the current block before a collapsed caret, preserves following content, and uses browser insertion undo. Exact native undo coalescing and neighborhood helpers remain different/unknown. Inline parser4af6a8→4b3bd0 does further ranged styled processing; this pass does not recover its complete delimiter grammar. Arrow-like and URL handling remain unimplemented pending exact mapping. Do not describe this as a complete native Markdown engine.
