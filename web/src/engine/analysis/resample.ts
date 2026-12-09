import type { Stereo } from "../types";
import { f32, f64 } from "./series";

/**
 * Band-limited resampling with a Blackman-windowed sinc. The cutoff sits just below the
 * lower of the two Nyquist frequencies, so content that would alias when decimating is
 * removed first. The kernel is tabulated finely and read at the nearest entry.
 */

/** Zero crossings of the sinc on each side of the centre. */
const ZERO_CROSSINGS = 24;
/** Cutoff as a share of the lower Nyquist frequency; the transition band ends near it. */
const ROLLOFF = 0.9;
/** Kernel table entries per input sample. */
const TABLE_RES = 512;

export function toMono(audio: Stereo): Float32Array {
  return audio.left.map((l, i) => 0.5 * (l + f32(audio.right, i)));
}

/** Normalised sinc, sin(pi x) / (pi x), 1 at 0. */
export const sinc = (x: number): number =>
  Math.abs(x) < 1e-12 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);

interface Kernel {
  /** Half width in input samples. */
  readonly half: number;
  /** h(d) at d = i / TABLE_RES - half. */
  readonly table: Float64Array;
}

function kernel(ratio: number): Kernel {
  // Cycles per input sample.
  const fc = 0.5 * Math.min(1, 1 / ratio) * ROLLOFF;
  const half = ZERO_CROSSINGS / (2 * fc);
  const size = Math.ceil(2 * half * TABLE_RES) + 1;
  const table = Float64Array.from({ length: size }, (_, i) => {
    const d = i / TABLE_RES - half;
    const u = (Math.PI * d) / half;
    const window = 0.42 + 0.5 * Math.cos(u) + 0.08 * Math.cos(2 * u);
    return 2 * fc * sinc(2 * fc * d) * window;
  });
  return { half, table };
}

/** Resamples `input` from one rate to another; output length ceil(n * to / from). */
export function resample(input: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return Float32Array.from(input);
  const ratio = from / to;
  const { half, table } = kernel(ratio);
  const out = new Float32Array(Math.ceil((input.length * to) / from));
  const last = input.length - 1;
  for (let i = 0; i < out.length; i++) {
    const t = i * ratio;
    const base = Math.floor(t);
    const lo = Math.max(0, Math.ceil(t - half));
    const hi = Math.min(last, Math.floor(t + half));
    const centre = Math.round((t - base + half) * TABLE_RES);
    let sum = 0;
    for (let k = lo; k <= hi; k++)
      sum += f32(input, k) * f64(table, centre - (k - base) * TABLE_RES);
    out[i] = sum;
  }
  return out;
}
