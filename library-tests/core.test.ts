import test from "node:test";
import assert from "node:assert/strict";
import { createBoardStore, snapPosition, validateDocument, screenToWorld, type BoardDocument } from "../packages/board/src/core";
import { sampleSpring } from "../packages/board/src/motion/spring";
const fixture = (): BoardDocument => ({ version: 1, items: [{ id: "a", type: "custom", x: 0, y: 0, width: 100, height: 80, data: { label: "Retain me" } }, { id: "b", type: "custom", x: 200, y: 150, width: 100, height: 80, data: null }] });
test("selection is session-only; move commits once, undo/redo restores exact documents", () => {
  const store = createBoardStore(fixture()), events: string[] = [];
  store.onCommit(event => events.push(event.source));
  store.select("a"); assert.equal(events.length, 0);
  store.move("a", { x: 100, y: 50 }); assert.deepEqual(events, ["local"]);
  store.undo(); assert.equal(store.getSnapshot().document.items[0].x, 0);
  store.redo(); assert.equal(store.getSnapshot().document.items[0].x, 100);
  assert.deepEqual(events, ["local", "undo", "redo"]);
  store.move("a", { x: 100, y: 50 }); assert.equal(events.length, 3);
});
test("independent instances, immutable snapshots and unsubscribing", () => {
  const source = fixture(), a = createBoardStore(source), b = createBoardStore(source);
  source.items[0].x = 99; assert.equal(a.getSnapshot().document.items[0].x, 0);
  let notifications = 0; const off = a.subscribe(() => notifications++);
  a.move("a", { x: 30, y: 10 }); off(); a.undo();
  assert.equal(notifications, 1); assert.equal(b.getSnapshot().document.items[0].x, 0);
  assert.throws(() => { a.getSnapshot().document.items[0].x = 100; });
});
test("external restore is explicit, clears stale history and survives JSON roundtrip", () => {
  const store = createBoardStore(fixture()); store.move("a", { x: 120, y: 55 });
  const serialized = JSON.stringify(store.getSnapshot().document);
  store.undo(); let source = ""; store.onCommit(event => { source = event.source; });
  store.load(JSON.parse(serialized)); assert.equal(source, "external");
  assert.equal(store.getSnapshot().document.items[0].x, 120);
  assert.equal(store.getSnapshot().canUndo, false);
  assert.equal(store.getSnapshot().canRedo, false);
});
test("reject invalid persisted geometry and duplicate identity without changing state", () => {
  const store = createBoardStore(fixture());
  const invalid = fixture(); invalid.items[1].id = "a";
  assert.throws(() => store.load(invalid));
  assert.equal(store.getSnapshot().document.items.length, 2);
  assert.throws(() => store.move("a", { x: NaN, y: 0 }));
  assert.throws(() => validateDocument({ version: 2, items: [] }));
  const bad = fixture(); bad.items[0].data = { nested: Infinity };
  assert.throws(() => validateDocument(bad));
});
test("new edit after undo drops redo; bounded history", () => {
  const store = createBoardStore(fixture(), 2);
  for (const x of [1, 2, 3]) store.move("a", { x, y: 0 });
  store.undo(); store.undo(); store.undo(); assert.equal(store.getSnapshot().document.items[0].x, 1);
  store.move("a", { x: 4, y: 0 }); assert.equal(store.getSnapshot().canRedo, false);
});
test("snap aligns object edges within a screen-adjusted threshold", () => {
  const doc = fixture();
  const snapped = snapPosition(doc.items[0], { x: 103, y: 72 }, doc.items, 4);
  assert.equal(snapped.point.x, 100); assert.equal(snapped.point.y, 70);
  assert.ok(snapped.guides.some(guide => guide.axis === "x" && guide.value === 200));
  assert.equal(snapPosition(doc.items[0], { x: 103, y: 72 }, doc.items, 2).point.x, 103);
  assert.deepEqual(screenToWorld({ x: 100, y: 80 }, { x: 20, y: 40, zoom: 2 }), { x: 40, y: 20 });
});
test("spring starts at visible geometry with input velocity and settles", () => {
  const start = sampleSpring(5, 100, 23, 0);
  assert.equal(start.position, 5);
  assert.ok(Math.abs(start.velocity - 23) < 1e-9);
  const settled = sampleSpring(5, 100, 23, 4);
  assert.ok(Math.abs(settled.position - 100) < .001);
  assert.ok(Math.abs(settled.velocity) < .001);
});

