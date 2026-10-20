import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createServer, request as httpRequest, type Server } from "node:http";
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sameBoardDocument, type BoardDocument, type BoardItem } from "../packages/board/src/core";
import { callBoardFile, createBoardHost, openBoardClient, runVerb, scanBoard, sniffImage, writeBoard, type BoardHost } from "../apps/server";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const GIF = "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const sleep = (ms: number) => new Promise(done => setTimeout(done, ms));
const git = (dir: string, ...args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
const scratch = async () => join(await mkdtemp(join(tmpdir(), "aboard-test-")), "Aboard");
const note = (id: string, text: string, extra: Partial<BoardItem> = {}): BoardItem => ({ id, type: "sticky", x: 0, y: 0, width: 210, height: 170, data: { text, color: "#fef3c7" }, ...extra });
const listing = async (dir: string) => (await readdir(dir, { recursive: true })).map(String).filter(path => !path.startsWith(".git")).sort();

async function start() {
  const dir = await scratch(), server: Server = createServer();
  await new Promise<void>(done => server.listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const host: BoardHost = await createBoardHost({ dir, publicDir: dir, origins: [origin], now: () => new Date(2026, 9, 20, 7, 0) });
  await host.announce(origin);
  server.on("request", async (request, response) => { if (!await host.handle(request, response)) response.writeHead(404).end(); });
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) => fetch(origin + path, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  const call = async (tool: string, args: unknown, agent = "Tester") => (await post("/agent/call", { tool, arguments: args, agent })).json();
  const body = async (tool: string, args: unknown, agent?: string) => { const result = await call(tool, args, agent); assert.ok(!result.isError, JSON.stringify(result)); return JSON.parse(result.content[0].text); };
  const mcp = async (message: unknown, session?: string) => {
    const response = await post("/mcp", message, session ? { "Mcp-Session-Id": session } : {});
    return { response, body: response.status === 200 ? await response.json() : null };
  };
  const board = async () => (await fetch(`${origin}/board`)).json();
  return { dir, origin, host, post, call, body, mcp, board, async stop() { await host.close(); server.closeAllConnections(); server.close(); await rm(join(dir, ".."), { recursive: true, force: true }); } };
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
        if (event && data && event !== "hello") seen.push({ event, data: JSON.parse(data) });
      }
    }
  })();
  await sleep(30);
  await during();
  await Promise.race([reading, sleep(2000)]);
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

