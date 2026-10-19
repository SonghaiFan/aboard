import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
const root = resolve(new URL('..', import.meta.url).pathname);
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.otf': 'font/otf', '.json': 'application/json' };
const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>Franklin Board — React Library</title><link rel="stylesheet" href="/dist/playground/main.css"></head><body><div id="root"></div><script type="module" src="/dist/playground/main.js"></script></body></html>';
http.createServer(async (req, res) => {
  try {
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }).end(req.method === 'HEAD' ? undefined : html); return; }
    let relative = pathname;
    if (pathname === '/legacy/' || pathname === '/legacy') {
      const legacy = (await readFile(resolve(root, 'index.html'), 'utf8')).replace('<head>', '<head><base href="/">');
      res.writeHead(200, { 'Content-Type': 'text/html' }).end(req.method === 'HEAD' ? undefined : legacy); return;
    }
    if (relative.startsWith('/assets/')) relative = '/public' + relative;
    if (!['/dist/', '/src/', '/public/assets/'].some(prefix => relative.startsWith(prefix))) { res.writeHead(404).end(); return; }
    const file = resolve(root, '.' + relative);
    if (!file.startsWith(root + '/') || !(await stat(file)).isFile()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(req.method === 'HEAD' ? undefined : await readFile(file));
  } catch { res.writeHead(404).end(); }
}).listen(Number(process.env.PORT || 4180), '127.0.0.1', () => console.log(`Library: http://127.0.0.1:${process.env.PORT || 4180} · Legacy: /legacy/`));
