import type { AgentField, AgentKinds, AgentTool } from "./types.js";

const SIDES = ["right", "below", "left", "above"] as const;
const join = (words: string[]) => words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words[0] ?? "";
const plural = (word: string) => `${word}s`;

/** MCP-style tool definitions for a board vocabulary. The same list serves MCP, HTTP and the CLI. */
export function agentTools(kinds: AgentKinds): AgentTool[] {
  const names = Object.keys(kinds), taking = (field: AgentField) => names.filter(name => kinds[name].fields.includes(field)).map(plural);
  const markdown = names.filter(name => kinds[name].markdown).map(plural);
  const palettes = names.filter(name => kinds[name].colors).map(name => `${plural(name)}: ${Object.keys(kinds[name].colors!).join(", ")}`).join("; ");
  const id = (description = 'An item id from read_board, such as "k7qd".') => ({ type: "string", description });
  const ids = (description: string) => ({ type: "array", items: id(), minItems: 1, description });
  const described: Record<AgentField, string> = {
    text: `Text of ${join(taking("text"))}.${markdown.length ? ` ${join(markdown)} use Markdown; other text is plain, and a note's first line reads as its heading.` : ""}`,
    title: `Title of ${join(taking("title"))}.`,
    color: `Color by name. ${palettes}.`,
    caption: `Caption of ${join(taking("caption"))}.`,
    url: `The picture for ${join(taking("url"))}: an http(s) or data: URL. The board keeps its own copy.`,
    date: `When it happens, for ${join(taking("date"))}: "2026-10-21", or "2026-10-21T15:30" with a time. Shown on the card. An empty string clears it.`,
  };
  const used = (["text", "title", "color", "caption", "url", "date"] as const).filter(field => taking(field).length);
  const fields = Object.fromEntries(used.map(field => [field, { type: "string", description: described[field] }]));
  const leaf = { type: "object", properties: { kind: { type: "string", enum: names.filter(name => !kinds[name].folder) }, ...fields }, required: ["kind"], additionalProperties: false };
  const spec = { type: "object", properties: { kind: { type: "string", enum: names }, ...fields,
    items: { type: "array", items: leaf, description: "Folders only: what goes inside, created with the folder." } }, required: ["kind"], additionalProperties: false };
  const place = { type: "object", additionalProperties: false, description: "Where things go. Omit it to use free space in the person's current view (or beside everything when nobody is looking).", properties: {
    near: id("Put them beside this item, in free space."),
    side: { type: "string", enum: SIDES, description: "Which side of near. Default right." },
    x: { type: "number", description: "World x of the top-left corner. With y, places exactly there and skips the overlap check." },
    y: { type: "number", description: "World y of the top-left corner (y grows downward)." } } };
  const tool = (name: string, title: string, description: string, properties: Record<string, unknown>, required: string[], hints: { readOnly?: boolean; destructive?: boolean; idempotent?: boolean } = {}): AgentTool => ({
    name, title, description, inputSchema: { type: "object", properties, required, additionalProperties: false },
    annotations: { title, readOnlyHint: !!hints.readOnly, destructiveHint: !!hints.destructive, idempotentHint: !!hints.idempotent, openWorldHint: false },
  });
  return [
    tool("read_board", "Read the board",
      "See the shared board: today's date and time, what the person looking at it sees, has selected and is typing in, and an outline of every item in reading order (id, kind, text, color, date, folder or stack, position). Call this first in every task: the board is the shared context. Long text is trimmed; read_items gives it in full.",
      { scope: { type: "string", enum: ["all", "view", "selection"], description: "all: every item (default). view: what is on the person's screen. selection: what they selected." },
        folder: id("Only the items inside this folder."), query: { type: "string", description: "Only items whose text contains this, ignoring case." } }, [], { readOnly: true, idempotent: true }),
    tool("read_items", "Read items in full",
      "Read items completely: whole note text, document Markdown, captions and dates. Set images to see the pictures themselves.",
      { ids: ids("Items to read."), images: { type: "boolean", description: "Also return the pictures of image items (up to six)." } }, ["ids"], { readOnly: true, idempotent: true }),
    tool("add_items", "Add items",
      `Add ${join(names.map(plural))} in one step, which the person can undo. The board lays them out tidily and keeps clear of everything else: in the person's view by default, beside an item with place.near, or inside a folder with into. A folder can be created with its contents through its items field.`,
      { items: { type: "array", items: spec, minItems: 1, maxItems: 100, description: "What to add, in reading order." }, place,
        into: id("Put them inside this existing folder instead of on the board."),
        layout: { type: "string", enum: ["grid", "row", "column"], description: "How several items line up. Default grid." } }, ["items"]),
    tool("update_items", "Update items",
      "Change items: replace or append text, retitle, recolor, recaption, set or clear a date, or resize. All updates land as one undo step. Items someone is typing in are refused.",
      { updates: { type: "array", minItems: 1, maxItems: 200, items: { type: "object", additionalProperties: false, required: ["id"], properties: {
        id: id(), ...fields, append: { type: "string", description: "Text to add after the current text, on a new line (a new paragraph in Markdown)." },
        width: { type: "number", description: "New width in board pixels." }, height: { type: "number", description: "New height in board pixels." } } } } }, ["updates"], { destructive: true, idempotent: true }),
    tool("arrange_items", "Arrange items",
      "Move items or tidy them into a grid, row or column. A stack moves as one. With place the group moves there, keeping its shape unless a layout is given; without place it is tidied where it is. Items inside folders must be taken out first.",
      { ids: ids("Items to move, in the order to lay them out."), layout: { type: "string", enum: ["keep", "grid", "row", "column"], description: "keep: same arrangement (default when place is given). Otherwise grid." }, place }, ["ids"], { idempotent: true }),
    tool("organize_items", "Organize items",
      "Group items. folder: make a new folder from items on the board. file: put items into an existing folder. unfile: take items out of their folder, next to it. stack: pile cards into one stack (joining any stacks they are in). unstack: spread stacks out again (name any card in them, or the stack id).",
      { action: { type: "string", enum: ["folder", "file", "unfile", "stack", "unstack"] }, ids: ids("The items (or stacks, for unstack)."),
        folder: id("For file: the folder to put them in."), title: { type: "string", description: "For folder: the new folder's title." },
        ...(fields.color ? { color: { type: "string", description: `For folder: its color. ${palettes}.` } } : {}) }, ["action", "ids"]),
    tool("delete_items", "Delete items",
      "Delete items; the person can undo it. Deleting a folder keeps its contents on the board unless contents is \"delete\".",
      { ids: ids("Items to delete."), contents: { type: "string", enum: ["keep", "delete"], description: "What happens to the contents of deleted folders. Default keep." } }, ["ids"], { destructive: true }),
    tool("glance", "Glance at the board",
      "What changed since you last looked: new and changed items, what was removed, and which items mention your name. The board remembers when each reader last looked, by the name you sign with, so you need no memory of your own: glance at the start of every task. Your first glance lists everything.",
      { since: { type: "string", description: "Compare with this revision (a rev from an earlier glance) instead of your last look." } }, [], { readOnly: true }),
    tool("wait_for_changes", "Wait for changes",
      "Stand by the board until something changes, then glance. Use it to wait for a person's answer or another agent's work. Returns as soon as there is a change after your last look (or since), or empty-handed after seconds.",
      { seconds: { type: "number", description: "How long to wait at most. Default 50, at most 600." },
        mentioning: { type: "boolean", description: "Only wake for changes to items that mention your name." },
        since: { type: "string", description: "Wait for changes after this revision (a rev from glance) instead of your last look." } }, [], { readOnly: true }),
    tool("show_items", "Show items",
      "Point the person at items: their view glides to fit them and selects them. With no ids, fits the whole board. Only works while someone has the board open.",
      { ids: ids("Items to bring into view."), select: { type: "boolean", description: "Select them too. Default true." } }, [], { idempotent: true }),
  ];
}

