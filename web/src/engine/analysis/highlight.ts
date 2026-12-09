import type { Highlight } from "../types";
import { PITCH_CLASSES } from "./chroma";
import type { ChromaFrames } from "./key";
import { at, f32, f64, mean, median, round } from "./series";

/**
 * Suggests the part of a song people usually want in a medley, most often the chorus or the
 * drop: whole bars that are loud and whose chords come back elsewhere in the song. Every
 * bar-aligned window is scored on its loudness against the loudest window, on how closely its
 * chord sequence repeats at a place it does not overlap, and gets a small bonus when it starts a
 * 4-bar phrase. Windows that touch the first or last few seconds are skipped.
 */

const TARGET_SECONDS = 30;
const MIN_BARS = 8;
const MAX_BARS = 16;
/** Seconds kept clear at each end: intros and fade-outs are rarely the part people pick. */
const EDGE = 5;
/** A window this many dB quieter than the loudest loses as much as a perfect repeat earns. */
const DB_SCALE = 6;
const PHRASE_BONUS = 0.15;
const FLOOR_DB = -80;

export interface Bars {
  /** Start and end of each bar, seconds; bar 0 starts on the first downbeat. */
  readonly starts: readonly number[];
  readonly ends: readonly number[];
  /** Mean power of each bar, dB. */
  readonly energy: readonly number[];
  /** Zero-mean unit chroma of each bar, so a dot product is a correlation. */
  readonly chroma: readonly Float64Array[];
}

export interface HighlightInput {
  /** Mono audio. */
  readonly signal: Float32Array;
  readonly sampleRate: number;
  readonly beats: readonly number[];
  readonly downbeatPhase: number;
  readonly chroma: ChromaFrames;
}

/** Centred and scaled to unit length; all zeros when flat. */
export function unitChroma(values: ArrayLike<number>): Float64Array {
  const m = mean(values);
  const centred = Float64Array.from(values, (v) => v - m);
  const norm = Math.hypot(...centred);
  return norm > 1e-9 ? centred.map((v) => v / norm) : centred.fill(0);
}

function barPower(signal: Float32Array, from: number, to: number): number {
  let sum = 0;
  for (let i = from; i < to; i++) sum += f32(signal, i) ** 2;
  const power = sum / Math.max(1, to - from);
  return Math.max(FLOOR_DB, 10 * Math.log10(power + 1e-12));
}

function barChroma(chroma: ChromaFrames, start: number, end: number): Float64Array {
  const first = Math.ceil(start / chroma.hop);
  const last = Math.min(chroma.frames, Math.ceil(end / chroma.hop));
  const sum = new Float64Array(PITCH_CLASSES);
  for (let t = first; t < last; t++) {
    for (let c = 0; c < PITCH_CLASSES; c++)
      sum[c] = f64(sum, c) + f64(chroma.data, t * PITCH_CLASSES + c);
  }
  return unitChroma(sum);
}

/** Loudness and chroma of every whole bar between two downbeats. */
export function barFeatures(input: HighlightInput): Bars {
  const { beats, downbeatPhase, sampleRate } = input;
  const downbeats = beats.filter((_, i) => i >= downbeatPhase && (i - downbeatPhase) % 4 === 0);
  const starts = downbeats.slice(0, -1);
  const ends = downbeats.slice(1);
  return {
    starts,
    ends,
    energy: starts.map((s, i) =>
      barPower(input.signal, Math.floor(s * sampleRate), Math.floor(at(ends, i) * sampleRate)),
    ),
    chroma: starts.map((s, i) => barChroma(input.chroma, s, at(ends, i))),
  };
}

/** Window length in bars: about 30 s, a whole number of phrases, 8 to 16 bars. */
export function windowBars(barSeconds: number): number {
  const phrases = Math.round(TARGET_SECONDS / (4 * barSeconds));
  return Math.min(MAX_BARS, Math.max(MIN_BARS, 4 * phrases));
}

function dot(a: Float64Array, b: Float64Array): number {
  let sum = 0;
  for (let c = 0; c < PITCH_CLASSES; c++) sum += f64(a, c) * f64(b, c);
  return sum;
}

/** Best mean bar-by-bar similarity of window s to any window that does not overlap it. */
function repeatScore(chroma: readonly Float64Array[], s: number, length: number): number {
  let best = 0;
  const empty = new Float64Array(PITCH_CLASSES);
  for (let t = 0; t + length <= chroma.length; t++) {
    if (Math.abs(t - s) < length) continue;
    let sum = 0;
    for (let k = 0; k < length; k++) sum += dot(chroma[s + k] ?? empty, chroma[t + k] ?? empty);
    best = Math.max(best, sum / length);
  }
  return best;
}

/** Window starts whose bars all lie clear of the first and last EDGE seconds. */
function candidates(bars: Bars, length: number, duration: number): number[] {
  return bars.starts.flatMap((start, s) => {
    const end = bars.ends[s + length - 1];
    return start >= EDGE && end !== undefined && end <= duration - EDGE ? [s] : [];
  });
}

function bestWindow(bars: Bars, length: number, starts: readonly number[]): number {
  const energy = starts.map((s) => mean(bars.energy.slice(s, s + length)));
  const loudest = Math.max(...energy);
  let best = Number.NEGATIVE_INFINITY;
  let bestStart = at(starts, 0);
  starts.forEach((s, i) => {
    const score =
      (at(energy, i) - loudest) / DB_SCALE +
      repeatScore(bars.chroma, s, length) +
      (s % 4 === 0 ? PHRASE_BONUS : 0);
    if (score > best) [best, bestStart] = [score, s];
  });
  return bestStart;
}

/** The best window of whole bars, shortened down to 8 bars for short songs; null if none fits. */
export function pickHighlight(bars: Bars, duration: number): Highlight | null {
  if (bars.starts.length === 0) return null;
  const barSeconds = median(bars.ends.map((end, i) => end - at(bars.starts, i)));
  for (let length = windowBars(barSeconds); length >= MIN_BARS; length -= 4) {
    const starts = candidates(bars, length, duration);
    if (starts.length === 0) continue;
    const s = bestWindow(bars, length, starts);
    return { start: round(at(bars.starts, s), 3), end: round(at(bars.ends, s + length - 1), 3) };
  }
  return null;
}

export function findHighlight(input: HighlightInput): Highlight | null {
  return pickHighlight(barFeatures(input), input.signal.length / input.sampleRate);
}
