import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { fullViewTarget, type PresentationPose } from "../core/presentation.js";
import type { BoardItem } from "../core/types.js";
import { createPresentationMotion } from "../motion/presentation.js";
import { snapToPixel } from "../motion/position.js";
import { ImageViewport } from "../react/ImageViewport.js";
import { anchorPose, prefersReducedMotion } from "./shared.js";
import { attachShadowLight } from "../react/light.js";

export interface ExpandableCardProps {
  /** Preview size in CSS pixels. The slot keeps this size in the page while the card is expanded. */
  width: number;
  height: number;
  /** `document`: one typeset page projected at preview and full scale. `image`: zoomable image with `extras` below. `custom`: your content, resized. */
  variant?: "document" | "image" | "custom";
  /** Natural pixel size; required for `image` so the full view matches the photo's aspect ratio. */
  image?: { naturalWidth: number; naturalHeight: number };
  /** `custom` only: the expanded size. Defaults to the preview aspect ratio, fitted to the window. */
  fullSize?: { width: number; height: number };
  /** Corner radius in px. Defaults to the theme token `--board-card-radius`. */
  radius?: number;
  expanded?: boolean;
  defaultExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  /** How the collapsed preview opens. Default `click`. */
  trigger?: "click" | "doubleClick" | "none";
  label?: string;
  /** `image` only: caption or notes that fade in beneath the image in full view. */
  extras?: ReactNode;
  children: ReactNode | ((state: { expanded: boolean }) => ReactNode);
  className?: string;
  style?: CSSProperties;
}
interface Flight { motion: ReturnType<typeof createPresentationMotion>; opening: boolean; target: PresentationPose; closingExtent: number; previousOverflow: string }
const interactive = "a,button,input,textarea,select,summary,[contenteditable]";

/**
 * Preview ↔ full-view card. The same DOM node flies from its place in the page to the
 * window on the board's presentation spring (stiffness 100, critically damped,
 * mass .48 opening / .32 closing) and is promoted to the browser top layer.
 */
