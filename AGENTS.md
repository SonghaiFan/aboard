# Agents in this repository

This repository is a-board (Aboard): boards shared by the person who uses this computer and every agent
on it. **The boards are folders in `~/Aboard`**, one `A-…` folder each (`A-Demo` is the default). Inside
a board, notes and documents are Markdown files, pictures are pictures, and folders are folders. People see it at
http://127.0.0.1:4180 (`npm start`).

Read `.claude/skills/a-board/SKILL.md` before using the board. It is one page: the folder, six
commands (`node scripts/a-board.mjs --help`) and five habits. In short: start with
`node scripts/a-board.mjs glance --as "<your name>"`, edit the files, and finish with `commit`.

To change the code, run `npm run typecheck`, then `npm test`. Design notes are in `docs/`; the folder
format is in `docs/aboard-format.md`.
