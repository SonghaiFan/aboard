# Stacks press-kit video: observed motion

Source supplied by user: `/Users/songhaifan/Downloads/Press kit/Videos/Stacks.mp4`. SHA-256 `4073f9e3af250dafa3359ee16bc2d625c81dd6b68746a725ec761642b4da7eaf`. ffprobe reports 2160 × 2160, 60 fps, 5.900 seconds. Inspected 2026-10-14 using ffmpeg frame extraction and image viewing; no native or browser interaction. This is a supplied promotional recording, not an instrumented capture of the installed version. Input event timestamps and video playback-speed changes are unknown.

## Evidence files

- `evidence/video-stacks/contact.png`: full clip sampled at 5 fps, row-major order, nominal 0.0, 0.2, … seconds.
- `evidence/video-stacks/open-30fps.png`: 30 fps contact sheet starting 2.8 seconds, row-major.
- `evidence/video-stacks/close-30fps.png`: 30 fps contact sheet starting 4.05 seconds.
- `evidence/video-stacks/key-01.png` through `key-10.png`: exact source-frame selections; `keyframes.json` maps files to frame numbers and time. Half-resolution images.
- `evidence/video-stacks/cyan-bounds.json`: all-frame coarse color-mask bounds at 360 × 360. RGB filter r < 70, g > 120, b > 180, requiring >1500 matching pixels. This includes small blue detail in other images, so **the right edge is not a reliable wide-card position**. The left edge is manually consistent with the dominant wide card in contact sheets.

## Timeline (recording seconds, approximate visual boundaries)

| Range | Visible behavior |
|---|---|
| 0.0–0.55 | Five separate items, arranged as three top and two bottom items. |
| About 0.55–1.4 | Pointer drags a rectangular lasso across the group. Selected surfaces show a washed/outlined treatment. |
| About 1.75–2.05 | Items converge into an overlapping pile. Individual sizes remain visibly different. Source order is represented through overlapping cards, without a crossfade into a generic stack icon. |
| 2.05–3.0 | Compact pile remains. Pointer approaches the pile. The wide item changes orange/green/blue because its **content is animated**, so color changes must not be mistaken for selection styling. |
| About 3.0–3.3 | Five members spread out into a compact, unequal-size layout. Wide card travels left, large square card travels upward, small notes travel right. |
| 3.3–4.23 | Open arrangement is stable. |
| About 4.24–4.62 | Members converge back to the same compact pile. Movement eases into the destination. |
| About 5.15–5.5 | Members return to the original loose arrangement seen at the start. This is visually distinct from the open-Stack arrangement; interpreting this as unstack is plausible, but the shortcut/menu event is not visible. |

## Layout and continuity

Settled open frame 210 (3.500 seconds, `key-06.png`) shows a wide card lower-left, square collage lower-middle, square artwork above that collage, and two narrow notes on the right. Members retain their own aspect ratios and sizes. At the half-resolution 1080 image, the visible horizontal gaps are roughly 27 pixels; this is image-space measurement, not a recovered app-world constant. The result is compact irregular packing, not a uniform equal-cell grid. All cards are upright in this clip; conspicuous rotating fans are not supported by this sample.

The final loose layout matches the opening loose layout, while temporary scatter uses a different arrangement. Preserve original geometry separately from temporary scatter geometry in a reconstruction.

## Timing and overshoot limits

The dominant cyan card's left edge at 360-pixel sampling is x86 at 3.0833s, x54 at 3.1167s, x36 at 3.1500s, x28 at 3.1833s, and x26 by 3.2167s; it stays x26 for the settled open interval. Closing starts leaving x26 around 4.25s, passes x70 at 4.35s, x120 at 4.45s and reaches x134 by 4.55s. These bounds support a quick opening with a decelerating tail and a roughly 0.3–0.4s return in the recording. They do **not** identify a physical spring's stiffness, damping or mass, or input-to-motion latency.

No large positional overshoot is visible in this card's measured left-edge trace. Subpixel overshoot, a different axis or another card's slight transient motion cannot be excluded. Do not claim that the clip proves a prominent bouncing spring. A gentle, strongly damped response is a closer visual hypothesis than a dramatic wobble.

## Pull-out evidence is absent

There is no member dragged out of an open Stack in this 5.9-second clip. It does not establish resistance distance, delayed detachment, release inertia, velocity transfer, snap-back distance or behavior under reversal. Static `CanvasMovePullOutInertia` names remain architecture evidence only. Native controlled observation or another supplied recording is required for those claims.
