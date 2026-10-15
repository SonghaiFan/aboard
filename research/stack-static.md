# Stack, selection, and motion — bounded static evidence

Inspected 2026-10-14 using the REA skill. Target was read only; no target execution or user database inspection was performed by this worker.

Target: `/Applications/Spatial.app/Contents/MacOS/Spatial`; SHA-256 `8f3fac07b2d23a9357843a9bcb2ba365217708f91c9706dd7b9d482cd9250887`.

## Provenance and limits

Existing genuine REA Mach-O metadata: `research/evidence/rea-macho-elevated.json`, Evidence ID `ev_5a9ce1a76d1a80a5902b6741e717d45aea31fd69701b40884fabc1be6660d740`. This confirms a universal executable, selected arm64 UUID `F540DE4C-AB07-31ED-8722-FE9E9A0A76BB`, and the same target digest. Native implementations were not decompiled.

The literal excerpts below are separate Python byte inspection evidence, **not** a newly generated REA Evidence record. Locations are hex file offsets in the full universal carrier, not virtual addresses. Repeated strings in other slices are omitted. Printable byte sequences do not by themselves establish live behavior; adjacent names are not proof of control flow. Existing `research/resources.md` R1 observes a `parentStack` UUID on each CanvasItem but no standalone persisted Stack entity.

## Findings

| Question | Evidence | Assessment |
|---|---|---|
| How is a stack created? | Embedded help says drag-select several items and use Stack in toolbar; tool schema strings require at least 2 items and default to their midpoint. | Static product text; verify current live affordances. |
| How does it open? | Embedded help: “To view what's in a Stack - click on it.” | Strong static intent, not a captured click. |
| Does open differ from unstack? | `scatteredStack`, `preScatterLayoutState`, `scatterDate`, `pendingRestackGeneration`, `selectAfterRestack`; deselector logs “closed a stack”; separate undo labels for Stacking/Unstacking. | Strong inference: temporary scatter/close preserves membership; unstack changes membership. |
| Is exploded an official state? | Consecutive metadata names `stacked`, `scattered`, `exploded`; `resetExplodedItems:1`. | Names observed; exact enum ownership and runtime meaning unresolved. Do not assume exploded equals unstack. |
| Can items be moved into/out of stacks? | `CanvasStackDropAnimator`, move-context start/end stack names, `pullFromStackContext`, “Pulled from a Stack”, “Dropped on Stack”. | Strong static feature evidence; hit targets/gesture thresholds unknown. |
| Is pull-out inertial? | `CanvasMovePullOutInertia`, `pullThreshold`, `inertia`, `snapOutDelay`, `originalTransforms`, `originalZPositions`, `placeholders`. | Architecture suggests an animated pull/snap mechanism; values and curve are unknown. |
| How is selection layered? | Deselector names stack closing, keyboard selection within stack, selection in folder, content-view selection. | Separate selection scopes indicated; actual ordering requires runtime verification. |
| Which shortcuts? | Embedded help declares Cmd+S stack, Cmd+Shift+S unstack, Cmd+G grid, Cmd+D folder, Cmd+Shift+D eject folder, Cmd+N note, Cmd+Shift+N sticky. | Help may be stale; validate live. |

## Selected offset-bound literals

