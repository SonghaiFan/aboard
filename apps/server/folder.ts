import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, rmdir, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DOCUMENT_SIZE, boundsOf, repairBoardMembership, validateDocument, type BoardDocument, type BoardItem, type JsonValue } from "@franklin-board/react/core";
import { findSpace, flow } from "@franklin-board/react/agent";
import { NOTE_COLORS } from "../playground/whiteboard-palette.js";
import { BOARD, boardDir, boardPaths, pathOfSrc, sniffImage, srcOfPath } from "./files.js";

/**
 * The board as a folder (docs/aboard-format.md): notes and documents are Markdown files, pictures are
 * picture files, folders are directories, and `.aboard/layout.json` keeps ids, positions, sizes, paint
 * order, stacks and folders' own color. `scanBoard` reads a folder into a board; `writeBoard` changes the
 * files to match a new board, touching only what changed, and renaming a file when its item's title changes.
 */
export interface LayoutEntry { path: string; x: number; y: number; w: number; h: number; stack?: string; color?: string; arrange?: "fan" | "free" }
export interface Layout { version: 1; items: Record<string, LayoutEntry> }
type Rich = Record<string, Record<string, JsonValue>>;
export interface BoardState { document: BoardDocument; layout: Layout }
/** Where a board lives: the root of ~/Aboard, and which board in it ("" for the home board at the root, or an "A-…" folder). */
export interface Where { root: string; board: string }
type Data = Record<string, JsonValue>;
type Kind = "note" | "document" | "image" | "folder";

const IMAGE = /\.(png|jpe?g|gif|webp)$/i, SIDECAR = /\.(png|jpe?g|gif|webp)\.md$/i;
const YELLOW = NOTE_COLORS[0].value, NOTE = { width: 210, height: 170 }, FOLDER = 240;
const record = (data: JsonValue): Data => data && typeof data === "object" && !Array.isArray(data) ? data : {};
const str = (value: JsonValue | undefined) => typeof value === "string" ? value : "";
const parentOf = (path: string) => path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
const baseOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);
const joinPath = (parent: string, name: string) => parent ? `${parent}/${name}` : name;
export const kindOfItem = (item: BoardItem): Kind | null => item.kind === "folder" ? "folder" : item.type === "image" ? "image" : item.type === "text" ? "document" : item.type === "sticky" ? "note" : null;

