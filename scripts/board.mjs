#!/usr/bin/env node
// The shared Franklin board from the command line, for agents and scripts.
//
//   node scripts/board.mjs                         what the board is, and its tools
//   node scripts/board.mjs help add_items          one tool's arguments (JSON Schema)
//   node scripts/board.mjs read_board              call a tool; arguments are JSON:
//   node scripts/board.mjs add_items '{"items":[{"kind":"note","text":"Swim kit","date":"2026-10-21"}]}'
//   node scripts/board.mjs add_items - < args.json  (arguments from stdin)
//
// Options: --as "Name" signs changes (default $FRANKLIN_AGENT or "Agent"); --json prints the raw result.
// Goes through the running board server when there is one, so changes appear live; otherwise edits
// .franklin/board.json directly ($FRANKLIN_BOARD_DIR moves it). Exit status 1 when the board refused.
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const root = resolve(new URL('..', import.meta.url).pathname);
const dir = resolve(process.env.FRANKLIN_BOARD_DIR || resolve(root, '.franklin'));
let franklin;
try { franklin = await import('../dist/server/franklin.mjs'); }
catch { console.error(`Franklin isn't built yet. Run: npm install && npm run build (in ${root})`); process.exit(2); }
const { tools, instructions, openBoardClient } = franklin;

const args = process.argv.slice(2), flag = name => { const index = args.indexOf(name); if (index < 0) return undefined; const [, value] = args.splice(index, 2); return value ?? ''; };
const by = flag('--as') || process.env.FRANKLIN_AGENT || 'Agent', raw = args.includes('--json') ? (args.splice(args.indexOf('--json'), 1), true) : false;
const [tool, input] = args;
const client = openBoardClient(dir, resolve(root, 'public'));

if (!tool || tool === 'help' && !input) {
  const live = await client.server();
  console.log(`${instructions}\n\nBoard: ${join(dir, 'board.json')} — ${live ? `live at ${live}` : 'no server running; calls edit the file directly'}\n\nTools (node scripts/board.mjs help <tool> for arguments):`);
  for (const entry of tools) console.log(`  ${entry.name.padEnd(15)}${entry.description.split('. ')[0]}.`);
  process.exit(0);
}
if (tool === 'help') {
  const entry = tools.find(entry => entry.name === input);
  if (!entry) { console.error(`No tool "${input}". Tools: ${tools.map(entry => entry.name).join(', ')}`); process.exit(2); }
  console.log(`${entry.name}: ${entry.description}\n\n${JSON.stringify(entry.inputSchema, null, 2)}`);
  process.exit(0);
}
if (!tools.some(entry => entry.name === tool)) { console.error(`No tool "${tool}". Tools: ${tools.map(entry => entry.name).join(', ')}`); process.exit(2); }
let parsed = {};
try {
  const source = input === '-' ? await new Promise(done => { let text = ''; process.stdin.on('data', chunk => text += chunk).on('end', () => done(text)); }) : input;
  parsed = source?.trim() ? JSON.parse(source) : {};
} catch (error) { console.error(`Arguments must be JSON: ${error.message}`); process.exit(2); }

const result = await client.call(tool, parsed, by);
if (raw) console.log(JSON.stringify(result, null, 2));
else {
  let folder;
  for (const block of result.content) {
    if (block.type === 'text') { console.log(block.text); continue; }
    // Pictures go to files an agent can open.
    folder ??= await mkdtemp(join(tmpdir(), 'franklin-'));
    const file = join(folder, `picture-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${block.mimeType.split('/')[1].replace('jpeg', 'jpg')}`);
    await writeFile(file, Buffer.from(block.data, 'base64'));
    console.log(`(saved to ${file})`);
  }
}
process.exit(result.isError ? 1 : 0);
