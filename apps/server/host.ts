import { randomUUID } from "node:crypto";
import { watch, type FSWatcher } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { createBoardStore, mergeDocuments, sameBoardDocument, sameBoardItem, validateDocument, type BoardDocument, type BoardRevision, type BoardStore, type Bounds } from "@franklin-board/react/core";
import { createBoardAgent, type AgentResult, type AgentUser, type BoardChanges } from "@franklin-board/react/agent";
import { instructions, tools, whiteboardAgentKinds } from "../playground/whiteboard-agent.js";
import { noteColor } from "../playground/whiteboard-palette.js";
import { boardPaths, imageBytes, localFile, nodeMedia, storeIncoming, withBoardLock } from "./files.js";
import { fileText, saveLayout, scanBoard, writeBoard, type BoardState, type Layout } from "./folder.js";
import { changesBetween, commit, dirty, ensureRepo, fileAt, head, known, markSeen, personName, seenBy } from "./git.js";
import { createMcpDispatcher, type McpSession } from "./mcp.js";

export { instructions, tools };
export const SERVER_INFO = { name: "aboard", title: "Aboard", version: "0.2.0" };
export interface BoardHostOptions {
  /** The board: a folder under git (~/Aboard by default). */
  dir: string;
  /** The app's static files, for pictures under /assets. */
  publicDir: string;
  /** Origins allowed to drive the board, e.g. http://127.0.0.1:4180. Anything else is refused. */
  origins: readonly string[];
  /** A retired Franklin board folder (board.json and assets/) to bring over into an empty board. */
  legacy?: string;
  now?: () => Date;
}
type Presence = { view: Bounds | null; selection: string[]; open: string | null; folder: string | null; editing: string | null };
type Tab = { id: string; response: ServerResponse; presence: Presence | null; active: number };
const strip = ({ summary: _summary, ...result }: AgentResult) => result;
const IMAGE_TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp" };
const OUTSIDE = "Outside Aboard";

/**
 * Open the board folder for work: a git repository; a retired Franklin board brought over if the folder is
 * empty; files the layout doesn't know yet placed; changes made by hand or by other tools committed as
 * "Outside Aboard". Call it holding the board lock.
 */
async function prepare(dir: string, publicDir: string, legacy?: string): Promise<BoardState & { fresh: boolean }> {
  await ensureRepo(dir);
  const { placed, ...scanned } = await scanBoard(dir, path => fileAt(dir, "HEAD", path));
  let state: BoardState = scanned;
  if (placed) await saveLayout(dir, state.layout);
  if (await dirty(dir)) await commit(dir, OUTSIDE, "Changes made outside Aboard");
  if (!state.document.items.length && legacy) {
    const old = await readFile(join(legacy, "board.json"), "utf8").then(text => validateDocument(JSON.parse(text)), () => null);
    if (old?.items.length) {
      // Franklin's grey tones become ordinary note colors.
      const items = old.items.map(item => { const data = item.data as Record<string, unknown>; return item.type === "sticky" && data && typeof data.tone === "number" ? { ...item, data: { ...data, color: noteColor(data as { tone: number }), tone: undefined } } : item; });
      state = await writeBoard(dir, state, validateDocument(JSON.parse(JSON.stringify({ version: 1, items }))), imageBytes(dir, publicDir, legacy));
      await commit(dir, await personName(dir), "Bring over the Franklin board");
    }
  }
  return { ...state, fresh: !state.document.items.length };
}
/** Git as the agent engine's memory of change: revisions are commits, each reader's place is a ref. */
function gitChanges(dir: string, layout: () => Layout, flush: () => Promise<void>, subscribe?: (listener: (changed: string[]) => void) => () => void): BoardChanges {
  const since = async (from: string) => {
    if (!await known(dir, from)) throw new Error(`"${from}" is not a revision of this board; leave since out to compare with your last look.`);
    const { changed, removed } = await changesBetween(dir, from, "HEAD"), ids = new Map(Object.entries(layout().items).map(([id, entry]) => [entry.path, id]));
    return { changed: changed.map(path => ids.get(path)).filter((id): id is string => !!id), removed };
  };
  return {
    async cursor(reader) { await flush(); return { rev: await head(dir), seen: await seenBy(dir, reader) }; },
    since,
    seen: (reader, rev) => markSeen(dir, reader, rev),
    async wait(from, seconds, test) {
      await flush();
      if (await head(dir) !== from && test((await since(from)).changed)) return true;
      if (!subscribe || seconds <= 0) return false;
      return new Promise(done => {
        const finish = (woke: boolean) => { off(); clearTimeout(timer); done(woke); };
        const off = subscribe(changed => { if (test(changed)) finish(true); });
        const timer = setTimeout(() => finish(false), seconds * 1000);
      });
    },
  };
}
const engine = (store: BoardStore, dir: string, publicDir: string, state: () => BoardState, changes: BoardChanges, extra: Partial<Parameters<typeof createBoardAgent>[0]> = {}) =>
  createBoardAgent({ store, kinds: whiteboardAgentKinds, media: nodeMedia(dir, publicDir), changes, locate: id => state().layout.items[id]?.path, ...extra });

