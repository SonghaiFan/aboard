import test from "node:test";
import assert from "node:assert/strict";
import { createBoardStore, createBoardSync, mergeDocuments, rectIntersects, type BoardDocument, type BoardItem, type BoardRevision } from "../packages/board/src/core";
import { createBoardAgent, createRefs, findSpace, flow, type AgentResult, type AgentUser } from "../packages/board/src/agent";
import { whiteboardAgentKinds } from "../apps/playground/whiteboard-agent";

const note = (id: string, x: number, y: number, extra: Partial<BoardItem> = {}): BoardItem => ({ id, type: "sticky", x, y, width: 210, height: 170, data: { text: `${id} text`, color: "#fef3c7" }, ...extra });
const folder = (id: string, x: number, y: number): BoardItem => ({ id, type: "folder", kind: "folder", x, y, width: 240, height: 240, data: { title: id } });
const doc = (items: BoardItem[]): BoardDocument => ({ version: 1, items });
const setup = (items: BoardItem[] = [], user: AgentUser | null = null) => {
  const store = createBoardStore(doc(items)), agent = createBoardAgent({ store, kinds: whiteboardAgentKinds, user: () => user, now: () => new Date(2026, 9, 20, 7, 30) });
  const call = async (tool: string, args: unknown = {}) => agent.call(tool, args, { agent: "Test Agent" });
  return { store, agent, call, items: () => store.getSnapshot().document.items };
};
const body = (result: AgentResult) => { assert.ok(!result.isError, result.content[0].type === "text" ? result.content[0].text : "error"); return JSON.parse((result.content[0] as { text: string }).text); };
const failure = (result: AgentResult) => { assert.equal(result.isError, true); return (result.content[0] as { text: string }).text; };
const overlapping = (items: readonly BoardItem[]) => items.some((a, i) => items.some((b, j) => i < j && !a.folderId && !b.folderId && rectIntersects({ ...a, width: a.width - 1, height: a.height - 1 }, b)));

test("refs are short, unique, stable and accept full ids", () => {
  const ids = Array.from({ length: 600 }, () => crypto.randomUUID()), refs = createRefs(ids);
  const short = ids.map(refs.ref);
  assert.equal(new Set(short).size, ids.length);
  assert.ok(short.every(ref => ref.length >= 4 && ref.length <= 6));
  for (const [index, id] of ids.entries()) assert.deepEqual(refs.resolve(short[index]), { id });
  assert.deepEqual(refs.resolve(ids[3]), { id: ids[3] });
  assert.equal(createRefs([...ids].reverse()).ref(ids[7]), short[7]);
  assert.equal("error" in refs.resolve("zz"), true);
});

test("flow lays out aligned grids and findSpace keeps clear of obstacles on the asked side", () => {
  const block = flow([{ width: 100, height: 50 }, { width: 60, height: 80 }, { width: 100, height: 50 }, { width: 10, height: 10 }]);
  assert.deepEqual(block.offsets, [{ x: 0, y: 0 }, { x: 124, y: 0 }, { x: 0, y: 104 }, { x: 124, y: 104 }]);
  const near = { x: 0, y: 0, width: 100, height: 100 }, blocker = { x: 140, y: 0, width: 100, height: 100 };
  const spot = findSpace({ width: 80, height: 80 }, [near, blocker], { near, side: "right" });
  assert.ok(spot.x >= 124 && ![near, blocker].some(other => rectIntersects({ ...spot, width: 80, height: 80 }, other)));
});

