/** Times as people type and read them on the site: "1:05", "1:05.5", "83". */

/** "1:23", "83", "1:02:03.5" to seconds; null when empty or not a time. */
export function parseTime(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "" || !/^\d+(:\d+)*(\.\d+)?$/.test(trimmed)) return null;
  return trimmed.split(":").reduce((total, part) => total * 60 + Number(part), 0);
}

/** Seconds to "m:ss" (decimals = 0), "m:ss.d" (1) or "m:ss.dd" (2, the studio's cut times). */
export function formatTime(seconds: number, decimals: 0 | 1 | 2 = 2): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  const width = decimals === 0 ? 2 : 3 + decimals;
  const text = decimals === 0 ? String(Math.floor(rest)) : rest.toFixed(decimals);
  return `${String(minutes)}:${text.padStart(width, "0")}`;
}

/** A copy of `items` with the item at `from` moved to `to`; unchanged when `to` is out of range. */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const copy = [...items];
  const [item] = copy.splice(from, 1);
  if (item === undefined || to < 0 || to > copy.length) return [...items];
  copy.splice(to, 0, item);
  return copy;
}
