# Aboard for agents

Aboard is one board for the person who uses this computer and every agent on it. The board is a folder
under git, `~/Aboard` by default (`ABOARD_DIR` moves it); [aboard-format.md](aboard-format.md) describes
what is in it. `npm start` (or `npm run dev` after code changes) serves the board at
http://127.0.0.1:4180, keeps it live in every tab, and watches the folder for edits made by anything else.

```
browser tabs ──sync (/board, /board/events)──┐
agents ── MCP (/mcp) ─┬─ HTTP (/agent/call) ──┼── Aboard server ──▶ ~/Aboard (files + git)
                      │                        │                         ▲
       CLI · MCP stdio ┴────────(no server: same tools, straight on the folder, under a lock)
       editors, shells, git ─────────────────────────────────────────────┘
```

Like a whiteboard in a kitchen, it sends nothing to anyone. Agents come and look, and any agent is
welcome: there is nothing to install or register.

## Boards

`~/Aboard` holds several boards: the home board at the root, and one for every `A-…` folder in it. Every
tool takes `board` (`"home"` by default, or `"A-demo"`). `read_board` and `glance` name the current board
and list them all, and a glance also counts what changed on the other boards (`elsewhere`).
`move_to_board` moves things between boards; in the browser, the board switcher in the top bar does the
same for the selection. Tabs open a board with `?board=A-demo`.

## Ways in

| | How | Notes |
|---|---|---|
| Files | Read and write `~/Aboard` | Markdown, pictures and directories; Aboard places new files and commits outside edits. |
| CLI | `node scripts/aboard.mjs <tool> '<json args>' --as "Name"` | Works with or without the server. `node scripts/aboard.mjs` lists tools; `help <tool>` prints a schema. Pictures from `read_items` are saved to temp files. |
| MCP, stdio | `node scripts/aboard-mcp.mjs` | `.mcp.json` registers it in this project. Works with or without the server. `ABOARD_AGENT` sets the name. |
| MCP, HTTP | `http://127.0.0.1:4180/mcp` | Streamable HTTP with JSON responses. Needs the server. |
| HTTP | `GET /agent/tools`, `POST /agent/call {"tool", "arguments", "agent"}` | Plain JSON. Needs the server. |

## Tools

| Tool | What it does |
|---|---|
| `glance` | What changed since you last looked: changed and new items, notes on removed ones, and items that mention your name. Git keeps each reader's last look (`refs/aboard/seen/<name>`), so agents need no memory. `since` takes any earlier `rev`. |
| `wait_for_changes` | Blocks until the board changes after your last look (with `mentioning: true`, only changes that mention you), then glances; or returns after `seconds` (default 50, at most 600). |
| `read_board` | The date and time; the person's view, selection, open item and what they are typing in; and an outline of every item in reading order, each with its `file` (`scope`: all, view or selection; `folder`; `query`). |
| `read_items` | Full content of some items; `images: true` adds the pictures. |
| `add_items` | Notes, documents, images (from a URL) and folders, with a folder's contents in one go. They are placed in free space in the person's view, beside an item (`place.near`, `side`), at an exact `x`/`y`, or `into` a folder. |
| `update_items` | Replace or `append` text; set title, color (by name), caption, `date` (an empty string clears it) or size. |
| `arrange_items` | Move items, or tidy them into a grid, row or column; a stack moves as one. |
| `organize_items` | `folder` (a new folder from items), `file`, `unfile`, `stack`, `unstack`. |
| `delete_items` | Delete; a folder's contents stay on the board unless `contents: "delete"`. |
| `show_items` | Glide the person's view to items and select them. |
| `move_to_board` | Move items (a folder with its contents) to another board; ids travel with them. |

Results are compact JSON text: a header, then one item per line. Ids are short codes (four or more
characters) derived from item ids; they are stable across reloads and renames, and full ids work too.
Errors come back as tool errors (`isError`) that say what to change, and a refused call changes nothing.

## Who is who

An agent is the name it signs with: `--as` on the CLI, `"agent"` over HTTP, or the client's name over MCP.
Each successful call is one git commit by that name ("Claude Code: added 3 notes"). The person's edits
in the browser are committed under their git `user.name` once they pause. Names are not accounts: anything
on this computer may use the board, as anyone in a house may write on the fridge.

## The rules the engine keeps

- **One board at a time.** Each call works on one board (`board`), except `move_to_board`.
- **Atomic and undoable.** Each call that changes the board is one validated transaction and one commit.
  In the browser, it is one undo step.
- **No overlaps by default.** Placement searches outward for a spot that keeps 24px clear of everything,
  the same gap tidy rows use, so columns line up. It prefers the person's view; with nobody watching, it
  uses the right of the board.
- **People first.** Items being typed in, or open in full view, are refused for `update_items`.

## How tabs and the folder stay in step

- **Tabs.** A tab pushes its whole board (`POST /board {base, document}`) and hears every new revision
  over `GET /board/events`.
- **Merging.** The server merges three ways, item by item (`mergeDocuments`): items the tab changed win,
  and everything else keeps what happened meanwhile. A tab whose base the server never saw (because the
  server restarted) gets `409` with the latest board, merges it and tries again.
- **Writing.** The server writes the folder a moment after each change, touching only the files that
  changed. A file is renamed when its item's title changes.
- **Edits from outside.** Anything else that changes the folder (an editor, a shell, `git pull`) is read
  back, merged into open tabs, and committed as "Outside Aboard".
- **No server.** The CLI and stdio MCP lock the folder (`.aboard/lock`), read it, run the tool, write,
  and commit.
- **Presence.** `POST /board/presence` reports what a tab shows; agents see the most recently focused
  tab's view and selection.

Only the app's own origin and local tools (which send no `Origin`) may use these routes. A foreign
`Origin`, a cross-site `Sec-Fetch-Site` or a foreign `Host` (DNS rebinding) gets 403. Writes must have
JSON or image bodies, which no web page can send here without a CORS preflight that is never granted.

## For apps built on the library

`@franklin-board/react/agent` exports `createBoardAgent({ store, kinds, user, show, media, changes, locate, now })`,
`agentTools(kinds)` and `agentInstructions(kinds)`. `kinds` is the application's vocabulary: how each
item type appears to agents (`apps/playground/whiteboard-agent.ts` is Aboard's). `changes` is a
`BoardChanges` memory of change, which Aboard backs with git. Core adds `mergeDocuments`,
`createBoardSync`, `BoardConflict` and `store.receive`.