import { layoutBoard } from "../packages/board/src/core/containers";
const containers = (): BoardDocument => ({ version: 1, items: [
  { id: "folder", type: "folder", kind: "folder", x: 300, y: 500, width: 240, height: 170, data: null },
  ...fixture().items,
  { id: "c", type: "custom", x: 400, y: 40, width: 160, height: 120, data: null },
] });
test("file a whole stack atomically; folder-local data and undo roundtrip", () => {
  const store = createBoardStore(containers()), events: string[] = [];
  const stack = store.stack(["a", "b"]);
  store.onCommit(event => events.push(event.label));
  store.file(["a", "b"], "folder", { a: { x: 320, y: 400 }, b: { x: 340, y: 420 } });
  assert.deepEqual(events, ["File items"]);
  const a = store.getSnapshot().document.items.find(item => item.id === "a")!;
  assert.equal(a.folderId, "folder"); assert.equal(a.stackId, stack); assert.deepEqual([a.x, a.y], [20, -100]);
  store.undo(); assert.equal(store.getSnapshot().document.items.find(item => item.id === "a")?.folderId, undefined);
  store.redo(); assert.equal(store.getSnapshot().document.items.find(item => item.id === "a")?.folderId, "folder");
  assert.deepEqual(validateDocument(JSON.parse(JSON.stringify(store.getSnapshot().document))), store.getSnapshot().document);
});
test("focus is session-only; back closes stack before folder; removing last member closes focus", () => {
  const store = createBoardStore(containers());
  const stack = store.stack(["a", "b"]); store.file(["a", "b"], "folder");
  let saves = 0; store.onCommit(() => saves++);
  store.toggleFolder("folder"); store.toggleStack(stack);
  assert.equal(store.getSnapshot().openStackId, stack);
  store.back(); assert.equal(store.getSnapshot().openStackId, null); assert.equal(store.getSnapshot().openFolderId, "folder");
  store.back(); assert.equal(store.getSnapshot().openFolderId, null); assert.equal(saves, 0);
  store.toggleFolder("folder"); store.toggleStack(stack);
  store.detach(["a", "b"], { a: { x: 0, y: 0 }, b: { x: 300, y: 0 } }, true);
  assert.equal(store.getSnapshot().openStackId, null); assert.equal(store.getSnapshot().openFolderId, null);
});
test("invalid membership never mutates document or history", () => {
  const store = createBoardStore(containers()), original = store.getSnapshot();
  assert.throws(() => store.file(["folder"], "folder"));
  assert.throws(() => store.stack(["folder", "a"]));
  assert.throws(() => store.file(["missing"], "folder"));
  assert.equal(store.getSnapshot(), original);
  const doc = containers(); doc.items[1].folderId = "missing"; assert.throws(() => validateDocument(doc));
  doc.items[1].folderId = "folder"; doc.items[1].stackId = "cross"; doc.items[2].stackId = "cross"; assert.throws(() => validateDocument(doc));
});
test("detaching one stack member normalizes the survivor and undo recovers membership", () => {
  const store = createBoardStore(containers()), id = store.stack(["a", "b"]);
  store.toggleStack(id); store.detach(["a"], { a: { x: 400, y: 300 } });
  assert.ok(store.getSnapshot().document.items.every(item => !item.stackId));
  assert.equal(store.getSnapshot().openStackId, null);
  store.undo(); assert.equal(store.getSnapshot().document.items.filter(item => item.stackId === id).length, 2);
});
test("closed folder movement carries projected children without changing their local coordinates", () => {
  const store = createBoardStore(containers()); store.file(["a", "b"], "folder");
  const before = layoutBoard(store.getSnapshot().document, null, null), a = store.getSnapshot().document.items.find(item => item.id === "a")!;
  store.move("folder", { x: 370, y: 530 });
  const after = layoutBoard(store.getSnapshot().document, null, null);
  assert.equal(after.get("a")!.x - before.get("a")!.x, 70);
  assert.equal(after.get("a")!.y - before.get("a")!.y, 30);
  assert.deepEqual(store.getSnapshot().document.items.find(item => item.id === "a"), a);
});
test("create-folder is one reversible transaction and rejects nesting", () => {
  const store = createBoardStore(containers()); let commits = 0; store.onCommit(() => commits++);
  const id = store.createFolder(["a", "b"], { title: "Collected" });
  assert.equal(commits, 1);
  assert.equal(store.getSnapshot().document.items.filter(item => item.folderId === id).length, 2);
  assert.throws(() => store.createFolder(["a"]));
  store.undo(); assert.equal(store.getSnapshot().document.items.length, 4);
});
test("joining a detached stack card does not transfer its former siblings", () => {
  const store = createBoardStore(containers()); store.stack(["a", "b"]);
  const next = store.stack(["a", "c"], { a: { x: 410, y: 40 } }, ["a"]);
  assert.equal(store.getSnapshot().document.items.find(item => item.id === "a")!.stackId, next);
  assert.equal(store.getSnapshot().document.items.find(item => item.id === "c")!.stackId, next);
  assert.equal(store.getSnapshot().document.items.find(item => item.id === "b")!.stackId, undefined);
});

