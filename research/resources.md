# Spatial packaged resource evidence

Scope: read-only static inspection of `/Applications/Spatial.app/Contents/Resources` on 2026-10-14. No app execution or user databases. Evidence labels below are local report labels, not REA engine Evidence IDs.

## R1 — Core Data schema

Source: `/Applications/Spatial.app/Contents/Resources/DataModel.momd/DataModel 5.mom`; SHA-256 `76b07a74df94989271b33296a1f4bb07d0bc0204c3b1644759cbede29c907e0f`. Parsed with Python plistlib as NSKeyedArchiver, resolving UID references without instantiating Objective-C classes. `DataModel.momd/VersionInfo.plist` selects `DataModel 5`; five model revisions ship.

Attribute type numeric codes are preserved verbatim. Familiar names below are interpretation of Core Data type codes; raw codes allow independent verification. Properties listed are declared properties, with inheritance recorded separately.

### Canvas

Archive object #138; class `SCDCanvas`; abstract `False`; parent entity `None`.

| Property | Declaration |
|---|---|
| `items` (object #139) | relationship → CanvasItem; min=0, max=0 (0 means to-many); deleteRule=2; inverse=parentCanvas |
| `lastSeen` (object #184) | Date (code 900); optional=True; default=None |
| `yOffset` (object #185) | Float (code 600); optional=True; default=None |
| `xOffset` (object #186) | Float (code 600); optional=True; default=None |
| `title` (object #187) | String (code 700); optional=False; default='' |
| `date` (object #188) | Date (code 900); optional=True; default=None |
| `magnification` (object #189) | Float (code 600); optional=True; default=None |
| `identifier` (object #190) | UUID (code 1100); optional=True; default=None |
| `icon` (object #191) | String (code 700); optional=True; default=None |
| `index` (object #192) | Int16 (code 100); optional=False; default=0 |

### CanvasFolderItem

Archive object #105; class `SCDCanvasFolderItem`; abstract `False`; parent entity `CanvasItem`.

| Property | Declaration |
|---|---|
| `xOffset` (object #114) | Float (code 600); optional=True; default=None |
| `title` (object #115) | String (code 700); optional=False; default='Untitled' |
| `icon` (object #117) | String (code 700); optional=True; default=None |
| `yOffset` (object #118) | Float (code 600); optional=True; default=None |
| `magnification` (object #119) | Float (code 600); optional=True; default=None |
| `items` (object #120) | relationship → CanvasItem; min=0, max=0 (0 means to-many); deleteRule=2; inverse=parentFolder |

### CanvasImageItem

Archive object #68; class `SCDCanvasImageItem`; abstract `False`; parent entity `CanvasItem`.

| Property | Declaration |
|---|---|
| `imageData` (object #72) | relationship → ImageData; min=0, max=1 (0 means to-many); deleteRule=2; inverse=image |
| `noteBlock` (object #75) | relationship → NotesBlock; min=0, max=1 (0 means to-many); deleteRule=2; inverse=image |
| `originalFilePath` (object #77) | String (code 700); optional=True; default=None |
| `filename` (object #78) | String (code 700); optional=True; default=None |
| `luminance` (object #79) | Float (code 600); optional=False; default=0.0 |

### CanvasItem

Archive object #15; class `SCDCanvasItem`; abstract `True`; parent entity `None`.

| Property | Declaration |
|---|---|
| `parentCanvas` (object #137) | relationship → Canvas; min=0, max=1 (0 means to-many); deleteRule=1; inverse=items |
| `rotation` (object #140) | Float (code 600); optional=False; default=0.0 |
| `parentFolder` (object #121) | relationship → CanvasFolderItem; min=0, max=1 (0 means to-many); deleteRule=1; inverse=items |
| `xPosition` (object #141) | Float (code 600); optional=False; default=0.0 |
| `width` (object #142) | Float (code 600); optional=False; default=0.0 |
| `parentStack` (object #143) | UUID (code 1100); optional=True; default=None |
| `color` (object #145) | String (code 700); optional=False; default='Neutral' |
| `identifier` (object #147) | UUID (code 1100); optional=True; default=None |
| `radiusKind` (object #148) | Int16 (code 100); optional=False; default=0 |
| `date` (object #149) | Date (code 900); optional=True; default=None |
| `height` (object #150) | Float (code 600); optional=False; default=0.0 |
| `zIndex` (object #151) | Int64 (code 300); optional=True; default=0 |
| `kind` (object #152) | Int16 (code 100); optional=False; default=0 |
| `yPosition` (object #153) | Float (code 600); optional=False; default=0.0 |

### CanvasNotesItem

Archive object #50; class `SCDCanvasNotesItem`; abstract `False`; parent entity `CanvasItem`.

| Property | Declaration |
|---|---|
| `typeSettingPack` (object #56) | String (code 700); optional=False; default='Default' |
| `noteBlocks` (object #58) | relationship → NotesBlock; min=0, max=0 (0 means to-many); deleteRule=2; inverse=notes |

### CanvasStickyItem

Archive object #61; class `SCDCanvasStickyItem`; abstract `False`; parent entity `CanvasItem`.

| Property | Declaration |
|---|---|
| `string` (object #66) | String (code 700); optional=False; default='' |

### CanvasVideoItem

Archive object #18; class `SCDCanvasVideoItem`; abstract `False`; parent entity `CanvasItem`.

| Property | Declaration |
|---|---|
| `imageData` (object #29) | relationship → ImageData; min=0, max=1 (0 means to-many); deleteRule=2; inverse=video |
| `noteBlock` (object #34) | relationship → NotesBlock; min=0, max=1 (0 means to-many); deleteRule=2; inverse=video |
| `originalFilePath` (object #37) | String (code 700); optional=True; default=None |
| `filename` (object #40) | String (code 700); optional=True; default=None |
| `luminance` (object #41) | Float (code 600); optional=True; default=0.0 |
| `videoData` (object #44) | relationship → VideoData; min=0, max=1 (0 means to-many); deleteRule=2; inverse=video |

### CanvasWebClipItem

Archive object #80; class `SCDCanvasWebClipItem`; abstract `False`; parent entity `CanvasItem`.

| Property | Declaration |
|---|---|
| `url` (object #90) | URI (code 1200); optional=True; default=None |
| `refreshDate` (object #92) | Date (code 900); optional=True; default=None |
| `yOffset` (object #94) | Float (code 600); optional=True; default=0.0 |
| `luminance` (object #95) | Float (code 600); optional=True; default=0.0 |
| `pageTitle` (object #96) | String (code 700); optional=True; default=None |
| `noteBlock` (object #97) | relationship → NotesBlock; min=0, max=1 (0 means to-many); deleteRule=2; inverse=webClip |
| `pageText` (object #100) | String (code 700); optional=True; default=None |
| `imageData` (object #101) | relationship → ImageData; min=0, max=1 (0 means to-many); deleteRule=2; inverse=webClip |
| `schedule` (object #103) | Int16 (code 100); optional=True; default=0 |

### ImageData

Archive object #30; class `SCDImageData`; abstract `False`; parent entity `None`.

| Property | Declaration |
|---|---|
| `data` (object #168) | Binary (code 1000); optional=True; default=None |
| `webClip` (object #102) | relationship → CanvasWebClipItem; min=0, max=1 (0 means to-many); deleteRule=1; inverse=imageData |
| `image` (object #73) | relationship → CanvasImageItem; min=0, max=1 (0 means to-many); deleteRule=1; inverse=imageData |
| `video` (object #31) | relationship → CanvasVideoItem; min=0, max=1 (0 means to-many); deleteRule=1; inverse=imageData |
| `format` (object #170) | String (code 700); optional=True; default=None |

### NoteImageData

Archive object #154; class `SCDNoteImageData`; abstract `False`; parent entity `None`.

| Property | Declaration |
|---|---|
| `format` (object #160) | String (code 700); optional=True; default=None |
| `data` (object #161) | Binary (code 1000); optional=True; default=None |
| `identifier` (object #163) | UUID (code 1100); optional=True; default=None |
| `date` (object #164) | Date (code 900); optional=True; default=None |

### NotesBlock

Archive object #35; class `SCDNotesBlock`; abstract `False`; parent entity `None`.

| Property | Declaration |
|---|---|
| `string` (object #175) | String (code 700); optional=False; default='' |
| `typeSettingPack` (object #176) | String (code 700); optional=False; default='Default' |
| `notes` (object #59) | relationship → CanvasNotesItem; min=0, max=1 (0 means to-many); deleteRule=1; inverse=noteBlocks |
| `image` (object #76) | relationship → CanvasImageItem; min=0, max=1 (0 means to-many); deleteRule=1; inverse=noteBlock |
| `identifier` (object #177) | UUID (code 1100); optional=True; default=None |
| `date` (object #178) | Date (code 900); optional=True; default=None |
| `video` (object #36) | relationship → CanvasVideoItem; min=0, max=1 (0 means to-many); deleteRule=1; inverse=noteBlock |
| `webClip` (object #98) | relationship → CanvasWebClipItem; min=0, max=1 (0 means to-many); deleteRule=1; inverse=noteBlock |

### VideoData

Archive object #45; class `SCDVideoData`; abstract `False`; parent entity `None`.

| Property | Declaration |
|---|---|
| `video` (object #46) | relationship → CanvasVideoItem; min=0, max=1 (0 means to-many); deleteRule=1; inverse=videoData |
| `data` (object #196) | Binary (code 1000); optional=True; default=None |
| `format` (object #197) | String (code 700); optional=True; default=None |

Delete rule codes: 1 = nullify, 2 = cascade. These are schema declarations; application validation, migration policy, save timing and actual store configuration remain unknown.

## R2 — Storyboard and nib resources

`Base.lproj/Main.storyboardc/Info.plist`, parsed with plistlib, declares entry `NSWindowController-B8D-0N-5wS` and main menu `MainMenu`. Nibs are NIBArchive format, not plistlib-readable; the following are bounded string observations, not fully decoded layout or live UI evidence.

- `Base.lproj/Main.storyboardc/MainMenu.nib` SHA-256 `a43a9dd36f96c7445489217712b8949fcd184ee1996dd1d9e40d3f1f1798178f`: `{18, 16}`, `{18, 4}`, `{32, 32}`, `_TtC8Untitled11AppDelegate`
- `Base.lproj/Main.storyboardc/NSWindowController-B8D-0N-5wS.nib` SHA-256 `2bc724593998d7ca5f6be2b77af7901d5abab763dc2fbb8ac523da26fdf90aef`: `{{196, 240}, {480, 270}}`, `_TtC8Untitled6Window`, `{480, 270}`, `{{0, 0}, {1680, 1027}}`, `{10000000000000, 10000000000000}`, `{0, 0}`, `_TtC8Untitled14MainController`
- `Base.lproj/Main.storyboardc/XfG-lQ-9wD-view-m2S-Jp-Qdl.nib` SHA-256 `1394f275e5b29e87bb8a45137ddd87f3bc0512ee257880cf194c33aa000ce34a`: `{480, 270}`
- `BookmarksCell.nib` SHA-256 `461c1c86ebe43cd7f71eb1b1735de674966454a255aa12bc5eb6ffb408796a06`: `_TtC8Untitled13BookmarksCell`, `{480, 272}`
- `SearchCell.nib` SHA-256 `2379867b002b91e08e4c796674fb56f1b104bfcd97443afd33727aee2e2e8a26`: `_TtC8Untitled10SearchCell`, `{480, 272}`

MainMenu.nib contains labels for About Spatial, Preferences, File, Edit, View, Window, Help, Undo/Redo, Copy/Paste/Delete/Select All, Zoom In/Out, Enter Full Screen and Show Window. Action selector strings include `newDocument:`, `displayPreferences:`, `zoomIn:`, `zoomOut:`, `showMainWindow:`. These strings do not prove availability or enabled state at runtime.

Inference: the nibs primarily provide a small native AppKit shell; complete canvas layout, toolbars and behavior likely require code analysis and runtime observation. The archived 480×270/480×272 dimensions are design-time literals, not measured current window sizes.

## R3 — Asset catalog metadata

`Assets.car` SHA-256 `2ff6d91ba8b705fb0c89ec256403e7cbbaf604cf1bc207f7c5a9fb8fd5568e3f`. `/usr/bin/assetutil --info` returned 701 records and 238 distinct nonempty names; record categories: `{'header': 1, 'Icon Image': 10, 'Image': 455, 'MultiSized Image': 1, 'PackedImage': 23, 'Vector': 211}`. No image payloads were copied.

Named evidence includes canvas item icons (`Image`, `Video`, `Webclip`, `Notes`, `Sticky`, `Folder`, `Stack`, `Unstack`), styling (`Corners-sharp`, `Corners-soft`, `ColorMode-auto/dark/light`), pointer and hand cursors, checked/unchecked checkbox appearance variants, and provider-named assets (`OpenAI`, `Claude`, `Claude-code`, `Codex`). Asset names alone do not prove integrations or functionality.

Complete distinct name inventory:

```text
AppIcon
Arrow-down
Arrow-down-line
Arrow-left
Arrow-left-down
Arrow-left-up
Arrow-right
Arrow-right-down
Arrow-right-up
Arrow-thick-down
Arrow-thick-left
Arrow-thick-left-down
Arrow-thick-left-up
Arrow-thick-right
Arrow-thick-right-down
Arrow-thick-right-up
Arrow-thick-up
Arrow-up
Arrow-up-line
ArrowCursor
Backspace
Bold
Book
Book-outline
Bookmark
Bookmark-outline
Boom
Boom-outline
Brains
Brains-outline
Bullet
Calendar
Calendar-outline
Camera
Camera-outline
Cancel
Checkbox
Checkbox-filled
Checkmark-large
Checkmark-regular
Chevron-down
Chevron-down-small
Chevron-left
Chevron-left-small
Chevron-right
Chevron-right-small
Chevron-up
Chevron-up-small
Claude
Claude-code
Clipboard
Clipboard-outline
ClosedHandCursor
Cloud
Cloud-issue
Code
Code-block
Code-outline
Codex
Cog
ColorMode-auto
ColorMode-dark
ColorMode-light
Command
Control
Copy
Corners-sharp
Corners-soft
Crop
CrosshairCursor
Dash
Data
Data-outline
DebugImage-brunstad
DebugImage-pernie-paints
DebugImage-photo
DebugImage-poster-1
DebugImage-poster-2
DebugImage-poster-3
DebugImage-quote
DebugImage-sunflower-dark
DebugVideo-clip
DebugVideo-gif-3
DebugVideo-glyph-loop
DebugVideo-sdl
DebugVideo-sunflower
DebugWebClip-koII
DebugWebClip-sdl
Desktop
Diamond
Diamond-outline
Download
Drop
Edge-center
Eject
Ellipse
Eraser
Escape
External
Fire
Fire-outline
Folder
Folder-classic
Folder-classic-outline
Grid
Heart
Heart-outline
Home
Home-outline
Image
Image-outline
Inbox
Inbox-outline
Instagram
Italic
Lab
Lab-outline
Link
List
Lock
Lock-detailed
Lock-detailed-outline
Lower-half
MagnifyCursor
Mail
Mail-outline
Marker
Maximize
Mind
Mind-outline
Minimize
Notes
Number
OpenAI
OpenHandCursor
Option
Panel
Paywall-pro-symbol
Pdf
Pen
Pinterest
Plus
Pointer
Pulse
Pulse-outline
Refresh
Return
Search
Shift
Slash
Sliders
Space
Space-outline
Spacebar
Sparkle
Sparkle-outline
Spatial
Stack
Star
Star-outline
StatusBarIcon
Sticky
Strikethrough
Sun
Sun-outline
Tag
Task
Terminal
Transfer
Trash
Twitter
Unboxing-lid-symbol
Unboxing-symbol
Underline
Unstack
Upper-half
Video
Wand
Wand-outline
Webclip
Webclip-failed
Window-floating
Window-top
X
ZZZZPackedAsset-1.0.0-gamut0
ZZZZPackedAsset-1.0.1-gamut0
ZZZZPackedAsset-2.0.0-gamut0
ZZZZPackedAsset-2.0.1-gamut0
attachment-arrow-right-dark
attachment-arrow-right-light
bullet-medium-point-alpha-dark
bullet-medium-point-alpha-light
bullet-medium-point-dark
bullet-medium-point-light
bullet-small-point-alpha-dark
bullet-small-point-alpha-light
bullet-small-point-dark
bullet-small-point-light
checkbox-medium-alpha-dark-checked
checkbox-medium-alpha-dark-unchecked
checkbox-medium-alpha-light-checked
checkbox-medium-alpha-light-unchecked
checkbox-medium-dark-primary-checked
checkbox-medium-dark-primary-unchecked
checkbox-medium-dark-quaternary-checked
checkbox-medium-dark-quaternary-unchecked
checkbox-medium-dark-secondary-checked
checkbox-medium-dark-secondary-unchecked
checkbox-medium-dark-tertiary-checked
checkbox-medium-dark-tertiary-unchecked
checkbox-medium-light-primary-checked
checkbox-medium-light-primary-unchecked
checkbox-medium-light-quaternary-checked
checkbox-medium-light-quaternary-unchecked
checkbox-medium-light-secondary-checked
checkbox-medium-light-secondary-unchecked
checkbox-medium-light-tertiary-checked
checkbox-medium-light-tertiary-unchecked
checkbox-small-alpha-dark-checked
checkbox-small-alpha-dark-unchecked
checkbox-small-alpha-light-checked
checkbox-small-alpha-light-unchecked
checkbox-small-dark-primary-checked
checkbox-small-dark-primary-unchecked
checkbox-small-dark-quaternary-checked
checkbox-small-dark-quaternary-unchecked
checkbox-small-dark-secondary-checked
checkbox-small-dark-secondary-unchecked
checkbox-small-dark-tertiary-checked
checkbox-small-dark-tertiary-unchecked
checkbox-small-light-primary-checked
checkbox-small-light-primary-unchecked
checkbox-small-light-quaternary-checked
checkbox-small-light-quaternary-unchecked
checkbox-small-light-secondary-checked
checkbox-small-light-secondary-unchecked
checkbox-small-light-tertiary-checked
checkbox-small-light-tertiary-unchecked
```

## R4 — Other packaged metadata

Fonts present: `Unica77LL.otf`, `Volkhov-Regular.ttf`, `Volkhov-Bold.ttf`. Presence does not establish which screens use them or their typography values. `CodeEditLanguages_CodeEditLanguages.bundle` includes tree-sitter query resources. `Mixpanel_Mixpanel.bundle` and `SnapKit_SnapKit.bundle` are present. Dependencies and operational behavior require binary corroboration.

## Reconstruction implications and open questions

Observed schema supports six CanvasItem subclasses: folders, images, videos, notes, stickies and web clips. CanvasItem declares position, dimensions, rotation, z-index, kind, color, radius kind and parent relationships. Canvas and folder entities declare viewport offsets and magnification. This provides a concrete storage and geometry starting point for a learning implementation.

Unknown: item-kind enum mapping, color/radius encoding, parentStack semantics, note block text serialization, precise rendering, drag/resize/selection behavior, keyboard mappings, undo coalescing, cloud sync, asset licensing, network integrations, and exact visual parity. These cannot be established from resources alone.

## R5 — Model version metadata deltas

Based solely on `VersionInfo.plist` entity version hashes. A changed hash indicates schema identity changed; it does not recover migration logic.
- `DataModel` → `DataModel 2`: added []; changed hashes ['Canvas'].
- `DataModel 2` → `DataModel 3`: added []; changed hashes ['Canvas', 'CanvasFolderItem', 'CanvasImageItem', 'CanvasItem', 'CanvasNotesItem', 'CanvasStickyItem', 'CanvasVideoItem', 'CanvasWebClipItem', 'NotesBlock'].
- `DataModel 3` → `DataModel 4`: added []; changed hashes ['CanvasWebClipItem'].
- `DataModel 4` → `DataModel 5`: added ['NoteImageData']; changed hashes [].

## R6 — Local learning asset exports

19 named Assets.car renditions were exported as PNG into `public/assets` with a standalone Swift AppKit script using `Bundle(path:).image(forResource:)`, `NSImage.tiffRepresentation` and `NSBitmapImageRep.representation(using: .png)`. The Spatial executable was not launched and its bundle was not modified. `Unica77LL.otf` was copied byte-for-byte. `research/local-learning-assets.json` records source asset names and output digests. These copies are for this local learning reconstruction; no redistribution license has been established. Asset export sizes are pixel dimensions of the decoded selected rendition, not application display sizes. The first Swift attempt could not write its default module cache; retry used `/private/tmp/spatial-swift-module-cache` and succeeded.
