# Rich editing and image view gestures

## Public composition

The base entry keeps plaintext primitives and image presentation independent of
the rich editor runtime. Applications opt into the separate entry:

```tsx
import { Board, ImageImport, defineItemType } from '@franklin-board/react';
import { RichText, RichTextCard, RichImageCard } from '@franklin-board/react/rich-text';
import '@franklin-board/react/styles.css';

const itemTypes = {
  text: defineItemType({ component: RichTextCard, editable: true, preview: true }),
  image: defineItemType({ component: RichImageCard, preview: true, lockAspectRatio: true }),
};
```

`RichText` accepts the same item/field/label inputs as `EditableText`. Custom cards
can use it directly, or supply it as `TextCard.bodyComponent` /
`ImageCard.captionComponent`. `ImageViewport` is also exported for custom image
cards; pass `active`, natural dimensions and the original img as children.

## Editor ownership and persistence

Lexical attaches to the existing React-owned contenteditable root with
`setRootElement`. Its rich-text, list, checklist, Markdown shortcut and history
registrations are disposed on unmount. React owns the root/wrappers; Lexical owns
the root's editable descendants. Changing edit mode, preview or container focus
does not create another editor, React root, content host or image.

Selection exposes the shared dark toolbar: highlight, bold, italic, underline,
strike, inline/block code, headings, lists/checklists and clear styling. Toolbar
motion uses the legacy Notes toolbar spring family (100/1, damping 20 in / 16 out).
Pointer formatting retains selection; native Cmd/Ctrl shortcuts and field history
stay with Lexical. Native host key handling consumes Escape before the board, so
one Escape finishes caption editing and the next closes its preview. Composition
is delegated to Lexical and intermediate composing changes are withheld from saves.

The string field stores Markdown. A `{field}Rich` sidecar stores matching Markdown
and a lossless Lexical JSON state, preserving formats such as underline that
Markdown alone cannot express. Both are one data transaction and one edit-session
board undo step. Optional undefined Lexical properties are removed through JSON
serialization before entering the strict document model. A stale or invalid
sidecar falls back to the string source. External loads and board history reconcile
the same root and reset its local editor history. Existing plaintext remains valid.

## Image gestures

The original img stays inside one retained clipped viewport. Image view state is
local and never changes card geometry, camera, membership or board history.

- Ctrl/Meta + wheel zoom anchors the image coordinate under the pointer; controls and +/− zoom
  about the centre. Double-click toggles 2× / Fit; 0 or Fit resets on a spring.
- Primary drag pans. Arrow keys pan when the image viewport has focus; Shift
  increases the step. Two pointers combine pinch zoom with midpoint translation.
- Scale is 1–8 relative to the contained Fit image. Bounds include letterboxing:
  a dimension only pans when the scaled image exceeds that viewport dimension.
- Closing resets the image view on the legacy dismissal spring while the original
  card returns. Resizing reconstrains view bounds. Blur/cancel/hidden-page handling
  releases pointers; unmount removes listeners, observers and motion work.

Transforms paint outside React; React only updates the controls' zoom readout.
The outer card retains its independent presentation motion, so the two transform
owners do not overwrite each other. Reduced motion keeps identities/destinations.

The retained legacy image module supplies metadata and shared presentation rather
than a separate zoom/pan implementation; these gestures extend that retained model.
There is no claim of recovering an absent legacy image-gesture implementation.

## Verification strategy

Keep core tests for document/history contracts, rich serialization and image view
math, plus a single optional browser smoke for actual input, framework integration
and node/state identity. See `react-library-validation.md`. Actual-pixel 1:1 mode, image rotation/cropping and application-specific formatting
extensions remain separate integrations.

## Full-window documents and corner modes

Double-clicking a built-in text card opens the same document in a full-window
reading/editing view. Register `preview: true` for keyboard Enter and shell
double-click support. Images use the same full-window host and keep zoom/pan.
The viewport enters the native Popover top layer; no React portal, reparenting,
clone, or second editor is used. Its world origin compensates for the board's
scrolled position. Closing keeps that host until the original card's return
spring finishes, then restores the embedded viewport. Resize retargets the same
geometry. Escape ends editing first, then returns to the board; the round close
button also returns. Unmount releases the top layer and page scroll lock.

