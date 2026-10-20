import type { Bounds } from "../core/containers.js";
import type { Point } from "../core/types.js";

export type Layout = "grid" | "row" | "column";
export type Side = "right" | "below" | "left" | "above";
export interface Size { width: number; height: number }

/** Offsets for a tidy block: aligned columns and rows, as close to square as `grid` allows. */
export function flow(sizes: readonly Size[], layout: Layout = "grid", gap = 24) {
  const count = sizes.length, columns = Math.max(1, layout === "row" ? count : layout === "column" ? 1 : count <= 3 ? count : Math.ceil(Math.sqrt(count)));
  const widths = Array<number>(columns).fill(0), heights = Array<number>(Math.ceil(count / columns)).fill(0);
  sizes.forEach((size, index) => {
    widths[index % columns] = Math.max(widths[index % columns], size.width);
    heights[Math.floor(index / columns)] = Math.max(heights[Math.floor(index / columns)], size.height);
  });
  const sum = (values: number[], end: number) => values.slice(0, end).reduce((total, value) => total + value + gap, 0);
  const offsets = sizes.map((_, index) => ({ x: sum(widths, index % columns), y: sum(heights, Math.floor(index / columns)) }));
  return { offsets, width: Math.max(0, sum(widths, widths.length) - gap), height: Math.max(0, sum(heights, heights.length) - gap) };
}

export type SpaceTarget = { near: Bounds; side: Side } | { center: Point; within?: Bounds | null };
/**
 * The top-left corner for a block of `size` that keeps `gap` clear of every obstacle, as close as possible to
 * the target: beside `near` (never on its other side), or around `center`, preferring spots inside `within`.
 * The gap matches `flow`'s, so a column placed below one card of a tidy row lines up with it.
 */
export function findSpace(size: Size, obstacles: readonly Bounds[], target: SpaceTarget, gap = 24): Point {
  const step = 24, free = (point: Point) => obstacles.every(other => !(point.x < other.x + other.width + gap && point.x + size.width + gap > other.x && point.y < other.y + other.height + gap && point.y + size.height + gap > other.y));
  let start: Point, allowed = (_point: Point) => true, penalty = (_point: Point) => 0;
  if ("near" in target) {
    const { near, side } = target, right = near.x + near.width + gap, bottom = near.y + near.height + gap;
    start = { right: { x: right, y: near.y }, below: { x: near.x, y: bottom }, left: { x: near.x - gap - size.width, y: near.y }, above: { x: near.x, y: near.y - gap - size.height } }[side];
    allowed = { right: (point: Point) => point.x >= right, below: (point: Point) => point.y >= bottom, left: (point: Point) => point.x + size.width <= near.x - gap, above: (point: Point) => point.y + size.height <= near.y - gap }[side];
  } else {
    const { center, within } = target;
    start = { x: center.x - size.width / 2, y: center.y - size.height / 2 };
    if (within) penalty = point => point.x >= within.x && point.y >= within.y && point.x + size.width <= within.x + within.width && point.y + size.height <= within.y + within.height ? 0 : 1500;
  }
  start = { x: Math.round(start.x), y: Math.round(start.y) };
  let best: Point | null = null, cost = Infinity;
  for (let ring = 0; ring <= 120 && ring * step <= cost; ring++) {
    const perimeter: [number, number][] = ring ? [] : [[0, 0]];
    for (let along = -ring; along <= ring && ring; along++) perimeter.push([along, -ring], [along, ring], ...(Math.abs(along) < ring ? [[-ring, along], [ring, along]] as [number, number][] : []));
    for (const [dx, dy] of perimeter) {
      const point = { x: start.x + dx * step, y: start.y + dy * step };
      if (!allowed(point) || !free(point)) continue;
      const value = Math.hypot(dx * step, dy * step) + penalty(point);
      if (value < cost) { best = point; cost = value; }
    }
  }
  if (best) return best;
  const right = Math.max(start.x, ...obstacles.map(other => other.x + other.width + gap));
  return { x: right, y: start.y };
}
