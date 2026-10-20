import { mkdir, readdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { boundsOf, type JsonValue } from "@franklin-board/react/core";
import { findSpace, flow } from "@franklin-board/react/agent";
import { BOARD, boardDir, boardPaths } from "./files.js";
import { readJson, saveLayout, scanBoard, type BoardState, type Layout, type LayoutEntry } from "./folder.js";

/**
 * Boards: ~/Aboard holds nothing but boards, one per top-level "A-…" folder; A-Demo is the default. Things
 * move between boards as files: ids, places in folders and formatting travel with them.
 */
type Rich = Record<string, Record<string, JsonValue>>;
export const DEFAULT_BOARD = "A-Demo";
export const boardName = (board: string) => board || DEFAULT_BOARD;
export async function listBoards(root: string) {
  return (await readdir(root, { withFileTypes: true }).catch(() => [])).filter(entry => entry.isDirectory() && BOARD.test(entry.name)).map(entry => entry.name).sort();
}
/** A board by name, with or without its "A-" ("trip" is A-Trip); nothing given is A-Demo, made if missing. */
export async function resolveBoard(root: string, value: unknown) {
  const given = typeof value === "string" ? value.trim().replace(/\/+$/, "") : "";
  const wanted = (!given || given === "home" ? DEFAULT_BOARD : /^a-/i.test(given) ? given : `A-${given}`).toLowerCase();
  // Names match whatever the case (macOS doesn't tell A-Demo from A-demo); the folder's own spelling wins.
  const found = (await listBoards(root)).find(name => name.toLowerCase() === wanted);
  if (found) return found;
  if (wanted === DEFAULT_BOARD.toLowerCase()) { await mkdir(join(root, DEFAULT_BOARD), { recursive: true }); return DEFAULT_BOARD; }
  throw new Error(`There is no board "${given}". Boards: ${(await listBoards(root)).join(", ") || DEFAULT_BOARD}.`);
}
/** Every board with how many things are on it, from the layouts (cheap enough for a menu). */
export async function boardSummaries(root: string) {
  return Promise.all((await listBoards(root)).map(async name => ({ name, items: Object.keys((await readJson<Layout>(boardPaths(join(root, name)).layout, { version: 1, items: {} })).items ?? {}).length })));
}
/** Make a board: "Trip" becomes the folder A-Trip (A-Trip 2 if that's taken). Returns its name. */
export async function createBoard(root: string, title: string) {
  const cleaned = title.replace(/^A-/, "").replace(/[/\\:*?"<>|\x00-\x1f]/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+/, "").slice(0, 60).trim();
  if (!cleaned) throw new Error("A board needs a name.");
  const name = await freeName(root, `A-${cleaned}`);
  await mkdir(join(root, name), { recursive: true });
  await saveLayout(join(root, name), { version: 1, items: {} });
  return name;
}
/** Anything left loose at the root goes onto A-Demo, keeping its place when A-Demo was empty. Call holding the lock. */
export async function gatherRoot(root: string) {
  const loose = await settle(root, "");
  if (!loose.document.items.length) return 0;
  const home = await resolveBoard(root, DEFAULT_BOARD);
  const tops = loose.document.items.filter(item => !item.folderId).map(item => item.id);
  const target = await settle(root, home);
  return (await moveAcross(root, "", tops, home, !target.document.items.length)).moved.length;
}
async function freeName(dir: string, name: string) {
  const names = new Set((await readdir(dir).catch(() => [] as string[])).map(entry => entry.toLowerCase()));
  const dot = /\.[^.]+$/.exec(name)?.index ?? name.length, stem = name.slice(0, dot), ext = name.slice(dot);
  for (let count = 1; ; count++) { const candidate = count === 1 ? name : `${stem} ${count}${ext}`; if (!names.has(candidate.toLowerCase())) return candidate; }
}
const readRich = (dir: string) => readJson<Rich>(boardPaths(dir).rich, {});
async function saveRich(dir: string, rich: Rich) {
  const file = boardPaths(dir).rich;
  if (!Object.keys(rich).length) { await rm(file, { force: true }); return; }
  await mkdir(boardPaths(dir).own, { recursive: true });
  await writeFile(file, `{${Object.entries(rich).map(([id, fields]) => `\n  ${JSON.stringify(id)}: ${JSON.stringify(fields)}`).join(",")}\n}\n`);
}
/** A board read from its files, with files nobody placed yet given a place. Call holding the board lock. */
export async function settle(root: string, board: string, remember?: (path: string) => Promise<string | null>) {
  const { placed, ...state } = await scanBoard({ root, board }, remember);
  if (placed) await saveLayout(boardDir(root, board), state.layout);
  return state;
}

/**
 * Move items (a folder with its contents) from one board to another. They keep their ids and land in a row
 * in free space to the right of the other board's contents. Call holding the board lock. Returns both
 * boards as they are afterwards.
 */
export async function moveAcross(root: string, from: string, ids: readonly string[], to: string, keepPlaces = false): Promise<{ from: BoardState; to: BoardState; moved: string[] }> {
  if (from === to) throw new Error(`They are already on ${boardName(to)}.`);
  const source = await settle(root, from), target = await settle(root, to), fromDir = boardDir(root, from), toDir = boardDir(root, to);
  const entries = source.layout.items, chosen = new Set(ids), byId = new Map(source.document.items.map(item => [item.id, item]));
  for (const id of ids) if (!entries[id]) throw new Error(`Nothing on ${boardName(from)} has the id ${id}.`);
  const tops = ids.filter(id => !byId.get(id)?.folderId || !chosen.has(byId.get(id)!.folderId!));
  const rich = await readRich(fromDir), richTo = await readRich(toDir);
  const layout: Layout = { version: 1, items: { ...target.layout.items } }, remaining = { ...entries }, moved: string[] = [];
  const others = target.document.items.filter(item => !item.folderId), content = boundsOf(others), block = flow(tops.map(id => byId.get(id)!));
  const origin = findSpace(block, others, { center: content ? { x: content.x + content.width + 48 + block.width / 2, y: content.y + block.height / 2 } : { x: block.width / 2, y: block.height / 2 } });
  for (const [index, id] of tops.entries()) {
    const item = byId.get(id)!, entry = entries[id], base = entry.path.slice(entry.path.lastIndexOf("/") + 1), name = await freeName(toDir, base);
    await rename(join(fromDir, entry.path), join(toDir, name));
    if (item.type === "image") await rename(join(fromDir, `${entry.path}.md`), join(toDir, `${name}.md`)).catch(() => {});
    const place: LayoutEntry = keepPlaces ? { ...entry, path: name } : { ...entry, path: name, x: Math.round(origin.x + block.offsets[index].x), y: Math.round(origin.y + block.offsets[index].y) };
    delete place.stack;
    layout.items[id] = place; delete remaining[id]; moved.push(id);
    // A folder's contents come along inside it: same ids, same places within the folder.
    if (item.kind === "folder") for (const [childId, child] of Object.entries(entries)) if (child.path.startsWith(`${entry.path}/`)) {
      layout.items[childId] = { ...child, path: `${name}/${child.path.slice(entry.path.length + 1)}` }; delete remaining[childId]; moved.push(childId);
    }
  }
  for (const id of moved) if (rich[id]) { richTo[id] = rich[id]; delete rich[id]; }
  await saveLayout(fromDir, { version: 1, items: remaining }); await saveLayout(toDir, layout);
  await saveRich(fromDir, rich); await saveRich(toDir, richTo);
  return { from: await settle(root, from), to: await settle(root, to), moved };
}
