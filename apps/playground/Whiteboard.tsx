import { useCallback, useEffect, useRef, useState } from "react";
import { RichTextCard, RichImageCard } from "@franklin-board/react/rich-text";
import {
  Board,
  CameraControls,
  DOCUMENT_SIZE,
  EditableText,
  ImageImport,
  ObjectControls,
  createBoardStore,
  defineItemType,
  useBoard,
  useBoardCamera,
  useBoardDeleteZone,
  useBoardGesture,
  useBoardRemoved,
  useBoardSnapshot,
  validateDocument,
  type BoardGesture,
  type BoardCommit,
  type BoardDocument,
  type BoardItem,
  type BoardStore,
  type CreationOption,
  type ItemComponentProps,
} from "@franklin-board/react";
import "@franklin-board/react/styles.css";
import "./whiteboard.css";
import {
  adoptImages,
  flushSave,
  loadBoard,
  portable,
  scheduleSave,
  storeImage,
} from "./whiteboard-storage.js";

const SAVED = "Saved in this browser";
/** `tone` picks a grey from legacy palette; `color` is the modern note color hex. */
type StickyData = { text: string; tone?: number; color?: string };

const TONE_MAP: Record<number, string> = {
  0: "#fafbfb",
  1: "#e0e3e5",
  2: "#d0d4d7",
  3: "#bfc4c8",
  4: "#a9aeb2",
  5: "#2b2e31",
};

export const NOTE_COLORS = [
  { label: "Canary Yellow", value: "#fef3c7", border: "#fde68a" },
  { label: "Warm Peach", value: "#ffedd5", border: "#fed7aa" },
  { label: "Rose Pink", value: "#fce7f3", border: "#fbcfe8" },
  { label: "Lavender", value: "#ede9fe", border: "#ddd6fe" },
  { label: "Sky Blue", value: "#e0f2fe", border: "#bae6fd" },
  { label: "Sage Green", value: "#dcfce7", border: "#bbf7d0" },
  { label: "Studio Paper", value: "#fafbfb", border: "#e0e3e5" },
  { label: "Charcoal Dark", value: "#2b2e31", border: "#44494e", isDark: true },
] as const;

export const FOLDER_COLORS = [
  { label: "Lavender", value: "#8f88b5", border: "#8f88b5" },
  { label: "Graphite", value: "#5d636a", border: "#5d636a" },
  { label: "Cobalt", value: "#2a52d9", border: "#2a52d9" },
  { label: "Teal", value: "#1f8a9a", border: "#1f8a9a" },
  { label: "Moss", value: "#2f7d57", border: "#2f7d57" },
  { label: "Amber", value: "#d98a1f", border: "#d98a1f" },
  { label: "Rose", value: "#d4476b", border: "#d4476b" },
  { label: "Violet", value: "#7a4fd6", border: "#7a4fd6" },
] as const;

function noteColor({ tone, color }: StickyData): string {
  return (
    color ??
    (tone !== undefined ? TONE_MAP[tone] ?? NOTE_COLORS[0].value : NOTE_COLORS[0].value)
  );
}

