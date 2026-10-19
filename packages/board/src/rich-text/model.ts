import { createEditor, type LexicalEditor, type SerializedEditorState, type EditorState } from "lexical";
import { HeadingNode, QuoteNode } from "@lexical/rich-text";
import { ListNode, ListItemNode } from "@lexical/list";
import { CodeNode, CodeHighlightNode } from "@lexical/code-core";
import { LinkNode } from "@lexical/link";
import { $convertFromMarkdownString, $convertToMarkdownString, TRANSFORMERS } from "@lexical/markdown";
import type { JsonValue } from "../core/types.js";
export function createTextEditor() {
  return createEditor({ namespace: "franklin-rich-text", nodes: [HeadingNode, QuoteNode, ListNode, ListItemNode, CodeNode, CodeHighlightNode, LinkNode], editable: false,
    theme: { code: "fboard-code-block", text: { bold: "fboard-bold", italic: "fboard-italic", underline: "fboard-underline", strikethrough: "fboard-strike", underlineStrikethrough: "fboard-underline-strike", code: "fboard-inline-code", highlight: "fboard-highlight" }, list: { ul: "fboard-list", ol: "fboard-list", listitemChecked: "fboard-checked", listitemUnchecked: "fboard-unchecked" } },
    onError: error => { throw error; } });
}
export function importRichText(editor: LexicalEditor, markdown: string, rich: unknown) {
  const value = rich as { markdown?: unknown; state?: SerializedEditorState } | null;
  if (value && value.markdown === markdown && value.state) {
    try { editor.setEditorState(editor.parseEditorState(value.state), { tag: "board-load" }); return; } catch { /* Invalid/old sidecars fall back to the readable source. */ }
  }
  editor.update(() => $convertFromMarkdownString(markdown, TRANSFORMERS), { discrete: true, tag: "board-load" });
}
export function exportRichText(editor: LexicalEditor, state: EditorState = editor.getEditorState()) {
  const markdown = state.read(() => $convertToMarkdownString(TRANSFORMERS), { editor });
  return { markdown, rich: { markdown, state: JSON.parse(JSON.stringify(state.toJSON())) as JsonValue } };
}
