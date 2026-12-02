# Aboard icon

The approved icon is a minimal white enamel board with a lowercase `a` in shallow relief and a small dark marker tray at its lower edge. Keep the whiteboard as the main shape.

## Sources

- `public/assets/franklin.svg`: full-size native SVG master. The historical filename remains available for existing references.
- `public/assets/aboard-relief.svg`: transparent, standalone relief `a`. Used inside the board interface, at 28px, without the surrounding board or tray.
- `public/assets/aboard-small.svg`: 16–64px optical variant of the complete board icon, with slightly stronger letter contrast. Used by the SVG favicon.
- `public/assets/favicon.png`: 32px PNG fallback.
- `public/assets/apple-touch-icon.png`: 180px touch icon.
- `public/assets/franklin-board-icon.png`: 512px app/board icon.

The SVGs contain real vector paths and gradients, with native SVG shadows for the approved enamel relief. They contain no embedded raster images or font dependencies. The small bevel strokes and lighting effects are intentional; these are dimensional app icons, not flat cutting/embroidery artwork.

PNG exports are rendered by Chromium so the native SVG lighting is retained. Keep transparency outside the board. Do not run the whiteboard through an invert filter for dark themes: its white surface and dark tray stay the same.

Keep the board square, its continuous corners, the custom `a` geometry and the centered tray. Avoid adding a thick border, increasing the shadow dramatically, or replacing the letter with a stock-font `a`.
