# Text and image content slice

Worktree: `/private/tmp/franklin-board-react-library`, branch
`codex/react-library-foundation`, retained legacy baseline `d10e490`.

## Optional building blocks

```tsx
import {
  Board, TextCard, ImageCard, ImageImport, defineItemType,
} from '@franklin-board/react';
import '@franklin-board/react/styles.css';

const itemTypes = {
  text: defineItemType({ component: TextCard, editable: true }),
  image: defineItemType({ component: ImageCard, preview: true, lockAspectRatio: true }),
};

// initialDocument includes text items with data: { title, text }.
<Board initialDocument={document} itemTypes={itemTypes}>
  <ImageImport />
</Board>;
```

These components are opt-in. Custom cards can embed `EditableText` directly:
`<EditableText itemId={item.id} field="description" multiline label="Description" />`.
The field maps to a string property of application-owned object data; validate
that business schema before loading. The element, content component and outer
shell retain their parents and identity throughout interaction.

## Text editing

Double-click a field or press Enter on an `editable` card to edit in place.
Title Enter focuses the body. Escape, Cmd/Ctrl Enter or leaving the card finishes
editing and keeps the text. IME Escape does not end composition. Composition
intermediate values are held until compositionend. Clipboard text is inserted as
plain text; the base field remains plaintext; opt into the separate rich-text entry described in `react-library-rich-text-image-view.md`.

Input emits live `updateData` commits. `beginEditing` / `endEditing` group title
and body input into one board-history step, with native field undo left to the
browser while editing. Unrelated commands break the history group. The default
limits are 1,000 characters for titles and 100,000 for multiline fields.

The DOM owns the active caret/composition; React does not replace editable text
on each keystroke. External loads and undo reconcile the existing fields. Initial
text also renders on the server, with no browser globals needed during import.

## Image imports and storage

`ImageImport` supplies a file picker plus drop and paste listeners scoped to its
board viewport. It accepts PNG, JPEG, GIF and WebP, up to 15 MB per file, checks
that each image decodes, and derives card dimensions from its natural ratio.
A successful batch is one `insert` transaction; failures are reported inline.
Retry contains failed files only. Open-folder imports convert world drop points
to folder-relative coordinates. Empty folders can open to receive images; folders
that lose their last original still close automatically.

`readImageFiles(files, { point, type, signal, resolveAsset })` is the lower-level
browser-only preparation helper. It returns `{ items, errors, failed }` without
mutating a board. Default sources are portable data URLs. No network calls or
storage writes are made by default. For durable storage, the host provides:

```tsx
<ImageImport resolveAsset={async (file, signal) => {
  return uploadToYourStorage(file, { signal }); // return a durable image URL
}} />
```

The host owns credentials, upload cleanup, caching and persistence capacity.
Inline images can exceed localStorage quota; the playground reports save failures
and retains the in-page document. Avoid persisting temporary blob URLs. Import
work aborts on external loads, unmount and superseding imports, and checks the
captured folder focus before committing. A custom resolver must honor its signal;
late resolver results are ignored even if it does not.

## Retained preview

A `preview` card opens by double-click or Enter. `openPreview`, `closePreview` and
`back` change session state, without saving presentation geometry. One original
card and its original image/caption expand inside the embedding board, staying
under the same transformed world and React parent. There is no portal, clone or
second React root. Caption reveal follows the size spring so frame zero keeps the
original image geometry; reverse transitions start from the last painted frame.

Opening/dismissal use the retained legacy `presentationSpring`: stiffness 100,
critical damping, mass 0.48 / 0.32. Their values are compared numerically to the
legacy implementation. Root-size observations recompute the target, with dimensions
cached outside animation frames. The viewport uses overflow clipping rather than a
hidden scroll container, preventing browser focus scrolling from competing with
the camera. Other items become inert; focus enters the close button and Tab stays
inside the original preview card. Escape or the round close button returns to the
previous folder/stack level. Reduced motion settles directly into the same states.

Preview is fitted to the board instance. Full-window hosting, video, collaboration and backend assets remain later integrations. Rich editing and contained-image zoom/pan now compose with this slice; see `react-library-rich-text-image-view.md`.

## Verification

See `react-library-validation.md`. A single optional browser smoke covers the
integrated editing/import/preview workflow and retained identities. Core tests
cover serialization, transactions and view math. Phase-specific browser scripts
were removed after consolidation; Chromium touch emulation is not physical-device QA.
