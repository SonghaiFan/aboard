#!/usr/bin/env node
// Aboard's MCP server over stdio, for any client that launches a command:
//   { "mcpServers": { "aboard": { "command": "node", "args": ["/path/to/this/repo/scripts/aboard-mcp.mjs"] } } }
// Tool calls go to the running Aboard server when there is one (changes appear live in the browser),
// otherwise straight to the board folder (~/Aboard, or $ABOARD_DIR). HTTP clients can use http://127.0.0.1:4180/mcp.
// Changes are signed with the client's name; set ABOARD_AGENT in the server's env to sign as someone else
// (two agents from one client then keep their own place for glance).
import { createInterface } from 'node:readline';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
const root = resolve(new URL('..', import.meta.url).pathname);
const dir = resolve(process.env.ABOARD_DIR || join(homedir(), 'Aboard')), legacy = resolve(root, '.franklin');
let aboard;
try { aboard = await import('../dist/server/aboard.mjs'); }
catch { console.error(`Aboard isn't built yet. Run: npm install && npm run build (in ${root})`); process.exit(1); }
const { createMcpDispatcher, openBoardClient, instructions, tools, SERVER_INFO } = aboard;
const client = openBoardClient(dir, resolve(root, 'public'), legacy);
const dispatch = createMcpDispatcher({ info: SERVER_INFO, instructions, tools, callTool: (name, args, agent) => client.call(name, args, process.env.ABOARD_AGENT || agent) });
const session = {}, write = message => process.stdout.write(`${JSON.stringify(message)}\n`);
createInterface({ input: process.stdin }).on('line', async line => {
  if (!line.trim()) return;
  let message;
  try { message = JSON.parse(line); } catch { write({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); return; }
  const answers = (await Promise.all((Array.isArray(message) ? message : [message]).map(entry => dispatch(entry, session)))).filter(Boolean);
  if (answers.length) write(Array.isArray(message) ? answers : answers[0]);
});
