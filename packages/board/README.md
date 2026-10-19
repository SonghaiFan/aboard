# Franklin Board React — foundation alpha

An embeddable TypeScript/React board with retained DOM cards. This alpha supports
custom React content, marquee/Shift multi-selection, Folder/Stack containers, card resizing, text editing, image import/preview/zoom, pointer dragging, edge/centre and grid
snapping, spring settling, keyboard nudges, undo/redo and document restoration.

```tsx
import { Board, defineItemType, type ItemComponentProps } from '@franklin-board/react';
import '@franklin-board/react/styles.css';

type Task = { title: string };
function TaskCard({ item }: ItemComponentProps<Task>) {
  return <article>{item.data.title}</article>;
}
const itemTypes = { task: defineItemType({ component: TaskCard }) };
const initialDocument = {
  version: 1 as const,
  items: [{ id: 'task-1', type: 'task', x: 48, y: 72,
    width: 240, height: 180, data: { title: 'An idea' } }],
};

export function MyBoard() {
  return <div style={{ height: 500 }}>
    <Board initialDocument={initialDocument} itemTypes={itemTypes}
      onCommit={event => {
        if (event.source !== 'external') saveToYourBackend(event.document);
      }} />
  </div>;
}
```

`saveToYourBackend` is application-owned. The library does not access browser
storage or the network. Save failures and conflict handling belong to the host.

## Public contract

- `Board`: `initialDocument`, optional stable `store`, `itemTypes`, `onCommit`,
  `snap`, `label`, `className`, and `children` for your own toolbar.
- `createBoardStore(initialDocument)`: `move(id, point)`, `select(id)`, `undo()`,
  `redo()`, `load(document)`, `getSnapshot()`, `subscribe()`, `onCommit()`.
- `useBoard()` and `useBoardSnapshot()` are available to children of `Board`.
- `defineItemType<Data>({ component })` registers a React content component.
  Add optional `validateData(data)` for application-specific schemas. Configure a
  supplied store with `{ itemTypes }`; Board-owned stores use the initial registry.
  All changes pass the schema before committing. Unregistered types are preserved
  unless the store uses `unknownTypes: "reject"`.
- `@franklin-board/react/core` exports the framework-independent model and store.

`initialDocument` is read once. For subsequent external updates call `store.load`.
Load emits `source: 'external'`, cancels active gestures and clears history. This
is whole-document replacement, **not collaboration or conflict reconciliation**.
Do not feed every local commit back through `load`.

Snapshots are immutable. `move` commits one document change; drag frames do not
emit commits. History keeps at most 100 document snapshots by default. Selection
and camera are session state and are not serialized. Array order is paint order.

Keep `itemTypes` and component identities stable. The board owns each item's outer
transform; your component owns its contents. Do not move/replace the outer DOM
node. Native inputs, links, buttons and contenteditable are excluded from dragging;
use `data-board-interactive` for other controls. Give custom controls accessible
names. Tab selects a card; arrows nudge, Shift increases the step, Escape cancels,
and Ctrl/Cmd Z (Shift for redo) works while the canvas or card shell has focus.

Scroll pans, Ctrl/Meta + wheel zooms around the pointer, and middle-button drag
pans. Single-touch card drag uses Pointer Events. Two-finger touch navigation has
not been implemented. Alt bypasses snapping. The snap threshold is eight screen
pixels for single cards; multi-selection uses a five-pixel whole-group edge/centre threshold without grid snapping. Release settles the retained node onto its snapped target; this alpha does
not add inertia to unsnapped releases.

The optional stylesheet is scoped under `.fboard`; override `--board-*` variables
on your board instance. React and React DOM are peer dependencies. DOM listeners
are attached after mount; the core and root exports are safe to import without a
browser. A host framework should mount the interactive board in its client tree.

## Explicitly out of scope for this milestone

Nested folders, rotation editing, group bounding-box scaling,
connectors, collaborative edits, general clipboard import/export, spatial indexing and
large-scene performance claims. No Excalidraw implementation is bundled yet.

## Folder and Stack

A folder is a normal item with `kind: "folder"`. Children reference `folderId`;
their coordinates are relative to that folder. Stack members share a `stackId`
and must belong to the same folder (or all be at the root). Singleton stacks
are normalized away. Documents remain flat; opening containers changes projected
poses, never the React parent of a card.

Use `store.createFolder(ids)`, `stack(ids)`, `unstack(stackId)`,
`file(ids, folderId, worldPositions)` and `detach(ids, worldPositions, leaveFolder)`
for document transactions. Position maps contain world coordinates. Each command
is one undo step. `toggleFolder(id)`, `toggleStack(id)` and `back()` change session
focus only. `ContainerControls` is an optional child of `Board`; `FolderCard` is
the default folder presentation. Register your own folder type for custom content.

Click folders or stack badges to open; Escape closes one level. A light pull from
an open stack springs back; holding over 800 ms or pulling over 500 screen pixels
releases a member. Move outside an open folder's bounds to take a card out. A slow
approach to a folder acquires its drop target; release gathers then sinks cards
into its pocket. Hold over another card to form a stack. Shift-click selects more
cards; Ctrl/Cmd S stacks, Ctrl/Cmd Shift S unstacks while the board has focus.

Keep item IDs, type definitions and component identities stable to preserve local
React state. Removing an item or replacing its registered component is naturally
a lifecycle change; container membership changes are not.

## Selection and card sizes

Drag the empty canvas to select intersecting cards; Shift-drag appends. Closed
stacks select/move as a group; pocket contents are excluded. Drag any selected
card to move the selection with one offset and one history entry. Arrow keys
nudge the selected group. Escape or pointer cancellation restores the gesture's
starting state without saving.

