# Text presentation and folder collection comparison

Historical pre-change comparison. The subsequent implementation and remaining differences are recorded in [text-folder-implementation.md](text-folder-implementation.md).

2026-10-14. Investigation only: application implementation was not changed in this pass. Reused the existing native ARM64 evidence under the REA workflow; no new Hopper session or native UI mutation. See [native text call chain](native-text-presentation.md) and [folder call chain](native-folder-archive.md).

## Text opening

Native `CanvasNotesView` presentation constructs `CanvasNotesTransitionView` from the presenting canvas bounds and adds it to the canvas. This is an app-viewport overlay, with readable content inside, rather than a bounded modal or an OS fullscreen transition. The supplied `Spatial.mp4` at 4.2 seconds independently shows a white viewport, formatted headings and paragraphs, and a text caret. Extracted frame: `evidence/native-text-video-4.2.png`.

The browser routes text and imported `.md`/`.txt` items through `openItem → editItem → #editor.showModal()`. In an isolated Playwright context at 1440×960, the actual editor bounds were x375, y99, width690, height762. Screenshot: `evidence/web-text-current.png`. It uses a single-line title input and plain textarea, with a blurred canvas backdrop and explicit Done/save action. Therefore changing only its width would not reproduce the native text presentation or rich editing behavior.

Native return logic samples the original item frame and presentation layer. The web currently uses estimated 380/260ms easing for editor opening/closing. Exact notes-specific margins, typography, Markdown import mapping, save semantics and native text transition constants were not established in this pass.

## Folder collection

The native toolbar's internal `archiveButton` is visibly titled `Folder`; its action collects selected eligible items into a new folder. It is not evidence of a separate archive repository. Bundled help declares Command-D to create a folder and Command-Shift-D to eject all items. Native drop eligibility excludes folder objects and rejects a mixed selection containing an ineligible object.

Current browser differences:

- `trackDrop` explicitly excludes folders, and `endGesture` handles only stacking. Dropping a card onto a folder cannot collect it.
- `group()` creates a folder and reparents selected objects, but lacks the native eligibility guard, permitting nested folders.
- Toolbar `Group in folder` appears only for multiple selections; native visibility/enable rules need their own verification before matching this restriction.
- Existing folder unfold/refold and pull-out behavior are separate from the missing drop-in path; their earlier recovered motion evidence remains valid.
- Existing `moveOut(all=true)` supports the web Command-Shift-D action, but exact native eject placement and animation are not verified here.

Implementation implications: provide a viewport-sized text presentation with formatted editable content and a continuous return; separately add folder drop targeting, eligibility validation, and the native collection transition. Do not substitute the browser's 180ms Stack dwell for an unverified folder hover threshold.

## Validation boundary

The current dialog was measured through a fresh browser context, which was closed afterward. The user's IndexedDB data was untouched. Static native call chains, supplied-video observations, and browser runtime measurements are distinct evidence sources. No claim of complete pixel or timing parity is made.
