# Morning upkeep

The scheduled task runs this every morning, and anyone can ask for it ("tidy the board"). It must be safe
to run twice: the second run should change nothing. Sign every call `--as "Morning routine"`.

Nobody is usually watching at this hour, so the CLI works on the board folder (`~/Aboard`) directly and
commits each change. That is expected; people see the result when they open the board, and
`git -C ~/Aboard log` shows what the routine did.

## Steps

1. **Read.** `read_board`. Take today's date from `now`. Find "About this board", the Today, Coming up and
   Lists headings, and the Archive folder (its id from the outline). If the board has no such layout,
   don't build one: do steps 2 and 5 only, and mention it in the report.
2. **Archive the past.** Notes whose `date` is before today (a timed note from earlier today is not past
   yet) go into Archive: `organize_items` with `action: "file"`. Leave notes without a date alone. If
   there is no Archive folder, create one (`organize_items` `action: "folder"`, `title: "Archive"`,
   `color: "graphite"`) from the first past notes.
3. **Bring today forward.** Today's notes that sit under Coming up (or anywhere else) move under Today.
   Use `arrange_items` with `ids` in time order (all-day notes first), `layout: "column"` and
   `place: {"near": <Today id>, "side": "below"}`. Arrange Coming up's notes the same way, by date,
   below its heading.
4. **Rewrite the Today heading.** Set its text to "Today" plus one short line for what matters, for
   example "Jessica yoga 16:00 · Sam swimming 17:30 · bins out". If nothing is planned, write
   "Nothing planned".
5. **Flag, don't fix.** Look for clashes (one person in two places at once), plans that seem to be missing
   a time or a person, and blank notes. Delete blank notes; they are leftovers. For anything else, add
   one `yellow` note, "Heads-up — …", under Today, with the question in plain words. Never change or
   delete someone's note to resolve it. Before adding a heads-up, check that one about the same thing
   isn't already there.
6. **Report.** In a few lines: what moved to the Archive, what is on today, and any heads-up you left.

## Limits

- Don't delete anything except blank notes. Archive instead.
- Don't reword people's notes, except for the Today heading this routine owns.
- If the board refuses a call, read the error, fix the arguments and retry once. Then report it and stop.