test("read_board gives the date, the person, and an outline in reading order", async () => {
  const user: AgentUser = { view: { x: 0, y: 0, width: 1200, height: 800 }, selection: ["b"], open: null, folder: null, editing: [] };
  const { call, store } = setup([note("b", 400, 10), note("a", 10, 30), folder("f", 10, 400), note("inside", 0, 0, { folderId: "f" })], user);
  const outline = body(await call("read_board"));
  assert.equal(outline.now, "Tuesday 2026-10-20 07:30");
  assert.deepEqual(outline.contents, { items: 4, notes: 3, folders: 1 });
  assert.deepEqual(outline.items.map((item: { kind: string }) => item.kind), ["note", "note", "folder", "note"]);
  const refs = createRefs(store.getSnapshot().document.items.map(item => item.id));
  assert.deepEqual(outline.items.map((item: { id: string }) => item.id), ["a", "b", "f", "inside"].map(refs.ref));
  assert.equal(outline.items[0].color, "yellow");
  assert.equal(outline.items[3].in, refs.ref("f"));
  assert.equal(outline.items[3].x, undefined, "closed folders hide their contents' positions");
  assert.deepEqual(outline.user.selection, [refs.ref("b")]);
  assert.equal(body(await call("read_board", { scope: "selection" })).items.length, 1);
  assert.equal(body(await call("read_board", { query: "A TEXT" })).items.length, 1);
  assert.match(body(await setup().call("read_board")).user, /Nobody/);
});

test("add_items lands in the person's view, clear of everything, as one undo step", async () => {
  const user: AgentUser = { view: { x: 0, y: 0, width: 1200, height: 800 }, selection: [], open: null, folder: null, editing: [] };
  const { call, store, items } = setup([note("a", 495, 315)], user);
  const added = await call("add_items", { items: [{ kind: "note", text: "Swim kit", color: "blue", date: "2026-10-21T15:30" }, { kind: "note", text: "Yoga" }, { kind: "folder", title: "School", items: [{ kind: "note", text: "Permission slip" }] }] });
  assert.equal(added.summary, "added 2 notes and a folder");
  assert.equal(body(added).added.length, 4);
  assert.equal(items().length, 5);
  assert.ok(!overlapping(items()));
  for (const item of items().filter(item => !item.folderId)) assert.ok(item.x >= 0 && item.y >= 0 && item.x + item.width <= 1200 && item.y + item.height <= 800, "inside the view");
  const swim = items().find(item => (item.data as { text?: string }).text === "Swim kit")!;
  assert.deepEqual(swim.data, { text: "Swim kit", color: "#e0f2fe", date: "2026-10-21T15:30" });
  assert.equal(items().find(item => (item.data as { text?: string }).text === "Permission slip")!.folderId, items().find(item => item.kind === "folder")!.id);
  store.undo();
  assert.equal(items().length, 1);
});

