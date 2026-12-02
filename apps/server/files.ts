import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, rm, stat, writeFile } from "node:fs/promises";
import { basename, join, resolve, sep } from "node:path";
import type { BoardAgentMedia } from "@franklin-board/react/agent";

/**
 * Aboard's own corner of the board folder: `.aboard/` holds the layout, formatting sidecars, pictures
 * waiting to be placed, the lock writers take, and the running server's address.
 */
export const boardPaths = (dir: string) => {
  const own = join(dir, ".aboard");
  return { own, layout: join(own, "layout.json"), rich: join(own, "rich.json"), incoming: join(own, "incoming"), lock: join(own, "lock"), server: join(own, "server.json") };
};
const sleep = (ms: number) => new Promise(done => setTimeout(done, ms));
/** One writer at a time across processes: the server, and agents working while it is off. */
export async function withBoardLock<T>(dir: string, run: () => Promise<T>): Promise<T> {
  const { own, lock } = boardPaths(dir), started = Date.now();
  await mkdir(own, { recursive: true });
  for (;;) {
    try { const handle = await open(lock, "wx"); await handle.write(String(process.pid)); await handle.close(); break; }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const age = Date.now() - ((await stat(lock).catch(() => null))?.mtimeMs ?? Date.now());
      if (age > 30_000) { await rm(lock, { force: true }); continue; }
      if (Date.now() - started > 10_000) throw new Error(`The board is locked by another process (${lock}).`);
      await sleep(50);
    }
  }
  try { return await run(); } finally { await rm(lock, { force: true }); }
}

/** Dimensions and type of a PNG, JPEG, GIF or WebP from its first bytes; no decoding needed. */
export function sniffImage(bytes: Uint8Array): { mime: string; ext: string; width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), ascii = (start: number, length: number) => String.fromCharCode(...bytes.subarray(start, start + length));
  if (bytes.length >= 24 && view.getUint32(0) === 0x89504e47 && ascii(12, 4) === "IHDR") return { mime: "image/png", ext: "png", width: view.getUint32(16), height: view.getUint32(20) };
  if (bytes.length >= 10 && ascii(0, 4) === "GIF8") return { mime: "image/gif", ext: "gif", width: view.getUint16(6, true), height: view.getUint16(8, true) };
  if (bytes.length >= 30 && ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") {
    const chunk = ascii(12, 4), webp = (width: number, height: number) => ({ mime: "image/webp", ext: "webp", width, height });
    if (chunk === "VP8 ") return webp(view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff);
    if (chunk === "VP8L") { const bits = view.getUint32(21, true); return webp((bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1); }
    if (chunk === "VP8X") return webp(1 + (bytes[24] | bytes[25] << 8 | bytes[26] << 16), 1 + (bytes[27] | bytes[28] << 8 | bytes[29] << 16));
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    for (let offset = 2; offset + 9 < bytes.length;) {
      if (bytes[offset] !== 0xff) { offset++; continue; }
      const marker = bytes[offset + 1];
      if (marker === 0xff || marker === 0x01 || marker >= 0xd0 && marker <= 0xd8) { offset += marker === 0xff ? 1 : 2; continue; }
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { mime: "image/jpeg", ext: "jpg", height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) };
      offset += 2 + view.getUint16(offset + 2);
    }
  }
  return null;
}

/** Top-level directories named "A-…" are boards of their own, beside the home board at the root. */
export const BOARD = /^A-/;
export const boardDir = (root: string, board: string) => board ? join(root, board) : root;
/** Board files are served at /board/files/<path>; items store that URL as their picture's src. */
export const FILES = "/board/files/";
export const srcOfPath = (path: string) => FILES + path.split("/").map(encodeURIComponent).join("/");
export const pathOfSrc = (src: string) => src.startsWith(FILES) ? src.slice(FILES.length).split("/").map(decodeURIComponent).join("/") : null;
/**
 * The file behind a board-relative URL, never outside its home: board files (and pictures waiting in
 * .aboard/incoming), the app's own /assets, and the retired Franklin assets folder. Null for anything else.
 */
export function localFile(dir: string, publicDir: string, src: string, legacy?: string) {
  const inside = (root: string, relative: string) => { const path = resolve(root, relative); return path.startsWith(resolve(root) + sep) ? path : null; };
  const path = pathOfSrc(src);
  if (path !== null) {
    if (path.split("/").some((part, index) => !part || part === ".." || part.startsWith(".") && !(index === 0 && part === ".aboard" && path.startsWith(".aboard/incoming/")))) return null;
    return inside(dir, path);
  }
  if (src.startsWith("/assets/")) return inside(join(publicDir, "assets"), basename(decodeURIComponent(src.slice(8))));
  if (legacy && src.startsWith("/board/assets/")) return inside(join(legacy, "assets"), basename(decodeURIComponent(src.slice(14))));
  return null;
}
const MAX_IMAGE = 15 * 1024 * 1024, MAX_VIEW = 3_750_000;
async function download(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000), headers: { Accept: "image/*" } });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  if (Number(response.headers.get("content-length") ?? 0) > MAX_IMAGE) throw new Error("pictures must be under 15 MB");
  return new Uint8Array(await response.arrayBuffer());
}
/** The bytes of any picture an item may point at: a board file, an app asset, a data: or http(s) URL. */
export function imageBytes(dir: string, publicDir: string, legacy?: string) {
  return async (src: string) => {
    const path = localFile(dir, publicDir, src, legacy);
    if (path) return new Uint8Array(await readFile(path));
    const data = /^data:image\/(png|jpeg|gif|webp);base64,([\s\S]*)$/i.exec(src);
    if (data) return new Uint8Array(Buffer.from(data[2], "base64"));
    if (/^https?:\/\//i.test(src)) return download(src);
    throw new Error("use an http(s) or data: URL");
  };
}
/** Hold a picture until an item places it (the next write moves it into the board under its title). */
export async function storeIncoming(dir: string, bytes: Uint8Array) {
  if (bytes.length > MAX_IMAGE) throw new Error("pictures must be under 15 MB");
  const kind = sniffImage(bytes);
  if (!kind || !kind.width || !kind.height) throw new Error("that is not a PNG, JPEG, GIF or WebP picture");
  const { incoming } = boardPaths(dir), name = `${randomUUID()}.${kind.ext}`;
  await mkdir(incoming, { recursive: true });
  await writeFile(join(incoming, name), bytes);
  return { src: srcOfPath(`.aboard/incoming/${name}`), width: kind.width, height: kind.height };
}
/** Pictures for agents: fetched once and kept in the board folder, so they work offline and never hotlink. */
export function nodeMedia(dir: string, publicDir: string): BoardAgentMedia {
  const bytesOf = imageBytes(dir, publicDir);
  return {
    importImage: async url => storeIncoming(dir, await bytesOf(url)),
    async readImage(src) {
      const bytes = await bytesOf(src);
      if (bytes.length > MAX_VIEW) throw new Error("it is too large to send (over 3.7 MB)");
      return { data: Buffer.from(bytes).toString("base64"), mimeType: sniffImage(bytes)?.mime ?? "image/png" };
    },
  };
}
