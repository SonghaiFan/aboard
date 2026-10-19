import type { PresentationPose } from "../core/presentation.js";
import { cancelFrame, requestFrame } from "./frame.js";
import { presentationSpring, sampleSpring } from "./spring.js";
const keys = ["x", "y", "width", "height", "rotation", "radius", "reveal", "scroll"] as const;
/** Legacy presentation channels/rest thresholds; interrupt from the last painted frame. */
export function createPresentationMotion(initial: PresentationPose, paint: (pose: PresentationPose, settled: boolean) => void) {
  let current = { ...initial }, target = { ...initial }, frame = 0;
  let safety: ReturnType<typeof setTimeout> | undefined, completion: (() => void) | undefined;
  const stop = () => { cancelFrame(frame); frame = 0; clearTimeout(safety); completion = undefined; };
  const finish = () => { cancelFrame(frame); frame = 0; clearTimeout(safety); current = { ...target }; paint(current, true); const done = completion; completion = undefined; done?.(); };
  return {
    peek: () => ({ ...current }),
    to(next: PresentationPose, opening: boolean, reduced: boolean, done?: () => void) {
      stop(); target = { ...next }; completion = done;
      if (reduced || keys.every(key => current[key] === target[key])) { finish(); return; }
      const from = { ...current }, start = performance.now(), spring = presentationSpring(opening);
      const tick = (now: number) => {
        let settled = true;
        for (const key of keys) {
          const value = sampleSpring(from[key], target[key], 0, (now - start) / 1000, spring);
          current[key] = value.position;
          settled &&= Math.abs(value.position - target[key]) < .04 && Math.abs(value.velocity) < .15;
        }
        if (settled) finish(); else { paint(current, false); frame = requestFrame(tick); }
      };
      // First frame paints the exact measured anchor, including corners and scroll.
      paint(current, false); frame = requestFrame(tick); safety = setTimeout(finish, 4200);
    },
    finish,
    dispose: stop,
  };
}