test("multi-selection remains session-only and multi-move is one atomic undo", () => {
  const store = createBoardStore(fixture()); let commits = 0; store.onCommit(() => commits++);
  store.selectMany(["a", "b", "a", "missing"]); assert.deepEqual(store.getSnapshot().selectedIds, ["a", "b"]); assert.equal(commits, 0);
  store.moveMany({ a: { x: 32, y: -18 }, b: { x: 232, y: 132 } }); assert.equal(commits, 1);
  assert.equal(store.getSnapshot().document.items[1].x - store.getSnapshot().document.items[0].x, 200);
  store.undo(); assert.deepEqual(store.getSnapshot().document, fixture());
});
test("size transactions preserve data and membership, validate atomically and undo together", () => {
  const store = createBoardStore(fixture()), before = store.getSnapshot().document;
  store.resizeMany({ a: { x: -10, y: -20, width: 140, height: 120 }, b: { x: 190, y: 130, width: 140, height: 120 } });
  assert.equal(store.getSnapshot().document.items[0].data && (store.getSnapshot().document.items[0].data as { label: string }).label, "Retain me");
  const resized = store.getSnapshot().document;
  assert.throws(() => store.resizeMany({ a: { x: 1, y: 2, width: 200, height: 100 }, b: { x: 1, y: 2, width: NaN, height: 100 } }));
  assert.equal(store.getSnapshot().document, resized);
  store.undo(); assert.deepEqual(store.getSnapshot().document, before); store.redo(); assert.deepEqual(store.getSnapshot().document, resized);
});

import { visualBounds, rectIntersects } from "../packages/board/src/core";
test("marquee intersects scaled rotated visual bounds including partial edge hits", () => {
  const bounds = visualBounds({ x: 10, y: 20, width: 100, height: 80, scale: 2, rotation: 90 });
  assert.ok(Math.abs(bounds.width - 160) < 1e-8); assert.ok(Math.abs(bounds.height - 200) < 1e-8);
  assert.equal(rectIntersects(bounds, { x: bounds.x - 4, y: bounds.y, width: 5, height: 5 }), true);
  assert.equal(rectIntersects(bounds, { x: bounds.x - 6, y: bounds.y, width: 5, height: 5 }), false);
});

