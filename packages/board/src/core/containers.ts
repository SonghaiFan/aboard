import type { BoardDocument, BoardItem, Point } from "./types.js";

export interface Pose extends Point { scale: number; rotation: number }
export interface Bounds extends Point { width: number; height: number }
export const poseOf = (item: Point): Pose => ({ x: item.x, y: item.y, scale: 1, rotation: 0 });
export const isFolder = (item: BoardItem) => item.kind === "folder";
export const membersOf = (doc: BoardDocument, stackId: string) => doc.items.filter(item => item.stackId === stackId);
export function boundsOf(items: Bounds[]): Bounds | null {
  if (!items.length) return null;
  const left = Math.min(...items.map(item => item.x)), top = Math.min(...items.map(item => item.y));
  return { x: left, y: top, width: Math.max(...items.map(item => item.x + item.width)) - left, height: Math.max(...items.map(item => item.y + item.height)) - top };
}
/** Narrowing, centred rows that bow upward along an arc, each card tilted to follow it; sizes unchanged. */
export function folderFanLayout(folder: BoardItem, items: BoardItem[]): Map<string, Pose> {
  const layout = new Map<string, Pose>(), gap = 20;
  const remaining = items.map((item, index) => ({ item, index })).sort((a, b) => b.item.width * b.item.height - a.item.width * a.item.height || a.index - b.index).map(entry => entry.item);
  const columns = items.length <= 5 ? items.length : Math.ceil(Math.sqrt(items.length * 1.6));
  const baseWidth = remaining.slice(0, columns).reduce((sum, item) => sum + item.width, 0) + Math.max(0, columns - 1) * gap;
  const rows: { items: BoardItem[]; width: number; height: number }[] = [];
  while (remaining.length) {
    const budget = baseWidth * Math.pow(.82, rows.length), row: BoardItem[] = [];
    let width = 0;
    while (remaining.length) {
      const item = remaining[0], next = width + (row.length ? gap : 0) + item.width;
      if (row.length && next > budget) break;
      row.push(remaining.shift()!); width = next;
    }
    rows.push({ items: row, width, height: Math.max(...row.map(item => item.height)) });
  }
  let bottom = folder.y - 24;
  for (const row of rows) {
    // Each row bows upward along an arc and every card tilts with it, like a hand of cards.
    const center = folder.x + folder.width / 2, radius = (row.width - (row.items[0].width + row.items.at(-1)!.width) / 2) / 2;
    const rise = row.items.length > 1 ? Math.min(40, row.width * .05) : 0;
    let x = center - row.width / 2;
    for (const item of row.items) {
      const t = radius ? Math.max(-1, Math.min(1, (x + item.width / 2 - center) / radius)) : 0;
      const tilt = radius ? Math.max(-10, Math.min(10, Math.atan2(2 * rise * t, radius) * 180 / Math.PI)) : 0;
      layout.set(item.id, { x, y: bottom - item.height - rise * (1 - t * t), scale: 1, rotation: Math.round(tilt * 10) / 10 });
      x += item.width + gap;
    }
    bottom -= row.height + 24 + rise;
  }
  return layout;
}
/** Same compact grid and bottom alignment as legacy stackScatterLayout. */
export function stackScatterLayout(items: BoardItem[]): Map<string, Pose> {
  const layout = new Map<string, Pose>(), bounds = boundsOf(items);
  if (!bounds) return layout;
  const gap = 28, columns = items.length <= 3 ? items.length : Math.ceil(Math.sqrt(items.length)), rows = Math.ceil(items.length / columns);
  const widths = Array<number>(columns).fill(0), heights = Array<number>(rows).fill(0);
  items.forEach((item, index) => { widths[index % columns] = Math.max(widths[index % columns], item.width); heights[Math.floor(index / columns)] = Math.max(heights[Math.floor(index / columns)], item.height); });
  const left = bounds.x + bounds.width / 2 - (widths.reduce((a, b) => a + b, 0) + gap * (columns - 1)) / 2;
  const top = bounds.y + bounds.height / 2 - (heights.reduce((a, b) => a + b, 0) + gap * (rows - 1)) / 2;
  items.forEach((item, index) => {
    const column = index % columns, row = Math.floor(index / columns);
    layout.set(item.id, { x: left + widths.slice(0, column).reduce((a, b) => a + b, 0) + column * gap + (widths[column] - item.width) / 2,
      y: top + heights.slice(0, row).reduce((a, b) => a + b, 0) + row * gap + heights[row] - item.height, scale: 1, rotation: 0 });
  });
  return layout;
}
export function normalizeStacks(items: BoardItem[]) {
  const groups = new Map<string, BoardItem[]>();
  for (const item of items) if (item.stackId) groups.set(item.stackId, [...(groups.get(item.stackId) ?? []), item]);
  for (const group of groups.values()) if (group.length < 2) delete group[0].stackId;
}
/** Stable pocket variation prevents a close/open reversal from picking a new destination. */
export function folderPocket(item: BoardItem, folder: BoardItem, rank: number): Pose {
  const hash = [...item.id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7);
  const scale = Math.min(folder.width * .88 / item.width, folder.height * .82 / item.height);
  // The top sheets fan out of the pocket like a small real stack: the front one leans left, the next right.
  const fan = Math.min(rank, 2), lean = [0, -1, 1][fan];
  return { x: folder.x + folder.width / 2 + (hash % 5 - 2) + lean * folder.width * .07 - item.width / 2,
    y: folder.y + 12 - fan * 7 + item.height * scale / 2 - item.height / 2,
    scale: scale * (1 - fan * .04), rotation: (hash % 5 - 2) * .4 + lean * 4 };
}
export function layoutBoard(doc: BoardDocument, openFolderId: string | null, openStackId: string | null, spaceFolderId: string | null = null): Map<string, Pose> {
  const layout = new Map(doc.items.map(item => [item.id, poseOf(item)]));
  const groups = new Map<string, BoardItem[]>();
  for (const item of doc.items) if (item.stackId) groups.set(item.stackId, [...(groups.get(item.stackId) ?? []), item]);
  // Closed stacks retain originals in data; the pile is only a presentation. Every sheet has a point
  // on its top edge pinned to one pivot, and tilts around it: that shared point is where the clip grips.
  for (const items of groups.values()) {
    const bounds = boundsOf(items)!, top = items.at(-1)!;
    for (const [id, pose] of pilePoses(items, { x: bounds.x + stackClipAnchor(top), y: bounds.y })) layout.set(id, pose);
  }
  for (const folder of doc.items.filter(isFolder)) {
    const children = doc.items.filter(item => item.folderId === folder.id);
    if (folder.id !== openFolderId) { children.forEach((item, index) => layout.set(item.id, folderPocket(item, folder, index))); continue; }
    if (folder.id === spaceFolderId || folder.folderLayout === "free") {
      for (const item of children) { const pose = layout.get(item.id)!; layout.set(item.id, { ...pose, x: pose.x + folder.x, y: pose.y + folder.y }); }
      continue;
    }
    const representatives = children.filter(item => !item.stackId || groups.get(item.stackId)?.at(-1)?.id === item.id);
    const slots = folderFanLayout(folder, representatives);
    for (const item of children) {
      const group = item.stackId ? groups.get(item.stackId)! : [item], top = group.at(-1)!;
      const slot = slots.get(top.id)!, topPose = layout.get(top.id)!, original = layout.get(item.id)!;
      layout.set(item.id, { ...original, x: original.x + slot.x - topPose.x, y: original.y + slot.y - topPose.y, rotation: slot.rotation });
      // Update the representative last (array order), so every member shares the same offset.
    }
  }
  if (openStackId) {
    const items = (groups.get(openStackId) ?? []).map(item => ({ ...item, ...layout.get(item.id) }));
    for (const [id, pose] of stackScatterLayout(items)) layout.set(id, pose);
  }
  return layout;
}
export function folderDropContains(point: Point, frame: Bounds): boolean {
  // Legacy CSS mapping of the native hit region, plus the open mouth allowance.
  const rect = point.x >= frame.x && point.x < frame.x + frame.width && point.y >= frame.y && point.y < frame.y + frame.height;
  return rect && Math.hypot(point.x - frame.x - frame.width / 2, point.y - frame.y - frame.height / 2 - 12) < 128 ||
    point.x > frame.x + 12 && point.x < frame.x + frame.width - 12 && point.y >= frame.y - Math.max(30, frame.height * .22) && point.y < frame.y + frame.height * .45;
}
export const pullShouldDetach = (elapsed: number, dx: number, dy: number, zoom: number) => elapsed > 800 || Math.hypot(dx, dy) > 500 / zoom;
/** Largest first (painted underneath), smallest last (on top); stable for equal areas. */
export const pileOrder = <T extends { width: number; height: number }>(items: readonly T[]) =>
  items.map((item, index) => ({ item, index })).sort((a, b) => b.item.width * b.item.height - a.item.width * a.item.height || a.index - b.index).map(entry => entry.item);
