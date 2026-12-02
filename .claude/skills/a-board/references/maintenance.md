# Morning upkeep

Run by the scheduled task, or when someone asks to tidy the board. Sign every command
`--as "Morning routine"`. It must be safe to run twice.

1. `glance`, then read `About this board.md`, `Today.md`, `Coming up.md` and the dated notes
   (`grep -l '^date:' ~/Aboard/A-Family/*.md`). The family board is A-Family; pass `--board Family` to
   every command. If there is no A-Family board, report that and stop. Take today's date from glance. If the board has no
   Today / Coming up layout, don't build one: do steps 2 and 5 only.
2. **Archive the past.** Move notes whose `date` is before today into the archive:
   `mv ~/Aboard/A-Family/"Old plan.md" ~/Aboard/A-Family/Archive/`. Undated notes stay.
3. **Bring today forward.** `tidy` today's notes in time order with `--column`, then `place` the first
   one `--near Today.md`. Do the same for Coming up.
4. **Rewrite `Today.md`:** keep its first line "Today" and write one short line under it, such as
   "Jessica yoga 16:00 · Sam swimming 17:30 · bins out", or "Nothing planned".
5. **Flag, don't fix.** Delete blank notes. For a clash, or a plan missing a time or a person, write
   one yellow `Heads-up — ….md` note near Today, unless one about the same thing is already there.
   Never edit or delete someone's note to resolve it.
6. **Finish:** `commit "Morning upkeep"`, then report in a few lines what was archived, what is on
   today, and any heads-up you left.
