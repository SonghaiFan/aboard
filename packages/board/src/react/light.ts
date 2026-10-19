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