function StickyCard({ item }: ItemComponentProps<StickyData>) {
  const { tone } = item.data;
  const currentColor = noteColor(item.data);
  const isDark = currentColor === "#2b2e31" || tone === 5;

  return (
    <article
      className={`wb-sticky ${isDark ? "wb-sticky-dark" : ""}`}
      style={{ background: currentColor }}
    >
      <EditableText
        itemId={item.id}
        field="text"
        multiline
        label="Note"
        placeholder="Write something…"
      />
    </article>
  );
}
const itemTypes = {
  sticky: defineItemType({ component: StickyCard, editable: true }),
  text: defineItemType({
    component: RichTextCard,
    editable: true,
    preview: true,
    resizable: false,
  }),
  image: defineItemType({
    component: RichImageCard,
    preview: true,
    lockAspectRatio: true,
  }),
};
const note = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
  text: string,
  folderId?: string,
): BoardItem => ({
  id,
  type: "sticky",
  x,
  y,
  width,
  height,
  ...(folderId ? { folderId } : {}),
  data: { text, color },
});
const imageItem = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  src: string,
  title: string,
  caption = "",
  folderId?: string,
): BoardItem => ({
  id,
  type: "image",
  x,
  y,
  width,
  height,
  ...(folderId ? { folderId } : {}),
  data: {
    src,
    title,
    caption,
    naturalWidth: 767,
    naturalHeight: 1024,
  },
});
const folderItem = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  title: string,
): BoardItem => ({
  id,
  type: "folder",
  kind: "folder",
  x,
  y,
  width,
  height,
  data: { title },
});
const starter: BoardDocument = {
  version: 1,
  items: [
    // Column 1: Welcome & Quick Guides
    note(
      "welcome",
      80,
      80,
      220,
      175,
      "#fef3c7",
      "Franklin Board\n\nA tactile canvas with smooth Lisse continuous corners, gesture physics, and zero friction.\n\nDouble-click anywhere to add a note.",
    ),
    note(
      "shortcuts",
      80,
      275,
      220,
      175,
      "#e0f2fe",
      "Shortcuts & Flow\n\n• S — Note\n• N — Document\n• F — Folder\n• Drag cards onto each other to Stack\n• Double-click a stack to open",
    ),
    note(
      "palette",
      80,
      470,
      220,
      155,
      "#dcfce7",
      "Palette & Mood\n\nCurated tones inspired by fine stationery. Select a note to change its color from the bottom bar.",
    ),
    note(
      "dark-note",
      80,
      645,
      220,
      140,
      "#2b2e31",
      "Night Notes\n\nCharcoal notes adapt typography contrast automatically for night study.",
    ),

    // Column 2: Landscapes
    imageItem(
      "art-green-hill",
      325,
      80,
      270,
      360,
      "/assets/green-hill.jpg",
      "Green Ridge",
      "Velvety contours under evening light",
    ),
    imageItem(
      "art-wind-tree",
      325,
      465,
      270,
      360,
      "/assets/wind-tree.jpg",
      "Windswept Grove",
      "Coastal ridge and wild flora",
    ),

    // Column 3: Contours & Reflections
    imageItem(
      "art-bonsai",
      620,
      80,
      270,
      360,
      "/assets/bonsai-contour.jpg",
      "Zen Bonsai",
      "Moss terrace & sculptural stone",
    ),
    imageItem(
      "art-cypress",
      620,
      465,
      270,
      360,
      "/assets/cypress-pond.jpg",
      "Cypress Waters",
      "Tranquil reflections at dusk",
    ),

    // Column 4: Lunar & Field Studies
    imageItem(
      "art-crescent-moon",
      915,
      80,
      270,
      360,
      "/assets/crescent-moon.jpg",
      "Crescent Moon",
      "Luminous crescent in midnight slate",
    ),
    folderItem(
      "folder-field-studies",
      915,
      465,
      270,
      270,
      "Field Notebook",
    ),
    note(
      "note-field-1",
      35,
      20,
      200,
      135,
      "#ffedd5",
      "Field Notes\n\nContour studies and tonal sketches from the western reserve.",
      "folder-field-studies",
    ),
    note(
      "note-field-2",
      35,
      20,
      200,
      135,
      "#fce7f3",
      "Material Studies\n\nPaper grain, charcoal density, and watercolor washes.",
      "folder-field-studies",
    ),
    note(
      "corners-note",
      915,
      755,
      270,
      130,
      "#ede9fe",
      "Continuous Curvature\n\nAll cards use G2 continuous squircle curves for natural organic edges.",
    ),
  ],
};
const templates = {
  note: {
    type: "sticky",
    width: 210,
    height: 170,
    data: { text: "", color: "#fef3c7" },
  },
  document: {
    type: "text",
    ...DOCUMENT_SIZE,
    data: { title: "Untitled", text: "" },
  },
  folder: {
    type: "folder",
    kind: "folder",
    width: 240,
    height: 240,
    data: { title: "Folder" },
  },
} as const;
const creation: readonly CreationOption[] = [
  { label: "Note", shortcut: "s", template: templates.note },
  {
    label: "Document",
    shortcut: "n",
    open: true,
    template: templates.document,
  },
  { label: "Folder", shortcut: "f", template: templates.folder },
];
function Chrome({
  status,
  notify,
  setHost,
}: {
  status: string;
  notify: (message: string) => void;
  setHost: (host: HTMLElement | null) => void;
}) {
  const board = useBoard(),
    state = useBoardSnapshot(),
    camera = useBoardCamera(),
    file = useRef<HTMLInputElement>(null);
  const selection = state.document.items.filter((item) =>
    state.selectedIds.includes(item.id),
  );
  const colors = useColorTargets();
  const [picking, setPicking] = useState(false);
  useEffect(() => {
    if (!picking) return;
    const away = (event: PointerEvent) => {
      if (!(event.target as Element).closest?.(".wb-color-picker")) setPicking(false);
    };
    const esc = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPicking(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [picking]);
  useEffect(() => {
    if (!colors) setPicking(false);
  }, [colors]);
  const [expanded, setExpanded] = useState(false);
  const gesture = useBoardGesture(), deleteZone = useBoardDeleteZone();
  const [removed, setRemoved] = useState<{ count: number; at: number } | null>(null);
  useBoardRemoved((count) => setRemoved({ count, at: Date.now() }));
  useEffect(() => {
    if (!removed) return;
    const timer = setTimeout(() => setRemoved(null), 4000);
    return () => clearTimeout(timer);
  }, [removed]);
  // One bar, one stage at a time: dragging > selection > undo toast > open container > rest.
  const stage = state.previewId
    ? "hidden"
    : gesture
      ? "drag"
      : selection.length
        ? "selected"
        : removed
          ? "toast"
          : state.openFolderId || state.openStackId
            ? "container"
            : "rest";
  useEffect(() => {
    if (stage !== "rest" && stage !== "container") setExpanded(false);
  }, [stage]);
  useEffect(() => {
    if (!expanded) return;
    const away = (event: PointerEvent) => {
      if (!(event.target as Element).closest?.(".wb-dock")) setExpanded(false);
    };
    const esc = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [expanded]);
  const add = (kind: keyof typeof templates) => {
    setExpanded(false);
    const { x, y, zoom } = camera?.getCamera() ?? { x: 0, y: 0, zoom: 1 },
      count = state.document.items.length % 6;
    const id = board.create(templates[kind], {
      x: (innerWidth / 2 - x) / zoom - 105 + count * 22,
      y: (innerHeight / 2 - y) / zoom - 95 + count * 22,
    });
    board.select(id);
    if (kind === "document") board.openPreview(id);
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        document
          .querySelector(`[data-board-item="${id}"] [data-board-text-body]`)
          ?.dispatchEvent(new Event("fboard-edit")),
      ),
    );
  };
  const backup = async () => {
    const url = URL.createObjectURL(
        new Blob([JSON.stringify(await portable(state.document))], {
          type: "application/json",
        }),
      ),
      link = Object.assign(document.createElement("a"), {
        href: url,
        download: "franklin-board.json",
      });
    link.click();
    URL.revokeObjectURL(url);
    notify("Backup downloaded");
  };
  const open = async (selected: File | undefined) => {
    if (!selected) return;
    try {
      board.load(
        squareFolders(
          await adoptImages(validateDocument(JSON.parse(await selected.text()))),
        ),
      );
      notify("Board opened");
    } catch {
      notify("That file is not a Franklin board");
    }
  };
  return (
    <>
      <div className="wb-top">
        <a
          className="wb-brand"
          href="/"
          aria-label="Franklin — recenter and fit board"
          title="Recenter and fit board"
          onClick={(event) => {
            event.preventDefault();
            camera?.fitView();
          }}
        >
          <span className="wb-logo" aria-hidden="true" />
          <span className="wb-signature" role="img" aria-label="Franklin" />
          <strong>Board</strong>
        </a>
        <div className="wb-links" role="toolbar" aria-label="Board">
          <button
            type="button"
            title="Reset to interactive demo showcase"
            onClick={() => {
              board.load(starter);
              notify("Demo board loaded");
              camera?.fitView();
            }}
          >
            Demo
          </button>
          <button
            type="button"
            disabled={!state.canUndo}
            onClick={() => board.undo()}
          >
            Undo
          </button>
          <button
            type="button"
            disabled={!state.canRedo}
            onClick={() => board.redo()}
          >
            Redo
          </button>
          <button type="button" onClick={() => void backup()}>
            Backup
          </button>
          <button type="button" onClick={() => file.current?.click()}>
            Open
          </button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            hidden
            aria-label="Open backup file"
            onChange={(event) => {
              void open(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </div>
      </div>
      <nav className="wb-dock" aria-label="Board tools" data-expanded={expanded} data-stage={stage}>
        <div className="wb-dock-drag" aria-live="polite">
          <span className="wb-drag-label">
            <DragIcon intent={gesture?.intent ?? "move"} />
            {gesture && dragLabel(gesture, state.document.items)}
          </span>
          <span className="wb-trash" ref={deleteZone}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3" /></svg>
            <span>Drop to delete</span>
          </span>
        </div>
        <div className="wb-dock-toast" role="status">
          {removed && (
            <>
              <span className="wb-toast-label">
                {removed.count === 1 ? "1 item" : `${removed.count} items`} deleted
              </span>
              <button
                type="button"
                className="wb-toast-undo"
                disabled={!state.canUndo}
                onClick={() => {
                  board.undo();
                  setRemoved(null);
                }}
              >
                Undo
              </button>
            </>
          )}
        </div>
        {colors && (
          <div className="wb-color-picker" data-open={picking || undefined}>
            <button
              type="button"
              className="wb-color-current"
              style={{ "--dot-bg": colors.current ?? "conic-gradient(#d4476b, #d98a1f, #2f7d57, #2a52d9, #7a4fd6, #d4476b)" } as React.CSSProperties}
              aria-label="Color"
              title="Color"
              aria-haspopup="true"
              aria-expanded={picking}
              onClick={() => setPicking((open) => !open)}
            />
            {picking && (
              <div className="wb-color-popover" role="dialog" aria-label="Colors">
                <ColorSwatches colors={colors} />
              </div>
            )}
          </div>
        )}
        <div className="wb-dock-actions" ref={setHost} />
        <div className="wb-dock-create" inert={!expanded}>
          <div className="wb-dock-create-inner">

        <button type="button" title="Note" onClick={() => add("note")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14v10l-5 6H5z"/><path d="M14 20v-6h5"/></svg>
          <span className="wb-label">Note</span>
        </button>
        <button type="button" title="Document" onClick={() => add("document")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/></svg>
          <span className="wb-label">Document</span>
        </button>
        <button type="button" title="Folder" onClick={() => add("folder")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
          <span className="wb-label">Folder</span>
        </button>
        <ImageImport label="Image" resolveAsset={storeImage} />
          </div>
        </div>
        <button
          type="button"
          className="wb-dock-plus"
          title={expanded ? "Close" : "Add"}
          aria-label={expanded ? "Close add menu" : "Add to board"}
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </nav>
      <p className="wb-status" role="status">
        {status}
      </p>
    </>
  );
}
type ColorTargets = NonNullable<ReturnType<typeof useColorTargets>>;
/** Colors apply to the selection (all notes or all folders), or to the open folder when nothing inside it is selected. */
function useColorTargets() {
  const board = useBoard(), state = useBoardSnapshot();
  const selection = state.document.items.filter((item) => state.selectedIds.includes(item.id));
  const openFolder = state.openStackId ? undefined : state.document.items.find((item) => item.id === state.openFolderId);
  const targets = selection.length ? selection : openFolder ? [openFolder] : [];
  const kind = !targets.length ? null : targets.every((item) => item.type === "sticky") ? "sticky" : targets.every((item) => item.type === "folder") ? "folder" : null;
  if (!kind) return null;
  const palette = kind === "folder" ? FOLDER_COLORS : NOTE_COLORS;
  const values = new Set(targets.map((item) => kind === "folder" ? ((item.data as { color?: string }).color ?? DEFAULT_FOLDER_COLOR) : noteColor(item.data as StickyData)));
  return {
    kind, palette, values,
    current: values.size === 1 ? [...values][0] : undefined,
    apply: (value: string) => targets.forEach((item) => board.updateData(item.id, { color: value })),
  };
}
const DEFAULT_FOLDER_COLOR = "#8f88b5";
function ColorSwatches({ colors }: { colors: ColorTargets }) {
  return (
    <div className="wb-swatches" role="group" aria-label="Colors">
      {colors.palette.map((c) => (
        <button
          key={c.value}
          type="button"
          className={`wb-color-dot ${colors.values.has(c.value) ? "is-active" : ""}`}
          style={{ "--dot-bg": c.value, "--dot-border": c.border } as React.CSSProperties}
          title={c.label}
          aria-label={`Color ${c.label}`}
          aria-pressed={colors.values.has(c.value)}
          onClick={() => colors.apply(c.value)}
        />
      ))}
    </div>
  );
}
function Controls({ host }: { host: HTMLElement | null }) {
  const colors = useColorTargets();
  return (
    <ObjectControls
      creation={creation}
      doubleClickCreate="Note"
      actionsHost={host}
      primary={PRIMARY_ACTIONS}
      confirmFolderDelete={false}
      menuHeader={colors && <ColorSwatches colors={colors} />}
    />
  );
}
/** Folders are square; boards saved with older 240×170 folders are squared to their width, keeping each one's center. */
function squareFolders(document: BoardDocument): BoardDocument {
  if (!document.items.some((item) => item.kind === "folder" && item.height !== item.width)) return document;
  return {
    ...document,
    items: document.items.map((item) =>
      item.kind === "folder" && item.height !== item.width
        ? { ...item, y: item.y - (item.width - item.height) / 2, height: item.width }
        : item,
    ),
  };
}
const PRIMARY_ACTIONS = ["open", "folder", "stack", "move-out", "delete"] as const;
function dragLabel({ intent, count, targetId }: BoardGesture, items: readonly BoardItem[]) {
  const what = count === 1 ? "1 item" : `${count} items`;
  const target = items.find((item) => item.id === targetId)?.data as { title?: unknown } | undefined;
  switch (intent) {
    case "file": return `Release to add to ${typeof target?.title === "string" ? target.title : "folder"}`;
    case "stack": return "Hold, then release to stack";
    case "detach": return "Release to take out";
    case "return": return "Release to put back";
    case "delete": return `Release to delete ${what}`;
    default: return `Moving ${what}`;
  }
}
function DragIcon({ intent }: { intent: BoardGesture["intent"] }) {
  const path = {
    move: "M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3",
    file: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 10v6M9 13l3 3 3-3",
    stack: "M3 8l9-4 9 4-9 4zM3 13l9 4 9-4",
    detach: "M7 17L17 7M9 7h8v8",
    return: "M17 7L7 17M15 17H7V9",
    delete: "M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3",
  }[intent];
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>;
}
export function Whiteboard() {
  const [store, setStore] = useState<BoardStore | null>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [status, setStatus] = useState(SAVED),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    let live = true;
    loadBoard().then(
      (document) => {
        if (live) {
          const isOldStarter =
            document &&
            document.items.length === 4 &&
            document.items.every((it) =>
              ["hello", "add", "drop", "keep"].includes(it.id),
            );
          const docToLoad =
            !document || document.items.length === 0 || isOldStarter
              ? starter
              : squareFolders(document);
          setStore((current) => current ?? createBoardStore(docToLoad));
        }
      },
      () => {
        if (live) {
          setStore((current) => current ?? createBoardStore(starter));
          setStatus("Could not read your saved board");
        }
      },
    );
    return () => {
      live = false;
    };
  }, []);
  const notify = useCallback((message: string) => {
    setStatus(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus(SAVED), 2600);
  }, []);
  const save = useCallback((event: BoardCommit) => {
    scheduleSave(event.document, (ok) =>
      setStatus(
        ok ? SAVED : "Could not save in this browser — download a backup",
      ),
    );
  }, []);
  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState === "hidden") flushSave();
    };
    addEventListener("pagehide", flushSave);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      clearTimeout(timer.current);
      flushSave();
      removeEventListener("pagehide", flushSave);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, []);
  if (!store) return <div className="wb" aria-busy="true" />;
  return (
    <div className="wb">
      <Board
        store={store}
        itemTypes={itemTypes}
        onCommit={save}
        label="Whiteboard"
      >
        <Controls host={host} />
        <CameraControls />
        <Chrome status={status} notify={notify} setHost={setHost} />
      </Board>
    </div>
  );
}