/**
 * The shared board on this computer: the board folder, kept live. Tabs push their edits (merged item by
 * item with anything else that happened) and hear every change over server-sent events; agents call tools
 * over HTTP or MCP; the folder is written a moment after each change and committed by whoever made it;
 * edits made to the files by anything else are read back and merged in. Routes: /board (sync),
 * /board/events, /board/presence, /board/assets (uploads), /board/files, /agent, /agent/tools, /agent/call, /mcp.
 */
export async function createBoardHost(options: BoardHostOptions) {
  const { dir, publicDir } = options, paths = boardPaths(dir), bytes = imageBytes(dir, publicDir, options.legacy);
  let disk: BoardState & { fresh?: boolean } = await withBoardLock(dir, () => prepare(dir, publicDir, options.legacy));
  let fresh = disk.fresh ?? false;
  const store = createBoardStore(disk.document, { historyLimit: 1 }), person = await personName(dir);
  // Tab revisions count from the clock, so a restarted server is always ahead of what tabs last saw.
  let rev = Date.now(), previous = store.getSnapshot().document, origin: string | null = null;
  const revisions = new Map<number, BoardDocument>([[rev, previous]]);
  const tabs = new Map<string, Tab>(), sessions = new Map<string, McpSession>(), watchers = new Set<(changed: string[]) => void>(), authors = new Set<string>();

  // Every file operation runs in turn, under the lock offline agents take too.
  let chain: Promise<unknown> = Promise.resolve();
  const queue = <T,>(task: () => Promise<T>) => { const run = chain.then(() => withBoardLock(dir, task)); chain = run.catch(() => {}); return run; };
  const write = () => queue(async () => {
    const wanted = store.getSnapshot().document;
    if (sameBoardDocument(wanted, disk.document)) return;
    disk = await writeBoard(dir, disk, wanted, bytes);
    fresh = false;
    // The folder has the last word on what it normalized (pictures' names and src); edits made meanwhile stay.
    const now = store.getSnapshot().document, merged = mergeDocuments(wanted, now, disk.document);
    if (!sameBoardDocument(merged, now)) { origin = ""; try { store.receive(merged); } finally { origin = null; } }
  }).catch(error => console.error(`Aboard: could not write the board: ${(error as Error).message}`));
  let writeTimer: ReturnType<typeof setTimeout> | undefined, commitTimer: ReturnType<typeof setTimeout> | undefined;
  const flushWrite = async () => { clearTimeout(writeTimer); await write(); };
  /** Write what's pending and commit it, by whoever made it. */
  const flush = async () => {
    await flushWrite();
    clearTimeout(commitTimer);
    if (!authors.size) return;
    const names = [...authors]; authors.clear();
    const author = names.find(name => name !== OUTSIDE) ?? OUTSIDE;
    await queue(() => commit(dir, author, names.includes(OUTSIDE) && names.length > 1 ? "Edited on the board and outside Aboard" : author === OUTSIDE ? "Changes made outside Aboard" : "Edited on the board"));
  };
  const send = (tab: Tab, event: string, data: unknown) => tab.response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const broadcast = (event: string, data: unknown) => { for (const tab of tabs.values()) send(tab, event, data); };
  store.onCommit(() => {
    rev++;
    const document = store.getSnapshot().document, before = new Map(previous.items.map(item => [item.id, item]));
    const changed = document.items.filter(item => !sameBoardItem(before.get(item.id), item)).map(item => item.id);
    previous = document;
    revisions.set(rev, document);
    if (revisions.size > 200) revisions.delete(revisions.keys().next().value!);
    broadcast("board", { rev, document });
    for (const watcher of [...watchers]) watcher(changed);
    // Who made it: edits are the person's (committed when they pause) unless an agent's call commits them first.
    if (origin !== "") { authors.add(origin ?? person); clearTimeout(commitTimer); commitTimer = setTimeout(() => void flush(), 20_000); }
    clearTimeout(writeTimer); writeTimer = setTimeout(() => void write(), 120);
  });

  // Edits made to the files by anything else (an editor, a shell, git pull) come back into the board.
  let scanTimer: ReturnType<typeof setTimeout> | undefined;
  // What a path held, as far as this server knows (then as last committed): how renames outside Aboard are recognized.
  const remember = async (path: string) => {
    const id = Object.entries(disk.layout.items).find(([, entry]) => entry.path === path)?.[0], item = id ? disk.document.items.find(item => item.id === id) : undefined;
    return (item && fileText(item)) ?? fileAt(dir, "HEAD", path);
  };
  const rescan = () => queue(async () => {
    const { placed, ...state } = await scanBoard(dir, remember);
    if (placed) await saveLayout(dir, state.layout);
    if (!placed && sameBoardDocument(state.document, disk.document)) return;
    const base = disk.document; disk = state;
    const now = store.getSnapshot().document, merged = mergeDocuments(base, now, state.document);
    if (!sameBoardDocument(merged, now)) { origin = OUTSIDE; try { store.receive(merged); } finally { origin = null; } }
    else { authors.add(OUTSIDE); clearTimeout(commitTimer); commitTimer = setTimeout(() => void flush(), 20_000); }
  }).catch(error => console.error(`Aboard: could not read the board: ${(error as Error).message}`));
  let watcher: FSWatcher | null = null;
  try {
    watcher = watch(dir, { recursive: true }, (_event, name) => {
      const file = String(name ?? "").replace(/\\/g, "/");
      if (file === ".git" || file.startsWith(".git/") || /^\.aboard\/(server\.json|lock|incoming)/.test(file)) return;
      clearTimeout(scanTimer); scanTimer = setTimeout(() => void rescan(), 250);
    });
  } catch { console.error("Aboard: can't watch the board folder; edits made outside Aboard appear after a restart."); }

  /** The person at the most recently active tab; everyone typing anywhere counts as editing. */
  const user = (): AgentUser | null => {
    const present = [...tabs.values()].filter(tab => tab.presence).sort((a, b) => b.active - a.active);
    if (!present.length) return null;
    const lead = present[0].presence!;
    return { ...lead, editing: present.flatMap(tab => tab.presence!.editing ? [tab.presence!.editing] : []) };
  };
  const changes = gitChanges(dir, () => disk.layout, flush, listener => { watchers.add(listener); return () => { watchers.delete(listener); }; });
  const agent = engine(store, dir, publicDir, () => disk, changes, { now: options.now, user, show: (ids, select) => broadcast("show", { ids, select }) });
  async function callTool(name: string, args: unknown, by: string) {
    await flush();
    const result = await agent.call(name, args, { agent: by });
    if (result.summary && !result.isError) {
      await flushWrite();
      authors.clear(); clearTimeout(commitTimer);
      await queue(() => commit(dir, by, `${by}: ${result.summary}`));
      broadcast("activity", { agent: by, summary: result.summary });
    }
    return strip(result);
  }
  const mcp = createMcpDispatcher({ info: SERVER_INFO, instructions, tools, callTool });

  /** A tab's edits, made from revision `base`, merged with whatever happened since. */
  function push(base: number, value: unknown): BoardRevision {
    const incoming = validateDocument(value), current = store.getSnapshot().document, ancestor = revisions.get(base);
    // A base this server never saw (it restarted since): the tab must merge what is here now first.
    if (!ancestor) throw Object.assign(new Error("The board changed since this tab last heard; merge and retry."), { status: 409, latest: { rev, document: current } });
    const merged = base === rev ? incoming : mergeDocuments(ancestor, incoming, current);
    if (!sameBoardDocument(merged, current)) store.receive(merged);
    return { rev, document: store.getSnapshot().document };
  }

  // Only this app, and local tools that send no Origin, may drive the board; nothing a web page can forge.
  const hosts = new Set(options.origins.map(origin => new URL(origin).host));
  function allowed(request: IncomingMessage) {
    if (!hosts.has(request.headers.host ?? "")) return false;
    const origin = request.headers.origin, site = request.headers["sec-fetch-site"];
    if (origin && !options.origins.includes(origin)) return false;
    return !site || site === "same-origin" || site === "none";
  }
  const reply = (response: ServerResponse, status: number, body?: unknown, headers: Record<string, string> = {}) => {
    if (body === undefined) { response.writeHead(status, headers).end(); return; }
    response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }).end(JSON.stringify(body));
  };
  const body = (request: IncomingMessage, limit: number) => new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = []; let size = 0;
    request.on("data", (chunk: Buffer) => { size += chunk.length; if (size > limit) { reject(new Error("too large")); request.destroy(); } else chunks.push(chunk); });
    request.on("end", () => resolve(Buffer.concat(chunks))); request.on("error", reject);
  });
  const json = async (request: IncomingMessage, limit = 40 << 20) => {
    if (!request.headers["content-type"]?.includes("application/json")) throw Object.assign(new Error("Send JSON (Content-Type: application/json)."), { status: 415 });
    try { return JSON.parse((await body(request, limit)).toString("utf8")); } catch { throw Object.assign(new Error("That body is not valid JSON."), { status: 400 }); }
  };
  const text = (value: unknown, max = 200) => typeof value === "string" && value.length <= max ? value : null;
  const finite = (value: unknown) => typeof value === "number" && Number.isFinite(value);

  /** Handle board, agent and MCP routes; false for anything else (static files). */
  async function handle(request: IncomingMessage, response: ServerResponse): Promise<boolean> {
    const url = new URL(request.url ?? "/", "http://localhost"), path = url.pathname, method = request.method ?? "GET";
    if (!(path === "/board" || path.startsWith("/board/") || path === "/agent" || path.startsWith("/agent/") || path === "/mcp")) return false;
    if (!allowed(request)) { reply(response, 403, { error: "Aboard only answers this app and local tools." }); return true; }
    try {
      if (path === "/board" && method === "GET") reply(response, 200, { rev, document: store.getSnapshot().document, fresh });
      else if (path === "/board" && method === "POST") {
        const input = await json(request);
        if (!Number.isInteger(input?.base)) throw Object.assign(new Error("Send { base, document }."), { status: 400 });
        reply(response, 200, push(input.base, input.document));
      } else if (path === "/board/events" && method === "GET") {
        const id = text(url.searchParams.get("tab"), 64) ?? randomUUID();
        response.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
        response.write("retry: 2000\n\n");
        const tab: Tab = { id, response, presence: tabs.get(id)?.presence ?? null, active: Date.now() };
        tabs.set(id, tab);
        send(tab, "board", { rev, document: store.getSnapshot().document });
        const ping = setInterval(() => response.write(": ping\n\n"), 15_000);
        request.on("close", () => { clearInterval(ping); if (tabs.get(id) === tab) tabs.delete(id); });
      } else if (path === "/board/presence" && method === "POST") {
        const input = await json(request, 1 << 20), tab = tabs.get(text(input?.tab, 64) ?? "");
        if (tab) {
          const view = input.view && ["x", "y", "width", "height"].every(key => finite(input.view[key])) ? { x: input.view.x, y: input.view.y, width: input.view.width, height: input.view.height } : null;
          const ids = Array.isArray(input.selection) ? input.selection.map((id: unknown) => text(id)).filter(Boolean).slice(0, 500) : [];
          tab.presence = { view, selection: ids, open: text(input.open), folder: text(input.folder), editing: text(input.editing) };
          if (input.active === true) tab.active = Date.now();
        }
        reply(response, 204);
      } else if (path === "/board/assets" && (method === "PUT" || method === "POST")) {
        if (!request.headers["content-type"]?.startsWith("image/")) throw Object.assign(new Error("Send the picture's bytes with an image/* Content-Type."), { status: 415 });
        try { reply(response, 201, await storeIncoming(dir, new Uint8Array(await body(request, 16 << 20)))); }
        catch (error) { throw Object.assign(error as Error, { status: 400 }); }
      } else if (path.startsWith("/board/files/") && (method === "GET" || method === "HEAD")) {
        const file = localFile(dir, publicDir, path), type = IMAGE_TYPES[extname(path).toLowerCase()];
        const bytes = file && type ? await readFile(file).catch(() => null) : null;
        if (!bytes) { reply(response, 404); return true; }
        response.writeHead(200, { "Content-Type": type, "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" }).end(method === "HEAD" ? undefined : bytes);
      } else if (path === "/agent" && method === "GET") {
        reply(response, 200, { name: SERVER_INFO.title, board: dir, items: store.getSnapshot().document.items.length, watching: tabs.size,
          api: { tools: "GET /agent/tools", call: "POST /agent/call {\"tool\": \"glance\", \"arguments\": {}, \"agent\": \"Your name\"}", mcp: "POST /mcp (Streamable HTTP)" } });
      } else if (path === "/agent/tools" && method === "GET") reply(response, 200, { instructions, tools });
      else if (path === "/agent/call" && method === "POST") {
        const input = await json(request);
        const name = text(input?.tool, 64), by = text(input?.agent, 60) ?? "Agent";
        if (!name || !tools.some(tool => tool.name === name)) throw Object.assign(new Error(`Unknown tool. Tools: ${tools.map(tool => tool.name).join(", ")}.`), { status: 404 });
        reply(response, 200, await callTool(name, input.arguments ?? input.args ?? {}, by));
      } else if (path === "/mcp" && method === "POST") {
        const input = await json(request), messages = Array.isArray(input) ? input : [input];
        const headers: Record<string, string> = {};
        let session = sessions.get(String(request.headers["mcp-session-id"] ?? ""));
        if (messages.some(message => message?.method === "initialize")) {
          const id = randomUUID();
          session = {}; sessions.set(id, session); headers["Mcp-Session-Id"] = id;
          if (sessions.size > 200) sessions.delete(sessions.keys().next().value!);
        }
        const answers = (await Promise.all(messages.map(message => mcp(message, session ??= {})))).filter(Boolean);
        if (!answers.length) reply(response, 202, undefined, headers);
        else reply(response, 200, Array.isArray(input) ? answers : answers[0], headers);
      } else if (path === "/mcp" && method === "DELETE") { sessions.delete(String(request.headers["mcp-session-id"] ?? "")); reply(response, 204); }
      else if (path === "/mcp") reply(response, 405, { error: "This MCP server answers POST only (no server-sent stream)." }, { Allow: "POST, DELETE" });
      else reply(response, 404, { error: "No such board route." });
    } catch (error) {
      const failure = error as { status?: number; latest?: unknown; message: string };
      if (!response.headersSent) reply(response, failure.status ?? 400, { error: failure.message, ...(failure.latest ? { latest: failure.latest } : {}) });
    }
    return true;
  }

  return {
    handle,
    callTool,
    /** Announce this server so agents' CLI calls go through it instead of the folder. */
    async announce(url: string) { await mkdir(paths.own, { recursive: true }); await writeFile(paths.server, `${JSON.stringify({ url, pid: process.pid })}\n`); },
    async close() {
      watcher?.close();
      clearTimeout(scanTimer);
      await flush();
      for (const tab of tabs.values()) tab.response.end();
      await rm(paths.server, { force: true });
    },
  };
}
export type BoardHost = Awaited<ReturnType<typeof createBoardHost>>;