```text
0x628dc54  addStack
0x628dc5d  openStack
0x628e0a0  Stack
0x628e0a6  Unstack
0x628f5b0  Couldn't stack those items. They may already be in a single stack.
0x6291d30  _TtC8Untitled19CanvasItemsAnimator
0x6291d5f  unfoldedFolder
0x6291d6e  scatteredStack
0x6291d88  stackBuilder
0x6291d95  animationQueue
0x6291db0  folderOffsetFromItemsCenter
0x6291dd0  resetExplodedItems:1
0x6291df0  :: resetScatteredStack:ignoring:1: (
0x62921a0  _TtC8Untitled18CanvasMoveAnimator
0x62921d0  canvasView
0x62921db  pullOutInertia
0x62921f0  inertiaTranslationOffset
0x6292210  delaySynchronizer
0x6292230  _TtCC8Untitled18CanvasMoveAnimator17DelaySynchronizer
0x6292270  _TtCC8Untitled18CanvasMoveAnimator11MoveContext
0x62922a0  identifier
0x62922ab  movedViews
0x62922b6  movedItems
0x62922c1  copiedViews
0x62922cd  createdViews
0x62922da  copiedItems
0x62922e6  createdItems
0x62922f3  isCopying
0x6292300  stackWhereMoveBegan
0x6292320  stackWhereMoveEnded
0x6292340  folderWhereMoveBegan
0x6292360  folderWhereMoveEnded
0x6292380  pullFromStackContext
0x62923a0  pullFromFolderContext
0x6292560  _TtC8Untitled24CanvasMovePullOutInertia
0x6292588  didBegin
0x6292597  didSnapOut
0x62925ac  exitBlock
0x62925b6  pullThreshold
0x62925c4  inertia
0x62925cc  snapOutDelay
0x62925d9  snapInDate
0x62925f0  originalTransforms
0x6292610  originalZPositions
0x629262f  placeholders
0x6292640  _TtC8Untitled23CanvasStackDropAnimator
0x6292674  itemsAnimator
0x629268c  stack
0x62926a0  _TtC8Untitled7Counter
0x62926bc  endCount
0x62926cb  timeOut
0x62926e0  stackDropAnimator:drop:1
0x6293330  _TtC8Untitled16CanvasDeselector
0x6293350  debugPrint
0x6293360  :: Deselect: cancelled activity in item views
0x6293390  :: Deselect: nothing to deselect
0x62933c0  :: Deselect: sidebar
0x62933e0  :: Deselect: refolded a folder
0x6293400  :: Deselect: deselected in folder
0x6293430  :: Deselect: closed a stack
0x6293450  :: Deselect: deselected keyboard selection in stack
0x6293490  :: Deselect: deselected in content view
0x62934c0  _TtC8Untitled13CanvasDragger
0x62934e5  keyEventMonitor
0x6293503  isClickedDown
0x6293511  modeLock
0x6293520  $__lazy_storage_$_lasso
0x6293540  $__lazy_storage_$_panAnimator
0x6293560  selectionWhenDraggingBegan
0x6293586  startOffset
0x6293592  lastTranslati
0x62938b0  _TtC8Untitled12StackBuilder
0x6293d70  preMoveLayoutState
0x6293d90  preScatterLayoutState
0x6293e68  parentStack
0x6293e80  parentStackIdentifier
0x6293ea0  parentFolderIdentifier
0x6293eb7  originalPoint
0x6293ec5  stackedPoint
0x6294170  _TtC8Untitled5Stack
0x6294190  cancellableIdentifier
0x62941b2  scatterDate
0x62941c0  pendingRestackGeneration
0x62941e0  selectAfterRestack
0x6294200  selectedItemView
0x6294220  :: recreateStacks:ignoring: one or zero items
0x6294250  Stack:scatter:fail:1
0x6294270  Stack:scatter:fail:2
0x629a5b0  :: UNDO >>> Queued Unstacking
0x629a5d0  :: UNDO >>> Queued Stacking
0x62a2ca0  The itemIds of the items to stack (at least 2) — the ids returned when you created them.
0x62a2d00  the resulting stack
0x62a2d20  Omit both to stack at the items' current midpoint (the default).
0x62a5e80  Pulled from a Stack
0x62a5ea0  Pulled from an unfolded Folder
0x62a5ec0  Dropped on Stack
0x62ab8d0  A Stack is a light-weight way of grouping things together. To create a Stack, drag to select a couple of things and then use the Stack
0x62ab960   option from the Toolbar.
0x62ab980  To view what's in a Stack - click on it.
0x62b2750  ## Shortcuts on Spaces

### Collections
**⌘ S** = Create a Stack
**⌘⇧ S** = Unstack a Stack
**⌘ G** = Create a Grid
**⌘ D** = Create a Folder
**⌘⇧ D** = Eject all from a Folder

### New items
**⌘ N** = Create a Note
**⌘⇧ N** = Create a Sticky
0x62b2860  ## Sh
0x62f86c1  stacked
0x62f86c9  scattered
0x62f86d3  exploded
```

## Animation selectors and fields

Additional literal observations: `CASpringAnimation` import; `swipeDamping` at `0x6296f54`, `pinchDamping` at `0x6296f61`, `oppositeSwipeDamping` at `0x6296f70`, `oppositePinchDamping` at `0x6296f90`, `massMultiplier` at `0x62970f5`; `resetScaleWithStiffness:damping:animated:completion:` at `0x631de82`; `willAnimateWithSize:curve:damping:stiffness:mass:` at `0x6320ab9`; `settlingDuration` at `0x631f770`. These demonstrate spring-related machinery exists, but do not recover animation constants, measured settling times, or which transitions use each selector.

## Open questions

Native runtime must determine stack pile offsets/rotations, scatter layout, click-versus-double-click differences, outside-click/Escape behavior, drag detach/drop thresholds, animation timing, layout during interruptions, undo boundaries, and zoom-dependent behavior. No static claim here establishes visual parity.
