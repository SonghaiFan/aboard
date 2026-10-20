# Agents in this repository

This project is Franklin, a whiteboard shared by the person who uses this computer and every agent on it.
The board lives in `.franklin/board.json`, and people see it at http://127.0.0.1:4180 (`npm start`).
It works like a whiteboard in a kitchen: nothing is sent to anyone; everyone looks at it.

**Look when you arrive.** At the start of every task, run:

```sh
node scripts/board.mjs glance --as "<your name>"
```

It shows what changed since *you* last looked (the board remembers, by the name you sign with, so keep
the name the same each time). It also shows which items mention you and what the person at the board is
looking at.

**Write for the next reader.** Follow the board's "About this board" note if there is one. To address
someone, start with their name ("Codex: can you check the printer?"). When something is done, delete or
archive it.

**Wait instead of polling.** When you need an answer, stand by the board:

```sh
node scripts/board.mjs wait_for_changes '{"seconds": 300, "mentioning": true}' --as "<your name>"
```

**Any way in works.** All of these offer the same tools:

- The CLI above, from any shell. It works with or without the board server.
- MCP over stdio (`node scripts/franklin-mcp.mjs`, with `FRANKLIN_AGENT` to set your name) or over
  HTTP (`http://127.0.0.1:4180/mcp`).
- Plain HTTP (`POST /agent/call`).

To have an agent look automatically, put the glance command in its start-up step (a session hook, a rules
file, a cron job).

The full guide is in `.claude/skills/franklin-board/SKILL.md` (plain Markdown, for any agent), and the
API is in `docs/agent-api.md`. To change the code, run `npm run typecheck`, then `npm test`.
