# Native motion architecture: bounded static evidence

Inspected 2026-10-14, read only, using the REA investigation workflow. No GUI input, runtime process inspection, application-support database read, or native modification was performed by this worker.

Target `/Applications/Spatial.app/Contents/MacOS/Spatial`, SHA-256 freshly verified as `8f3fac07b2d23a9357843a9bcb2ba365217708f91c9706dd7b9d482cd9250887`. Existing REA metadata record `research/evidence/rea-macho-elevated.json`, Evidence ID `ev_5a9ce1a76d1a80a5902b6741e717d45aea31fd69701b40884fabc1be6660d740`, identifies this same carrier. Excerpts below were separately obtained through Python printable-byte inspection, **not** a new REA Evidence record or decompilation. Offsets are full universal-carrier file offsets; repeated second-slice strings are omitted. String adjacency is not demonstrated ownership or execution order.

## Observations and implications

| Observation | Defensible implication | Unknown |
|---|---|---|
| `CanvasMovePullOutInertia`, `didBegin`, `didSnapOut`, `pullThreshold`, `inertia`, `snapOutDelay`, `snapInDate`, `originalTransforms`, `originalZPositions`, `placeholders` | Pull-out has explicit staged state, timing and saved visual state. A threshold/resistance/snap model is a plausible reconstruction hypothesis. | Units, values, damping, release velocity, exact detach point. **This does not prove post-release ballistic motion.** |
| `CanvasMoveAnimator` has `pullOutInertia` and `inertiaTranslationOffset`; move context distinguishes starting/ending Stack and Folder | Pull-out visual motion participates in the ongoing move gesture; stack/folder membership is tracked separately. | Whether offset applies before/after snap, whether release carries momentum. |
| `CanvasUnfoldAnimator`: `gutter`, `unfoldedItems`, `lineNumber`, `itemNumberInLine`, `refoldCompletion`; logs describe collision refinement and nudging items across lines | Unfold/refold is an explicit spatial-layout operation, with layout refinement rather than just opacity change. | Exact packing algorithm, bounds, animation order and duration. |
| `CanvasFolderTransitionView`: `zoomOutAnchor`, `zoomOutScale`, `zoomOutEdgePadding`, cancellation and presentation completion | Folder presentation separately accounts for zoom/anchor and cancellation. | Relationship between opening a folder and unfolding its contents must be observed live. Do not conflate them based solely on class names. |
| `CanvasFolderView`: separate folder shape, lid, shadow, gradient and content-related layers; metadata names `folded`, `unfolded`, `semiUnfolded` | Folder appearance supports multiple states and a separately represented lid. | Transform axes, angles, opacity, state enum ownership and precise triggering gestures. |
| `CanvasTransitionView`: `dampingIn`, `massIn`, `curveOut`, `dampingOut`, `massMultiplier`; CASpringAnimation imported; selectors include `settlingDuration` | Spring-aware transition machinery exists; entry/exit may use different tuning. | Which features use each spring, all numerical presets and exact spring equation. |
| `StretchSnapAnimator`: `startTime`, `startFrame`, `targetFrame`, `omega`, `restDistance` | At least one specialized snap animator stores an explicit frequency/rest threshold. | This is not evidence its parameters belong to Stack pull-out or Folder animation. |

## Exact literal evidence

```text
0x62921db pullOutInertia
0x62921f0 inertiaTranslationOffset
0x6292300 stackWhereMoveBegan
0x6292320 stackWhereMoveEnded
0x6292340 folderWhereMoveBegan
0x6292360 folderWhereMoveEnded
0x6292380 pullFromStackContext
0x62923a0 pullFromFolderContext
0x6292520 :: MOVE : PULL : BEGAN
0x6292540 :: MOVE : PULL : FINISHED
0x6292560 _TtC8Untitled24CanvasMovePullOutInertia
0x6292588 didBegin
0x6292597 didSnapOut
0x62925ac exitBlock
0x62925b6 pullThreshold
0x62925c4 inertia
0x62925cc snapOutDelay
0x62925d9 snapInDate
0x62925f0 originalTransforms
0x6292610 originalZPositions
0x629262f placeholders
0x6292700 _TtC8Untitled10UnfoldItem
0x6292727 angle
0x6292738 itemView
0x6292750 _TtC8Untitled20CanvasUnfoldAnimator
0x6292780 unfoldDate
0x629278f gutter
0x6292796 unfoldedItems
0x62927a4 lineNumber
0x62927b0 itemNumberInLine
0x62927d0 refoldCompletion
0x6292810 :: running layout refinement loop...
0x6292860 :: no colliding items
0x6292880 :: moved to a new line
0x6292940 :: dropped down to floor of the first line
0x62929c0 :: nudged right to drop down from cliff
0x62929f0 :: nudged left to drop down from cliff
0x6292a40 :: nudged left from line neighbour with index:
0x6292a70 :: nudged right from line neighbour with index:
0x6292ab0 _TtC8Untitled19StretchSnapAnimator
0x6292ad8 startTime
0x6292ae2 startFrame
0x6292aed targetFrame
0x6292af9 omega
0x6292aff restDistance
0x62969a0 _TtC8Untitled26CanvasFolderTransitionView
0x62969e0 didCancelPresentation
0x6296a02 zoomOutAnchor
0x6296a10 zoomOutScale
0x6296a20 zoomOutEdgePadding
0x6296a90 presentationCompletion
0x6296ff0 _TtC8Untitled20CanvasTransitionView
0x6297080 presentationIdentifier
0x62970a0 dismissIdentifier
0x62970d0 didCompletePresentation
0x62970e8 isDismissing
0x62970f5 massMultiplier
0x6297140 itemScaleWhenPresented
0x629717b dampingIn
0x6297185 massIn
0x629718c curveOut
0x6297195 dampingOut
0x6298030 _TtC8Untitled16CanvasFolderView
0x629807b upperBaseline
0x6298090 upperBaselineRandomness
0x62980c2 rotationLimit
0x62980d0 rotationOffset
0x62980f0 $__lazy_storage_$_unfoldAnimator
0x62981e0 $__lazy_storage_$_folderShapeLayer
0x6298210 $__lazy_storage_$_folderShapeContainer
0x6298360 $__lazy_storage_$_lidShapeLayer
0x6298380 $__lazy_storage_$_lidContainer
0x6298450 $__lazy_storage_$_lidShadowGradient
0x629851e previewLimit
0x62fa841 folded
0x62fa848 unfolded
0x62fa851 semiUnfolded
0x631de82 resetScaleWithStiffness:damping:animated:completion:
0x631f770 settlingDuration
0x6320ab9 willAnimateWithSize:curve:damping:stiffness:mass:
```

Native help at `0x62aba40` explicitly states that items can be dragged into Folders, with another Folder as the exception. This is product-text evidence, not a live validation of nested-folder prohibition.

## Reconstruction boundary

No numeric native spring presets were recovered. Browser stiffness/damping/mass, drag threshold, resistance and snap delay must be described as implementation choices calibrated against recorded UI, never as extracted constants. Prefer a bounded spring that preserves current position when interrupted. For pull-out, first verify small pulls that return, threshold crossing, immediate reverse motion, and release velocity independently; a long free fling should not be added solely because the native class includes “Inertia”. Verify folder unfolding on the canvas separately from navigation into the folder.
