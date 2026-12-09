/** Number formatting and rounding that match the Python planner's output. */

export const round2 = (x: number): number => Math.round(x * 100) / 100;

/** Python's round(): halves go to the even neighbour. */
export function roundHalfEven(x: number): number {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}

/** 83.5 -> "1:23.50" */
export function formatTime(seconds: number): string {
  const t = Math.max(seconds, 0);
  const m = Math.floor(t / 60);
  return `${String(m)}:${(t - 60 * m).toFixed(2).padStart(5, "0")}`;
}

/** Python's "{:g}" for the small numbers the planner prints: 6 significant digits, no trailing zeros. */
export const formatG = (x: number): string => String(Number(x.toPrecision(6)));