test("text inputs persist live but one editing session is one undo; commands break grouping", () => {
  const store = createBoardStore(fixture()); const original = store.getSnapshot().document;
  store.beginEditing("a"); store.updateData("a", { label: "First" }); store.updateData("a", { label: "Second" });
  store.endEditing("a"); store.undo(); assert.deepEqual(store.getSnapshot().document, original);
  store.redo(); assert.equal((store.getSnapshot().document.items[0].data as { label: string }).label, "Second");
  store.beginEditing("a"); store.updateData("a", { label: "Third" }); store.move("a", { x: 10, y: 10 }); store.updateData("a", { label: "Fourth" });
  store.endEditing(); store.undo(); assert.equal(store.getSnapshot().document.items[0].x, 10); assert.equal((store.getSnapshot().document.items[0].data as { label: string }).label, "Third");
});
test("batch import is atomic and preview/back does not commit or lose container focus", () => {
  const store = createBoardStore(fixture()), original = store.getSnapshot().document; let commits = 0; store.onCommit(() => commits++);
  store.openPreview("a"); assert.equal(store.getSnapshot().previewId, "a"); store.back(); assert.equal(store.getSnapshot().previewId, null); assert.equal(commits, 0);
  const copy = { ...fixture().items[0], id: "image", data: { src: "https://example.com/a.png" } };
  store.insert([copy]); assert.equal(commits, 1); store.undo(); assert.deepEqual(store.getSnapshot().document, original);
  assert.throws(() => store.insert([fixture().items[0]])); assert.deepEqual(store.getSnapshot().document, original);
});
test("empty folders can receive imports, then close when their last original leaves", () => {
  const doc = fixture(); doc.items.push({ id: "f", type: "folder", kind: "folder", x: 0, y: 300, width: 240, height: 170, data: { title: "Empty" } });
  const store = createBoardStore(doc); store.toggleFolder("f"); assert.equal(store.getSnapshot().openFolderId, "f");
  store.insert([{ ...fixture().items[0], id: "imported", folderId: "f" }]);
  store.detach(["imported"], { imported: { x: 300, y: 100 } }, true); assert.equal(store.getSnapshot().openFolderId, null);
});
import { isImageSource } from "../packages/board/src/media/images.js";
test("built-in image sources reject executable, credentialed and unsupported data URLs", () => {
  for (const url of ["javascript:alert(1)", "data:text/html,<script/>", "data:image/svg+xml;base64,PHN2Zy8+", "https://user:password@example.com/photo.png", "//example.com/a.png"]) assert.equal(isImageSource(url), false);
  for (const url of ["https://example.com/a.png", "/assets/a.png", "data:image/png;base64,aGVsbG8="]) assert.equal(isImageSource(url), true);
});
import { constrainImageView, zoomImageAt, FIT_IMAGE_VIEW } from "../packages/board/src/core";
test("image zoom keeps the pointer's image coordinate fixed until a pan bound is reached", () => {
  const frame = { width: 400, height: 300, naturalWidth: 800, naturalHeight: 600 }, point = { x: 30, y: -20 };
  const next = zoomImageAt(FIT_IMAGE_VIEW, point, 2, frame);
  assert.deepEqual(next, { scale: 2, x: -30, y: 20 });
  assert.equal((point.x - next.x) / next.scale, point.x); assert.equal((point.y - next.y) / next.scale, point.y);
  assert.deepEqual(constrainImageView({ x: 9999, y: -9999, scale: 99 }, frame), { scale: 8, x: 1400, y: -1050 });
  assert.deepEqual(zoomImageAt(next, point, .2, frame), FIT_IMAGE_VIEW);
});
test("image panning accounts for contain letterboxing and never reveals empty edges", () => {
  const frame = { width: 400, height: 400, naturalWidth: 800, naturalHeight: 200 };
  assert.deepEqual(constrainImageView({ x: 300, y: 300, scale: 2 }, frame), { x: 200, y: 0, scale: 2 });
});
import { createTextEditor, importRichText, exportRichText } from "../packages/board/src/rich-text/model";
import { $getRoot, $isTextNode, $isElementNode, type LexicalNode } from "lexical";
test("rich Markdown and sidecar roundtrip preserve underline/highlight with a readable fallback", () => {
  const editor = createTextEditor(); importRichText(editor, "## Title\n\n**Bold** and *emphasis*\n\n- First\n- Second", null);
  editor.update(() => {
    const visit = (node: LexicalNode) => { if ($isTextNode(node)) { node.toggleFormat("underline"); node.toggleFormat("highlight"); } if ($isElementNode(node)) node.getChildren().forEach(visit); };
    visit($getRoot());
  }, { discrete: true });
  const before = exportRichText(editor), restored = createTextEditor(); importRichText(restored, before.markdown, before.rich);
  assert.deepEqual(exportRichText(restored), before);
  importRichText(restored, "Changed outside the editor", before.rich);
  assert.equal(exportRichText(restored).markdown, "Changed outside the editor");
});
test("rich fields store Markdown and lossless state together in one board undo step", () => {
  const doc = fixture(), store = createBoardStore(doc), editor = createTextEditor();
  store.beginEditing("a");
  for (const markdown of ["**One**", "## Two", "- First\n- Second"]) { importRichText(editor, markdown, null); const out = exportRichText(editor); store.updateData("a", { text: out.markdown, textRich: out.rich }); }
  store.endEditing(); store.undo(); assert.deepEqual(store.getSnapshot().document, doc);
});

test("legacy radiusKind still validates; corners come from the theme, not the document", () => {
  const doc = fixture(); doc.items[0].radiusKind = 0; doc.items[1].radiusKind = 1;
  assert.deepEqual(validateDocument(JSON.parse(JSON.stringify(doc))).items.map(item => item.radiusKind), [0, 1]);
  assert.throws(() => validateDocument({ ...doc, items: [{ ...doc.items[0], radiusKind: 2 }] }));
  assert.equal("toggleCorners" in createBoardStore(doc), false);
});

import { fullViewTarget, screenCardPose } from "../packages/board/src/core/presentation";
test("full-view destinations fit original paper geometry and preserve image pixels and corner modes", () => {
  const document = { ...fixture().items[0], type: "text", width: 280, height: 396, radiusKind: 0 as const };
  const paper = fullViewTarget(document, { width: 1400, height: 1100 });
  assert.equal(paper.height, 1100); assert.equal(paper.width, 210 * (1100 / 297));
  assert.equal(paper.x, (1400 - paper.width) / 2); assert.equal(paper.y, 0); assert.equal(paper.radius, 16);
  assert.deepEqual(fullViewTarget({ ...document, width: 290, height: 260 }, { width: 1400, height: 1100 }), paper);
  const image = { ...document, type: "image", data: { naturalWidth: 640, naturalHeight: 400 } };
  assert.deepEqual(fullViewTarget(image, { width: 1400, height: 1100 }), { x: 380, y: 350, width: 640, height: 400, rotation: 0, radius: 0, reveal: 1, scroll: 0 });
  const narrow = fullViewTarget(image, { width: 390, height: 844 });
  assert.equal(narrow.width, 342); assert.ok(Math.abs(narrow.height - 213.75) < 1e-9); assert.equal(narrow.x, 24); assert.equal(narrow.y, (844 - narrow.height) / 2);
  const anchor = screenCardPose({ x: 120, y: 80, width: 200, height: 100, scale: .6, rotation: 90 }, 16, { x: 40, y: 30, zoom: .5 }, { x: 70, y: -100 });
  assert.deepEqual(anchor, { x: 235, y: -35, width: 60, height: 30, rotation: 90, radius: 4.8, reveal: 0, scroll: 0 });
});

