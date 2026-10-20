import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { extname } from "node:path";
import { createBoardStore, mergeDocuments, sameBoardDocument, validateDocument, type BoardDocument, type BoardRevision, type Bounds } from "@franklin-board/react/core";
import { createBoardAgent, type AgentResult, type AgentUser } from "@franklin-board/react/agent";
import { instructions, tools, whiteboardAgentKinds } from "../playground/whiteboard-agent.js";
import { boardPaths, localFile, nodeMedia, readBoardFile, storeAsset, withBoardLock, writeBoardFile } from "./files.js";
import { createMcpDispatcher, type McpSession } from "./mcp.js";
import { ledgerChanges, record } from "./ledger.js";

export { instructions, tools };
export const SERVER_INFO = { name: "franklin-board", title: "Franklin Board", version: "0.1.0" };
export interface BoardHostOptions {
  /** Where the board lives: board.json and assets/. */
  dir: string;
  /** The app's static files, for pictures under /assets. */
  publicDir: string;
  /** Origins allowed to drive the board, e.g. http://127.0.0.1:4180. Anything else is refused. */
  origins: readonly string[];
  now?: () => Date;
}
type Presence = { view: Bounds | null; selection: string[]; open: string | null; folder: string | null; editing: string | null };
type Tab = { id: string; response: ServerResponse; presence: Presence | null; active: number };
const strip = ({ summary: _summary, ...result }: AgentResult) => result;
const IMAGE_TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp" };

/**
 * The shared board on this computer. It owns the board file and keeps every tab and agent on one board:
 * tabs push their edits (merged item by item with anything agents did meanwhile) and hear every change
 * over server-sent events; agents call tools over HTTP or MCP and see which part of the board the person
 * is looking at. Routes: /board (sync), /board/events, /board/presence, /board/assets, /agent, /agent/tools,
 * /agent/call and /mcp.
 */
