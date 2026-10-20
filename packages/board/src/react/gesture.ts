import { useCallback, useContext, useEffect, useRef, useSyncExternalStore } from "react";
import { SurfaceContext } from "./context.js";
import type { BoardGesture } from "./controller.js";

const noopSubscribe = () => () => {}, none = () => null;
/** The drag in progress and what releasing it would do, or null. */
export function useBoardGesture(): BoardGesture | null {
  const surface = useContext(SurfaceContext);
  return useSyncExternalStore(surface?.subscribeGesture ?? noopSubscribe, surface?.getGesture ?? none, none);
}
/** A callback ref that makes an element the board's delete target: dropping a drag on it deletes what is dragged. */
export function useBoardDeleteZone(): (element: HTMLElement | null) => void {
  const surface = useContext(SurfaceContext);
  return useCallback((element: HTMLElement | null) => surface?.setDeleteZone(element), [surface]);
}
/** Calls `listener` with the item count whenever items are removed through the surface (delete key, actions, drop on the delete zone). */
export function useBoardRemoved(listener: (count: number) => void) {
  const surface = useContext(SurfaceContext), latest = useRef(listener);
  latest.current = listener;
  useEffect(() => surface?.onRemove(count => latest.current(count)), [surface]);
}
