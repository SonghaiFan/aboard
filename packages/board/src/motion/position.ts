import { DEFAULT_SPRING, sampleSpring, type SpringOptions } from "./spring.js";
import { cancelFrame, requestFrame } from "./frame.js";
import { poseOf, type Pose } from "../core/containers.js";
import type { Point } from "../core/types.js";
export interface MotionOptions { spring?: SpringOptions; preserveVelocity?: boolean; progressVelocity?: number; onFinish?: () => void }
export interface GeometryPose extends Pose { width: number; height: number }
const keys = ["x", "y", "scale", "rotation", "width", "height"] as const;
/** Round to the device pixel grid so settled text is not drawn between pixels. */
export const snapToPixel = (value: number) => { const ratio = typeof devicePixelRatio === "number" && devicePixelRatio > 0 ? devicePixelRatio : 1; return Math.round(value * ratio) / ratio; };
/** 2D transform for a pose; `settled` snaps the translation (rotation/scale are left exact). */
export const poseTransform = (pose: { x: number; y: number; rotation: number; scale: number }, settled: boolean) =>
  `translate(${settled ? snapToPixel(pose.x) : pose.x}px, ${settled ? snapToPixel(pose.y) : pose.y}px) rotate(${pose.rotation}deg) scale(${pose.scale})`;
/**
 * One transform writer per retained shell. Optional painter also drives camera/lid.
 * The node is promoted to its own layer only while a spring runs; at rest it is ordinary
 * paint, so the browser re-rasterises text at the current zoom instead of scaling a bitmap.
 */
export function createPositionMotion(node: HTMLElement, initial: Point & Partial<GeometryPose>, painter?: (pose: GeometryPose, settled: boolean) => void) {
  let position: GeometryPose = { ...poseOf(initial), width: 0, height: 0, ...initial }, velocity: GeometryPose = { x: 0, y: 0, scale: 0, rotation: 0, width: 0, height: 0 };
  let target = { ...position }, from = { ...position }, speed = { ...velocity }, start = 0;
  let spring = DEFAULT_SPRING, frame = 0, safety: ReturnType<typeof setTimeout> | undefined, done: (() => void) | undefined, disposed = false;
  const paint = () => { const settled = frame === 0; if (painter) painter(position, settled); else node.style.transform = poseTransform(position, settled); };
  const promote = (on: boolean) => { if (on) node.style.willChange = "transform"; else node.style.removeProperty("will-change"); };
  const sample = () => {
    const elapsed = (performance.now() - start) / 1000;
    for (const key of keys) { const value = sampleSpring(from[key], target[key], speed[key], elapsed, spring); position[key] = value.position; velocity[key] = value.velocity; }
  };
  // Interrupt from the last painted frame, rather than advancing unseen geometry
  // to the event timestamp. Position and velocity already share that frame.
  const stop = () => { if (frame) { cancelFrame(frame); frame = 0; } clearTimeout(safety); done = undefined; };
  const finish = () => {
    cancelFrame(frame); frame = 0; clearTimeout(safety);
    position = { ...target }; velocity = { x: 0, y: 0, scale: 0, rotation: 0, width: 0, height: 0 }; promote(false); paint();
    const callback = done; done = undefined; callback?.();
  };
  const tick = () => {
    if (disposed) return;
    sample(); paint();
    if (performance.now() - start > 4000 || keys.every(key => Math.abs(position[key] - target[key]) < (key === "scale" ? .0001 : .02) && Math.abs(velocity[key]) < (key === "scale" ? .001 : .1))) finish();
    else frame = requestFrame(tick);
  };
  paint();
  return {
    read() { stop(); return { ...position }; },
    peek() { return { ...position }; },
    set(point: Point & Partial<GeometryPose>) { stop(); promote(false); position = { ...poseOf(point), width: position.width, height: position.height, ...point }; target = { ...position }; velocity = { x: 0, y: 0, scale: 0, rotation: 0, width: 0, height: 0 }; paint(); },
    to(point: Point & Partial<GeometryPose>, reduced: boolean, options: MotionOptions = {}) {
      if (disposed) return;
      stop(); target = { ...poseOf(point), width: position.width, height: position.height, ...point }; done = options.onFinish;
      if (reduced || keys.every(key => position[key] === target[key] && velocity[key] === 0)) { finish(); return; }
      from = { ...position }; speed = options.preserveVelocity === false ? { x: 0, y: 0, scale: 0, rotation: 0, width: 0, height: 0 } : { ...velocity };
      if (options.progressVelocity !== undefined) for (const key of keys) speed[key] = (target[key] - from[key]) * options.progressVelocity;
      spring = options.spring ?? DEFAULT_SPRING; start = performance.now(); promote(true); frame = requestFrame(tick);
      safety = setTimeout(finish, 4200);
    },
    finish,
    dispose() { disposed = true; stop(); promote(false); },
  };
}
export type PositionMotion = ReturnType<typeof createPositionMotion>;
