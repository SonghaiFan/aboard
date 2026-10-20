import { isFolder, layoutBoard, type BoardSnapshot, type BoardStore } from "../core/index.js";
import type { ActionIcon } from "./ActionButton.js";

export interface SelectionAction { id: string; icon: ActionIcon; label: string; run: () => void; container?: boolean }

/**
 * The one list of things you can do with the current selection, in display order.
 * The selection toolbar and the item context menu both render exactly this list, so an action
 * appears in one exactly when it appears in the other; actions that do not apply are left out, never disabled.
 * `open` and `remove` come from the surface; without them (standalone container controls) those actions are skipped.
 */
export function selectionActions(board: BoardStore, state: BoardSnapshot, handlers: { open?: (id: string) => void; remove?: () => void; unpack?: () => void } = {}): SelectionAction[] {
  const selected = state.document.items.filter(item => state.selectedIds.includes(item.id));
  const stack = state.openStackId ?? selected.find(item => item.stackId)?.stackId;
  const closedStack = selected.length > 0 && !!selected[0].stackId && selected[0].stackId !== state.openStackId && selected.every(item => item.stackId === selected[0].stackId);
  const actions: SelectionAction[] = [];
  const add = (when: unknown, action: SelectionAction) => { if (when) actions.push(action); };
  add(state.openStackId || state.openFolderId, { id: "back", icon: "back", label: state.openStackId ? "Close stack" : state.spaceFolderId ? "Back to board" : "Close folder", run: () => board.back(), container: true });
  add(handlers.open && (selected.length === 1 || closedStack), { id: "open", icon: "open", label: "Open", run: () => handlers.open!(selected[0].id) });
  add(!state.spaceFolderId && (state.openFolderId || selected.length === 1 && isFolder(selected[0])), { id: "space", icon: "space", label: "Open as space", run: () => board.enterFolder(state.openFolderId ?? selected[0].id), container: true });
  add(selected.length >= 2 && !closedStack && selected.every(item => !isFolder(item) && item.folderId === selected[0].folderId), { id: "stack", icon: "stack", label: "Stack selected", run: () => board.stack([...state.selectedIds]), container: true });
  add(stack, { id: "unstack", icon: "unstack", label: "Unstack", run: () => board.unstack(stack!), container: true });
  add(selected.length > 0 && selected.every(item => !isFolder(item) && !item.folderId), { id: "folder", icon: "folder", label: "Folder from selection", run: () => board.createFolder([...state.selectedIds]), container: true });
  add(selected.some(item => item.folderId), { id: "move-out", icon: "up", label: "Move out", container: true, run: () => {
    const layout = layoutBoard(state.document, state.openFolderId, state.openStackId, state.spaceFolderId);
    const ids = selected.filter(item => item.folderId).map(item => item.id);
    board.detach(ids, Object.fromEntries(ids.map(id => [id, layout.get(id)!])), true);
  } });
  add(selected.length > 1 || selected.some(item => item.stackId), { id: "grid", icon: "grid", label: "Arrange in grid", run: () => board.arrangeGrid() });
  add(selected.length, { id: "duplicate", icon: "duplicate", label: "Duplicate", run: () => board.duplicate() });
  add(handlers.unpack && selected.length && selected.every(isFolder), { id: "unpack", icon: "unstack", label: selected.length > 1 ? "Unpack folders" : "Unpack folder", run: () => handlers.unpack!() });
  add(selected.length && handlers.remove, { id: "delete", icon: "delete", label: "Delete", run: () => handlers.remove!() });
  return actions;
}