export async function createBoardHost(options: BoardHostOptions) {
  const { dir } = options, paths = boardPaths(dir);
  const initial = await readBoardFile(dir);
  const store = createBoardStore(initial.document, { historyLimit: 1 });
  let rev = initial.rev, previous = store.getSnapshot().document;
  const ledger = initial.ledger, watchers = new Set<(changed: string[]) => void>();
  const revisions = new Map<number, BoardDocument>([[rev, store.getSnapshot().document]]);
  const tabs = new Map<string, Tab>();
  const sessions = new Map<string, McpSession>();

  // Saving: debounced, serialized, and under the same lock offline agents take.
  let saving = Promise.resolve(), timer: ReturnType<typeof setTimeout> | undefined;
  const save = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const snapshot = { rev, document: store.getSnapshot().document, ledger: structuredClone(ledger) };
      saving = saving.then(() => withBoardLock(dir, () => writeBoardFile(dir, snapshot))).catch(error => console.error(`Franklin: could not save the board: ${error.message}`));
    }, 120);
  };
  const send = (tab: Tab, event: string, data: unknown) => tab.response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const broadcast = (event: string, data: unknown) => { for (const tab of tabs.values()) send(tab, event, data); };
  store.onCommit(() => {
    rev++;
    const document = store.getSnapshot().document, changed = record(ledger, previous, document, rev, item => agent.gist(item));
    previous = document;
    revisions.set(rev, document);
    if (revisions.size > 200) revisions.delete(revisions.keys().next().value!);
    save();
    broadcast("board", { rev, document });
    for (const watcher of [...watchers]) watcher(changed);
  });

  /** The person at the most recently active tab; everyone typing anywhere counts as editing. */
  const user = (): AgentUser | null => {
    const present = [...tabs.values()].filter(tab => tab.presence).sort((a, b) => b.active - a.active);
    if (!present.length) return null;
    const lead = present[0].presence!;
    return { ...lead, editing: present.flatMap(tab => tab.presence!.editing ? [tab.presence!.editing] : []) };
  };
  const agent = createBoardAgent({ store, kinds: whiteboardAgentKinds, media: nodeMedia(dir, options.publicDir), now: options.now, user,
    changes: ledgerChanges(ledger, () => rev, { onSeen: save, subscribe: watcher => { watchers.add(watcher); return () => { watchers.delete(watcher); }; } }), show: (ids, select) => broadcast("show", { ids, select }) });
  async function callTool(name: string, args: unknown, by: string) {
    const result = await agent.call(name, args, { agent: by });
    if (result.summary && !result.isError) broadcast("activity", { agent: by, summary: result.summary });
    return strip(result);
  }
  const mcp = createMcpDispatcher({ info: SERVER_INFO, instructions, tools, callTool });

  /** A tab's edits, made from revision `base`, merged with whatever happened since. */
  function push(base: number, value: unknown): BoardRevision {
    const incoming = validateDocument(value), current = store.getSnapshot().document, ancestor = revisions.get(base);
    // A base too old to remember (a tab back after a long sleep): its copy wins.
    const merged = base === rev ? incoming : ancestor ? mergeDocuments(ancestor, incoming, current) : incoming;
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
    if (!allowed(request)) { reply(response, 403, { error: "Franklin's board only answers this app and local tools." }); return true; }
    try {
      if (path === "/board" && method === "GET") reply(response, 200, { rev, document: store.getSnapshot().document });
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
        try { reply(response, 201, await storeAsset(dir, new Uint8Array(await body(request, 16 << 20)))); }
        catch (error) { throw Object.assign(error as Error, { status: 400 }); }
      } else if (path.startsWith("/board/assets/") && (method === "GET" || method === "HEAD")) {
        const file = localFile(dir, options.publicDir, path), type = IMAGE_TYPES[extname(path).toLowerCase()];
        if (!file || !type) { reply(response, 404); return true; }
        const bytes = await readFile(file).catch(() => null);
        if (!bytes) { reply(response, 404); return true; }
        response.writeHead(200, { "Content-Type": type, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" }).end(method === "HEAD" ? undefined : bytes);
      } else if (path === "/agent" && method === "GET") {
        reply(response, 200, { name: SERVER_INFO.title, board: paths.board, rev, items: store.getSnapshot().document.items.length, watching: tabs.size,
          api: { tools: "GET /agent/tools", call: "POST /agent/call {\"tool\": \"read_board\", \"arguments\": {}, \"agent\": \"Your name\"}", mcp: "POST /mcp (Streamable HTTP)" } });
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
      const status = (error as { status?: number }).status ?? 400;
      if (!response.headersSent) reply(response, status, { error: (error as Error).message });
    }
    return true;
  }

  return {
    handle,
    callTool,
    /** Announce this server so agents' CLI calls go through it instead of the file. */
    async announce(url: string) { await mkdir(dir, { recursive: true }); await writeFile(paths.server, `${JSON.stringify({ url, pid: process.pid })}\n`); },
    async close() {
      clearTimeout(timer);
      await withBoardLock(dir, () => writeBoardFile(dir, { rev, document: store.getSnapshot().document, ledger }));
      await saving;
      for (const tab of tabs.values()) tab.response.end();
      await rm(paths.server, { force: true });
    },
  };
}
export type BoardHost = Awaited<ReturnType<typeof createBoardHost>>;

/**
 * One tool call straight against the board file, for when no server is running (a scheduled agent at
 * 7am, a CLI in a fresh clone). The file is locked for the duration; nobody is watching, so the agent
 * sees no person and there is nothing to show.
 */
export async function callBoardFile(dir: string, publicDir: string, tool: string, args: unknown, by = "Agent", now?: () => Date): Promise<Omit<AgentResult, "summary">> {
  // Nobody to wake a waiting agent here: look at the file once a second until something changes.
  if (tool === "wait_for_changes") {
    const input = args && typeof args === "object" ? args as Record<string, unknown> : {};
    const seconds = Math.min(600, Math.max(0, typeof input.seconds === "number" ? input.seconds : 50)), deadline = Date.now() + seconds * 1000;
    let since = input.since;
    for (;;) {
      const result = await callFileOnce(dir, publicDir, tool, { ...input, since, seconds: 0 }, by, now), first = result.content[0];
      if (result.isError || first?.type !== "text") return result;
      const head = JSON.parse(first.text);
      if (head.waited === "changed") return result;
      if (Date.now() >= deadline) return { content: [{ type: "text", text: JSON.stringify({ ...head, waited: head.waited.replace("in 0 seconds", `in ${seconds} seconds`) }) }] };
      since = head.since;
      await new Promise(done => setTimeout(done, 1000));
    }
  }
  return callFileOnce(dir, publicDir, tool, args, by, now);
}
/** One tool call under the board's lock: read the file, run the tool, write back what changed. */
async function callFileOnce(dir: string, publicDir: string, tool: string, args: unknown, by: string, now?: () => Date) {
  return withBoardLock(dir, async () => {
    const file = await readBoardFile(dir), store = createBoardStore(file.document, { historyLimit: 1 }), before = store.getSnapshot().document;
    let changed = false, looked = false;
    store.onCommit(() => { changed = true; });
    const agent = createBoardAgent({ store, kinds: whiteboardAgentKinds, media: nodeMedia(dir, publicDir), now,
      changes: ledgerChanges(file.ledger, () => file.rev, { onSeen: () => { looked = true; } }) });
    const result = await agent.call(tool, args, { agent: by });
    if (changed) record(file.ledger, before, store.getSnapshot().document, file.rev + 1, item => agent.gist(item));
    if (changed || looked) await writeBoardFile(dir, { rev: file.rev + (changed ? 1 : 0), document: store.getSnapshot().document, ledger: file.ledger });
    return strip(result);
  });
}

/**
 * How command-line agents reach the board: through the running server when there is one (changes show up
 * live, presence is known), otherwise straight on the file. Checked on every call, so a long-lived MCP
 * process follows the server starting and stopping.
 */
export function openBoardClient(dir: string, publicDir: string) {
  const server = async () => {
    const url = process.env.FRANKLIN_URL ?? await readFile(boardPaths(dir).server, "utf8").then(text => JSON.parse(text).url as string).catch(() => null);
    if (!url) return null;
    return await fetch(`${url}/agent`, { signal: AbortSignal.timeout(1500) }).then(response => response.ok ? url : null, () => null);
  };
  return {
    server,
    async call(tool: string, args: unknown, by = "Agent"): Promise<Omit<AgentResult, "summary">> {
      const url = await server();
      if (!url) return callBoardFile(dir, publicDir, tool, args, by);
      const response = await fetch(`${url}/agent/call`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tool, arguments: args, agent: by }) });
      const body = await response.json().catch(() => ({ error: `The board server answered ${response.status}.` }));
      return response.ok ? body : { content: [{ type: "text", text: body.error ?? `The board server answered ${response.status}.` }], isError: true };
    },
  };
}
