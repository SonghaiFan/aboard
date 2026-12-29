<h1 align="center">Aboard</h1>

<p align="center"><b>Local-first React infinite-canvas whiteboard app and reusable <code>@franklin-board/react</code> library.</b></p>

<p align="center">本地优先的 React 无限画布白板应用，以及可复用的 <code>@franklin-board/react</code> 组件库。</p>

<p align="center"><a href="packages/board/README.md">Package Docs / 组件包文档</a> · <a href="docs/react-library-foundation.md">Architecture Docs / 设计文档</a> · <a href="https://github.com/SonghaiFan/aboard/issues">Issues</a></p>

Aboard is a free, no-sign-in local whiteboard (sticky notes, Lexical rich-text documents, folders, stacks, and images with browser persistence and JSON backup/restore) built on the reusable `@franklin-board/react` infinite-canvas component library. It also exposes standalone primitives (`ExpandableCard`, `CardStack`, `ImageStack`, `CardFolder`; see [docs/react-library-standalone.md](docs/react-library-standalone.md)) and takes inspiration from Spatial.

Aboard 是一款免登录、本地存储的无限画布白板（支持便签、Lexical 富文本文档、文件夹、堆叠与图片，并支持 JSON 备份恢复），底层基于可复用的 `@franklin-board/react` 组件库。仓库同时提供独立可用的组件（`ExpandableCard`、`CardStack`、`ImageStack`、`CardFolder`，见 [docs/react-library-standalone.md](docs/react-library-standalone.md)），灵感源自 Spatial。

## Quick Start / 本地运行

Prerequisites: Node.js and npm.

前置环境：Node.js 与 npm。

```bash
git clone https://github.com/SonghaiFan/aboard.git
cd aboard
npm install
npm run dev
```

`npm run dev` builds `@franklin-board/react` and the playground, then serves the whiteboard at `http://127.0.0.1:4180` (component library showcase at `/#library`).

`npm run dev` 会构建 `@franklin-board/react` 与演示应用，并在 `http://127.0.0.1:4180` 启动白板服务（原始组件库演示位于 `/#library`）。

## Architecture & Structure / 技术栈与目录结构

- **Stack**: React 19, TypeScript, Lexical 0.48 (`@lexical/*` rich text), esbuild, Node.js built-in test runner.<br>**技术栈**：React 19、TypeScript、Lexical 0.48（`@lexical/*` 富文本）、esbuild、Node.js 内置测试运行器。
- **Public entries**: `@franklin-board/react` exports `.`, `./core`, `./rich-text`, and `./styles.css` (see [packages/board/README.md](packages/board/README.md)).<br>**公开入口**：`@franklin-board/react` 导出 `.`、`./core`、`./rich-text` 与 `./styles.css`（详见 [packages/board/README.md](packages/board/README.md)）。

```text
packages/board/   Reusable @franklin-board/react library (core, motion, react, rich-text)
apps/playground/  Whiteboard app and /#library showcase consuming the built public entry
library-tests/    Core unit tests (core.test.ts) and Playwright browser smoke scenario
scripts/          Library bundler (build-library.mjs) and playground server (serve-library.mjs)
docs/             Architecture, standalone component, and validation notes
```

## Development & Testing / 开发与测试

| Command / 命令 | Description / 说明 |
| --- | --- |
| `npm run dev` | Build library + playground and serve `http://127.0.0.1:4180`<br>构建组件库与演示环境并启动 `http://127.0.0.1:4180` |
| `npm run build` | Bundle `@franklin-board/react` and playground via `scripts/build-library.mjs`<br>通过 `scripts/build-library.mjs` 构建组件库与演示应用 |
| `npm run typecheck` | Type-check library and playground (`tsc -p tsconfig.playground.json`)<br>对组件库与演示应用执行 TypeScript 类型检查 |
| `npm test` | Build and run core unit tests (`node --test output/library-tests/core.test.mjs`)<br>构建后运行核心单元测试 |

Browser smoke verification uses `library-tests/browser-smoke.scenario.js` with Playwright CLI; see [docs/react-library-validation.md](docs/react-library-validation.md).

浏览器冒烟测试使用基于 Playwright CLI 的 `library-tests/browser-smoke.scenario.js`，详见 [docs/react-library-validation.md](docs/react-library-validation.md)。

## Contributing / 参与贡献

1. Fork this repository and create a branch from `main`.<br>Fork 本仓库并从 `main` 创建开发分支。
2. Verify changes locally with `npm run typecheck` and `npm test` (plus the browser smoke scenario when changing UI/interactions).<br>在本地通过 `npm run typecheck` 与 `npm test` 校验改动（涉及 UI 或交互变更时请同时运行浏览器冒烟测试）。
3. Open a pull request describing the change and validation results.<br>提交包含改动说明与验证结果的 Pull Request。

## License / 许可证

[MIT License](LICENSE).

采用 [MIT 许可证](LICENSE)。

---

<!-- series-footer:start -->

<p align="center">
<a href="https://github.com/SonghaiFan/her-os"><picture data-monochrome="her-os"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/her-os-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/her-os.png" width="32" height="32" alt="her-os" title="her-os" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/leftopen"><picture data-monochrome="leftopen"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/leftopen-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/leftopen.png" width="32" height="32" alt="LeftOpen" title="LeftOpen" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/token-flow"><picture data-monochrome="token-flow"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/token-flow-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/token-flow.png" width="32" height="32" alt="Token Flow" title="Token Flow" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/aboard"><picture data-monochrome="aboard"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/aboard-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/aboard.png" width="32" height="32" alt="Aboard" title="Aboard" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/roc-ui"><picture data-monochrome="roc"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/roc-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/roc.png" width="32" height="32" alt="ROC" title="ROC" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/structured-text"><picture data-monochrome="structured-text"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/structured-text-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/structured-text.png" width="32" height="32" alt="Structured Text" title="Structured Text" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/tasty-text"><picture data-monochrome="tasty-text"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/tasty-text-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/tasty-text.png" width="32" height="32" alt="Tasty Text" title="Tasty Text" /></picture></a>&nbsp;
  <a href="https://github.com/SonghaiFan/ai-off-day"><picture data-monochrome="ai-off-day"><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/ai-off-day-dark.png"><img src="https://raw.githubusercontent.com/SonghaiFan/SonghaiFan/main/assets/series/ai-off-day.png" width="32" height="32" alt="AI off day" title="AI off day" /></picture></a>
</p>

<p align="center"><sub>Franklin series · Made by <a href="https://github.com/SonghaiFan">Songhai Fan</a></sub></p>

<!-- series-footer:end -->