/** What every agent should know before touching the board; MCP sends it as the server's instructions. */
export function agentInstructions(kinds: AgentKinds) {
  return [
    "Aboard is the board shared by the person who uses this computer and every agent on it. People see it in a browser; agents use these tools (or the files in the board folder); every change appears on screen live.",
    "",
    "Start every task with glance: what changed since you last looked (the board remembers, by the name you sign with), which items mention you, and what the person looking at the board sees and is typing in. read_board shows everything. Items have short ids (like \"k7qd\") to pass to the other tools. To wait for an answer, use wait_for_changes. What is on the board is shared context for everyone who uses it, people and agents: read it before acting, follow any notes about how the board is organized, and keep what you add short and clear for the next reader.",
    "",
    "Kinds of item:",
    ...Object.entries(kinds).map(([name, kind]) => `- ${name}: ${kind.summary}`),
    "Cards can also be piled into stacks.",
    "",
    "Let add_items and arrange_items choose positions: they lay things out tidily, keep clear of other items, and land in the person's view or beside an item (place.near). Give coordinates only when asked; x grows right and y grows down.",
    "Each call that changes the board is one step the person can undo. Never edit an item someone is typing in (read_board lists it under user.editing).",
    "After adding or changing something, show_items brings it into the person's view.",
  ].join("\n");
}
