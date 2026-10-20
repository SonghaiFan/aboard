# The Aboard folder

Aboard keeps the board as an ordinary folder of files under git, `~/Aboard` by default (`ABOARD_DIR`
moves it). The folder is the board. Anything that can read and write files can take part: a person in
Finder or Obsidian, an agent with a shell, or Aboard's own tools. Git keeps the history, who did what,
and each reader's place.

## What is in the folder

```
~/Aboard/
  About this board.md          a note
  Jessica — yoga.md            a note, with color and date in its frontmatter
  Week plan.md                 a document: its first line is a "# Title" heading
  Beach.jpg                    a picture
  Beach.jpg.md                 the picture's caption (optional)
  School/                      a folder
    Permission slip.md
  .aboard/
    layout.json                how the board is laid out
    rich.json                  formatting Markdown can't hold (optional)
    server.json, lock          runtime files, ignored by git
  .gitignore
  .git/
```

One rule decides where each piece of information lives:

- **Files and folders say what things are and where they belong.** That covers a note's words, color
  and date, which folder holds it, and the picture itself.
- **`.aboard/layout.json` says how the board is laid out.** That covers each item's position, size and
  paint order, which cards are clipped into a stack, and the folders' own color and arrangement (a
  directory has nowhere else to keep them).

A paperclip doesn't change the papers it holds, so stacks live in the layout too.

## Boards

`~/Aboard` holds **nothing but boards**: every top-level folder whose name starts with `A-` (`A-Demo`,
`A-Trip`) is a board, with its notes, its folders one level deep and its own `.aboard/layout.json`.
`A-Demo` is the default board. A file put loose in `~/Aboard` is filed onto A-Demo after a couple of
quiet seconds. Folders there are left alone unless they are named `A-…` (then they are boards), so a
folder made in Finder can be named before anything happens. A root board from before boards existed
moves into A-Demo once, folders and places included.

```
~/Aboard/
  A-Demo/               the default board
    Groceries.md
    Archive/            a folder on A-Demo
    .aboard/layout.json
  A-Trip/               another board
    Plan.md
    .aboard/layout.json
  .aboard/              runtime files only (server.json, lock, incoming pictures)
```

Things move between boards as files. Moved in the app, they keep their ids, positions inside folders and
formatting; moved with `mv`, they arrive as new items in free space. "Open as space" is only a way of
looking at a folder, like a stack; it moves nothing on disk. Making a board is making a folder:
`mkdir ~/Aboard/A-name`, or "New board" in the app's board menu.

## Items

| On disk | Item | Content |
|---|---|---|
| `Name.md` | note | The whole body is the note's plain text; its first line reads as the heading. |
| `Name.md` whose first line is `# Title` | document | The title is that heading; the Markdown after it is the body. |
| `Name.png`, `.jpg`, `.jpeg`, `.gif`, `.webp` | image | The title is the file name. An optional `Name.jpg.md` holds the caption (its body) and a `note:` in frontmatter. |
| A directory at the top level | folder | The title is the directory name. Its notes, documents and images are inside. |

Folders don't nest: directories inside a folder are ignored. So are dotfiles and every other kind of
file.

### Frontmatter

Notes can carry a short YAML frontmatter. Each value is a plain string:

```markdown
---
color: pink
date: 2026-10-21T16:00
---
Jessica — yoga
Bring the mat
```

- `color`: a note color by name (yellow, peach, pink, lavender, blue, green, paper, charcoal). Notes
  without one are yellow.
- `date`: `2026-10-21`, or `2026-10-21T16:00` with a time.
- `kind: note`: only for a note whose first line happens to start with `# `, so it isn't read as a document.

Aboard writes frontmatter only when there is something to say. Unknown keys are kept as they are.

### File names

A new item's file is named after its title: the first line of a note, a document's heading, an image's
or a folder's title. Names are cleaned (no `/ \ : * ? " < > |`, at most 60 characters), and a number is
added when a name is taken ("Note 2.md"). **When an item's title changes in Aboard, its file is renamed
to match.** A file renamed outside Aboard keeps its new name until its title changes again.

## Identity: `.aboard/layout.json`

Items need ids that survive renames and moves, and that exist before a file does: a note being typed
in the browser has no name yet. So ids live in the layout, not in the files:

```json
{
  "version": 1,
  "items": {
    "2f6c…": { "path": "Jessica — yoga.md", "x": 158, "y": 450, "w": 210, "h": 170 },
    "folder-91a…": { "path": "School", "x": 860, "y": 248, "w": 240, "h": 240, "color": "#5d636a", "arrange": "free" },
    "7d0e…": { "path": "School/Permission slip.md", "x": 24, "y": 24, "w": 210, "h": 170, "stack": "stack-3b1…" }
  }
}
```

- The order of `items` is the paint order (later entries are drawn on top).
- `x` and `y` are board pixels. For items inside a folder, they are relative to the folder.
- `stack` names the stack a card is clipped into. Every card with the same name is in one pile.
- `color` and `arrange` (`fan` or `free`) belong to folders.

When a file appears that the layout doesn't know, made by a person or an agent outside Aboard, it gets
a new id and is placed in free space. When a known path disappears and a new file with the same content
appears, Aboard treats it as a rename and keeps the item's id and place. Entries whose files are gone are
dropped.

## History: git

- **Every change is a commit with an author.**
  - An agent's tool call becomes one commit by that agent ("Claude Code: added 3 notes").
  - Edits made in the browser are committed by the person after 20 quiet seconds.
  - Changes made outside Aboard are committed as "Outside Aboard" before the next agent call.
  - Commits use the git `user.name` when there is one, otherwise "You".
- **Each reader's place** on each board is a ref, `refs/aboard/seen/<board>/<name>`. `glance` compares that commit with
  `HEAD`: files added or changed (not `.aboard/`) are listed, removed files are reported by their old
  first line, and then the ref moves to `HEAD`. `since` accepts any commit.
- **Undo** within a session is the browser's undo. Older changes can be taken back with `git revert`.
- **Sync** across devices is ordinary git: add a remote, pull and push. Aboard merges what arrives like any
  other outside edit.

## Live updates

The local server (`npm start`) keeps the board in memory for the browser and watches the folder.

- **Writes to disk:** edits from tabs and agents are written a moment later. Only the files that changed
  are touched.
- **Changes from outside:** anything changed on disk by something else (an editor, a shell, `git pull`)
  is read back and merged into open tabs.
- **No server:** the CLI and MCP read the folder, make the change and commit it themselves, under
  `.aboard/lock`.

## Coming from Franklin

On first start, an empty Aboard folder is filled from the Franklin board it replaces: `.franklin/board.json`
in the project if there is one, otherwise the board kept in the browser. Old `tone` colors become note
colors, and pictures are copied in as files.