import { BoardValidationError } from "../packages/board/src/core";
const schemaFixture = (): BoardDocument => { const doc = fixture(); doc.items[1].data = { label: "Second" }; return doc; };
const labelSchema = { validateData: (data: import("../packages/board/src/core").JsonValue) => !!data && typeof data === "object" && !Array.isArray(data) && typeof data.label === "string" && data.label.length > 0 };
test("registered data validation rejects every ingress atomically, preserving focus, redo and commit count", () => {
  const options = { itemTypes: { custom: labelSchema }, unknownTypes: "reject" as const }, bad = schemaFixture(); bad.items[1].data = { label: 42 };
  assert.throws(() => createBoardStore(bad, options), (error: unknown) => error instanceof BoardValidationError && error.itemId === "b" && error.reason === "invalid-data");
  const store = createBoardStore(schemaFixture(), options); let commits = 0; store.onCommit(() => commits++);
  store.updateData("a", { label: "Changed" }); store.undo(); store.select("a"); store.openPreview("a"); store.beginEditing("a");
  const before = store.getSnapshot(), beforeCommits = commits;
  const operations = [
    () => store.load(bad),
    () => store.insert([{ ...schemaFixture().items[0], id: "valid" }, { ...bad.items[1], id: "invalid" }]),
    () => store.updateData("a", { label: false }),
    () => store.transaction("Invalid app command", draft => { draft.items[0].x = 99; draft.items[1].data = null; }),
  ];
  for (const operation of operations) { assert.throws(operation, BoardValidationError); assert.equal(store.getSnapshot(), before); assert.equal(commits, beforeCommits); }
  store.redo(); assert.equal((store.getSnapshot().document.items[0].data as { label: string }).label, "Changed");
});
test("schema policy preserves unknown items by default, supports built-in folders, and captures registry identity", () => {
  const doc = schemaFixture(), entry = { ...labelSchema }, registry = { custom: entry };
  const store = createBoardStore(doc, { itemTypes: registry, unknownTypes: "reject" });
  entry.validateData = () => true;
  assert.throws(() => store.updateData("a", { label: false }), BoardValidationError);
  const unknown = { ...doc.items[0], id: "future", type: "future-plugin", data: { arbitrary: [1, true] } };
  const permissive = createBoardStore(doc, { itemTypes: registry }); permissive.insert([unknown]);
  assert.deepEqual(permissive.getSnapshot().document.items.at(-1), unknown);
  assert.throws(() => store.insert([unknown]), (error: unknown) => error instanceof BoardValidationError && error.reason === "unknown-type");
  const folder = store.createFolder(["a"]); assert.ok(store.getSnapshot().document.items.some(item => item.id === folder));
  assert.throws(() => createBoardStore(doc, { itemTypes: { custom: { validateData: () => { throw Error("private payload"); } } } }), error => error instanceof BoardValidationError && !error.message.includes("private payload"));
});
test("application transactions combine geometry and data into one undo, isolate drafts and reject async/reentrant updates", async () => {
  const store = createBoardStore(schemaFixture(), { itemTypes: { custom: labelSchema } }); const original = store.getSnapshot().document; const events: string[] = []; store.onCommit(event => events.push(event.label));
  let escaped: BoardDocument | undefined;
  store.transaction("Complete batch", draft => { escaped = draft; for (const item of draft.items) { item.x += 100; item.data = { label: "Complete" }; } });
  assert.deepEqual(events, ["Complete batch"]); escaped!.items[0].x = 999;
  assert.equal(store.getSnapshot().document.items[0].x, 100);
  store.undo(); assert.deepEqual(store.getSnapshot().document, original); store.redo(); assert.equal(store.getSnapshot().document.items[1].x, 300);
  store.transaction("No changes", () => {}); assert.equal(events.length, 3);
  const before = store.getSnapshot();
  assert.throws(() => store.transaction("Throw", draft => { draft.items[0].x = 22; throw Error("aborted"); }), /aborted/);
  assert.throws(() => store.transaction("Nested command", () => store.move("a", { x: 10, y: 20 })), /transaction draft/);
  assert.throws(() => store.transaction("Nested focus", () => store.select("b")), /transaction draft/);
  assert.throws(() => store.transaction("Nested load", () => store.load(original)), /transaction draft/);
  assert.throws(() => store.transaction("Async", async draft => { await Promise.resolve(); draft.items[0].x = 5; throw Error("async rejected"); }), /synchronous/);
  await Promise.resolve(); await Promise.resolve(); assert.equal(store.getSnapshot(), before); assert.equal(events.length, 3);
});

