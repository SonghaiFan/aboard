# Franklin Board

**Franklin** is a free, no-sign-in online whiteboard (`npm run dev`, then open the page): sticky notes, documents, folders and images on an infinite canvas, saved in your browser, with JSON backup and restore. The component library behind it is below; the original component showcase lives at `/#library`.

A reusable board component for React: draggable, resizable, snappable cards on an
infinite canvas, with Folder/Stack containers, rich text, image preview, camera
controls, spring motion and undo/redo.

- Package: [`packages/board`](packages/board/README.md) (`@franklin-board/react`)
- Playground: [`apps/playground`](apps/playground)
- Standalone components (no board): [ExpandableCard, CardStack, ImageStack, CardFolder](docs/react-library-standalone.md)
- Design notes: [`docs/`](docs/react-library-foundation.md)

## A board you share with your agents

Run Franklin locally and the board lives in a file on your computer, `.franklin/board.json`, not in one
browser. You, every open tab, and every agent work on the same board: a family board ("Jessica has yoga
at four", "who's on the school run?"), a project wall, a shared to-do list. Agent edits appear live, and
you can undo them.

```sh
npm install && npm run dev              # http://127.0.0.1:4180
node scripts/board.mjs read_board       # any agent, any shell
```

- **Any agent on this computer** gets the same ten tools, including `glance` ("what changed since I last
  looked?" — the board remembers each agent's last look) and `wait_for_changes`. They reach them through
  MCP (`.mcp.json` sets it up for Claude Code; `http://127.0.0.1:4180/mcp` for HTTP clients), plain HTTP
  (`POST /agent/call`), or the CLI, which also works when the server is off.
- **The skill** in [`.claude/skills/franklin-board`](.claude/skills/franklin-board/SKILL.md) teaches agents
  in a fork how this board is used: read it first, color per person, dates on plans, and a morning upkeep
  that a scheduled task can run.
- Details: [docs/agent-api.md](docs/agent-api.md).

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