`BoardItem.radiusKind` follows the legacy modes: 0 sharp, 1 rounded (16px).
Missing values default to sharp for images and rounded for other cards.
`store.toggleCorners(ids)` and optional `ContainerControls` apply a single
undoable, persisted transaction. Image wrappers and the original img inherit
the shell's clipping. Text lands at a 16px screen-space radius; images land at
0px, then return to their own corner mode. Radius is an independent spring
channel, never inferred from card size.

Full-view motion operates in screen space. It converts the painted centre-origin
canvas pose (including camera zoom and stack scale/rotation) to a top-left
anchor once, then animates x/y/width/height/rotation/radius/reveal/scroll with the
legacy 100-stiffness, .48 opening / .32 closing mass, critical damping and
.04/.15 rest thresholds. Text fits the fixed 210 × 297 document aspect ratio inside the viewport and centres it,
then extends its paper downward only when the body exceeds that initial height. Images
use natural pixel size, no upscaling, the 1000px desktop breakpoint and
legacy size allowances, with the image centred horizontally and vertically in the viewport. Captions sit below the image and never shrink
its flight rectangle. The close control stays at the window's top right.

Opening, closing and rapid reversal start from the last painted geometry.
Data-only editor commits do not restart the flight. The return destination is
measured from the current embedded board placement, including window resize.
The top layer and board chrome remain owned by the flight until its last frame;
normal item motion cannot overwrite that node during reduced-motion changes.
The original element, image parent and editor survive every transition.

## One scrolling reading viewport

The syuze implementation is the layout reference. The native full-window viewport is the only vertical scroller.
Text has a retained content wrapper and grows beyond its first paper height; the
card never gets an inner scrolling editor. The image lead is the animated surface, with radius zero when expanded; there
is no enclosing rounded paper, inset or border. Caption and optional `note` are
separate retained regions below it, without height caps or nested scrollbars.
Unlike syuze capture photos (which hide the note), the library allows both fields;
the note starts below the caption to avoid overlapping editable regions. The original image and parent remain
the same. A small canvas image still shows only the image when closed.

Plain wheel/touch scroll reads the whole paper; Ctrl/Meta + wheel, the zoom
buttons, double-click and two-pointer pinch control the image. Reader keyboard
arrows scroll instead of nudging the card. Background taps do not dismiss a
reading session. The round close control stays at the window top right.

Closing captures the reader's current scroll into the presentation spring and
keeps the scroll extent until return completes. Its first frame is the currently
visible content, then scroll and geometry unwind together. Resize/content
observation updates the extent without restarting data-only editor commits.
Observers and the scroll listener are disposed with the board.

## Retained first-page typesetting

The document card and full view now use the same content width (min(760, viewport
width minus 44)), font metrics and paragraph flow. The card projects this content
with a transform and clips to 210 × 297. Opening changes only projection geometry;
it does not switch between small-card and large-reader font sizes. Padding follows
26/280 of paper width and the top offset follows 29/280 of paper height, as in the
legacy implementation. The playground supplies the legacy Unica font through
`--board-document-font`; hosts can provide their own font without bundling it in
the library. A browser regression checks unchanged layout dimensions and title
wrapping as well as retained node identity.

## Direct editing and window-level formatting

Full-view text fields are editable immediately. A single click establishes the
caret and starts the history session; double-click keeps native word selection.
The same formatting toolbar node is promoted to a manual popover, so it stays at
window bottom (32px inset) independently of paper transforms, clipping and scroll.
Its entrance follows the legacy 100/1 spring with damping 20 in and 16 out.
Toolbar pointer-down preserves the editor selection. No editor or toolbar is
reparented or remounted. Caption and note retain their existing rich-text support.

## Image extras during return

Resolution and filename metadata stay mounted alongside caption and note. Desktop
metadata tracks the image's left edge; below 1000px it follows the reading body.
All three regions use a fixed full-view layout and scale with the image, including
text size and offsets, while sharing its rotation and spring reveal channel. Closing makes extras inert but does
not hide or unmount them early. The final zero-reveal frame precedes restoration
of the canvas clipping. Core browser motion sampling checks extra opacity during
opening, rapid reversal and return, including the scrolled-close case.

Caption and note positions track the animated image centre and bottom edge,
including during return; they are not anchored to the stationary viewport centre.
The browser motion sampler checks this relationship on intermediate frames.

Full-view editable text has no enclosing input outline; toolbar and close-button
keyboard focus indicators remain visible.
