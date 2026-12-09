import { f32, slidingMedian } from "./series";
import type { Grid } from "./spectrogram";

/**
 * Median-filter harmonic/percussive separation (Fitzgerald 2010, librosa.decompose.hpss):
 * sustained notes are smooth along time, drum hits are smooth along frequency, so a median
 * across time keeps the first and a median across frequency keeps the second.
 */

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
