import { useCallback, useLayoutEffect, useRef, type ReactNode } from "react";
import type { Pose } from "../core/containers.js";
import { createPositionMotion, type PositionMotion } from "../motion/position.js";

/** One retained transform writer per card; poses are rendered state, motion is imperative. */
export function useMotionSlots() {
  const motions = useRef(new Map<string, PositionMotion>()), poses = useRef(new Map<string, Pose>());
  const register = useCallback((id: string, node: HTMLElement) => {
    const motion = createPositionMotion(node, poses.current.get(id) ?? { x: 0, y: 0, scale: 1, rotation: 0 });
    motions.current.set(id, motion);
    return () => { motion.dispose(); if (motions.current.get(id) === motion) motions.current.delete(id); };
  }, []);
  return { motions, poses, register };
}
export interface MotionSlotProps { id: string; register: (id: string, node: HTMLElement) => () => void; width: number; height: number; zIndex: number; inert: boolean; children: ReactNode }
export function MotionSlot({ id, register, width, height, zIndex, inert, children }: MotionSlotProps) {
  const node = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => register(id, node.current!), [id, register]);
  useLayoutEffect(() => {
    const element = node.current!; element.inert = inert;
    if (inert) element.setAttribute("aria-hidden", "true"); else element.removeAttribute("aria-hidden");
  }, [inert]);
  return <div ref={node} className="fboard-motion-slot" data-slot={id} style={{ width, height, zIndex }}>{children}</div>;
}
