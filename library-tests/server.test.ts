import test from "node:test";
import assert from "node:assert/strict";
import { createServer, request as httpRequest, type Server } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { callBoardFile, createBoardHost, openBoardClient, sniffImage, type BoardHost } from "../apps/server";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const GIF = "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

async function start() {
  // A board folder that doesn't exist yet, as in a fresh clone.
  const dir = join(await mkdtemp(join(tmpdir(), "franklin-test-")), "board"), server: Server = createServer();
  await new Promise<void>(done => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const host: BoardHost = await createBoardHost({ dir, publicDir: dir, origins: [origin], now: () => new Date(2026, 9, 20, 7, 0) });
  await host.announce(origin);
  server.on("request", async (request, response) => { if (!await host.handle(request, response)) response.writeHead(404).end(); });
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) => fetch(origin + path, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  const mcp = async (message: unknown, session?: string) => {
    const response = await post("/mcp", message, session ? { "Mcp-Session-Id": session } : {});
    return { response, body: response.status === 200 ? await response.json() : null };
  };
  return { dir, origin, host, post, mcp, async stop() { await host.close(); server.closeAllConnections(); server.close(); await rm(join(dir, ".."), { recursive: true, force: true }); } };
}
/** Read server-sent events until `count` of them have arrived. */
async function events(origin: string, count: number, during: () => Promise<unknown>) {
  const controller = new AbortController(), response = await fetch(`${origin}/board/events?tab=test`, { signal: controller.signal });
  const reader = response.body!.getReader(), decoder = new TextDecoder(), seen: { event: string; data: any }[] = [];
  let buffer = "";
  const reading = (async () => {
    while (seen.length < count) {
      const { value, done } = await reader.read(); if (done) break;
      buffer += decoder.decode(value, { stream: true });
      for (let end; (end = buffer.indexOf("\n\n")) >= 0;) {
        const block = buffer.slice(0, end); buffer = buffer.slice(end + 2);
        const event = /^event: (.+)$/m.exec(block)?.[1], data = /^data: (.+)$/m.exec(block)?.[1];
        if (event && data) seen.push({ event, data: JSON.parse(data) });
      }
    }
  })();
  await new Promise(done => setTimeout(done, 30));
  await during();
  await Promise.race([reading, new Promise(done => setTimeout(done, 2000))]);
  controller.abort();
  return seen;
}

test("sniffImage reads sizes from PNG, GIF and JPEG headers", () => {
  assert.deepEqual(sniffImage(Buffer.from(PNG, "base64")), { mime: "image/png", ext: "png", width: 1, height: 1 });
  assert.deepEqual(sniffImage(Buffer.from(GIF, "base64")), { mime: "image/gif", ext: "gif", width: 1, height: 1 });
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, 0, 2, 0, 3, 3, 1, 34, 0, 2, 17, 1, 3, 17, 1]);
  assert.deepEqual(sniffImage(jpeg), { mime: "image/jpeg", ext: "jpg", width: 3, height: 2 });
  assert.equal(sniffImage(new TextEncoder().encode("not a picture at all")), null);
});

test("MCP over HTTP: initialize, list tools, call them, and every tab hears about it", async () => {
  const board = await start();
  try {
    const init = await board.mcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", clientInfo: { name: "claude-code", version: "1" }, capabilities: {} } });
    const session = init.response.headers.get("mcp-session-id")!;
    assert.equal(init.body.result.protocolVersion, "2025-06-18");
    assert.match(init.body.result.instructions, /Start every task with glance/);
    assert.equal((await board.mcp({ jsonrpc: "2.0", method: "notifications/initialized" }, session)).response.status, 202);
    const list = await board.mcp({ jsonrpc: "2.0", id: 2, method: "tools/list" }, session);
    assert.deepEqual(list.body.result.tools.map((tool: { name: string }) => tool.name), ["read_board", "read_items", "add_items", "update_items", "arrange_items", "organize_items", "delete_items", "glance", "wait_for_changes", "show_items"]);
    const seen = await events(board.origin, 3, () => board.mcp({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "add_items", arguments: { items: [{ kind: "note", text: "Jessica: yoga", date: "2026-10-20T16:00" }] } } }, session));
    assert.deepEqual(seen.map(event => event.event), ["board", "board", "activity"]);
    assert.equal(seen[1].data.rev, 1);
    assert.deepEqual(seen[2].data, { agent: "Claude Code", summary: "added a note" });
    const read = await board.mcp({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "read_board", arguments: {} } }, session);
    const outline = JSON.parse(read.body.result.content[0].text);
    assert.equal(outline.items[0].text, "Jessica: yoga");
    assert.equal(outline.now, "Tuesday 2026-10-20 07:00");
    const bad = await board.mcp({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "update_items", arguments: { updates: [{ id: "zzzz", text: "x" }] } } }, session);
    assert.equal(bad.body.result.isError, true);
    assert.equal((await board.mcp({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "nope" } }, session)).body.error.code, -32602);
    assert.equal((await fetch(`${board.origin}/mcp`)).status, 405);
  } finally { await board.stop(); }
});

