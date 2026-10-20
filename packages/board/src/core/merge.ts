import type { BoardDocument, BoardItem } from "./types.js";

/** Key order never matters; `undefined` fields are absent, as in JSON. */
function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).filter(key => record[key] !== undefined).sort().map(key => `${JSON.stringify(key)}:${canonical(record[key])}`).join(",")}}`;
}
export const sameBoardItem = (a: BoardItem | undefined, b: BoardItem | undefined) => a === b || !!a && !!b && canonical(a) === canonical(b);
export const sameBoardDocument = (a: BoardDocument, b: BoardDocument) =>
  a === b || a.items.length === b.items.length && a.items.every((item, index) => sameBoardItem(item, b.items[index]));

/**
 * Three-way, item-level merge for a board edited in two places (a tab and an agent, two tabs). Items `mine`
 * changed, added or deleted since `base` take mine; every other item follows `theirs`. Paint order follows
 * whichever side reordered. The result is repaired so it always validates: members of a vanished folder
 * return to the board, and stacks split across folders or left with one card dissolve.
 */
export function mergeDocuments(base: BoardDocument, mine: BoardDocument, theirs: BoardDocument): BoardDocument {
  const index = (document: BoardDocument) => new Map(document.items.map(item => [item.id, item]));
  const before = index(base), ours = index(mine), other = index(theirs);
  const order = (document: BoardDocument) => document.items.map(item => item.id).join("\0");
  const [first, second] = order(theirs) === order(base) ? [mine, theirs] : [theirs, mine];
  const ids = [...first.items.map(item => item.id)];
  const seen = new Set(ids);
  for (const item of second.items) if (!seen.has(item.id)) ids.push(item.id);
  const items = ids.map(id => sameBoardItem(before.get(id), ours.get(id)) ? other.get(id) : ours.get(id))
    .filter((item): item is BoardItem => !!item).map(item => ({ ...item }));
  return { version: 1, items: repairBoardMembership(items) };
}

/** Make folder and stack membership valid in place: orphans leave vanished folders, split or lone stacks dissolve. */
export function repairBoardMembership(items: BoardItem[]): BoardItem[] {
  const folders = new Set(items.filter(item => item.kind === "folder").map(item => item.id));
  for (const item of items) if (item.folderId !== undefined && (item.kind === "folder" || !folders.has(item.folderId))) delete item.folderId;
  const stacks = new Map<string, BoardItem[]>();
  for (const item of items) if (item.stackId) stacks.set(item.stackId, [...(stacks.get(item.stackId) ?? []), item]);
  for (const members of stacks.values()) {
    const counts = new Map<string | undefined, number>();
    for (const member of members) counts.set(member.folderId, (counts.get(member.folderId) ?? 0) + 1);
    const home = [...counts].sort((a, b) => b[1] - a[1])[0][0];
    const kept = members.filter(member => member.folderId === home);
    for (const member of members) if (member.folderId !== home || kept.length < 2) delete member.stackId;
  }
  return items;
}
