# Supplied Spatial press-kit video observations

Sources supplied locally by the user:

- `/Users/songhaifan/Downloads/Press kit/Videos/Spatial.mp4`: 3372×2160, 60 fps, 5.300 s. SHA-256 `7c9cf4534435d3ed25a4f82145229d8aae87f1372b57e971bd8b2d5e412b5967`.
- `/Users/songhaifan/Downloads/Press kit/Videos/Visuals.mp4`: 2160×2160, 60 fps, 8.333333 s. SHA-256 `a8e9a77baaf721ed2885682e2cfcf45dcd63c1c41b0eb87c91846a54cb3036df`.

These clips are visual references. They do not identify the installed app build, preserve input event timestamps, or expose physical spring constants. Time ranges below are visually sampled ranges, not precise input-to-settle measurements.

## Folder unfold and refold: Spatial.mp4

- **00:00.500**: The lower-left folder is visibly labelled `3 Items / Archived notes / August 2025`; a front face and layered tabbed back are visible. Pointer is near its upper-right edge. An upward arrow affordance appears near the upper center of its face.
- **Approximately 00:00.550–00:00.850**: Three note cards emerge from the folder region and spread horizontally **above the folder**. Two tall notes are followed by one short note. Their lower edges align approximately. They grow from small previews to readable cards while translating outward. The folder remains present; opening is not a switch to a different blank canvas.
- **00:00.900–00:01.100**: The three notes remain open in a row; folder label and star remain visible underneath. Other canvas content becomes very faint, roughly a tenth of the original contrast. The folder and its opened children remain emphasized. The surrounding camera also shifts upward relative to the initial frame to accommodate the newly opened cards.
- **Approximately 00:01.200–00:01.450**: The same notes shrink/translate back toward the folder. Background items regain contrast during the return. The scene returns to its prior composition.
- No obvious repeated oscillation is visible at the contact-sheet sampling rate. A specific damping ratio or overshoot amplitude is **not established**.

Useful direct crops:

- `evidence/video-folders/folder-before.png` — video 00:00.500, crop at source x200,y200,w1500,h1400, scaled to900px wide.
- `evidence/video-folders/folder-open.png` — video 00:00.900, crop at source x200,y100,w1500,h1600, scaled to900px wide.

Full transition frames:

- `evidence/video-folders/folder-60fps/frame-001.png` through `frame-066.png`; sampled from 00:00.500 for1.1s, original60fps, scaled to1124×720.
- Frame `n` maps to source time `0.500 + (n−1)/60` seconds. These are video presentation times, not native input timestamps.

## Stack and note opening: Spatial.mp4

- **Approximately 00:02.200–00:02.500**: Three image Stack members spread horizontally. Their bottoms align. Other canvas content fades, and camera position adjusts to keep the spread visible.
- **Approximately 00:02.900–00:03.200**: The same image objects return to overlapping stack positions, with background contrast restored.
- **Approximately 00:03.700–00:04.000**: A note expands toward a large reading view. **Approximately 00:04.600–00:04.900** it returns to its canvas position.
- No dragged object detaches from a Stack in this clip. Therefore it does **not** establish Stack pull-out inertia or post-release velocity.

## Visuals.mp4

The clip shows four visual cards, changing animated-media frames, and selection outlines. It does not establish folder unfold/refold or Stack pull-out behavior. Do not mistake motion inside a video card for motion of the canvas object itself.

## Contact sheets

- `evidence/video-folders/spatial-sheet.jpg`: 4fps, left-to-right then top-to-bottom, starts0s.
- `evidence/video-folders/visuals-sheet.jpg`: 3fps, same order, starts0s.
- `evidence/video-folders/spatial-text-400ms-100ms.jpg`: starts0.4s, approximately100ms steps. Tail cells may repeat the last frame due to tile completion.
- `evidence/video-folders/spatial-images-2s-100ms.jpg`: starts2s, approximately100ms steps. Tail cells may repeat the last frame due to tile completion.

## Implication for the reconstruction

Folder open should preserve the folder and parent canvas, reveal children above its mouth, dim siblings, and reverse those objects into the folder on close. Replacing the whole world with a folder's separate canvas is visibly inconsistent with this reference. A camera-fit adjustment may accompany opening, but should preserve the fold origin's continuity. Native spring constants and Stack drag-out inertia still need separate native recording or parameter evidence.