export function ExpandableCard(props: ExpandableCardProps) {
  const { width, height, variant = "document", image, extras, children, className = "", style, label = "Card", trigger = "click" } = props;
  const [inner, setInner] = useState(props.defaultExpanded ?? false), expanded = props.expanded ?? inner;
  const latest = useRef(props); latest.current = props;
  const setExpanded = useCallback((next: boolean) => { if (latest.current.expanded === undefined) setInner(next); latest.current.onExpandedChange?.(next); }, []);
  const root = useRef<HTMLDivElement>(null), layer = useRef<HTMLDivElement>(null), card = useRef<HTMLDivElement>(null), page = useRef<HTMLDivElement>(null);
  const media = useRef<HTMLDivElement>(null), extrasNode = useRef<HTMLDivElement>(null), close = useRef<HTMLButtonElement>(null), flight = useRef<Flight | null>(null);
  const radius = () => latest.current.radius ?? (root.current ? parseFloat(getComputedStyle(root.current).getPropertyValue("--board-card-radius")) || 0 : 0);

  // One typeset page, projected at different scales. Never reflow at card width.
  const project = (cardWidth: number) => {
    const element = page.current; if (!element) return 0;
    const { width: pw, height: ph } = latest.current;
    // Typeset at the full-view paper width minus its margins, so the expanded page reads 1:1 (capped at the board's 760).
    const contentWidth = Math.max(240, Math.min(760, fullTarget().width * (1 - 52 / 280)));
    const scale = cardWidth / pw, pad = pw * 26 / 280 * scale, top = ph * 29 / 280 * scale, textScale = (cardWidth - 2 * pad) / contentWidth;
    element.style.width = `${contentWidth}px`; element.style.transform = `translate(${pad}px, ${top}px) scale(${textScale})`;
    return top + element.offsetHeight * textScale + pad;
  };
  const fullTarget = (): PresentationPose => {
    const p = latest.current, viewport = { width: window.innerWidth, height: window.innerHeight };
    if (p.variant === "custom") {
      const w = p.fullSize?.width ?? Math.min(760, viewport.width - 44, (viewport.height - 88) * p.width / p.height), h = p.fullSize?.height ?? w * p.height / p.width;
      return { x: (viewport.width - w) / 2, y: (viewport.height - h) / 2, width: w, height: h, rotation: 0, radius: radius(), reveal: 1, scroll: 0 };
    }
    const item: BoardItem = { id: "card", type: p.variant === "image" ? "image" : "text", x: 0, y: 0, width: p.width, height: p.height, data: { naturalWidth: p.image?.naturalWidth ?? p.width, naturalHeight: p.image?.naturalHeight ?? p.height } };
    return { ...fullViewTarget(item, viewport), radius: radius() };
  };
  const paint = (pose: PresentationPose, settled = true) => {
    const l = layer.current, c = card.current; if (!l || !c) return;
    c.style.width = `${pose.width}px`; c.style.transform = `translate(${settled ? snapToPixel(pose.x) : pose.x}px, ${settled ? snapToPixel(pose.y) : pose.y}px) rotate(${pose.rotation}deg)`; c.style.willChange = settled ? "" : "transform";
    c.style.borderRadius = `${Math.max(0, pose.radius)}px`;
    l.style.setProperty("--fboard-reveal", String(pose.reveal));
    let height = pose.height, bottom = pose.y + pose.height;
    if ((latest.current.variant ?? "document") === "document") { height = pose.height + Math.max(0, project(pose.width) - pose.height) * pose.reveal; bottom = pose.y + height; }
    c.style.height = `${height}px`;
    if (media.current) media.current.style.height = `${pose.height}px`;
    const extra = extrasNode.current;
    if (extra) {
      const w = Math.min(Math.max(pose.width, 320), window.innerWidth - 44, 560);
      Object.assign(extra.style, { left: `${(pose.width - w) / 2}px`, top: `${pose.height + 20}px`, width: `${w}px`, opacity: String(pose.reveal) });
      bottom = Math.max(bottom, pose.y + pose.height + 20 + extra.offsetHeight);
    }
    l.style.setProperty("--fboard-extent", `${Math.max(window.innerHeight, bottom + 120 * pose.reveal, flight.current?.closingExtent ?? 0)}px`);
    l.scrollTop = pose.scroll;
  };
  const release = () => {
    const f = flight.current; if (!f) return; flight.current = null; f.motion.dispose();
    document.documentElement.style.overflow = f.previousOverflow;
    const l = layer.current, c = card.current;
    if (!l || !c) return;
    const hadFocus = l.contains(document.activeElement);
    try { l.hidePopover(); } catch { /* not showing */ }
    l.removeAttribute("popover"); l.removeAttribute("style"); delete l.dataset.phase; c.removeAttribute("style"); delete c.dataset.presenting;
    media.current?.removeAttribute("style"); extrasNode.current?.removeAttribute("style");
    project(latest.current.width);
    if (hadFocus) c.focus({ preventScroll: true });
  };
  const run = (opening: boolean) => {
    const l = layer.current, c = card.current, r = root.current; if (!l || !c || !r) return;
    let f = flight.current;
    if (!f) {
      if (!opening) return;
      const anchor = anchorPose(r, radius()), previousOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = "hidden";
      l.setAttribute("popover", "manual"); try { l.showPopover(); } catch { /* fixed fallback via [data-phase] */ }
      l.dataset.phase = "opening"; c.dataset.presenting = "";
      f = flight.current = { motion: createPresentationMotion(anchor, paint), opening, target: anchor, closingExtent: 0, previousOverflow };
      close.current?.focus({ preventScroll: true });
    }
    const target = opening ? fullTarget() : anchorPose(r, radius());
    if (!opening || l.dataset.phase === "open") {
      f.closingExtent = opening ? 0 : l.scrollHeight;
      f.motion.to({ ...f.motion.peek(), scroll: l.scrollTop }, false, true);
      if (opening) target.scroll = l.scrollTop;
    }
    l.dataset.phase = opening ? "opening" : "closing"; f.opening = opening; f.target = target;
    f.motion.to(target, opening, prefersReducedMotion(), () => { if (!opening) release(); else l.dataset.phase = "open"; });
  };
  useLayoutEffect(() => { if (expanded) run(true); else if (flight.current) run(false); }, [expanded]);
  useLayoutEffect(() => () => release(), []);
  useLayoutEffect(() => attachShadowLight(root.current!, ".fboard-xcard-card"), []);
  useLayoutEffect(() => {
    if (variant !== "document") return;
    const rest = () => { if (!flight.current) project(latest.current.width); };
    rest(); window.addEventListener("resize", rest); return () => window.removeEventListener("resize", rest);
  }, [width, height, variant]);
  useLayoutEffect(() => {
    if (!expanded) return;
    const refit = () => { const f = flight.current, l = layer.current; if (f?.opening && l?.dataset.phase === "open") f.motion.to({ ...fullTarget(), scroll: l.scrollTop }, true, true); };
    const key = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape" && !event.defaultPrevented) { event.preventDefault(); setExpanded(false); } };
    const observer = new ResizeObserver(refit); for (const node of [page.current, extrasNode.current]) if (node) observer.observe(node);
    document.addEventListener("keydown", key); window.addEventListener("resize", refit);
    return () => { observer.disconnect(); document.removeEventListener("keydown", key); window.removeEventListener("resize", refit); };
  }, [expanded, setExpanded]);

  const open = (event: MouseEvent<HTMLElement>, wanted: "click" | "doubleClick") => {
    if (expanded || trigger !== wanted || (event.target as Element).closest(interactive)) return;
    setExpanded(true);
  };
  const keyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!expanded && trigger !== "none" && event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); setExpanded(true); }
  };
  const body = typeof children === "function" ? children({ expanded }) : children;
  return <div ref={root} className={`fboard-standalone fboard-xcard ${className}`} data-variant={variant} data-expanded={expanded || undefined}
    style={{ width, height, ...(props.radius === undefined ? {} : { "--fboard-radius": `${props.radius}px` }), ...style } as CSSProperties}>
    <div ref={layer} className="fboard-xcard-layer" onPointerDown={event => { if (event.target === event.currentTarget && expanded) setExpanded(false); }}>
      <div ref={card} className="fboard-xcard-card" role={expanded ? "dialog" : trigger === "none" ? "group" : "button"} aria-modal={expanded || undefined}
        aria-expanded={expanded || trigger === "none" ? undefined : false} aria-label={label} tabIndex={expanded || trigger === "none" ? -1 : 0}
        onClick={event => open(event, "click")} onDoubleClick={event => open(event, "doubleClick")} onKeyDown={keyDown}>
        {variant === "document" ? <div ref={page} className="fboard-xcard-page">{body}</div>
          : variant === "image" ? <div ref={media} className="fboard-xcard-media"><ImageViewport active={expanded} naturalWidth={image?.naturalWidth ?? width} naturalHeight={image?.naturalHeight ?? height}>{body}</ImageViewport></div>
          : body}
        {variant === "image" && extras ? <div ref={extrasNode} className="fboard-xcard-extras">{extras}</div> : null}
      </div>
      <button ref={close} type="button" className="fboard-xcard-close" hidden={!expanded} aria-label={`Close ${label}`} title="Close (Esc)" onClick={() => setExpanded(false)}>×</button>
    </div>
  </div>;
}
