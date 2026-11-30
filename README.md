# Aboard

**Aboard** is a free, no-sign-in online whiteboard (`npm run dev`, then open the page): sticky notes, documents, folders and images on an infinite canvas, saved in your browser, with JSON backup and restore. The component library behind it is below; the original component showcase lives at `/#library`.

A reusable board component for React: draggable, resizable, snappable cards on an
infinite canvas, with Folder/Stack containers, rich text, image preview, camera
controls, spring motion and undo/redo.

- Package: [`packages/board`](packages/board/README.md) (`@franklin-board/react`)
- Playground: [`apps/playground`](apps/playground)
- Standalone components (no board): [ExpandableCard, CardStack, ImageStack, CardFolder](docs/react-library-standalone.md)
- Design notes: [`docs/`](docs/react-library-foundation.md)

## Develop

```sh
npm install
npm run dev        # build library + playground, serve http://127.0.0.1:4180
npm run typecheck  # library and playground TypeScript
npm test           # build, then run the core tests
```

`library-tests/browser-smoke.scenario.js` is the browser scenario (Playwright CLI);
see [validation notes](docs/react-library-validation.md).

## Layout

```
packages/board/   the library (core, motion, react, rich-text)
apps/playground/  demo app consuming the built public entry
library-tests/    core tests and browser smoke scenario
docs/             architecture and behaviour notes
scripts/          library build and playground server
```

## Legacy mock

The original vanilla-JS Spatial reconstruction (canvas app, reverse-engineering
research, parity tests) was removed from the tree. It is preserved in git:

```sh
git show archive/legacy-spatial-mock:README.md
git worktree add ../franklin-board-legacy archive/legacy-spatial-mock
```

Docs that say "legacy" refer to that archived mock.

---

<!-- series-footer:start -->

<p align="center">
<a href="https://github.com/SonghaiFan/her-os"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/her-os.svg" width="32" height="32" alt="her-os" title="her-os" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/leftopen"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/leftopen.svg" width="32" height="32" alt="LeftOpen" title="LeftOpen" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/token-flow"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/token-flow.svg" width="32" height="32" alt="Token Flow" title="Token Flow" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/aboard"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/aboard.svg" width="32" height="32" alt="Aboard" title="Aboard" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/roc-ui"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/roc.svg" width="32" height="32" alt="ROC" title="ROC" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/structured-text"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/structured-text.svg" width="32" height="32" alt="Structured Text" title="Structured Text · local package" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/tasty-text"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/tasty-text.svg" width="32" height="32" alt="Tasty Text" title="Tasty Text" /></a>
</p>

<p align="center"><a href="https://github.com/SonghaiFan/rea">REA</a> · <a href="https://github.com/SonghaiFan/franklin-comments">Franklin Comments</a> · <a href="https://github.com/SonghaiFan/obsidian-blog-publisher">Obsidian Blog Publisher</a></p>

<p align="center"><sub>Franklin series · Made by <a href="https://github.com/SonghaiFan">Songhai Fan</a></sub></p>

<!-- series-footer:end -->
