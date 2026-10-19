/**
 * One requestAnimationFrame for every spring on the page. Opening a folder of hundreds of cards then
 * costs one browser callback per frame, and all transform writes land in the same task.
 * Same contract as requestAnimationFrame/cancelAnimationFrame: ids are positive and never reused.
 */
const callbacks = new Map<number, FrameRequestCallback>();
let nextId = 1, handle = 0;
const run = (now: number) => {
  handle = 0;
  const due = [...callbacks.values()]; callbacks.clear();
  for (const callback of due) callback(now);
};
export function requestFrame(callback: FrameRequestCallback) {
  const id = nextId++;
  callbacks.set(id, callback);
  if (!handle) handle = requestAnimationFrame(run);
  return id;
}
export function cancelFrame(id: number) {
  callbacks.delete(id);
  if (!callbacks.size && handle) { cancelAnimationFrame(handle); handle = 0; }
}
