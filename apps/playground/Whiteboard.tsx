import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { RichTextCard, RichImageCard } from "@franklin-board/react/rich-text";
import { Board, CameraControls, DOCUMENT_SIZE, EditableText, ImageImport, ObjectControls, createBoardStore, defineItemType, useBoard, useBoardCamera, useBoardSnapshot, validateDocument,
  type BoardCommit, type BoardDocument, type CreationOption, type ItemComponentProps } from "@franklin-board/react";
import "@franklin-board/react/styles.css";
import "./whiteboard.css";

const KEY = "franklin-whiteboard-v1", SAVED = "Saved in this browser";
/** `tone` picks a grey from the palette; `color` is kept for boards saved by earlier versions. */
type StickyData = { text: string; tone?: number; color?: string };
function StickyCard({ item }: ItemComponentProps<StickyData>) {
  const { tone, color } = item.data;
  return <article className="wb-sticky" style={tone === undefined ? { background: color } : { background: `var(--tone-${Math.min(Math.max(0, tone), 5)})` }}>
    <EditableText itemId={item.id} field="text" multiline label="Note" placeholder="Write something…" /></article>;
}
const itemTypes = {
  sticky: defineItemType({ component: StickyCard, editable: true }),
  text: defineItemType({ component: RichTextCard, editable: true, preview: true, resizable: false }),
  image: defineItemType({ component: RichImageCard, preview: true, lockAspectRatio: true }),
};
const note = (id: string, x: number, y: number, tone: number, text: string) => ({ id, type: "sticky", x, y, width: 210, height: 170, data: { text, tone } });
const starter: BoardDocument = { version: 1, items: [
  note("hello", 140, 150, 0, "A free whiteboard.\n\nNo account. No sign-in."),
  note("add", 400, 120, 1, "Double-click anywhere to add a note.\n\nS, N, F: note, document, folder."),
  note("drop", 660, 180, 0, "Drop or paste images onto the board."),
  note("keep", 280, 360, 1, "Saved in this browser. Download a backup any time."),
] };
const templates = {
  note: { type: "sticky", width: 210, height: 170, data: { text: "", tone: 0 } },
  document: { type: "text", ...DOCUMENT_SIZE, data: { title: "Untitled", text: "" } },
  folder: { type: "folder", kind: "folder", width: 240, height: 170, data: { title: "Folder" } },
} as const;
const creation: readonly CreationOption[] = [
  { label: "Note", shortcut: "s", template: templates.note },
  { label: "Document", shortcut: "n", open: true, template: templates.document },
  { label: "Folder", shortcut: "f", template: templates.folder },
];
function Chrome({ status, notify }: { status: string; notify: (message: string) => void }) {
  const board = useBoard(), state = useBoardSnapshot(), camera = useBoardCamera(), file = useRef<HTMLInputElement>(null);
  const add = (kind: keyof typeof templates) => {
    const { x, y, zoom } = camera?.getCamera() ?? { x: 0, y: 0, zoom: 1 }, count = state.document.items.length % 6;
    const id = board.create(templates[kind], { x: (innerWidth / 2 - x) / zoom - 105 + count * 22, y: (innerHeight / 2 - y) / zoom - 95 + count * 22 });
    board.select(id);
    if (kind === "document") board.openPreview(id);
    requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector(`[data-board-item="${id}"] [data-board-text-body]`)?.dispatchEvent(new Event("fboard-edit"))));
  };
  const backup = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(state.document)], { type: "application/json" })), link = Object.assign(document.createElement("a"), { href: url, download: "franklin-board.json" });
    link.click(); URL.revokeObjectURL(url); notify("Backup downloaded");
  };
  const open = async (selected: File | undefined) => {
    if (!selected) return;
    try { board.load(validateDocument(JSON.parse(await selected.text()))); notify("Board opened"); } catch { notify("That file is not a Franklin board"); }
  };
  return <>
    <div className="wb-top">
      <a className="wb-brand" href="/" aria-label="Franklin — free online whiteboard"><span className="wb-logo" role="img" aria-label="Franklin" /></a>
      <div className="wb-links" role="toolbar" aria-label="Board">
        <button type="button" disabled={!state.canUndo} onClick={() => board.undo()}>Undo</button>
        <button type="button" disabled={!state.canRedo} onClick={() => board.redo()}>Redo</button>
        <button type="button" onClick={backup}>Backup</button>
        <button type="button" onClick={() => file.current?.click()}>Open</button>
        <input ref={file} type="file" accept="application/json,.json" hidden aria-label="Open backup file" onChange={event => { void open(event.target.files?.[0]); event.target.value = ""; }} />
      </div>
    </div>
    <nav className="wb-dock" aria-label="Add to board">
      <button type="button" onClick={() => add("note")}>Note</button>
      <button type="button" onClick={() => add("document")}>Document</button>
      <button type="button" onClick={() => add("folder")}>Folder</button>
      <ImageImport label="Image" />
    </nav>
    <p className="wb-status" role="status">{status}</p>
  </>;
}
function readSaved(key: string): { document: BoardDocument; status: string } {
  try { const saved = localStorage.getItem(key); return { document: saved ? validateDocument(JSON.parse(saved)) : starter, status: SAVED }; }
  catch { return { document: starter, status: "Could not read your saved board" }; }
}
export interface WhiteboardProps {
  /** Seed the board instead of restoring it; used by the dev-only stress mode. */
  initialDocument?: BoardDocument;
  storageKey?: string;
  /** Called after every save attempt with its cost. */
  onSave?: (timing: { stringify: number; setItem: number; bytes: number; ok: boolean }) => void;
  children?: ReactNode;
}
export function Whiteboard({ initialDocument, storageKey = KEY, onSave, children }: WhiteboardProps = {}) {
  const [loaded] = useState(() => initialDocument ? { document: initialDocument, status: SAVED } : readSaved(storageKey)), [store] = useState(() => createBoardStore(loaded.document));
  const [status, setStatus] = useState(loaded.status), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const notify = useCallback((message: string) => { setStatus(message); clearTimeout(timer.current); timer.current = setTimeout(() => setStatus(SAVED), 2600); }, []);
  const save = useCallback((event: BoardCommit) => {
    let start = performance.now(), stringify = 0, json = "";
    try {
      json = JSON.stringify(event.document); stringify = performance.now() - start; start = performance.now();
      localStorage.setItem(storageKey, json); if (event.source !== "external") setStatus(SAVED);
      onSave?.({ stringify, setItem: performance.now() - start, bytes: json.length, ok: true });
    } catch {
      setStatus("Browser storage is full — download a backup");
      onSave?.({ stringify, setItem: performance.now() - start, bytes: json.length, ok: false });
    }
  }, [storageKey, onSave]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return <div className="wb">
    <Board store={store} itemTypes={itemTypes} onCommit={save} label="Whiteboard">
      <ObjectControls creation={creation} doubleClickCreate="Note" />
      <CameraControls />
      <Chrome status={status} notify={notify} />
      {children}
    </Board>
  </div>;
}
