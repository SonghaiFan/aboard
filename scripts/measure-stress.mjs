// Frame-time measurements for the whiteboard's dev-only stress mode (/?stress=N).
// Needs a visible Chrome window: a hidden or occluded page pauses requestAnimationFrame.
//   npm run build && PLAYWRIGHT=/path/to/playwright-core OUT=dir node scripts/measure-stress.mjs [scenario...]
// Scenarios: sizes (default), images, storage, profile. Starts its own server; results go to OUT/stress-<scenarios>.json.
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core');
const port = process.env.PORT || 4187, base = `http://127.0.0.1:${port}`, sizes = (process.env.SIZES || '100,500,1000,2000').split(',').map(Number);
const out = process.env.OUT || '.', wanted = process.argv.slice(2).length ? process.argv.slice(2) : ['sizes'];
const log = (...args) => console.error(new Date().toISOString().slice(11, 19), ...args);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const server = spawn(process.execPath, [new URL('./serve-library.mjs', import.meta.url).pathname], { env: { ...process.env, PORT: port }, stdio: 'ignore' });
process.on('exit', () => server.kill());
await sleep(500);

const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--window-size=1440,960', '--window-position=40,40', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
const context = await browser.newContext({ viewport: null });
const page = await context.newPage();
page.on('pageerror', error => log('pageerror', error.message));
// BUNDLE=/path/main.js swaps in another build of the playground (e.g. production React) without touching dist/.
if (process.env.BUNDLE) await page.route('**/dist/playground/main.js', route => route.fulfill({ path: process.env.BUNDLE, contentType: 'text/javascript' }));
await context.addInitScript(() => {
  // rAF sampler + long-animation-frame attribution, started and stopped around each interaction.
  const state = window.__measure = { frames: [], loafs: [], running: 0, mark: null };
  const loop = run => { const tick = time => { if (state.running !== run) return; state.frames.push(time); requestAnimationFrame(tick); }; requestAnimationFrame(tick); };
  state.start = () => { state.frames = []; state.loafs = []; state.mark = null; loop(++state.running); };
  state.stop = () => { state.running++; return { frames: state.frames, loafs: state.loafs, mark: state.mark }; };
  try { new PerformanceObserver(list => { if (state.running) for (const entry of list.getEntries()) state.loafs.push({ start: entry.startTime, duration: entry.duration, blocking: entry.blockingDuration, render: entry.renderStart ? entry.startTime + entry.duration - entry.renderStart : 0, style: entry.styleAndLayoutStart ? entry.startTime + entry.duration - entry.styleAndLayoutStart : 0, scripts: entry.scripts.map(script => ({ name: script.sourceFunctionName || script.invoker, url: (script.sourceURL || '').split('/').pop(), line: script.sourceLine ?? script.sourceCharPosition, duration: script.duration, forcedLayout: script.forcedStyleAndLayoutDuration })) }); }).observe({ type: 'long-animation-frame', buffered: false }); } catch {}
});

