# Selection, multi-drag and card size slice

Implemented in `/private/tmp/franklin-board-react-library` on the existing
`codex/react-library-foundation` branch. Legacy baseline: `d10e490`.

## Behavior

- Empty-canvas drag uses rectangle intersection, including rotated/scaled visual
  bounds. Direction is unrestricted; Shift appends. Hidden folder contents are
  excluded; closed stacks select all original members. Clicking the backdrop of
  an open container still closes that focus level, matching the legacy rule.
- Selected cards share a world-space drag offset. The whole group's visual bounds
  snap to neighbouring edges/centres within five screen pixels; Alt bypasses.
  Single-card snapping retains the foundation's eight-pixel/grid policy.
- Card edge/corner grips project pointer deltas into the card's local axes and
  preserve the opposite anchor. Shift-corner locking and the 90×70 / 4000×4000
  size limits use the legacy resize formula. Numeric tests compare all eight
  directions, aspect modes, clamp extremes and rotated inputs to `src/model.js`.
- Visible selected cards resize with the same local delta. A collapsed stack is
  opened before resizing originals; folder shells keep their existing size.
- Keyboard focus reveals grips. Arrow keys size the focused grip; Shift increases
  the step. Arrow keys on the canvas/card nudge the complete selected group.
- Escape, pointer cancellation, blur, hidden documents and disposal release active
  input. A cancelled marquee restores prior selection; cancelled movement/resize
  restores saved geometry without a history entry.

## Architecture and custom content

`selectMany` updates session state only. `moveMany` and `resizeMany` validate and
commit once, preserving data and membership; undo/redo stores the whole transaction.
The controller owns preview geometry, camera conversion and hit testing. Presentation
paints width/height and transform on the original shells, then reconciles them with
committed geometry. No preview persistence is needed.

All cards stay in the same keyed React list, with the same content component and
parent. Grips sit beside the original content; they do not wrap or replace it.
Browser scenarios retain references to shells, first content children and parents,
and exercise a React counter across drag, resize, history and container round trips.

`defineItemType({ component, resizable: false })` disables grips for fixed content.
`lockAspectRatio: true` keeps media proportions. The host owns content overflow;
resizing changes layout dimensions, not text scale. Group bounding-box scaling,
rotation editing, auto-pan at viewport edges and multitouch are not implemented.

## Validation

- `npm run typecheck:library`
- `npm run test:library` (28 core tests)
- `npm test` (29 legacy tests)
- `npm run build`
- One optional `browser-smoke.scenario.js` checks framework input and identity;
  detailed geometry stays in core tests. See `react-library-validation.md`.

Browser geometry is verified in visible Chromium with a scrolled embedded board,
zoom, reduced motion and 390px viewport. This is not physical-phone or Safari QA.