// ── Frontmatter: plain `key: value` lines, values quoted only when they must be ──
export function splitFrontmatter(content: string): { front: Record<string, string>; body: string } {
  const text = content.replace(/\r\n/g, "\n");
  if (!text.startsWith("---\n")) return { front: {}, body: text };
  const end = text.slice(3).search(/\n---(\n|$)/);
  if (end < 0) return { front: {}, body: text };
  const front: Record<string, string> = {};
  for (const line of text.slice(4, end + 3).split("\n")) {
    const match = /^([A-Za-z][\w-]*):\s?(.*)$/.exec(line);
    if (!match) continue;
    const raw = match[2].trim();
    try { front[match[1]] = raw.startsWith('"') ? JSON.parse(raw) : raw.startsWith("'") && raw.endsWith("'") ? raw.slice(1, -1).replace(/''/g, "'") : raw; } catch { front[match[1]] = raw; }
  }
  const after = end + 3 + 4;
  return { front, body: text.slice(text[after] === "\n" ? after + 1 : after) };
}
const quote = (value: string) => /^[^\s"'#\-[\]{}&*!|>%@`,?][^\n]*$/.test(value) && value.trim() === value && !/: | #/.test(value) && !value.endsWith(":") ? value : JSON.stringify(value);
const frontmatter = (entries: [string, string][]) => `---\n${entries.map(([key, value]) => `${key}: ${quote(value)}`).join("\n")}${entries.length ? "\n" : ""}---\n`;
/** Other string fields travel as frontmatter; `*Rich` sidecars go to rich.json. */
const extras = (data: Data, reserved: readonly string[]) => Object.entries(data).filter(([key, value]) => typeof value === "string" && value && !reserved.includes(key) && !key.endsWith("Rich")) as [string, string][];
const colorName = (value: string) => NOTE_COLORS.find(color => color.value.toLowerCase() === value.toLowerCase())?.name;
const colorValue = (name: string) => NOTE_COLORS.find(color => color.name === name.trim().toLowerCase())?.value ?? name.trim();

export function noteFile(data: Data) {
  const text = str(data.text), color = str(data.color), entries: [string, string][] = [];
  if (color && colorName(color) !== "yellow") entries.push(["color", colorName(color) ?? color]);
  entries.push(...extras(data, ["text", "color", "tone"]));
  if (/^#( |$)/.test(text)) entries.push(["kind", "note"]);
  return entries.length || text.startsWith("---") ? frontmatter(entries) + text : text;
}
export function documentFile(data: Data) {
  const entries = extras(data, ["title", "text"]);
  return `${entries.length ? frontmatter(entries) : ""}# ${str(data.title).replace(/\n/g, " ")}\n\n${str(data.text)}`;
}
/** A Markdown file as an item: a document when it opens with a `# Title` heading, otherwise a note. */
export function parseMarkdown(content: string): { kind: "note" | "document"; data: Data } {
  const { front, body } = splitFrontmatter(content), { kind, color, ...rest } = front;
  if (kind !== "note" && /^# /.test(body)) {
    const line = body.split("\n", 1)[0];
    let text = body.slice(line.length);
    if (text.startsWith("\n")) text = text.slice(1);
    if (text.startsWith("\n")) text = text.slice(1);
    return { kind: "document", data: { title: line.slice(2), text, ...(color ? { color } : {}), ...rest } };
  }
  return { kind: "note", data: { text: body, color: color ? colorValue(color) : YELLOW, ...rest } };
}
const titleOf = (item: BoardItem) => { const data = record(item.data); return kindOfItem(item) === "note" ? str(data.text).split("\n", 1)[0] : str(data.title); };
const clean = (name: string, fallback: string) => name.replace(/[/\\:*?"<>|\x00-\x1f]/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+/, "").slice(0, 60).trim() || fallback;

// ── Reading ──
const sizes = new Map<string, { stamp: string; width: number; height: number }>();
async function pictureSize(file: string) {
  const info = await stat(file), stamp = `${info.mtimeMs}:${info.size}`, known = sizes.get(file);
  if (known?.stamp === stamp) return known;
  const kind = sniffImage(new Uint8Array(await readFile(file)));
  const size = { stamp, width: kind?.width || 800, height: kind?.height || 600 };
  sizes.set(file, size);
  return size;
}
export async function readJson<T>(file: string, fallback: T): Promise<T> {
  try { return JSON.parse(await readFile(file, "utf8")) as T; } catch { return fallback; }
}
const visible = (name: string) => !name.startsWith(".") && name !== "node_modules";
type Found = { path: string; kind: Kind };
async function listBoard(where: Where, knownPaths: ReadonlySet<string> = new Set()): Promise<Found[]> {
  const dir = boardDir(where.root, where.board);
  const found: Found[] = [];
  const classify = (path: string): Kind | null => IMAGE.test(path) ? "image" : path.endsWith(".md") && !SIDECAR.test(path) ? "note" : null;
  const names = async (path: string) => (await readdir(path, { withFileTypes: true }).catch(() => [])).filter(entry => visible(entry.name)).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of await names(dir)) {
    // A- folders beside the home board's own things are boards of their own.
    // At the root of ~/Aboard, A- folders are boards, and other folders belong to whoever made them: only
    // a folder the old root board already knew (from before boards) counts as part of it.
    if (entry.isDirectory() && !where.board && (BOARD.test(entry.name) || !knownPaths.has(entry.name))) continue;
    if (entry.isDirectory()) {
      found.push({ path: entry.name, kind: "folder" });
      // Folders don't nest: only files directly inside count.
      for (const child of await names(join(dir, entry.name))) if (child.isFile()) { const kind = classify(`${entry.name}/${child.name}`); if (kind) found.push({ path: `${entry.name}/${child.name}`, kind }); }
    } else if (entry.isFile()) { const kind = classify(entry.name); if (kind) found.push({ path: entry.name, kind }); }
  }
  return found;
}
const kindClass = (kind: Kind) => kind === "document" ? "note" : kind;

/**
 * Read the folder as a board. Files the layout doesn't know get ids and free places (`placed` says so).
 * `remember` tells what a path used to hold, so a file renamed outside Aboard keeps its item.
 */
export async function scanBoard(where: Where, remember?: (path: string) => Promise<string | null>): Promise<BoardState & { placed: boolean }> {
  const dir = boardDir(where.root, where.board), paths = boardPaths(dir), layout = await readJson<Layout>(paths.layout, { version: 1, items: {} }), rich = await readJson<Rich>(paths.rich, {});
  const known = Object.entries(layout.items ?? {}).filter(([, entry]) => entry && typeof entry.path === "string");
  const found = await listBoard(where, new Set(known.map(([, entry]) => entry.path))), present = new Set(found.map(file => file.path));
  const idOf = new Map<string, string>(known.filter(([, entry]) => present.has(entry.path)).map(([id, entry]) => [entry.path, id]));
  // Files that moved or were renamed outside Aboard keep their id: first by name, then one-for-one within a folder.
  const missing = known.filter(([, entry]) => !present.has(entry.path));
  const claim = (file: Found, match: (entry: LayoutEntry) => boolean) => {
    const candidates = missing.filter(([, entry]) => kindClass(IMAGE.test(entry.path) ? "image" : entry.path.endsWith(".md") ? "note" : "folder") === kindClass(file.kind) && match(entry));
    if (candidates.length !== 1) return false;
    idOf.set(file.path, candidates[0][0]); missing.splice(missing.indexOf(candidates[0]), 1); return true;
  };
  const unknown = found.filter(file => !idOf.has(file.path));
  for (const file of unknown) claim(file, entry => baseOf(entry.path) === baseOf(file.path));
  if (remember) {
    const before = new Map(await Promise.all(missing.filter(([, entry]) => entry.path.endsWith(".md")).map(async ([, entry]) => [entry.path, await remember(entry.path)] as const)));
    for (const file of unknown.filter(file => !idOf.has(file.path) && file.kind === "note")) {
      const content = await readFile(join(dir, file.path), "utf8").catch(() => null);
      if (content !== null) claim(file, entry => before.get(entry.path) === content);
    }
  }
  for (const file of unknown.filter(file => !idOf.has(file.path))) {
    const peers = unknown.filter(other => !idOf.has(other.path) && parentOf(other.path) === parentOf(file.path) && kindClass(other.kind) === kindClass(file.kind));
    if (peers.length === 1) claim(file, entry => parentOf(entry.path) === parentOf(file.path));
  }
  const fresh = new Set<string>();
  for (const file of found) if (!idOf.has(file.path)) { const id = `${file.kind === "folder" ? "folder-" : ""}${randomUUID()}`; idOf.set(file.path, id); fresh.add(id); }

  const entryOf = new Map(known.map(([id, entry]) => [id, entry]));
  const items: BoardItem[] = [];
  for (const file of found) {
    const id = idOf.get(file.path)!, entry = entryOf.get(id), parent = parentOf(file.path), base = { id, x: entry?.x ?? 0, y: entry?.y ?? 0 };
    const folderId = parent ? idOf.get(parent) : undefined, member = { ...(folderId ? { folderId } : {}), ...(entry?.stack ? { stackId: entry.stack } : {}) };
    const extra = rich[id] ?? {};
    if (file.kind === "folder") {
      items.push({ ...base, type: "folder", kind: "folder", width: entry?.w ?? FOLDER, height: entry?.h ?? FOLDER, ...(entry?.arrange ? { folderLayout: entry.arrange } : {}),
        data: { title: file.path, ...(entry?.color ? { color: entry.color } : {}) } });
    } else if (file.kind === "image") {
      const size = await pictureSize(join(dir, file.path)), side = await readFile(join(dir, `${file.path}.md`), "utf8").catch(() => null);
      const { front, body } = side === null ? { front: {} as Record<string, string>, body: "" } : splitFrontmatter(side);
      const ratio = size.height / size.width, width = Math.round(Math.max(90, Math.min(320, 2000 / ratio)));
      items.push({ ...base, type: "image", width: entry?.w ?? width, height: entry?.h ?? Math.round(Math.max(70, width * ratio)), ...member,
        data: { src: srcOfPath(joinPath(where.board, file.path)), title: baseOf(file.path), caption: body, ...(front.note ? { note: front.note } : {}), naturalWidth: size.width, naturalHeight: size.height, ...extra } });
    } else {
      const { kind, data } = parseMarkdown(await readFile(join(dir, file.path), "utf8"));
      const size = kind === "document" ? DOCUMENT_SIZE : NOTE;
      items.push({ ...base, type: kind === "document" ? "text" : "sticky", width: entry?.w ?? size.width, height: entry?.h ?? size.height, ...member, data: { ...data, ...extra } });
    }
  }
  // Paint order is the layout's order; new files go on top.
  const rank = new Map(known.map(([id], index) => [id, index]));
  items.sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity));
  repairBoardMembership(items);
  placeNew(items, fresh);
  const document = validateDocument({ version: 1, items });
  const next = layoutOf(document, new Map(found.map(file => [idOf.get(file.path)!, file.path])));
  return { document, layout: next, placed: JSON.stringify(next) !== JSON.stringify(layout) };
}
/** New items land in free space: on the board to the right of everything, in a folder at its corner. */
function placeNew(items: BoardItem[], fresh: ReadonlySet<string>) {
  const levels = new Map<string, BoardItem[]>();
  for (const item of items) if (fresh.has(item.id)) levels.set(item.folderId ?? "", [...(levels.get(item.folderId ?? "") ?? []), item]);
  for (const [folder, newcomers] of levels) {
    const block = flow(newcomers);
    if (folder) { newcomers.forEach((item, index) => { item.x = 24 + block.offsets[index].x; item.y = 24 + block.offsets[index].y; }); continue; }
    const others = items.filter(item => !item.folderId && !fresh.has(item.id)), content = boundsOf(others);
    const origin = findSpace(block, others, { center: content ? { x: content.x + content.width + 48 + block.width / 2, y: content.y + block.height / 2 } : { x: block.width / 2, y: block.height / 2 } });
    newcomers.forEach((item, index) => { item.x = Math.round(origin.x + block.offsets[index].x); item.y = Math.round(origin.y + block.offsets[index].y); });
  }
}
function layoutOf(document: BoardDocument, paths: ReadonlyMap<string, string>): Layout {
  const items: Record<string, LayoutEntry> = {};
  for (const item of document.items) {
    const path = paths.get(item.id); if (path === undefined) continue;
    const data = record(item.data), folder = item.kind === "folder";
    items[item.id] = { path, x: Math.round(item.x), y: Math.round(item.y), w: Math.round(item.width), h: Math.round(item.height),
      ...(item.stackId ? { stack: item.stackId } : {}), ...(folder && typeof data.color === "string" ? { color: data.color } : {}), ...(folder && item.folderLayout ? { arrange: item.folderLayout } : {}) };
  }
  return { version: 1, items };
}
/** One entry per line, so git diffs show exactly which items moved. */
const layoutText = (layout: Layout) => `{\n  "version": 1,\n  "items": {${Object.entries(layout.items).map(([id, entry]) => `\n    ${JSON.stringify(id)}: ${JSON.stringify(entry)}`).join(",")}${Object.keys(layout.items).length ? "\n  " : ""}}\n}\n`;
const richText = (rich: Rich) => `{${Object.entries(rich).map(([id, fields]) => `\n  ${JSON.stringify(id)}: ${JSON.stringify(fields)}`).join(",")}${Object.keys(rich).length ? "\n" : ""}}\n`;
async function writeIfChanged(file: string, text: string) {
  if (await readFile(file, "utf8").catch(() => null) === text) return;
  await writeFile(file, text);
}
export async function saveLayout(dir: string, layout: Layout) {
  await mkdir(boardPaths(dir).own, { recursive: true });
  await writeIfChanged(boardPaths(dir).layout, layoutText(layout));
}

// ── Writing ──
const pictureFile = (data: Data) => { const side = str(data.caption), note = str(data.note); return side || note ? `${note ? frontmatter([["note", note]]) : ""}${side}` : null; };
export const fileText = (item: BoardItem) => { const kind = kindOfItem(item), data = record(item.data); return kind === "note" ? noteFile(data) : kind === "document" ? documentFile(data) : kind === "image" ? pictureFile(data) : null; };

/**
 * Make the folder match `next`, given the state it is in now. `bytes` fetches a picture an item points at
 * from outside the board (an upload waiting in .aboard/incoming, an app asset, a URL). Returns the folder
 * as read back afterwards, which is the truth: pictures' src and titles follow their files.
 */
export async function writeBoard(where: Where, now: BoardState, next: BoardDocument, bytes: (src: string) => Promise<Uint8Array>): Promise<BoardState> {
  const dir = boardDir(where.root, where.board);
  const before = new Map(now.document.items.map(item => [item.id, item]));
  const path = new Map(Object.entries(now.layout.items).map(([id, entry]) => [id, entry.path]));
  const after = new Set(next.items.map(item => item.id)), at = (relative: string) => join(dir, relative);
  // Names taken in each directory, lowercased: macOS and Windows don't tell "Note" from "note".
  const listings = new Map<string, Set<string>>();
  const taken = async (parent: string) => {
    let names = listings.get(parent);
    if (!names) listings.set(parent, names = new Set((await readdir(at(parent || ".")).catch(() => [] as string[])).map(name => name.toLowerCase())));
    return names;
  };
  const unique = async (parent: string, name: string, self?: string) => {
    const names = await taken(parent), dot = /\.[^.]+$/.exec(name)?.index ?? name.length, stem = name.slice(0, dot), ext = name.slice(dot);
    for (let count = 1; ; count++) {
      const candidate = count === 1 ? name : `${stem} ${count}${ext}`;
      if (!names.has(candidate.toLowerCase()) || candidate.toLowerCase() === self?.toLowerCase()) return candidate;
    }
  };
  const move = async (from: string, to: string) => {
    if (from === to) return;
    await rename(at(from), at(to));
    (await taken(parentOf(from))).delete(baseOf(from).toLowerCase()); (await taken(parentOf(to))).add(baseOf(to).toLowerCase());
  };
  const remove = async (relative: string) => { await rm(at(relative), { force: true }); (await taken(parentOf(relative))).delete(baseOf(relative).toLowerCase()); };

  // 1. Files of deleted items go; deleted folders wait until their contents have left.
  for (const [id, item] of before) if (!after.has(id) && item.kind !== "folder" && path.has(id)) {
    await remove(path.get(id)!);
    if (kindOfItem(item) === "image") await remove(`${path.get(id)!}.md`);
    path.delete(id);
  }
  // 2. Folders: new ones are made, renamed ones carry their contents' paths along.
  for (const item of next.items) {
    if (item.kind !== "folder") continue;
    const current = path.get(item.id), title = clean(str(record(item.data).title), "Folder");
    if (current === undefined) { const name = await unique("", title); await mkdir(at(name), { recursive: true }); (await taken("")).add(name.toLowerCase()); path.set(item.id, name); continue; }
    const old = before.get(item.id);
    if (!old || titleOf(old) === titleOf(item)) continue;
    const name = await unique("", title, current);
    if (name === current) continue;
    await move(current, name);
    for (const [id, file] of path) if (id === item.id) path.set(id, name); else if (file.startsWith(`${current}/`)) path.set(id, `${name}/${file.slice(current.length + 1)}`);
    listings.delete(current);
  }
  // 3. Everything else: placed in its folder, named after its title, written when its content changed.
  for (const item of next.items) {
    const kind = kindOfItem(item);
    if (!kind || kind === "folder") continue;
    const data = record(item.data), parent = item.folderId ? path.get(item.folderId) ?? "" : "", current = path.get(item.id), old = before.get(item.id);
    let picture: Uint8Array | null = null, ext = ".md";
    if (kind === "image") {
      const full = pathOfSrc(str(data.src)), own = full === null ? null : !where.board ? full : full.startsWith(`${where.board}/`) ? full.slice(where.board.length + 1) : null;
      if (!current || own !== current) picture = await bytes(str(data.src));
      ext = current && own === current ? /\.[^.]+$/.exec(current)![0] : `.${sniffImage(picture!)?.ext ?? "png"}`;
    }
    const titled = kind === "image" ? clean(str(data.title).replace(IMAGE, ""), "Picture") + ext : clean(titleOf(item), kind === "note" ? "Note" : "Untitled") + ".md";
    let target: string;
    if (current === undefined || picture) target = joinPath(parent, await unique(parent, titled));
    else if (old && titleOf(old) !== titleOf(item)) target = joinPath(parent, await unique(parent, titled, parentOf(current) === parent ? baseOf(current) : undefined));
    else target = parentOf(current) === parent ? current : joinPath(parent, await unique(parent, baseOf(current)));
    if (picture) {
      await writeFile(at(target), picture); (await taken(parent)).add(baseOf(target).toLowerCase());
      if (current && current !== target) { await remove(current); await remove(`${current}.md`); }
      const incoming = pathOfSrc(str(data.src));
      if (incoming?.startsWith(".aboard/incoming/")) await rm(at(incoming), { force: true });
    } else if (current !== undefined && current !== target) {
      await move(current, target);
      if (kind === "image" && await stat(at(`${current}.md`)).catch(() => null)) await move(`${current}.md`, `${target}.md`);
    }
    const content = fileText(item), file = kind === "image" ? `${target}.md` : target;
    if (content === null) await remove(file);
    else if (!old || current !== target || content !== fileText(old) || picture) { await writeIfChanged(at(file), content); (await taken(parent)).add(baseOf(file).toLowerCase()); }
    path.set(item.id, target);
  }
  // 4. Deleted folders go once empty. Anything else someone kept in one stays, and so does the folder.
  for (const [id, item] of before) if (!after.has(id) && item.kind === "folder" && path.has(id)) {
    await rmdir(at(path.get(id)!)).catch(() => {});
    path.delete(id);
  }
  // 5. Layout, and the formatting Markdown can't hold.
  await saveLayout(dir, layoutOf(next, path));
  const rich: Rich = {};
  for (const item of next.items) {
    const fields = Object.entries(record(item.data)).filter(([key, value]) => key.endsWith("Rich") && value && typeof value === "object");
    if (fields.length) rich[item.id] = Object.fromEntries(fields);
  }
  if (Object.keys(rich).length) await writeIfChanged(boardPaths(dir).rich, richText(rich));
  else await rm(boardPaths(dir).rich, { force: true });
  const { placed: _placed, ...state } = await scanBoard(where);
  return state;
}