test("the folder is the board: Markdown, pictures and directories, with layout beside them", async () => {
  const dir = await scratch();
  try {
    const empty = await scanBoard({ root: dir, board: "" });
    const board: BoardDocument = { version: 1, items: [
      note("n1", "Jessica — yoga\nBring the mat", { x: 10, y: 20, data: { text: "Jessica — yoga\nBring the mat", color: "#fce7f3", date: "2026-10-21T16:00" } }),
      { id: "d1", type: "text", x: 300, y: 20, width: 210, height: 297, data: { title: "Week plan", text: "- swim\n- shop", textRich: { markdown: "- swim\n- shop", state: { root: 1 } } } },
      { id: "f1", type: "folder", kind: "folder", x: 600, y: 20, width: 240, height: 240, folderLayout: "free", data: { title: "School", color: "#2a52d9" } },
      note("n2", "Permission slip", { folderId: "f1", x: 24, y: 24, stackId: "s1" }),
      note("n3", "# not a heading", { folderId: "f1", x: 30, y: 30, stackId: "s1" }),
      { id: "i1", type: "image", x: 0, y: 400, width: 90, height: 90, data: { src: `data:image/png;base64,${PNG}`, title: "Dot.png", caption: "A tiny dot", naturalWidth: 1, naturalHeight: 1 } },
    ] };
    const state = await writeBoard({ root: dir, board: "" }, empty, board, async src => new Uint8Array(Buffer.from(src.split(",")[1], "base64")));
    assert.deepEqual(await listing(dir), [".aboard", ".aboard/layout.json", ".aboard/rich.json", "Dot.png", "Dot.png.md", "Jessica — yoga.md", "School", "School/# not a heading.md", "School/Permission slip.md", "Week plan.md"]);
    assert.equal(await readFile(join(dir, "Jessica — yoga.md"), "utf8"), "---\ncolor: pink\ndate: 2026-10-21T16:00\n---\nJessica — yoga\nBring the mat");
    assert.equal(await readFile(join(dir, "Week plan.md"), "utf8"), "# Week plan\n\n- swim\n- shop");
    assert.equal(await readFile(join(dir, "School/# not a heading.md"), "utf8"), "---\nkind: note\n---\n# not a heading");
    assert.equal(await readFile(join(dir, "Dot.png.md"), "utf8"), "A tiny dot");
    const layout = JSON.parse(await readFile(join(dir, ".aboard/layout.json"), "utf8"));
    assert.deepEqual(Object.keys(layout.items), ["n1", "d1", "f1", "n2", "n3", "i1"], "paint order is layout order");
    assert.deepEqual(layout.items.f1, { path: "School", x: 600, y: 20, w: 240, h: 240, color: "#2a52d9", arrange: "free" });
    assert.equal(layout.items.n2.stack, "s1", "a stack is a paperclip: it lives in the layout, not in the notes");
    // Read back, everything is as written; the picture now points at its own file.
    const image = state.document.items.find(item => item.id === "i1")!;
    assert.deepEqual(image.data, { src: "/board/files/Dot.png", title: "Dot.png", caption: "A tiny dot", naturalWidth: 1, naturalHeight: 1 });
    assert.ok(sameBoardDocument({ version: 1, items: board.items.filter(item => item.id !== "i1") }, { version: 1, items: state.document.items.filter(item => item.id !== "i1") }));
    // Writing the same board again touches nothing.
    const before = await listing(dir), again = await writeBoard({ root: dir, board: "" }, state, state.document, async () => { throw new Error("no fetch"); });
    assert.ok(sameBoardDocument(again.document, state.document));
    assert.deepEqual(await listing(dir), before);
  } finally { await rm(join(dir, ".."), { recursive: true, force: true }); }
});

test("titles rename files; renames and new files made outside Aboard keep or get their place", async () => {
  const dir = await scratch();
  try {
    let state = await writeBoard({ root: dir, board: "" }, await scanBoard({ root: dir, board: "" }), { version: 1, items: [note("n1", "Shopping", { x: 5, y: 6 }), { id: "f1", type: "folder", kind: "folder", x: 400, y: 0, width: 240, height: 240, data: { title: "Errands" } }, note("n2", "Post office", { folderId: "f1" })] }, async () => new Uint8Array());
    const retitle = (items: BoardItem[]) => items.map(item => item.id === "n1" ? { ...item, data: { ...item.data as object, text: "Groceries\nMilk" } } : item.id === "f1" ? { ...item, data: { title: "Chores" } } : item);
    state = await writeBoard({ root: dir, board: "" }, state, { version: 1, items: retitle(state.document.items) }, async () => new Uint8Array());
    assert.deepEqual((await listing(dir)).filter(path => !path.startsWith(".aboard")), ["Chores", "Chores/Post office.md", "Groceries.md"]);
    // Someone renames and moves files by hand, and drops in a new one.
    await rename(join(dir, "Groceries.md"), join(dir, "Shop list.md"));
    await mkdir(join(dir, "Chores/Deep"), { recursive: true });
    await writeFile(join(dir, "Chores/Deep/ignored.md"), "folders don't nest");
    await writeFile(join(dir, "Call the plumber.md"), "Call the plumber");
    const was = new Map([["Groceries.md", "Groceries\nMilk"]]);
    const read = await scanBoard({ root: dir, board: "" }, async path => was.get(path) ?? null);
    assert.equal(read.placed, true);
    const byText = (text: string) => read.document.items.find(item => (item.data as { text?: string }).text?.startsWith(text))!;
    assert.equal(byText("Groceries").id, "n1", "a renamed file keeps its id");
    assert.deepEqual([byText("Groceries").x, byText("Groceries").y], [5, 6], "and its place");
    const plumber = byText("Call the plumber");
    assert.ok(plumber.id !== "n1" && !read.document.items.some(item => item !== plumber && item.x === plumber.x && item.y === plumber.y), "new files get an id and free space");
    assert.equal(read.document.items.some(item => (item.data as { text?: string }).text === "folders don't nest"), false);
  } finally { await rm(join(dir, ".."), { recursive: true, force: true }); }
});

