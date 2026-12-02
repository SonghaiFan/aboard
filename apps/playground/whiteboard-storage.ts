import { validateDocument, type BoardDocument, type BoardItem } from "@franklin-board/react";

/**
 * Whiteboard persistence. The document lives in IndexedDB (no 5 MB localStorage wall, no JSON string
 * per edit) and images live beside it as Blobs. In memory an image's src is a blob: URL; on disk it is
 * `idb-asset:<id>`. Saves are debounced and flushed when the page is hidden.
 */
const DB = "franklin-whiteboard", LEGACY_KEY = "franklin-whiteboard-v1", REF = "idb-asset:";
const assetOf = new Map<string, string>(); // blob: URL -> asset id
let database: Promise<IDBDatabase> | undefined;
const open = () => database ??= new Promise((resolve, reject) => {
  const request = indexedDB.open(DB, 1);
  request.onupgradeneeded = () => { request.result.createObjectStore("board"); request.result.createObjectStore("assets"); };
  request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
});
const read = <T,>(store: string, key: IDBValidKey) => open().then(db => new Promise<T | undefined>((resolve, reject) => {
  const request = db.transaction(store).objectStore(store).get(key); request.onsuccess = () => resolve(request.result as T | undefined); request.onerror = () => reject(request.error);
}));
const write = (store: string, run: (objects: IDBObjectStore) => void) => open().then(db => new Promise<void>((resolve, reject) => {
  const tx = db.transaction(store, "readwrite"); run(tx.objectStore(store)); tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error);
}));
const keys = (store: string) => open().then(db => new Promise<IDBValidKey[]>((resolve, reject) => {
  const request = db.transaction(store).objectStore(store).getAllKeys(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
}));

const srcOf = (item: BoardItem) => item.data && typeof item.data === "object" && !Array.isArray(item.data) && typeof item.data.src === "string" ? item.data.src : null;
const withSrc = (item: BoardItem, src: string): BoardItem => ({ ...item, data: { ...(item.data as Record<string, never>), src } });
const remember = (blob: Blob, id: string) => { const url = URL.createObjectURL(blob); assetOf.set(url, id); return url; };

/** ImageImport's resolveAsset: keep the file as a Blob and hand the board a blob: URL. */
export async function storeImage(file: Blob) {
  const id = crypto.randomUUID();
  await write("assets", objects => objects.put(file, id));
  return remember(file, id);
}
/** Move inline data: images (old saves, opened backups) into the asset store. */
export async function adoptImages(document: BoardDocument): Promise<BoardDocument> {
  const items = await Promise.all(document.items.map(async item => {
    const src = srcOf(item);
    return src?.startsWith("data:") ? withSrc(item, await storeImage(await (await fetch(src)).blob())) : item;
  }));
  return validateDocument({ version: 1, items });
}
/** A portable copy for Backup: stored images inlined as data: URLs again. */
export async function portable(document: BoardDocument): Promise<BoardDocument> {
  const inline = (blob: Blob) => new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob); });
  const items = await Promise.all(document.items.map(async item => {
    const src = srcOf(item);
    // Pictures kept in this browser, or on the shared board's server, travel inside the backup.
    return src && (assetOf.has(src) || src.startsWith("/board/assets/")) ? withSrc(item, await inline(await (await fetch(src)).blob())) : item;
  }));
  return { version: 1, items };
}
const persisted = (document: BoardDocument) => ({ version: 1, items: document.items.map(item => { const src = srcOf(item), id = src ? assetOf.get(src) : undefined; return id ? withSrc(item, REF + id) : item; }) });

async function load(): Promise<BoardDocument | null> {
  const stored = await read<BoardDocument>("board", "current");
  if (stored) {
    const used = new Set<string>();
    const items = await Promise.all(stored.items.map(async item => {
      const src = srcOf(item); if (!src?.startsWith(REF)) return item;
      const id = src.slice(REF.length), blob = await read<Blob>("assets", id); used.add(id);
      return blob ? withSrc(item, remember(blob, id)) : item;
    }));
    // Assets no saved item refers to (deleted images) are dropped on the next visit.
    const orphans = (await keys("assets")).filter(key => !used.has(String(key)));
    if (orphans.length) void write("assets", objects => orphans.forEach(key => objects.delete(key))).catch(() => {});
    return validateDocument({ version: 1, items });
  }
  // One-time move from the old localStorage save; the old copy is removed only after the new one is written.
  const legacy = localStorage.getItem(LEGACY_KEY);
  if (!legacy) return null;
  const document = await adoptImages(validateDocument(JSON.parse(legacy)));
  await write("board", objects => objects.put(persisted(document), "current"));
  localStorage.removeItem(LEGACY_KEY);
  return document;
}
let booting: Promise<BoardDocument | null> | undefined;
export const loadBoard = () => booting ??= load();

let pending: BoardDocument | null = null, timer: ReturnType<typeof setTimeout> | undefined, report: ((ok: boolean) => void) | undefined;
export function flushSave() {
  clearTimeout(timer); const document = pending; if (!document) return; pending = null;
  write("board", objects => objects.put(persisted(document), "current")).then(() => report?.(true), () => report?.(false));
}
export function scheduleSave(document: BoardDocument, done: (ok: boolean) => void) {
  pending = document; report = done; clearTimeout(timer); timer = setTimeout(flushSave, 300);
}
