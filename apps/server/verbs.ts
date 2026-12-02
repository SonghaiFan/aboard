import { readdirSync } from "node:fs";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative } from "node:path";
import type { AgentResult } from "@franklin-board/react/agent";

/**
 * The a-board commands: the few things files can't say. Everything else an agent does with the files in
 * ~/Aboard. Answers are short plain text. The same commands serve the CLI (scripts/a-board.mjs) and MCP,
 * through the running server or straight on the folder.
 */
export interface VerbIO {
  root: string;
  call(tool: string, args: unknown): Promise<Omit<AgentResult, "summary">>;
  commit(message: string): Promise<string | null>;
}
export interface VerbArgs {
  files?: string[]; board?: string; near?: string; side?: "below" | "right" | "left" | "above";
  layout?: "row" | "column" | "grid"; mentioning?: boolean; seconds?: number; message?: string; content?: string;
}
export const VERBS = ["glance", "wait", "place", "tidy", "show", "commit"] as const;
type Item = { id: string; kind: string; file?: string; color?: string; date?: string; text?: string; title?: string; stack?: string };
type Answer = { text: string; ok: boolean };
const ok = (text: string): Answer => ({ text, ok: true }), no = (text: string): Answer => ({ text, ok: false });

/**
 * A path relative to ~/Aboard. Absolute paths work, and so do paths relative to the board (--board, or
 * A-Demo when a path names no board): "Sam.md" is A-Demo/Sam.md.
 */
