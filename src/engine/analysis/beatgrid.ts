import type { BeatMethod } from "../types";
import { onsetEnvelopes } from "./onset";
import { at, diff, f64, median, parabolicOffset, round } from "./series";
import { roughPeriod, trackBeats } from "./tempo";

/**
 * Precise beat grid. A plain beat tracker quantises tempo to whole onset frames and drifts on
 * steady music, and likes to lock onto off-beat hats. Mashups need a grid accurate to a few
 * milliseconds, so:
 * 1. a rough period comes from the autocorrelation of a broadband onset envelope;
 * 2. a comb fit on a 5.8 ms onset envelope (kick and snare bands weighted up) finds the exact
 *    period and phase;
 * 3. each grid beat is nudged to the nearby onset peak, nudges median-smoothed, so slow drift
 *    in live recordings is followed;
 * 4. if the kick lands between grid beats, the grid is shifted half a beat;
 * 5. songs that don't fit one tempo fall back to dynamically tracked beats, still nudged.
 */

/**
 * Onset-envelope peaks trail the true attack by ~9 ms (measured on synthetic kicks at
 * 92-140 BPM, spread 1.5 ms). Subtracted so cuts never chop an attack.
 */
export const ONSET_LATENCY = 0.009;
const COMB_BINS = 96;
const MIN_QUALITY = 0.45;

export interface BeatGrid {
  readonly beats: number[];
  readonly bpm: number;
  readonly method: BeatMethod;
  readonly quality: number;
}

export interface CombScore {
  /** Peak of the folded envelope over its mean. */
  readonly strength: number;
  /** Frame offset of the peak within one period. */
  readonly phase: number;
}

/** Folds `env` at `period` frames into a phase histogram and locates its peak. */
export function combScore(env: Float64Array, period: number): CombScore {
  const hist = new Float64Array(COMB_BINS);
  for (let i = 0; i < env.length; i++) {
    const bin = Math.floor(((i % period) / period) * COMB_BINS) % COMB_BINS;
    hist[bin] = f64(hist, bin) + f64(env, i);
  }
  const smooth = hist.map(
    (v, k) =>
      (f64(hist, (k + COMB_BINS - 1) % COMB_BINS) + 2 * v + f64(hist, (k + 1) % COMB_BINS)) / 4,
  );
  let k = 0;
  let total = 0;
  for (let j = 0; j < COMB_BINS; j++) {
    total += f64(smooth, j);
    if (f64(smooth, j) > f64(smooth, k)) k = j;
  }
  const a = f64(smooth, (k + COMB_BINS - 1) % COMB_BINS);
  const b = f64(smooth, k);
  const c = f64(smooth, (k + 1) % COMB_BINS);
  const pos = (k + parabolicOffset(a, b, c) + COMB_BINS) % COMB_BINS;
  return { strength: b / (total / COMB_BINS + 1e-9), phase: (pos / COMB_BINS) * period };
}

export interface PeriodFit {
  readonly period: number;
  readonly phase: number;
}

const SEARCHES: readonly { readonly span: number; readonly steps: number }[] = [
  { span: 0.04, steps: 801 },
  { span: 0.0006, steps: 241 },
];

/** Coarse search within 4% of the rough period, then a fine one within 0.06% of the best. */
export function fitPeriod(env: Float64Array, p0: number): PeriodFit {
  let best = { strength: -1, period: p0, phase: 0 };
  for (const { span, steps } of SEARCHES) {
    const centre = best.period;
    for (let s = 0; s < steps; s++) {
      const p = centre * (1 + span * ((2 * s) / (steps - 1) - 1));
      const fit = combScore(env, p);
      if (fit.strength > best.strength)
        best = { strength: fit.strength, period: p, phase: fit.phase };
    }
  }
  return { period: best.period, phase: best.phase };
}

/** Offset (frames) from each frame to the strongest onset peak within `w`; NaN if weak. */
export function peakOffsets(env: Float64Array, frames: readonly number[], w: number): number[] {
  const threshold = median(env) * 2;
  return frames.map((f) => {
    const c = Math.round(f);
    const lo = Math.max(1, c - w);
    const hi = Math.min(env.length - 1, c + w + 1);
    if (hi - lo < 3) return Number.NaN;
    const k = argmaxFrom(env, lo, hi);
    if (f64(env, k) < threshold || k === lo || k === hi - 1) return Number.NaN;
    return k + parabolicOffset(f64(env, k - 1), f64(env, k), f64(env, k + 1)) - f;
  });
}

function argmaxFrom(env: Float64Array, lo: number, hi: number): number {
  let k = lo;
  for (let i = lo + 1; i < hi; i++) if (f64(env, i) > f64(env, k)) k = i;
  return k;
}

