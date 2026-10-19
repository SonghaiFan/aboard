import { freezeDocument, validateDocument } from "./document.js";
import type { BoardDocument, JsonValue } from "./types.js";
export interface ItemDataSchema { validateData?: (data: JsonValue) => boolean }
export type ItemDataSchemas = Readonly<Record<string, ItemDataSchema>>;
export interface BoardStoreOptions {
  historyLimit?: number;
  /** The same registry may include React components; core only reads validators. */
  itemTypes?: ItemDataSchemas;
  /** Unregistered JSON is preserved by default for forward-compatible documents. */
  unknownTypes?: "preserve" | "reject";
}
export class BoardValidationError extends Error {
  readonly name = "BoardValidationError";
  constructor(readonly itemId: string, readonly itemType: string, readonly reason: "unknown-type" | "invalid-data") {
    super(`${reason === "unknown-type" ? "Unknown item type" : "Invalid item data"}: ${itemType} (${itemId})`);
  }
}
/** Capture a stable schema without retaining mutable registry entries. */
export function createDocumentValidator(options: BoardStoreOptions) {
  const schemas = new Map(Object.entries(options.itemTypes ?? {}).map(([type, schema]) => {
    if (schema.validateData !== undefined && typeof schema.validateData !== "function") throw new Error(`Invalid data validator: ${type}`);
    return [type, schema.validateData] as const;
  }));
  const unknown = options.unknownTypes ?? "preserve";
  if (unknown !== "preserve" && unknown !== "reject") throw new Error("Invalid unknown-type policy");
  const check = (items: readonly BoardDocument["items"][number][]) => {
    for (const item of items) {
      if (!schemas.has(item.type)) {
        if (unknown === "reject" && item.kind !== "folder") throw new BoardValidationError(item.id, item.type, "unknown-type");
        continue;
      }
      const validate = schemas.get(item.type); if (!validate) continue;
      let valid = false;
      try { valid = validate(item.data) === true; } catch { /* Report identity, never user data. */ }
      if (!valid) throw new BoardValidationError(item.id, item.type, "invalid-data");
    }
  };
  /**
   * Validators see detached frozen JSON, and cannot transform the stored data. With `previous`, items
   * equal to their previous version keep its frozen object (structural sharing: React can skip them and
   * undo snapshots share them); only changed items are deep-validated, detached and frozen.
   */
  return (value: unknown, previous?: BoardDocument): BoardDocument => {
    if (!previous) { const document = freezeDocument(validateDocument(value)); check(document.items); return document; }
    const draft = value as BoardDocument, before = new Map(previous.items.map(item => [item.id, item]));
    const reused = new Set<object>(), changed: BoardDocument["items"][number][] = [];
    const items = Array.isArray(draft?.items) ? draft.items.map(item => {
      const old = item && before.get(item.id);
      if (old && sameItem(old, item)) { reused.add(old); return old; }
      changed.push(item); return item;
    }) : draft?.items;
    validateDocument({ ...draft, items }, { trusted: reused, clone: false });
    // Detach changed items from the draft; keep the previous frozen data when it did not change (a move).
    const detached = new Map(changed.map(item => {
      const old = before.get(item.id), data = old && (old.data === item.data || JSON.stringify(old.data) === JSON.stringify(item.data)) ? old.data : structuredClone(item.data);
      return [item, Object.freeze({ ...structuredClone({ ...item, data: null }), data: deepFreeze(data) }) as typeof item];
    }));
    const document = Object.freeze({ version: 1 as const, items: Object.freeze(items.map(item => detached.get(item) ?? item)) as BoardDocument["items"] });
    check([...detached.values()]);
    return document;
  };
}
const deepFreeze = <T,>(value: T): T => { if (value && typeof value === "object" && !Object.isFrozen(value)) { Object.values(value).forEach(deepFreeze); Object.freeze(value); } return value; };
/** Same JSON content; `data` compares by reference first. Key order is irrelevant. */
function sameItem(a: object, b: object) {
  const keys = Object.keys(a).filter(key => (a as Record<string, unknown>)[key] !== undefined), other = Object.keys(b).filter(key => (b as Record<string, unknown>)[key] !== undefined);
  if (keys.length !== other.length) return false;
  for (const key of keys) {
    const x = (a as Record<string, unknown>)[key], y = (b as Record<string, unknown>)[key];
    if (x === y) continue;
    if (key !== "data" || typeof x !== "object" || typeof y !== "object" || JSON.stringify(x) !== JSON.stringify(y)) return false;
  }
  return true;
}