export function boardPath(root: string, input: string, board?: string) {
  let path = isAbsolute(input) ? relative(root, input) : input.replace(/^\.\//, "");
  path = path.replace(/\\/g, "/").replace(/\/+$/, "");
  const home = spelled(root, board && board !== "home" ? (/^a-/i.test(board) ? board : `A-${board}`) : "A-Demo");
  if (!/^A-[^/]+/.test(path) || board && path.toLowerCase() !== home.toLowerCase() && !path.toLowerCase().startsWith(`${home.toLowerCase()}/`)) path = `${home}/${path}`;
  // The board folder as it is spelled on disk (A-demo for A-Demo), so paths match the board's own.
  const first = path.split("/")[0];
  path = [spelled(root, first), ...path.split("/").slice(1)].join("/");
  if (!path || path.startsWith("../") || path === ".." || path.split("/").some(part => part === ".." || part.startsWith(".")))
    throw new Error(`"${input}" is not on the board (~/Aboard).`);
  return path;
}
/** A board folder's own spelling: names match whatever the case. */
function spelled(root: string, name: string) {
  try { return readdirSync(root).find(entry => entry.toLowerCase() === name.toLowerCase()) ?? name; } catch { return name; }
}
/** Which board a path is on: its A- folder, or the default board. */
const boardOf = (path: string) => /^A-[^/]+/.exec(path)?.[0] ?? "A-Demo";
const line = (item: Item) => {
  const notes = [item.kind === "note" ? "" : item.kind, item.color && item.color !== "yellow" ? item.color : "", item.date ?? "", item.stack ? "clipped in a stack" : ""].filter(Boolean);
  return `  ${item.file ?? item.id}${item.kind === "folder" ? "/" : ""}${notes.length ? `  (${notes.join(", ")})` : ""}`;
};
function lookText(head: any, items: Item[]) {
  const lines = [`${head.now} · board ${head.board} · rev ${String(head.rev).slice(0, 7)}`];
  const user = head.user;
  if (typeof user === "string") lines.push(user);
  else {
    const doing = [user.editing?.length ? `typing in ${user.editing.join(", ")}` : "", user.selection?.length ? `selected ${user.selection.join(", ")}` : "", user.open ? `has ${user.open} open` : ""].filter(Boolean);
    lines.push(`Someone is looking at this board${doing.length ? `: ${doing.join("; ")}` : ""}.`);
  }
  if (head.note && !/first look/i.test(head.note)) lines.push(head.note);
  if (items.length) lines.push(/first look/i.test(head.note ?? "") ? "First look, so here is everything:" : "Changed:", ...items.map(line));
  if (head.more) lines.push(`  …${head.more}`);
  if (head.removed?.length) lines.push("Removed:", ...head.removed.map((gist: string) => `  ${gist}`));
  if (head.mentioning_you?.length) lines.push(`Mentions you: ${head.mentioning_you.join(", ")}`);
  if (head.elsewhere && Object.keys(head.elsewhere).length) lines.push(`Also changed: ${Object.entries(head.elsewhere).map(([name, count]) => `${name} (${count})`).join(", ")}`);
  if (head.boards?.length > 1) lines.push(`Boards: ${head.boards.join(", ")}`);
  return lines.join("\n");
}
const parse = (result: Omit<AgentResult, "summary">) => { const first = result.content[0]; return first?.type === "text" ? JSON.parse(first.text) : {}; };
const message = (result: Omit<AgentResult, "summary">) => { const first = result.content[0]; return first?.type === "text" ? first.text : "The board refused that."; };

export async function runVerb(io: VerbIO, verb: string, args: VerbArgs = {}): Promise<Answer> {
  try {
    const files = (args.files ?? []).map(file => boardPath(io.root, file, args.board));
    const board = args.board ?? (files[0] ? boardOf(files[0]) : "A-Demo");
    switch (verb) {
      case "glance": {
        const result = await io.call("glance", { board });
        return result.isError ? no(message(result)) : (body => ok(lookText(body, body.changed ?? [])))(parse(result));
      }
      case "wait": {
        const result = await io.call("wait_for_changes", { board, seconds: args.seconds ?? 300, mentioning: !!args.mentioning });
        if (result.isError) return no(message(result));
        const body = parse(result);
        return ok(body.waited === "changed" ? `Something changed.\n${lookText(body, body.changed ?? [])}` : body.waited);
      }
      case "place": {
        if (files.length !== 1 || !args.near) return no("place takes one FILE and --near FILE.");
        const near = boardPath(io.root, args.near, args.board), side = args.side ?? "below";
        const result = await io.call("arrange_items", { board, ids: files, place: { near, side } });
        return result.isError ? no(message(result)) : ok(`Placed ${files[0]} ${side === "below" || side === "above" ? side : `to the ${side} of`} ${near}.`);
      }
      case "tidy": {
        if (!files.length) return no("tidy takes the FILEs to line up.");
        const layout = args.layout ?? "row", result = await io.call("arrange_items", { board, ids: files, layout });
        return result.isError ? no(message(result)) : ok(`Lined up ${files.length === 1 ? "1 item" : `${files.length} items`} in a ${layout}.`);
      }
      case "show": {
        const result = await io.call("show_items", { board, ...(files.length ? { ids: files } : {}) });
        return result.isError ? no(message(result)) : ok(files.length ? `Showing ${files.join(", ")}.` : "Showing the whole board.");
      }
      case "commit": {
        if (!args.message?.trim()) return no('commit takes a message: what you did, e.g. commit "Added the swim times".');
        const made = await io.commit(args.message.trim());
        return ok(made ? `Committed ${made.slice(0, 7)}.` : "Nothing to commit.");
      }
      // For clients without a shell (MCP): the files themselves.
      case "read": {
        // Reading takes paths as they are: the root lists the boards.
        const path = args.files?.[0] ? args.files[0].replace(/^\.\//, "").replace(/\/+$/, "") : "";
        if (path.split("/").some(part => part === ".." || part.startsWith("."))) return no(`"${path}" is not on the board.`);
        const full = join(io.root, path), info = await stat(full).catch(() => null);
        if (!info) return no(`Nothing at ${path || "~/Aboard"}.`);
        if (info.isDirectory()) {
          const entries = (await readdir(full, { withFileTypes: true })).filter(entry => !entry.name.startsWith("."));
          return ok(entries.map(entry => entry.isDirectory() ? `${entry.name}/` : entry.name).sort().join("\n") || "(empty)");
        }
        return /\.(md|txt)$/i.test(path) ? ok(await readFile(full, "utf8")) : ok(`${path} is a picture (${info.size} bytes).`);
      }
      case "write": {
        const path = files[0];
        if (!path || !path.endsWith(".md")) return no("write takes a .md path, such as \"Groceries.md\" or \"A-trip/Tickets.md\".");
        if (path.split("/").length > 3) return no("Folders don't nest: a note goes on a board (A-…/Note.md) or in a folder directly on it.");
        await mkdir(dirname(join(io.root, path)), { recursive: true });
        await writeFile(join(io.root, path), args.content ?? "");
        const made = await io.commit(args.message?.trim() || `wrote ${path}`);
        return ok(`Wrote ${path}${made ? ` (${made.slice(0, 7)})` : ""}.`);
      }
      default: return no(`Unknown command "${verb}". Commands: ${VERBS.join(", ")}.`);
    }
  } catch (error) { return no((error as Error).message); }
}

/** MCP tools for clients without a shell: read and write the files, plus glance, wait and show. */
export const mcpTools = [
  { name: "read", description: "Read a file on a board, or list a folder (default: ~/Aboard, which holds one A-… folder per board).",
    inputSchema: { type: "object", properties: { path: { type: "string", description: 'For example "A-Demo/Groceries.md", "A-trip/" or "A-Demo/School/Permission slip.md".' } }, additionalProperties: false } },
  { name: "write", description: "Write a note or document (a .md file) and commit it. First line is the heading; a leading \"# Title\" makes a document. Optional frontmatter: color, date.",
    inputSchema: { type: "object", required: ["path", "content"], properties: { path: { type: "string" }, content: { type: "string" }, message: { type: "string", description: "What you did, for the history." } }, additionalProperties: false } },
  { name: "glance", description: "What changed on a board since you last looked, what mentions you, and whether someone is looking. Start every task with it.",
    inputSchema: { type: "object", properties: { board: { type: "string", description: 'An A- board such as "A-Trip". Default A-Demo.' } }, additionalProperties: false } },
  { name: "wait", description: "Wait until the board changes (or something mentions you), then glance. Up to `seconds` (default 300).",
    inputSchema: { type: "object", properties: { board: { type: "string" }, mentioning: { type: "boolean" }, seconds: { type: "number" } }, additionalProperties: false } },
  { name: "show", description: "Bring files into the view of the person looking at the board.",
    inputSchema: { type: "object", properties: { files: { type: "array", items: { type: "string" } } }, additionalProperties: false } },
].map(tool => ({ ...tool, title: tool.name, annotations: { title: tool.name, readOnlyHint: !["write", "show"].includes(tool.name), destructiveHint: tool.name === "write", idempotentHint: tool.name !== "write", openWorldHint: false } }));
export const mcpInstructions = [
  "a-board: ~/Aboard holds boards shared by the person on this computer and every agent on it, one A-… folder each (A-Demo is the default). On a board, notes and documents are .md files (first line is the heading; a leading \"# Title\" makes a document; optional frontmatter color and date), and folders are folders.",
  "Start with glance. One thing per note; to ask someone, start the note with their name, then wait with mentioning. Put dates in date:, never \"today\" in the text. show what you made if someone is looking.",
].join("\n\n");
/** MCP arguments to command arguments. */
export function mcpCall(name: string, input: Record<string, unknown>): { verb: string; args: VerbArgs } {
  const text = (value: unknown) => typeof value === "string" ? value : undefined;
  if (name === "read" || name === "write") return { verb: name, args: { files: text(input.path) ? [text(input.path)!] : [], content: text(input.content), message: text(input.message) } };
  if (name === "show") return { verb: "show", args: { files: Array.isArray(input.files) ? input.files.filter((file): file is string => typeof file === "string") : [] } };
  return { verb: name, args: { board: text(input.board), mentioning: input.mentioning === true, seconds: typeof input.seconds === "number" ? input.seconds : undefined } };
}
