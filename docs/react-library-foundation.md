# React library foundation

## Scope and lineage

The new library is built from scratch under `packages/board`. The legacy `src/`,
`index.html`, tests, build and server are retained unchanged at the worktree base
`d10e490`. The source checkout has uncommitted folder-filing changes; those were
not copied or modified. The comparison route represents the committed baseline,
not every uncommitted experiment in the original checkout. syuze is untouched.

Text editing, image import and retained previews are documented in
`react-library-content.md`.

The analytical damped spring, folder fan and stack scatter layouts, container
spring presets and pull thresholds have been ported to TypeScript. Numeric layout
comparisons and interaction tests cover these contracts. This does not establish full legacy/native motion parity.

## Run

```sh
npm ci
npm run dev:library
```

- `http://127.0.0.1:4180/`: React playground with independent boards and a Folder/Stack example at `/#containers`.
- `http://127.0.0.1:4180/legacy/`: committed legacy board for comparison.
- Existing `npm run dev` still serves the legacy board on 4173.
- `npm run typecheck:library`: library and playground TypeScript checks.
- `npm run test:library`: ESM/declaration build and pure-core tests.
- `npm test`: original 29 model/geometry/motion tests.

The development command builds once. Restart it after edits (hot reload is not
part of this foundation). The library build excludes React. The playground imports
the built public entry and styles, rather than private runtime source.

Browser checks use the existing Playwright CLI workflow, in a fresh context:

```sh
playwright-cli -s=franklin-library open http://127.0.0.1:4180 --headed
playwright-cli -s=franklin-library run-code --filename library-tests/browser-smoke.scenario.js
```

The scenario keeps the existing page's storage intact and closes its own context.
It exercises real pointer/keyboard input, persistence, retained shell/content,
React local state, two instances, repeated mount/unmount under StrictMode, cleanup,
reduced motion, phone-width layout and the legacy route.

## Ownership

| Layer | Owns | Does not own |
| --- | --- | --- |
| Core | Immutable JSON documents, one-move transactions, bounded history, commit origin | DOM, storage, React, business schemas |
| Controller | Pointer capture, input arbitration, preview, snap guides, session camera | Card content or network writes |
| Motion | Outer item transform, sampled physical position/velocity, frame cleanup | React layout or document persistence |
| React | Stable card/content tree, subscription, custom toolbar composition | Per-frame drag state |
| Host | Storage, errors, domain data validation and backend reconciliation | Internal transforms |

Input changes are coalesced with requestAnimationFrame. Selection never writes
storage. A successful release commits its final target immediately; the retained
node settles visually. Cancel restores the committed target without a new history
entry. History changes can interrupt a spring from its current sampled position
and velocity. Window blur, hidden documents and disposal release gestures/frames.

The persisted model uses axis-aligned rectangles and array paint order; visual
selection bounds account for projected rotation and scale. Folder/Stack and
selection/resize slices are documented separately.

## Excalidraw assessment

Inspected the user's local `frank_excalidraw` fork read-only. No code or dependencies
were copied in this milestone: the first vertical slice does not yet need shape
intersection, connector routing or fractional ordering. Avoid adding a dependency
for elementary rectangle arithmetic merely to claim reuse.

- `packages/math`: candidate geometry source; depends on `@excalidraw/common`, so
  inventory the transitive graph before adopting it as a runtime dependency.
- `packages/fractional-indexing`: candidate when reorder/insert commands arrive;
  its package declares CC0-1.0, independently of the repository's MIT license.
- `packages/excalidraw/snapping.ts`: candidate for richer gap/spacing snapping;
  adapt to our model and port its relevant tests rather than importing app state.
- `packages/element/src/binding.ts`: candidate for a future connectors extension.
- `packages/excalidraw/history.ts`: depends on StoreDelta, element maps and AppState;
  do not introduce that model merely to obtain undo/redo.

For each future port record the exact upstream commit, file, license, modifications
and imported tests. Never merge the entire fork or reference its working directory
at runtime. Its current uncommitted work is unrelated and remains untouched.

## Next milestones

1. Completed: type-registry data validation and atomic application commands,
   exercised by the independent Task consumer; see `react-library-schema-commands.md`.
   Marquee, multi-drag and resizing are also implemented.
2. Extend the completed Folder/Stack slice with consumer-driven layout policies; see `react-library-containers.md`.
3. Performance measurements, then incremental indexing/culling as justified.
4. Independent custom-app examples and only then a separate syuze adoption plan.
