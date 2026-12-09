import { f32, f64 } from "./series";
import { fftFrequencies, forEachSpectrum, frameCount, type Grid } from "./spectrogram";

/**
 * Slaney mel scale and filterbank (librosa's defaults: htk=False, norm="slaney"): linear
 * below 1 kHz, logarithmic above, each triangle scaled to unit area.
 */

const F_SP = 200 / 3;
const MIN_LOG_HZ = 1000;
const MIN_LOG_MEL = MIN_LOG_HZ / F_SP;
const LOG_STEP = Math.log(6.4) / 27;

export const hzToMel = (hz: number): number =>
  hz < MIN_LOG_HZ ? hz / F_SP : MIN_LOG_MEL + Math.log(hz / MIN_LOG_HZ) / LOG_STEP;

export const melToHz = (mel: number): number =>
  mel < MIN_LOG_MEL ? mel * F_SP : MIN_LOG_HZ * Math.exp(LOG_STEP * (mel - MIN_LOG_MEL));

/** `count` frequencies evenly spaced on the mel scale from fmin to fmax inclusive. */
export function melFrequencies(count: number, fmin: number, fmax: number): Float64Array {
  const lo = hzToMel(fmin);
  const hi = hzToMel(fmax);
  return Float64Array.from({ length: count }, (_, i) =>
    melToHz(lo + ((hi - lo) * i) / (count - 1)),
  );
}

/** One triangular filter: weights for FFT bins start, start+1, ... */
export interface MelFilter {
  readonly start: number;
  readonly weights: Float64Array;
}

export interface MelOptions {
  readonly sampleRate: number;
  readonly nFft: number;
  readonly nMels: number;
  readonly fmax: number;
}

function triangle(freqs: Float64Array, edges: Float64Array, i: number): MelFilter {
  const lo = f64(edges, i);
  const mid = f64(edges, i + 1);
  const hi = f64(edges, i + 2);
  const scale = 2 / (hi - lo);
  const weights: number[] = [];
  let start = -1;
  for (let k = 0; k < freqs.length; k++) {
    const f = f64(freqs, k);
    const w = Math.max(0, Math.min((f - lo) / (mid - lo), (hi - f) / (hi - mid)));
    if (w > 0 && start < 0) start = k;
    if (start >= 0) weights.push(w * scale);
  }
  while (weights.length > 0 && weights.at(-1) === 0) weights.pop();
  return { start: Math.max(start, 0), weights: Float64Array.from(weights) };
}

export function melFilterbank(options: MelOptions): MelFilter[] {
  const freqs = fftFrequencies(options.sampleRate, options.nFft);
  const edges = melFrequencies(options.nMels + 2, 0, options.fmax);
  return Array.from({ length: options.nMels }, (_, i) => triangle(freqs, edges, i));
}

function applyFilter(filter: MelFilter, power: Float64Array): number {
  let sum = 0;
  for (let j = 0; j < filter.weights.length; j++) {
    sum += f64(filter.weights, j) * f64(power, filter.start + j);
  }
  return sum;
}

/** Converts mel power to dB relative to its maximum, floored 80 dB below it (power_to_db). */
function toDecibels(data: Float32Array): void {
  let peak = 1e-10;
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, f32(data, i));
  const ref = 10 * Math.log10(peak);
  for (let i = 0; i < data.length; i++) {
    data[i] = Math.max(-80, 10 * Math.log10(Math.max(1e-10, f32(data, i))) - ref);
  }
}

/** Log-power mel spectrogram (frames x nMels) in dB, 0 dB at the loudest cell. */
export function melSpectrogramDb(signal: Float32Array, options: MelOptions, hop: number): Grid {
  const filters = melFilterbank(options);
  const bins = options.nMels;
  const frames = frameCount(signal.length, hop);
  const data = new Float32Array(frames * bins);
  forEachSpectrum(signal, options.nFft, hop, (power, t) => {
    filters.forEach((filter, m) => {
      data[t * bins + m] = applyFilter(filter, power);
    });
  });
  toDecibels(data);
  return { frames, bins, data };
}
