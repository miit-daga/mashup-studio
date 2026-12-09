/**
 * Small numeric helpers over plain and typed arrays. Index reads go through the readers below
 * so the compiler's "possibly undefined" is settled in one place (an out-of-range read gives 0).
 */

export const at = (a: ArrayLike<number>, i: number): number => a[i] ?? 0;

/**
 * Readers for hot loops, one element type each. A single shared reader sees every array type,
 * goes megamorphic and stops being inlined, which made the whole analysis about 3x slower.
 */
export const f64 = (a: Float64Array, i: number): number => a[i] ?? 0;
export const f32 = (a: Float32Array, i: number): number => a[i] ?? 0;

export function mean(a: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += at(a, i);
  return a.length > 0 ? sum / a.length : 0;
}

/** Population standard deviation, as numpy's default. */
export function std(a: ArrayLike<number>): number {
  const m = mean(a);
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (at(a, i) - m) ** 2;
  return a.length > 0 ? Math.sqrt(sum / a.length) : 0;
}

/** Percentile with linear interpolation between order statistics (numpy's default). */
export function percentile(a: ArrayLike<number>, q: number): number {
  if (a.length === 0) return 0;
  const sorted = Float64Array.from(a).sort();
  const pos = (q / 100) * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.min(lo + 1, sorted.length - 1);
  return at(sorted, lo) + (pos - lo) * (at(sorted, hi) - at(sorted, lo));
}

export const median = (a: ArrayLike<number>): number => percentile(a, 50);

/** Index of the first largest value in a[from, to). */
export function argmax(a: ArrayLike<number>, from = 0, to = a.length): number {
  let best = from;
  for (let i = from + 1; i < to; i++) if (at(a, i) > at(a, best)) best = i;
  return best;
}

/** Offset of the vertex of the parabola through three equally spaced points, in samples. */
export function parabolicOffset(y0: number, y1: number, y2: number): number {
  const d = y0 - 2 * y1 + y2;
  return d === 0 ? 0 : (0.5 * (y0 - y2)) / d;
}

export function diff(a: readonly number[]): number[] {
  return a.slice(1).map((v, i) => v - at(a, i));
}

/** (v - mean) / std, the scale-free form used to add unrelated features. */
export function zScore(a: ArrayLike<number>): Float64Array {
  const m = mean(a);
  const s = std(a) + 1e-9;
  return Float64Array.from(a, (v) => (v - m) / s);
}

/** Rounds to a fixed number of decimals, as the reference results are stored. */
export function round(value: number, decimals: number): number {
  const scale = 10 ** decimals;
  return Math.round(value * scale) / scale;
}
