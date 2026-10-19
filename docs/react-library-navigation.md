# Canvas navigation and operation entry points

`CameraControls` and `ObjectControls` are opt-in. The playground installs them on
the Content board; the Container board also includes camera controls.

## Camera ownership

`useBoardCamera()` returns null until the viewport mounts, then exposes:

- `getCamera()` and `subscribeCamera(listener)` — immutable `{x, y, zoom}` snapshots.
- `setCamera(camera, animate = false)` — finite coordinates; zoom clamped to .15–3.
- `zoomAt(zoom, anchor?, animate = true)` — anchor in viewport-local CSS pixels;
  defaults to the viewport centre.
- `fitView(ids?)` — current visible objects, optionally filtered by IDs; legacy
  Fit margins (120 horizontal, 190 vertical) and maximum scale 1.1.
- `recenter(ids?, zoom?)` — brings the camera back to the center of visible objects
  (or specified IDs) at current zoom, or at an optional target zoom.
- `setTool("select" | "hand")` — persistent pointer mode for this instance.

Camera is presentation/session state. It does not emit document commits or consume
undo history. A host can subscribe and save camera separately, then restore with
setCamera. Commands are suspended during full view and its return animation.
Folder/Stack entry cameras still restore on closing. Camera movement changes only
the retained world transform; it never rebuilds items or their editors.

## Input

Space temporarily grabs the canvas, including when starting over a card. H selects
the hand tool, V returns to selection. Middle mouse and one-finger background pan
remain available. Two canvas touches transition to pinch, preserving the world
anchor under their moving midpoint. Cancelling a gesture releases every capture.
`0` fits the board; `+`/`-` zoom about the viewport centre. Ctrl/Command+A selects
current-context objects; editor text selection remains native. Input/textarea,
contenteditable and IME composition are excluded from canvas shortcuts.

Legacy `src/app.js` tracks pan velocity but **does not invoke release inertia**.
The default remains stop-at-release. Optional `<Board panInertia />` enables a
bounded exponential release (decay 7, maximum 220 CSS pixels), disabled under reduced
motion. New navigation, gestures, external state changes, blur and disposal stop it.
This optional glide is an extension, not a claim of legacy behavior parity.

## Menus and creation

`ObjectControls` supplies a pointer-positioned native-popover context menu. Clicking
an already selected object retains the selection; a closed stack selects the group.
The menu invokes the same store commands as the selection toolbar, including the
two folder deletion options. Escape, outside click, scroll, resize and blur dismiss
it; arrows/Home/End/Tab navigate available menu actions.

`doubleClickCreate="New document"` matches a host-supplied creation label. Empty
canvas double-click and empty-canvas menu creation use the clicked world position.
Nothing is created unless the host opts in. Full view and the hand tool suppress
blank double-click creation. Ctrl/Command+D groups selection; Shift+D with the same
modifier moves selected folder children out. The legacy shortcut is grouping,
not duplication. New documents open and focus their existing editor.

## Validation scope

The core camera test checks clamping, anchor invariance and Fit geometry. The single
browser smoke covers panning, tool switching, scoped selection/history, real CDP
multi-touch, context commands, retained node identity, and typing without shortcut
leakage. Physical-device touch feel remains a manual-device validation boundary.

Direct browser comparison used a 210×297 document at (60,90) and a 240×170
folder at (450,330), in equal 1280×600 viewports. Legacy Fit landed at
`{x:265,y:0,zoom:1}`; the React spring sampled `{x:264.993,y:0,zoom:1}` before
its final exact settlement. Screenshots are `navigation-modern-fit.png` and
`navigation-legacy-fit.png` under `output/playwright`. This verifies the camera
landing, not identical folder styling or typography. An isolated public-hook
consumer also verified optional inertia, interruption by setCamera, invalid-value
rejection, subscription notification and unmount cleanup.
