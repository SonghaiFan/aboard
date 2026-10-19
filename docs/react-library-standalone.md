# Standalone components

The board's feel, without the board. Each component is exported from
`@franklin-board/react`, needs no `Board`, store or camera, and uses the same motion
primitives and spring parameters as the board (`createPositionMotion`,
`createPresentationMotion`, `containerSpring`, the board's pile/fan/scatter layouts).

```tsx
import { ExpandableCard, CardStack, ImageStack, CardFolder } from '@franklin-board/react';
import '@franklin-board/react/styles.css';
```

| Component | What it is | Motion (same as the board) |
| --- | --- | --- |
| `ExpandableCard` | Preview ↔ full view of one card | Presentation spring: stiffness 100, critically damped, mass .48 opening / .32 closing |
| `CardStack` | Pile that scatters into a grid and back | Default spring: stiffness 400, damping 38, mass 1; pile offsets 3px/depth, rotation ≤ 6° |
| `ImageStack` | `CardStack` of photos; each opens into a zoomable full view | Stack spring + presentation spring |
| `CardFolder` | Folder with cards in its pocket; fans them out above it | Unfold 240/20, refold 100/critical; lid 100/10 open, 100/critical close (100 ms handoff), hover 24° |

All of them are controllable (`expanded` / `open` + `onExpandedChange` / `onOpenChange`) or
uncontrolled (`defaultExpanded` / `defaultOpen`), honour `prefers-reduced-motion`, close on
Escape, and are keyboard-operable.

## ExpandableCard

```tsx
<ExpandableCard width={280} height={396} label="Notes">
  <h2>A thought</h2><p>Any React children.</p>
</ExpandableCard>

<ExpandableCard variant="image" width={320} height={200} image={{ naturalWidth: 1600, naturalHeight: 1000 }}
  extras={<>Caption shown beneath the photo in full view</>}>
  <img src={src} alt="" />
</ExpandableCard>
```

- `variant="document"` (default): children are one typeset page, projected at preview and
  full scale, so nothing reflows mid-flight. Long pages grow and scroll in the full view.
  Unlike the board (fixed 760px page), the page is typeset at the full-view paper width
  (capped at 760) so it reads 1:1 on short windows.
- `variant="image"`: the photo fits its natural aspect ratio (never upscaled), with zoom and
  pan (`ImageViewport`) once open, and `extras` fading in below it.
- `variant="custom"`: children (or `({ expanded }) => node`) are resized to `fullSize`
  (default: preview aspect fitted to the window).
- `trigger`: `click` (default), `doubleClick`, `none` (drive it with `expanded`).

The card keeps one DOM node. When expanded, its layer is promoted to the browser top layer
(`popover="manual"`, with a `position: fixed` fallback), so ancestor transforms and
`overflow: hidden` do not clip it. The flight starts from the card's painted pose, including
rotation and scale of any transformed ancestors (a card inside a `CardStack` or `CardFolder`).

## Containers

```tsx
<CardStack cards={[{ id: 'a', width: 210, height: 160, content: <Note /> }, …]} />
<ImageStack images={[{ src, naturalWidth, naturalHeight, title, caption }, …]} size={240} />
<CardFolder title="Small discoveries" cards={cards} />
```

Cards need explicit sizes (layout is computed from them) and can contain any content,
including `ExpandableCard`. While closed the pile/folder is one button and its cards are
`inert`; when open, cards are interactive. The container's box animates its own size, so
surrounding layout follows; use `stackLayouts` / `folderLayouts` for the pure geometry.

Theme with the `--board-*` tokens on the component's `className`/`style`.

## Not included

Drag-to-reorder, filing by dragging a card onto a folder, resizing and multi-select remain
board features. Open stacks do not wrap to a container width.
