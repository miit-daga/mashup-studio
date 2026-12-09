import { chromaFilter, chromaVector, PITCH_CLASSES } from "./chroma";
import { argmax, at, f64, mean, median, zScore } from "./series";
import { forEachSpectrum, frameCount } from "./spectrogram";

/**
 * Picks which of every 4 beats starts a bar. Downbeats tend to carry the strongest kick
 * (low-frequency energy) and the chord changes (harmonic novelty); the 4 phases are scored
 * on both.
 */

const N_FFT = 2048;
const HOP = 512;
const LOW_HZ = 150;

interface Features {
  /** Summed magnitude below 150 Hz per frame. */
  readonly low: Float64Array;
  /** Max-normalised chroma per frame, frames x 12. */
  readonly chroma: Float64Array;
  readonly frames: number;
}

function features(signal: Float32Array, sampleRate: number): Features {
  const frames = frameCount(signal.length, HOP);
  const bins = N_FFT / 2 + 1;
  const lowBins = Math.ceil((LOW_HZ * N_FFT) / sampleRate);
  const filter = chromaFilter({ sampleRate, nFft: N_FFT, bins, octaveWeighting: true });
  const low = new Float64Array(frames);
  const chroma = new Float64Array(frames * PITCH_CLASSES);
  const vector = new Float64Array(PITCH_CLASSES);
  forEachSpectrum(signal, N_FFT, HOP, (power, t) => {
    let sum = 0;
    for (let k = 0; k < lowBins; k++) sum += Math.sqrt(f64(power, k));
    low[t] = sum;
    chromaVector(filter, power, vector);
    chroma.set(vector, t * PITCH_CLASSES);
  });
  return { low, chroma, frames };
}

/** Strongest low-band value within one frame of each beat. */
function lowAtBeats(low: Float64Array, beatFrames: readonly number[]): Float64Array {
  return Float64Array.from(beatFrames, (f) =>
    Math.max(...low.subarray(Math.max(f - 1, 0), f + 2), 0),
  );
}

/**
 * Median chroma of each inter-beat segment, unit length, segments x 12; segment k starts at
 * beat k. The Python version also kept the audio before the first beat as segment 0, which put
 * every chord change one beat late; on an unaccented test song that picked the wrong bar start.
 */
function beatChroma(chroma: Float64Array, frames: number, beatFrames: readonly number[]) {
  const edges = [...new Set([...beatFrames.map((f) => Math.min(f, frames)), frames])];
  edges.sort((a, b) => a - b);
  const sync = new Float64Array((edges.length - 1) * PITCH_CLASSES);
  for (let s = 0; s + 1 < edges.length; s++) {
    const start = at(edges, s);
    const length = at(edges, s + 1) - start;
    const column = Float64Array.from({ length: PITCH_CLASSES }, (_, c) =>
      median(Array.from({ length }, (_, i) => f64(chroma, (start + i) * PITCH_CLASSES + c))),
    );
    const norm = Math.hypot(...column) + 1e-9;
    sync.set(
      column.map((x) => x / norm),
      s * PITCH_CLASSES,
    );
  }
  return sync;
}

/** Mean of segments k and k+1. */
function pair(sync: Float64Array, k: number): Float64Array {
  return Float64Array.from(
    { length: PITCH_CLASSES },
    (_, c) => (f64(sync, k * PITCH_CLASSES + c) + f64(sync, (k + 1) * PITCH_CLASSES + c)) / 2,
  );
}

function cosine(a: Float64Array, b: Float64Array): number {
  let dot = 0;
  a.forEach((v, i) => {
    dot += v * f64(b, i);
  });
  return dot / (Math.hypot(...a) * Math.hypot(...b) + 1e-9);
}

/** Chord change at each beat: how unlike the two segments after it are to the two before. */
function novelty(sync: Float64Array, beats: number): Float64Array {
  const nov = new Float64Array(beats);
  const segments = sync.length / PITCH_CLASSES;
  for (let k = 2; k < Math.min(segments - 1, beats); k++) {
    nov[k] = 1 - cosine(pair(sync, k - 2), pair(sync, k));
  }
  return nov;
}

/** Index (0 to 3) of the first bar-starting beat. */
export function downbeatPhase(signal: Float32Array, sampleRate: number, beats: readonly number[]) {
  if (beats.length < 8) return 0;
  const { low, chroma, frames } = features(signal, sampleRate);
  const beatFrames = beats.map((t) => Math.floor(Math.trunc(t * sampleRate) / HOP));
  const lowZ = zScore(lowAtBeats(low, beatFrames));
  const novZ = zScore(novelty(beatChroma(chroma, frames, beatFrames), beatFrames.length));
  const scores = [0, 1, 2, 3].map((p) =>
    mean(Array.from(lowZ, (v, i) => v + f64(novZ, i)).filter((_, i) => i % 4 === p)),
  );
  return argmax(scores);
}