test("MCP is for clients without a shell: the files, plus glance, wait and show", async () => {
  const board = await start();
  try {
    const init = await board.mcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", clientInfo: { name: "claude-desktop", version: "1" }, capabilities: {} } });
    const session = init.response.headers.get("mcp-session-id")!;
    assert.match(init.body.result.instructions, /Start with glance/);
    const list = await board.mcp({ jsonrpc: "2.0", id: 2, method: "tools/list" }, session);
    assert.deepEqual(list.body.result.tools.map((tool: { name: string }) => tool.name), ["read", "write", "glance", "wait", "show"]);
    const call = async (name: string, args: unknown) => (await board.mcp({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name, arguments: args } }, session)).body.result;
    const seen = await events(board.origin, 2, () => call("write", { path: "Jessica — yoga.md", content: "---\ncolor: pink\ndate: 2026-10-20T16:00\n---\nJessica — yoga" }));
    assert.equal(seen[1]?.event, "board", "tabs hear about the new note");
    assert.ok(seen[1].data.document.items.some((item: any) => item.data.text === "Jessica — yoga"));
    assert.equal(git(board.dir, "log", "-1", "--format=%an|%s"), "Claude Desktop|Claude Desktop: wrote A-Demo/Jessica — yoga.md");
    assert.equal((await call("read", {})).content[0].text, "A-Demo/", "~/Aboard holds only boards");
    assert.match((await call("read", { path: "A-Demo" })).content[0].text, /Jessica — yoga\.md/);
    assert.match((await call("read", { path: "A-Demo/Jessica — yoga.md" })).content[0].text, /color: pink/);
    const look = (await call("glance", {})).content[0].text;
    assert.match(look, /^Tuesday 2026-10-20 07:00 · board A-Demo · rev /);
    assert.match(look, /Nobody has the board open right now\./);
    assert.equal((await call("write", { path: "../escape.md", content: "x" })).isError, true);
    assert.equal((await call("write", { path: "A-Demo/B/C/D.md", content: "x" })).isError, true, "folders don't nest");
    assert.equal((await board.mcp({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "add_items" } }, session)).body.error.code, -32602);
    assert.equal((await fetch(`${board.origin}/mcp`)).status, 405);
  } finally { await board.stop(); }
});

test("the a-board commands: write files, place, commit, and each reader's glance shows what others did", async () => {
  const dir = await scratch();
  const io = (by: string) => openBoardClient(dir, dir).io(by);
  try {
    assert.match((await runVerb(io("Codex"), "glance")).text, /Nobody has the board open/);
    await writeFile(join(dir, "A-Demo", "Today.md"), "Today\nSam swimming 17:30");
    // A stray at the root of ~/Aboard is filed onto A-Demo.
    await writeFile(join(dir, "Sam — swimming.md"), "---\ncolor: blue\ndate: 2026-10-21T17:30\n---\nSam — swimming");
    assert.deepEqual(await runVerb(io("Codex"), "place", { files: ["Sam — swimming.md"], near: "Today.md" }), { ok: true, text: "Placed A-Demo/Sam — swimming.md below A-Demo/Today.md." });
    assert.deepEqual(await runVerb(io("Codex"), "commit", { message: "Added Sam's swimming" }), { ok: true, text: `Committed ${git(dir, "rev-parse", "--short=7", "HEAD")}.` });
    assert.deepEqual(git(dir, "log", "--format=%an|%s").split("\n").slice(0, 2), ["Codex|Codex: Added Sam's swimming", "Codex|Codex: arranged a note"], "place commits only the layout; the content keeps its own message");
    const layout = JSON.parse(await readFile(join(dir, "A-Demo/.aboard/layout.json"), "utf8")), entry = (file: string) => Object.values(layout.items).find((item: any) => item.path === file) as any;
    assert.ok(entry("Sam — swimming.md").y > entry("Today.md").y && entry("Sam — swimming.md").x === entry("Today.md").x);
    await writeFile(join(dir, "A-Demo", "Codex thanks.md"), "Codex: thanks, Dad drives");
    await runVerb(io("Researcher"), "commit", { message: "Answered Codex" });
    const look = (await runVerb(io("Codex"), "glance")).text;
    assert.match(look, /Changed:\n  A-Demo\/Codex thanks\.md\nMentions you: A-Demo\/Codex thanks\.md/);
    assert.doesNotMatch(look, /Today\.md/, "Codex's own notes are not news to Codex");
    assert.deepEqual(await runVerb(io("Codex"), "tidy", { files: ["Today.md", "Sam — swimming.md", "A-Demo/Codex thanks.md"], layout: "row" }), { ok: true, text: "Lined up 3 items in a row." });
    assert.equal((await runVerb(io("Codex"), "place", { files: ["Nope.md"], near: "Today.md" })).ok, false);
    assert.equal((await runVerb(io("Codex"), "show", { files: ["Today.md"] })).ok, false, "nobody is looking");
    assert.equal((await runVerb(io("Codex"), "commit", { message: "" })).ok, false);
    assert.equal((await runVerb(io("Codex"), "glance", { files: ["../outside.md"] })).ok, false);
  } finally { await rm(join(dir, ".."), { recursive: true, force: true }); }
});

