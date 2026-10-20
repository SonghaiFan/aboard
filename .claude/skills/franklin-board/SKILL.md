---
name: franklin-board
description: Read and change the shared Franklin board in this project — the whiteboard that the people in this household and their agents all see on this computer (who does what today, school runs, lessons, chores, lists, plans). Use it whenever someone mentions the board or the family board, asks what is happening today or this week or who is doing what, wants a reminder, plan or note put somewhere everyone will see it, or asks to tidy, organize or set up the board. Also use it for the scheduled morning upkeep. Read the board before answering any question about the household's plans.
---

# Franklin board

Franklin is a whiteboard that lives on this computer: the board is `.franklin/board.json` in this project, and
people see it at http://127.0.0.1:4180. People and agents work on the same board. What one adds, everyone sees
(live, if the page is open). **The board is the shared context**: what other people and other agents wrote is
how you know what is going on, and what you write is how the next reader finds out.

## Talking to the board

Use the CLI from the project root. It works whether or not the board server is running: with a server,
changes appear live on people's screens; without one, the file is edited directly and people see the
changes when they next open the board.

```bash
node scripts/board.mjs                         # the instructions and the list of tools
node scripts/board.mjs glance --as "Claude"          # what changed since you last looked
node scripts/board.mjs read_board --as "Claude"      # the whole board
node scripts/board.mjs add_items '{"items":[{"kind":"note","text":"Jessica — yoga\nBring the mat","color":"pink","date":"2026-10-21T16:00"}]}' --as "Claude"
node scripts/board.mjs help add_items          # a tool's full arguments
```

Always pass `--as` with your name, and use the same name every time: the board remembers when each name
last looked, so `glance` can tell you what is new for you. The output is JSON. Exit status 1
means the board refused; the message says why and how to fix it.

If `dist/server/franklin.mjs` is missing, run `npm install && npm run build` first. If you have the
`franklin` MCP tools (this project's `.mcp.json` provides them), they are the same tools with the same
arguments; use whichever you have.

Tools: `glance`, `wait_for_changes`, `read_board`, `read_items`, `add_items`, `update_items`,
`arrange_items`, `organize_items`, `delete_items` and `show_items`. Items are notes (short plain text, a color, an optional date), documents
(title plus Markdown), images (from a URL) and folders. Ids are short codes such as `k7qd` taken from
`read_board`.

## How to work on the board

1. **Look when you arrive.** Run `glance` at the start of every task: it lists what changed since you last
   looked and which items mention you. Run `read_board` when you need the whole board. Find the note titled
   "About this board", if there is one. It says who is who (each person's color) and how this board is organized. Follow it. Then
   use `read_items` for anything trimmed that you need in full.
2. **Answer from the board.** For "who goes to school today?" or "what is on this week?", read the dated
   notes. Compare their `date` with `now` from `read_board`, and answer in plain words. Don't invent plans
   that aren't on the board. If something seems missing, say so.
3. **Write like a family fridge.** One note per thing. The first line says who and what ("Jessica — yoga"),
   and details go below. Use the person's color from "About this board". Give every note about a day or
   a time a `date` ("2026-10-21", or "2026-10-21T16:00"). Never write "today" or "tomorrow" in the text:
   the date chip on the card already says it, and the words go stale overnight.
4. **Let the board place things.** Leave out coordinates. Use `place.near` to put a note beside a related
   one (for example below the "Today" heading), `into` for a folder, or nothing to use free space in view.
5. **Respect people.** Never change a note someone is typing in (`user.editing` in `read_board`). Never
   delete someone's note unless they asked, or the routine below says so. When unsure, add a short note
   instead of changing theirs.
6. **Wait at the board, don't poll.** If you need someone's answer, ask on the board (start with their
   name), then `wait_for_changes` with `mentioning: true`. It returns as soon as the answer appears.
7. **Point at it.** If someone has the board open (`user` is present in `read_board`), finish with
   `show_items` on what you added or changed.

To open the board for someone, start the server in the background with `npm start` (or `npm run dev`
after code changes) and give them http://127.0.0.1:4180.

## Setting up and keeping it tidy

- New or empty board, or someone asks for a family board: follow [references/family-board.md](references/family-board.md).
- The morning upkeep (run by the scheduled task, or on request: "tidy the board"): follow
  [references/maintenance.md](references/maintenance.md).

For the HTTP API and MCP details, see `docs/agent-api.md`.
