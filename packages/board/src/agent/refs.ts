/**
 * Short handles for agents. Item ids are UUIDs: costly to read and easy to garble. Each id is hashed to a
 * code, and an item's handle is the shortest prefix of its code (at least four characters) no other item
 * shares. Handles are stable across reloads and deletions; a full id is always accepted too.
 */
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789", MIN = 4;
function code(id: string) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let index = 0; index < id.length; index++) {
    const char = id.charCodeAt(index);
    h1 = Math.imul(h1 ^ char, 2654435761); h2 = Math.imul(h2 ^ char, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  // Least significant digits first: every position is evenly spread, so short prefixes rarely collide.
  let value = 4294967296 * (2097151 & h2) + (h1 >>> 0), out = "";
  for (let index = 0; index < 10; index++) { out += ALPHABET[value % ALPHABET.length]; value = Math.floor(value / ALPHABET.length); }
  return out;
}
export interface Refs {
  ref(id: string): string;
  /** A full id or a handle; otherwise why it failed, with the ids a too-short handle matches. */
  resolve(input: string): { id: string } | { error: "missing" | "ambiguous"; matches: string[] };
}
export function createRefs(ids: Iterable<string>): Refs {
  const codes = new Map([...new Set(ids)].map(id => [id, code(id)]));
  const sorted = [...codes].sort((a, b) => a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0), short = new Map<string, string>();
  const common = (a: string, b?: string) => { let length = 0; while (b && length < a.length && a[length] === b[length]) length++; return length; };
  sorted.forEach(([id, value], index) => short.set(id, value.slice(0, Math.max(MIN, common(value, sorted[index - 1]?.[1]) + 1, common(value, sorted[index + 1]?.[1]) + 1))));
  return {
    ref: id => short.get(id) ?? code(id).slice(0, MIN),
    resolve(input) {
      if (codes.has(input)) return { id: input };
      const prefix = input.trim().toLowerCase();
      const matches = prefix.length >= MIN ? [...codes].filter(([, value]) => value.startsWith(prefix)).map(([id]) => id) : [];
      return matches.length === 1 ? { id: matches[0] } : { error: matches.length ? "ambiguous" : "missing", matches };
    },
  };
}