test("add_items beside an item, into a folder, and refusals that change nothing", async () => {
  const { call, items } = setup([note("a", 0, 0), note("blocker", 250, 0), folder("f", 0, 600)]);
  const refs = () => createRefs(items().map(item => item.id));
  await call("add_items", { items: [{ kind: "note", text: "right of a" }], place: { near: refs().ref("a"), side: "right" } });
  const placed = items().at(-1)!;
  assert.ok(placed.x >= 234 && !overlapping(items()));
  await call("add_items", { items: [{ kind: "document", title: "Plan", text: "# Week" }], into: "f" });
  assert.equal(items().at(-1)!.folderId, "f");
  const before = items().length;
  assert.match(failure(await call("add_items", { items: [{ kind: "note", text: "ok" }, { kind: "note", color: "plaid" }] })), /notes come in yellow, peach/);
  assert.match(failure(await call("add_items", { items: [{ kind: "note", title: "x" }] })), /A note has no title/);
  assert.match(failure(await call("add_items", { items: [{ kind: "note", date: "next tuesday" }] })), /date must look like/);
  assert.match(failure(await call("add_items", { items: [{ kind: "folder", items: [{ kind: "folder" }] }] })), /Folders can't go inside folders|kind/);
  assert.match(failure(await call("add_items", { items: [{ kind: "image", url: "https://example.com/a.png" }] })), /Pictures can't be added here/);
  assert.equal(items().length, before);
});

test("update_items appends, recolors, clears dates and leaves items being typed in alone", async () => {
  const user: AgentUser = { view: null, selection: [], open: null, folder: null, editing: ["busy"] };
  const doc1: BoardItem = { id: "d", type: "text", x: 0, y: 400, width: 210, height: 297, data: { title: "Plan", text: "First", textRich: { markdown: "First", state: {} } } };
  const { call, store, items } = setup([note("n", 0, 0, { data: { text: "Shop", color: "#fef3c7", date: "2026-10-19" } }), doc1, note("busy", 300, 0)], user);
  const result = await call("update_items", { updates: [{ id: "n", append: "Milk", color: "green", date: "" }, { id: "d", append: "Second" }] });
  assert.equal(result.summary, "updated a note and a document");
  assert.deepEqual(items()[0].data, { text: "Shop\nMilk", color: "#dcfce7" });
  assert.deepEqual(items()[1].data, { title: "Plan", text: "First\n\nSecond" });
  store.undo();
  assert.equal((items()[0].data as { text: string }).text, "Shop");
  assert.match(failure(await call("update_items", { updates: [{ id: "n", text: "x" }, { id: "busy", text: "y" }] })), /Someone is typing in "busy text"/);
  assert.equal((items()[0].data as { text: string }).text, "Shop", "a refused update changes nothing");
  assert.match(failure(await call("update_items", { updates: [{ id: "d", width: 400 }] })), /fixed size/);
  assert.match(failure(await call("update_items", { updates: [{ id: "nope", text: "x" }] })), /Nothing on the board has the id "nope"/);
});

test("arrange, organize and delete keep containers valid", async () => {
  const { call, items, store } = setup([note("a", 0, 0), note("b", 0, 0), note("c", 900, 900), note("s1", 50, 50, { stackId: "s" }), note("s2", 60, 60, { stackId: "s" }), folder("f", 2000, 0)]);
  await call("arrange_items", { ids: ["a", "b", "c", "s1"], layout: "row" });
  const top = items().filter(item => ["a", "b", "c"].includes(item.id));
  assert.equal(new Set(top.map(item => item.y)).size, 1);
  assert.ok(!overlapping(top));
  assert.equal(items().find(item => item.id === "s1")!.x - items().find(item => item.id === "s2")!.x, -10, "a stack moves as one");
  const made = body(await call("organize_items", { action: "folder", ids: ["a", "b"], title: "Errands", color: "teal" }));
  const errands = items().find(item => createRefs(items().map(item => item.id)).ref(item.id) === made.folder)!;
  assert.deepEqual(errands.data, { title: "Errands", color: "#1f8a9a" });
  assert.deepEqual(items().filter(item => item.folderId === errands.id).map(item => item.id), ["a", "b"]);
  await call("organize_items", { action: "file", ids: ["c"], folder: "f" });
  assert.equal(items().find(item => item.id === "c")!.folderId, "f");
  await call("organize_items", { action: "unfile", ids: ["c"] });
  const c = items().find(item => item.id === "c")!;
  assert.ok(!c.folderId && c.x >= 2000 + 240);
  await call("organize_items", { action: "stack", ids: ["c", "s1"] });
  assert.equal(new Set(items().filter(item => ["c", "s1", "s2"].includes(item.id)).map(item => item.stackId)).size, 1);
  await call("organize_items", { action: "unstack", ids: ["c"] });
  assert.ok(items().every(item => !item.stackId));
  const deleted = await call("delete_items", { ids: [errands.id] });
  assert.equal(deleted.summary, "deleted a folder");
  assert.deepEqual(items().filter(item => ["a", "b"].includes(item.id)).map(item => item.folderId), [undefined, undefined]);
  store.undo();
  assert.equal(items().filter(item => item.folderId === errands.id).length, 2);
  await call("delete_items", { ids: [errands.id], contents: "delete" });
  assert.equal(items().some(item => ["a", "b"].includes(item.id)), false);
  assert.match(failure(await call("organize_items", { action: "folder", ids: ["f"] })), /folders can't be put in folders/);
  assert.match(failure(await call("show_items", {})), /Nobody has the board open/);
  assert.match(failure(await call("fly")), /Unknown tool "fly"/);
});

test("mergeDocuments keeps both sides' edits and repairs membership", () => {
  const base = doc([note("a", 0, 0), note("b", 100, 0), folder("f", 0, 300), note("c", 0, 0, { folderId: "f" })]);
  const mine = doc(base.items.map(item => item.id === "a" ? { ...item, x: 50 } : item).filter(item => item.id !== "b").concat(note("new", 9, 9)));
  const theirs = doc(base.items.map(item => item.id === "b" ? { ...item, y: 70 } : item.id === "a" ? { ...item, data: { text: "theirs", color: "#fef3c7" } } : item).filter(item => item.id !== "f"));
  const merged = mergeDocuments(base, mine, theirs);
  const byId = new Map(merged.items.map(item => [item.id, item]));
  assert.equal(byId.get("a")!.x, 50, "mine changed a: mine wins the whole item");
  assert.equal(byId.has("b"), false, "mine deleted b");
  assert.equal(byId.has("f"), false, "theirs deleted f");
  assert.equal(byId.get("c")!.folderId, undefined, "orphans return to the board");
  assert.ok(byId.has("new"));
});

test("sync pushes local edits, merges remote ones, and undo reverts what arrived", async () => {
  // A tiny host: one shared document, merged on push exactly like the server does.
  let host: BoardRevision = { rev: 1, document: doc([note("a", 0, 0), note("b", 300, 0)]) };
  const history = new Map([[1, host.document]]);
  const transport = { async push(base: number, document: BoardDocument) {
    const merged = base === host.rev ? document : mergeDocuments(history.get(base)!, document, host.document);
    host = { rev: host.rev + 1, document: merged }; history.set(host.rev, merged);
    return host;
  } };
  const store = createBoardStore(host.document), sync = createBoardSync(store, transport, host, { delay: 0 });
  const settle = () => new Promise(done => setTimeout(done, 20));
  store.move("a", { x: 40, y: 0 });
  await settle();
  assert.equal(host.document.items[0].x, 40);
  // An agent moves b on the host while this tab moves a again, before either hears of the other.
  const agentEdit = doc(host.document.items.map(item => item.id === "b" ? { ...item, y: 99 } : item));
  host = { rev: host.rev + 1, document: agentEdit }; history.set(host.rev, agentEdit);
  store.move("a", { x: 80, y: 0 });
  sync.receive(host);
  assert.deepEqual(store.getSnapshot().document.items.map(item => [item.x, item.y]), [[80, 0], [300, 99]]);
  await settle();
  assert.deepEqual(host.document.items.map(item => [item.x, item.y]), [[80, 0], [300, 99]]);
  store.undo();
  assert.equal(store.getSnapshot().document.items[1].y, 0, "undo takes back the change that arrived");
  sync.dispose();
});

test("sync only moves to a new revision once the tab has taken that board in", async () => {
  const pushes: number[] = [];
  const start: BoardRevision = { rev: 1, document: doc([note("a", 0, 0)]) };
  const store = createBoardStore(start.document), receive = store.receive;
  const sync = createBoardSync(store, { async push(base, document) { pushes.push(base); return { rev: base + 1, document }; } }, start, { delay: 0 });
  // The first board that arrives can't be taken in.
  let broken = true;
  store.receive = (value: unknown) => { if (broken) { broken = false; throw new Error("not now"); } receive(value); };
  assert.throws(() => sync.receive({ rev: 5, document: doc([note("a", 0, 0), note("b", 9, 9)]) }));
  store.move("a", { x: 30, y: 0 });
  await new Promise(done => setTimeout(done, 20));
  assert.deepEqual(pushes, [1], "the push still says it was made from revision 1, so the host merges b back in");
  sync.dispose();
});
