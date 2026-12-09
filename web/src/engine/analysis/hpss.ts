import { f32, f64 } from "./series";
import type { Grid } from "./spectrogram";

/**
 * Median-filter harmonic/percussive separation (Fitzgerald 2010, librosa.decompose.hpss):
 * sustained notes are smooth along time, drum hits are smooth along frequency, so a median
 * across time keeps the first and a median across frequency keeps the second.
 */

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

export interface HpssOptions {
  /** Median length along time, frames (odd). */
  readonly timeSize: number;
  /** Median length along frequency, bins (odd). */
  readonly freqSize: number;
  /** Harmonic must exceed margin x percussive to pass; 2 = librosa.effects.harmonic(margin=2). */
  readonly margin: number;
}

/** Harmonic part of a magnitude grid: each cell scaled by the soft mask H^2 / (H^2 + (mP)^2). */
export function harmonicPart(grid: Grid, options: HpssOptions): Grid {
  const { frames, bins, data } = grid;
  const out = new Float32Array(data.length);
  const column = new Float64Array(frames);
  const harmonic = new Float32Array(data.length);
  for (let k = 0; k < bins; k++) {
    for (let t = 0; t < frames; t++) column[t] = f32(data, t * bins + k);
    slidingMedian(column, options.timeSize).forEach((v, t) => {
      harmonic[t * bins + k] = v;
    });
  }
  const row = new Float64Array(bins);
  for (let t = 0; t < frames; t++) {
    row.set(data.subarray(t * bins, (t + 1) * bins));
    slidingMedian(row, options.freqSize).forEach((p, k) => {
      const i = t * bins + k;
      const h2 = f32(harmonic, i) ** 2;
      const total = h2 + (options.margin * p) ** 2;
      out[i] = total > 0 ? (f32(data, i) * h2) / total : 0;
    });
  }
  return { frames, bins, data: out };
}