test("tab edits merge with agent changes, land in the files and are committed by the person", async () => {
  const board = await start();
  try {
    await board.body("add_items", { items: [{ kind: "note", text: "one" }, { kind: "note", text: "two" }] }, "Script");
    const first = await board.board();
    await board.body("update_items", { updates: [{ id: first.document.items[1].id, text: "two (agent)" }] });
    // The tab, still at its old revision, edits "one".
    const tabCopy = { ...first.document, items: first.document.items.map((item: any, index: number) => index === 0 ? { ...item, data: { ...item.data, text: "one (tab)" } } : item) };
    const merged = await (await board.post("/board", { base: first.rev, document: tabCopy })).json();
    assert.deepEqual(merged.document.items.map((item: any) => item.data.text), ["one (tab)", "two (agent)"]);
    await sleep(400);
    assert.deepEqual((await listing(board.dir)).filter(path => path.endsWith(".md")), ["A-Demo/one (tab).md", "A-Demo/two (agent).md"]);
    // A revision this server never saw: merge first, then retry.
    const stale = await board.post("/board", { base: 1, document: tabCopy });
    assert.equal(stale.status, 409);
    assert.equal((await stale.json()).latest.document.items.length, 2);
    // The person's edits are committed under their name before the next agent works.
    await board.body("glance", {}, "Codex");
    assert.match(git(board.dir, "log", "--format=%an|%s"), /\|Edited on the board\n/);
  } finally { await board.stop(); }
});

test("edits made outside Aboard come into the board and are committed as such", async () => {
  const board = await start();
  try {
    await writeFile(join(board.dir, "Back at 9.md"), "---\ncolor: green\n---\nBack at 9");
    let found: any;
    for (let tries = 0; tries < 30 && !found; tries++) { await sleep(100); found = (await board.board()).document.items.find((item: any) => item.data.text === "Back at 9"); }
    assert.ok(found, "the board picked up the new file");
    assert.equal(found.data.color, "#dcfce7");
    const glance = await board.body("glance", {}, "Codex");
    assert.equal(glance.changed[0].file, "A-Demo/Back at 9.md", "a stray at the root is filed onto A-Demo");
    assert.equal(git(board.dir, "log", "-1", "--format=%an|%s"), "Outside Aboard|Changes made outside Aboard");
  } finally { await board.stop(); }
});

test("folders made at the root are left alone; only A- folders are boards", async () => {
  const board = await start();
  try {
    // What Finder does: "untitled folder" first, renamed a moment later.
    await mkdir(join(board.dir, "untitled folder"));
    await sleep(400);
    await rename(join(board.dir, "untitled folder"), join(board.dir, "Trip"));
    await writeFile(join(board.dir, "Trip", "Tickets.md"), "Tickets");
    await sleep(2600);
    assert.deepEqual((await readdir(board.dir)).filter(name => !name.startsWith(".")).sort(), ["A-Demo", "Trip"]);
    assert.equal((await board.board()).document.items.length, 0, "an ordinary folder at the root is not on any board");
    await rename(join(board.dir, "Trip"), join(board.dir, "A-Trip"));
    await sleep(400);
    assert.deepEqual(JSON.parse((await board.call("read_board", { board: "Trip" })).content[0].text).items.map((item: any) => item.file), ["A-Trip/Tickets.md"], "named A-…, it is a board");
  } finally { await board.stop(); }
});

