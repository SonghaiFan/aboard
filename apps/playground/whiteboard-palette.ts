/** Whiteboard colors. `name` is what agents say; `value` is what an item stores. */
export const NOTE_COLORS = [
  { name: "yellow", label: "Canary Yellow", value: "#fef3c7", border: "#fde68a" },
  { name: "peach", label: "Warm Peach", value: "#ffedd5", border: "#fed7aa" },
  { name: "pink", label: "Rose Pink", value: "#fce7f3", border: "#fbcfe8" },
  { name: "lavender", label: "Lavender", value: "#ede9fe", border: "#ddd6fe" },
  { name: "blue", label: "Sky Blue", value: "#e0f2fe", border: "#bae6fd" },
  { name: "green", label: "Sage Green", value: "#dcfce7", border: "#bbf7d0" },
  { name: "paper", label: "Studio Paper", value: "#fafbfb", border: "#e0e3e5" },
  { name: "charcoal", label: "Charcoal Dark", value: "#2b2e31", border: "#44494e", isDark: true },
] as const;

export const FOLDER_COLORS = [
  { name: "lavender", label: "Lavender", value: "#8f88b5", border: "#8f88b5" },
  { name: "graphite", label: "Graphite", value: "#5d636a", border: "#5d636a" },
  { name: "cobalt", label: "Cobalt", value: "#2a52d9", border: "#2a52d9" },
  { name: "teal", label: "Teal", value: "#1f8a9a", border: "#1f8a9a" },
  { name: "moss", label: "Moss", value: "#2f7d57", border: "#2f7d57" },
  { name: "amber", label: "Amber", value: "#d98a1f", border: "#d98a1f" },
  { name: "rose", label: "Rose", value: "#d4476b", border: "#d4476b" },
  { name: "violet", label: "Violet", value: "#7a4fd6", border: "#7a4fd6" },
] as const;
export const DEFAULT_FOLDER_COLOR = "#8f88b5";

/** `tone` picks a grey from the legacy palette; `color` is the modern note color hex. */
export type StickyData = { text: string; tone?: number; color?: string; date?: string };
const TONE_MAP: Record<number, string> = { 0: "#fafbfb", 1: "#e0e3e5", 2: "#d0d4d7", 3: "#bfc4c8", 4: "#a9aeb2", 5: "#2b2e31" };
export function noteColor({ tone, color }: Partial<StickyData>): string {
  return color ?? (tone !== undefined ? TONE_MAP[tone] ?? NOTE_COLORS[0].value : NOTE_COLORS[0].value);
}
