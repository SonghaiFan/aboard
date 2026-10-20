# Aboard

**Aboard** is one board for you and every agent on your computer. The board is a folder of ordinary
files under git, `~/Aboard`: notes and documents are Markdown, pictures are pictures, and folders are
folders. You see it as a whiteboard in the browser, and agents read and write it however they like:
through files, a CLI, MCP or HTTP. Every change appears live, and git keeps who did what.

```sh
npm install && npm run dev                      # http://127.0.0.1:4180, board in ~/Aboard
node scripts/aboard.mjs glance --as "Codex"     # any agent, any shell: what changed since I last looked?
```

- **Any agent on this computer** gets the same ten tools, including `glance` (the board remembers each
  agent's last look) and `wait_for_changes`. Plain files work too. See [docs/agent-api.md](docs/agent-api.md).
- **The folder format** is described in [docs/aboard-format.md](docs/aboard-format.md). Positions, sizes,
  stacks and ids live in `.aboard/layout.json`; everything else is in the files themselves.
- **The skill** in [`.claude/skills/aboard`](.claude/skills/aboard/SKILL.md), together with
  [AGENTS.md](AGENTS.md), teaches agents in a fork how the board is used: glance first, address people
  by name, dates on plans, and a morning upkeep that a scheduled task can run.
- Without the local server (on a static host), the app keeps a board in the browser instead, as before.

The board UI is built on a reusable board component for React: draggable, resizable, snappable cards on
an infinite canvas, with Folder/Stack containers, rich text, image preview, camera controls, spring
motion and undo/redo. The component showcase lives at `/#library`.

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