test("glance: each reader catches up from its own last look, through git", async () => {
  const board = await start();
  try {
    await board.body("add_items", { items: [{ kind: "note", text: "Groceries" }, { kind: "note", text: "Codex: check the printer" }] }, "Person");
    const first = await board.body("glance", {}, "Codex");
    assert.equal(first.changed.length, 2);
    assert.match(first.note, /first look/);
    assert.equal(first.mentioning_you.length, 1);
    assert.match((await board.body("glance", {}, "Codex")).note, /Nothing has changed/);
    const printer = first.changed.find((item: any) => /printer/.test(item.text)).id, groceries = first.changed.find((item: any) => item.text === "Groceries").id;
    await board.body("update_items", { updates: [{ id: groceries, append: "Eggs" }] }, "Researcher");
    await board.body("delete_items", { ids: [printer] }, "Person");
    const second = await board.body("glance", {}, "Codex");
    assert.deepEqual(second.changed.map((item: any) => item.text), ["Groceries\nEggs"]);
    assert.deepEqual(second.removed, ['"Codex: check the printer" (Codex check the printer.md)']);
    assert.equal((await board.body("glance", {}, "Researcher")).changed.length, 1, "another reader keeps its own place");
    assert.ok(git(board.dir, "for-each-ref", "--format=%(refname)", "refs/aboard/seen").includes("refs/aboard/seen/A-Demo/codex"));
    assert.match((await board.call("glance", { since: "nonsense" })).content[0].text, /not a revision/);
  } finally { await board.stop(); }
});

test("wait_for_changes wakes when a tab or another agent changes the board", async () => {
  const board = await start();
  try {
    await board.body("glance", {}, "Waiter");
    const started = Date.now(), waiting = board.call("wait_for_changes", { seconds: 20 }, "Waiter");
    await sleep(150);
    const current = await board.board();
    const tabNote = note("from-tab", "Waiter: yes, go ahead");
    await board.post("/board", { base: current.rev, document: { version: 1, items: [...current.document.items, tabNote] } });
    const woke = JSON.parse((await waiting).content[0].text);
    assert.equal(woke.waited, "changed");
    assert.ok(Date.now() - started < 5000);
    assert.deepEqual(woke.changed.map((item: any) => item.text), ["Waiter: yes, go ahead"]);
    const quiet = JSON.parse((await board.call("wait_for_changes", { seconds: 0.3, mentioning: true }, "Waiter")).content[0].text);
    assert.match(quiet.waited, /Nothing mentioning Waiter changed/);
  } finally { await board.stop(); }
});

