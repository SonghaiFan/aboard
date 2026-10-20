import { randomUUID } from "node:crypto";
import { watch, type FSWatcher } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { createBoardStore, mergeDocuments, sameBoardDocument, sameBoardItem, validateDocument, type BoardDocument, type BoardRevision, type BoardStore, type Bounds, type JsonValue } from "@franklin-board/react/core";
import { createBoardAgent, type AgentResult, type AgentTool, type AgentUser, type BoardChanges } from "@franklin-board/react/agent";
import { instructions as baseInstructions, tools as baseTools, whiteboardAgentKinds } from "../playground/whiteboard-agent.js";
import { noteColor } from "../playground/whiteboard-palette.js";
import { BOARD, boardPaths, imageBytes, localFile, nodeMedia, storeIncoming, withBoardLock } from "./files.js";
import { fileText, writeBoard, type BoardState, type Layout } from "./folder.js";
import { LAYOUT, boardsChanged, changesBetween, commit, dirty, ensureRepo, fileAt, head, known, markSeen, personName, seenBy } from "./git.js";
import { createMcpDispatcher, type McpSession } from "./mcp.js";
import { mcpCall, mcpInstructions, mcpTools, runVerb, type VerbIO } from "./verbs.js";
import { DEFAULT_BOARD, boardName, boardSummaries, createBoard, gatherRoot, listBoards, moveAcross, resolveBoard, settle as settleBoard } from "./boards.js";

export const SERVER_INFO = { name: "a-board", title: "a-board", version: "0.4.0" };
const OUTSIDE = "Outside Aboard";
const BOARD_ARG = { type: "string", description: 'Which board: an "A-…" folder in ~/Aboard such as "A-Trip" ("Trip" works too). Default A-Demo.' };
/** The engine's tools, each taking `board`: what the a-board commands call underneath (/agent/call). */
export const tools: AgentTool[] = baseTools.map(tool => ({ ...tool, inputSchema: { ...tool.inputSchema, properties: { board: BOARD_ARG, ...(tool.inputSchema.properties as Record<string, unknown>) } } }));
export const instructions = baseInstructions;

type Presence = { view: Bounds | null; selection: string[]; open: string | null; folder: string | null; editing: string | null };
type Tab = { id: string; response: ServerResponse; presence: Presence | null; active: number };
const strip = ({ summary: _summary, ...result }: AgentResult) => result;
const IMAGE_TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp" };
const joinPath = (which: string, path: string) => which ? `${which}/${path}` : path;
const fail = (message: string, status = 400): never => { throw Object.assign(new Error(message), { status }); };

/**
 * Open ~/Aboard for work: a git repository; a retired Franklin board brought over if the home board is
 * empty; changes made by hand or by other tools committed as "Outside Aboard". Call holding the board lock.
 * True when the board is brand new (nothing on it yet).
 */