test("object commands create in folder coordinates and validate atomically", () => {
  const store = createBoardStore(fixture());
  const folder = store.create({ type: 'folder', kind: 'folder', width: 240, height: 170, data: { title: 'Folder' } }, { x: 500, y: 400 });
  store.toggleFolder(folder);
  const id = store.create({ type: 'custom', width: 100, height: 80, data: { label: 'New' } }, { x: 700, y: 500 });
  const item = store.getSnapshot().document.items.find(i => i.id === id)!;
  assert.equal(item.folderId, folder); assert.equal(item.x, 270); assert.equal(item.y, 145);
  const before = store.getSnapshot();
  assert.throws(() => store.create({ type: 'folder', kind: 'folder', width: 240, height: 170, data: null }, { x: 0, y: 0 }));
  assert.equal(store.getSnapshot(), before);
  store.undo(); assert.ok(!store.getSnapshot().document.items.some(i => i.id === id));
});
test("folder deletion offers release or cascade; each is one reversible transaction", () => {
  const store = createBoardStore(fixture()); const folder = store.createFolder(['a','b']);
  const initial = store.getSnapshot().document;
  store.remove([folder], 'release');
  assert.equal(store.getSnapshot().document.items.length, 2);
  assert.ok(store.getSnapshot().document.items.every(i => !i.folderId));
  store.undo(); assert.deepEqual(store.getSnapshot().document, initial);
  store.remove([folder], 'delete'); assert.equal(store.getSnapshot().document.items.length, 0);
  store.undo(); assert.deepEqual(store.getSnapshot().document, initial);
});
test("duplicate remaps folder and stack identities without touching originals", () => {
  const store = createBoardStore(fixture()); store.stack(['a','b']); const folder = store.createFolder(['a','b']);
  const before = store.getSnapshot().document, [copyId] = store.duplicate([folder]);
  const after = store.getSnapshot().document, copies = after.items.filter(i => !before.items.some(old => old.id === i.id));
  assert.equal(copies.length, 3);
  const children = copies.filter(i => i.folderId === copyId);
  assert.equal(children.length, 2); assert.equal(children[0].stackId, children[1].stackId);
  assert.notEqual(children[0].stackId, before.items[0].stackId);
  assert.deepEqual(after.items.slice(0,3), before.items);
  assert.equal(copies.find(i => i.id === copyId)!.x, before.items.find(i => i.id === folder)!.x + 26);
  store.undo(); assert.deepEqual(store.getSnapshot().document, before);
});
test("grid unwraps a closed stack, preserves sizes and persists arranged folder layout", () => {
  const store = createBoardStore(fixture()); const folder = store.createFolder(['a','b']); store.toggleFolder(folder);
  store.stack(['a','b']); const before = store.getSnapshot().document;
  store.arrangeGrid(['b']);
  const after = store.getSnapshot().document;
  assert.ok(after.items.filter(i => i.id !== folder).every(i => !i.stackId && i.width === 100 && i.height === 80));
  assert.equal(after.items.find(i => i.id === folder)!.folderLayout, 'free');
  const positions = layoutBoard(after, folder, null);
  for (const item of after.items.filter(i => i.id !== folder)) assert.equal(positions.get(item.id)!.x, item.x + after.items.find(i => i.id === folder)!.x);
  assert.deepEqual(validateDocument(JSON.parse(JSON.stringify(after))), after);
  store.undo(); assert.deepEqual(store.getSnapshot().document, before);
});

test("camera zoom preserves its viewport anchor, clamps scale and rejects invalid state", async () => {
  const { zoomCamera, fitCamera, recenterCamera, normalizeCamera } = await import("../packages/board/src/core/camera.js");
  const camera = { x: -120, y: 42, zoom: .7 }, anchor = { x: 318, y: 207 };
  for (const zoom of [.001, 1, 80]) {
    const next = zoomCamera(camera, zoom, anchor);
    assert.ok(Math.abs((anchor.x - next.x) / next.zoom - (anchor.x - camera.x) / camera.zoom) < 1e-8);
    assert.ok(Math.abs((anchor.y - next.y) / next.zoom - (anchor.y - camera.y) / camera.zoom) < 1e-8);
    assert.ok(next.zoom >= .15 && next.zoom <= 3);
  }
  assert.throws(() => normalizeCamera({ x: NaN, y: 0, zoom: 1 }));
  assert.throws(() => zoomCamera(camera, 0, anchor));
  const bounds = { x: -400, y: 200, width: 800, height: 400 }, fit = fitCamera(bounds, 1000, 700);
  assert.equal(fit.zoom, 1.1);
  assert.equal(fit.x + (bounds.x + bounds.width / 2) * fit.zoom, 500);
  assert.equal(fit.y + (bounds.y + bounds.height / 2) * fit.zoom, 345);
  const recentered = recenterCamera(bounds, 1000, 700);
  assert.equal(recentered.zoom, 1);
  assert.equal(recentered.x + (bounds.x + bounds.width / 2) * recentered.zoom, 500);
  assert.equal(recentered.y + (bounds.y + bounds.height / 2) * recentered.zoom, 345);
  const recenteredScaled = recenterCamera(bounds, 1000, 700, 1.8);
  assert.equal(recenteredScaled.zoom, 1.8);
  assert.equal(recenteredScaled.x + (bounds.x + bounds.width / 2) * 1.8, 500);
  assert.equal(recenteredScaled.y + (bounds.y + bounds.height / 2) * 1.8, 345);
  const emptyRecenter = recenterCamera(null, 1000, 700);
  assert.equal(emptyRecenter.x, 1000 / 2 - 120);
  assert.equal(emptyRecenter.y, 700 / 2 - 100);
  assert.equal(emptyRecenter.zoom, 1);
});

