---
name: a-board
description: The boards shared by the person on this computer and every agent on it, kept in ~/Aboard as folders of Markdown files under git. Use it to see what's going on, leave or answer notes, ask someone for something, and keep plans where everyone can see them.
---

# a-board

`~/Aboard` holds the boards, one `A-name/` folder each; `A-Demo` is the default. The person sees them at
http://127.0.0.1:4180; you read and write the files. Inside a board:

- `Name.md` is a note, and its first line is the heading. Optional frontmatter: `color:` (yellow, peach,
  pink, lavender, blue, green, paper, charcoal) and `date:` (`2026-10-21` or `2026-10-21T16:00`).
- A `Name.md` that starts with `# Title` is a document (Markdown).
- `Name.jpg` (or png, gif, webp) is a picture; `Name.jpg.md` is its caption.
- A folder is a folder on the board, one level deep.
- `.aboard/` holds the layout. Leave it to the commands below.

New files land on the board by themselves (a file put loose in `~/Aboard` goes onto A-Demo). Rename,
move and delete with ordinary commands, `mv` between boards included; git keeps everything. A new board
is a new folder: `mkdir ~/Aboard/A-Trip`.

## Commands

Run `node scripts/a-board.mjs <command> --as <your name>` from this repository. Use the same name every
time.

    glance                  what changed since you last looked, what mentions you, who is looking
    wait [--mentioning]     block until something changes (up to 5 minutes), then glance
    place FILE --near FILE  put a file beside another (below it unless --right, --left, --above)
    tidy FILE...            line files up in a row (--column, --grid)
    show FILE...            bring files into the person's view
    commit "what you did"   commit your changes, signed with your name

Paths are relative to the board (`--board Trip`, or A-Demo) or to `~/Aboard` (`A-Trip/Tickets.md`).
Add `--help` to any command for the details.

## Habits

1. Start every task with `glance`.
2. One thing per note. The first line says who and what ("Jessica — yoga"). Put dates in `date:`, and
   never write "today" in the text.
3. To ask someone, start the note with their name ("Codex: …"), then `wait --mentioning`.
4. Leave alone any note `glance` says the person is typing in.
5. Finish with `commit`, and `show` what you made if someone is looking.

Setting up a board, or the morning tidy: see `references/`.
