# Setting up a family board

The family board is its own board, A-Family: `mkdir ~/Aboard/A-Family` (or "New board" in the app),
then pass `--board Family` to the commands. Paths below are inside `~/Aboard/A-Family/`.

Do this when the board is empty or still shows the demo (notes "Aboard" or "Franklin Board" and
"Shortcuts & Flow", landscape pictures), or when someone asks for it. Ask before deleting anyone's real
notes; deleting the demo is fine (`git rm` the demo files, or plain `rm`).

1. **Ask who is in the household** and give each person a note color (yellow, peach, pink, lavender,
   blue, green, paper, charcoal). Keep yellow for everyone and paper for the board's own notes.
2. **Write the board's own notes:**
   - `About this board.md`, with `color: paper`. Say who is who ("Jessica pink · Sam blue · everyone
     yellow"), and that dated plans live under Today and Coming up, and past ones in `Archive/`.
   - `Today.md`, `Coming up.md` and `Lists.md`, each with `color: charcoal`. These are headings.
   - Make an `Archive/` folder.
   Then `tidy About\ this\ board.md Today.md Coming\ up.md Lists.md --row`.
3. **Add each known plan as its own note**, in the person's color, with a `date:`. Then
   `place` it `--near Today.md` or `--near "Coming up.md"`; undated things go `--near Lists.md`.
4. **Finish:** `commit "Set up the family board"`, and `show` it if someone is looking.

From then on, "About this board" is the source of truth: read it, and follow it if people change it.