async function prepareRoot(root: string, publicDir: string, legacy?: string, commitOutside = true) {
  await ensureRepo(root);
  // ~/Aboard holds only boards: anything loose at the root is filed onto A-Demo.
  await gatherRoot(root);
  let boards = await listBoards(root);
  const empty = async () => !(await Promise.all(boards.map(name => settle(root, name)))).some(board => board.document.items.length);
  if (legacy && await empty()) {
    const old = await readFile(join(legacy, "board.json"), "utf8").then(text => validateDocument(JSON.parse(text)), () => null);
    if (old?.items.length) {
      // Franklin's grey tones become ordinary note colors.
      const items = old.items.map(item => { const data = item.data as Record<string, unknown>; return item.type === "sticky" && data && typeof data.tone === "number" ? { ...item, data: { ...data, color: noteColor(data as { tone: number }), tone: undefined } } : item; });
      const home = await resolveBoard(root, DEFAULT_BOARD);
      await writeBoard({ root, board: home }, await settle(root, home), validateDocument(JSON.parse(JSON.stringify({ version: 1, items }))), imageBytes(root, publicDir, legacy));
      await commit(root, await personName(root), "Bring over the Franklin board");
      boards = await listBoards(root);
    }
  }
  // The server takes over loose changes as "Outside Aboard"; one-off calls leave them for whoever commits.
  if (commitOutside && await dirty(root)) await commit(root, OUTSIDE, "Changes made outside Aboard");
  return empty();
}
/** A board read from its files (new files placed); renames outside Aboard are recognized against git. */
const settle = (root: string, which: string, remember?: (path: string) => Promise<string | null>) => settleBoard(root, which, remember ?? (path => fileAt(root, "HEAD", joinPath(which, path))));
/** Git as one board's memory of change: revisions are commits, each reader's place is a ref per board. */
function gitChanges(root: string, which: string, layout: () => Layout, flush: () => Promise<void>, subscribe?: (listener: (changed: string[]) => void) => () => void): BoardChanges {
  const since = async (from: string, reader?: string) => {
    if (!await known(root, from)) throw new Error(`"${from}" is not a revision of this board; leave since out to compare with your last look.`);
    const { changed, removed } = await changesBetween(root, from, "HEAD", which, reader), ids = new Map(Object.entries(layout().items).map(([id, entry]) => [entry.path, id]));
    const elsewhere = Object.fromEntries(Object.entries(await boardsChanged(root, from, "HEAD", reader)).filter(([name]) => name !== which));
    return { changed: changed.map(path => ids.get(path)).filter((id): id is string => !!id), removed, elsewhere };
  };
  return {
    async cursor(reader) { await flush(); return { rev: await head(root), seen: await seenBy(root, which, reader) }; },
    since,
    seen: (reader, rev) => markSeen(root, which, reader, rev),
    async wait(from, seconds, test) {
      await flush();
      if (await head(root) !== from && test((await since(from)).changed)) return true;
      if (!subscribe || seconds <= 0) return false;
      return new Promise(done => {
        const finish = (woke: boolean) => { off(); clearTimeout(timer); done(woke); };
        const off = subscribe(changed => { if (test(changed)) finish(true); });
        const timer = setTimeout(() => finish(false), seconds * 1000);
      });
    },
  };
}
const engine = (store: BoardStore, root: string, which: string, publicDir: string, state: () => BoardState, changes: BoardChanges, boards: () => string[], extra: Partial<Parameters<typeof createBoardAgent>[0]> = {}) =>
  createBoardAgent({ store, kinds: whiteboardAgentKinds, media: nodeMedia(root, publicDir), changes, ...extra,
    locate: id => { const path = state().layout.items[id]?.path; return path === undefined ? undefined : joinPath(which, path); },
    context: () => ({ board: boardName(which), boards: boards() as JsonValue }) });
const argsOf = (args: unknown) => args && typeof args === "object" && !Array.isArray(args) ? { ...args as Record<string, unknown> } : {};

/**
 * The boards on this computer: ~/Aboard (the home board) and its A- folders, each kept live on its own:
 * tabs push their edits (merged item by item with anything else that happened) and hear every change over
 * server-sent events; agents call tools over HTTP or MCP. The folder is written a moment after each change
 * and committed by whoever made it; edits made to the files by anything else are read back and merged in.
 * Routes take ?board=: /board (sync), /board/events, /board/presence, /board/move; and /board/assets
 * (uploads), /board/files, /agent, /agent/call, /agent/commit, /mcp.
 */
