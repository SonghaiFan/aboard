import { ActionButton } from "./ActionButton.js";
import { selectionActions } from "./actions.js";
import { createPortal } from "react-dom";
import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { isFolder, type Point, type BoardItem } from "../core/index.js";
import { SurfaceContext, useBoard, useBoardSnapshot } from "./context.js";
export interface CreationOption {
  label: string;
  shortcut?: string;
  template: Omit<BoardItem, "id" | "x" | "y" | "folderId" | "stackId">;
  open?: boolean;
}
/** Optional application-configured creation and selection actions. */
/**
 * `actionsHost` optionally relocates the selection toolbar into an application-owned element.
 * `primary` limits the selection toolbar to those action ids and adds a "More" button that opens the full list (the same list as the context menu).
 * `menuHeader` is rendered at the top of the item context menu (for example the selection's colors).
 * `confirmFolderDelete: false` deletes folders straight away; pair it with an undo affordance (see the surface's `onRemove`).
 */
export function ObjectControls({ creation = [], doubleClickCreate, actionsHost, primary, confirmFolderDelete = true, menuHeader }: { creation?: readonly CreationOption[]; doubleClickCreate?: string; actionsHost?: HTMLElement | null; primary?: readonly string[]; confirmFolderDelete?: boolean; menuHeader?: ReactNode }) {
  const board = useBoard(), state = useBoardSnapshot(), surface = useContext(SurfaceContext);
  const [menu, setMenu] = useState<{ x: number; y: number; point: Point; itemId?: string; above?: boolean } | null>(null);
  const menuNode = useRef<HTMLDivElement>(null);
  const [pendingEdit, setPendingEdit] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false), [error, setError] = useState("");
  const selected = state.document.items.filter(item => state.selectedIds.includes(item.id));
  const run = (action: () => void) => { try { action(); setError(""); } catch (e) { setError(e instanceof Error ? e.message : "Operation failed"); } };
  const create = (option: CreationOption, point?: Point) => run(() => {
    if (!surface) return;
    const id = board.create(option.template, point ?? surface.worldPoint());
    if (option.open) { board.openPreview(id); setPendingEdit(id); }
    else surface.element.focus({ preventScroll: true });
  });
  const moveOut = () => { const action = actions.find(action => action.id === "move-out"); if (action) run(action.run); };
  const group = () => run(() => { if (selected.length) board.createFolder([...state.selectedIds]); });
  const dismissMenu = () => { setMenu(null); surface?.element.focus({ preventScroll: true }); };
  const menuAction = (action: () => void) => { dismissMenu(); run(action); };
  useLayoutEffect(() => {
    const node = menuNode.current; if (!menu || !node) return;
    node.showPopover();
    const rect = node.getBoundingClientRect();
    node.style.left = `${Math.max(8, Math.min(menu.x, innerWidth - rect.width - 8))}px`;
    node.style.top = `${Math.max(8, menu.above ? menu.y - rect.height - 8 : Math.min(menu.y, innerHeight - rect.height - 8))}px`;
    node.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
    return () => { if (node.isConnected && node.matches(":popover-open")) node.hidePopover(); };
  }, [menu]);
  useEffect(() => {
    if (!surface) return;
    const viewport = surface.element;
    const editable = (target: EventTarget | null) => target instanceof Element && !!target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),button,a');
    const context = (event: MouseEvent) => {
      if (board.getSnapshot().previewId || editable(event.target)) return;
      const id = (event.target as Element).closest<HTMLElement>("[data-board-item]")?.dataset.boardItem;
      if (!id && !creation.length) return;
      event.preventDefault();
      if (id && !state.selectedIds.includes(id)) {
        const item = state.document.items.find(item => item.id === id)!;
        board.selectMany(item.stackId && item.stackId !== state.openStackId ? state.document.items.filter(other => other.stackId === item.stackId).map(other => other.id) : [id]);
      } else if (!id) board.select(null);
      setDeleting(false); setMenu({ x: event.clientX, y: event.clientY, point: surface.worldPoint({ x: event.clientX, y: event.clientY }), itemId: id });
    };
    const double = (event: MouseEvent) => {
      if (board.getSnapshot().previewId || editable(event.target) || (event.target as Element).closest("[data-board-item]") || viewport.dataset.tool === "hand") return;
      const option = creation.find(option => option.label === doubleClickCreate);
      if (option) { event.preventDefault(); create(option, surface.worldPoint({ x: event.clientX, y: event.clientY })); }
    };
    const outside = (event: PointerEvent) => { if (!menuNode.current?.contains(event.target as Node)) setMenu(null); };
    const hide = () => setMenu(null);
    viewport.addEventListener("contextmenu", context); viewport.addEventListener("dblclick", double);
    window.addEventListener("pointerdown", outside, true); window.addEventListener("blur", hide); window.addEventListener("resize", hide); window.addEventListener("scroll", hide, true);
    return () => { viewport.removeEventListener("contextmenu", context); viewport.removeEventListener("dblclick", double); window.removeEventListener("pointerdown", outside, true); window.removeEventListener("blur", hide); window.removeEventListener("resize", hide); window.removeEventListener("scroll", hide, true); };
  });
  useEffect(() => {
    if (!pendingEdit || !surface) return;
    const frame = requestAnimationFrame(() => {
      if (board.getSnapshot().previewId === pendingEdit) {
        const node = [...surface.element.querySelectorAll<HTMLElement>("[data-board-item]")].find(node => node.dataset.boardItem === pendingEdit);
        node?.querySelector("[data-board-text-body]")?.dispatchEvent(new Event("fboard-edit"));
      }
      setPendingEdit(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [pendingEdit, surface]);
  const requestRemove = () => confirmFolderDelete && selected.some(isFolder) ? setDeleting(true) : remove("delete");
  const actions = selectionActions(board, state, { open: id => surface?.openItem(id), remove: requestRemove, unpack: () => remove("release") });
  // `primary` applies to a selection; with nothing selected the toolbar only carries the open container's own actions.
  const shown = primary && selected.length ? actions.filter(action => primary.includes(action.id)) : actions;
  const overflow = !!primary && !!selected.length && actions.some(action => !primary.includes(action.id));
  const container = state.openStackId ? null : state.document.items.find(item => item.id === state.openFolderId);
  const containerTitle = state.openStackId ? "Stack" : container?.data && typeof container.data === "object" && !Array.isArray(container.data) && typeof container.data.title === "string" ? container.data.title : "Folder";
  const remove = (mode: "release" | "delete") => run(() => { surface ? surface.remove([...state.selectedIds], mode) : board.remove([...state.selectedIds], mode); setDeleting(false); surface?.element.focus({ preventScroll: true }); });
  useEffect(() => {
    if (!surface) return;
    const root = surface.element.parentElement!;
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || (event.target as Element).closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])')) return;
      if (menu && event.key === "Escape") { event.preventDefault(); event.stopPropagation(); dismissMenu(); return; }
      if (menu) return;
      if (event.key === "Escape" && deleting) { event.preventDefault(); event.stopPropagation(); setDeleting(false); surface.element.focus(); return; }
      if (state.previewId) return;
      if (["Delete", "Backspace"].includes(event.key)) { event.preventDefault(); requestRemove(); }
      else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "g") { event.preventDefault(); run(() => board.arrangeGrid()); }
      else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "d") {
        event.preventDefault(); if (event.shiftKey) moveOut(); else if (selected.length) group(); else { const folder = creation.find(option => option.template.kind === "folder"); if (folder) create(folder); }
      }
      else if (!event.metaKey && !event.ctrlKey && !event.altKey) {
        const option = creation.find(option => option.shortcut?.toLowerCase() === event.key.toLowerCase());
        if (option) { event.preventDefault(); create(option); }
      }
    };
    root.addEventListener("keydown", key, true); return () => root.removeEventListener("keydown", key, true);
  });
  useEffect(() => { setDeleting(false); }, [state.selectedIds.join("|"), state.previewId]);
  return <div className="fboard-object-controls" data-board-interactive>
    {!!creation.length && <button className="fboard-add-control" type="button" aria-label="Add item" title="Add item" onClick={event => {
      if (menu) { dismissMenu(); return; }
      const rect = event.currentTarget.getBoundingClientRect();
      setMenu({ x: rect.right - 180, y: rect.bottom + 8, point: surface?.worldPoint() ?? { x: 0, y: 0 } });
    }}>+</button>}
    {(!!selected.length || state.openStackId || state.openFolderId) && !state.previewId && (actions => actionsHost ? createPortal(actions, actionsHost) : actions)(<div className="fboard-object-actions" role="toolbar" aria-label="Selection actions">
      {shown.map(action => !selected.length && action.id === "back"
        ? <button key={action.id} type="button" className="fboard-crumb" aria-label={action.label} title={action.label} onClick={() => run(action.run)}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 5l-7 7 7 7" /></svg><span>{containerTitle}</span></button>
        : <ActionButton key={action.id} icon={action.icon} label={action.label} onClick={() => run(action.run)} />)}
      {overflow && <ActionButton icon="more" label="More actions" aria-haspopup="menu" aria-expanded={!!menu} onClick={event => {
        if (menu) { dismissMenu(); return; }
        const rect = event.currentTarget.getBoundingClientRect();
        setMenu({ x: rect.left + rect.width / 2 - 90, y: rect.top, point: surface?.worldPoint() ?? { x: 0, y: 0 }, itemId: selected[0].id, above: true });
      }} />}
    </div>)}
    {deleting && <div className="fboard-delete-options" role="dialog" aria-label="Delete folder options">
      <button autoFocus onClick={() => remove("release")}>Remove folder, keep contents</button>
      <button onClick={() => remove("delete")}>Delete folder and contents</button>
      <button onClick={() => setDeleting(false)} aria-label="Cancel deletion">Cancel</button>
    </div>}
    {menu && <div ref={menuNode} popover="manual" className="fboard-context-menu" role="menu" aria-label="Board actions" onKeyDown={event => {
      if (["ArrowDown", "ArrowUp", "Home", "End", "Tab"].includes(event.key)) {
        event.preventDefault(); event.stopPropagation();
        const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")], index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (index + (event.key === "ArrowUp" || event.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
        buttons[next]?.focus();
      }
    }}>
      {menu.itemId ? <>
        {menuHeader && <div className="fboard-context-menu-header">{menuHeader}</div>}
        {actions.map(action => <button role="menuitem" key={action.id} onClick={() => menuAction(action.run)}>{action.label}</button>)}
      </>
       : creation.map(option => <button role="menuitem" key={option.label} disabled={!!state.openFolderId && option.template.kind === "folder"} onClick={() => menuAction(() => create(option, menu.point))}>{option.label}</button>)}
    </div>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
