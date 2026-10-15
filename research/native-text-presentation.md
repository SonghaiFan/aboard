# Native text/notes presentation: full canvas versus OS fullscreen

Read-only investigation 2026-10-14, source carrier SHA-256 `8f3fac07b2d23a9357843a9bcb2ba365217708f91c9706dd7b9d482cd9250887`. Used existing `evidence/native-arm64-disassembly.txt`, `evidence/native-objc.txt` and the same extracted ARM64 slice. No native UI interaction or additional Hopper session. Addresses are unslid ARM64 VA.

## Confirmed presentation architecture

`CanvasNotesTransitionView` is an actual subclass of `CanvasTransitionView`, which subclasses **NSView**, not NSWindow. ObjC metadata: notes class `0x106497290`, superclass `0x1064877b0`; notes string `0x10634e6b0`; common transition string `0x1063411b0`. This is a separate presentation object with a retained `note` ivar.

The content dispatcher around `0x1001ca090` dynamically casts the selected object using metadata accessor `0x100169534`. Its descriptor at `0x106389ccc` resolves the name **CanvasNotesView**. On success:

1. Read the presenting canvas's **bounds** at `0x1001ca0cc–0x1001ca0d4` and preserve all four CGRect components.
2. Allocate **CanvasNotesTransitionView** through accessor `0x100339e6c` at `0x1001ca0ec`.
3. Pass the canvas bounds as d0–d3 to initializer **`0x100339f38`** at `0x1001ca104–0x1001ca11c`.
4. The common dispatch tail adds the presentation view as a subview of the canvas, **`addSubview:` at `0x1001ca4ac`**.

Thus the observation “opening text fills the screen” is supported as **a presentation layer occupying the canvas viewport**. It is not simply a transform that scales the original card in place. A browser recreation that leaves an expanded card sitting in the canvas is architecturally different.

This does **not** imply the text column itself must fill every pixel: common `containerFrame` computes a centered, aspect-aware content frame. At `0x100121368–0x100121400`, it gets target width via helper `0x10010fd74`, computes height from `itemCanvasFrame` aspect ratio, caps height to twice presentation bounds height, and centers horizontally. The overlay's bounds and the readable content container's bounds are distinct. The exact notes-specific text column width remains unverified.

## Fullscreen distinction

The confirmed path is NSView allocation and canvas subview presentation. A bounded string/instruction search in the existing ARM64 disassembly found no `toggleFullScreen`, `enterFullScreenMode`, or `exitFullScreenMode` references. This negative search is not proof that the entire app never enters macOS fullscreen. It does mean there is no evidence that opening a note should invoke the macOS green-button/Space transition or browser Fullscreen API. The faithful browser direction is viewport overlay inside the app.

## Return and dismissal

Common transition metadata binds real methods:

| Selector | Implementation |
|---|---|
| present | `0x1001199a4` |
| didPresent | `0x10011de30` |
| itemCanvasFrame | `0x100120fe0` |
| itemCanvasFrameExcludingScaling | `0x100121210` |
| containerFrame | `0x1001212fc` (wrapper to `0x100121368`) |
| dismissContent | `0x100121c08` (calls `0x1001215b8`) |
| dismissContainerWithCompletion: | `0x1001237dc` |
| dismissWithMassMultiplier:completion: | `0x100120f38` |
| keyDown: | `0x100118954` |

`dismissContent` uses the original item canvas frame (`0x10012162c–0x100121648`) and current presentation layer (`0x10012174c–0x10012175c`) in its return animation. This supports a continuous return toward the originating card rather than deleting the overlay without a spatial transition.

`keyDown:` checks keyCode **0x35 (Escape)** at `0x100118990`. When an application-level object exists, it forwards through `0x10057568c` at `0x1001189c8`. This establishes Escape handling in the presentation class; the final routed application action was not followed in this bounded inspection, so a universal “Escape always closes regardless of editor state” claim is not made. Exact close-button location/icon and click-outside policy remain unknown from this evidence.

## Markdown-specific boundary

The binary contains `MarkdownParser` and bundled TreeSitter Markdown components, and the Notes presentation class is confirmed. However, the extension/UTType-to-item import route for a dropped **.md file** has not been linked to CanvasNotesView by this inspection. The user's observed native .md behavior is valid interaction evidence; the static evidence here independently establishes the full-canvas Notes presentation architecture. It must not be overstated as a complete reconstruction of every Markdown import/edit/export path.

