import { useLayoutEffect, useRef, useState } from "react";
import { $getSelection, $setSelection, type ElementNode, type EditorState, $isRangeSelection, $isTextNode, $createParagraphNode, FORMAT_TEXT_COMMAND, CLEAR_HISTORY_COMMAND, type LexicalEditor, type RangeSelection, type TextFormatType } from "lexical";
import { registerRichText, $createHeadingNode } from "@lexical/rich-text";
import { registerList, registerCheckList, INSERT_UNORDERED_LIST_COMMAND, INSERT_ORDERED_LIST_COMMAND, INSERT_CHECK_LIST_COMMAND } from "@lexical/list";
import { registerMarkdownShortcuts, TRANSFORMERS } from "@lexical/markdown";
import { registerHistory, createEmptyHistoryState } from "@lexical/history";
import { $setBlocksType } from "@lexical/selection";
import { $createCodeNode } from "@lexical/code-core";
import { useBoard, useBoardSnapshot } from "../react/context.js";
import type { EditableTextProps } from "../react/EditableText.js";
import { createPositionMotion, type PositionMotion } from "../motion/position.js";
import { createTextEditor, exportRichText, importRichText } from "./model.js";

const actions = [ ["highlight", "Highlight", "▰"], ["bold", "Bold", "B"], ["italic", "Italic", "I"], ["underline", "Underline", "U"], ["strikethrough", "Strikethrough", "S"], ["code", "Inline code", "‹›"], ["codeBlock", "Code block", "{ }"], ["heading", "Heading", "H₂"], ["bullet", "Bullet list", "•"], ["number", "Numbered list", "1."], ["check", "Checklist", "☑"], ["clear", "Clear styling", "T̸"] ] as const;
export function RichText({ itemId, field, label, className = "", placeholder = "Write…", maxLength = 100000 }: EditableTextProps) {
  const board = useBoard(), snapshot = useBoardSnapshot(), node = useRef<HTMLDivElement>(null), wrapper = useRef<HTMLDivElement>(null);
  const toolNode = useRef<HTMLDivElement>(null), toolMotion = useRef<PositionMotion | null>(null);
  const editor = useRef<LexicalEditor | null>(null), selection = useRef<RangeSelection | null>(null), composing = useRef(false);
  const item = snapshot.document.items.find(item => item.id === itemId), data = item?.data;
  const record = data && typeof data === "object" && !Array.isArray(data) ? data : {};
  const value = typeof record[field] === "string" ? record[field] : "", rich = record[`${field}Rich`];
  const source = useRef({ value, rich }); source.current = { value, rich };
  const loaded = useRef(""), save = useRef<(state?: EditorState) => void>(() => {}), start = useRef<() => void>(() => {});
  const initial = useRef(value), editing = snapshot.editingId === itemId || snapshot.previewId === itemId;
  const [toolbar, setToolbar] = useState<{ show: boolean; formats: string[] }>({ show: false, formats: [] });
  useLayoutEffect(() => {
    const host = node.current!, instance = createTextEditor(); editor.current = instance;
    const load = () => { importRichText(instance, source.current.value, source.current.rich); loaded.current = JSON.stringify(source.current); instance.dispatchCommand(CLEAR_HISTORY_COMMAND, undefined); };
    instance.setRootElement(host); load();
    const off = [registerRichText(instance), registerList(instance), registerCheckList(instance), registerMarkdownShortcuts(instance, TRANSFORMERS), registerHistory(instance, createEmptyHistoryState(), 300, Date.now, undefined, 100)];
    save.current = (state) => {
      if (composing.current || instance.isComposing() || board.getSnapshot().editingId !== itemId && board.getSnapshot().previewId !== itemId) return;
      const result = exportRichText(instance, state);
      if (result.markdown.length > maxLength) {
        importRichText(instance, result.markdown.slice(0, maxLength), null);
        queueMicrotask(() => save.current()); return;
      }
      const patch = { [field]: result.markdown, [`${field}Rich`]: result.rich };
      const signature = JSON.stringify({ value: result.markdown, rich: result.rich });
      if (signature === loaded.current) return;
      loaded.current = signature; board.updateData(itemId, patch);
    };
    const updateToolbar = (state: EditorState) => {
      state.read(() => {
        const current = $getSelection(), inToolbar = toolNode.current?.contains(document.activeElement), show = board.getSnapshot().editingId === itemId && ($isRangeSelection(current) && !current.isCollapsed() || !!inToolbar && !!selection.current);
        const formats = $isRangeSelection(current) ? actions.filter(([command]) => ["highlight","bold","italic","underline","strikethrough","code"].includes(command) && current.hasFormat(command as TextFormatType)).map(([command]) => command) : [];
        if ($isRangeSelection(current)) selection.current = current.clone(); else if (!inToolbar) selection.current = null;
        setToolbar(previous => previous.show === show && previous.formats.join() === formats.join() ? previous : { show, formats });
      });
    };
    off.push(instance.registerUpdateListener(({ editorState, dirtyElements, dirtyLeaves, tags }) => {
      updateToolbar(editorState);
      if (!tags.has("board-load") && (dirtyElements.size || dirtyLeaves.size)) save.current(editorState);
    }));
    start.current = () => { board.beginEditing(itemId); instance.setEditable(true); instance.focus(); };
    const begin = () => start.current(); host.addEventListener("fboard-edit", begin);
    const key = (event: KeyboardEvent) => {
      if (event.isComposing || composing.current) return;
      if (event.key === "Escape" || (event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault(); event.stopPropagation(); save.current(); board.endEditing(itemId);
        host.closest<HTMLElement>("[data-board-item]")?.focus({ preventScroll: true });
      }
    };
    host.addEventListener("keydown", key);
    return () => { save.current = () => {}; start.current = () => {}; host.removeEventListener("fboard-edit", begin); host.removeEventListener("keydown", key); off.reverse().forEach(dispose => dispose()); instance.setRootElement(null); editor.current = null; selection.current = null; };
  }, [board, itemId, field, maxLength]);
  useLayoutEffect(() => {
    const instance = editor.current; if (!instance) return;
    const signature = JSON.stringify({ value, rich });
    if (signature !== loaded.current) { importRichText(instance, value, rich); loaded.current = signature; instance.dispatchCommand(CLEAR_HISTORY_COMMAND, undefined); }
    instance.setEditable(editing); if (!editing) setToolbar(previous => previous.show ? { show: false, formats: [] } : previous);
  }, [value, rich, editing]);
  useLayoutEffect(() => {
    const element = toolNode.current!;
    element.setAttribute("popover", "manual");
    let progress = 0;
    const paint = () => {
      element.style.left = `${Math.max(10, (innerWidth - element.offsetWidth) / 2)}px`;
      element.style.top = `${innerHeight + 32 - (element.offsetHeight + 64) * progress}px`;
      element.style.opacity = String(Math.max(0, Math.min(1, progress)));
    };
    const motion = createPositionMotion(element, { x: 0, y: 0 }, pose => { progress = pose.x; paint(); });
    window.addEventListener("resize", paint);
    toolMotion.current = motion;
    return () => { window.removeEventListener("resize", paint); element.hidePopover(); motion.dispose(); toolMotion.current = null; };
  }, []);
  useLayoutEffect(() => {
    const show = toolbar.show && editing, element = toolNode.current!;
    if (show) { element.hidden = false; element.showPopover(); }
    element.inert = !show;
    toolMotion.current?.to({ x: show ? 1 : 0, y: 0 }, matchMedia("(prefers-reduced-motion: reduce)").matches, { spring: { stiffness: 100, mass: 1, damping: show ? 20 : 16 }, onFinish: () => { if (!show) { element.hidePopover(); element.hidden = true; } } });
  }, [toolbar.show, editing]);
  const format = (command: string) => {
    const instance = editor.current; if (!instance || !editing) return;
    instance.update(() => {
      if (selection.current) $setSelection(selection.current.clone());
      const current = $getSelection();
      if (["highlight","bold","italic","underline","strikethrough","code"].includes(command)) instance.dispatchCommand(FORMAT_TEXT_COMMAND, command as TextFormatType);
      else if (command === "bullet") instance.dispatchCommand(INSERT_UNORDERED_LIST_COMMAND, undefined);
      else if (command === "number") instance.dispatchCommand(INSERT_ORDERED_LIST_COMMAND, undefined);
      else if (command === "check") instance.dispatchCommand(INSERT_CHECK_LIST_COMMAND, undefined);
      else if ($isRangeSelection(current)) {
        if (command === "clear") { for (const text of current.getNodes()) if ($isTextNode(text)) { text.setFormat(0); text.setStyle(""); } }
        $setBlocksType<ElementNode>(current, command === "heading" ? () => $createHeadingNode("h2") : command === "codeBlock" ? () => $createCodeNode() : $createParagraphNode);
      }
    }, { discrete: true });
    save.current(); instance.focus();
  };
  return <div ref={wrapper} className="fboard-rich-field" onBlur={() => queueMicrotask(() => { if (!wrapper.current?.closest("[data-board-item]")?.contains(document.activeElement)) { save.current(); board.endEditing(itemId); } })}>
    <div ref={node} className={`fboard-rich-text ${className}`} data-board-text={field} data-board-text-body data-placeholder={placeholder}
      contentEditable={editing} suppressContentEditableWarning role="textbox" aria-label={label} aria-multiline tabIndex={editing ? 0 : -1}
      onFocus={() => { if (board.getSnapshot().previewId === itemId) board.beginEditing(itemId); }}
      onDoubleClick={event => { event.stopPropagation(); if (!editing) start.current(); }}
      onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; queueMicrotask(() => save.current()); }}
      >{initial.current}</div>
    <div ref={toolNode} className="fboard-rich-toolbar" role="toolbar" aria-label="Text formatting" hidden data-board-interactive>
      {actions.map(([command, title, text]) => <button key={command} type="button" aria-label={title} title={title} aria-pressed={toolbar.formats.includes(command)} onPointerDown={event => event.preventDefault()} onClick={() => format(command)}>{text}</button>)}
    </div>
  </div>;
}
