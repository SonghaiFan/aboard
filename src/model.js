const dimensions = { sticky: [220, 200], note: [280, 360], image: [300, 220], video: [300, 220], webclip: [280, 320], folder: [240, 200] };
const clone = value => structuredClone(value);
const clampScale = scale => Math.min(3, Math.max(0.15, scale));

export function createDocument() {
  return { version: 1, currentCanvas: 'home', canvases: [{ id: 'home', title: 'My space', icon: '◈', viewport: { x: 0, y: 0, scale: 1 } }], items: [] };
}

export function createItem(type, x, y, overrides = {}) {
  if (!Object.hasOwn(dimensions, type)) throw new Error('Unknown item type');
  const [width, height] = dimensions[type];
  return { id: globalThis.crypto?.randomUUID?.() ?? `item-${Date.now()}-${Math.random().toString(36).slice(2)}`, type, x, y, width, height, rotation: 0, zIndex: Date.now(), color: 'neutral', radiusKind: 1, canvasId: 'home', folderId: null, parentStack: null, title: type === 'folder' ? 'Untitled folder' : '', text: '', ...overrides };
}

export function screenToWorld(point, viewport) {
  return { x: (point.x - viewport.x) / viewport.scale, y: (point.y - viewport.y) / viewport.scale };
}

export function zoomAt(viewport, screenPoint, newScale) {
  if (!Number.isFinite(newScale)) throw new Error('Invalid scale');
  const world = screenToWorld(screenPoint, viewport);
  const scale = clampScale(newScale);
  return { x: screenPoint.x - world.x * scale, y: screenPoint.y - world.y * scale, scale };
}

export function rectIntersects(a, b) {
  return a.x <= b.x + b.width && a.x + a.width >= b.x && a.y <= b.y + b.height && a.y + a.height >= b.y;
}

export function selectedBounds(items) {
  if (!items.length) return null;
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const item of items) {
    const radians = (item.rotation || 0) * Math.PI / 180;
    const width = Math.abs(item.width * Math.cos(radians)) + Math.abs(item.height * Math.sin(radians));
    const height = Math.abs(item.width * Math.sin(radians)) + Math.abs(item.height * Math.cos(radians));
    const cx = item.x + item.width / 2, cy = item.y + item.height / 2;
    left = Math.min(left, cx - width / 2); top = Math.min(top, cy - height / 2);
    right = Math.max(right, cx + width / 2); bottom = Math.max(bottom, cy + height / 2);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

// Membership is persisted on items; scatter is a temporary presentation only.
export function createStack(items, stackId = globalThis.crypto?.randomUUID?.() ?? `stack-${Date.now()}-${Math.random().toString(36).slice(2)}`) {
  if (items.length < 2 || new Set(items.map(item => item.id)).size !== items.length) throw new Error('A stack needs at least two distinct items');
  if (!id(stackId)) throw new Error('Invalid stack identity');
  if (items.some(item => item.canvasId !== items[0].canvasId || item.folderId !== items[0].folderId)) throw new Error('Stack items must share a container');
  const bounds = selectedBounds(items);
  const cx = bounds.x + bounds.width / 2, cy = bounds.y + bounds.height / 2;
  const ordered = [...items].sort((a, b) => a.zIndex - b.zIndex || a.id.localeCompare(b.id));
  ordered.forEach((item, index) => {
    item.stackRestore ??= { x: item.x, y: item.y, rotation: item.rotation };
    item.parentStack = stackId;
    // A restrained fan is a reconstruction choice, not a recovered native constant.
    const depth = ordered.length - 1 - index;
    item.x = cx - item.width / 2 + Math.min(depth, 4) * 3;
    item.y = cy - item.height / 2 - Math.min(depth, 4) * 3;
    item.rotation = depth === 0 ? 0 : (depth % 2 ? -1 : 1) * Math.min(depth * 2, 6);
  });
  return stackId;
}

export function unstackItems(items, useRestore = true) {
  for (const item of items) {
    if (useRestore && item.stackRestore) Object.assign(item, item.stackRestore);
    item.parentStack = null;
    delete item.stackRestore;
  }
}

export function translateItems(items, dx, dy) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) throw new Error('Invalid translation');
  for (const item of items) {
    item.x += dx; item.y += dy;
    if (item.stackRestore) { item.stackRestore.x += dx; item.stackRestore.y += dy; }
  }
}

export function normalizeStacks(items) {
  const groups = new Map();
  for (const item of items) {
    if (!item.parentStack) { delete item.stackRestore; continue; }
    const group = groups.get(item.parentStack) ?? [];
    group.push(item); groups.set(item.parentStack, group);
  }
  for (const group of groups.values()) if (group.length < 2) unstackItems(group, false);
}

export function stackScatterLayout(items) {
  const layout = new Map();
  if (!items.length) return layout;
  const bounds = selectedBounds(items), gap = 28;
  const columns = items.length <= 3 ? items.length : Math.ceil(Math.sqrt(items.length)), rows = Math.ceil(items.length / columns);
  const widths = Array(columns).fill(0), heights = Array(rows).fill(0);
  items.forEach((item, index) => {
    widths[index % columns] = Math.max(widths[index % columns], item.width);
    heights[Math.floor(index / columns)] = Math.max(heights[Math.floor(index / columns)], item.height);
  });
  const totalWidth = widths.reduce((a, b) => a + b, 0) + gap * (columns - 1);
  const totalHeight = heights.reduce((a, b) => a + b, 0) + gap * (rows - 1);
  const left = bounds.x + bounds.width / 2 - totalWidth / 2, top = bounds.y + bounds.height / 2 - totalHeight / 2;
  items.forEach((item, index) => {
    const column = index % columns, row = Math.floor(index / columns);
    const x = left + widths.slice(0, column).reduce((a, b) => a + b, 0) + column * gap + (widths[column] - item.width) / 2;
    const y = top + heights.slice(0, row).reduce((a, b) => a + b, 0) + row * gap + (heights[row] - item.height);
    layout.set(item.id, { x, y, width: item.width, height: item.height, rotation: 0 });
  });
  return layout;
}

