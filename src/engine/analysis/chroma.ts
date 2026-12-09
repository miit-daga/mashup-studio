import { f64 } from "./series";

/**
 * STFT chroma filterbank after librosa.filters.chroma (tuning assumed 0): each FFT bin
 * spreads over the pitch classes with a Gaussian bump around its own pitch, as wide as the
 * bin is in semitones, so coarse low bins smear while fine high bins stay sharp.
 */

export const PITCH_CLASSES = 12;
/** Octave weighting centred five octaves above A0 (880 Hz), two octaves wide. */
const CENTRE_OCTAVE = 5;
const OCTAVE_WIDTH = 2;

export interface ChromaOptions {
  readonly sampleRate: number;
  readonly nFft: number;
  /** Use FFT bins [1, bins); higher bins are ignored. */
  readonly bins: number;
  /** Weight bins by a Gaussian over octaves (librosa's default) instead of equally. */
  readonly octaveWeighting: boolean;
}

/** Signed distance from x to y around a circle of 12, in -6..6. */
const wrap = (d: number): number => ((((d + 6) % 12) + 12) % 12) - 6;

/** Semitones above A0 (27.5 Hz). */
const semitonesAboveA0 = (hz: number): number => 12 * Math.log2(hz / 27.5);

/** Row-major 12 x bins weights; row 0 is C. */
export function chromaFilter(options: ChromaOptions): Float64Array {
  const { bins, sampleRate, nFft } = options;
  const weights = new Float64Array(PITCH_CLASSES * bins);
  for (let k = 1; k < bins; k++) {
    const pitch = semitonesAboveA0((k * sampleRate) / nFft);
    const width = Math.max(1, semitonesAboveA0(((k + 1) * sampleRate) / nFft) - pitch);
    const column = Array.from({ length: PITCH_CLASSES }, (_, c) =>
      Math.exp(-0.5 * ((2 * wrap(pitch - 3 - c)) / width) ** 2),
    );
    const norm = Math.hypot(...column);
    const octave = pitch / 12 - CENTRE_OCTAVE;
    const scale = options.octaveWeighting ? Math.exp(-0.5 * (octave / OCTAVE_WIDTH) ** 2) : 1;
    column.forEach((w, c) => {
      weights[c * bins + k] = (w / norm) * scale;
    });
  }
  return weights;
}

/** Projects one spectrum (at least `bins` values) onto the pitch classes, scaled to max 1. */
export function chromaVector(
  filter: Float64Array,
  spectrum: Float64Array,
  out: Float64Array,
): void {
  const bins = filter.length / PITCH_CLASSES;
  let peak = 0;
  for (let c = 0; c < PITCH_CLASSES; c++) {
    let sum = 0;
    for (let k = 0; k < bins; k++) sum += f64(filter, c * bins + k) * f64(spectrum, k);
    out[c] = sum;
    peak = Math.max(peak, sum);
  }
  if (peak > 0) for (let c = 0; c < PITCH_CLASSES; c++) out[c] = f64(out, c) / peak;
}
