import { sameBoardItem, type BoardDocument, type BoardItem } from "@franklin-board/react/core";
import type { BoardChanges } from "@franklin-board/react/agent";

/**
 * The board's memory of change, saved in board.json beside the items: the revision that last touched each
 * item, short notes on what was removed, and the revision each reader last looked at. It is what lets any
 * agent, with no memory of its own, ask "what changed since I last looked?".
 */
export interface Ledger { changed: Record<string, number>; removed: { rev: number; gist: string }[]; seen: Record<string, number> }
export const emptyLedger = (): Ledger => ({ changed: {}, removed: [], seen: {} });
const count = (value: unknown) => Number.isInteger(value) && (value as number) >= 0;
export function parseLedger(raw: unknown): Ledger {
  const ledger = emptyLedger(), value = raw as Partial<Ledger> | null;
  if (!value || typeof value !== "object") return ledger;
  for (const [id, rev] of Object.entries(value.changed ?? {})) if (count(rev)) ledger.changed[id] = rev;
  for (const [name, rev] of Object.entries(value.seen ?? {})) if (count(rev)) ledger.seen[name] = rev;
  if (Array.isArray(value.removed)) ledger.removed = value.removed.filter(entry => count(entry?.rev) && typeof entry.gist === "string").slice(-200);
  return ledger;
}
/** Note what revision `rev` did, comparing the board before and after it. Returns the ids it added or changed. */
export function record(ledger: Ledger, before: BoardDocument, after: BoardDocument, rev: number, gist: (item: BoardItem) => string) {
  const previous = new Map(before.items.map(item => [item.id, item])), present = new Set(after.items.map(item => item.id)), touched: string[] = [];
  for (const item of after.items) if (!sameBoardItem(previous.get(item.id), item)) { ledger.changed[item.id] = rev; touched.push(item.id); }
  for (const item of before.items) if (!present.has(item.id)) { delete ledger.changed[item.id]; ledger.removed.push({ rev, gist: gist(item) }); }
  ledger.removed = ledger.removed.slice(-200);
  return touched;
}
/** A ledger as the agent engine sees it. `subscribe` (a running host) lets waiting agents wake on the next change. */
export function ledgerChanges(ledger: Ledger, rev: () => number, options: { subscribe?: (listener: (changed: string[]) => void) => () => void; onSeen?: () => void } = {}): BoardChanges {
  const since = (from: number) => ({
    changed: Object.entries(ledger.changed).filter(([, at]) => at > from).map(([id]) => id),
    removed: ledger.removed.filter(entry => entry.rev > from).map(entry => entry.gist),
  });
  return {
    cursor: reader => ({ rev: rev(), seen: Object.hasOwn(ledger.seen, reader) ? ledger.seen[reader] : null }),
    since,
    seen(reader, at) {
      if (ledger.seen[reader] === at) return;
      ledger.seen[reader] = at;
      const names = Object.keys(ledger.seen);
      if (names.length > 200) delete ledger.seen[names[0]];
      options.onSeen?.();
    },
    wait(from, seconds, test) {
      if (rev() > from && test(since(from).changed)) return Promise.resolve(true);
      const subscribe = options.subscribe;
      if (!subscribe || seconds <= 0) return Promise.resolve(false);
      return new Promise(done => {
        const finish = (woke: boolean) => { off(); clearTimeout(timer); done(woke); };
        const off = subscribe(changed => { if (test(changed)) finish(true); });
        const timer = setTimeout(() => finish(false), seconds * 1000);
      });
    },
  };
}
