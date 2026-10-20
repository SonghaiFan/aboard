import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
const root = resolve(new URL('..', import.meta.url).pathname);
const port = Number(process.env.PORT || 4180);
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.otf': 'font/otf', '.json': 'application/json' };
const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="/assets/franklin.svg" type="image/svg+xml"><link rel="icon" href="/assets/favicon.png" type="image/png" sizes="32x32"><link rel="apple-touch-icon" href="/assets/apple-touch-icon.png"><meta name="theme-color" content="#eceeef"><meta name="description" content="Franklin: a free online whiteboard. No sign-in; everything stays in your browser."><title>Franklin — free online whiteboard</title><link rel="stylesheet" href="/dist/playground/main.css"></head><body><div id="root"></div><script type="module" src="/dist/playground/main.js"></script></body></html>';
// The shared board on this computer: board file, live sync for tabs, agent API and MCP (see docs/agent-api.md).
const { createBoardHost } = await import('../dist/server/franklin.mjs');
const origin = `http://127.0.0.1:${port}`;
const board = await createBoardHost({ dir: resolve(process.env.FRANKLIN_BOARD_DIR || resolve(root, '.franklin')), publicDir: resolve(root, 'public'), origins: [origin, `http://localhost:${port}`] });
const server = http.createServer(async (req, res) => {
  try {
    if (await board.handle(req, res)) return;
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }).end(req.method === 'HEAD' ? undefined : html); return; }
    let relative = pathname;
    if (relative.startsWith('/assets/')) relative = '/public' + relative;
    if (!['/dist/', '/public/assets/'].some(prefix => relative.startsWith(prefix))) { res.writeHead(404).end(); return; }
    const file = resolve(root, '.' + relative);
    if (!file.startsWith(root + '/') || !(await stat(file)).isFile()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(req.method === 'HEAD' ? undefined : await readFile(file));
  } catch { if (!res.headersSent) res.writeHead(404).end(); }
}).listen(port, '127.0.0.1', async () => {
  await board.announce(origin);
  console.log(`Franklin: ${origin}  ·  agents: ${origin}/mcp (MCP), ${origin}/agent (HTTP), node scripts/board.mjs (CLI)`);
});
let closing = false;
const stop = async () => { if (closing) return; closing = true; server.close(); await board.close().catch(() => {}); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