const quantile = (values, q) => { if (!values.length) return 0; const sorted = [...values].sort((a, b) => a - b); return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]; };
const round = value => Math.round(value * 10) / 10;
let interval = 1000 / 60;
/** With a mark (pointer release), frame stats cover the gesture before it and `release` is the longest frame after it. */
function summarise({ frames, loafs, mark }) {
  let release;
  if (mark !== null) {
    const after = frames.filter(time => time >= mark), last = frames.filter(time => time < mark).at(-1) ?? mark;
    release = { frame: round(Math.max(0, ...after.map((time, index) => time - (index ? after[index - 1] : last)))), loaf: round(Math.max(0, ...loafs.filter(loaf => loaf.start + loaf.duration >= mark).map(loaf => loaf.duration))) };
    frames = frames.filter(time => time < mark); loafs = loafs.filter(loaf => loaf.start + loaf.duration < mark);
  }
  const deltas = frames.slice(1).map((time, index) => time - frames[index]);
  const missed = deltas.reduce((sum, delta) => sum + Math.max(0, Math.round(delta / interval) - 1), 0);
  const scripts = new Map();
  for (const loaf of loafs) for (const script of loaf.scripts) { const key = `${script.name} ${script.url}:${script.line}`; scripts.set(key, (scripts.get(key) ?? 0) + script.duration); }
  return { frames: deltas.length, p50: round(quantile(deltas, .5)), p95: round(quantile(deltas, .95)), max: round(Math.max(0, ...deltas)), over16: deltas.filter(delta => delta > 16.7).length, dropped: missed,
    droppedPct: round(missed / Math.max(1, deltas.length + missed) * 100), loafs: loafs.length, loafMax: round(Math.max(0, ...loafs.map(loaf => loaf.duration))), loafRender: round(loafs.reduce((sum, loaf) => sum + loaf.render, 0)),
    topScripts: [...scripts].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([key, ms]) => `${key} ${round(ms)}ms`), ...(release && { release }) };
}
const measure = async (action, tail = 600) => { await page.evaluate(() => window.__measure.start()); await action(); await sleep(tail); return summarise(await page.evaluate(() => window.__measure.stop())); };
const box = id => page.evaluate(id => { const rect = document.querySelector(`[data-board-item="${CSS.escape(id)}"]`)?.getBoundingClientRect(); return rect && { x: rect.x, y: rect.y, width: rect.width, height: rect.height }; }, id);
async function dragPath(id, offset = { x: 30, y: 30 }) {
  const rect = await box(id), x = rect.x + offset.x, y = rect.y + offset.y;
  await page.mouse.move(x, y); await page.mouse.down();
  for (let step = 1; step <= 120; step++) { const t = step / 120 * Math.PI * 2; await page.mouse.move(x + Math.sin(t) * 220, y + (1 - Math.cos(t)) * 120); await sleep(14); }
  await page.evaluate(() => { window.__measure.mark = performance.now(); }); await page.mouse.up();
}
async function wheel(count, dx, dy, modifier) {
  const center = await page.evaluate(() => ({ x: innerWidth / 2, y: innerHeight / 2 + 40 }));
  await page.mouse.move(center.x, center.y); if (modifier) await page.keyboard.down(modifier);
  for (let i = 0; i < count; i++) { const sign = i < count / 2 ? 1 : -1; await page.mouse.wheel(dx * sign, dy * sign); await sleep(14); }
  if (modifier) await page.keyboard.up(modifier);
}
const resetCamera = async () => { await page.evaluate(() => window.__stress.camera.setCamera({ x: 0, y: 0, zoom: 1 })); await sleep(300); };
/** Loose cards (no folder, no stack) whose whole rect is inside the viewport. */
const visibleLoose = (type, limit) => page.evaluate(({ type, limit }) => {
  const { board } = window.__stress, top = 60, bottom = innerHeight - 10;
  return board.getSnapshot().document.items.filter(item => !item.folderId && !item.stackId && item.kind !== 'folder' && (!type || item.type === type)).filter(item => {
    const rect = document.querySelector(`[data-board-item="${CSS.escape(item.id)}"]`).getBoundingClientRect();
    return rect.left > 10 && rect.right < innerWidth - 10 && rect.top > top && rect.bottom < bottom;
  }).slice(0, limit).map(item => item.id);
}, { type, limit });
const firstVisible = kind => page.evaluate(kind => {
  const { board } = window.__stress, items = board.getSnapshot().document.items;
  const candidates = kind === 'folder' ? items.filter(item => item.kind === 'folder') : [...new Set(items.filter(item => item.stackId && !item.folderId).map(item => item.stackId))].map(id => items.filter(item => item.stackId === id).at(-1));
  for (const item of candidates) { const rect = document.querySelector(`[data-board-item="${CSS.escape(item.id)}"]`).getBoundingClientRect(); if (rect.left > 300 && rect.right < innerWidth - 300 && rect.top > 200 && rect.bottom < innerHeight - 250) return item.id; }
  return null;
}, kind);
/** Pan so that a folder/stack sits in the middle of the window, then return its id. */
async function centre(kind) {
  const id = await page.evaluate(kind => { const items = window.__stress.board.getSnapshot().document.items; return kind === 'folder' ? items.find(item => item.kind === 'folder')?.id : items.find(item => item.stackId && !item.folderId)?.id; }, kind);
  if (!id) return null;
  const rect = await box(id); await page.evaluate(({ dx, dy }) => { const camera = window.__stress.camera.getCamera(); window.__stress.camera.setCamera({ ...camera, x: camera.x + dx, y: camera.y + dy }); }, { dx: innerWidthHalf - rect.x - rect.width / 2, dy: innerHeightHalf - rect.y - rect.height / 2 });
  await sleep(300); return firstVisible(kind);
}
let innerWidthHalf = 720, innerHeightHalf = 480;
async function open(query) {
  await page.goto(`${base}/?${query}`); await page.bringToFront();
  await page.waitForFunction(() => window.__stress?.painted, null, { timeout: 180000, polling: 200 });
  const result = await page.evaluate(() => { const s = window.__stress; return { seed: s.seeded - s.started, mount: s.mounted - s.seeded, paint: s.painted - s.seeded, fromNavigation: s.painted, items: s.board.getSnapshot().document.items.length, dom: document.getElementsByTagName('*').length, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null }; });
  ({ innerWidthHalf, innerHeightHalf } = await page.evaluate(() => ({ innerWidthHalf: innerWidth / 2, innerHeightHalf: innerHeight / 2 + 20 })));
  await sleep(800); return result;
}
/** Ten programmatic moves: synchronous store+save cost, time to the next painted frame, and the save split. */
async function commits(id) {
  return page.evaluate(async id => {
    const { board, saves } = window.__stress, rows = [];
    for (let i = 0; i < 10; i++) {
      const item = board.getSnapshot().document.items.find(item => item.id === id), before = saves.length, t0 = performance.now();
      board.moveMany({ [id]: { x: item.x + (i % 2 ? -12 : 12), y: item.y } });
      const sync = performance.now() - t0; await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const save = saves[before]; rows.push({ sync, frame: performance.now() - t0, stringify: save?.stringify ?? 0, setItem: save?.setItem ?? 0, bytes: save?.bytes ?? 0, ok: save?.ok ?? null });
      await new Promise(resolve => setTimeout(resolve, 60));
    }
    const median = key => rows.map(row => row[key]).sort((a, b) => a - b)[5];
    return { sync: median('sync'), toFrame: median('frame'), stringify: median('stringify'), setItem: median('setItem'), bytes: rows[0].bytes, ok: rows.every(row => row.ok !== false) };
  }, id);
}
async function interactions(label) {
  const result = {};
  await resetCamera();
  const [single] = await visibleLoose('sticky', 1);
  log(label, 'drag one', single); result.dragOne = await measure(() => dragPath(single));
  let ten = await visibleLoose(null, 10);
  if (ten.length < 10) { await page.evaluate(() => window.__stress.camera.setCamera({ x: 0, y: 0, zoom: .7 })); await sleep(300); ten = await visibleLoose(null, 10); }
  await page.evaluate(ids => window.__stress.board.selectMany(ids), ten); await sleep(300);
  log(label, 'drag ten', ten.length); result.dragTen = await measure(() => dragPath(ten[0]));
  await page.evaluate(() => window.__stress.board.select(null)); await resetCamera();
  log(label, 'wheel pan'); result.wheelPan = await measure(() => wheel(120, 6, 9));
  await resetCamera();
  log(label, 'ctrl zoom'); result.ctrlZoom = await measure(() => wheel(80, 0, 6, 'Control'));
  await page.evaluate(() => window.__stress.camera.fitView()); await sleep(1200);
  result.fitZoom = await page.evaluate(() => window.__stress.camera.getCamera().zoom);
  log(label, 'pan zoomed out'); result.wheelPanAll = await measure(() => wheel(120, 6, 9));
  await resetCamera();
  for (const kind of ['folder', 'stack']) {
    const id = await centre(kind); if (!id) { log(label, 'no', kind); continue; }
    const rect = await box(id), x = rect.x + rect.width / 2, y = rect.y + (kind === 'folder' ? 40 : rect.height / 2);
    log(label, 'open', kind, id);
    result[`${kind}Open`] = await measure(async () => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); }, 1200);
    result[`${kind}Close`] = await measure(async () => { await page.keyboard.press('Escape'); }, 1200);
    await resetCamera();
  }
  const [target] = await visibleLoose('sticky', 1); result.commit = await commits(target);
  return result;
}

