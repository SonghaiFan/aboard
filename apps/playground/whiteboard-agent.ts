import { agentInstructions, agentTools, type AgentKind, type AgentKinds } from "@franklin-board/react/agent";
import { DOCUMENT_SIZE, type JsonValue } from "@franklin-board/react/core";
import { DEFAULT_FOLDER_COLOR, FOLDER_COLORS, NOTE_COLORS, noteColor } from "./whiteboard-palette.js";

/**
 * The whiteboard as agents see it: four kinds, colors by name, and dates on notes. Pure data and functions,
 * shared by the browser app and the local board server (which bundles it for Node).
 */
const record = (data: JsonValue): Record<string, JsonValue> => data && typeof data === "object" && !Array.isArray(data) ? data : {};
const read = (data: JsonValue, key: string) => { const value = record(data)[key]; return typeof value === "string" ? value : ""; };
const named = (palette: readonly { name: string; value: string }[]) => Object.fromEntries(palette.map(color => [color.name, color.value]));
/** Apply changed fields; an empty date clears it, and rich-text sidecars of rewritten fields are dropped. */
function change(data: JsonValue, fields: Record<string, string | undefined>, rich: readonly string[] = []) {
  const next = { ...record(data) };
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    if (key === "date" && !value) delete next.date; else next[key] = value;
    if (rich.includes(key)) delete next[`${key}Rich`];
  }
  return next;
}
const fileName = (url: string) => { try { return decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).at(-1) ?? "") || "Picture"; } catch { return "Picture"; } };

const note: AgentKind = {
  type: "sticky", fields: ["text", "color", "date"], colors: named(NOTE_COLORS),
  summary: "sticky note with short plain text; the first line reads as its heading. Give it a date when it is about a day or a time.",
  create: ({ text = "", color, date }) => ({ width: 210, height: 170, data: { text, color: color ?? NOTE_COLORS[0].value, ...(date ? { date } : {}) } }),
  update: (data, { text, color, date }) => change(data, { text, color, date }),
  describe: data => ({ text: read(data, "text"), color: noteColor(record(data) as { tone?: number; color?: string }), date: read(data, "date") }),
};
const document: AgentKind = {
  type: "text", fields: ["title", "text"], markdown: true, resizable: false,
  summary: "A4 document with a title and a Markdown body, for longer writing such as plans, lists and minutes",
  create: ({ title = "Untitled", text = "" }) => ({ ...DOCUMENT_SIZE, data: { title, text } }),
  update: (data, { title, text }) => change(data, { title, text }, ["title", "text"]),
  describe: data => ({ title: read(data, "title"), text: read(data, "text") }),
};
const image: AgentKind = {
  type: "image", fields: ["url", "title", "caption"], summary: "picture from a URL, with a title and a caption",
  async prepare(fields, media) {
    if (!fields.url) throw new Error("an image needs a url");
    const picture = await media.importImage(fields.url);
    return { ...fields, title: fields.title || fileName(fields.url), src: picture.src, naturalWidth: picture.width, naturalHeight: picture.height };
  },
  create({ src = "", title = "Picture", caption = "", naturalWidth = 800, naturalHeight = 600 }) {
    // The same footprint as an imported file: at most 320 wide, never under 90×70.
    const ratio = naturalHeight / naturalWidth, width = Math.round(Math.max(90, Math.min(320, 2000 / ratio)));
    return { width, height: Math.round(Math.max(70, width * ratio)), data: { src, title, caption, naturalWidth, naturalHeight } };
  },
  update: (data, { title, caption }) => change(data, { title, caption }, ["caption"]),
  describe: data => {
    const { naturalWidth, naturalHeight } = record(data);
    return { title: read(data, "title"), caption: read(data, "caption"), ...(typeof naturalWidth === "number" && typeof naturalHeight === "number" ? { pixels: `${naturalWidth}×${naturalHeight}` } : {}) };
  },
  image: data => read(data, "src") || undefined,
};
const folder: AgentKind = {
  type: "folder", folder: true, fields: ["title", "color"], colors: named(FOLDER_COLORS), resizable: false,
  summary: "folder that holds notes, documents and images (not other folders); use one per topic, person or week",
  create: ({ title = "Folder", color }) => ({ width: 240, height: 240, data: { title, ...(color ? { color } : {}) } }),
  update: (data, { title, color }) => change(data, { title, color }),
  describe: data => ({ title: read(data, "title"), color: read(data, "color") || DEFAULT_FOLDER_COLOR }),
};

export const whiteboardAgentKinds: AgentKinds = { note, document, image, folder };
export const tools = agentTools(whiteboardAgentKinds);
export const instructions = agentInstructions(whiteboardAgentKinds);
