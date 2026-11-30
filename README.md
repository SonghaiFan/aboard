<h1 align="center">Aboard</h1>

<p align="center"><b>A free, no-sign-in online whiteboard and reusable React infinite-canvas board component.</b></p>

<p align="center">免费、免登录的在线白板，以及可复用的 React 无限画布白板组件。</p>

**Aboard** is a free, no-sign-in online whiteboard (`npm run dev`, then open the page): sticky notes, documents, folders and images on an infinite canvas, saved in your browser, with JSON backup and restore. The component library behind it is below; the original component showcase lives at `/#library`.

**Aboard** 是一款免费、无需登录的在线白板（运行 `npm run dev` 后打开页面即可使用）：在无限画布上放置便签、文档、文件夹与图片，数据保存在浏览器本地，并支持 JSON 备份与恢复。其底层组件库说明见下文，原始组件演示位于 `/#library`。

A reusable board component for React: draggable, resizable, snappable cards on an infinite canvas, with Folder/Stack containers, rich text, image preview, camera controls, spring motion and undo/redo.

底层是一个面向 React 的可复用画板组件：支持在无限画布上拖拽、缩放与对齐吸附卡片，内置文件夹/堆叠容器、富文本编辑、图片预览、视角控制、弹簧动效以及撤销/重做。

- Package: [`packages/board`](packages/board/README.md) (`@franklin-board/react`)<br>组件包：[`packages/board`](packages/board/README.md)（`@franklin-board/react`）
- Playground: [`apps/playground`](apps/playground)<br>演示环境：[`apps/playground`](apps/playground)
- Standalone components (no board): [ExpandableCard, CardStack, ImageStack, CardFolder](docs/react-library-standalone.md)<br>独立组件（无需画板）：[ExpandableCard、CardStack、ImageStack、CardFolder](docs/react-library-standalone.md)
- Design notes: [`docs/`](docs/react-library-foundation.md)<br>设计说明：[`docs/`](docs/react-library-foundation.md)

## Develop / 本地开发

```sh
npm install
npm run dev        # build library + playground, serve http://127.0.0.1:4180
npm run typecheck  # library and playground TypeScript
npm test           # build, then run the core tests
```

`library-tests/browser-smoke.scenario.js` is the browser scenario (Playwright CLI); see [validation notes](docs/react-library-validation.md).

`library-tests/browser-smoke.scenario.js` 是浏览器冒烟测试脚本（基于 Playwright CLI），详见[验证说明](docs/react-library-validation.md)。

## Layout / 目录结构

```
packages/board/   the library (core, motion, react, rich-text)
apps/playground/  demo app consuming the built public entry
library-tests/    core tests and browser smoke scenario
docs/             architecture and behaviour notes
scripts/          library build and playground server
```

## Acknowledgments / 致谢

Aboard takes inspiration from Spatial.

Aboard 的灵感源自 Spatial。

---

<!-- series-footer:start -->

<p align="center">
<a href="https://github.com/SonghaiFan/her-os"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/her-os.svg" width="32" height="32" alt="her-os" title="her-os" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/leftopen"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/leftopen.svg" width="32" height="32" alt="LeftOpen" title="LeftOpen" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/token-flow"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/token-flow.svg" width="32" height="32" alt="Token Flow" title="Token Flow" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/aboard"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/aboard.svg" width="32" height="32" alt="Aboard" title="Aboard" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/roc-ui"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/roc.svg" width="32" height="32" alt="ROC" title="ROC" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/structured-text"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/structured-text.svg" width="32" height="32" alt="Structured Text" title="Structured Text" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/tasty-text"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/tasty-text.svg" width="32" height="32" alt="Tasty Text" title="Tasty Text" /></a>
</p>

<p align="center"><sub>Franklin series · Made by <a href="https://github.com/SonghaiFan">Songhai Fan</a></sub></p>

<!-- series-footer:end -->
