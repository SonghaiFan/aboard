import { DOCUMENT_SIZE, type BoardDocument, type BoardItem } from "@franklin-board/react";

/**
 * Dev-only stress mode: `/?stress=500` seeds 500 cards, `&images=20` makes 20 of them generated
 * 1600×1200 PNG photos. It saves to its own throwaway key (cleared on load and on leaving the page),
 * never to the real whiteboard key. Measurement hooks live on `window.__stress`.
 */
export const STRESS_KEY = "franklin-whiteboard-stress";
export interface StressConfig { count: number; images: number }
export interface SaveTiming { stringify: number; setItem: number; bytes: number; ok: boolean; at: number }
export interface StressHooks { config: StressConfig; started: number; seeded?: number; mounted?: number; painted?: number; saves: SaveTiming[]; [key: string]: unknown }
declare global { interface Window { __stress?: StressHooks } }

const local = () => ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) || location.hostname.endsWith(".localhost");
export function stressConfig(): StressConfig | null {
  const params = new URLSearchParams(location.search), count = Number(params.get("stress"));
  if (!params.has("stress") || !local() || !Number.isInteger(count) || count < 1) return null;
  return { count: Math.min(count, 20000), images: Math.max(0, Math.min(count, Number(params.get("images")) || 0)) };
}

/** Deterministic, so every run of the same N lays out the same board. */
function random(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const words = "idea plan sketch margin quiet detail thread draft notes pattern signal colour paper light corner field outline motion layer".split(" ");
const sentence = (rand: () => number, length: number) => Array.from({ length }, () => words[Math.floor(rand() * words.length)]).join(" ");

/** A photo-like picture: gradients, shapes and grain, so it compresses like a real one (PNG ≈4.8 MB, JPEG 0.85 ≈0.6 MB as a data URL). */
export function makePhoto(index: number, width = 1600, height = 1200, type = "image/png") {
  const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
  const context = canvas.getContext("2d")!, rand = random(index + 1), hue = Math.floor(rand() * 360);
  const sky = context.createLinearGradient(0, 0, width * rand(), height);
  sky.addColorStop(0, `hsl(${hue} 55% 72%)`); sky.addColorStop(1, `hsl(${(hue + 60) % 360} 45% 32%)`);
  context.fillStyle = sky; context.fillRect(0, 0, width, height);
  for (let i = 0; i < 40; i++) {
    context.fillStyle = `hsl(${(hue + rand() * 120) % 360} ${30 + rand() * 50}% ${20 + rand() * 60}% / ${.15 + rand() * .5})`;
    context.beginPath(); context.ellipse(rand() * width, rand() * height, 40 + rand() * 400, 30 + rand() * 300, rand() * Math.PI, 0, Math.PI * 2); context.fill();
  }
  const pixels = context.getImageData(0, 0, width, height), data = pixels.data;
  for (let i = 0; i < data.length; i += 4) { const grain = (rand() - .5) * 26; data[i] += grain; data[i + 1] += grain; data[i + 2] += grain; }
  context.putImageData(pixels, 0, 0);
  context.fillStyle = "rgb(255 255 255 / .85)"; context.font = "bold 120px system-ui"; context.fillText(`#${index + 1}`, 60, height - 80);
  return canvas.toDataURL(type, .85);
}
export const imageItem = (id: string, x: number, y: number, src: string, index: number): BoardItem => ({ id, type: "image", x, y, width: 320, height: 240,
  data: { src, title: `stress-photo-${index + 1}.png`, caption: "", naturalWidth: 1600, naturalHeight: 1200 } });

/**
 * Exactly `count` items: about 1 folder (5–10 children) per 60 items, one 2–6 card stack per 15,
 * a quarter documents, the rest sticky notes. Top-level cards sit on a grid from the origin outwards.
 */
export function stressDocument({ count, images }: StressConfig): BoardDocument {
  const rand = random(count), items: BoardItem[] = [];
  let made = 0, cell = 0, photo = 0;
  const columns = Math.max(4, Math.ceil(Math.sqrt(count / 1.48 * 2)));
  const spot = () => { const index = cell++; return { x: 60 + (index % columns) * 270, y: 110 + Math.floor(index / columns) * 340 }; };
  const card = (id: string, x: number, y: number, extra: Partial<BoardItem> = {}): BoardItem => {
    made++;
    if (photo < images && made % Math.max(1, Math.floor(count / images)) === 0) return { ...imageItem(id, x, y, makePhoto(photo), photo++), ...extra };
    if (rand() < .25) return { id, type: "text", x, y, ...DOCUMENT_SIZE, data: { title: `Document ${made}`, text: `${sentence(rand, 30)}\n\n${sentence(rand, 40)}` }, ...extra };
    return { id, type: "sticky", x, y, width: 210, height: 170, data: { text: sentence(rand, 4 + Math.floor(rand() * 14)), tone: Math.floor(rand() * 6) }, ...extra };
  };
  while (made < count) {
    const left = count - made, roll = rand(), { x, y } = spot();
    if (left >= 7 && roll < .025) {
      const id = `folder-${made}`, children = Math.min(left - 1, 5 + Math.floor(rand() * 6));
      items.push({ id, type: "folder", kind: "folder", x, y, width: 240, height: 170, data: { title: `Folder ${made}` } }); made++;
      for (let i = 0; i < children; i++) items.push(card(`f${made}`, (i % 4) * 230, Math.floor(i / 4) * 200, { folderId: id }));
    } else if (left >= 3 && roll < .025 + .099) {
      const id = `stack-${made}`, size = Math.min(left, 2 + Math.floor(rand() * 5));
      for (let i = 0; i < size; i++) items.push(card(`s${made}`, x + i * 14, y + i * 10, { stackId: id }));
    } else items.push(card(`c${made}`, x, y));
  }
  return { version: 1, items };
}
