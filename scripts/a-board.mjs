#!/usr/bin/env node
// a-board: the few things files can't say. The board itself is the folder ~/Aboard; read and write it directly.
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
const root = resolve(new URL('..', import.meta.url).pathname);
const dir = resolve(process.env.ABOARD_DIR || join(homedir(), 'Aboard'));

const HELP = {
  '': `a-board — commands for the board in ${dir}

    glance                  what changed since you last looked, what mentions you, who is looking
    wait [--mentioning]     block until something changes (up to 5 minutes), then glance
    place FILE --near FILE  put a file beside another (below it unless --right, --left, --above)
    tidy FILE...            line files up in a row (--column, --grid)
    show FILE...            bring files into the person's view
    commit "what you did"   commit your changes, signed with your name

Every command takes --as NAME (or $ABOARD_AGENT): use the same name each time.
--board A-name works on another board. Add --help to a command for more.`,
  glance: `glance [--board A-name] --as NAME

What changed on the board since NAME last looked: new and changed files, files removed, which files
mention NAME, and whether the person has the board open (and what they're typing in). The first glance
lists everything. The board remembers each name's last look, so you need no memory of your own.`,
  wait: `wait [--mentioning] [--seconds N] [--board A-name] --as NAME

Block until the board changes after your last look, then glance. With --mentioning, only changes to
files that mention NAME count. Gives up after N seconds (default 300, at most 600).`,
  place: `place FILE --near FILE [--below | --right | --left | --above] --as NAME

Move FILE beside the other one, into free space (below it by default). Files inside folders are placed
by their folder.`,
  tidy: `tidy FILE... [--row | --column | --grid] --as NAME

Line the files up next to each other, where they are (a row by default).`,
  show: `show [FILE...] --as NAME

Glide the person's view to the files and select them; with no files, show the whole board. Only when
someone has the board open.`,
  commit: `commit "what you did" --as NAME

Commit every change on the board, signed with NAME ("NAME: what you did"). Do it when you finish.
New files are placed on the board first.`,
};

const argv = process.argv.slice(2), flags = {}, files = [];
for (let index = 0; index < argv.length; index++) {
  const arg = argv[index];
  if (!arg.startsWith('--')) { files.push(arg); continue; }
  const name = arg.slice(2);
  if (['as', 'board', 'near', 'seconds'].includes(name)) flags[name] = argv[++index];
  else flags[name] = true;
}
const verb = files.shift() ?? '';
if (!verb || flags.help || verb === 'help') { console.log(HELP[verb === 'help' ? files[0] ?? '' : verb] ?? HELP['']); process.exit(0); }
if (!(verb in HELP)) { console.error(`Unknown command "${verb}".\n\n${HELP['']}`); process.exit(2); }

let aboard;
try { aboard = await import('../dist/server/a-board.mjs'); }
catch { console.error(`a-board isn't built yet. Run: npm install && npm run build (in ${root})`); process.exit(2); }
const by = flags.as || process.env.ABOARD_AGENT || 'Agent';
const client = aboard.openBoardClient(dir, resolve(root, 'public'), resolve(root, '.franklin'));
const side = ['right', 'left', 'above', 'below'].find(name => flags[name]), layout = ['row', 'column', 'grid'].find(name => flags[name]);
const answer = await aboard.runVerb(client.io(by), verb, {
  files: verb === 'commit' ? [] : files, board: flags.board, near: flags.near, side, layout,
  mentioning: !!flags.mentioning, seconds: flags.seconds ? Number(flags.seconds) : undefined,
  message: verb === 'commit' ? files.join(' ') : undefined,
});
console.log(answer.text);
process.exit(answer.ok ? 0 : 1);
