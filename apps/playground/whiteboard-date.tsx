import { useSyncExternalStore } from "react";

/** One shared clock, so dated notes turn "past" on time without every card keeping its own timer. */
let now = Date.now(), timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  timer ??= setInterval(() => { now = Date.now(); listeners.forEach(notify => notify()); }, 30_000);
  return () => { listeners.delete(listener); if (!listeners.size) { clearInterval(timer); timer = undefined; } };
}
const getNow = () => now;
const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** "Today · 15:30", "Tomorrow", "Wed", "22 Oct". Past once the day, or the time, has gone. */
export function describeWhen(value: string, at: number) {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(value);
  if (!match) return null;
  const [, year, month, day, hours, minutes] = match;
  const when = new Date(+year, +month - 1, +day, hours ? +hours : 0, minutes ? +minutes : 0);
  const days = Math.round((startOfDay(when) - startOfDay(new Date(at))) / 86_400_000);
  const name = days === 0 ? "Today" : days === 1 ? "Tomorrow" : days === -1 ? "Yesterday"
    : Math.abs(days) < 7 ? when.toLocaleDateString(undefined, { weekday: "short" }) : when.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return { label: hours ? `${name} · ${hours}:${minutes}` : name, today: days === 0, past: hours ? when.getTime() < at : days < 0 };
}
export function WhenChip({ value }: { value: string }) {
  const at = useSyncExternalStore(subscribe, getNow, getNow), when = describeWhen(value, at);
  return when && <time className="wb-when" dateTime={value} data-today={when.today || undefined} data-past={when.past || undefined}>{when.label}</time>;
}
