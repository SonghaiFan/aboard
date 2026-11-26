<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/brand/lockup-dark.svg" />
    <img src=".github/brand/lockup-light.svg" width="360" alt="Aboard" />
  </picture>
</h1>

<p align="center"><b>One board for you and every agent on your computer.</b></p>

<p align="center"><a href="#run-locally">Run locally</a> · <a href="#for-agents">For agents</a> · <a href="packages/board/README.md">React library</a> · <a href="docs/aboard-format.md">Board format</a> · <a href="README.zh-CN.md">中文</a></p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/brand/overview-dark.svg" />
  <img src=".github/brand/overview-light.svg" width="1200" alt="Aboard workflow illustration; not an application screenshot." />
</picture>

Aboard is a local whiteboard shared by you and the agents on your computer. Each board is a folder of ordinary files under Git: notes are Markdown, pictures are pictures, and folders stay folders. People arrange them on the board; agents read and edit the same files.

## What you can do

- **Work with files directly.** Boards live in `~/Aboard/A-…`; `A-Demo` is the default. Browser and filesystem edits stay connected.
- **Arrange a spatial workspace.** Move, resize and snap cards; collect them in folders and stacks; inspect images and rich text with undo/redo.
- **Work alongside agents.** A small CLI adds presence, placement and change awareness. Clients without a shell can use MCP.

## Run locally

```sh
npm install
npm run dev
```

Open `http://127.0.0.1:4180`. The command builds the library and playground, then serves the local board host. Use `ABOARD_DIR` for another board root and `PORT` for another port. `npm start` serves an existing build.

The local host watches the board folders and records edits in their Git history. Without that host, the static app uses browser storage instead; that is a separate persistence path, not filesystem synchronization.

## For agents

```sh
node scripts/a-board.mjs glance --as "Codex"
```

The six commands are `glance`, `wait`, `place`, `tidy`, `show` and `commit`. Read the [agent skill](.claude/skills/a-board/SKILL.md), [folder format](docs/aboard-format.md) and [agent API](docs/agent-api.md) before changing board content.

For shell-less clients, `node scripts/a-board-mcp.mjs` exposes stdio MCP; the running local host also provides `http://127.0.0.1:4180/mcp`. The five tools are `read`, `write`, `glance`, `wait` and `show`.

## Reuse the board components

The React library is [@franklin-board/react](packages/board/README.md). Open `/#library` for its component showcase. [Standalone components](docs/react-library-standalone.md) include ExpandableCard, CardStack, ImageStack and CardFolder.

| Source | Responsibility |
| --- | --- |
| `packages/board/` | Core, motion, React and rich-text library |
| `apps/playground/` | App consuming the public library entry |
| `scripts/` | Build, board CLI and local host |
| `library-tests/` | Core contracts and browser scenarios |

## Develop and verify

```sh
npm run typecheck
npm test
```

See [architecture](docs/react-library-foundation.md), [validation](docs/react-library-validation.md) and [brand assets](docs/brand-assets.md). The app uses the relief `a`; the complete white board is reserved for the app icon.

The earlier vanilla Spatial mock is historical. Inspect it with `git show archive/legacy-spatial-mock:README.md`; current source does not depend on that archived implementation.

## License

[MIT](LICENSE).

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

<p align="center"><sub>Aboard is part of the Franklin tools series.</sub></p>

<p align="right">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/brand/frank-signature-dark.svg" />
    <img src=".github/brand/frank-signature-light.svg" width="72" alt="Frank" />
  </picture>
</p>