test("presence tells agents what the person sees; pictures become files", async () => {
  const board = await start();
  try {
    await events(board.origin, 1, async () => {
      assert.equal((await board.post("/board/presence", { tab: "test", active: true, view: { x: 0, y: 0, width: 900, height: 600 }, selection: [], open: null, folder: null, editing: null })).status, 204);
      const added = await board.call("add_items", { items: [{ kind: "image", url: `data:image/png;base64,${PNG}`, title: "Dot", caption: "Tiny" }] });
      assert.ok(!added.isError, JSON.stringify(added));
      const outline = await board.body("read_board", {});
      assert.deepEqual(outline.user.view, { x: 0, y: 0, width: 900, height: 600 });
      assert.equal(outline.items[0].file, "A-Demo/Dot.png");
      assert.equal(await readFile(join(board.dir, "A-Demo/Dot.png.md"), "utf8"), "Tiny");
      assert.equal((await fetch(`${board.origin}/board/files/A-Demo/Dot.png`)).headers.get("content-type"), "image/png");
      const look = await board.call("read_items", { ids: [outline.items[0].id], images: true });
      assert.equal(look.content.at(-1).data, PNG);
    });
    const upload = await fetch(`${board.origin}/board/assets`, { method: "PUT", headers: { "Content-Type": "image/gif" }, body: Buffer.from(GIF, "base64") });
    assert.equal(upload.status, 201);
    assert.match((await upload.json()).src, /^\/board\/files\/\.aboard\/incoming\//);
    assert.equal((await fetch(`${board.origin}/board/files/.git/config`)).status, 404);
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

test("without a server, agents work on the folder and commit; waiting watches it", async () => {
  const dir = await scratch();
  try {
    const added = await callBoardFile(dir, dir, "add_items", { items: [{ kind: "note", text: "Bins out tonight" }] }, "Morning routine");
    assert.ok(!added.isError);
    assert.equal(git(dir, "log", "-1", "--format=%an|%s"), "Morning routine|Morning routine: added a note");
    const client = openBoardClient(dir, dir);
    assert.equal(await client.server(), null);
    assert.equal(JSON.parse((await client.call("read_board", {}, "Agent")).content[0].text as string).items[0].file, "A-Demo/Bins out tonight.md");
    await Promise.all([1, 2, 3].map(index => callBoardFile(dir, dir, "add_items", { items: [{ kind: "note", text: `parallel ${index}` }] })));
    assert.equal((await listing(dir)).filter(path => path.endsWith(".md")).length, 4, "the lock serializes writers");
    await callBoardFile(dir, dir, "glance", {}, "Night shift");
    const waiting = callBoardFile(dir, dir, "wait_for_changes", { seconds: 10 }, "Night shift");
    await sleep(300);
    await writeFile(join(dir, "Back at 9.md"), "Back at 9");
    const woke = JSON.parse((await waiting).content[0].text as string);
    assert.equal(woke.waited, "changed");
    assert.equal(woke.changed[0].text, "Back at 9");
  } finally { await rm(join(dir, ".."), { recursive: true, force: true }); }
});

test("an empty board brings over the retired Franklin board", async () => {
  const dir = await scratch(), legacy = join(dir, "..", "franklin");
  try {
    await mkdir(join(legacy, "assets"), { recursive: true });
    await writeFile(join(legacy, "assets", "a.png"), Buffer.from(PNG, "base64"));
    await writeFile(join(legacy, "board.json"), JSON.stringify({ version: 1, rev: 9, items: [
      { id: "old", type: "sticky", x: 1, y: 2, width: 210, height: 170, data: { text: "Night notes", tone: 5 } },
      { id: "pic", type: "image", x: 300, y: 2, width: 90, height: 90, data: { src: "/board/assets/a.png", title: "Sunset", caption: "", naturalWidth: 1, naturalHeight: 1 } },
    ] }));
    const result = await callBoardFile(dir, dir, "read_board", {}, "Agent", { legacy });
    const items = JSON.parse(result.content[0].text as string).items;
    assert.deepEqual(items.map((item: any) => [item.kind, item.file, item.color]), [["note", "A-Demo/Night notes.md", "charcoal"], ["image", "A-Demo/Sunset.png", undefined]]);
    assert.match(git(dir, "log", "--format=%s"), /Bring over the Franklin board/);
  } finally { await rm(join(dir, ".."), { recursive: true, force: true }); }
});

test("every A- folder is a board of its own; things move between boards as files", async () => {
  const board = await start();
  try {
    await mkdir(join(board.dir, "A-plans"));
    await writeFile(join(board.dir, "A-plans", "Plan.md"), "# Plan\n\nDraft");
    const home = await board.body("add_items", { items: [{ kind: "note", text: "Loose idea" }, { kind: "folder", title: "Trip", items: [{ kind: "note", text: "Tickets" }] }] }, "Codex");
    const outline = await board.body("read_board", {});
    assert.equal(outline.board, "A-Demo");
    assert.deepEqual(outline.boards, ["A-Demo", "A-plans"]);
    assert.equal(outline.items.some((item: any) => item.text === "Plan"), false, "an A- folder is not a folder on the home board");
    const demo = await board.body("read_board", { board: "A-plans" });
    assert.deepEqual(demo.items.map((item: any) => [item.kind, item.title, item.file]), [["document", "Plan", "A-plans/Plan.md"]]);
    for (const reader of ["Codex", "Researcher"]) { await board.body("glance", { board: "A-plans" }, reader); await board.body("glance", {}, reader); }
    // Move the folder (with its note) and the loose note from home to A-plans.
    const ids = home.added.filter((item: any) => !item.in).map((item: any) => item.id);
    assert.deepEqual(await (await board.post("/board/move", { ids, to: "A-plans" })).json(), { moved: 3, to: "A-plans" });
    assert.deepEqual((await listing(board.dir)).filter(path => path.endsWith(".md")), ["A-plans/Loose idea.md", "A-plans/Plan.md", "A-plans/Trip/Tickets.md"]);
    assert.match(git(board.dir, "log", "-1", "--format=%s"), /: moved 3 items from A-Demo to A-plans$/);
    const after = await board.body("read_board", { board: "A-plans" });
    assert.deepEqual(after.items.map((item: any) => item.id).sort(), [...ids, home.added.find((item: any) => item.in).id, demo.items[0].id].sort(), "ids travel with the files");
    // The person's move is news to every agent, here and from home.
    const seen = await board.body("glance", { board: "A-plans" }, "Researcher");
    assert.ok(seen.changed.some((item: any) => item.file === "A-plans/Loose idea.md") && seen.changed.some((item: any) => item.file === "A-plans/Trip/Tickets.md"));
    assert.equal((await board.body("glance", {}, "Researcher")).elsewhere?.["A-plans"] > 0, true, "a glance at home mentions the other boards that changed");
    // The person moves one back from the browser.
    const tickets = after.items.find((item: any) => item.text === "Tickets").id;
    const back = await board.post("/board/move?board=plans", { ids: [tickets], to: "Demo" });
    assert.deepEqual(await back.json(), { moved: 1, to: "A-Demo" }, "boards answer to their name without A- too");
    assert.equal(JSON.parse((await board.call("read_board", { board: "a-PLANS" })).content[0].text).board, "A-plans", "and whatever the case: the folder's spelling wins");
    assert.ok((await listing(board.dir)).includes("A-Demo/Tickets.md"));
    // Boards list with what's on them, and new ones are folders.
    assert.deepEqual((await (await fetch(`${board.origin}/boards`)).json()).boards, [{ name: "A-Demo", items: 1 }, { name: "A-plans", items: 3 }]);
    assert.deepEqual(await (await board.post("/boards", { title: "Trip / plans" })).json(), { name: "A-Trip plans" });
    assert.ok((await listing(board.dir)).includes("A-Trip plans/.aboard/layout.json"));
    // A confused tab on home sends A-plans's items with home's: they are refused, the rest is kept.
    const homeNow = await board.board(), demoNow = await board.board().then(() => fetch(`${board.origin}/board?board=A-plans`)).then(response => response.json());
    const mixed = { version: 1, items: [...homeNow.document.items, ...demoNow.document.items, note("fresh-home", "New on home")] };
    const pushed = await (await board.post("/board", { base: homeNow.rev, document: mixed })).json();
    assert.deepEqual(pushed.document.items.map((item: any) => item.id).sort(), [...homeNow.document.items.map((item: any) => item.id), "fresh-home"].sort());
    assert.match((await board.call("read_board", { board: "A-nowhere" })).content[0].text, /There is no board "A-nowhere". Boards: A-Demo, A-Trip plans, A-plans/);
    assert.equal((await fetch(`${board.origin}/board?board=A-nowhere`)).status, 404);
  } finally { await board.stop(); }
});

test("without a server, boards work on the folder too, and mv moves a note to another board", async () => {
  const dir = await scratch();
  try {
    await callBoardFile(dir, dir, "add_items", { items: [{ kind: "note", text: "Pack the tent" }] }, "Morning routine");
    await mkdir(join(dir, "A-camping"));
    await rename(join(dir, "A-Demo", "Pack the tent.md"), join(dir, "A-camping", "Pack the tent.md"));
    const camping = JSON.parse((await callBoardFile(dir, dir, "read_board", { board: "A-camping" })).content[0].text as string);
    assert.deepEqual(camping.items.map((item: any) => item.file), ["A-camping/Pack the tent.md"]);
    assert.equal(JSON.parse((await callBoardFile(dir, dir, "read_board", {})).content[0].text as string).items.length, 0);
  } finally { await rm(join(dir, ".."), { recursive: true, force: true }); }
});
