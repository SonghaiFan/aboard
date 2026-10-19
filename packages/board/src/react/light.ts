/**
 * Cursor-as-light: while the pointer is over a card, write its position relative to the
 * card's centre (-1…1) to --board-lx / --board-ly. The elevation tokens use these to cast
 * the shadow away from the cursor; the existing box-shadow transition smooths every change.
 * Mouse and pen only; skipped under reduced motion.
 */
export function attachShadowLight(root: HTMLElement, selector: string) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let lit: HTMLElement | null = null, frame = 0, last: PointerEvent | null = null;
  const clear = () => { if (lit) { lit.style.removeProperty("--board-lx"); lit.style.removeProperty("--board-ly"); lit = null; } };
  const apply = () => {
    frame = 0; const event = last; if (!event) return;
    const card = (event.target as Element | null)?.closest<HTMLElement>(selector) ?? null;
    if (card !== lit) clear();
    if (!card || !root.contains(card)) return;
    const rect = card.getBoundingClientRect(); if (!rect.width || !rect.height) return;
    const x = Math.max(-1, Math.min(1, (event.clientX - rect.left) / rect.width * 2 - 1));
    const y = Math.max(-1, Math.min(1, (event.clientY - rect.top) / rect.height * 2 - 1));
    card.style.setProperty("--board-lx", x.toFixed(3)); card.style.setProperty("--board-ly", y.toFixed(3)); lit = card;
  };
  const move = (event: PointerEvent) => {
    if (event.pointerType === "touch" || reduced.matches) { clear(); return; }
    last = event; if (!frame) frame = requestAnimationFrame(apply);
  };
  const leave = () => { cancelAnimationFrame(frame); frame = 0; last = null; clear(); };
  const abort = new AbortController(), opts = { signal: abort.signal, passive: true };
  root.addEventListener("pointermove", move, opts); root.addEventListener("pointerleave", leave, opts); window.addEventListener("blur", leave, { signal: abort.signal });
  return () => { abort.abort(); leave(); };
}

const GRIPS = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
/**
 * Show one resize grip at a time: the one nearest the pointer, once the pointer is within reach
 * of it. Writes data-grip on the card; CSS fades that grip in. Holds still during a resize.
 */
export function attachGripProximity(root: HTMLElement, selector = "[data-board-item]") {
  let near: HTMLElement | null = null, frame = 0, last: PointerEvent | null = null;
  const clear = () => { if (near) { delete near.dataset.grip; near = null; } };
  const apply = () => {
    frame = 0; const event = last; if (!event || root.dataset.gesture === "resize") return;
    const card = (event.target as Element | null)?.closest<HTMLElement>(selector) ?? null;
    if (card !== near) clear();
    if (!card || !root.contains(card) || card.dataset.pocket === "true" || !card.querySelector(".fboard-resize")) return;
    const rect = card.getBoundingClientRect(), x = event.clientX - rect.left, y = event.clientY - rect.top;
    const points = { nw: [0, 0], n: [rect.width / 2, 0], ne: [rect.width, 0], e: [rect.width, rect.height / 2], se: [rect.width, rect.height], s: [rect.width / 2, rect.height], sw: [0, rect.height], w: [0, rect.height / 2] };
    let best: (typeof GRIPS)[number] = "se", distance = Infinity;
    for (const grip of GRIPS) { const [px, py] = points[grip], d = Math.hypot(x - px, y - py); if (d < distance) { distance = d; best = grip; } }
    const reach = Math.min(44, Math.max(24, Math.min(rect.width, rect.height) * .3));
    if (distance <= reach) { card.dataset.grip = best; near = card; } else clear();
  };
  const move = (event: PointerEvent) => { if (event.pointerType === "touch") return; last = event; if (!frame) frame = requestAnimationFrame(apply); };
  const leave = () => { if (root.dataset.gesture === "resize") return; cancelAnimationFrame(frame); frame = 0; last = null; clear(); };
  const abort = new AbortController(), opts = { signal: abort.signal, passive: true };
  root.addEventListener("pointermove", move, opts); root.addEventListener("pointerleave", leave, opts); root.addEventListener("pointerup", event => { last = event; if (!frame) frame = requestAnimationFrame(apply); }, opts);
  return () => { abort.abort(); cancelAnimationFrame(frame); clear(); };
}
