# Inline editing, Toolbar geometry and continuous Notes — 2026-10-15

Spatial1.0.22(71), source SHA256 `8f3fac07b2d23a9357843a9bcb2ba365217708f91c9706dd7b9d482cd9250887`. This pass uses shipped ARM64 instructions and real REA/Hopper function dossiers. It does not claim native runtime execution or original-source recovery.

## Evidence and recovery

The MCP connection timed out at300seconds while Hopper was blocked by its Demo sheet. The already authorized Try the Demo mode was selected normally. The original task-owned bootstrap was relaunched with the original FAT/aarch64/Mach-O loader configuration. `scripts/rea-notes-recovery.py` used that authenticated REA bridge, verified the source SHA, and retained twelve full function responses under `evidence/rea-notes-detail-0x*.json`. No authentication value was exported. These are raw REA/Hopper recovery dossiers with explicit source identity, not canonical Evidence IDs. The earlier canonical bundle/snapshot remains available. REA binary_session subsequently confirmed open:false.

Dossiers include show1dfe88, visible frame1df754, hide1e6f98, Toolbar initializer33d7f8, editing processor4b0d74, scheduled processing4b1c90, attribute conversion4d01c0, style processing4e2858, delimiter-state predicate4dbc38, marker initializer4e1a6c, marker collection4e1cdc, and word boundary4d3870.

## Confirmed Toolbar dimensions and motion

- Initializer33d7f8 sets inset32 (bits4040000000000000), spacing0, shadowRadius28 and padding10 on all four sides; buttonDamping32.
- Visible frame1df754 centers horizontally in its delegate's bounds and uses inset32 from its bottom. Height is top+bottom padding+38 =58. The flipped branch subtracts the whole height and inset; native Y-up coordinates map to CSS bottom32.
- All eight Notes button accessors34c9f0/34c088/34d364/34dcd0/34e644/34efc0/34f934/3502a8 supply52 (404a000000000000) to their button construction. Aggregate width1df630 sums button width, spacing and left/right padding: eight buttons give436.
- Native shown and hidden frames differ by height+2*inset=122. Shown motion1dfe88 sets stiffness100, damping24, mass1 and velocity0 (e04bc–0508 and e0864–08a8). Native allowsOverdamping:false gives effective critical damping20. Hide1e6f98 sets100/16/1 with velocity0 (e75f8–e7630). These are separate show/hide profiles, not a duration guess.
- Browser Toolbar uses the recovered desktop geometry and sampled springs. The viewport cap/horizontal overflow on phones, opacity clamping, DOM selection/disabled controls and spring completion thresholds are adaptations. Native per-button motion and exact shadow rendering are not all reconstructed.

## Confirmed inline families and processing

MarkdownParser metadata names activeBold(c30), activeItalic(cb8), activeHighlight(d40), activeUnderline(dc8), activeStrikethrough(e50), activeHeading, activeLink and activeBlockQuote state. The native marker initializers4e1a6c–4e1bf4 define equals/count2, star/count1 and2, underscore/count1 and2, tilde/count1 and2, and backtick/count1 and a fence variant. The marker collection4e1cdc and state predicate4dbc38 reference these definitions and active formatting state. Link-state handling has explicit createLink logs in4dd394/4dd72c/4dd908/4ddbbc. Escape positions and word-boundary helpers are actual state, not a textarea preview toggle.

Styler constructor4baa14 initializes scheduling delay field+40 to0 at4baaf0.4b1c90 cancels the previous work item and schedules on the main queue using that field (4b1ec4). This supports processing at the next main-queue opportunity; it is not a recovered150ms or1second formatting delay. Saving remains separately debounced1000ms.

Browser applies completed inline spans while retaining the editable surface: bold, italic (star/underscore), underline (single tilde), strike(double tilde), highlight(double equals), code, safe explicit links and nested emphasis. Conservative boundary checks defer incomplete nesting, keep intraword underscores literal, and skip composition and code. Browser insertion is one conversion undo operation; typing attributes are restored after completion. Highlight and code use owned styled spans so Chrome can stop their typing attributes; serialization retains their Markdown/controlled formatting representation. The complete native Unicode/punctuation flanking algorithm, every overlapping delimiter interpretation and native undo coalescing remain unproven. This is a bounded reconstruction, not a complete CommonMark equivalence claim.

## Actual text continuity in the browser

Previously makeItem rendered a plain `.item-body`, while opening reparsed a second `#rich-editor`, cross-fading a cloned card. Animating dialog width also changed text layout every frame.

Each Note now owns one `document-content`, title textarea and rich editor. Those exact nodes move between the card surface and the dialog. Opening does not reload or clone them; saving/closing does not rebuild them. Preview uses the same formatted content at a uniform scale. The content column width is fixed for the current viewport while the native100/.48 opening or100/.32 closing profile animates its position, rotation and scale. The outer presentation clips the same content during travel. Closing unwinds scroll to0 and restores the same nodes.

Native inspection previously proved separate presentation classes; this pass does not claim Spatial internally uses one NSView. Retaining one browser DOM surface is our way of reproducing the user's observed visual continuity. CSS column width, viewport adaptation, scroll unwinding and transform decomposition are browser choices, with recovered motion parameters reused.