const check = (condition, message) => { if (!condition) throw new Error(`Invalid document: ${message}`); };
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const finite = value => Number.isFinite(value) && Math.abs(value) <= 1e8;
const string = (value, max = 100000) => typeof value === 'string' && value.length <= max;
const id = value => string(value, 200) && value.length > 0;
const viewportValid = value => record(value) && finite(value.x) && finite(value.y) && Number.isFinite(value.scale) && value.scale >= 0.15 && value.scale <= 3;
function safeSource(value) {
  return /^\/assets\/[a-zA-Z0-9_./-]+$/.test(value) && !value.split('/').includes('..') && !/\.svg$/i.test(value)
    || /^data:(?:image\/(?:png|jpeg|jpg|gif|webp|avif)|video\/(?:mp4|webm|ogg));base64,[A-Za-z0-9+/]*={0,2}$/.test(value);
}
function safeURL(value) {
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password; } catch { return false; }
}

// Import through a whitelist so arbitrary markup and unknown fields are never hydrated.
export function validateDocument(input) {
  check(record(input) && input.version === 1, 'unsupported format');
  check(Array.isArray(input.canvases) && input.canvases.length > 0 && input.canvases.length <= 100, 'canvas count');
  check(Array.isArray(input.items) && input.items.length <= 2000, 'item count');
  const canvasIds = new Set();
  const canvases = input.canvases.map(canvas => {
    check(record(canvas) && id(canvas.id) && !canvasIds.has(canvas.id), 'canvas identity');
    check(string(canvas.title, 1000) && string(canvas.icon, 100) && viewportValid(canvas.viewport), 'canvas fields');
    canvasIds.add(canvas.id);
    return { id: canvas.id, title: canvas.title, icon: canvas.icon, viewport: { x: canvas.viewport.x, y: canvas.viewport.y, scale: canvas.viewport.scale } };
  });
  check(canvasIds.has(input.currentCanvas), 'active canvas');
  const itemIds = new Set();
  const items = input.items.map(item => {
    check(record(item) && id(item.id) && !itemIds.has(item.id) && Object.hasOwn(dimensions, item.type), 'item identity or type');
    check([item.x, item.y, item.rotation, item.zIndex].every(Number.isFinite) && finite(item.x) && finite(item.y), 'item geometry');
    check(Number.isFinite(item.width) && item.width > 0 && item.width <= 10000 && Number.isFinite(item.height) && item.height > 0 && item.height <= 10000, 'item size');
    check(canvasIds.has(item.canvasId) && (item.folderId === null || id(item.folderId)), 'item location');
    check(string(item.title, 1000) && string(item.text) && string(item.color, 40) && /^[a-zA-Z0-9#(),.% -]+$/.test(item.color), 'item content');
    itemIds.add(item.id);
    const clean = Object.fromEntries(['id', 'type', 'x', 'y', 'width', 'height', 'rotation', 'zIndex', 'color', 'canvasId', 'folderId', 'title', 'text'].map(key => [key, item[key]]));
    check(item.radiusKind === undefined || item.radiusKind === 0 || item.radiusKind === 1, 'corner style');
    clean.radiusKind = item.radiusKind ?? 1;
    check(item.parentStack == null || id(item.parentStack), 'stack identity');
    clean.parentStack = item.parentStack ?? null;
    if (item.stackRestore != null) {
      check(record(item.stackRestore) && ['x', 'y', 'rotation'].every(key => finite(item.stackRestore[key])), 'stack restore geometry');
      clean.stackRestore = { x: item.stackRestore.x, y: item.stackRestore.y, rotation: item.stackRestore.rotation };
    }
    if (item.src != null) { check(string(item.src, 30e6) && safeSource(item.src), 'media source'); clean.src = item.src; }
    if (item.url != null) { check(string(item.url, 10000) && safeURL(item.url), 'web URL'); clean.url = item.url; }
    if (item.viewport != null) { check(item.type === 'folder' && viewportValid(item.viewport), 'folder viewport'); clean.viewport = { x: item.viewport.x, y: item.viewport.y, scale: item.viewport.scale }; }
    return clean;
  });
  const byId = new Map(items.map(item => [item.id, item]));
  for (const item of items) {
    const visited = new Set([item.id]);
    let folderId = item.folderId;
    while (folderId !== null) {
      const parent = byId.get(folderId);
      check(parent?.type === 'folder' && parent.canvasId === item.canvasId && !visited.has(folderId), 'folder reference or cycle');
      visited.add(folderId); folderId = parent.folderId;
    }
  }
  const stackContainers = new Map();
  for (const item of items) {
    if (!item.parentStack) continue;
    const container = stackContainers.get(item.parentStack);
    check(!container || (container.canvasId === item.canvasId && container.folderId === item.folderId), 'stack container');
    stackContainers.set(item.parentStack, item);
  }
  normalizeStacks(items);
  return { version: 1, currentCanvas: input.currentCanvas, canvases, items };
}

export class History {
  constructor() { this.past = []; this.future = []; }
  push(document) { this.past.push(clone(document)); if (this.past.length > 60) this.past.shift(); this.future = []; }
  undo(current) { if (!this.past.length) return null; this.future.push(clone(current)); return this.past.pop(); }
  redo(current) { if (!this.future.length) return null; this.past.push(clone(current)); return this.future.pop(); }
}
