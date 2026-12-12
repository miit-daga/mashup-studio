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

/** Moves `value` into the sorted window in place of `old`, keeping it sorted. */
function replaceSorted(window: Float64Array, old: number, value: number): void {
  let i = window.indexOf(old);
  while (i > 0 && f64(window, i - 1) > value) {
    window[i] = f64(window, i - 1);
    i--;
  }
  while (i < window.length - 1 && f64(window, i + 1) < value) {
    window[i] = f64(window, i + 1);
    i++;
  }
  window[i] = value;
}

/** Running median of odd `size` over input[0..n), edges padded with the end values. */
export function slidingMedian(input: Float64Array, size: number): Float64Array {
  const n = input.length;
  const half = Math.floor(size / 2);
  const out = new Float64Array(n);
  if (n === 0) return out;
  const value = (i: number): number => f64(input, Math.min(n - 1, Math.max(0, i)));
  const window = Float64Array.from({ length: size }, (_, j) => value(j - half)).sort();
  for (let i = 0; i < n; i++) {
    out[i] = f64(window, half);
    replaceSorted(window, value(i - half), value(i + half + 1));
  }
  return out;
}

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

/** Pearson correlation of two equal-length vectors; 0 when either is flat. */
export function correlation(a: readonly number[], b: readonly number[]): number {
  const ma = mean(a);
  const mb = mean(b);
  let ab = 0;
  let aa = 0;
  let bb = 0;
  a.forEach((x, i) => {
    const dx = x - ma;
    const dy = at(b, i) - mb;
    ab += dx * dy;
    aa += dx * dx;
    bb += dy * dy;
  });
  return aa > 0 && bb > 0 ? ab / Math.sqrt(aa * bb) : 0;
}
