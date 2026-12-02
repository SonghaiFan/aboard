import { RichTextCard, RichImageCard } from "@franklin-board/react/rich-text";
import { StrictMode, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { ActionButton, CameraControls, ObjectControls, type CreationOption, DOCUMENT_SIZE, TextCard, ImageCard, ImageImport, EditableText, type ImageData, type TextData, ContainerControls, Board, createBoardStore, defineItemType, useBoard, useBoardSnapshot, validateDocument, type BoardCommit, type BoardDocument, type ItemComponentProps } from "@franklin-board/react";
import "@franklin-board/react/styles.css";
import "./style.css";
import { TaskExample } from "./TaskExample.js";
import { StandaloneExample } from "./Standalone.js";
import { Whiteboard } from "./Whiteboard.js";
import { boardOfPage } from "./whiteboard-shared.js";

type CardData = { title: string; description: string; number: string };
function IdeaCard({ item }: ItemComponentProps<CardData>) {
  const [count, setCount] = useState(0);
  return <article className="idea-card"><span className="card-number">{item.data.number}</span><h2>{item.data.title}</h2><p>{item.data.description}</p>
    <button className="counter" onClick={() => setCount(value => value + 1)} aria-label={`Keep ${item.data.title}`}>Keep <span>{count}</span></button>
  </article>;
}
const itemTypes = { idea: defineItemType({ component: IdeaCard }) };
const initial: BoardDocument = { version: 1, items: [
  { id: "collect", type: "idea", x: 48, y: 96, width: 236, height: 208, data: { number: "01 / COLLECT", title: "A place to begin.", description: "A thought, a picture, a small possibility. Bring it into view." } },
  { id: "connect", type: "idea", x: 360, y: 168, width: 236, height: 208, data: { number: "02 / CONNECT", title: "Find the alignment.", description: "Drag this card toward another edge. Let the guide bring it home." } },
  { id: "keep", type: "idea", x: 672, y: 96, width: 236, height: 208, data: { number: "03 / KEEP", title: "Keep your place.", description: "The card stays itself. Its local state travels with every move." } },
] };
const storageKey = "franklin-library-playground-v1";
function readSaved(): { document: BoardDocument; status: string } {
  try { const saved = localStorage.getItem(storageKey); return { document: saved ? validateDocument(JSON.parse(saved)) : initial, status: saved ? "Restored on this device" : "Ready to explore" }; }
  catch { return { document: initial, status: "Could not restore saved board. Original data was kept." }; }
}
function Toolbar() {
  const board = useBoard(), state = useBoardSnapshot();
  return <div className="board-toolbar"><ActionButton icon="undo" label="Undo" disabled={!state.canUndo} onClick={() => board.undo()} /><ActionButton icon="redo" label="Redo" disabled={!state.canRedo} onClick={() => board.redo()} /></div>;
}
const containerInitial: BoardDocument = { version: 1, items: [
  { id: "folder", type: "folder", kind: "folder", x: 150, y: 390, width: 240, height: 170, data: { title: "Small discoveries" } },
  { id: "inside-a", type: "idea", folderId: "folder", x: 0, y: 0, width: 190, height: 180, data: { number: "A / ORIGINAL", title: "A quiet detail.", description: "Open the folder. Pull beyond its bounds to take this with you." } },
  { id: "inside-b", type: "idea", folderId: "folder", x: 220, y: 0, width: 190, height: 180, data: { number: "B / ORIGINAL", title: "Worth keeping.", description: "Your count stays here through every opening and closing." } },
  { id: "loose", type: "idea", x: 560, y: 70, width: 210, height: 190, data: { number: "C / LOOSE", title: "Find a home.", description: "Pause over the folder, then release to file this card." } },
  { id: "stack-a", type: "idea", stackId: "sample-stack", x: 650, y: 330, width: 210, height: 190, data: { number: "D / STACK", title: "One thread.", description: "A short pull returns. Hold and pull to detach." } },
  { id: "stack-b", type: "idea", stackId: "sample-stack", x: 670, y: 350, width: 210, height: 190, data: { number: "E / STACK", title: "Another thread.", description: "Open the stack to see both originals." } },
] };
function ContainerExample() {
  const [store] = useState(() => {
    try { const saved = localStorage.getItem("franklin-containers-v1"); return createBoardStore(saved ? validateDocument(JSON.parse(saved)) : containerInitial); }
    catch { return createBoardStore(containerInitial); }
  });
  const [status, setStatus] = useState("Ready to arrange");
  const save = useCallback((event: BoardCommit) => {
    if (event.source === "external") return;
    try { localStorage.setItem("franklin-containers-v1", JSON.stringify(event.document)); setStatus("Saved on this device"); }
    catch { setStatus("Save failed — your board remains in this page"); }
  }, []);
  return <section id="containers" className="workspace container-example"><div className="workspace-heading"><span>02 — FOLDERS & STACKS</span><span role="status">{status}</span></div>
    <div className="container-board"><Board store={store} itemTypes={itemTypes} onCommit={save} label="Container board"><Toolbar /><ObjectControls /><CameraControls /></Board></div>
    <div className="workspace-footer"><span>Click to open · Esc closes one level · Shift-click to select · Hold over a card to stack</span>
      <button onClick={() => { store.load(containerInitial); setStatus("Example restored in this page"); }}>Restore container example</button></div></section>;
}
const contentTypes = {
  text: defineItemType({ component: RichTextCard, editable: true, preview: true, resizable: false }),
  image: defineItemType({ component: RichImageCard, preview: true, lockAspectRatio: true }),
};
const contentInitial: BoardDocument = { version: 1, items: [
  { id: "writing", type: "text", x: 60, y: 90, ...DOCUMENT_SIZE, data: { title: "A thought, still forming.", text: "Double-click to write here. Your words stay in the same card.\n\nEscape finishes editing; Undo restores the whole edit." } },
  { id: "media-folder", type: "folder", kind: "folder", x: 450, y: 330, width: 240, height: 170, data: { title: "Collected images" } },
] };
const contentCreation: readonly CreationOption[] = [
  { label: "New document", shortcut: "n", open: true, template: { type: "text", ...DOCUMENT_SIZE, data: { title: "Untitled", text: "" } } },
  { label: "New folder", shortcut: "f", template: { type: "folder", kind: "folder", width: 240, height: 170, data: { title: "Untitled folder" } } },
];
function ContentExample() {
  const [mounted, setMounted] = useState(true);
  const [store] = useState(() => {
    try { const saved = localStorage.getItem("franklin-content-v1"); const document = saved ? validateDocument(JSON.parse(saved)) : contentInitial;
      return createBoardStore({ ...document, items: document.items.map(item => item.type === "text" ? { ...item, ...DOCUMENT_SIZE } : item) }); }
    catch { return createBoardStore(contentInitial); }
  });
  const [status, setStatus] = useState("Ready to write");
  const save = useCallback((event: BoardCommit) => {
    if (event.source === "external") return;
    try { localStorage.setItem("franklin-content-v1", JSON.stringify(event.document)); setStatus("Saved on this device"); }
    catch { setStatus("Save failed — your board remains in this page"); }
  }, []);
  return <section id="content" className="workspace content-example"><div className="workspace-heading"><span>03 — WORDS & IMAGES</span><span role="status">{status}</span></div>
    <div className="content-board">{mounted ? <Board store={store} itemTypes={contentTypes} onCommit={save} label="Content board"><Toolbar /><ImageImport /><ObjectControls creation={contentCreation} doubleClickCreate="New document" /><CameraControls /></Board> : <div className="empty">Content board released.</div>}</div>
    <div className="workspace-footer"><span>Double-click to open · Scroll to read · Ctrl/⌘ + wheel zooms images · Escape returns</span><button onClick={() => setMounted(value => !value)}>{mounted ? "Unmount" : "Mount"} content board</button><button onClick={() => { store.load(contentInitial); setStatus("Example restored in this page"); }}>Restore content example</button></div></section>;
}
function Showcase() {
  const [loaded] = useState(readSaved);
  const [store] = useState(() => createBoardStore(loaded.document));
  const [second] = useState(() => createBoardStore({ version: 1, items: [{ ...initial.items[0], id: "independent", x: 36, y: 72 }] }));
  const [status, setStatus] = useState(loaded.status), [mounted, setMounted] = useState(true);
  const commit = useCallback((event: BoardCommit) => {
    if (event.source === "external") return;
    try { localStorage.setItem(storageKey, JSON.stringify(event.document)); setStatus("Saved on this device"); }
    catch { setStatus("Save failed. Your board remains in this page."); }
  }, []);
  const restore = () => { const result = readSaved(); store.load(result.document); setStatus(result.status); };
  return <main><header><a className="wordmark" href="/">franklin<span>board</span></a><div className="header-links"><span className="version">REACT LIBRARY / 0.1</span></div></header>
    <section className="intro"><div><p className="eyebrow">A SMALL FOUNDATION. ROOM TO GROW.</p><h1>Space for your<br/><em>next idea.</em></h1></div><p className="intro-copy">Your components. One continuous canvas.<br/>Move a card, catch an edge, undo a thought.<br/>Everything keeps its place.</p></section>
    <section className="workspace"><div className="workspace-heading"><span>01 — THE WORKING CANVAS</span><span role="status">{status}</span></div><div className="main-board"><Board store={store} itemTypes={itemTypes} onCommit={commit} label="Working board"><Toolbar /></Board></div>
      <div className="workspace-footer"><span>Drag background to select · Drag card edges to resize · Alt bypasses snap · ⌘/Ctrl Z undo · Scroll to pan · Pinch to zoom</span><button onClick={restore}>Restore saved board</button></div></section>
    <ContainerExample />
    <ContentExample />
    <TaskExample />
    <StandaloneExample />
    <section className="lower"><div className="notes"><p className="eyebrow">BUILT TO FIT YOUR APPLICATION</p><h2>One canvas.<br/>Your own vocabulary.</h2><p>These cards are ordinary React components. Their buttons keep local state while the board handles movement and history.</p><p>The second board has its own selection, camera and undo history. Unmount it, then bring it back.</p><button className="toggle" onClick={() => setMounted(value => !value)}>{mounted ? "Unmount" : "Mount"} second board</button></div><div className="second-wrap"><div className="workspace-heading"><span>05 — AN INDEPENDENT INSTANCE</span><span>{mounted ? "Connected" : "Unmounted"}</span></div><div className="second-board">{mounted ? <Board store={second} itemTypes={itemTypes} label="Independent board"><Toolbar /></Board> : <div className="empty">The instance has released its listeners and animations.</div>}</div></div></section>
    <footer><span>FRANKLIN BOARD</span><span>Library foundation · DOM cards · Physical motion</span></footer>
  </main>;
}
const showcase = () => /^#(library|containers|content|standalone)/.test(location.hash);
function App() {
  const [library, setLibrary] = useState(showcase), [board, setBoard] = useState(boardOfPage);
  useEffect(() => { const sync = () => setLibrary(showcase()); window.addEventListener("hashchange", sync); return () => window.removeEventListener("hashchange", sync); }, []);
  // Each board is its own whiteboard: switching boards (or going back) swaps it in place.
  useEffect(() => {
    const sync = () => setBoard(current => { const next = boardOfPage(); return next === current ? current : next; });
    addEventListener("popstate", sync); addEventListener("aboard:board", sync);
    return () => { removeEventListener("popstate", sync); removeEventListener("aboard:board", sync); };
  }, []);
  return library ? <Showcase /> : <Whiteboard key={board} board={board} />;
}
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
