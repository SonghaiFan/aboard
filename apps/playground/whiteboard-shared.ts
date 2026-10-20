import { BoardConflict, createBoardSync, sameBoardDocument, validateDocument, type BoardDocument, type BoardRevision, type BoardStore, type BoardSyncStatus, type Bounds } from "@franklin-board/react";

/**
 * The shared board on this computer. When the page is served by Aboard's local server, the board lives
 * in its folder (`~/Aboard`, under git) instead of this browser: every tab and every agent sees the same
 * board, and changes from anywhere arrive live. Without that server this module stays out of the way.
 */
export interface SharedPresence { view: Bounds | null; selection: readonly string[]; open: string | null; folder: string | null; editing: string | null }
export interface SharedHandlers {
  onStatus(status: BoardSyncStatus | "disconnected"): void;
  /** An agent changed the board: "Claude Code", "added 3 notes". */
  onActivity(agent: string, summary: string): void;
  /** An agent asked to bring items into view (all items when empty). */
  onShow(ids: string[], select: boolean): void;
}
const tab = crypto.randomUUID();
const parse = (body: { rev: number; document: unknown }): BoardRevision => ({ rev: body.rev, document: validateDocument(body.document) });

export async function openSharedBoard() {
  let initial: BoardRevision, fresh = false;
  try {
    const response = await fetch("/board", { headers: { Accept: "application/json" } });
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return null;
    const body = await response.json();
    initial = parse(body); fresh = body.fresh === true;
  } catch { return null; }

  async function uploadImage(file: Blob) {
    const response = await fetch("/board/assets", { method: "PUT", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file });
    if (!response.ok) throw new Error(await response.text() || "Could not store the image");
    return (await response.json() as { src: string }).src;
  }
  let flush = () => {};
  let presence: SharedPresence | null = null, sent = "", timer: ReturnType<typeof setTimeout> | undefined;
  const report = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const active = document.visibilityState === "visible" && document.hasFocus();
      const body = JSON.stringify({ tab, active, ...presence });
      if (body === sent) return;
      sent = body;
      void fetch("/board/presence", { method: "POST", headers: { "Content-Type": "application/json" }, body }).catch(() => { sent = ""; });
    }, 250);
  };
  return {
    initial,
    /** Whether the board on this computer is new: nothing saved there yet. */
    empty: fresh,
    uploadImage,
    /** Move pictures that live only in this browser (blob: and data: URLs) to the shared board's files. */
    async adoptImages(document: BoardDocument): Promise<BoardDocument> {
      const items = await Promise.all(document.items.map(async item => {
        const data = item.data as Record<string, unknown> | null, src = data && typeof data === "object" && typeof data.src === "string" ? data.src : "";
        if (!/^(blob|data):/.test(src)) return item;
        try { return { ...item, data: { ...data, src: await uploadImage(await (await fetch(src)).blob()) } } as typeof item; } catch { return item; }
      }));
      return validateDocument({ version: 1, items });
    },
    start(store: BoardStore, handlers: SharedHandlers) {
      const sync = createBoardSync(store, {
        async push(base, document) {
          const body = JSON.stringify({ base, document });
          const response = await fetch("/board", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: body.length < 60_000 });
          if (response.status === 409) throw new BoardConflict(parse((await response.json()).latest));
          if (!response.ok) throw new Error(`Board server answered ${response.status}`);
          return parse(await response.json());
        },
      }, initial, { onStatus: handlers.onStatus });
      flush = () => void sync.flush();
      const events = new EventSource(`/board/events?tab=${tab}`);
      events.addEventListener("board", event => sync.receive(parse(JSON.parse((event as MessageEvent).data))));
      events.addEventListener("activity", event => { const { agent, summary } = JSON.parse((event as MessageEvent).data); handlers.onActivity(agent, summary); });
      events.addEventListener("show", event => { const { ids, select } = JSON.parse((event as MessageEvent).data); handlers.onShow(ids, select); });
      events.addEventListener("open", () => { sent = ""; report(); handlers.onStatus(sync.status); });
      events.addEventListener("error", () => handlers.onStatus("disconnected"));
      addEventListener("focus", report); addEventListener("blur", report); document.addEventListener("visibilitychange", report);
      // A board seeded here (the first visit to a new shared board) goes up straight away.
      if (!sameBoardDocument(store.getSnapshot().document, initial.document)) void sync.flush();
      return () => {
        events.close(); sync.dispose(); clearTimeout(timer);
        removeEventListener("focus", report); removeEventListener("blur", report); document.removeEventListener("visibilitychange", report);
      };
    },
    /** What this tab shows, so agents know what the person is looking at. Throttled; unchanged reports are skipped. */
    presence(next: SharedPresence) { presence = next; report(); },
    flush: () => flush(),
  };
}
export type SharedBoard = NonNullable<Awaited<ReturnType<typeof openSharedBoard>>>;