test("tab pushes merge with agent changes made meanwhile, and the file follows", async () => {
  const board = await start();
  try {
    await board.post("/agent/call", { tool: "add_items", arguments: { items: [{ kind: "note", text: "one" }, { kind: "note", text: "two" }] }, agent: "Script" });
    const first = await (await fetch(`${board.origin}/board`)).json();
    assert.equal(first.rev, 1);
    // An agent edits "two" while a tab, still at revision 1, edits "one".
    await board.post("/agent/call", { tool: "update_items", arguments: { updates: [{ id: first.document.items[1].id, text: "two (agent)" }] } });
    const tabCopy = { ...first.document, items: first.document.items.map((item: any, index: number) => index === 0 ? { ...item, data: { ...item.data, text: "one (tab)" } } : item) };
    const merged = await (await board.post("/board", { base: 1, document: tabCopy })).json();
    assert.equal(merged.rev, 3);
    assert.deepEqual(merged.document.items.map((item: any) => item.data.text), ["one (tab)", "two (agent)"]);
    await new Promise(done => setTimeout(done, 300));
    const saved = JSON.parse(await readFile(join(board.dir, "board.json"), "utf8"));
    assert.equal(saved.rev, 3);
    assert.deepEqual(saved.items.map((item: any) => item.data.text), ["one (tab)", "two (agent)"]);
  } finally { await board.stop(); }
});

test("presence tells agents what the person sees; pictures are stored with the board", async () => {
  const board = await start();
  try {
    await events(board.origin, 1, async () => {
      assert.equal((await board.post("/board/presence", { tab: "test", active: true, view: { x: 0, y: 0, width: 900, height: 600 }, selection: [], open: null, folder: null, editing: null })).status, 204);
      const added = await (await board.post("/agent/call", { tool: "add_items", arguments: { items: [{ kind: "image", url: `data:image/png;base64,${PNG}`, caption: "Tiny" }] } })).json();
      assert.ok(!added.isError, JSON.stringify(added));
      const outline = JSON.parse((await (await board.post("/agent/call", { tool: "read_board", arguments: {} })).json()).content[0].text);
      assert.deepEqual(outline.user.view, { x: 0, y: 0, width: 900, height: 600 });
      const image = (await (await fetch(`${board.origin}/board`)).json()).document.items[0];
      assert.match(image.data.src, /^\/board\/assets\/[\w-]+\.png$/);
      assert.equal((await fetch(board.origin + image.data.src)).headers.get("content-type"), "image/png");
      const look = await (await board.post("/agent/call", { tool: "read_items", arguments: { ids: [outline.items[0].id], images: true } })).json();
      assert.equal(look.content.at(-1).type, "image");
      assert.equal(look.content.at(-1).data, PNG);
    });
    const upload = await fetch(`${board.origin}/board/assets`, { method: "PUT", headers: { "Content-Type": "image/gif" }, body: Buffer.from(GIF, "base64") });
    assert.equal(upload.status, 201);
    assert.equal((await fetch(`${board.origin}/board/assets`, { method: "PUT", headers: { "Content-Type": "image/png" }, body: "nope" })).status, 400);
  } finally { await board.stop(); }
});

test("pages from other origins can't touch the board", async () => {
  const board = await start();
  try {
    assert.equal((await board.post("/agent/call", { tool: "read_board" }, { Origin: "http://evil.example" })).status, 403);
    // fetch rewrites Host and Sec-Fetch-*, so these go out exactly as a browser (or a rebinding attack) would send them.
    const raw = (headers: Record<string, string>) => new Promise<number>((done, fail) => httpRequest(`${board.origin}/board`, { headers }, response => { response.resume(); done(response.statusCode!); }).on("error", fail).end());
    assert.equal(await raw({ "Sec-Fetch-Site": "cross-site" }), 403);
    assert.equal(await raw({ "Sec-Fetch-Site": "same-site", Origin: board.origin.replace(/\d+$/, "1") }), 403);
    assert.equal(await raw({ Host: "attacker.example" }), 403);
    assert.equal(await raw({ "Sec-Fetch-Site": "same-origin", Origin: board.origin }), 200);
    assert.equal((await fetch(`${board.origin}/agent/call`, { method: "POST", headers: { "Content-Type": "text/plain" }, body: "{}" })).status, 415);
  } finally { await board.stop(); }
});

