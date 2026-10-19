import { createContext, useContext, useSyncExternalStore } from "react";
import type { BoardStore } from "../core/index.js";
export const SurfaceContext = createContext<import("./controller.js").BoardController | null>(null);
export const Context = createContext<BoardStore | null>(null);
export function useBoard(): BoardStore {
  const board = useContext(Context);
  if (!board) throw new Error("useBoard must be used inside Board");
  return board;
}
export function useBoardSnapshot() {
  const board = useBoard();
  return useSyncExternalStore(board.subscribe, board.getSnapshot, board.getSnapshot);
}
