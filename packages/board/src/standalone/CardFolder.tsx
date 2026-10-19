import { useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { createPositionMotion, snapToPixel, type PositionMotion } from "../motion/position.js";
import { containerSpring } from "../motion/spring.js";
import { folderLayouts } from "./layouts.js";
import { MotionSlot, useMotionSlots } from "./slots.js";
import { prefersReducedMotion } from "./shared.js";
import type { StackCardSpec } from "./CardStack.js";

export interface CardFolderProps {
  cards: readonly StackCardSpec[];
  title?: string;
  /** Folder shell size. Default 240 × 170, as on the board. */
  width?: number;
  height?: number;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  style?: CSSProperties;
}
/**
 * A folder with cards in its pocket. Opening tilts the lid and fans the cards out above
 * it on the board's unfold spring (stiffness 240, damping 20); closing refolds them.
 * Hovering a closed folder lifts the lid a little.
 */
export function CardFolder({ cards, title = "Folder", width = 240, height = 170, open, defaultOpen = false, onOpenChange, className = "", style }: CardFolderProps) {
  const [inner, setInner] = useState(defaultOpen), isOpen = open ?? inner;
  const latest = useRef({ open, onOpenChange }); latest.current = { open, onOpenChange };
  const setOpen = useCallback((next: boolean) => { if (latest.current.open === undefined) setInner(next); latest.current.onOpenChange?.(next); }, []);
  const signature = cards.map(card => `${card.id}:${card.width}:${card.height}`).join("|");
  const layouts = useMemo(() => folderLayouts(cards, { width, height }), [signature, width, height]); // eslint-disable-line react-hooks/exhaustive-deps
  const layout = isOpen ? layouts.open : layouts.closed;
  const { motions, poses, register } = useMotionSlots(); poses.current = layout.poses;
  const box = useRef<HTMLDivElement>(null), back = useRef<HTMLDivElement>(null), front = useRef<HTMLDivElement>(null), lidNode = useRef<HTMLDivElement>(null);
  const shell = useRef<PositionMotion | null>(null), boxMotion = useRef<PositionMotion | null>(null), lid = useRef<PositionMotion | null>(null);
  const lidAngle = useRef(isOpen ? 20 : 0), lidTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), previous = useRef(isOpen);
  useLayoutEffect(() => {
    const boxNode = box.current!, frontNode = front.current!, backNode = back.current!, lidElement = lidNode.current!;
    boxMotion.current = createPositionMotion(boxNode, { x: 0, y: 0, ...layout.size }, pose => { boxNode.style.width = `${pose.width}px`; boxNode.style.height = `${pose.height}px`; });
    shell.current = createPositionMotion(frontNode, layout.shell, (pose, settled) => { const transform = `translate(${settled ? snapToPixel(pose.x) : pose.x}px, ${settled ? snapToPixel(pose.y) : pose.y}px)`; frontNode.style.transform = transform; backNode.style.transform = transform; });
    lid.current = createPositionMotion(lidElement, { x: lidAngle.current, y: 0 }, pose => { lidElement.style.transform = `perspective(2000px) rotateX(${pose.x}deg)`; });
    return () => { clearTimeout(lidTimer.current); for (const motion of [boxMotion, shell, lid]) { motion.current?.dispose(); motion.current = null; } };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const setLid = (angle: number) => {
    const motion = lid.current; if (!motion || lidAngle.current === angle) return;
    lidAngle.current = angle; clearTimeout(lidTimer.current);
    const run = () => motion.to({ x: angle, y: 0 }, prefersReducedMotion(), { spring: angle === 24 ? { stiffness: 100, damping: 10, mass: .32 } : containerSpring(angle ? "lidOpen" : "lidClose"), preserveVelocity: false });
    // The board's 100ms lid-close handoff; reopening cancels it.
    if (!angle && !prefersReducedMotion() && motion.peek().x !== 0) lidTimer.current = setTimeout(run, 100); else run();
  };
  useLayoutEffect(() => {
    const reduced = prefersReducedMotion(), toggled = previous.current !== isOpen; previous.current = isOpen;
    const options = toggled ? { spring: containerSpring(isOpen ? "unfold" : "refold"), preserveVelocity: false } : {};
    boxMotion.current?.to({ x: 0, y: 0, ...layout.size }, reduced, options);
    shell.current?.to(layout.shell, reduced, options);
    motions.current.forEach((motion, id) => { const pose = layout.poses.get(id); if (pose) motion.to(pose, reduced, options); });
    setLid(isOpen ? 20 : 0);
  }, [isOpen, signature, width, height]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = (event: KeyboardEvent) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setOpen(!isOpen); } };
  return <div className={`fboard-standalone fboard-folder-root ${className}`} style={style} data-open={isOpen || undefined}
    onKeyDown={event => { if (isOpen && event.key === "Escape") { event.preventDefault(); setOpen(false); } }}>
    <div ref={box} className="fboard-stack-box" role="group" aria-label={`${title} folder`}>
      <div ref={back} className="fboard-folder-backing" aria-hidden="true" style={{ width, height, zIndex: 0 }}><div className="fboard-folder-back" /></div>
      {cards.map((card, index) => <MotionSlot key={card.id} id={card.id} register={register} width={card.width} height={card.height} zIndex={index + 1} inert={!isOpen}>{card.content}</MotionSlot>)}
      <div ref={front} className="fboard-folder-front" role="button" tabIndex={0} aria-expanded={isOpen} aria-label={`${isOpen ? "Close" : "Open"} folder ${title}`}
        style={{ width, height, zIndex: cards.length + 1 }} onClick={() => setOpen(!isOpen)} onKeyDown={key}
        onPointerEnter={event => { if (event.pointerType === "mouse" && !isOpen) setLid(24); }} onPointerLeave={() => setLid(isOpen ? 20 : 0)}>
        <div className="fboard-folder-shell"><div ref={lidNode} className="fboard-folder-lid"><span className="fboard-folder-label">{title}</span><span className="fboard-folder-count">{cards.length} {cards.length === 1 ? "item" : "items"}</span></div></div>
      </div>
    </div>
  </div>;
}
