import { ActionButton } from "./ActionButton.js";
import { selectionActions } from "./actions.js";
import { useBoard, useBoardSnapshot } from "./context.js";
import type { ItemComponentProps } from "./Board.js";

/** Optional tint for the default folder shell: `data.color` as a hex string (anything else is ignored). */
export function folderTint(data: unknown): string | undefined {
  const color = data && typeof data === "object" && !Array.isArray(data) ? (data as { color?: unknown }).color : undefined;
  return typeof color === "string" && /^#[0-9a-f]{3,8}$/i.test(color) ? color : undefined;
}
/** Optional default shell; applications may register their own folder content instead. */
export function FolderCard({ item }: ItemComponentProps) {
  const state = useBoardSnapshot();
  const title = item.data && typeof item.data === "object" && !Array.isArray(item.data) && typeof item.data.title === "string" ? item.data.title : "Folder";
  const count = state.document.items.filter(child => child.folderId === item.id).length;
  const tint = folderTint(item.data);
  return <div className="fboard-folder-shell" style={tint ? { "--folder-tint": tint } as React.CSSProperties : undefined}>
    <div className="fboard-folder-lid" data-tinted={tint ? "" : undefined}><span className="fboard-folder-label">{title}</span><span className="fboard-folder-count">{count} {count === 1 ? "item" : "items"}</span></div>
  </div>;
}
/** Opt-in controls backed by the same commands as pointer/keyboard interactions: the container subset of the selection actions. */
export function ContainerControls({ inline = false }: { inline?: boolean }) {
  const board = useBoard(), state = useBoardSnapshot();
  return <div className={inline ? "fboard-container-inline" : "fboard-container-controls"} aria-label="Container controls">
    {selectionActions(board, state).filter(action => action.container).map(action => <ActionButton key={action.id} icon={action.icon} label={action.label} onClick={action.run} />)}
  </div>;
}
