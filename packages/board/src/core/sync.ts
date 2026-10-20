import { mergeDocuments, sameBoardDocument } from "./merge.js";
import type { BoardStore } from "./store.js";
import type { BoardDocument } from "./types.js";

/** One shared board somewhere else (a local server, a file): every revision is a whole document. */
export interface BoardRevision { rev: number; document: BoardDocument }
export interface BoardSyncTransport {
  /** Send this tab's document, edited from revision `base`. Resolves with what the host holds after merging it. */
  push(base: number, document: BoardDocument): Promise<BoardRevision>;
}
export type BoardSyncStatus = "synced" | "pending" | "offline";
export interface BoardSyncOptions { delay?: number; onStatus?: (status: BoardSyncStatus) => void }

/**
 * Keep a store in step with a shared board. Local commits are pushed (debounced, one request at a time);
 * revisions from the host are merged three ways against the last revision both sides agreed on, so edits
 * made here meanwhile survive. Failed pushes retry with backoff and never lose local work.
 */
export function createBoardSync(store: BoardStore, transport: BoardSyncTransport, initial: BoardRevision, options: BoardSyncOptions = {}) {
  const delay = options.delay ?? 250;
  let agreed = initial.document, rev = initial.rev, waiting: BoardRevision | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined, inflight = false, again = false, backoff = 0, disposed = false, status: BoardSyncStatus = "synced";
  const report = (next: BoardSyncStatus) => { if (next !== status) { status = next; options.onStatus?.(next); } };
  const local = () => store.getSnapshot().document;
  const adopt = (next: BoardDocument) => { if (!sameBoardDocument(next, local())) store.receive(next); };
  const schedule = (wait = delay) => { if (disposed) return; clearTimeout(timer); timer = setTimeout(() => void flush(), wait); };
  const merge = (update: BoardRevision) => {
    if (update.rev <= rev) return;
    const next = mergeDocuments(agreed, local(), update.document);
    agreed = update.document; rev = update.rev;
    adopt(next);
    if (!sameBoardDocument(local(), agreed)) { report("pending"); schedule(); } else report("synced");
  };
  async function flush() {
    if (disposed) return;
    if (inflight) { again = true; return; }
    const sent = local();
    if (sameBoardDocument(sent, agreed)) { report("synced"); return; }
    inflight = true; report("pending");
    try {
      const reply = await transport.push(rev, sent);
      backoff = 0;
      if (reply.rev >= rev) {
        const now = local();
        agreed = reply.document; rev = reply.rev;
        adopt(now === sent ? reply.document : mergeDocuments(sent, now, reply.document));
      }
      if (!sameBoardDocument(local(), agreed)) again = true;
      else report("synced");
    } catch {
      report("offline"); backoff = Math.min(30_000, backoff ? backoff * 2 : 1000); schedule(backoff); return;
    } finally {
      inflight = false;
      const update = waiting; waiting = null;
      if (update) merge(update);
    }
    if (again) { again = false; schedule(); }
  }
  const off = store.onCommit(event => { if (event.source !== "remote") { report("pending"); schedule(); } });
  return {
    /** A newer revision announced by the host: an agent or another tab changed the board. */
    receive(update: BoardRevision) { if (disposed) return; if (inflight) { if (!waiting || update.rev > waiting.rev) waiting = update; return; } merge(update); },
    /** Push now instead of waiting for the debounce (before the page hides). */
    flush: () => { clearTimeout(timer); return flush(); },
    get status() { return status; },
    get rev() { return rev; },
    dispose() { disposed = true; clearTimeout(timer); off(); },
  };
}
export type BoardSync = ReturnType<typeof createBoardSync>;