Recommended implementation scope: open textual cards into a separate canvas-sized presentation view with readable content inside; preserve original card identity/geometry and return to it when dismissed. Keep Markdown format and save/export semantics separate from this presentation fix. Avoid claiming decoded exact text margins, fullscreen OS behavior, or import mapping until those paths are traced.

## Web implementation follow-up

`src/text-editor.js` now drives a separate full viewport document presentation from the original card rectangle and returns to that card. The shell geometry uses the shared analytical spring primitive, actual Notes open stiffness100/mass0.48 and ordinary dismiss stiffness100/mass0.32, critically clamped damping, and zero initial velocity on retarget (see `native-text-motion.md`). Resize retargets current presentation geometry; reduced motion commits immediately. Source-card cloning and crossfade are reconstructed web presentation details, not decoded native renderer internals.

Markdown is retained verbatim in the source textarea. Default preview supports headings, paragraphs, simple lists, quotes, fenced code and inline code/emphasis; raw HTML is displayed as text and links are not made executable. Preview/source switching never serializes rendered DOM back into the source. This remains a deliberate fidelity gap: the supplied native video shows directly editable rich typography, while this implementation uses a safe preview/source toggle. Done saves; Esc and × discard unsaved changes. Existing non-document editors retain their prior modal animation.

Verification scenario: `tests/browser-text-editor.scenario.js` creates isolated browser contexts for normal/reduced motion and checks geometry, source roundtrip, HTML safety, saving/discard, resize, and rapid close. Execution status is reported by the parent browser run; adding the scenario alone is not a pass.

## Direct rich editing follow-up (2026-10-15)

The preview/source toggle has now been removed. Notes use an editable DOM with native browser selection, input, composition, paragraph insertion/deletion and undo. Cmd/Ctrl B/I invoke browser formatting; paste inserts plain text through the browser editing transaction, never clipboard HTML. This is a browser reconstruction of direct editing, not a port of AppKit internals.

An untouched document returns the exact initial Markdown string. Each unchanged original block also retains its exact original source when other blocks change. Changed blocks are serialized through explicit text/strong/emphasis/code/link/heading/quote/list/fence rules. Unknown syntax in untouched blocks is preserved; editing unknown constructs can normalize that edited block. IME is not intercepted. Link destinations are allowlisted to http/https/mailto and raw HTML is text. Supported parsing remains intentionally narrower than native: underline, strike, highlight, nested/complex Markdown and native rich paste import are not claimed equivalent.

Static findings corroborate the architectural direction: `CustomTextView` has input/newline/paste/marked-text and text-storage editing hooks (see `native-text-motion.md` or the separate input investigation for exact chains), while `MarkdownParser` metadata contains source/output and active formatting state. Merely finding methods does not prove specific Enter/Backspace list behavior, save timing, or complete native Markdown semantics.

Further input evidence from the parallel static investigation: actual CustomTextView `insertNewline` at `0x10047b530` checks `hasMarkedText` at `0x10047b55c–0x10047b568`; marked text follows superclass newline at `0x10047b7d4–0x10047b7ec` rather than custom block handling. The web list keyboard handler therefore bypasses composition (`isComposing`, composition lifecycle, key229), with ordinary browser IME editing retained. Browser list Enter continuation/empty-item exit and line-start Backspace unlisting are reconstruction policies; exact native per-list dispatch remains under investigation.

### Rich clipboard follow-up

The earlier plain-text-only limitation has been addressed: HTML clipboard content is parsed into inert template content, then rebuilt from a small element allowlist into owned DOM. Attributes, resource tags and executable content are discarded; links retain only allowlisted http/https/mailto destinations. The browser receives only sanitized generated HTML through an undoable editing transaction, with plain text fallback. Underline uses exact attribute-free `<u>` source syntax; strikethrough uses `~~`; nested emphasis can use exact controlled inline tags. Those tags are interpreted through DOM construction, never raw source `innerHTML`. This still does not claim native rich-paste format coverage (attachments, styling, fonts and arbitrary native attributes are intentionally not imported).
