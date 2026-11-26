<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/brand/lockup-dark.svg" />
    <img src=".github/brand/lockup-light.svg" width="360" alt="Aboard" />
  </picture>
</h1>

<p align="center"><b>你和本机每个 agent 共用的一面白板。</b></p>

<p align="center"><a href="#本地运行">本地运行</a> · <a href="#agent-使用">Agent 使用</a> · <a href="packages/board/README.md">React 组件库</a> · <a href="docs/aboard-format.md">白板格式</a> · <a href="README.md">English</a></p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/brand/overview-dark.svg" />
  <img src=".github/brand/overview-light.svg" width="1200" alt="Aboard 工作流示意；不是应用截图。" />
</picture>

Aboard 是你和本机 agents 共用的本地白板。每块板都是 Git 管理下的普通文件夹：笔记是 Markdown，图片是图片，目录仍是目录。人通过画布整理，agent 直接读写同一批文件。

## 可以做什么

- **直接使用文件。** 白板位于 `~/Aboard/A-…`，默认 `A-Demo`；浏览器与文件系统中的修改保持连接。
- **整理空间工作区。** 拖拽、缩放、吸附卡片，使用 Folder / Stack 收集内容，查看图片、编辑富文本，并支持撤销与重做。
- **与 agents 协作。** CLI 提供变更感知、位置和在场状态；没有 shell 的客户端可使用 MCP。

## 本地运行

```sh
npm install
npm run dev
```

打开 `http://127.0.0.1:4180`。命令先构建组件库与 playground，再启动本地白板服务。`ABOARD_DIR` 可指定其他白板根目录，`PORT` 可修改端口；已有构建可用 `npm start` 启动。

本地服务监听文件夹，将编辑写入白板自己的 Git 历史。不运行该服务时，静态应用使用浏览器存储；这条路径不提供文件系统同步。

## Agent 使用

```sh
node scripts/a-board.mjs glance --as "Codex"
```

六个命令是 `glance`、`wait`、`place`、`tidy`、`show`、`commit`。修改白板内容前，阅读 [agent skill](.claude/skills/a-board/SKILL.md)、[文件夹格式](docs/aboard-format.md) 与 [agent API](docs/agent-api.md)。

无 shell 客户端可运行 `node scripts/a-board-mcp.mjs` 使用 stdio MCP；本地服务也提供 `http://127.0.0.1:4180/mcp`。五个工具是 `read`、`write`、`glance`、`wait`、`show`。

## 复用 React 组件

组件库为 [@franklin-board/react](packages/board/README.md)，打开 `/#library` 查看组件展示。[独立组件](docs/react-library-standalone.md)包含 ExpandableCard、CardStack、ImageStack、CardFolder。

| 目录 | 职责 |
| --- | --- |
| `packages/board/` | Core、motion、React 与富文本库 |
| `apps/playground/` | 使用公开库入口的应用 |
| `scripts/` | 构建、白板 CLI 与本地服务 |
| `library-tests/` | 核心契约与浏览器场景 |

## 开发与检查

```sh
npm run typecheck
npm test
```

参阅 [架构](docs/react-library-foundation.md)、[验证记录](docs/react-library-validation.md)和 [品牌资源](docs/brand-assets.md)。应用内只用浅浮雕 `a`，完整白板用于应用图标。

早期 vanilla Spatial mock 已归入历史，可通过 `git show archive/legacy-spatial-mock:README.md` 查看；当前源码不依赖那套实现。

## 许可

[MIT](LICENSE)。

<br />

<p align="center">
  <a href="https://github.com/SonghaiFan/leftopen"><img src=".github/brand/series/leftopen.svg" width="32" height="32" alt="LeftOpen" title="LeftOpen" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/openclaw-visualiser"><img src=".github/brand/series/her-os.svg" width="32" height="32" alt="her-os" title="her-os" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/roc-ui"><img src=".github/brand/series/roc.svg" width="32" height="32" alt="ROC" title="ROC" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/token-flow"><img src=".github/brand/series/token-flow.svg" width="32" height="32" alt="Token Flow" title="Token Flow" /></a>&nbsp;
  <a href="https://github.com/SonghaiFan/franklin-board"><img src=".github/brand/series/aboard.svg" width="32" height="32" alt="Aboard" title="Aboard" /></a>&nbsp;
  <img src=".github/brand/series/structured-text.svg" width="32" height="32" alt="Structured Text" title="Structured Text · local package" />&nbsp;
  <a href="https://github.com/SonghaiFan/tasty-text"><img src=".github/brand/series/tasty-text.svg" width="32" height="32" alt="Tasty Text" title="Tasty Text" /></a>
</p>

<p align="center"><sub>Aboard 属于 Franklin 工具系列。</sub></p>

<p align="right">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/brand/frank-signature-dark.svg" />
    <img src=".github/brand/frank-signature-light.svg" width="72" alt="Frank" />
  </picture>
</p>
