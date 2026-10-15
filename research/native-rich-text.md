# Native Notes direct rich-text editing: bounded static evidence

Read-only audit 2026-10-15. Source carrier `/Applications/Spatial.app/Contents/MacOS/Spatial`, SHA-256 `8f3fac07b2d23a9357843a9bcb2ba365217708f91c9706dd7b9d482cd9250887`. Existing ARM64 disassembly and ObjC metadata under `research/evidence/` were inspected. Selector-reference pointers were decoded from the Mach-O segment mapping (ARM64 carrier slice offset `0x6544000`) to bind method names to implementations. No UI action, new Hopper session, implementation edit or runtime proof in this audit.

## Actual editing architecture

`NotesBlockTextView` class `0x106497978` inherits `CustomTextView` (`0x10649fcc8`), which inherits `BaseTextView` (`0x10649f8f8`), ultimately NSTextView. CustomTextView registers `NSTextStorageDelegate`. Notes blocks therefore have a native attributed-text editing engine, not a separate Markdown-source textarea whose preview must be toggled manually.

`NotesBlockView` contains `block`, `item`, `delegate` and a lazy `textView` (`native-objc.txt` around20580–20680). `NotesToolbar` has real lazy controls for bold, italic, underline, strikethrough, inline code and code block (offset variables `0x1064b4280` through `0x1064b42a8`). A `sharpieButton` also exists, but its exact action is not proven here.

`MarkdownParser` metadata (`0x1064ba018`) contains input/output, skipParsing, activeBoldItem, activeItalicItem, activeHighlightItem, activeUnderlineItem, activeStrikethroughItem, activeHeadingItem, activeLinkItem and activeBlockQuoteItem. `BulletAttachment` and `NumberedListAttachment` are actual classes. These are structural evidence of rich formatting and list representations; they do not alone establish the exact typing-trigger grammar.

Additional first-party bundled description at `0x10032ca74` explicitly says note Markdown is rendered as formatting. The create-note description at `0x10032c8d4` distinguishes short plain text stickies from longer/rich notes. These strings corroborate the product's rendered-text model but are not a substitute for tracing input handlers.

## Bound methods and actual bodies

| Action | ObjC implementation | Actual body / status |
|---|---|---|
| insertText:replacementRange: | `0x10047b4ac` | typed input handler |
| insertNewline: | `0x10047c6b8` | wrapper supplies function `0x10047b530` |
| paste: | `0x100487114` | wrapper supplies function `0x100481004` |
| copy: | `0x100480e40` | custom copy route |
| cut: | `0x100480674` | custom cut route |
| keyDown: | `0x10048a8b8` | calls `0x1004898e8` |
| textStorage:willProcessEditing:range:changeInLength: | `0x1004890c0` | delegate hook |
| textStorage:didProcessEditing:range:changeInLength: | `0x1004893a4` | calls `0x1004890c4` |
| setMarkedText:selectedRange:replacementRange: | `0x1004896b4` | explicit composition handling |
| unmarkText | `0x100489750` | explicit composition handling |
| shouldChangeTextInRange:replacementString: | `0x100480080` | validation route |
| startEditing | `0x10047438c` | direct native editing entry |
| undo: / redo: | `0x10048b970` / `0x10048bac0` | custom editing undo/redo |

These concrete body addresses are suitable for parent-owned REA decompilation. Avoid using the tiny wrapper as if it contained the actual behavior.

## Enter and input-method handling: confirmed

Actual Enter body `0x10047b530` first calls `hasMarkedText` (`0x10047b55c–568`). If composition is active it routes toward superclass insertNewline (`0x10047b7d4–7ec`) rather than the custom block-editing path. This is decisive evidence that confirming an IME candidate must not accidentally continue a list or create a new browser paragraph.

The non-composition route checks `isOneLineInput` via offset variable `0x1064ddf38` at `0x10047b608–614`, then reads selection and invokes block/styling helpers. Main branch calls helper `0x10047b818` at `0x10047b6cc`. That helper performs selected-range changes through shouldChangeTextInRange, beginEditing, replaceCharactersInRange:withString: or withAttributedString:, endEditing and didChangeText (`0x10047b9c0–ba84`, `0x10047bcbc–bd44`).

The existence of these block-aware branches is confirmed. Exact behavior for Enter on an empty numbered list, preservation of checklist checked state, indentation and marker conversion **remains unresolved in this bounded assembly pass**. Do not claim conventional browser list semantics as decoded native behavior without following the helpers.

## Paste: confirmed attributed insertion, not a plain-string-only handler

Actual paste body `0x100481004` reads selectedRange at `0x1004810c0`, accesses textStorage (`0x1004810f4`), obtains NSPasteboard (`0x100481430`), and references NSPasteboardTypeString at `0x100481a4c` / `0x100481c18`. It has attributed-string construction and insertion paths: `replaceCharactersInRange:withAttributedString:` at `0x100483248`, `0x100485f48`, `0x1004866dc`; `appendAttributedString:` at `0x100483e08` and other branches. URL metadata also appears in this handler.

Thus a faithful browser editor should preserve supported formatting through its editable rich surface and sanitize imported markup. Sanitization is a browser requirement, not a recovered native function. This pass does **not** establish pasteboard format precedence (HTML vs RTF vs plain text), every image/URL insertion rule, or that every branch preserves all external formatting.

## Shortcuts and saving: explicit remaining boundary

The toolbar formatting controls are real, and the binary has textViewDidSelectBold/Italic/Underline notification strings (`0x1002dadcc`, `0x1002dae4c`, `0x1002daecc`). This audit has not linked the relevant key combinations to these actions. Do not label Cmd+B/I/U, heading shortcuts or list shortcuts as recovered merely because they are conventional.

`didProcessEditing` body `0x1004890c4` uses the styleDelegate weak reference (`0x1064ddf80`, loaded at `0x1004892c4–2d4`) and constructs downstream state via `0x1004baa14` (`0x100489338`). This is an editing/style processing link, **not a proven disk save**. No complete Notes edit→model serialization→persistence/debounce chain was established. Browser autosave and Markdown storage can be implementation choices for the requested local app, but should not be presented as an exact recovered native save protocol or delay.

## Reconstruction implications

Supported by evidence: direct attributed editing; shared rendered content; selection-based changes; composition-safe input; native undo integration; bold/italic/underline/strikethrough/inline-code/code-block controls; rich paste pathways; block-aware Enter handling. Still to verify: exact shortcuts, typed-marker conversion rules, full empty-list behavior and save serialization cadence. Keep these confidence levels separate in implementation documentation and acceptance claims.

## Fresh REA/Hopper corroboration — 2026-10-15

Parent-owned REA analyzed actual paste body `0x100481004` (Evidence `ev_c65cba92d6fbfa76811176f928bfa5ebe3e545148fe9c3a22324764f1facdd63`) and Enter body `0x10047b530` (`ev_346b7464a8c4051bae54c4f9c255ce4118115a60d9df799dd47298c928a8013a`). Decompiled output confirms NSPasteboard/NSMutableAttributedString pathways and hasMarkedText → super insertNewline vs custom helper0x10047b818. Folder acquisition body0x100002320 is Evidence `ev_f899c6777d9a258b106552c669944a9f089f25232697205c4c4c1e2b3b0c7e39`. Canonical bundle: `evidence/rea-richtext-hit-2026-10-15.json`; provider-neutral replay snapshot alongside it. Hopper does not expose complete function-body ranges; pseudocode remains decompiler output, not original source or runtime proof.
