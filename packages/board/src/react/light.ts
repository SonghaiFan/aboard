/**
 * Cursor-as-light: while the pointer is over a card, write its position relative to the
 * card's centre (-1…1) to --board-lx / --board-ly. The elevation tokens use these to cast
 * the shadow away from the cursor; the existing box-shadow transition smooths every change.
 * Mouse and pen only; skipped under reduced motion.
 */
export function attachShadowLight(root: HTMLElement, selector: string) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let lit: HTMLElement | null = null, frame = 0, last: PointerEvent | null = null;
  let pile: HTMLElement[] = [];
  const clear = () => {
    if (lit) { lit.style.removeProperty("--board-lx"); lit.style.removeProperty("--board-ly"); lit = null; }
    for (const sheet of pile) delete sheet.dataset.pileHover; pile = [];
  };
  const apply = () => {
    frame = 0; const event = last; if (!event) return;
    const hit = (event.target as Element | null)?.closest<HTMLElement>(selector) ?? null, stack = hit?.dataset.stack;
    // A closed pile is one object: every sheet shows the hover, and its base (largest) casts the shadow.
    const sheets = stack ? [...root.querySelectorAll<HTMLElement>(`[data-stack="${CSS.escape(stack)}"]`)] : [];
    const card = sheets.find(sheet => sheet.dataset.pile === "base") ?? hit;
    if (card !== lit) { clear(); pile = sheets; for (const sheet of sheets) sheet.dataset.pileHover = ""; }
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
type Grip = (typeof GRIPS)[number];
let sampler: CanvasRenderingContext2D | null | undefined;
const parse = (color: string) => { const m = color.match(/[\d.]+/g); return m && m.length >= 3 ? { r: +m[0], g: +m[1], b: +m[2], a: m.length > 3 ? +m[3] : 1 } : null; };
const luminance = ({ r, g, b }: { r: number; g: number; b: number }) => (.2126 * r + .7152 * g + .0722 * b) / 255;
/** Average colour of the photo under a screen point (object-fit: cover), or null if it cannot be read. */
function imageTone(img: HTMLImageElement, x: number, y: number) {
  if (!img.complete || !img.naturalWidth) return null;
  if (sampler === undefined) sampler = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!sampler) return null;
  const rect = img.getBoundingClientRect(), scale = Math.max(rect.width / img.naturalWidth, rect.height / img.naturalHeight);
  const ox = (rect.width - img.naturalWidth * scale) / 2, oy = (rect.height - img.naturalHeight * scale) / 2, size = 24 / scale;
  const sx = (x - rect.left - ox) / scale - size / 2, sy = (y - rect.top - oy) / scale - size / 2;
  try {
    sampler.canvas.width = sampler.canvas.height = 4; sampler.clearRect(0, 0, 4, 4);
    sampler.drawImage(img, Math.max(0, sx), Math.max(0, sy), size, size, 0, 0, 4, 4);
    const data = sampler.getImageData(0, 0, 4, 4).data; let r = 0, g = 0, b = 0;
    for (let i = 0; i < data.length; i += 4) { r += data[i]; g += data[i + 1]; b += data[i + 2]; }
    return { r: r / 16, g: g / 16, b: b / 16 };
  } catch { return null; } // cross-origin pixels are unreadable
}
/** What the grip sits on: photo pixels if a photo is there, else the first opaque background beneath it. */
function surfaceTone(card: HTMLElement, x: number, y: number) {
  for (const element of document.elementsFromPoint(x, y)) {
    if (!card.contains(element) || element.closest(".fboard-resize")) continue;
    if (element instanceof HTMLImageElement) { const tone = imageTone(element, x, y); if (tone) return tone; continue; }
    const color = parse(getComputedStyle(element).backgroundColor);
    if (color && color.a > .5) return color;
  }
  return parse(getComputedStyle(card).backgroundColor) ?? { r: 255, g: 255, b: 255 };
}
/**
 * While the pointer is over a resizable card, show exactly one grip: the one nearest the pointer.
 * Writes data-grip and a contrasting --board-grip colour sampled from the card or photo under it.
 * Holds still during a resize.
 */
export function attachGripProximity(root: HTMLElement, selector = "[data-board-item]") {
  let near: HTMLElement | null = null, shown: Grip | null = null, frame = 0, last: PointerEvent | null = null;
  const clear = () => { if (near) { delete near.dataset.grip; near.style.removeProperty("--board-grip"); near.style.removeProperty("--board-grip-halo"); near = null; shown = null; } };
  const apply = () => {
    frame = 0; const event = last; if (!event || root.dataset.gesture === "resize") return;
    const card = (event.target as Element | null)?.closest<HTMLElement>(selector) ?? null;
    if (card !== near) clear();
    if (!card || !root.contains(card) || card.dataset.pocket === "true" || !card.querySelector(".fboard-resize")) return;
    const rect = card.getBoundingClientRect(), x = event.clientX - rect.left, y = event.clientY - rect.top;
    const points: Record<Grip, [number, number]> = { nw: [0, 0], n: [rect.width / 2, 0], ne: [rect.width, 0], e: [rect.width, rect.height / 2], se: [rect.width, rect.height], s: [rect.width / 2, rect.height], sw: [0, rect.height], w: [0, rect.height / 2] };
    let best: Grip = "se", distance = Infinity;
    for (const grip of GRIPS) { const [px, py] = points[grip], d = Math.hypot(x - px, y - py); if (d < distance) { distance = d; best = grip; } }
    near = card; card.dataset.grip = best;
    if (best === shown) return;
    shown = best;
    // Sample where the mark is drawn: about 10px inside the edge.
    const [px, py] = points[best], inset = (v: number, max: number) => v <= 0 ? 10 : v >= max ? max - 10 : v;
    const light = luminance(surfaceTone(card, rect.left + inset(px, rect.width), rect.top + inset(py, rect.height))) > .55;
    card.style.setProperty("--board-grip", light ? "rgb(0 0 0 / .78)" : "rgb(255 255 255 / .94)");
    card.style.setProperty("--board-grip-halo", light ? "rgb(255 255 255 / .55)" : "rgb(0 0 0 / .4)");
  };
  const move = (event: PointerEvent) => { if (event.pointerType === "touch") return; last = event; if (!frame) frame = requestAnimationFrame(apply); };
  const leave = () => { if (root.dataset.gesture === "resize") return; cancelAnimationFrame(frame); frame = 0; last = null; clear(); };
  const abort = new AbortController(), opts = { signal: abort.signal, passive: true };
  root.addEventListener("pointermove", move, opts); root.addEventListener("pointerleave", leave, opts); root.addEventListener("pointerup", move, opts);
  return () => { abort.abort(); cancelAnimationFrame(frame); clear(); };
}