Eight small grips appear on card hover or keyboard focus. Drag an edge to change
one dimension, or a corner to change both; hold Shift at a corner to preserve
ratio. Limits follow the legacy board: 90×70 minimum, 4000×4000 maximum. Multiple
visible selected cards receive the same local resize delta in one transaction.
Open a collapsed stack before resizing its individual cards. Folder shells do
not expose grips. Focus a card then Tab to its grips; arrow keys resize, with
Shift for ten-unit steps.

Set `resizable: false` or `lockAspectRatio: true` in `defineItemType` for content
capabilities. Card size changes reflow content rather than scaling its typography.
The host owns content overflow and responsive rendering.

`store.selectMany(ids)` changes session selection. `store.moveMany(positions)` and
`store.resizeMany({ [id]: { x, y, width, height } })` perform atomic transactions;
command coordinates use document space (folder-relative for folder children).
Pointer previews do not mutate documents or invoke `onCommit`. The shell, React
content, keys and parents remain stable throughout selection, movement, resizing,
undo and container presentation changes.

## Text and images

Register `TextCard` with `editable: true` and `ImageCard` with `preview: true,
lockAspectRatio: true` via `defineItemType`. Text data is `{ title, text }`; image
data is `{ src, title, caption, note?, naturalWidth, naturalHeight }`. Custom components
can reuse `EditableText` with any string field on their own object data.

Double-click a text card to open its retained full-window document; Escape finishes and keeps changes. One editing
session becomes one board undo step. IME input and plain-text paste are supported.
Native text undo stays with the field until editing finishes.

Add `<ImageImport />` under `Board` for the picker, viewport drop and clipboard
images. PNG/JPEG/GIF/WebP files up to 15 MB are decoded before a single batch
transaction. Import errors have a Retry action; external loads and unmount cancel
pending work. Defaults use data URLs without network/storage dependencies. Provide
`resolveAsset(file, signal)` to return your own durable image URL. The host owns
persistence capacity and asset cleanup. `readImageFiles` exposes preparation
separately for custom import flows.

Double-click an image or press Enter to preview. The same card/img/caption expands
into a full-window view on the legacy presentation spring. Escape or the close button returns it, preserving
component state and folder/stack focus. Grips and background gestures pause during
preview. Focus stays inside the preview; resize and reduced motion are supported.

Public commands: `beginEditing(id)`, `endEditing(id?)`, `updateData(id, patch)`,
`insert(items)`, `openPreview(id)`, `closePreview()`. Editing and preview IDs are
session state; item data and imports use the immutable document/history pipeline.

## Optional rich text

Import `RichText`, `RichTextCard` and `RichImageCard` from
`@franklin-board/react/rich-text`. Register the rich card components with the same
`editable` / `preview` capabilities as their base counterparts. The separate entry
keeps Lexical out of the base runtime's import graph; its matching dependencies
are declared by the package.

The selection toolbar and native shortcuts support emphasis, underline/highlight,
headings, lists/checklists and code. Text stores readable Markdown plus a matching
`{field}Rich` JSON sidecar for lossless formats. Board undo groups an editing
session; editor undo remains local while focused. Rich state is loaded into the
same editable root rather than another React tree.

Built-in images now support pointer-anchored Ctrl/Meta + wheel zoom, drag pan, two-pointer
pinch, +/− controls and spring Fit reset. Scale is relative to Fit, between 1× and
8×. Double-click toggles 2×/Fit; focus the viewport for +/−/0 and arrow keys. Closing
resets image view without persisting gestures. `ImageViewport` exposes the same
retained-img behavior to custom cards.

## Schemas and custom commands

`createBoardStore(document, { itemTypes, historyLimit: 100, unknownTypes: 'reject' })`
captures synchronous `validateData` functions from your component registry. The
existing numeric history-limit argument remains supported. Invalid data throws
`BoardValidationError` (`itemId`, `itemType`, `reason`) without changing document,
history or focus. Default folder shells remain available in a strict registry.

Use `store.transaction(label, draft => { ... })` for application-owned commands.
A successful draft produces one validated commit and one undo step; no-ops emit
nothing. Exceptions, invalid data, asynchronous updaters and nested mutations
abort the operation. Mutate only the draft; prepare async work before committing.
No global plugin or command framework is required. See the standalone task example
at `/#tasks` and `docs/react-library-schema-commands.md` in the source repository.

Full views use a single vertical reading scroller. A document continues below its
first paper height; an image, caption and optional rich `note` scroll together as
one viewport, with no enclosing image paper. Ordinary wheel/touch scroll reads the paper; it does not zoom or move
the canvas. Closing from a scrolled position unwinds scroll and geometry on the
same retained surface, then returns to the original card.

## Standalone components

`ExpandableCard`, `CardStack`, `ImageStack` and `CardFolder` work without a `Board`, with the
same springs and layouts. See [Standalone components](../../docs/react-library-standalone.md).

```tsx
<ExpandableCard width={280} height={396}><h2>Title</h2><p>Body</p></ExpandableCard>
<ImageStack images={images} />
<CardFolder title="Notes" cards={cards} />
```

## Elevation

Surfaces are borderless. Depth comes from five shadow tokens, which hover, select, drag and
open move between: `--board-shadow-0` (pocketed), `-1` (rest), `-2` (hover), `-3` (selected
or focused) and `-4` (lifted while dragging), plus `--board-shadow-float` for controls. CSS
animates only `box-shadow`; position stays with the spring motion. Override the tokens on
`.fboard` or on a standalone component to retune them.

The hover, selected and lifted shadows treat the cursor as the light: while the pointer is
over a card, `--board-lx` / `--board-ly` (−1…1) shift those shadows away from it. Mouse and pen
only, off under reduced motion.