/** Clip artwork: a paperclip for small piles, a binder clip from BINDER_CLIP_FROM sheets. `spine` is the gripped
 * edge measured from the clip's top; the pile reserves the larger of the two above its pivot. */
export const BINDER_CLIP_FROM = 5;
export const stackClipKind = (count: number) => count >= BINDER_CLIP_FROM ? "binder" : "paper";
export const STACK_CLIP = Object.freeze({ width: 30, height: 34, spine: 18 });
/** Where the clip grips, measured along the top card's top edge from its left corner. */
export const stackClipAnchor = (top: { width: number }) => Math.round(Math.max(30, Math.min(top.width - 24, top.width * .24)));
const hash = (id: string) => [...id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 2166136261);
/** Stable "random" tilt per sheet: within ±5° underneath, ±1.5° for the top sheet. */
export const pileTilt = (id: string, depth: number) => ((hash(id) % 2001) / 1000 - 1) * (depth ? 5 : 1.5);
/**
 * Pile poses: each sheet's top-edge point at `anchor` (from its left corner, clamped inside narrow
 * sheets) lands exactly on `pivot`, then the sheet rotates about the pivot. Pose x/y are the unrotated
 * box position for a centre-origin transform, as everywhere else on the board.
 */
export function pilePoses(items: readonly { id: string; width: number; height: number }[], pivot: Point, anchor = stackClipAnchor(items.at(-1) ?? { width: 0 })) {
  const poses = new Map<string, Pose>();
  items.forEach((item, index) => {
    const depth = items.length - 1 - index, rotation = pileTilt(item.id, depth), a = rotation * Math.PI / 180;
    const u = Math.max(16, Math.min(anchor, item.width - 16)), cx = item.width / 2 - u, cy = item.height / 2;
    const centre = { x: pivot.x + cx * Math.cos(a) - cy * Math.sin(a), y: pivot.y + cx * Math.sin(a) + cy * Math.cos(a) };
    poses.set(item.id, { x: centre.x - item.width / 2, y: centre.y - item.height / 2, rotation, scale: 1 });
  });
  return poses;
}
/** Axis-aligned bounds of a centre-origin rotated pose. */
export function poseBounds(pose: Pose, width: number, height: number): Bounds {
  const a = pose.rotation * Math.PI / 180, w = Math.abs(width * Math.cos(a)) + Math.abs(height * Math.sin(a)), h = Math.abs(width * Math.sin(a)) + Math.abs(height * Math.cos(a));
  return { x: pose.x + width / 2 - w / 2, y: pose.y + height / 2 - h / 2, width: w, height: h };
}
