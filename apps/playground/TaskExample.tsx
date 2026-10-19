import { useCallback, useState } from "react";
import { Board, BoardValidationError, ContainerControls, createBoardStore, defineItemType, useBoard, useBoardSnapshot, type BoardCommit, type BoardDocument, type BoardStore, type ItemComponentProps, type JsonValue } from "@franklin-board/react";

type TaskData = { title: string; status: "todo" | "done" };
function isTask(data: JsonValue): data is TaskData {
  return !!data && typeof data === "object" && !Array.isArray(data) && typeof data.title === "string" && data.title.trim().length > 0 && data.title.length <= 80 && (data.status === "todo" || data.status === "done");
}
function TaskCard({ item }: ItemComponentProps<TaskData>) {
  const board = useBoard(), [scratch, setScratch] = useState("");
  return <article className="fboard-task-card">
    <span className="fboard-task-status">{item.data.status === "done" ? "Done" : "To do"}</span>
    <h2>{item.data.title}</h2>
    <input aria-label={`Scratch note for ${item.id}`} placeholder="A local scratch note…" value={scratch} onChange={event => setScratch(event.target.value)} />
    <button aria-pressed={item.data.status === "done"} onClick={() => board.transaction("Toggle task", draft => {
      const task = draft.items.find(task => task.id === item.id);
      if (task && isTask(task.data)) task.data.status = task.data.status === "done" ? "todo" : "done";
    })}>{item.data.status === "done" ? "Reopen task" : "Complete task"}</button>
  </article>;
}
const taskTypes = { task: defineItemType({ component: TaskCard, validateData: isTask }) };
const initial: BoardDocument = { version: 1, items: [
  { id: "task-a", type: "task", x: 48, y: 100, width: 230, height: 220, data: { title: "Gather a few ideas", status: "todo" } },
  { id: "task-b", type: "task", x: 340, y: 140, width: 230, height: 220, data: { title: "Choose what comes next", status: "todo" } },
] };
const storageKey = "franklin-tasks-v1";
function completeAndArrange(board: BoardStore) {
  board.transaction("Complete and arrange tasks", draft => {
    let index = 0;
    for (const task of draft.items) if (task.type === "task" && isTask(task.data) && !task.folderId && !task.stackId) {
      task.data.status = "done"; task.x = 48 + index++ * 260; task.y = 100;
    }
  });
}
function TaskControls({ onInvalid }: { onInvalid: () => void }) {
  const board = useBoard(), state = useBoardSnapshot();
  return <div className="board-toolbar"><span>YOUR TASK COMMANDS</span>
    <button onClick={() => completeAndArrange(board)}>Complete & arrange</button>
    <button onClick={onInvalid}>Try invalid task</button>
    <button disabled={!state.canUndo} onClick={() => board.undo()}>Undo</button>
    <button disabled={!state.canRedo} onClick={() => board.redo()}>Redo</button>
  </div>;
}
export function TaskExample() {
  const [store] = useState(() => {
    const options = { itemTypes: taskTypes, unknownTypes: "reject" as const };
    try { const saved = localStorage.getItem(storageKey); return createBoardStore(saved ? JSON.parse(saved) : initial, options); }
    catch { return createBoardStore(initial, options); }
  });
  const [status, setStatus] = useState("Ready to plan"), [error, setError] = useState("");
  const save = useCallback((event: BoardCommit) => {
    if (event.source === "external") return;
    try { localStorage.setItem(storageKey, JSON.stringify(event.document)); setStatus("Saved on this device"); }
    catch { setStatus("Save failed — your tasks remain in this page"); }
  }, []);
  const invalid = () => {
    try { store.insert([{ ...initial.items[0], id: "invalid-task", data: { title: "Invalid task", status: "unknown" } }]); }
    catch (error) { if (error instanceof BoardValidationError) setError("Unknown task status was rejected. Your board is unchanged."); else throw error; }
  };
  return <section id="tasks" className="workspace task-example"><div className="workspace-heading"><span>04 — YOUR OWN CARD TYPE</span><span role="status">{status}</span></div>
    <div className="task-board"><Board store={store} itemTypes={taskTypes} onCommit={save} label="Task board"><TaskControls onInvalid={invalid} /><ContainerControls /></Board></div>
    {error && <p role="alert" className="task-error">{error} <button onClick={() => setError("")}>Dismiss</button></p>}
    <div className="workspace-footer"><span>A task schema and a batch command. Scratch notes stay with the original component.</span><button onClick={() => { store.load(initial); setError(""); setStatus("Example restored in this page"); }}>Restore task example</button></div>
  </section>;
}