/** Linear interpolation over NaN gaps, holding the nearest value past either end. */
function fillGaps(values: readonly number[]): number[] {
  const known = values.flatMap((v, i) => (Number.isNaN(v) ? [] : [i]));
  let j = 0;
  return values.map((v, i) => {
    while (j < known.length - 1 && at(known, j + 1) <= i) j++;
    const a = at(known, j);
    const b = at(known, Math.min(j + 1, known.length - 1));
    if (!Number.isNaN(v) || i <= a || b <= a) return at(values, i <= a ? a : b);
    return at(values, a) + ((at(values, b) - at(values, a)) * (i - a)) / (b - a);
  });
}

/** Running median over `size` values, edges padded with the end values. */
export function medianSmooth(values: readonly number[], size: number): number[] {
  const half = Math.floor(size / 2);
  const last = values.length - 1;
  return values.map((_, i) => {
    const window = Array.from({ length: size }, (_, j) =>
      at(values, Math.min(last, Math.max(0, i + j - half))),
    );
    return median(window);
  });
}

export interface Refined {
  readonly frames: number[];
  readonly quality: number;
}

/** Nudges each frame onto its onset peak; quality = share of beats with a clear, close peak. */
export function refine(env: Float64Array, frames: readonly number[], w: number): Refined {
  const offsets = peakOffsets(env, frames, w);
  const close = offsets.filter((o) => Math.abs(o) < w * 0.7).length;
  const quality = frames.length > 0 ? close / frames.length : 0;
  if (offsets.filter((o) => !Number.isNaN(o)).length < 4) return { frames: [...frames], quality };
  const smooth = medianSmooth(fillGaps(offsets), 9);
  return { frames: frames.map((f, i) => f + at(smooth, i)), quality };
}

/** Mean over beats of the envelope's maximum within 2 frames of each beat. */
function strengthAt(env: Float64Array, frames: readonly number[]): number {
  const peaks = frames.map((f) => {
    const c = Math.min(env.length - 1, Math.max(0, Math.round(f)));
    let peak = f64(env, Math.max(0, c - 2));
    for (let i = Math.max(0, c - 2); i < Math.min(env.length, c + 3); i++)
      peak = Math.max(peak, f64(env, i));
    return peak;
  });
  return peaks.reduce((s, v) => s + v, 0) / Math.max(1, peaks.length);
}

function grid(phase: number, period: number, length: number): number[] {
  const count = Math.ceil((length - phase) / period);
  return Array.from({ length: Math.max(0, count) }, (_, i) => phase + i * period);
}

interface Candidate {
  readonly frames: number[];
  readonly quality: number;
  readonly method: BeatMethod;
}

/** The comb grid, or the tracked beats when the grid fits badly and tracking fits clearly better. */
export function bestCandidate(
  env: Float64Array,
  period: number,
  phase: number,
  w: number,
): Candidate {
  const fitted = refine(env, grid(phase, period, env.length), w);
  if (fitted.quality >= MIN_QUALITY) return { ...fitted, method: "grid" };
  const tracked = trackBeats(env, period);
  const alt = refine(env, tracked, w);
  if (tracked.length >= 8 && alt.quality > fitted.quality + 0.1)
    return { ...alt, method: "tracked" };
  return { ...fitted, method: "grid" };
}

/** Shifts the grid half a beat when the kick sits between beats rather than on them. */
export function onTheKick(
  frames: number[],
  kick: Float64Array,
  beat: Float64Array,
  w: number,
): number[] {
  if (frames.length <= 8) return frames;
  const mids = frames.slice(0, -1).map((f, i) => (f + at(frames, i + 1)) / 2);
  if (strengthAt(kick, mids) <= 1.15 * strengthAt(kick, frames)) return frames;
  return refine(beat, mids, w).frames;
}

const NO_BEATS: BeatGrid = { beats: [], bpm: 120, method: "none", quality: 0 };

export function beatGrid(signal: Float32Array, sampleRate: number): BeatGrid {
  const { beat, kick, pulse, fps } = onsetEnvelopes(signal, sampleRate);
  const p0 = roughPeriod(pulse, fps);
  if (p0 <= 0) return NO_BEATS;
  const { period, phase } = fitPeriod(beat, p0);
  const w = Math.max(2, Math.round(Math.min(0.035 * fps, period / 6)));
  const best = bestCandidate(beat, period, phase, w);
  const duration = signal.length / sampleRate;
  const beats = onTheKick(best.frames, kick, beat, w)
    .map((f) => f / fps - ONSET_LATENCY)
    .filter((t) => t >= 0 && t < duration);
  const bpm = beats.length > 2 ? 60 / median(diff(beats)) : (60 * fps) / period;
  return { beats, bpm, method: best.method, quality: round(best.quality, 3) };
}