test("folder space is session navigation; stacks close before returning and empty spaces stay open", () => {
  const store = createBoardStore(fixture());
  const id = store.createFolder(["a", "b"]);
  const before = store.getSnapshot().document;
  store.enterFolder(id);
  assert.equal(store.getSnapshot().spaceFolderId, id);
  const stack = store.stack(["a", "b"]);
  store.toggleStack(stack);
  store.back();
  assert.equal(store.getSnapshot().spaceFolderId, id);
  assert.equal(store.getSnapshot().openStackId, null);
  store.back();
  assert.equal(store.getSnapshot().spaceFolderId, null);
  store.undo();
  assert.deepEqual(store.getSnapshot().document, before);
  store.enterFolder(id);
  store.remove(["a", "b"]);
  assert.equal(store.getSnapshot().spaceFolderId, id);
  store.remove([id]);
  assert.equal(store.getSnapshot().spaceFolderId, null);
});

import { stackLayouts, folderLayouts, STACK_PADDING, FOLDER_PADDING } from "../packages/board/src/standalone/layouts";
import { stackClipAnchor as clipAnchor, STACK_CLIP as CLIP } from "../packages/board/src/core";
const sized = (id: string, width: number, height: number) => ({ id, width, height });
test("standalone stack: pile pinned at one point with room for the clip; open scatter is gapped and starts at the padding", () => {
  const cards = [sized("a", 200, 150), sized("b", 160, 220), sized("c", 200, 150)];
  const { closed, open } = stackLayouts(cards), pad = STACK_PADDING, anchor = clipAnchor(cards[2]);
  const pins = cards.map(card => worldPoint(closed.poses.get(card.id)!, card.width, card.height, Math.min(anchor, card.width - 16), 0));
  for (const pin of pins) assert.ok(Math.hypot(pin.x - pins[0].x, pin.y - pins[0].y) < 1e-9, "one shared pivot");
  assert.ok(pins[0].y >= CLIP.spine, "handles fit above the pivot");
  assert.ok(closed.size.width > 200 && closed.size.height > 220);
  const poses = cards.map(card => ({ ...open.poses.get(card.id)!, width: card.width, height: card.height }));
  assert.equal(Math.min(...poses.map(p => p.x)), pad); assert.equal(Math.min(...poses.map(p => p.y)), pad);
  assert.equal(open.size.width, Math.max(...poses.map(p => p.x + p.width)) + pad); assert.equal(open.size.height, Math.max(...poses.map(p => p.y + p.height)) + pad);
  for (const [i, p] of poses.entries()) for (const q of poses.slice(i + 1)) assert.ok(p.x + p.width <= q.x || q.x + q.width <= p.x || p.y + p.height <= q.y || q.y + q.height <= p.y, "open cards do not overlap");
});
test("standalone folder: pocketed cards sit in the shell; the fan opens above it inside the box", () => {
  const cards = [sized("a", 190, 150), sized("b", 190, 150), sized("c", 190, 150)], shell = { width: 240, height: 170 }, pad = FOLDER_PADDING;
  const { closed, open } = folderLayouts(cards, shell);
  assert.deepEqual(closed.shell, { x: pad, y: pad }); assert.deepEqual(closed.size, { width: 240 + 2 * pad, height: 170 + 2 * pad });
  for (const card of cards) { const pose = closed.poses.get(card.id)!; assert.ok(pose.scale < 1 && pose.scale > 0); assert.ok(pose.y + card.height * (1 - pose.scale) / 2 <= closed.shell.y + 12); }
  assert.ok(open.size.height > closed.size.height && open.shell.y > closed.shell.y, "folder drops to make room for the fan");
  for (const card of cards) {
    const pose = open.poses.get(card.id)!;
    assert.equal(pose.scale, 1); assert.ok(pose.x >= pad - 1e-9 && pose.x + card.width <= open.size.width - pad + 1e-9);
    assert.ok(pose.y >= pad - 1e-9 && pose.y + card.height <= open.shell.y, "fanned cards sit above the shell");
  }
  const empty = folderLayouts([], shell); assert.deepEqual(empty.open.size, empty.closed.size);
});
const worldPoint = (pose: { x: number; y: number; rotation: number }, width: number, height: number, lx: number, ly: number) => {
  const a = pose.rotation * Math.PI / 180, dx = lx - width / 2, dy = ly - height / 2;
  return { x: pose.x + width / 2 + dx * Math.cos(a) - dy * Math.sin(a), y: pose.y + height / 2 + dx * Math.sin(a) + dy * Math.cos(a) };
};
import { stackClipAnchor, stackClipKind, pileOrder, pileTilt, layoutBoard as pileLayout } from "../packages/board/src/core";
test("stacks pile largest underneath, every sheet pinned at one top-edge point, clip on that point", () => {
  assert.deepEqual(pileOrder([{ id: "s", width: 100, height: 80 }, { id: "l", width: 300, height: 200 }, { id: "m", width: 200, height: 150 }, { id: "m2", width: 150, height: 200 }]).map(card => card.id), ["l", "m", "m2", "s"]);
  const store = createBoardStore({ version: 1, items: [
    { id: "small", type: "card", x: 10, y: 40, width: 120, height: 90, data: null },
    { id: "large", type: "card", x: 30, y: 20, width: 320, height: 220, data: null },
    { id: "mid", type: "card", x: 50, y: 60, width: 200, height: 150, data: null },
    { id: "loose", type: "card", x: 900, y: 0, width: 100, height: 100, data: null },
  ] });
  store.stack(["small", "large", "mid"]);
  const doc = store.getSnapshot().document;
  assert.deepEqual(doc.items.map(item => item.id), ["large", "mid", "small", "loose"], "largest re-seated underneath, others untouched");
  const layout = pileLayout(doc, null, null), anchor = stackClipAnchor({ width: 120 }), pivot = { x: 10 + anchor, y: 20 };
  for (const item of doc.items.slice(0, 3)) {
    const point = worldPoint(layout.get(item.id)!, item.width, item.height, Math.min(anchor, item.width - 16), 0);
    assert.ok(Math.hypot(point.x - pivot.x, point.y - pivot.y) < 1e-9, `${item.id} touches the pivot on its top edge`);
  }
  assert.equal(layout.get("large")!.rotation, pileTilt("large", 2)); assert.ok(Math.abs(layout.get("large")!.rotation) <= 5);
  assert.ok(Math.abs(layout.get("small")!.rotation) <= 1.5, "top sheet stays nearly level");
  assert.deepEqual([2, 4, 5, 9].map(stackClipKind), ["paper", "paper", "binder", "binder"], "paperclip under five sheets, binder clip from five");
  assert.equal(stackClipAnchor({ width: 60 }), 30); assert.equal(stackClipAnchor({ width: 300 }), 72);
});