export async function createBoardHost(options: BoardHostOptions) {
  const { dir: root, publicDir } = options, bytes = imageBytes(root, publicDir, options.legacy);
  let fresh = await withBoardLock(root, () => prepareRoot(root, publicDir, options.legacy));
  const person = await personName(root);
  let boardList = await listBoards(root);

  // Every file operation on every board runs in turn, under the lock offline agents take too.
  let chain: Promise<unknown> = Promise.resolve();
  const queue = <T,>(task: () => Promise<T>) => { const run = chain.then(() => withBoardLock(root, task)); chain = run.catch(() => {}); return run; };
  // Uncommitted edits, by whom: committed together when people pause, or before an agent's turn.
  const authors = new Set<string>();
  let commitTimer: ReturnType<typeof setTimeout> | undefined;
  // The person's edits are committed after 20 quiet seconds; loose file changes wait 2 minutes, so the
  // agent that made them can commit them under its own name first.
  const later = (who: string) => { authors.add(who); clearTimeout(commitTimer); commitTimer = setTimeout(() => void flush(), authors.has(OUTSIDE) ? 120_000 : 20_000); };
  const opening = new Map<string, Promise<Live>>(), ready = new Map<string, Live>(), sessions = new Map<string, McpSession>();
  /** Write what's pending and commit it, by whoever made it. `personOnly`: leave loose file changes for their author. */
  async function flush(personOnly = false) {
    for (const live of ready.values()) await live.flushWrite();
    if (personOnly && authors.has(OUTSIDE)) return;
    clearTimeout(commitTimer);
    if (!authors.size) return;
    const names = [...authors]; authors.clear();
    const author = names.find(name => name !== OUTSIDE) ?? OUTSIDE;
    await queue(() => commit(root, author, names.includes(OUTSIDE) && names.length > 1 ? "Edited on the board and outside Aboard" : author === OUTSIDE ? "Changes made outside Aboard" : "Edited on the board"));
  }
  const open = (which: string) => {
    let pending = opening.get(which);
    if (!pending) { pending = openBoard(which); opening.set(which, pending); pending.catch(() => opening.delete(which)); }
    return pending;
  };

  function openBoard(which: string): Promise<Live> {
    return queue(() => settle(root, which)).then(initial => {
      let disk: BoardState = initial;
      const store = createBoardStore(disk.document, { historyLimit: 1 });
      // Tab revisions count from the clock, so a restarted server is always ahead of what tabs last saw.
      let rev = Date.now(), previous = store.getSnapshot().document, origin: string | null = null;
      const revisions = new Map<number, BoardDocument>([[rev, previous]]), tabs = new Map<string, Tab>(), watchers = new Set<(changed: string[]) => void>();
      const send = (tab: Tab, event: string, data: unknown) => tab.response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      const broadcast = (event: string, data: unknown) => { for (const tab of tabs.values()) send(tab, event, data); };
      /** Take a state of the folder as the truth for this board, keeping edits made here since `base`. */
      const adopt = (state: BoardState, who: string | null, base = disk.document) => {
        disk = state;
        const now = store.getSnapshot().document, merged = mergeDocuments(base, now, state.document);
        if (sameBoardDocument(merged, now)) return false;
        origin = who; try { store.receive(merged); } finally { origin = null; }
        return true;
      };
      let writeTimer: ReturnType<typeof setTimeout> | undefined;
      const write = () => queue(async () => {
        const wanted = store.getSnapshot().document;
        if (sameBoardDocument(wanted, disk.document)) return;
        const state = await writeBoard({ root, board: which }, disk, JSON.parse(JSON.stringify(wanted)), bytes);
        fresh = false;
        // The folder has the last word on what it normalized (pictures' names and src); edits made meanwhile stay.
        adopt(state, "", wanted);
      }).catch(error => console.error(`Aboard: could not write ${boardName(which)}: ${(error as Error).message}`));
      store.onCommit(() => {
        rev++;
        const document = store.getSnapshot().document, before = new Map(previous.items.map(item => [item.id, item]));
        const changed = document.items.filter(item => !sameBoardItem(before.get(item.id), item)).map(item => item.id);
        previous = document;
        revisions.set(rev, document);
        if (revisions.size > 200) revisions.delete(revisions.keys().next().value!);
        broadcast("board", { rev, document });
        for (const watcher of [...watchers]) watcher(changed);
        // Edits are the person's (committed when they pause) unless an agent's call commits them first.
        if (origin !== "") later(origin ?? person);
        clearTimeout(writeTimer); writeTimer = setTimeout(() => void write(), 120);
      });
      // What a path held, as far as this server knows (then as last committed): how renames outside Aboard are recognized.
      const remember = async (path: string) => {
        const id = Object.entries(disk.layout.items).find(([, entry]) => entry.path === path)?.[0], item = id ? disk.document.items.find(item => item.id === id) : undefined;
        return (item && fileText(item)) ?? fileAt(root, "HEAD", joinPath(which, path));
      };
      const rescan = () => queue(async () => {
        const state = await settle(root, which, remember);
        if (sameBoardDocument(state.document, disk.document)) { disk = state; return; }
        if (!adopt(state, OUTSIDE)) later(OUTSIDE);
      }).catch(error => console.error(`Aboard: could not read ${boardName(which)}: ${(error as Error).message}`));
      /** The person at the most recently active tab; everyone typing anywhere counts as editing. */
      const user = (): AgentUser | null => {
        const present = [...tabs.values()].filter(tab => tab.presence).sort((a, b) => b.active - a.active);
        if (!present.length) return null;
        return { ...present[0].presence!, editing: present.flatMap(tab => tab.presence!.editing ? [tab.presence!.editing] : []) };
      };
      const changes = gitChanges(root, which, () => disk.layout, flush, listener => { watchers.add(listener); return () => { watchers.delete(listener); }; });
      const agent = engine(store, root, which, publicDir, () => disk, changes, () => boardList, { now: options.now, user, show: (ids, select) => broadcast("show", { ids, select }) });
      /** A tab's edits, made from revision `base`, merged with whatever happened since. */
      const push = (base: number, value: unknown): BoardRevision => {
        const incoming = validateDocument(value), current = store.getSnapshot().document, ancestor = revisions.get(base);
        // A base this server never saw (it restarted since): the tab must merge what is here now first.
        if (!ancestor) throw Object.assign(new Error("The board changed since this tab last heard; merge and retry."), { status: 409, latest: { rev, document: current } });
        // Items that live on another board never arrive through this one, whatever a confused tab sends.
        const elsewhere = new Set([...ready.values()].filter(other => other.which !== which).flatMap(other => other.store.getSnapshot().document.items.map(item => item.id)));
        const foreign = incoming.items.filter(item => elsewhere.has(item.id) && !ancestor.items.some(known => known.id === item.id));
        if (foreign.length) console.error(`Aboard: refused ${foreign.length} items sent to ${boardName(which)} that belong on another board.`);
        const accepted = foreign.length ? validateDocument({ version: 1, items: incoming.items.filter(item => !foreign.includes(item)).map(item => item.folderId && foreign.some(other => other.id === item.folderId) ? { ...item, folderId: undefined } : item) }) : incoming;
        const merged = base === rev ? accepted : mergeDocuments(ancestor, accepted, current);
        // Removals from a tab are kept on record, so a board that empties itself can be traced.
        const kept = new Set(merged.items.map(item => item.id)), gone = current.items.filter(item => !kept.has(item.id));
        if (gone.length) console.log(`Aboard: a tab removed ${gone.length} item${gone.length === 1 ? "" : "s"} from ${which}: ${gone.slice(0, 5).map(item => disk.layout.items[item.id]?.path ?? item.id).join(", ")}${gone.length > 5 ? ", …" : ""}`);
        if (!sameBoardDocument(merged, current)) store.receive(merged);
        return { rev, document: store.getSnapshot().document };
      };
      const created: Live = {
        which, store, agent, tabs, push, adopt, rescan, broadcast, send, user,
        get rev() { return rev; },
        flushWrite: async () => { clearTimeout(writeTimer); await write(); },
      };
      ready.set(which, created);
      return created;
    });
  }
  type Live = {
    which: string; store: BoardStore; agent: ReturnType<typeof engine>; tabs: Map<string, Tab>; readonly rev: number;
    push(base: number, value: unknown): BoardRevision; adopt(state: BoardState, who: string | null, base?: BoardDocument): boolean;
    rescan(): Promise<unknown>; broadcast(event: string, data: unknown): void; send(tab: Tab, event: string, data: unknown): void;
    user(): AgentUser | null; flushWrite(): Promise<void>;
  };
  const home = await open(await resolveBoard(root, DEFAULT_BOARD));

  // Edits made to the files by anything else (an editor, a shell, git pull) come back into their board.
  const scanTimers = new Map<string, ReturnType<typeof setTimeout>>();
  let watcher: FSWatcher | null = null;
  try {
    watcher = watch(root, { recursive: true }, (_event, name) => {
      const file = String(name ?? "").replace(/\\/g, "/"), first = file.split("/")[0];
      if (first === ".git" || /(^|\/)\.aboard\/(server\.json|lock|incoming)/.test(file)) return;
      if (!BOARD.test(first)) {
        // A file landed loose at the root: once things are quiet (it may still be being written or named), file it onto A-Demo.
        if (first !== ".aboard" && first !== ".gitignore" && first !== ".DS_Store") { clearTimeout(scanTimers.get("")); scanTimers.set("", setTimeout(() => void queue(() => gatherRoot(root)).catch(() => {}), 2000)); }
        return;
      }
      const which = first;
      if (!file.includes("/")) void listBoards(root).then(names => { boardList = names; });
      const target = ready.get(which);
      if (!target) return;
      clearTimeout(scanTimers.get(which)); scanTimers.set(which, setTimeout(() => void target.rescan(), 250));
    });
  } catch { console.error("Aboard: can't watch the board folder; edits made outside Aboard appear after a restart."); }

  /** Move items (by id, short or full) from one board to another, as one commit by `by`. */
  async function moveBetween(board: Live, ids: unknown, to: unknown, by: string) {
    const target = await resolveBoard(root, to), full = board.agent.resolve(ids), other = await open(target);
    await flush();
    const result = await queue(() => moveAcross(root, board.which, full, target));
    board.adopt(result.from, ""); other.adopt(result.to, "");
    const summary = `moved ${result.moved.length === 1 ? "an item" : `${result.moved.length} items`} from ${boardName(board.which)} to ${boardName(target)}`;
    await queue(() => commit(root, by, `${by}: ${summary}`));
    for (const each of [board, other]) each.broadcast("activity", { agent: by, summary });
    return { moved: result.moved.length, to: boardName(target) };
  }
  /** Commit everything pending on the board, signed by `by`: an agent's "commit" after editing files. */
  async function commitAs(by: string, message: string) {
    for (const live of ready.values()) { await live.rescan(); await live.flushWrite(); }
    authors.clear(); clearTimeout(commitTimer);
    for (const name of await listBoards(root)) if (!ready.has(name)) await queue(() => settle(root, name));
    const made = await queue(() => commit(root, by, message));
    if (made) for (const live of ready.values()) live.broadcast("activity", { agent: by, summary: "committed changes" });
    return made;
  }
  async function callTool(name: string, args: unknown, by: string): Promise<Omit<AgentResult, "summary">> {
    const input = argsOf(args);
    let which: string;
    try { which = await resolveBoard(root, input.board); } catch (error) { return { content: [{ type: "text", text: (error as Error).message }], isError: true }; }
    delete input.board;
    const board = await open(which);
    // Files written a moment ago (by this agent, with a shell) are on the board before it acts.
    await board.rescan();
    // The person's browser edits are theirs; files changed by hand may be this agent's own, for its commit.
    await flush(true);
    const result = await board.agent.call(name, input, { agent: by });
    if (result.summary && !result.isError) {
      await board.flushWrite();
      // Moving things around commits only the layout; content waits for its author's own commit.
      const layoutOnly = name === "arrange_items";
      if (!layoutOnly) { authors.clear(); clearTimeout(commitTimer); }
      await queue(() => commit(root, by, `${by}: ${result.summary}${which !== DEFAULT_BOARD ? ` in ${which}` : ""}`, false, layoutOnly ? LAYOUT : undefined));
      board.broadcast("activity", { agent: by, summary: result.summary });
    }
    return strip(result);
  }
  // MCP is for clients without a shell: the files, plus glance, wait and show.
  const ioFor = (by: string): VerbIO => ({ root, call: (tool, args) => callTool(tool, args, by), commit: message => commitAs(by, `${by}: ${message}`) });
  const mcp = createMcpDispatcher({ info: SERVER_INFO, instructions: mcpInstructions, tools: mcpTools, callTool: async (name, args, by) => {
    const { verb, args: input } = mcpCall(name, argsOf(args)), answer = await runVerb(ioFor(by), verb, input);
    return { content: [{ type: "text", text: answer.text }], ...(answer.ok ? {} : { isError: true }) };
  } });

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
    if (!request.headers["content-type"]?.includes("application/json")) fail("Send JSON (Content-Type: application/json).", 415);
    try { return JSON.parse((await body(request, limit)).toString("utf8")); } catch { return fail("That body is not valid JSON."); }
  };
  const text = (value: unknown, max = 200) => typeof value === "string" && value.length <= max ? value : null;
  const finite = (value: unknown) => typeof value === "number" && Number.isFinite(value);
  const boardOf = async (url: URL) => { try { return await open(await resolveBoard(root, url.searchParams.get("board"))); } catch (error) { return fail((error as Error).message, 404); } };

  /** Handle board, agent and MCP routes; false for anything else (static files). */
  async function handle(request: IncomingMessage, response: ServerResponse): Promise<boolean> {
    const url = new URL(request.url ?? "/", "http://localhost"), path = url.pathname, method = request.method ?? "GET";
    if (!(path === "/board" || path.startsWith("/board/") || path === "/boards" || path === "/agent" || path.startsWith("/agent/") || path === "/mcp")) return false;
    if (!allowed(request)) { reply(response, 403, { error: "Aboard only answers this app and local tools." }); return true; }
    try {
      if (path === "/board" && method === "GET") {
        const board = await boardOf(url);
        reply(response, 200, { rev: board.rev, document: board.store.getSnapshot().document, board: board.which, boards: boardList, fresh: fresh && board.which.toLowerCase() === DEFAULT_BOARD.toLowerCase(), build: options.build ?? "" });
      } else if (path === "/board" && method === "POST") {
        const board = await boardOf(url), input = await json(request);
        if (!Number.isInteger(input?.base)) fail("Send { base, document }.");
        reply(response, 200, board.push(input.base, input.document));
      } else if (path === "/board/events" && method === "GET") {
        const board = await boardOf(url), id = text(url.searchParams.get("tab"), 64) ?? randomUUID();
        response.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
        response.write("retry: 2000\n\n");
        const tab: Tab = { id, response, presence: board.tabs.get(id)?.presence ?? null, active: Date.now() };
        board.tabs.set(id, tab);
        board.send(tab, "hello", { build: options.build ?? "" });
        board.send(tab, "board", { rev: board.rev, document: board.store.getSnapshot().document });
        const ping = setInterval(() => response.write(": ping\n\n"), 15_000);
        request.on("close", () => { clearInterval(ping); if (board.tabs.get(id) === tab) board.tabs.delete(id); });
      } else if (path === "/board/presence" && method === "POST") {
        const board = await boardOf(url), input = await json(request, 1 << 20), tab = board.tabs.get(text(input?.tab, 64) ?? "");
        if (tab) {
          const view = input.view && ["x", "y", "width", "height"].every(key => finite(input.view[key])) ? { x: input.view.x, y: input.view.y, width: input.view.width, height: input.view.height } : null;
          const ids = Array.isArray(input.selection) ? input.selection.map((id: unknown) => text(id)).filter(Boolean).slice(0, 500) : [];
          tab.presence = { view, selection: ids, open: text(input.open), folder: text(input.folder), editing: text(input.editing) };
          if (input.active === true) tab.active = Date.now();
        }
        reply(response, 204);
      } else if (path === "/boards" && method === "GET") reply(response, 200, { boards: await boardSummaries(root) });
      else if (path === "/boards" && method === "POST") {
        const input = await json(request, 1 << 12);
        let name = "";
        try { name = await queue(() => createBoard(root, String(input?.title ?? ""))); } catch (error) { fail((error as Error).message); }
        boardList = await listBoards(root);
        await queue(() => commit(root, person, `Make the board ${name}`));
        reply(response, 201, { name });
      } else if (path === "/board/move" && method === "POST") {
        const board = await boardOf(url), input = await json(request, 1 << 16);
        try { reply(response, 200, await moveBetween(board, input?.ids, input?.to, person)); } catch (error) { fail((error as Error).message); }
      } else if (path === "/board/assets" && (method === "PUT" || method === "POST")) {
        if (!request.headers["content-type"]?.startsWith("image/")) fail("Send the picture's bytes with an image/* Content-Type.", 415);
        try { reply(response, 201, await storeIncoming(root, new Uint8Array(await body(request, 16 << 20)))); }
        catch (error) { fail((error as Error).message); }
      } else if (path.startsWith("/board/files/") && (method === "GET" || method === "HEAD")) {
        const file = localFile(root, publicDir, path), type = IMAGE_TYPES[extname(path).toLowerCase()];
        const bytes = file && type ? await readFile(file).catch(() => null) : null;
        if (!bytes) { reply(response, 404); return true; }
        response.writeHead(200, { "Content-Type": type, "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" }).end(method === "HEAD" ? undefined : bytes);
      } else if (path === "/agent" && method === "GET") {
        reply(response, 200, { name: SERVER_INFO.title, folder: root, boards: boardList, items: home.store.getSnapshot().document.items.length,
          use: "The files in the folder are the board. Commands: node scripts/a-board.mjs --help. MCP (for clients without a shell): POST /mcp." });
      } else if (path === "/agent/commit" && method === "POST") {
        const input = await json(request, 1 << 16), by = text(input?.agent, 60) ?? "Agent", message = text(input?.message, 2000) ?? fail("Send { message, agent }.");
        reply(response, 200, { commit: await commitAs(by, message!) });
      }
      else if (path === "/agent/call" && method === "POST") {
        const input = await json(request);
        const name = text(input?.tool, 64), by = text(input?.agent, 60) ?? "Agent";
        if (!name || !tools.some(tool => tool.name === name)) fail(`Unknown tool. Tools: ${tools.map(tool => tool.name).join(", ")}.`, 404);
        reply(response, 200, await callTool(name!, input.arguments ?? input.args ?? {}, by));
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
    commitAs,
    /** Announce this server so agents' CLI calls go through it instead of the folder. */
    async announce(url: string) { await mkdir(boardPaths(root).own, { recursive: true }); await writeFile(boardPaths(root).server, `${JSON.stringify({ url, pid: process.pid })}\n`); },
    async close() {
      watcher?.close();
      for (const timer of scanTimers.values()) clearTimeout(timer);
      await flush();
      for (const live of ready.values()) for (const tab of live.tabs.values()) tab.response.end();
      await rm(boardPaths(root).server, { force: true });
    },
  };
}
export interface BoardHostOptions {
  /** The boards: a folder under git (~/Aboard by default), the home board at its root and one per A- folder. */
  dir: string;
  /** The app's static files, for pictures under /assets. */
  publicDir: string;
  /** Origins allowed to drive the board, e.g. http://127.0.0.1:4180. Anything else is refused. */
  origins: readonly string[];
  /** A retired Franklin board folder (board.json and assets/) to bring over into an empty board. */
  legacy?: string;
  /** Which build of the app is served; tabs running another one reload instead of syncing old code. */
  build?: string;
  now?: () => Date;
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
    const input = argsOf(args);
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
async function callOnce(root: string, publicDir: string, tool: string, args: unknown, by: string, options: { now?: () => Date; legacy?: string }): Promise<Omit<AgentResult, "summary">> {
  return withBoardLock(root, async () => {
    // Someone looking or waiting has finished their own edits: loose changes are someone else's.
    await prepareRoot(root, publicDir, options.legacy, tool === "glance" || tool === "wait_for_changes");
    const input = argsOf(args), boards = await listBoards(root);
    let which: string;
    try { which = await resolveBoard(root, input.board); } catch (error) { return { content: [{ type: "text" as const, text: (error as Error).message }], isError: true }; }
    delete input.board;
    let state = await settle(root, which);
    const store = createBoardStore(state.document, { historyLimit: 1 });
    let changed = false;
    store.onCommit(() => { changed = true; });
    const agent = engine(store, root, which, publicDir, () => state, gitChanges(root, which, () => state.layout, async () => {}), () => boards, { now: options.now });
    const result = await agent.call(tool, input, { agent: by });
    if (changed) {
      state = await writeBoard({ root, board: which }, state, JSON.parse(JSON.stringify(store.getSnapshot().document)), imageBytes(root, publicDir, options.legacy));
      await commit(root, by, `${by}: ${result.summary ?? "changed the board"}${which !== DEFAULT_BOARD ? ` in ${which}` : ""}`, false, tool === "arrange_items" ? LAYOUT : undefined);
    }
    return strip(result);
  });
}

/** Commit everything on the folder, signed by `by`, when no server is running. New files are placed first. */
export async function commitFolder(root: string, publicDir: string, by: string, message: string, legacy?: string) {
  return withBoardLock(root, async () => {
    await prepareRoot(root, publicDir, legacy, false);
    for (const name of await listBoards(root)) await settle(root, name);
    return commit(root, by, message);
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
    /** The a-board commands' view of the board, signed by `by`. */
    io(by = "Agent"): VerbIO { return { root: dir, call: (tool, args) => this.call(tool, args, by), commit: message => this.commit(`${by}: ${message}`, by) }; },
    /** Commit everything pending, signed by `by`. Returns the commit, or null when there was nothing to commit. */
    async commit(message: string, by = "Agent"): Promise<string | null> {
      const url = await server();
      if (!url) return commitFolder(dir, publicDir, by, message, legacy);
      const response = await fetch(`${url}/agent/commit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, agent: by }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? `The board server answered ${response.status}.`);
      return body.commit ?? null;
    },
  };
}
