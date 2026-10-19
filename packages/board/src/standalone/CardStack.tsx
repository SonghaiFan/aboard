import { useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { pileOrder, stackClipAnchor, stackClipKind } from "../core/containers.js";
import { createPositionMotion, type PositionMotion } from "../motion/position.js";
import { stackLayouts } from "./layouts.js";
import { MotionSlot, useMotionSlots } from "./slots.js";
import { prefersReducedMotion } from "./shared.js";

export interface StackCardSpec { id: string; width: number; height: number; content: ReactNode }
export interface CardStackProps {
  cards: readonly StackCardSpec[];
  /** Piled largest at the bottom, smallest on top (stable for equal sizes). */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  label?: string;
  className?: string;
  style?: CSSProperties;
}
/**
 * A pile that scatters into a grid and back. Piled cards use the board's depth offsets
 * and rotations; open cards use its compact scatter grid; every card rides the board's
 * default spring (stiffness 400, damping 38).
 */
export function CardStack({ cards: given, open, defaultOpen = false, onOpenChange, label = "Card stack", className = "", style }: CardStackProps) {
  const [inner, setInner] = useState(defaultOpen), isOpen = open ?? inner;
  const latest = useRef({ open, onOpenChange }); latest.current = { open, onOpenChange };
  const setOpen = useCallback((next: boolean) => { if (latest.current.open === undefined) setInner(next); latest.current.onOpenChange?.(next); }, []);
  const cards = useMemo(() => pileOrder(given), [given]);
  const signature = cards.map(card => `${card.id}:${card.width}:${card.height}`).join("|");
  const layouts = useMemo(() => stackLayouts(cards), [signature]); // eslint-disable-line react-hooks/exhaustive-deps
  const layout = isOpen ? layouts.open : layouts.closed;
  const { motions, poses, register } = useMotionSlots(); poses.current = layout.poses;
  const box = useRef<HTMLDivElement>(null), boxMotion = useRef<PositionMotion | null>(null);
  useLayoutEffect(() => {
    const node = box.current!, motion = createPositionMotion(node, { x: 0, y: 0, ...layout.size }, pose => { node.style.width = `${pose.width}px`; node.style.height = `${pose.height}px`; });
    boxMotion.current = motion; return () => { motion.dispose(); boxMotion.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const reduced = prefersReducedMotion();
    boxMotion.current?.to({ x: 0, y: 0, ...layout.size }, reduced);
    motions.current.forEach((motion, id) => { const pose = layout.poses.get(id); if (pose) motion.to(pose, reduced); });
  }, [isOpen, signature]); // eslint-disable-line react-hooks/exhaustive-deps
  const hit = (event: KeyboardEvent) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setOpen(true); } };
  return <div className={`fboard-standalone fboard-stack ${className}`} style={style} data-open={isOpen || undefined}
    onKeyDown={event => { if (isOpen && event.key === "Escape") { event.preventDefault(); setOpen(false); } }}>
    <div ref={box} className="fboard-stack-box" role="group" aria-label={label}>
      {cards.map((card, index) => <MotionSlot key={card.id} id={card.id} register={register} width={card.width} height={card.height} zIndex={index + 1} inert={!isOpen}>{card.content}
        {cards.length > 1 && index === cards.length - 1 && <button type="button" className="fboard-stack-badge" data-clip={stackClipKind(cards.length)} style={{ "--clip-anchor": `${stackClipAnchor(card)}px` } as CSSProperties} aria-expanded={isOpen} aria-label={`${isOpen ? "Close" : "Open"} stack of ${cards.length} cards`} onClick={() => setOpen(!isOpen)}><span className="fboard-clip-count">{cards.length}</span></button>}</MotionSlot>)}
      {!isOpen && cards.length > 0 && <div className="fboard-stack-hit" role="button" tabIndex={0} aria-expanded={false} aria-label={`Open ${label} of ${cards.length} cards`} onClick={() => setOpen(true)} onKeyDown={hit} />}
    </div>
  </div>;
}
