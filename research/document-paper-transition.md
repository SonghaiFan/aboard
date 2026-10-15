# Document sheet and canvas transition

Reference: user-supplied Spatial screenshots from 2026-10-15, 11:26:16,
11:26:21 and 11:26:29. The intermediate document is a white rounded portrait
sheet over a whitened canvas. Fullscreen merges its white surface into a white
background; dismissal reveals the canvas and returns the sheet to its card.

The web implementation retains the actual title and rich-text nodes. A rounded
paper wrapper follows their scale, position and rotation, retaining the card's
aspect ratio rather than stretching into a landscape viewport rectangle. A
separate full-viewport white dialog backdrop fades with transition progress.
The paper fill remains white at every stage. The expanded paper now fits inside the viewport, centered on both axes,
using its original aspect ratio. Desktop portrait documents reach the viewport
height; narrow viewports constrain width as well. The scroll area is sized in
canonical document units before the shared surface is scaled.

Geometry uses the already recovered native spring profiles: stiffness 100,
opening mass .48 and closing mass .32, critical damping, initial velocity zero.
The white fill and rounded silhouette are screenshot evidence. The 16px corner
radius and mapping of backdrop opacity to the same spring progress are web
implementation choices, not newly recovered native constants. Markdown parsing
was not changed for this work.

Validation: browser-document-paper.scenario.js captures held real intermediate
animation frames in both directions, checks independent backdrop fading, white
rounded surfaces, and shared text identity after dismissal. Existing continuity
scenarios cover desktop, phone and rotated source cards; editor scenarios cover
resize, scroll, rapid dismissal, oversized cards and reduced motion.

## Preview handoff correction

The generic canvas item opacity transition was fading the restored card from
zero after the modal sheet had closed. Document source cards now bypass that
opacity transition throughout opening and closing. The override is released
after the restored preview has painted. Corner radius also interpolates from
the camera-scaled preview radius to the expanded radius and back.

`browser-document-handoff.scenario.js` checks centered viewport fitting, samples
the last sheet glyph bounds and three restored preview frames, and asserts full
opacity and less than 1px glyph displacement at the handoff. It also exercises
rapid reversal on desktop and phone.