/**
 * One tool call straight on the board folder, for when no server is running (a scheduled agent at 7am, a
 * shell in a fresh clone). The folder is locked for the call, and the change is committed by the caller.
 * Nobody is watching, so the agent sees no person and there is nothing to show.
 */
export async function callBoardFile(dir: string, publicDir: string, tool: string, args: unknown, by = "Agent", options: { now?: () => Date; legacy?: string } = {}): Promise<Omit<AgentResult, "summary">> {
  // Nobody to wake a waiting agent here: look at the folder once a second until something changes.
  if (tool === "wait_for_changes") {
    const input = args && typeof args === "object" ? args as Record<string, unknown> : {};
    const seconds = Math.min(600, Math.max(0, typeof input.seconds === "number" ? input.seconds : 50)), deadline = Date.now() + seconds * 1000;
    let since = input.since;
    for (;;) {
      const result = await callOnce(dir, publicDir, tool, { ...input, since, seconds: 0 }, by, options), first = result.content[0];
      if (result.isError || first?.type !== "text") return result;
      const head = JSON.parse(first.text);
      if (head.waited === "changed") return result;
      if (Date.now() >= deadline) return { content: [{ type: "text", text: JSON.stringify({ ...head, waited: head.waited.replace("in 0 seconds", `in ${seconds} seconds`) }) }] };
      since = head.since;
      await new Promise(done => setTimeout(done, 1000));
    }
  }
  return callOnce(dir, publicDir, tool, args, by, options);
}
async function callOnce(dir: string, publicDir: string, tool: string, args: unknown, by: string, options: { now?: () => Date; legacy?: string }) {
  return withBoardLock(dir, async () => {
    let state: BoardState = await prepare(dir, publicDir, options.legacy);
    const store = createBoardStore(state.document, { historyLimit: 1 });
    let changed = false;
    store.onCommit(() => { changed = true; });
    const agent = engine(store, dir, publicDir, () => state, gitChanges(dir, () => state.layout, async () => {}), { now: options.now });
    const result = await agent.call(tool, args, { agent: by });
    if (changed) {
      state = await writeBoard(dir, state, store.getSnapshot().document, imageBytes(dir, publicDir, options.legacy));
      await commit(dir, by, `${by}: ${result.summary ?? "changed the board"}`);
    }
    return strip(result);
  });
}

/**
 * How command-line agents reach the board: through the running server when there is one (changes show up
 * live, presence is known), otherwise straight on the folder. Checked on every call, so a long-lived MCP
 * process follows the server starting and stopping.
 */
export function openBoardClient(dir: string, publicDir: string, legacy?: string) {
  const server = async () => {
    const url = process.env.ABOARD_URL ?? await readFile(boardPaths(dir).server, "utf8").then(text => JSON.parse(text).url as string).catch(() => null);
    if (!url) return null;
    return await fetch(`${url}/agent`, { signal: AbortSignal.timeout(1500) }).then(response => response.ok ? url : null, () => null);
  };
  return {
    server,
    async call(tool: string, args: unknown, by = "Agent"): Promise<Omit<AgentResult, "summary">> {
      const url = await server();
      if (!url) return callBoardFile(dir, publicDir, tool, args, by, { legacy });
      const response = await fetch(`${url}/agent/call`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tool, arguments: args, agent: by }) });
      const body = await response.json().catch(() => ({ error: `The board server answered ${response.status}.` }));
      return response.ok ? body : { content: [{ type: "text", text: body.error ?? `The board server answered ${response.status}.` }], isError: true };
    },
  };
}
