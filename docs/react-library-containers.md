# Folder / Stack slice

Implemented in the existing React library worktree, against legacy baseline
`d10e490`. syuze and the legacy runtime remain unchanged.

## Model and ownership

The version-1 document gains optional `kind: "folder"`, `folderId`, and `stackId`.
Folder children use local coordinates; root items use world coordinates. Validation
rejects missing/self/nested folder references and stacks crossing folder boundaries.
A stack is membership on the original cards, not a replacement React object.
Opening, selection and camera are session state; filing, detaching, grouping and
ungrouping are atomic document transactions with undo/redo.

`core/containers.ts` projects persistent coordinates into folder pockets, fan layouts
and expanded stack grids. `react/presentation.ts` paints motion independently of
React updates. `react/controller.ts` arbitrates gestures and commits commands.
The store remains usable without DOM, React, network or storage.

## Retained nodes

`Board` renders a flat keyed list throughout every container state. Neither folder
membership nor stack focus changes the card's parent or registered content type.
The default folder has separate persistent back and lid layers so pocket previews
can sit between them without reparenting the original cards. Hidden members are
inert. Custom content retains component state, input values and native node identity.

## Motion and gestures

- Ported legacy folder fan and stack scatter geometry, with numeric parity tests.
- Legacy spring presets drive unfold/refold, lid motion, pull return and filing.
  Random mass ranges use deterministic midpoint values for repeatable motion.
- Filing gathers above the mouth, waits for the whole group, then sinks behind
  the lid. Membership commits once; deferred visuals are cancellable by undo.
- Open stacks retain the 800 ms / 500 screen-pixel pull threshold. Light pulls
  return; folder extraction uses expanded bounds. Closed stacks move/file together.
- Stack-over-card acquisition uses dwell; folder acquisition uses slow approach.
- Camera fits the expanded group and restores the entry camera on closure.
  Dragging an open folder refolds it and carries children at the current camera.
- Reversal starts from sampled painted geometry. Dimming clears at refold start.
  Reduced motion and hidden-page handling settle deferred work; disposal clears
  frames, timers and listeners. Escape backs out of stack, then folder.

## Evidence and remaining scope

The retained browser smoke asserts original shell/content/parent identity and a React
counter across folder, stack, filing and detach transitions. They also inspect
phase geometry, layering, interrupted motion, atomic history and saved reloads.
See `react-library-validation.md` for commands and results.

This preserves the tested legacy interaction contracts; it is not a claim of
pixel-perfect parity or physical-device performance. Nested folders, arbitrary layout plugins and collaboration remain future work.
Canvas multitouch is now supported; see `react-library-navigation.md`. Marquee, multi-drag and card resizing now compose with these containers;
see `react-library-selection-resize.md`.
No Excalidraw code was required for this container slice.
