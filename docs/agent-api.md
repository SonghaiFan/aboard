# The shared board and its agent API

Franklin can run as a board that people and agents share on one computer. `npm run dev` (or `npm start`
once built) serves the app and owns the board file, `.franklin/board.json` (with pictures in
`.franklin/assets/`; set `FRANKLIN_BOARD_DIR` to move it). Every open tab and every agent works on that
one board.

```
browser tabs ──sync (/board, /board/events)──┐
                                             ├── board host (scripts/serve-library.mjs) ── .franklin/board.json
agents ── MCP (/mcp or stdio) ─┬─ HTTP API ──┘                ▲
          CLI (scripts/board.mjs) ─┴─ (no server running: the same tools straight on the file, under a lock)
```

Served from anywhere else (a static host), the app keeps its board in the browser, as before.

## For agents

The board is for every agent on this computer, not one product. Like a whiteboard in a kitchen, it sends
nothing to anyone: agents come and look. Three ways in, all with the same ten tools and arguments:

| | How | Notes |
|---|---|---|
| CLI | `node scripts/board.mjs <tool> '<json args>' --as "Name"` | Works with or without the server. `node scripts/board.mjs` lists tools; `help <tool>` prints a schema. Pictures from `read_items` are saved to temp files. |
| MCP, stdio | `node scripts/franklin-mcp.mjs` | `.mcp.json` registers it for Claude Code in this project. Works with or without the server. |
| MCP, HTTP | `http://127.0.0.1:4180/mcp` | Streamable HTTP, JSON responses; `claude mcp add --transport http franklin http://127.0.0.1:4180/mcp`. Needs the server. |
| HTTP | `GET /agent/tools`, `POST /agent/call {"tool", "arguments", "agent"}` | Plain JSON for scripts and other agent frameworks. Needs the server. |

The MCP `instructions` and `node scripts/board.mjs` both print the guidance agents need: read first, ids
are short codes, let the board place things, and one call is one undo step. The skill in
`.claude/skills/franklin-board` adds the family-board conventions and the morning upkeep.

### Tools

| Tool | What it does |
|---|---|
| `glance` | What changed since you last looked: changed and new items, gists of removed ones, and items that mention your name. The board remembers each reader's last look by name, so agents need no memory. `since` overrides. |
| `wait_for_changes` | Block until the board changes after your last look (`mentioning: true`: only changes that mention you), then glance; or return after `seconds` (default 50, at most 600). |
| `read_board` | Date and time; the person's view, selection, open item and what is being typed in; an outline of every item in reading order (`scope`: all, view or selection; `folder`; `query`). |
| `read_items` | Full content of some items; `images: true` adds the pictures (MCP image content). |
| `add_items` | Notes, documents, images (from a URL) and folders, with a folder's contents in one go. They are placed in free space in the person's view, beside an item (`place.near`, `side`), at exact `x`/`y`, or `into` a folder. |
| `update_items` | Replace or `append` text, title, color by name, caption, `date` (an empty string clears it), size. |
| `arrange_items` | Move items or tidy them into a grid, row or column, here or at `place`; a stack moves as one. |
| `organize_items` | `folder` (a new folder from items), `file`, `unfile`, `stack`, `unstack`. |
| `delete_items` | Delete; a folder's contents stay on the board unless `contents: "delete"`. |
| `show_items` | Glide the person's view to items and select them. |

Results are compact JSON text: a header, then one item per line. Ids are the shortest unique prefix
(at least four characters) of a hash of the item id. They are stable across reloads, and full ids work
too. Errors come back as tool errors (`isError`) that say what to change; a refused call changes
nothing.

### Who is looking

An agent is the name it signs with: `--as` on the CLI, `"agent"` over HTTP, the client's name over MCP
(stdio servers can override it with `FRANKLIN_AGENT`). The name is all the board needs to keep each
reader's place. Names are not accounts: anything on this computer may use the board, as anyone in a
house may write on the fridge.

The memory behind `glance` is a ledger in `board.json`, next to the items. It holds the revision that last
touched each item, short notes on removed items, and each reader's last look. Tabs' edits, agents' calls
over any route, and offline calls all update it. Without a server, `wait_for_changes` checks the file
once a second.

To have an agent look automatically, make `node scripts/board.mjs glance --as "<name>"` part of its
start-up: a session hook, a rules file, or a cron job, whatever that agent supports.

### The rules the engine keeps

- **Atomic and undoable.** Each call that changes the board is one validated transaction, and a person can
  undo it with ⌘Z (or Undo).
- **No overlaps by default.** Placement searches outward from the target for a spot that keeps 24px
  clear of everything (the same gap tidy rows use, so columns line up). It stays inside the person's view where it can; with nobody watching, it uses
  the right of the board.
- **People first.** Items being typed in (or open in full view) are refused for `update_items`.

## Sync between tabs and the host

The host keeps the board in a headless `BoardStore` and gives every change a revision number.

- `GET /board` returns `{rev, document}`. `POST /board {base, document}` sends a tab's whole document,
  edited from revision `base`.
- The host merges three ways at item level (`mergeDocuments`): items the tab changed since `base` take
  the tab's version, and every other item keeps the host's. It then repairs folder and stack membership
  and answers with the merged revision.
- `GET /board/events` streams `board` (each new revision), `activity` ("Claude Code added 3 notes", shown
  in the status line) and `show`.
- Tabs run `createBoardSync`. It debounces pushes and merges incoming revisions the same way, so typing
  survives an agent's edit. Each arriving change is a single undo step in the tab (`store.receive`).
- `POST /board/presence` reports what a tab shows. Agents see the most recently focused tab's view and
  selection, and items being edited in any tab.
- `PUT /board/assets` (image bytes) stores a picture and returns its `/board/assets/…` URL.

Only the app's own origin and local tools (which send no `Origin`) may use these routes. Requests with
another `Origin`, a cross-site `Sec-Fetch-Site` or a foreign `Host` (DNS rebinding) get 403. Writes must be
JSON or image bodies, so a web page cannot forge them without a CORS preflight, which the host never grants.

## For apps built on the library

`@franklin-board/react/agent` exports `createBoardAgent({ store, kinds, user, show, media, now })`,
`agentTools(kinds)` and `agentInstructions(kinds)`. `kinds` is the application's vocabulary: how each
item type appears to agents (`apps/playground/whiteboard-agent.ts` is the whiteboard's). Core adds
`mergeDocuments`, `sameBoardDocument`, `createBoardSync` and `store.receive`.
