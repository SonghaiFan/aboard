# Folder pocket, hover fit and slide-in

Reference: user's Spatial screenshot (2026-10-15 12:37:19) and description:
contained cards expose their upper edges, each open/close cycle has slightly
different restrained angles, hovering above the folder shrinks a card, and
release slides it into the folder.

Closed folders now retain up to four actual child card nodes in the canvas.
Their bodies sit behind an opaque rounded front lid; a separate SVG backing sits
behind their top edges. The former generic decorative paper pseudo-elements are
removed. Previews use the original card colors and content, including Markdown
editors, and become the same full card nodes when unfolded.

Pocket rotations are ephemeral presentation offsets, not edits to stored object
rotation. Each closing cycle rerolls angles within +/-3.5 degrees plus small
horizontal/edge offsets. No random geometry is generated during ordinary render
or dragging; cached poses remain stable throughout a cycle. Hidden pocket cards
are not interactive, keyboard-focusable or exposed as full screen-reader cards.
Moving the folder moves its backing, front and pocket cards together.

Above-mouth acquisition adds a top hit strip to the existing native frame gate.
The original motion gate is used for acquisition; once acquired, the target
remains active until the pointer leaves its region. Hover scales each card's
inner surface to fit the folder. On release, its current painted scale transfers
to the outer spring-animated node before capture, avoiding a scale reset.

The gather phase lands above the opening, and the sink phase targets the exact
cached pocket pose. The final render therefore does not snap to another pose.
Recently archived items receive the newest paint order, preserving relative
Stack member order. Membership remains atomic and supports one-step undo.

The existing sink callback also had a missing `item` in its destructuring, which
caused a ReferenceError and left filing state stuck at `sink`. This is corrected,
and tests now require the entire sequence to finish without runtime errors.

Retained native parameters: unfold/refold springs, lid open/close (including the
100ms close delay), gather/sink mass distributions and progress velocity. Pocket
geometry, +/-3.5 degree jitter, hover's 180ms easing and the added top strip are
web adaptations to the supplied reference, not newly recovered native constants.

Validation: browser-folder-design, browser-folder-shell,
browser-folder-filing, browser-folder-pull, and browser-document-handoff.
The design scenario checks retained nodes, visible edges, front-shell occlusion,
continuous tracking during folder dragging, randomized cycles, hover fit,
complete gather/sink, exact final pocket transform and undo.
