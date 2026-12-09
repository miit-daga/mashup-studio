import { realFft } from "./fft";
import { f32, f64 } from "./series";

/** Row-major frames x bins matrix. */
export interface Grid {
  readonly frames: number;
  readonly bins: number;
  readonly data: Float32Array;
}

/** Periodic Hann window, the STFT default in librosa and scipy. */
export function hann(size: number): Float64Array {
  return Float64Array.from(
    { length: size },
    (_, n) => 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / size),
  );
}

/** Centred frames: frame t covers samples [t*hop - nFft/2, t*hop + nFft/2), zero padded. */
export const frameCount = (length: number, hop: number): number => 1 + Math.floor(length / hop);

export type SpectrumVisitor = (power: Float64Array, frame: number) => void;

/** Calls `visit` with the power spectrum (|X|^2, nFft/2 + 1 bins) of every centred frame. */
export function forEachSpectrum(
  signal: Float32Array,
  nFft: number,
  hop: number,
  visit: SpectrumVisitor,
): void {
  const fft = realFft(nFft);
  const window = hann(nFft);
  const frame = new Float64Array(nFft);
  const re = new Float64Array(nFft / 2 + 1);
  const im = new Float64Array(nFft / 2 + 1);
  const power = new Float64Array(nFft / 2 + 1);
  const count = frameCount(signal.length, hop);
  for (let t = 0; t < count; t++) {
    const offset = t * hop - nFft / 2;
    const lo = Math.max(0, -offset);
    const hi = Math.min(nFft, signal.length - offset);
    frame.fill(0);
    for (let n = lo; n < hi; n++) frame[n] = f32(signal, offset + n) * f64(window, n);
    fft.transform(frame, re, im);
    for (let k = 0; k < power.length; k++) power[k] = f64(re, k) ** 2 + f64(im, k) ** 2;
    visit(power, t);
  }
}

/** Centre frequency of each FFT bin. */
export const fftFrequencies = (sampleRate: number, nFft: number): Float64Array =>
  Float64Array.from({ length: nFft / 2 + 1 }, (_, k) => (k * sampleRate) / nFft);

/** Magnitude spectrogram restricted to bins [0, bins). */
export function magnitudeGrid(signal: Float32Array, nFft: number, hop: number, bins: number): Grid {
  const frames = frameCount(signal.length, hop);
  const data = new Float32Array(frames * bins);
  forEachSpectrum(signal, nFft, hop, (power, t) => {
    for (let k = 0; k < bins; k++) data[t * bins + k] = Math.sqrt(f64(power, k));
  });
  return { frames, bins, data };
}
