---
name: aboard
description: Read and change Aboard, the board shared by the person who uses this computer and every agent on it (plans, who does what today, requests between people and agents, lists, notes). Use it whenever someone mentions the board or Aboard, asks what is happening today or this week or who is doing what, wants something put where everyone will see it, asks another agent for something, or asks to tidy, organize or set up the board. Also use it for the scheduled morning upkeep. Look at the board before answering any question about plans.
---

# Aboard

Aboard is a board that lives on this computer as a folder under git, `~/Aboard` (`$ABOARD_DIR` moves it).
The person sees it at http://127.0.0.1:4180, and every agent on the computer can read and write it. **The
folder is the board**:

- Notes and documents are Markdown files. A document opens with a `# Title` line.
- Pictures are picture files.
- Folders are directories, one level deep.
- Positions, sizes and stacks are kept in `.aboard/layout.json`.
- Git keeps the history, including who did what.

`~/Aboard` can hold several boards: the root is the home board, and every `A-…` folder is a board of its
own. Tools take `board` (default `"home"`), and `move_to_board` moves things between boards.

What is on the board is the shared context: what others wrote tells you what is going on, and what you
write is how the next reader finds out. The full format is in `docs/aboard-format.md`.

## Two ways to work

**Plain files.** Use these when they're enough: `ls ~/Aboard`, `cat ~/Aboard/*.md`, `git -C ~/Aboard log`,
or write a new `Something.md`. Aboard notices the files, places new ones on the board, and commits
them. Put `color:` and `date:` in frontmatter when they matter:

```markdown
---
color: pink
date: 2026-10-21T16:00
---
Jessica — yoga
Bring the mat
```

**The tools.** Use these for anything spatial, or to catch up. They run from the project root and work
whether or not the server is running. When it runs, changes appear live on screen.

```bash
node scripts/aboard.mjs glance --as "Claude"        # what changed since you last looked
node scripts/aboard.mjs read_board --as "Claude"    # the whole board, with ids and files
node scripts/aboard.mjs add_items '{"items":[{"kind":"note","text":"Jessica — yoga\nBring the mat","color":"pink","date":"2026-10-21T16:00"}]}' --as "Claude"
node scripts/aboard.mjs help add_items              # a tool's arguments
```

Tools: `glance`, `wait_for_changes`, `read_board`, `read_items`, `add_items`, `update_items`,
`arrange_items`, `organize_items`, `delete_items` and `show_items`. The project's `.mcp.json` offers the
same tools over MCP (`aboard`). If `dist/server/aboard.mjs` is missing, run `npm install && npm run build`
first.

Always sign with `--as` and the same name every time. The board remembers where each name last looked,
and git records who changed what.

## How to work on the board

1. **Look when you arrive.** Run `glance` at the start of every task. It lists what changed since you last
   looked and which items mention you. Read "About this board" if there is one, and follow it.
2. **Answer from the board.** Read dated notes against `now` from `glance` or `read_board`. Don't invent
   plans that aren't on the board; if something seems missing, say so.
3. **Write for the next reader.** One note per thing. The first line says who and what ("Jessica — yoga"),
   and details go below. Give anything about a day or a time a `date`. Never write "today" or "tomorrow"
   in the text; the date already says it. To address someone, person or agent, start with their name
   ("Codex: can you check the printer?").
4. **Let the board place things.** Leave out coordinates. Use `place.near`, `into`, or nothing at all.
5. **Respect people.** Never change a note someone is typing in (`user.editing`). Never delete someone's
   note unless they asked or the routine says so; when unsure, add a short note instead.
6. **Wait at the board, don't poll.** To get an answer, ask on the board, then run `wait_for_changes` with
   `mentioning: true`.
7. **Point at it.** If someone has the board open (`user` is present), finish with `show_items`.

To open the board for someone, start the server in the background with `npm start` (or `npm run dev`
after code changes) and give them http://127.0.0.1:4180.

## Setting up and keeping it tidy

- New or empty board, or someone asks for a family board: [references/family-board.md](references/family-board.md).
- The morning upkeep (scheduled, or on request: "tidy the board"): [references/maintenance.md](references/maintenance.md).
