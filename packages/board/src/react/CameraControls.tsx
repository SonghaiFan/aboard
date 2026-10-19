import { useContext, useSyncExternalStore } from "react";
import { SurfaceContext } from "./context.js";
import type { BoardController } from "./controller.js";
import type { Camera } from "../core/index.js";
export type BoardCamera = Pick<BoardController, "getCamera" | "subscribeCamera" | "setCamera" | "zoomAt" | "fitView" | "recenter" | "setTool">;
/** Null until the board viewport mounts. Coordinates for zoomAt are viewport-local. */
export function useBoardCamera(): BoardCamera | null { return useContext(SurfaceContext); }
const initial: Camera = Object.freeze({ x: 0, y: 0, zoom: 1 });
const noopSubscribe = () => () => {}, getInitial = () => initial;
export function CameraControls() {
  const camera = useBoardCamera();
  const value = useSyncExternalStore(camera?.subscribeCamera ?? noopSubscribe, camera?.getCamera ?? getInitial, getInitial);
  return <div className="fboard-camera-controls" role="toolbar" aria-label="Canvas navigation" data-board-interactive>
    <button aria-label="Zoom out" title="Zoom out · −" disabled={!camera} onClick={() => camera?.zoomAt(value.zoom / 1.15)}>−</button>
    <button aria-label="Fit board" title="Fit board · 0" disabled={!camera} onClick={() => camera?.fitView()}>{Math.round(value.zoom * 100)}%</button>
    <button aria-label="Zoom in" title="Zoom in · +" disabled={!camera} onClick={() => camera?.zoomAt(value.zoom * 1.15)}>+</button>
    <button aria-label="Recenter" title="Recenter" disabled={!camera} onClick={() => camera?.recenter()}>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="7" />
        <line x1="12" y1="2" x2="12" y2="5" />
        <line x1="12" y1="19" x2="12" y2="22" />
        <line x1="2" y1="12" x2="5" y2="12" />
        <line x1="19" y1="12" x2="22" y2="12" />
        <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
      </svg>
    </button>
  </div>;
}
