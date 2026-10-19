import type { PresentationPose } from "../core/presentation.js";

export const prefersReducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Screen-space pose of an element that may sit inside translated, rotated or scaled
 * ancestors (for example a stack slot): the flight starts exactly where it is painted.
 */
export function anchorPose(element: HTMLElement, radius: number): PresentationPose {
  const rect = element.getBoundingClientRect();
  let rotation = 0, scale = 1;
  for (let node: HTMLElement | null = element; node; node = node.parentElement) {
    const transform = getComputedStyle(node).transform;
    if (transform && transform !== "none") { const matrix = new DOMMatrix(transform); rotation += Math.atan2(matrix.b, matrix.a) * 180 / Math.PI; scale *= Math.hypot(matrix.a, matrix.b); }
  }
  const width = element.offsetWidth * scale, height = element.offsetHeight * scale, angle = rotation * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
  const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
  return { x: cx - width / 2 * c + height / 2 * s, y: cy - width / 2 * s - height / 2 * c, width, height, rotation, radius: radius * scale, reveal: 0, scroll: 0 };
}
