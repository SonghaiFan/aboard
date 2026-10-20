import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, join, resolve, sep } from "node:path";
import { validateDocument, type BoardDocument, type BoardRevision } from "@franklin-board/react/core";
import type { BoardAgentMedia } from "@franklin-board/react/agent";
import { emptyLedger, parseLedger, type Ledger } from "./ledger.js";

/**
 * The board on disk: `board.json` (a Franklin backup file plus its revision) and `assets/` for pictures,
 * in one folder (`.franklin/` in the project by default). Writers take `board.lock`, so the server and
 * agents working offline never interleave.
 */
export const boardPaths = (dir: string) => ({ board: join(dir, "board.json"), assets: join(dir, "assets"), lock: join(dir, "board.lock"), server: join(dir, "server.json") });

/** A revision of the board with its memory of change. The file stays a valid Franklin backup. */
export type BoardFile = BoardRevision & { ledger: Ledger };
export async function readBoardFile(dir: string): Promise<BoardFile> {
  try {
    const raw = JSON.parse(await readFile(boardPaths(dir).board, "utf8"));
    return { rev: Number.isInteger(raw?.rev) && raw.rev >= 0 ? raw.rev : 0, document: validateDocument(raw), ledger: parseLedger(raw?.ledger) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { rev: 0, document: { version: 1, items: [] }, ledger: emptyLedger() };
    throw error;
  }
}
export async function writeBoardFile(dir: string, { rev, document, ledger }: BoardFile) {
  await mkdir(dir, { recursive: true });
  const path = boardPaths(dir).board, temp = `${path}.${process.pid}.${randomUUID()}.tmp`;
  await writeFile(temp, `${JSON.stringify({ version: 1, rev, items: document.items, ledger }, null, 2)}\n`);
  await rename(temp, path);
}
const sleep = (ms: number) => new Promise(done => setTimeout(done, ms));
export async function withBoardLock<T>(dir: string, run: () => Promise<T>): Promise<T> {
  await mkdir(dir, { recursive: true });
  const lock = boardPaths(dir).lock, started = Date.now();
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
const MAX_IMAGE = 15 * 1024 * 1024, MAX_VIEW = 3_750_000;
/** Keep a picture in the board's assets folder; returns the URL items store. */
export async function storeAsset(dir: string, bytes: Uint8Array) {
  if (bytes.length > MAX_IMAGE) throw new Error("pictures must be under 15 MB");
  const kind = sniffImage(bytes);
  if (!kind || !kind.width || !kind.height) throw new Error("that is not a PNG, JPEG, GIF or WebP picture");
  const name = `${randomUUID()}.${kind.ext}`, assets = boardPaths(dir).assets;
  await mkdir(assets, { recursive: true });
  await writeFile(join(assets, name), bytes);
  return { src: `/board/assets/${name}`, width: kind.width, height: kind.height };
}
/** Files behind board-relative URLs: shared pictures, and the app's own /assets. Null for anything else. */
export function localFile(dir: string, publicDir: string, src: string) {
  const [base, folder] = src.startsWith("/board/assets/") ? ["/board/assets/", boardPaths(dir).assets] : src.startsWith("/assets/") ? ["/assets/", join(publicDir, "assets")] : [];
  if (!base || !folder) return null;
  const path = resolve(folder, basename(decodeURIComponent(src.slice(base.length))));
  return path.startsWith(resolve(folder) + sep) ? path : null;
}
async function download(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000), headers: { Accept: "image/*" } });
  if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status}`);
  if (Number(response.headers.get("content-length") ?? 0) > MAX_IMAGE) throw new Error("pictures must be under 15 MB");
  return new Uint8Array(await response.arrayBuffer());
}
const dataUrl = (url: string) => {
  const match = /^data:image\/(png|jpeg|gif|webp);base64,([\s\S]*)$/i.exec(url);
  if (!match) throw new Error("data: URLs must be base64 PNG, JPEG, GIF or WebP");
  return new Uint8Array(Buffer.from(match[2], "base64"));
};
/** Pictures for agents: fetched once and kept with the board, so they work offline and never hotlink. */
export function nodeMedia(dir: string, publicDir: string): BoardAgentMedia {
  const bytesOf = async (src: string) => {
    const path = localFile(dir, publicDir, src);
    if (path) return new Uint8Array(await readFile(path));
    if (src.startsWith("data:")) return dataUrl(src);
    if (/^https?:\/\//i.test(src)) return download(src);
    throw new Error("use an http(s) or data: URL");
  };
  return {
    async importImage(url) {
      if (localFile(dir, publicDir, url)) {
        const kind = sniffImage(await bytesOf(url));
        if (!kind) throw new Error("that file is not a picture");
        return { src: url, width: kind.width, height: kind.height };
      }
      return storeAsset(dir, await bytesOf(url));
    },
    async readImage(src) {
      const bytes = await bytesOf(src);
      if (bytes.length > MAX_VIEW) throw new Error("it is too large to send (over 3.7 MB)");
      return { data: Buffer.from(bytes).toString("base64"), mimeType: sniffImage(bytes)?.mime ?? "image/png" };
    },
  };
}
