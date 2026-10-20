import { boundsOf, folderFanLayout, isFolder, layoutBoard, poseBounds, stackScatterLayout, type Bounds } from "../core/containers.js";
import { rectIntersects } from "../core/geometry.js";
import type { BoardStore } from "../core/store.js";
import type { BoardDocument, BoardItem, JsonValue, Point } from "../core/types.js";
import { createRefs, type Refs } from "./refs.js";
import { findSpace, flow, type Size } from "./space.js";
import { agentTools } from "./tools.js";
import type { AgentContent, AgentField, AgentFields, AgentKind, AgentKinds, AgentResult, AgentUser, BoardAgentMedia, BoardChanges } from "./types.js";

export interface BoardAgentOptions {
  store: BoardStore;
  kinds: AgentKinds;
  /** The person looking at the board right now, or null when nobody has it open. */
  user?: () => AgentUser | null;
  /** Glide the person's view to these items (all items when empty). */
  show?: (ids: string[], select: boolean) => void;
  media?: BoardAgentMedia;
  /** The host's memory of change, for glance and wait_for_changes. */
  changes?: BoardChanges;
  /** More for the read_board and glance headers, such as which board this is among several. */
  context?: () => Record<string, JsonValue>;
  /** Where an item lives outside the board (a file path), shown to agents as `file`. */
  locate?: (id: string) => string | undefined;
  now?: () => Date;
}
export interface AgentCallContext { /** Who is calling, for undo labels and activity, e.g. "Claude Code". */ agent?: string }

class AgentError extends Error {}
const fail = (message: string): never => { throw new AgentError(message); };
type Args = Record<string, unknown>;
const object = (value: unknown, what: string): Args => value && typeof value === "object" && !Array.isArray(value) ? value as Args : fail(`${what} must be an object.`);
const string = (value: unknown, what: string, max = 100_000): string | undefined => {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") return fail(`${what} must be a string.`);
  return value.length > max ? fail(`${what} is too long (at most ${max} characters).`) : value;
};
const number = (value: unknown, what: string) => value === undefined || value === null ? undefined : typeof value === "number" && Number.isFinite(value) ? value : fail(`${what} must be a number.`);
const list = (value: unknown, what: string, max: number): unknown[] =>
  !Array.isArray(value) || !value.length ? fail(`${what} must be a non-empty array.`) : value.length > max ? fail(`At most ${max} ${what} per call.`) : value;
const idList = (value: unknown, what = "ids") => list(value, what, 500).map(entry => typeof entry === "string" ? entry : fail(`${what} must be item ids (strings) from read_board.`));
const choice = <T extends string>(value: unknown, options: readonly T[], what: string, fallback?: T): T =>
  value === undefined || value === null ? fallback ?? fail(`${what} is required: ${options.join(", ")}.`) : options.includes(value as T) ? value as T : fail(`${what} must be one of: ${options.join(", ")}.`);
