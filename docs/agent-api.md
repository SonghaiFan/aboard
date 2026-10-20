# a-board for agents

Each board is a folder in `~/Aboard` (`A-Demo` is the default). Agents use them the way they use any folder: they read the Markdown, write new
files, edit, move and delete them, and look at `git log`. The full format is in
[aboard-format.md](aboard-format.md).

Six commands cover what files can't express. They live in `scripts/a-board.mjs`, print short plain
text, and work with or without the server running:

| Command | What it does |
|---|---|
| `glance` | What changed since you last looked (others' changes only), what mentions you, and who is looking and what they're typing in. Git keeps each reader's place: `refs/aboard/seen/<board>/<name>`. |
| `wait [--mentioning]` | Blocks until something changes (up to 5 minutes), then glances. |
| `place FILE --near FILE` | Moves a file beside another, into free space. Commits only the layout. |
| `tidy FILE...` | Lines files up in a row, column or grid. Commits only the layout. |
| `show FILE...` | Glides the person's view to the files. |
| `commit "message"` | Commits every change on the board, signed with your name. |

Every command takes `--as NAME` (or `$ABOARD_AGENT`) and `--board NAME` (A-Demo by default; the `A-` is
optional). The skill
(`.claude/skills/a-board/SKILL.md`) is the one page an agent needs.

## Without a shell

Clients that can't run commands (chat apps) can use MCP: `node scripts/a-board-mcp.mjs` (stdio), or
`http://127.0.0.1:4180/mcp` while the server runs. It has five tools: `read` and `write` (the files,
inside `~/Aboard` only; each write is a commit), `glance`, `wait` and `show`. Agents with a shell don't
need it, so nothing registers it by default.

## Underneath

The server (`npm start`) keeps each board live for browser tabs and watches the folder:

- Edits made in tabs are written to the files and committed under the person's name once they pause.
- Edits made to the files by anything else appear in the tabs. Changes left uncommitted are committed
  as "Outside Aboard" after a quiet spell, unless an agent's `commit` claims them first.
- Tabs sync over `/board`, `/board/events`, `/board/presence` and `/board/move`; `/boards` lists and makes boards. The commands use
  `/agent/call` and `/agent/commit`.
- Only the app's own origin and local tools may use these routes.

Without a server, the commands lock the folder (`.aboard/lock`), work on it directly, and commit.

The agent engine underneath (`@franklin-board/react/agent`: placement, layout, merging) remains a
library for other apps built on the board component.
