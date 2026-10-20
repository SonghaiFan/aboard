# Setting up a family board

Do this when the board is empty or still shows the demo (notes titled "Aboard" or "Franklin Board" and
"Shortcuts & Flow", landscape pictures), or when someone asks for a family board. **Ask before clearing a board that
has anyone's real notes.** Clearing the demo is fine.

## 1. Learn the household

Ask (or take from the conversation): who is in the household, and what should each person's color be?
Note colors: yellow, peach, pink, lavender, blue, green, paper, charcoal. Keep `yellow` for shared,
household-wide notes and `paper` for the board's own notes. If nobody answers, choose colors yourself and
write them down on the board, where people can change them.

## 2. Lay it out

Clear the demo with `delete_items` (`contents: "delete"` for its folder). Then add, in one `add_items` call
with `layout: "row"`:

1. **About this board** (`paper`). This note is the board's memory for every agent. Keep it short:

   ```
   About this board
   Family board: plans, school runs, lessons, chores.
   Colors: Jessica pink · Sam blue · Mum green · Dad peach · everyone yellow
   Today's plans sit under "Today"; later ones under "Coming up".
   Agents tidy it every morning: past days go to the Archive folder.
   ```

2. **Today** (`charcoal`): a heading note. Its text is "Today", plus a one-line summary that the morning
   routine rewrites.
3. **Coming up** (`charcoal`): a heading note for the next seven days.
4. **Lists** (`charcoal`): a heading for undated, ongoing things, such as shopping or chores.
5. **Archive**: a folder (`graphite`) for past notes.

## 3. Fill it

Put each known plan in its own dated note, in the person's color: under Today if it is today
(`place: {"near": <Today id>, "side": "below"}`), otherwise under Coming up. Undated, ongoing things go
under Lists. Finish with `show_items` if someone is watching.

From then on, keep the layout: new dated notes go under Today or Coming up, and lists go under Lists. Read
"About this board" first every time; people may change it, and it wins over this file.
