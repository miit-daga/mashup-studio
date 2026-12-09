import { camelot, keyName } from "../music";
import type { KeyEstimate, Mode } from "../types";
import { chromaFilter, chromaVector, PITCH_CLASSES } from "./chroma";
import { harmonicPart } from "./hpss";
import { argmax, at, f64, mean, round } from "./series";
import { magnitudeGrid } from "./spectrogram";

/** Krumhansl-Kessler key profiles, tonic first. */
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

const N_FFT = 4096;
const HOP = 2048;
/** Chroma above ~5 kHz is mostly overtones and cymbal residue. */
const MAX_HZ = 5000;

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

/** Profile rotated so its first entry lands on pitch class `tonic`. */
const rotate = (profile: readonly number[], tonic: number): number[] =>
  profile.map((_, i) => at(profile, (i - tonic + PITCH_CLASSES) % PITCH_CLASSES));

/** Best of the 24 major and minor keys for a 12-bin pitch-class profile. */
export function keyFromProfile(profile: readonly number[]): KeyEstimate {
  const scores = Array.from({ length: 2 * PITCH_CLASSES }, (_, i) =>
    correlation(profile, rotate(i % 2 === 0 ? MAJOR : MINOR, Math.floor(i / 2))),
  );
  const index = argmax(scores);
  const tonic = Math.floor(index / 2);
  const mode: Mode = index % 2 === 0 ? "major" : "minor";
  const ranked = scores.toSorted((x, y) => y - x);
  return {
    tonic,
    mode,
    name: keyName(tonic, mode),
    camelot: camelot(tonic, mode),
    confidence: round(at(ranked, 0) - at(ranked, 1), 3),
  };
}

/** Max-normalised chroma per frame, frames x 12, of the harmonic part of a signal. */
export interface ChromaFrames {
  readonly frames: number;
  readonly data: Float64Array;
  /** Seconds between frame centres; frame t is centred on t * hop. */
  readonly hop: number;
}

/** Chroma of every frame of the harmonic part of the signal. */
export function chromaFrames(signal: Float32Array, sampleRate: number): ChromaFrames {
  const bins = Math.min(N_FFT / 2 + 1, Math.ceil((MAX_HZ * N_FFT) / sampleRate));
  const spectrum = magnitudeGrid(signal, N_FFT, HOP, bins);
  // Drums smear energy over every pitch class (they turned a C major test song minor).
  const harmonic = harmonicPart(spectrum, { timeSize: 9, freqSize: 31, margin: 2 });
  const filter = chromaFilter({ sampleRate, nFft: N_FFT, bins, octaveWeighting: false });
  const data = new Float64Array(harmonic.frames * PITCH_CLASSES);
  const vector = new Float64Array(PITCH_CLASSES);
  const frame = new Float64Array(bins);
  for (let t = 0; t < harmonic.frames; t++) {
    frame.set(harmonic.data.subarray(t * bins, (t + 1) * bins));
    chromaVector(filter, frame, vector);
    data.set(vector, t * PITCH_CLASSES);
  }
  return { frames: harmonic.frames, data, hop: HOP / sampleRate };
}

/** Mean chroma over all frames. */
export function meanChroma(chroma: ChromaFrames): number[] {
  const sum = new Float64Array(PITCH_CLASSES);
  chroma.data.forEach((v, i) => {
    const c = i % PITCH_CLASSES;
    sum[c] = f64(sum, c) + v;
  });
  return Array.from(sum, (v) => v / Math.max(1, chroma.frames));
}

/** Mean max-normalised chroma of the harmonic part of the signal. */
export function chromaProfile(signal: Float32Array, sampleRate: number): number[] {
  return meanChroma(chromaFrames(signal, sampleRate));
}

export function detectKey(signal: Float32Array, sampleRate: number): KeyEstimate {
  return keyFromProfile(chromaProfile(signal, sampleRate));
}
