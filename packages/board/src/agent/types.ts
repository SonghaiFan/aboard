import type { Bounds } from "../core/containers.js";
import type { JsonValue } from "../core/types.js";

/** Fields an agent can write; each kind accepts its own subset. */
export type AgentField = "text" | "title" | "color" | "caption" | "url" | "date";
export interface AgentFields {
  text?: string; title?: string; color?: string; caption?: string; url?: string; date?: string;
  /** Filled in by a kind's `prepare` (a picture that was fetched and measured). */
  src?: string; naturalWidth?: number; naturalHeight?: number;
}
/**
 * How agents see one item type: a name in the tools ("note"), the fields it takes, and the translation
 * between those fields and the item's stored data. The application owns this vocabulary.
 */
export interface AgentKind {
  /** Board item type this kind creates. */
  type: string;
  /** Folders also set `kind: "folder"` and can hold other items. */
  folder?: boolean;
  /** One line for the tools and instructions, e.g. "sticky note with short plain text". */
  summary: string;
  fields: readonly AgentField[];
  /** Agents pick colors by name; values are what the item stores. */
  colors?: Readonly<Record<string, string>>;
  /** Text is Markdown (appended in paragraphs) rather than plain lines. */
  markdown?: boolean;
  resizable?: boolean;
  /** Asynchronous work before anything changes, such as fetching and measuring a picture. */
  prepare?(fields: AgentFields, media: BoardAgentMedia): Promise<AgentFields>;
  create(fields: AgentFields): { width: number; height: number; data: JsonValue };
  update(data: JsonValue, fields: AgentFields): JsonValue;
  /** The item's content as agent fields; long text is trimmed by the caller. */
  describe(data: JsonValue): Record<string, JsonValue>;
  /** The picture's source, for kinds that show one. */
  image?(data: JsonValue): string | undefined;
}
export type AgentKinds = Readonly<Record<string, AgentKind>>;
export type AgentContent = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };
/** Shaped like an MCP tool result, plus a one-line `summary` of a change for people watching the board. */
export interface AgentResult { content: AgentContent[]; isError?: boolean; summary?: string }
/** The person looking at the board: what they see (world space), select, have open and are typing in. */
export interface AgentUser { view: Bounds | null; selection: readonly string[]; open: string | null; folder: string | null; editing: readonly string[] }
export interface BoardAgentMedia {
  /** Fetch, measure and keep a picture; `src` is what the item will store. */
  importImage(url: string): Promise<{ src: string; width: number; height: number }>;
  /** A picture's pixels for an agent to look at, base64. */
  readImage(src: string): Promise<{ data: string; mimeType: string }>;
}
export interface AgentTool {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: { title: string; readOnlyHint: boolean; destructiveHint: boolean; idempotentHint: boolean; openWorldHint: boolean };
}
