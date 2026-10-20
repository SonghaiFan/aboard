#!/usr/bin/env node
// Franklin's MCP server over stdio, for clients that launch a command (Claude Desktop, Cursor, …):
//   { "mcpServers": { "franklin": { "command": "node", "args": ["/path/to/franklin-board/scripts/franklin-mcp.mjs"] } } }
// Tool calls go to the running board server when there is one (changes appear live in the browser),
// otherwise straight to .franklin/board.json. Clients that speak HTTP can use http://127.0.0.1:4180/mcp instead.
// Changes are signed with the client's name; set FRANKLIN_AGENT in the server's env to sign as someone else
// (two agents from one client then keep their own place for glance).
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
const root = resolve(new URL('..', import.meta.url).pathname);
const dir = resolve(process.env.FRANKLIN_BOARD_DIR || resolve(root, '.franklin'));
let franklin;
try { franklin = await import('../dist/server/franklin.mjs'); }
catch { console.error(`Franklin isn't built yet. Run: npm install && npm run build (in ${root})`); process.exit(1); }
const { createMcpDispatcher, openBoardClient, instructions, tools, SERVER_INFO } = franklin;
const client = openBoardClient(dir, resolve(root, 'public'));
const dispatch = createMcpDispatcher({ info: SERVER_INFO, instructions, tools, callTool: (name, args, agent) => client.call(name, args, process.env.FRANKLIN_AGENT || agent) });
const session = {}, write = message => process.stdout.write(`${JSON.stringify(message)}\n`);
createInterface({ input: process.stdin }).on('line', async line => {
  if (!line.trim()) return;
  let message;
  try { message = JSON.parse(line); } catch { write({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); return; }
  const answers = (await Promise.all((Array.isArray(message) ? message : [message]).map(entry => dispatch(entry, session)))).filter(Boolean);
  if (answers.length) write(Array.isArray(message) ? answers : answers[0]);
});
