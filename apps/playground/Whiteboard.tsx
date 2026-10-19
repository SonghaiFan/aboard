import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { RichTextCard, RichImageCard } from "@franklin-board/react/rich-text";
import { Board, CameraControls, DOCUMENT_SIZE, EditableText, ImageImport, ObjectControls, createBoardStore, defineItemType, useBoard, useBoardCamera, useBoardSnapshot, validateDocument,
  type BoardCommit, type BoardDocument, type CreationOption, type ItemComponentProps } from "@franklin-board/react";
import "@franklin-board/react/styles.css";
import "./whiteboard.css";

const KEY = "franklin-whiteboard-v1", THEME_KEY = "franklin-whiteboard-theme";
const TONES = [0, 1, 2, 3, 4, 5];
const THEMES = [["macaron", "Macaron — pastel glass"], ["mono", "Mono — cold monochrome"], ["rams", "Rams — warm grey, Braun orange"]] as const;
type Theme = (typeof THEMES)[number][0];
/** `tone` indexes the theme palette; `color` is kept for boards saved by earlier versions. */
type StickyData = { text: string; tone?: number; color?: string };
const isSticky = (data: unknown): data is StickyData => !!data && typeof data === "object" && typeof (data as StickyData).text === "string";
const toneOf = (data: StickyData) => data.tone === undefined ? undefined : TONES.includes(data.tone) ? data.tone : 0;
function StickyCard({ item }: ItemComponentProps<StickyData>) {
  const tone = toneOf(item.data);
  return <article className="wb-sticky" style={tone === undefined ? { background: item.data.color } : { background: `var(--tone-${tone})`, color: `var(--tone-ink-${tone}, var(--board-ink))` }}><EditableText itemId={item.id} field="text" multiline label="Sticky note" placeholder="Write something…" /></article>;
}
const itemTypes = {
  sticky: defineItemType({ component: StickyCard, editable: true }),
  text: defineItemType({ component: RichTextCard, editable: true, preview: true, resizable: false }),
  image: defineItemType({ component: RichImageCard, preview: true, lockAspectRatio: true }),
};
const sticky = (id: string, x: number, y: number, tone: number, text: string) => ({ id, type: "sticky", x, y, width: 210, height: 190, data: { text, tone } });
const starter: BoardDocument = { version: 1, items: [
  sticky("hello", 120, 140, 0, "Hello. This is a free whiteboard.\n\nNo account, no sign-in."),
  sticky("add", 380, 100, 2, "Double-click anywhere to add a sticky.\n\nPress S, N or F for sticky, document, folder."),
  sticky("drop", 640, 170, 3, "Drop or paste images onto the board.\n\nShift-click or drag to select several."),
  sticky("keep", 260, 360, 5, "Everything is saved in this browser. Export a backup any time."),
] };
const templates = {
  sticky: { type: "sticky", width: 210, height: 190, data: { text: "", tone: 0 } },
  document: { type: "text", ...DOCUMENT_SIZE, data: { title: "Untitled", text: "" } },
  folder: { type: "folder", kind: "folder", width: 240, height: 170, data: { title: "Folder" } },
} as const;
const creation: readonly CreationOption[] = [
  { label: "Sticky note", shortcut: "s", template: templates.sticky },
  { label: "Document", shortcut: "n", open: true, template: templates.document },
  { label: "Folder", shortcut: "f", template: templates.folder },
];
const glyph = {
  sticky: "M4 4h16v10l-6 6H4z M14 20v-6h6",
  document: "M6 3h9l4 4v14H6z M14 3v5h5 M9 12h6 M9 16h6",
  folder: "M3 7V4h7l3 3h8v13H3z",
  image: "M3 4h18v16H3z M3 16l6-6 5 4 3-3 4 5 M7 7h1",
  undo: "M8 5l-5 5 5 5 M3 10h10a6 6 0 0 1 0 12",
  redo: "M16 5l5 5-5 5 M21 10H11a6 6 0 0 0 0 12",
  export: "M12 3v12 M7 10l5 5 5-5 M4 20h16",
  import: "M12 15V3 M7 8l5-5 5 5 M4 20h16",
  clear: "M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15",
};
function Glyph({ name }: { name: keyof typeof glyph }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={glyph[name]} /></svg>;
}
function Tool({ icon, label, onClick, disabled, children }: { icon: keyof typeof glyph; label: string; onClick: () => void; disabled?: boolean; children?: ReactNode }) {
  return <button type="button" className="wb-tool" onClick={onClick} disabled={disabled} aria-label={label} title={label}><Glyph name={icon} />{children ?? <span>{label}</span>}</button>;
}
/** The dot grid follows the camera; it lives behind the viewport inside the board. */
function DotGrid() {
  const camera = useBoardCamera(), node = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!camera || !node.current) return;
    const paint = () => { const { x, y, zoom } = camera.getCamera(), style = node.current!.style; style.setProperty("--gx", `${x}px`); style.setProperty("--gy", `${y}px`); style.setProperty("--gz", String(zoom)); };
    paint(); return camera.subscribeCamera(paint);
  }, [camera]);
  return <div ref={node} className="wb-grid" aria-hidden="true" />;
}
function Chrome({ status, notify, theme, setTheme }: { status: string; notify: (message: string) => void; theme: Theme; setTheme: (theme: Theme) => void }) {
  const board = useBoard(), state = useBoardSnapshot(), camera = useBoardCamera(), file = useRef<HTMLInputElement>(null);
  const stickies = state.document.items.filter(item => state.selectedIds.includes(item.id) && item.type === "sticky");
  const add = (kind: keyof typeof templates) => {
    const { x, y, zoom } = camera?.getCamera() ?? { x: 0, y: 0, zoom: 1 }, count = state.document.items.length % 6;
    const point = { x: (innerWidth / 2 - x) / zoom - 105 + count * 22, y: (innerHeight / 2 - y) / zoom - 95 + count * 22 };
    const template = kind === "sticky" ? { ...templates.sticky, data: { text: "", tone: state.document.items.filter(item => item.type === "sticky").length % TONES.length } } : templates[kind];
    const id = board.create(template, point);
    board.select(id);
    if (kind === "document") board.openPreview(id);
    requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector(`[data-board-item="${id}"] [data-board-text-body]`)?.dispatchEvent(new Event("fboard-edit"))));
  };
  const exportBoard = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(state.document)], { type: "application/json" })), link = Object.assign(document.createElement("a"), { href: url, download: "franklin-board.json" });
    link.click(); URL.revokeObjectURL(url); notify("Backup downloaded");
  };
  const importBoard = async (selected: File | undefined) => {
    if (!selected) return;
    try { board.load(validateDocument(JSON.parse(await selected.text()))); notify("Board opened"); } catch { notify("That file is not a Franklin board"); }
  };
  const clear = () => { if (confirm("Clear this board? Export a backup first if you want to keep it.")) { board.load({ version: 1, items: [] }); notify("Board cleared"); } };
  return <>
    <DotGrid />
    <header className="wb-top">
      <a className="wb-brand wb-glass" href="/" aria-label="Franklin — free online whiteboard"><span className="wb-logo" role="img" aria-label="Franklin" /></a>
      <div className="wb-glass wb-actions" role="toolbar" aria-label="Board">
        <div className="wb-themes" role="group" aria-label="Theme">{THEMES.map(([name, label]) => <button key={name} type="button" data-pick={name} aria-label={label} title={label} aria-pressed={theme === name} onClick={() => setTheme(name)} />)}</div>
        <i aria-hidden="true" />
        <Tool icon="undo" label="Undo" disabled={!state.canUndo} onClick={() => board.undo()}><span className="wb-sr">Undo</span></Tool>
        <Tool icon="redo" label="Redo" disabled={!state.canRedo} onClick={() => board.redo()}><span className="wb-sr">Redo</span></Tool>
        <i aria-hidden="true" />
        <Tool icon="export" label="Download backup" onClick={exportBoard}><span className="wb-sr">Download backup</span></Tool>
        <Tool icon="import" label="Open backup" onClick={() => file.current?.click()}><span className="wb-sr">Open backup</span></Tool>
        <Tool icon="clear" label="Clear board" onClick={clear}><span className="wb-sr">Clear board</span></Tool>
        <input ref={file} type="file" accept="application/json,.json" hidden aria-label="Open backup file" onChange={event => { void importBoard(event.target.files?.[0]); event.target.value = ""; }} />
      </div>
    </header>
    {stickies.length > 0 && !state.previewId && <div className="wb-glass wb-swatches" role="toolbar" aria-label="Sticky colour">
      {TONES.map(tone => <button key={tone} type="button" aria-label={`Colour ${tone + 1}`} aria-pressed={stickies.every(item => isSticky(item.data) && toneOf(item.data) === tone)} style={{ background: `var(--tone-${tone})` }}
        onClick={() => board.transaction("Sticky colour", draft => { for (const item of draft.items) if (stickies.some(sticky => sticky.id === item.id) && isSticky(item.data)) { item.data.tone = tone; delete item.data.color; } })} />)}
    </div>}
    <nav className="wb-glass wb-dock" aria-label="Add to board">
      <Tool icon="sticky" label="Sticky" onClick={() => add("sticky")} />
      <Tool icon="document" label="Document" onClick={() => add("document")} />
      <Tool icon="folder" label="Folder" onClick={() => add("folder")} />
      <ImageImport label="Image" />
    </nav>
    <p className="wb-status wb-glass" role="status">{status}</p>
  </>;
}
function readSaved(): { document: BoardDocument; status: string } {
  try { const saved = localStorage.getItem(KEY); return saved ? { document: validateDocument(JSON.parse(saved)), status: "Saved in this browser" } : { document: starter, status: "Saved in this browser" }; }
  catch { return { document: starter, status: "Could not read your saved board" }; }
}
export function Whiteboard() {
  const [loaded] = useState(readSaved), [store] = useState(() => createBoardStore(loaded.document));
  const [theme, setThemeState] = useState<Theme>(() => { try { const saved = localStorage.getItem(THEME_KEY); return THEMES.some(([name]) => name === saved) ? saved as Theme : "macaron"; } catch { return "macaron"; } });
  const setTheme = useCallback((next: Theme) => { setThemeState(next); try { localStorage.setItem(THEME_KEY, next); } catch { /* theme is a convenience */ } }, []);
  const [status, setStatus] = useState(loaded.status), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const notify = useCallback((message: string) => { setStatus(message); clearTimeout(timer.current); timer.current = setTimeout(() => setStatus("Saved in this browser"), 2600); }, []);
  const save = useCallback((event: BoardCommit) => {
    try { localStorage.setItem(KEY, JSON.stringify(event.document)); if (event.source !== "external") setStatus("Saved in this browser"); }
    catch { setStatus("Browser storage is full — download a backup"); }
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return <div className="wb" data-theme={theme}>
    <Board store={store} itemTypes={itemTypes} onCommit={save} label="Whiteboard">
      <ObjectControls creation={creation} doubleClickCreate="Sticky note" />
      <CameraControls />
      <Chrome status={status} notify={notify} theme={theme} setTheme={setTheme} />
    </Board>
  </div>;
}
