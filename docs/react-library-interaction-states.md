# Item interaction states

Selection, focus depth and presentation are distinct. Pointer hover alone never
changes selection or opens a toolbar. Existing cards remain in the same keyed tree.

| Input | Ordinary card | Closed stack | Folder |
| --- | --- | --- | --- |
| Hover | Existing hover/grip feedback | Pile feedback | Lid feedback |
| Click | Select | Expand stack; clear transient selection | Expand folder; keep its stacks piled |
| Shift-click / marquee | Explicit multi-selection | Select the pile members | Select the shell |
| Double-click | Open retained full view where supported | Use stack expansion before opening a member | Single-click expansion is the primary action |
| Right-click | Context actions, preserving an existing multi-selection | Context acts on the pile | Context acts on the shell |

Preview is the card's canvas presentation. Full view is its retained reading/editing
presentation, not another cloned preview component. Host-defined details are not a
new universal board mode; applications may render domain details within their item.

Outside click and Escape back out one focus level at a time: full view, expanded
stack, expanded folder, selection. Escape within an active editor first ends editing.
A pointer press outside an expanded stack is consumed by closing that stack, including
when the target is its parent folder. It must not also close the folder or select/drag
the underlying card. This follows syuze's stack-before-folder dismissal priority.

The optional ObjectControls surface owns one compact icon dock. Container actions
join this dock instead of appearing in a second row. Only applicable actions appear;
a single folder does not show a disabled grid action. Expansion alone shows navigation,
not Duplicate/Delete. During object dragging the dock is hidden. All icon controls
retain accessible names, tooltips and focus outlines. New creation choices live in
one plus menu, with shortcuts and empty-canvas context creation unchanged.

syuze and Spatial legacy were read as references. Their domain-specific action
restrictions are not copied into this generic library.


### Folder spaces
Single click still fans out the folder on the parent board. **Open as space** in
the compact dock or folder context menu enters its own workspace. Only its
children are visible and interactive, stacks stay piled, and cards can be moved
freely without dragging them out of the folder. Creation/import targets that folder.
Blank clicks clear selection or close an expanded stack; they do not leave the space.
Back/Escape unwinds editor, full view and stack before returning to the parent board.
The parent camera is restored; each folder camera is remembered for the lifetime of
the mounted board. Cameras are session state, not persisted document data.
All item components remain mounted in the same keyed world.
