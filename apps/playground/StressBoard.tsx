import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { useBoard, useBoardCamera, type BoardDocument } from "@franklin-board/react";
import { Whiteboard } from "./Whiteboard.js";
import { STRESS_KEY, imageItem, makePhoto, stressDocument, type StressConfig, type StressHooks } from "./stress.js";

/** Publishes the live store and camera, and marks when every card is registered and painted. */
function Probe({ hooks }: { hooks: StressHooks }) {
  const board = useBoard(), camera = useBoardCamera();
  useLayoutEffect(() => {
    if (!camera) return;
    hooks.mounted ??= performance.now(); hooks.board = board; hooks.camera = camera;
    requestAnimationFrame(() => requestAnimationFrame(() => { hooks.painted ??= performance.now(); }));
  }, [board, camera, hooks]);
  return null;
}
export function StressBoard({ config }: { config: StressConfig }) {
  // Strict mode runs initialisers twice; both runs must share one hooks object and one seeded board.
  const [hooks] = useState<StressHooks>(() => window.__stress ??= { config, started: performance.now(), saves: [], makePhoto, imageItem });
  const [document] = useState(() => { const document = (hooks.document as BoardDocument | undefined) ?? stressDocument(config); hooks.document = document; hooks.seeded ??= performance.now(); return document; });
  useEffect(() => {
    const clear = () => { try { localStorage.removeItem(STRESS_KEY); } catch { /* storage unavailable */ } };
    clear(); addEventListener("pagehide", clear); return () => removeEventListener("pagehide", clear);
  }, []);
  const onSave = useCallback((timing: Omit<StressHooks["saves"][number], "at">) => { hooks.saves.push({ ...timing, at: performance.now() }); }, [hooks]);
  return <Whiteboard initialDocument={document} storageKey={STRESS_KEY} onSave={onSave}><Probe hooks={hooks} /></Whiteboard>;
}
