# Agents in this repository

This project is Franklin, a whiteboard that people and agents share on this computer. The board lives in
`.franklin/board.json`, and people see it at http://127.0.0.1:4180 (start it with `npm start`, or
`npm run dev` after code changes).

- **To read or change the board**, follow `.claude/skills/franklin-board/SKILL.md`. The short version: run
  `node scripts/board.mjs read_board --as "<your name>"` first, then use the other tools it lists. MCP
  clients can use `scripts/franklin-mcp.mjs` (stdio) or `http://127.0.0.1:4180/mcp`.
- **To change the code**: `npm run typecheck`, then `npm test`. Design notes are in `docs/`, and the agent
  API is in `docs/agent-api.md`.