const text = (value: string): AgentResult => ({ content: [{ type: "text", text: value }] });
/** Compact JSON: header fields first, then one item per line. */
const render = (head: Record<string, unknown>, key?: string, rows?: unknown[]) => {
  const lines = Object.entries(head).filter(([, value]) => value !== undefined).map(([name, value]) => `${JSON.stringify(name)}:${JSON.stringify(value)}`);
  if (key && rows) lines.push(`${JSON.stringify(key)}:[${rows.length ? `\n${rows.map(row => JSON.stringify(row)).join(",\n")}\n` : ""}]`);
  return `{${lines.join(",\n")}}`;
};
/** "a note", "3 notes and an image". */
const count = (names: string[]) => {
  const tally = new Map<string, number>();
  for (const name of names) tally.set(name, (tally.get(name) ?? 0) + 1);
  const parts = [...tally].map(([name, total]) => total === 1 ? `${/^[aeiou]/i.test(name) ? "an" : "a"} ${name}` : `${total} ${name}s`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0] ?? "nothing";
};
const pad = (value: number) => String(value).padStart(2, "0");
const clock = (date: Date) => `${date.toLocaleDateString("en-US", { weekday: "long" })} ${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
const FIELDS: readonly AgentField[] = ["text", "title", "color", "caption", "url", "date"];

/**
 * A board operated by agents through a handful of tools. Agents get short ids, content as text, the
 * person's view and selection, and placement that finds free space; every call that changes the board
 * is one validated transaction, so it lands atomically and is one undo step.
 */
export function createBoardAgent(options: BoardAgentOptions) {
  const { store, kinds } = options;
  const tools = agentTools(kinds);
  const kindByType = new Map(Object.entries(kinds).map(([name, kind]) => [kind.type, name]));
  const folderKind = Object.entries(kinds).find(([, kind]) => kind.folder);
  const refsCache = new WeakMap<BoardDocument, Refs>();
  const refsOf = (document: BoardDocument) => {
    let refs = refsCache.get(document);
    if (!refs) refsCache.set(document, refs = createRefs([...document.items.map(item => item.id), ...document.items.flatMap(item => item.stackId ? [item.stackId] : [])]));
    return refs;
  };

  /** The board as it is right now, with the helpers every tool shares. */
  const look = () => {
    const document = store.getSnapshot().document, refs = refsOf(document), user = options.user?.() ?? null;
    const byId = new Map(document.items.map(item => [item.id, item]));
    const openFolder = user?.folder && byId.get(user.folder)?.kind === "folder" ? user.folder : null;
    const poses = layoutBoard(document, openFolder, null);
    const visible = (item: BoardItem) => !item.folderId || item.folderId === openFolder;
    const bounds = (item: BoardItem) => poseBounds(poses.get(item.id)!, item.width, item.height);
    const resolve = (input: unknown, what = "id"): string => {
      if (typeof input !== "string" || !input) return fail(`${what} must be an item id from read_board.`);
      const found = refs.resolve(input);
      if ("id" in found) return found.id;
      // A host that keeps items as files also knows them by path.
      const file = options.locate && document.items.find(item => options.locate!(item.id) === (input as string).replace(/^\.\//, "").replace(/\/$/, ""));
      if (file) return file.id;
      return fail(found.error === "ambiguous" ? `"${input}" matches several items (${found.matches.map(refs.ref).join(", ")}); use the longer id.`
        : `Nothing on the board has the id "${input}". It may have been deleted; call read_board for current ids.`);
    };
    const item = (input: unknown, what?: string) => byId.get(resolve(input, what)) ?? fail(`"${input}" is a stack; name one of its cards instead.`);
    const name = (item: BoardItem) => kindByType.get(item.type) ?? (isFolder(item) ? "folder" : item.type);
    const kindOf = (item: BoardItem): AgentKind | undefined => kinds[kindByType.get(item.type) ?? ""];
    const label = (item: BoardItem) => {
      const fields = kindOf(item)?.describe(item.data), words = fields?.title || fields?.text;
      return typeof words === "string" && words.trim() ? `"${words.trim().split("\n")[0].slice(0, 40)}"` : `${name(item)} ${refs.ref(item.id)}`;
    };
    const obstacles = (exclude: ReadonlySet<string> = new Set()) => document.items.filter(item => visible(item) && !exclude.has(item.id)).map(bounds);
    const pileBounds = (item: BoardItem) => item.stackId ? boundsOf(document.items.filter(other => other.stackId === item.stackId).map(bounds))! : bounds(item);
    return { document, refs, user, byId, openFolder, poses, visible, bounds, resolve, item, name, kindOf, label, obstacles, pileBounds };
  };
  type Look = ReturnType<typeof look>;

  const colorName = (kind: AgentKind, value: string) => Object.entries(kind.colors ?? {}).find(([, stored]) => stored.toLowerCase() === value.toLowerCase())?.[0];
  /** outline: content trimmed for read_board; full: everything; place: just where it is. */
  const describe = (look: Look, item: BoardItem, mode: "outline" | "full" | "place") => {
    const entry: Record<string, JsonValue> = { id: look.refs.ref(item.id), kind: look.name(item) };
    const kind = look.kindOf(item);
    if (kind && mode !== "place") for (const [key, value] of Object.entries(kind.describe(item.data))) {
      if (value === "" || value === null || value === undefined) continue;
      if (key === "color" && typeof value === "string") { entry.color = colorName(kind, value) ?? value; continue; }
      const long = mode === "outline" && typeof value === "string" && value.length > 240;
      entry[key] = long ? `${(value as string).slice(0, 240)}…` : value;
      if (long) entry.trimmed = true;
    }
    if (isFolder(item)) entry.items = look.document.items.filter(child => child.folderId === item.id).length;
    if (item.folderId) entry.in = look.refs.ref(item.folderId);
    if (item.stackId) entry.stack = look.refs.ref(item.stackId);
    const file = options.locate?.(item.id);
    if (file) entry.file = file;
    if (look.visible(item)) {
      const pose = look.poses.get(item.id)!;
      Object.assign(entry, { x: Math.round(pose.x), y: Math.round(pose.y), w: Math.round(item.width), h: Math.round(item.height) });
    }
    return entry;
  };
  /** Rows top to bottom, left to right within a row; a folder's contents follow the folder. */
  const readingOrder = (look: Look, items: readonly BoardItem[]) => {
    const anchor = (item: BoardItem) => look.poses.get(item.folderId && look.byId.has(item.folderId) ? item.folderId : item.id)!;
    const rows: BoardItem[][] = [];
    for (const item of [...items].sort((a, b) => anchor(a).y - anchor(b).y || anchor(a).x - anchor(b).x)) {
      const row = rows.at(-1);
      if (row && anchor(item).y - anchor(row[0]).y < 80) row.push(item); else rows.push([item]);
    }
    return rows.flatMap(row => row.sort((a, b) => anchor(a).x - anchor(b).x || (a.folderId ? 1 : 0) - (b.folderId ? 1 : 0)));
  };

  /** The person at the board, in short ids; or a sentence saying nobody is there. */
  const person = (look: Look) => {
    const user = look.user;
    if (!user) return "Nobody has the board open right now.";
    const ref = (id: string | null) => id && look.byId.has(id) ? options.locate?.(id) ?? look.refs.ref(id) : undefined;
    const round = (view: Bounds) => ({ x: Math.round(view.x), y: Math.round(view.y), width: Math.round(view.width), height: Math.round(view.height) });
    return Object.fromEntries(Object.entries({ view: user.view ? round(user.view) : undefined, selection: user.selection.map(ref).filter(Boolean),
      open: ref(user.open), folder: ref(user.folder), editing: user.editing.map(ref).filter(Boolean) }).filter(([, value]) => value !== undefined && !(Array.isArray(value) && !value.length)));
  };
  /** Whether an item's content says this name, the way a person scans a board for their own. */
  const mentions = (look: Look, item: BoardItem, name: string) =>
    name.trim().length > 1 && JSON.stringify(look.kindOf(item)?.describe(item.data) ?? {}).toLowerCase().includes(name.trim().toLowerCase());
  const reader = (context: AgentCallContext) => context.agent?.trim() || "Agent";
  const revision = (value: unknown) => value === undefined || value === null || value === "" ? undefined : typeof value === "string" ? value.trim() : fail("since must be a revision (the rev from glance).");
  /** What changed after `since` (null: everything), for `name`; it then counts as seen. */
  const catchUp = async (changes: BoardChanges, name: string, since: string | null, waited?: string) => {
    const { rev } = await changes.cursor(name), { changed, removed, elsewhere } = since === null ? { changed: [] as string[], removed: [] as string[], elsewhere: undefined } : await changes.since(since, name);
    const look_ = look(), fresh = since === null ? look_.document.items : look_.document.items.filter(item => changed.includes(item.id));
    const ordered = readingOrder(look_, fresh), shown = ordered.slice(0, 200);
    const yours = name === "Agent" ? [] : readingOrder(look_, look_.document.items.filter(item => mentions(look_, item, name)));
    await changes.seen(name, rev);
    return text(render({
      now: clock(options.now?.() ?? new Date()),
      ...options.context?.(), rev, since, waited,
      note: since === null ? "Your first look: everything on the board is listed." : !fresh.length && !removed.length ? "Nothing has changed since you last looked." : undefined,
      user: person(look_),
      removed: removed.length ? removed : undefined,
      elsewhere: elsewhere && Object.keys(elsewhere).length ? elsewhere : undefined,
      mentioning_you: yours.length ? yours.map(item => options.locate?.(item.id) ?? look_.refs.ref(item.id)) : undefined,
      unchanged: since !== null ? `${look_.document.items.length - fresh.length} items are as you last saw them; read_board shows everything.` : undefined,
      more: ordered.length > shown.length ? `${ordered.length - shown.length} more changed items are not listed; read_board shows everything.` : undefined,
    }, "changed", shown.map(item => describe(look_, item, "outline"))));
  };

  const fieldsOf = (raw: Args, kind: AgentKind, name: string): AgentFields => {
    const fields: AgentFields = {};
    for (const field of FIELDS) {
      if (raw[field] === undefined || raw[field] === null) continue;
      if (!kind.fields.includes(field)) fail(`A ${name} has no ${field}; ${name}s take ${kind.fields.join(", ") || "nothing"}.`);
      const value = string(raw[field], field, field === "text" ? 100_000 : field === "url" ? 20_000_000 : 1000)!;
      if (field === "color") { fields.color = kind.colors?.[value.trim().toLowerCase()] ?? fail(`${name}s come in ${Object.keys(kind.colors ?? {}).join(", ")}.`); continue; }
      if (field === "date" && value && !(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(value) && Number.isFinite(Date.parse(value)))) fail("date must look like 2026-10-21 or 2026-10-21T15:30.");
      fields[field] = field === "title" ? value.replace(/\s*\n\s*/g, " ").trim() : value;
    }
    return fields;
  };
  type Spec = { name: string; kind: AgentKind; fields: AgentFields; children: Spec[]; made?: ReturnType<AgentKind["create"]> };
  const parseSpec = (raw: unknown, what: string, nested: boolean, into: boolean): Spec => {
    const entry = object(raw, what), name = string(entry.kind, `${what}.kind`) ?? fail(`${what} needs a kind: ${Object.keys(kinds).join(", ")}.`);
    const kind = Object.hasOwn(kinds, name) ? kinds[name] : fail(`Unknown kind "${name}". Kinds: ${Object.keys(kinds).join(", ")}.`);
    if (kind.folder && (nested || into)) fail("Folders can't go inside folders.");
    const children = entry.items === undefined || entry.items === null ? [] : kind.folder
      ? list(entry.items, `${what}.items`, 100).map((child, index) => parseSpec(child, `${what}.items[${index}]`, true, into)) : fail(`Only folders take items; ${what} is a ${name}.`);
    return { name, kind, fields: fieldsOf(entry, kind, name), children };
  };

  /** Where a block of `size` goes: exactly at place.x/y, beside place.near, or in free space in view. */
  const placement = (look: Look, raw: unknown, size: Size, exclude: ReadonlySet<string> = new Set()): Point => {
    const obstacles = look.obstacles(exclude);
    if (raw !== undefined && raw !== null) {
      const place = object(raw, "place"), x = number(place.x, "place.x"), y = number(place.y, "place.y");
      if (x !== undefined || y !== undefined) return x === undefined || y === undefined ? fail("place needs both x and y.") : { x, y };
      if (place.near === undefined) fail("place needs near (an item id), or x and y.");
      let anchor = look.item(place.near, "place.near");
      if (!look.visible(anchor)) anchor = look.byId.get(anchor.folderId!)!;
      return findSpace(size, obstacles, { near: look.pileBounds(anchor), side: choice(place.side, ["right", "below", "left", "above"] as const, "place.side", "right") });
    }
    const view = look.user?.view ?? null, content = boundsOf(obstacles);
    // Nobody looking: start a new spot to the right of everything, top-aligned.
    const center = view ? { x: view.x + view.width / 2, y: view.y + view.height / 2 }
      : content ? { x: content.x + content.width + 48 + size.width / 2, y: content.y + size.height / 2 } : { x: 0, y: 0 };
    return findSpace(size, obstacles, { center, within: view });
  };
  const newId = (kind: AgentKind) => `${kind.folder ? "folder-" : ""}${globalThis.crypto.randomUUID()}`;
  const build = (spec: Spec, at: Point, folderId?: string): BoardItem => {
    const made = spec.made ??= spec.kind.create(spec.fields);
    return { id: newId(spec.kind), type: spec.kind.type, ...(spec.kind.folder ? { kind: "folder" as const } : {}), x: Math.round(at.x), y: Math.round(at.y),
      width: made.width, height: made.height, ...(folderId ? { folderId } : {}), data: made.data };
  };
  const by = (context: AgentCallContext, summary: string) => `${context.agent || "Agent"}: ${summary}`;

  const handlers: Record<string, (args: Args, context: AgentCallContext) => Promise<AgentResult>> = {
    async read_board(args) {
      const look_ = look(), scope = choice(args.scope, ["all", "view", "selection"] as const, "scope", "all"), user = look_.user;
      let items: readonly BoardItem[] = look_.document.items;
      if (args.folder !== undefined && args.folder !== null) {
        const folder = look_.item(args.folder, "folder");
        if (!isFolder(folder)) fail(`${look_.label(folder)} is not a folder.`);
        items = items.filter(item => item.folderId === folder.id);
      }
      if (scope === "selection") { const selected = new Set(user?.selection ?? []); items = items.filter(item => selected.has(item.id)); }
      if (scope === "view" && user?.view) { const view = user.view; items = items.filter(item => look_.visible(item) && rectIntersects(look_.bounds(item), view)); }
      const query = string(args.query, "query", 200)?.trim().toLowerCase();
      if (query) items = items.filter(item => JSON.stringify(look_.kindOf(item)?.describe(item.data) ?? {}).toLowerCase().includes(query));
      const ordered = readingOrder(look_, items), shown = ordered.slice(0, 200);
      const tally: Record<string, number> = { items: look_.document.items.length };
      for (const item of look_.document.items) tally[`${look_.name(item)}s`] = (tally[`${look_.name(item)}s`] ?? 0) + 1;
      const stacks = new Set(look_.document.items.flatMap(item => item.stackId ? [item.stackId] : [])).size;
      if (stacks) tally.stacks = stacks;
      return text(render({
        now: clock(options.now?.() ?? new Date()),
        ...options.context?.(),
        contents: tally,
        user: person(look_),
        more: ordered.length > shown.length ? `${ordered.length - shown.length} more items are not listed; narrow with scope, folder or query.` : undefined,
      }, "items", shown.map(item => describe(look_, item, "outline"))));
    },
    async read_items(args) {
      const look_ = look(), targets = idList(args.ids).map(id => look_.item(id));
      const content: AgentContent[] = [{ type: "text", text: render({}, "items", targets.map(item => describe(look_, item, "full"))) }];
      if (args.images === true) for (const item of targets.filter(item => look_.kindOf(item)?.image?.(item.data)).slice(0, 6)) {
        const ref = look_.refs.ref(item.id);
        try {
          if (!options.media) fail("pictures can't be read here");
          content.push({ type: "text", text: `Picture of ${ref}:` }, { type: "image", ...await options.media!.readImage(look_.kindOf(item)!.image!(item.data)!) });
        } catch (error) { content.push({ type: "text", text: `Couldn't load the picture of ${ref}: ${error instanceof Error ? error.message : error}` }); }
      }
      return { content };
    },
    async add_items(args, context) {
      const into = args.into !== undefined && args.into !== null;
      const specs = list(args.items, "items", 100).map((raw, index) => parseSpec(raw, `items[${index}]`, false, into));
      const layout = choice(args.layout, ["grid", "row", "column"] as const, "layout", "grid");
      // Pictures are fetched before anything changes, so a bad URL leaves the board untouched.
      await Promise.all(specs.flatMap(spec => [spec, ...spec.children]).map(async spec => {
        if (!spec.kind.prepare) return;
        const media = options.media ?? fail("Pictures can't be added here.");
        try { spec.fields = await spec.kind.prepare(spec.fields, media); }
        catch (error) { fail(`Couldn't add the ${spec.name}: ${error instanceof Error ? error.message : String(error)}. Nothing was changed.`); }
      }));
      const look_ = look(), created: BoardItem[] = [];
      const fill = (folderId: string, children: Spec[]) => {
        const block = flow(children.map(child => child.made ??= child.kind.create(child.fields)));
        children.forEach((child, index) => created.push(build(child, { x: 24 + block.offsets[index].x, y: 24 + block.offsets[index].y }, folderId)));
      };
      let folder: BoardItem | undefined;
      if (into) {
        folder = look_.item(args.into, "into");
        if (!isFolder(folder)) fail(`${look_.label(folder)} is not a folder.`);
        fill(folder.id, specs);
      } else {
        const block = flow(specs.map(spec => spec.made ??= spec.kind.create(spec.fields)), layout);
        const origin = placement(look_, args.place, block);
        specs.forEach((spec, index) => {
          const top = build(spec, { x: origin.x + block.offsets[index].x, y: origin.y + block.offsets[index].y });
          created.push(top);
          if (spec.children.length) fill(top.id, spec.children);
        });
      }
      store.insert(created);
      const after = look(), summary = `added ${count(specs.map(spec => spec.name))}${folder ? ` to ${look_.label(folder)}` : ""}`;
      return { ...text(render({}, "added", created.map(item => describe(after, after.byId.get(item.id)!, "place")))), summary };
    },
    async update_items(args, context) {
      const look_ = look(), editing = new Set(look_.user?.editing ?? []);
      const plans = list(args.updates, "updates", 200).map((raw, index) => {
        const entry = object(raw, `updates[${index}]`), target = look_.item(entry.id, `updates[${index}].id`), name = look_.name(target);
        const kind = look_.kindOf(target) ?? fail(`${look_.label(target)} is a ${target.type}, which agents can't edit.`);
        if (editing.has(target.id)) fail(`Someone is typing in ${look_.label(target)} right now. Leave it for a moment, or change something else.`);
        const fields = fieldsOf(entry, kind, name), append = string(entry.append, "append");
        if (append !== undefined) {
          if (fields.text !== undefined) fail("Give text or append, not both.");
          if (!kind.fields.includes("text")) fail(`A ${name} has no text to append to.`);
          const current = String(kind.describe(target.data).text ?? "");
          fields.text = current.trim() ? `${current.replace(/\s+$/, "")}${kind.markdown ? "\n\n" : "\n"}${append}` : append;
        }
        const width = number(entry.width, "width"), height = number(entry.height, "height");
        if (width !== undefined || height !== undefined) {
          if (isFolder(target) || kind.resizable === false) fail(`${name}s keep a fixed size.`);
          if (width !== undefined && (width < 90 || width > 4000) || height !== undefined && (height < 70 || height > 4000)) fail("Sizes run from 90×70 to 4000×4000.");
        }
        if (!Object.keys(fields).length && width === undefined && height === undefined) fail(`updates[${index}] changes nothing; give ${kind.fields.join(", ")}, append, width or height.`);
        return { id: target.id, name, data: Object.keys(fields).length ? kind.update(target.data, fields) : target.data, width, height };
      });
      const summary = `updated ${count(plans.map(plan => plan.name))}`;
      store.transaction(by(context, summary), draft => {
        for (const plan of plans) {
          const item = draft.items.find(item => item.id === plan.id)!;
          item.data = plan.data;
          if (plan.width !== undefined) item.width = Math.round(plan.width);
          if (plan.height !== undefined) item.height = Math.round(plan.height);
        }
      });
      return { ...text(render({ updated: plans.map(plan => look_.refs.ref(plan.id)) })), summary };
    },
    async arrange_items(args) {
      const look_ = look(), targets = idList(args.ids).map(id => look_.item(id));
      for (const target of targets) if (target.folderId) fail(`${look_.label(target)} is inside a folder; organize_items with action "unfile" takes it out first.`);
      const units: BoardItem[][] = [], seen = new Set<string>();
      for (const target of targets) {
        const key = target.stackId ?? target.id;
        if (seen.has(key)) continue;
        seen.add(key); units.push(target.stackId ? look_.document.items.filter(other => other.stackId === target.stackId) : [target]);
      }
      const boxes = units.map(unit => boundsOf(unit.map(look_.bounds))!), whole = boundsOf(boxes)!;
      const placed = args.place !== undefined && args.place !== null;
      const layout = choice(args.layout, ["keep", "grid", "row", "column"] as const, "layout", placed ? "keep" : "grid");
      if (layout === "keep" && !placed) fail("Give place to move them, or a layout (grid, row or column) to tidy them.");
      const exclude = new Set(units.flat().map(item => item.id));
      const block = layout === "keep" ? { offsets: boxes.map(box => ({ x: box.x - whole.x, y: box.y - whole.y })), width: whole.width, height: whole.height } : flow(boxes, layout);
      const origin = placed ? placement(look_, args.place, block, exclude)
        : findSpace(block, look_.obstacles(exclude), { center: { x: whole.x + whole.width / 2, y: whole.y + whole.height / 2 } });
      const positions: Record<string, Point> = {};
      units.forEach((unit, index) => {
        const dx = Math.round(origin.x + block.offsets[index].x - boxes[index].x), dy = Math.round(origin.y + block.offsets[index].y - boxes[index].y);
        for (const item of unit) positions[item.id] = { x: item.x + dx, y: item.y + dy };
      });
      store.moveMany(positions);
      const after = look();
      return { ...text(render({}, "moved", units.map(unit => describe(after, after.byId.get(unit.at(-1)!.id)!, "place")))), summary: `arranged ${count(units.map(unit => look_.name(unit[0])))}` };
    },
    async organize_items(args, context) {
      const look_ = look(), action = choice(args.action, ["folder", "file", "unfile", "stack", "unstack"] as const, "action");
      if (action === "unstack") {
        const stacks = new Set(idList(args.ids).map(input => {
          const id = look_.resolve(input), item = look_.byId.get(id);
          return item ? item.stackId ?? fail(`${look_.label(item)} isn't in a stack.`) : id;
        }));
        const summary = `unstacked ${stacks.size === 1 ? "a stack" : `${stacks.size} stacks`}`;
        store.transaction(by(context, summary), draft => {
          for (const stackId of stacks) {
            const members = draft.items.filter(item => item.stackId === stackId), spread = stackScatterLayout(members);
            for (const member of members) { const point = spread.get(member.id)!; member.x = Math.round(point.x); member.y = Math.round(point.y); delete member.stackId; }
          }
        });
        return { ...text(`Spread out ${summary.slice("unstacked ".length)}.`), summary };
      }
      const targets = idList(args.ids).map(id => look_.item(id)), ids = targets.map(item => item.id), names = count(targets.map(look_.name));
      for (const target of targets) if (isFolder(target)) fail(`${look_.label(target)} is a folder; folders can't be ${action === "stack" ? "stacked" : "put in folders"}.`);
      if (action === "folder") {
        const [name, kind] = folderKind ?? fail("This board has no folders.");
        for (const target of targets) if (target.folderId) fail(`${look_.label(target)} is already in a folder; use "file" to move it to another one.`);
        const made = kind.create(fieldsOf(args, kind, name)), box = boundsOf(targets.map(look_.bounds))!;
        const folder: BoardItem = { id: newId(kind), type: kind.type, kind: "folder", x: Math.round(box.x + box.width / 2 - made.width / 2), y: Math.round(box.y + box.height / 2 - made.height / 2), width: made.width, height: made.height, data: made.data };
        const members = new Set(ids), summary = `put ${names} in a new folder`;
        store.transaction(by(context, summary), draft => {
          for (const item of draft.items) if (members.has(item.id)) {
            const pose = look_.poses.get(item.id)!;
            if (item.stackId && draft.items.some(other => other.stackId === item.stackId && !members.has(other.id))) delete item.stackId;
            item.x = Math.round(pose.x - folder.x); item.y = Math.round(pose.y - folder.y); item.folderId = folder.id;
          }
          draft.items.push(folder);
        });
        return { ...text(render({ folder: refsOf(store.getSnapshot().document).ref(folder.id), items: ids.map(id => refsOf(store.getSnapshot().document).ref(id)) })), summary };
      }
      if (action === "file") {
        const folder = look_.item(args.folder ?? fail('file needs folder: the folder to put them in.'), "folder");
        if (!isFolder(folder)) fail(`${look_.label(folder)} is not a folder.`);
        const moving = ids.filter(id => look_.byId.get(id)!.folderId !== folder.id);
        if (!moving.length) fail(`They are already in ${look_.label(folder)}.`);
        store.file(moving, folder.id);
        return { ...text(`Filed ${names} in ${look_.label(folder)}.`), summary: `filed ${names} in ${look_.label(folder)}` };
      }
      if (action === "unfile") {
        for (const target of targets) if (!target.folderId) fail(`${look_.label(target)} isn't in a folder.`);
        const folder = look_.byId.get(targets[0].folderId!)!, block = flow(targets);
        const origin = findSpace(block, look_.obstacles(), { near: look_.bounds(folder), side: "right" });
        store.detach(ids, Object.fromEntries(targets.map((item, index) => [item.id, { x: Math.round(origin.x + block.offsets[index].x), y: Math.round(origin.y + block.offsets[index].y) }])), true);
        return { ...text(`Took ${names} out, beside ${look_.label(folder)}.`), summary: `took ${names} out of ${look_.label(folder)}` };
      }
      if (new Set(targets.map(item => item.folderId ?? "")).size > 1) fail("Stack cards that sit together: all on the board, or all in the same folder.");
      if (targets.length < 2 && !targets[0].stackId) fail("A stack needs at least two cards.");
      store.stack(ids);
      const stackId = store.getSnapshot().document.items.find(item => item.id === ids[0])!.stackId!;
      return { ...text(render({ stack: refsOf(store.getSnapshot().document).ref(stackId) })), summary: `stacked ${names}` };
    },
    async delete_items(args, context) {
      const look_ = look(), targets = idList(args.ids).map(id => look_.item(id)), contents = choice(args.contents, ["keep", "delete"] as const, "contents", "keep");
      const removing = new Set(targets.map(item => item.id));
      if (contents === "delete") for (const item of look_.document.items) if (item.folderId && removing.has(item.folderId)) removing.add(item.id);
      const summary = `deleted ${count(targets.map(look_.name))}`;
      let released = 0;
      store.transaction(by(context, summary), draft => {
        for (const folder of draft.items.filter(item => removing.has(item.id) && isFolder(item))) {
          const children = draft.items.filter(item => item.folderId === folder.id && !removing.has(item.id)), fan = folderFanLayout(folder, children);
          for (const child of children) { const point = fan.get(child.id)!; child.x = Math.round(point.x); child.y = Math.round(point.y); delete child.folderId; released++; }
        }
        draft.items = draft.items.filter(item => !removing.has(item.id));
      });
      return { ...text(render({ deleted: [...removing].map(id => look_.refs.ref(id)), ...(released ? { released: `${released} items from deleted folders are back on the board` } : {}) })), summary };
    },
    async glance(args, context) {
      const changes = options.changes ?? fail("This board keeps no history of changes; use read_board.");
      const name = reader(context), since = revision(args.since) ?? (await changes.cursor(name)).seen;
      return catchUp(changes, name, since);
    },
    async wait_for_changes(args, context) {
      const changes = options.changes ?? fail("This board keeps no history of changes, so it can't wait for them.");
      const name = reader(context), cursor = await changes.cursor(name);
      const since = revision(args.since) ?? cursor.seen ?? cursor.rev;
      const seconds = Math.min(600, Math.max(0, number(args.seconds, "seconds") ?? 50)), only = args.mentioning === true;
      const test = (ids: string[]) => { if (!only) return true; const look_ = look(); return ids.some(id => { const item = look_.byId.get(id); return !!item && mentions(look_, item, name); }); };
      if (await changes.wait(since, seconds, test)) return catchUp(changes, name, since, "changed");
      return text(render({ now: clock(options.now?.() ?? new Date()), rev: (await changes.cursor(name)).rev, since,
        waited: `Nothing${only ? ` mentioning ${name}` : ""} changed in ${seconds} seconds.` }));
    },
    async show_items(args) {
      const look_ = look();
      if (!options.show || !look_.user) fail("Nobody has the board open right now, so there is nothing to show. Changes are saved and will be there when someone opens it.");
      const ids = args.ids === undefined || args.ids === null ? [] : idList(args.ids).map(id => look_.item(id).id);
      options.show!(ids, args.select !== false);
      return text(ids.length ? `The person's view now shows ${count(ids.map(id => look_.name(look_.byId.get(id)!)))}.` : "The person's view now shows the whole board.");
    },
  };

  return {
    tools,
    /** Full ids for the ids an agent gave (short or full). Throws a message written for the agent. */
    resolve(inputs: unknown): string[] { const look_ = look(); return idList(inputs).map(input => look_.item(input).id); },
    /** One line naming an item, e.g. `note "Jessica — yoga"`; hosts keep it to say what was removed. */
    gist(item: BoardItem) { const look_ = look(); return `${look_.name(item)} ${look_.label(item)}`; },
    /** Run a tool. Never throws: problems come back as `isError` results written for the agent to fix. */
    async call(name: string, args: unknown = {}, context: AgentCallContext = {}): Promise<AgentResult> {
      const handler = Object.hasOwn(handlers, name) ? handlers[name] : undefined;
      if (!handler) return { ...text(`Unknown tool "${name}". Tools: ${tools.map(tool => tool.name).join(", ")}.`), isError: true };
      try { return await handler(args === undefined || args === null ? {} : object(args, "Arguments"), context); }
      catch (error) { return { ...text(error instanceof AgentError ? error.message : `The board refused that change: ${error instanceof Error ? error.message : String(error)}`), isError: true }; }
    },
  };
}
export type BoardAgent = ReturnType<typeof createBoardAgent>;