import { folderFanLayout as arcFan } from "../packages/board/src/core";
test("folder fan bows along an arc: the middle card is highest, outer cards tilt outward symmetrically", () => {
  const folder = { id: "f", type: "folder", kind: "folder" as const, x: 0, y: 0, width: 240, height: 170, data: null };
  const cards = ["a", "b", "c", "d", "e"].map(id => ({ id, type: "card", x: 0, y: 0, width: 160, height: 120, data: null }));
  const fan = arcFan(folder, cards), poses = cards.map(card => fan.get(card.id)!).sort((p, q) => p.x - q.x);
  assert.equal(poses[2].rotation, 0); assert.ok(poses[2].y < poses[0].y && poses[2].y < poses[4].y, "middle card rides highest");
  assert.ok(poses[0].rotation < 0 && poses[4].rotation > 0, "left tilts left, right tilts right");
  assert.equal(poses[0].rotation, -poses[4].rotation); assert.ok(Math.abs(poses[4].rotation) <= 10);
  assert.equal(fan.get("a")!.rotation === 0 && cards.length === 1, false);
});

test("commits share unchanged items: identity is kept, only changed items are new and frozen", () => {
  const store = createBoardStore({ version: 1, items: [
    { id: "a", type: "card", x: 0, y: 0, width: 100, height: 80, data: { text: "one" } },
    { id: "b", type: "card", x: 200, y: 0, width: 100, height: 80, data: { text: "two" } },
  ] });
  const before = store.getSnapshot().document;
  store.move("a", { x: 50, y: 10 });
  const after = store.getSnapshot().document;
  assert.notEqual(after.items[0], before.items[0]); assert.equal(after.items[1], before.items[1], "untouched item keeps its object");
  assert.equal(after.items[0].data, before.items[0].data, "unchanged data is shared too");
  assert.ok(Object.isFrozen(after.items[0]) && Object.isFrozen(after));
  store.transaction("Same values", draft => { draft.items[1].data = { text: "two" }; });
  assert.equal(store.getSnapshot().document, after, "an equal edit is not a commit");
  store.undo(); assert.equal(store.getSnapshot().document, before);
});
