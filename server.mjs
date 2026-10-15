import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import {buildEditor} from './scripts/build-editor.mjs';
await buildEditor();
const root = path.dirname(new URL(import.meta.url).pathname);
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.otf':'font/otf','.json':'application/json'};
const server = http.createServer(async (req,res) => {
  try {
    const requested = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if (!['GET','HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
    const relative = requested === '/' ? '/index.html' : requested.startsWith('/assets/') ? '/public'+requested : requested;
    if (!(['/index.html','/src/app.js','/src/model.js','/src/motion.js','/src/spring.js','/src/style.css','/src/notes-toolbar.js','/src/text-editor.js','/src/presentation-motion.js','/src/image-viewer.js','/src/document-view.js','/src/text-editor.css'].includes(relative) || ['/dist/mdx-lite.js','/dist/mdx-lite.css'].includes(relative) || relative.startsWith('/public/assets/'))) {res.writeHead(404).end();return;}
    const file = path.resolve(root,'.'+relative);
    if (!file.startsWith(root+path.sep) || !(await stat(file)).isFile()) throw new Error('not found');
    res.writeHead(200,{'Content-Type':types[path.extname(file)] || 'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
    res.end(req.method==='HEAD' ? undefined : await readFile(file));
  } catch {res.writeHead(404).end('Not found');}
});
server.listen(Number(process.env.PORT || 4173),'127.0.0.1',()=>console.log(`Spatial learning canvas: http://127.0.0.1:${server.address().port}`));
