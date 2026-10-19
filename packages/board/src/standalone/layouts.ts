import { boundsOf, folderFanLayout, folderPocket, pilePoses, poseBounds, STACK_CLIP, stackScatterLayout, type Bounds, type Pose } from "../core/containers.js";
import type { BoardItem } from "../core/types.js";

export interface CardSize { id: string; width: number; height: number }
export interface MotionLayout { size: { width: number; height: number }; poses: Map<string, Pose>; shell: { x: number; y: number } }
export const STACK_PADDING = 14, FOLDER_PADDING = 18;
const asItem = (card: CardSize, x = 0, y = 0): BoardItem => ({ id: card.id, type: "card", x, y, width: card.width, height: card.height, data: null });
const none: Bounds = { x: 0, y: 0, width: 0, height: 0 };

/** Closed pile (every sheet pinned at one top-edge point, as on the board) and open scatter (`stackScatterLayout`), in box coordinates. Pass cards in pile order. */
export function stackLayouts(cards: readonly CardSize[]): { closed: MotionLayout; open: MotionLayout } {
  const pad = STACK_PADDING, pile = pilePoses(cards, { x: 0, y: 0 });
  const extent = boundsOf(cards.map(card => poseBounds(pile.get(card.id)!, card.width, card.height))) ?? none;
  // Room above the pile for the clip's handles.
  const dx = pad - extent.x, dy = Math.max(pad, STACK_CLIP.spine + 4) - extent.y, closed = new Map<string, Pose>();
  for (const card of cards) { const pose = pile.get(card.id)!; closed.set(card.id, { ...pose, x: pose.x + dx, y: pose.y + dy }); }
  const scatter = stackScatterLayout(cards.map(card => { const pose = closed.get(card.id)!; return asItem(card, pose.x, pose.y); }));
  const placed = cards.map(card => ({ ...scatter.get(card.id)!, width: card.width, height: card.height }));
  const bounds = boundsOf(placed) ?? none, open = new Map<string, Pose>();
  for (const card of cards) { const pose = scatter.get(card.id)!; open.set(card.id, { ...pose, x: pose.x - bounds.x + pad, y: pose.y - bounds.y + pad }); }
  return {
    closed: { size: { width: extent.width + dx + extent.x + pad, height: extent.height + dy + extent.y + pad }, poses: closed, shell: { x: 0, y: 0 } },
    open: { size: { width: bounds.width + 2 * pad, height: bounds.height + 2 * pad }, poses: open, shell: { x: 0, y: 0 } },
  };
}

/** Pocketed cards when closed; the board's narrowing fan above the folder when open. */
export function folderLayouts(cards: readonly CardSize[], folder: { width: number; height: number }): { closed: MotionLayout; open: MotionLayout } {
  const pad = FOLDER_PADDING, frame = (x: number, y: number) => asItem({ id: "folder", ...folder }, x, y);
  const pocket = new Map<string, Pose>();
  cards.forEach((card, rank) => pocket.set(card.id, folderPocket(asItem(card), frame(pad, pad), rank)));
  const fan = folderFanLayout(frame(0, 0), cards.map(card => asItem(card)));
  const bounds = boundsOf([{ x: 0, y: 0, ...folder }, ...cards.map(card => ({ ...fan.get(card.id)!, width: card.width, height: card.height }))]) ?? none;
  const dx = pad - bounds.x, dy = pad - bounds.y, open = new Map<string, Pose>();
  for (const card of cards) { const pose = fan.get(card.id)!; open.set(card.id, { ...pose, x: pose.x + dx, y: pose.y + dy }); }
  return {
    closed: { size: { width: folder.width + 2 * pad, height: folder.height + 2 * pad }, poses: pocket, shell: { x: pad, y: pad } },
    open: { size: { width: bounds.width + 2 * pad, height: bounds.height + 2 * pad }, poses: open, shell: { x: dx, y: dy } },
  };
}