const save = () => writeFile(`${out}/stress-${wanted.join("-")}${process.env.BUNDLE ? "-bundle" : ""}.json`, JSON.stringify(results, null, 2));
const results = { when: new Date().toISOString(), userAgent: await page.evaluate(() => navigator.userAgent) };
await page.goto(`${base}/?stress=10`); await page.bringToFront(); await page.waitForFunction(() => window.__stress?.painted);
await sleep(500);
const idle = await page.evaluate(async () => { const frames = []; await new Promise(resolve => { const tick = time => { frames.push(time); frames.length < 121 ? requestAnimationFrame(tick) : resolve(); }; requestAnimationFrame(tick); }); return frames.slice(1).map((time, index) => time - frames[index]); });
interval = quantile(idle, .5); results.refreshMs = round(interval); results.viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio }));
log('frame interval', results.refreshMs, results.viewport);

if (wanted.includes('sizes')) {
  results.sizes = {};
  for (const n of sizes) { log('N =', n); const mount = await open(`stress=${n}`); results.sizes[n] = { mount, ...await interactions(`N${n}`) }; await save(); log(JSON.stringify(results.sizes[n].mount), JSON.stringify(results.sizes[n].commit)); }
}
if (wanted.includes('images')) {
  results.images = {};
  for (const [n, k] of (process.env.IMAGES || '500:5,500:20').split(',').map(pair => pair.split(':').map(Number))) {
    log('images', n, k); const mount = await open(`stress=${n}&images=${k}`); results.images[`${n}:${k}`] = { mount, ...await interactions(`N${n}img${k}`) }; await save();
  }
}
if (wanted.includes('storage')) {
  // Real save path: insert generated photos one at a time; each insert commits and saves.
  await open('stress=100');
  results.storage = {};
  for (const type of ['image/png', 'image/jpeg']) results.storage[type] = await page.evaluate(async type => {
    const { board, saves, makePhoto, imageItem } = window.__stress, rows = [], first = board.getSnapshot().document.items.length;
    for (let i = 0; i < 30; i++) {
      const src = makePhoto(1000 + i, 1600, 1200, type), before = saves.length;
      board.insert([imageItem(`photo-${type.length}-${i}`, 100 + i * 30, 100, src, i)]);
      const save = saves[before]; rows.push({ images: i + 1, imageBytes: src.length, documentBytes: save.bytes, ok: save.ok, stringify: save.stringify, setItem: save.setItem });
      if (!save.ok) break;
    }
    board.remove(board.getSnapshot().document.items.slice(first).map(item => item.id), 'delete');
    return rows;
  }, type);
  results.storage.quota = await page.evaluate(() => { localStorage.removeItem('franklin-quota-probe'); let size = 1 << 20, total = 0; const chunk = n => 'x'.repeat(n); const keys = []; while (size >= 1024) { try { const key = `franklin-quota-probe-${keys.length}`; localStorage.setItem(key, chunk(size)); keys.push(key); total += size; } catch { size >>= 1; } } keys.forEach(key => localStorage.removeItem(key)); return total; });
}
if (wanted.includes('experiments')) {
  // Diagnosis only (CSS injected by the harness, no library change): which cost goes away when one suspect is switched off?
  const n = Number(process.env.PROFILE_N || 2000); results.experiments = { n };
  const variants = { baseline: '', worldLayer: '.fboard-world { will-change: transform; }', noShadows: '.fboard-item, .fboard-folder-lid, .fboard-folder-back { box-shadow: none !important; transition: none !important; }', noVeil: '.fboard-scrim { -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }' };
  for (const [name, css] of Object.entries(variants)) {
    await open(`stress=${n}`); if (css) await page.addStyleTag({ content: css }); await resetCamera();
    const row = results.experiments[name] = {};
    row.wheelPan = await measure(() => wheel(120, 6, 9));
    await resetCamera(); const [single] = await visibleLoose('sticky', 1);
    row.dragOne = await measure(() => dragPath(single));
    if (name === 'baseline') { await resetCamera(); await page.keyboard.down('Alt'); row.dragOneNoSnap = await measure(() => dragPath(single)); await page.keyboard.up('Alt'); }
    await resetCamera();
    const id = await centre('stack'), rect = await box(id);
    row.stackOpen = await measure(async () => { await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2); }, 1200);
    row.stackClose = await measure(() => page.keyboard.press('Escape'), 1200);
    log('experiment', name, row.wheelPan.p95, row.stackOpen.dropped);
  }
  // What a single-card drag writes to the DOM each frame, outside the dragged card itself.
  await open(`stress=${n}`); await resetCamera();
  const [id] = await visibleLoose('sticky', 1);
  await page.evaluate(id => { const counts = window.__mutations = {}; window.__observer = new MutationObserver(list => { for (const m of list) { if (m.target.closest?.(`[data-board-item="${id}"]`)) continue; const key = `${m.type} ${m.attributeName ?? ''} on ${m.target.className || m.target.nodeName}`; counts[key] = (counts[key] ?? 0) + 1; } }); window.__observer.observe(document.body, { attributes: true, childList: true, subtree: true }); }, id);
  await dragPath(id); await sleep(300);
  results.experiments.dragMutations = await page.evaluate(() => { window.__observer.disconnect(); return Object.entries(window.__mutations).sort((a, b) => b[1] - a[1]).slice(0, 12); });
  await save();
}
if (wanted.includes('profile')) {
  const n = Number(process.env.PROFILE_N || 2000), scenario = process.env.PROFILE_SCENARIO || 'dragOne';
  await open(`stress=${n}`); await resetCamera();
  const run = async () => {
    if (scenario === 'dragOne') { const [id] = await visibleLoose('sticky', 1); await dragPath(id); }
    else if (scenario === 'dragTen') { const ids = await visibleLoose(null, 10); await page.evaluate(ids => window.__stress.board.selectMany(ids), ids); await sleep(300); await dragPath(ids[0]); }
    else if (scenario === 'folderOpen' || scenario === 'stackOpen') { const kind = scenario.replace('Open', ''), id = await centre(kind), rect = await box(id); await page.mouse.click(rect.x + rect.width / 2, rect.y + (kind === 'folder' ? 40 : rect.height / 2)); await sleep(1200); await page.keyboard.press('Escape'); }
    else if (scenario === 'wheelPan') await wheel(120, 6, 9);
    else if (scenario === 'ctrlZoom') await wheel(80, 0, 6, 'Control');
    await sleep(800);
  };
  const cdp = await context.newCDPSession(page);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
  await run();
  const { profile } = await cdp.send('Profiler.stop');
  await writeFile(`${out}/profile-${scenario}-${n}.cpuprofile`, JSON.stringify(profile));
  const self = new Map(), byId = new Map(profile.nodes.map(node => [node.id, node])), gaps = profile.timeDeltas;
  profile.samples.forEach((id, index) => { const node = byId.get(id), frame = node.callFrame, key = `${frame.functionName || '(anonymous)'} ${frame.url.split('/').pop()}:${frame.lineNumber + 1}`; self.set(key, (self.get(key) ?? 0) + (gaps[index] ?? 0) / 1000); });
  results.profile = { scenario, n, selfMs: [...self].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([key, ms]) => [key, round(ms)]) };
  // Rendering phases from a timeline trace of the same scenario.
  await resetCamera();
  await browser.startTracing(page, { path: `${out}/trace-${scenario}-${n}.json`, categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink', 'cc', 'gpu', 'viz'] });
  await run();
  const trace = JSON.parse((await browser.stopTracing()).toString());
  const main = trace.traceEvents.find(event => event.name === 'thread_name' && event.args?.name === 'CrRendererMain' && trace.traceEvents.some(other => other.pid === event.pid && other.name === 'FunctionCall'));
  const totals = new Map();
  for (const event of trace.traceEvents) if (event.ph === 'X' && event.pid === main?.pid && event.tid === main?.tid && ['FunctionCall', 'EventDispatch', 'TimerFire', 'FireAnimationFrame', 'RunMicrotasks', 'UpdateLayoutTree', 'Layout', 'PrePaint', 'Paint', 'Layerize', 'UpdateLayer', 'CompositeLayers', 'Commit', 'HitTest', 'ParseHTML', 'GCEvent', 'MinorGC', 'MajorGC', 'V8.GC_SCAVENGER', 'V8.GC_MARK_COMPACTOR'].includes(event.name)) totals.set(event.name, (totals.get(event.name) ?? 0) + event.dur / 1000);
  results.profile.mainThreadMs = Object.fromEntries([...totals].sort((a, b) => b[1] - a[1]).map(([name, ms]) => [name, round(ms)]));
  const gpu = new Map();
  for (const event of trace.traceEvents) if (event.ph === 'X' && event.pid !== main?.pid && /Raster|Draw|Gpu|Composit/i.test(event.name)) gpu.set(event.name, (gpu.get(event.name) ?? 0) + event.dur / 1000);
  results.profile.otherThreadsMs = Object.fromEntries([...gpu].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name, ms]) => [name, round(ms)]));
}
await save();
await browser.close(); server.kill();
