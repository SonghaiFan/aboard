#!/usr/bin/env node
// a-board over MCP (stdio), for clients without a shell: read and write the board's files, glance, wait, show.
// Agents with a shell don't need it: the board is the folder ~/Aboard, and scripts/a-board.mjs has the rest.
//   { "mcpServers": { "a-board": { "command": "node", "args": ["/path/to/this/repo/scripts/a-board-mcp.mjs"] } } }
// Changes are signed with the client's name; ABOARD_AGENT in the server's env signs as someone else.
import { createInterface } from 'node:readline';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
const root = resolve(new URL('..', import.meta.url).pathname);
const dir = resolve(process.env.ABOARD_DIR || join(homedir(), 'Aboard'));
let aboard;
try { aboard = await import('../dist/server/a-board.mjs'); }
catch { console.error(`a-board isn't built yet. Run: npm install && npm run build (in ${root})`); process.exit(1); }
const { createMcpDispatcher, openBoardClient, runVerb, mcpCall, mcpTools, mcpInstructions, SERVER_INFO } = aboard;
const client = openBoardClient(dir, resolve(root, 'public'), resolve(root, '.franklin'));
const dispatch = createMcpDispatcher({ info: { ...SERVER_INFO, name: 'a-board' }, instructions: mcpInstructions, tools: mcpTools, async callTool(name, args, agent) {
  const { verb, args: input } = mcpCall(name, args ?? {}), answer = await runVerb(client.io(process.env.ABOARD_AGENT || agent), verb, input);
  return { content: [{ type: 'text', text: answer.text }], ...(answer.ok ? {} : { isError: true }) };
} });
const session = {}, write = message => process.stdout.write(`${JSON.stringify(message)}\n`);
createInterface({ input: process.stdin }).on('line', async line => {
  if (!line.trim()) return;
  let message;
  try { message = JSON.parse(line); } catch { write({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); return; }
  const answers = (await Promise.all((Array.isArray(message) ? message : [message]).map(entry => dispatch(entry, session)))).filter(Boolean);
  if (answers.length) write(Array.isArray(message) ? answers : answers[0]);
});
