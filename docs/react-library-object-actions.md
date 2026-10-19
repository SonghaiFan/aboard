# Object actions

`ObjectControls` is an opt-in React control surface. The application supplies
`creation` templates (label, optional single-key shortcut, item template, optional
`open` full view). The core does not hard-code narrative content types.

- `store.create(template, worldCentre)` creates and selects one object. Inside an
  open folder its position becomes folder-local; nested folders are rejected.
- `store.duplicate(ids?)` deep-copies serialized content with fresh object and
  stack IDs, remaps copied folder membership and offsets the copy by 26 units.
  Original React nodes and local state remain untouched. Copies start new local
  component state; local state is deliberately not serialized or cloned.
- `store.arrangeGrid(ids?)` uses the legacy scatter grid without resizing cards.
  Closed stacks expand as a group and are unstacked. A folder switches to explicit
  `folderLayout: "free"` so its arrangement survives closing, reopening and reload.
- `store.remove(ids?, "release" | "delete")` is one undoable transaction.
  `release` (default) removes folder shells and keeps their children;
  `delete` removes the complete subtree. Ordinary cards are deleted in both modes.

The selection toolbar offers Duplicate, Arrange in grid and Delete. A folder
selection opens two explicit choices: **Remove folder, keep contents** and
**Delete folder and contents**. Delete/Backspace uses the same choice; Escape or
Cancel dismisses it. Mod+G arranges. Creation shortcuts are application-defined
(N document and F folder in the playground). Editable fields consume their own
keys; board shortcuts do not operate while a full view is open.

The React release action first animates retained children out with the existing
folder unfold spring, then commits shell removal. A new gesture, external change,
blur or disposal cancels the pending removal. Calling the core command directly
commits immediately; animation belongs to the React presentation layer.

This follows syuze's release-before-shell-removal behavior. Its storytelling,
backend RPC and permissions are not library dependencies. syuze is unchanged.

Continuity has a precise boundary: creation and duplication mount new objects;
release, arrangement and their undo retain existing children. Cascade deletion
intentionally unmounts deleted objects. Undo restores serialized content and IDs,
not arbitrary local state from an unmounted component.
