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
  useBoardSnapshot,
  validateDocument,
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

function StickyCard({ item }: ItemComponentProps<StickyData>) {
  const board = useBoard();
  const { tone, color } = item.data;
  const currentColor =
    color ??
    (tone !== undefined ? TONE_MAP[tone] ?? NOTE_COLORS[0].value : NOTE_COLORS[0].value);
  const isDark = currentColor === "#2b2e31" || tone === 5;

  const setColor = (newColor: string) => {
    board.updateData(item.id, { color: newColor });
  };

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
      <div
        className="wb-sticky-palette"
        role="toolbar"
        aria-label="Note colors"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        {NOTE_COLORS.map((c) => (
          <button
            key={c.value}
            type="button"
            className={`wb-color-dot ${currentColor === c.value ? "is-active" : ""}`}
            style={
              {
                "--dot-bg": c.value,
                "--dot-border": c.border,
              } as React.CSSProperties
            }
            title={c.label}
            aria-label={`Color note ${c.label}`}
            tabIndex={-1}
            onClick={() => setColor(c.value)}
          />
        ))}
      </div>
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
      "Palette & Mood\n\nCurated tones inspired by fine stationery. Hover or select any note to change its color.",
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
      175,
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
      660,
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
    height: 170,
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
}: {
  status: string;
  notify: (message: string) => void;
}) {
  const board = useBoard(),
    state = useBoardSnapshot(),
    camera = useBoardCamera(),
    file = useRef<HTMLInputElement>(null);
  const add = (kind: keyof typeof templates) => {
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
        await adoptImages(validateDocument(JSON.parse(await selected.text()))),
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
      <nav className="wb-dock" aria-label="Add to board">
        <button type="button" onClick={() => add("note")}>
          Note
        </button>
        <button type="button" onClick={() => add("document")}>
          Document
        </button>
        <button type="button" onClick={() => add("folder")}>
          Folder
        </button>
        <ImageImport label="Image" resolveAsset={storeImage} />
      </nav>
      <p className="wb-status" role="status">
        {status}
      </p>
    </>
  );
}
export function Whiteboard() {
  const [store, setStore] = useState<BoardStore | null>(null);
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
              : document;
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
        <ObjectControls creation={creation} doubleClickCreate="Note" />
        <CameraControls />
        <Chrome status={status} notify={notify} />
      </Board>
    </div>
  );
}