test("without a server, agents edit the board file directly", async () => {
  const dir = await mkdtemp(join(tmpdir(), "franklin-offline-"));
  try {
    const added = await callBoardFile(dir, dir, "add_items", { items: [{ kind: "note", text: "Bins out tonight" }] }, "Morning routine");
    assert.ok(!added.isError);
    const client = openBoardClient(dir, dir);
    assert.equal(await client.server(), null);
    const outline = JSON.parse((await client.call("read_board", {}, "Agent")).content[0].text as string);
    assert.equal(outline.items[0].text, "Bins out tonight");
    assert.equal(JSON.parse(await readFile(join(dir, "board.json"), "utf8")).rev, 1);
    await Promise.all([1, 2, 3].map(index => callBoardFile(dir, dir, "add_items", { items: [{ kind: "note", text: `parallel ${index}` }] })));
    assert.equal(JSON.parse(await readFile(join(dir, "board.json"), "utf8")).items.length, 4, "the lock serializes writers");
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("glance: each reader catches up on what changed since its own last look", async () => {
  const board = await start();
  const call = async (tool: string, args: unknown, agent: string) => {
    const result = await (await board.post("/agent/call", { tool, arguments: args, agent })).json();
    assert.ok(!result.isError, JSON.stringify(result));
    return JSON.parse(result.content[0].text);
  };
  try {
    await call("add_items", { items: [{ kind: "note", text: "Groceries" }, { kind: "note", text: "Codex: check the printer" }] }, "Person");
    const first = await call("glance", {}, "Codex");
    assert.equal(first.changed.length, 2);
    assert.match(first.note, /first look/);
    assert.equal(first.mentioning_you.length, 1, "items that say your name, like a person scanning the board for theirs");
    assert.match((await call("glance", {}, "Codex")).note, /Nothing has changed/);
    const printer = first.changed.find((item: any) => /printer/.test(item.text)).id, groceries = first.changed.find((item: any) => item.text === "Groceries").id;
    await call("update_items", { updates: [{ id: groceries, append: "Eggs" }] }, "Researcher");
    await call("delete_items", { ids: [printer] }, "Person");
    const second = await call("glance", {}, "Codex");
    assert.deepEqual(second.changed.map((item: any) => item.text), ["Groceries\nEggs"]);
    assert.deepEqual(second.removed, ['note "Codex: check the printer"']);
    assert.equal((await call("glance", {}, "Researcher")).changed.length, 1, "another reader keeps its own place");
  } finally { await board.stop(); }
});

test("wait_for_changes wakes when a tab or another agent changes the board", async () => {
  const board = await start();
  const call = (tool: string, args: unknown, agent: string) => board.post("/agent/call", { tool, arguments: args, agent }).then(response => response.json());
  try {
    await call("glance", {}, "Waiter");
    const started = Date.now(), waiting = call("wait_for_changes", { seconds: 20 }, "Waiter");
    await new Promise(done => setTimeout(done, 150));
    const current = await (await fetch(`${board.origin}/board`)).json();
    const note = { id: "from-tab", type: "sticky", x: 0, y: 0, width: 210, height: 170, data: { text: "Waiter: yes, go ahead", color: "#fef3c7" } };
    await board.post("/board", { base: current.rev, document: { version: 1, items: [...current.document.items, note] } });
    const woke = JSON.parse((await waiting).content[0].text);
    assert.equal(woke.waited, "changed");
    assert.ok(Date.now() - started < 5000);
    assert.deepEqual(woke.changed.map((item: any) => item.text), ["Waiter: yes, go ahead"]);
    const quiet = JSON.parse((await call("wait_for_changes", { seconds: 0.3, mentioning: true }, "Waiter")).content[0].text);
    assert.match(quiet.waited, /Nothing mentioning Waiter changed/);
  } finally { await board.stop(); }
});

test("without a server, waiting watches the file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "franklin-wait-"));
  try {
    await callBoardFile(dir, dir, "glance", {}, "Night shift");
    const waiting = callBoardFile(dir, dir, "wait_for_changes", { seconds: 10 }, "Night shift");
    await new Promise(done => setTimeout(done, 300));
    await callBoardFile(dir, dir, "add_items", { items: [{ kind: "note", text: "Back at 9" }] }, "Person");
    const woke = JSON.parse((await waiting).content[0].text as string);
    assert.equal(woke.waited, "changed");
    assert.equal(woke.changed[0].text, "Back at 9");
    const quiet = JSON.parse((await callBoardFile(dir, dir, "wait_for_changes", { seconds: 1 }, "Night shift")).content[0].text as string);
    assert.match(quiet.waited, /Nothing changed in 1 seconds/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
