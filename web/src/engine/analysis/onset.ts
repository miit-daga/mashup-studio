import { melFrequencies, melSpectrogramDb } from "./mel";
import { f32, f64, percentile } from "./series";
import type { Grid } from "./spectrogram";

/** Hop of the onset envelopes, in samples: ~5.8 ms at 22050 Hz. */
export const ONSET_HOP = 128;
const N_FFT = 1024;
const N_MELS = 96;

/** How the per-band rises of one frame are combined into one onset value. */
export type Aggregate = "mean" | "median";

export interface BandRange {
  readonly from: number;
  readonly to: number;
}

function combine(rises: Float64Array, aggregate: Aggregate): number {
  if (aggregate === "median") return percentile(rises, 50);
  let sum = 0;
  for (let i = 0; i < rises.length; i++) sum += f64(rises, i);
  return sum / rises.length;
}

/**
 * Spectral flux of a dB mel spectrogram over bands [from, to): the positive rise of each band
 * from the previous frame, combined across bands. Like librosa's onset_strength with centred
 * frames, the envelope is delayed by nFft / (2 hop) + 1 frames so a peak lines up with the
 * attack, not the frame that first overlaps it; ONSET_LATENCY was measured with this alignment.
 */
export function onsetStrength(db: Grid, bands: BandRange, aggregate: Aggregate): Float64Array {
  const env = new Float64Array(db.frames);
  const delay = 1 + Math.floor(N_FFT / (2 * ONSET_HOP));
  const rises = new Float64Array(bands.to - bands.from);
  for (let t = delay; t < db.frames; t++) {
    const cur = (t - delay + 1) * db.bins + bands.from;
    const prev = (t - delay) * db.bins + bands.from;
    for (let b = 0; b < rises.length; b++) {
      rises[b] = Math.max(0, f32(db.data, cur + b) - f32(db.data, prev + b));
    }
    env[t] = combine(rises, aggregate);
  }
  return env;
}

/** Scales an envelope so its 99th percentile is 1, making bands comparable. */
export function normalizeEnvelope(env: Float64Array): Float64Array {
  const scale = percentile(env, 99) + 1e-9;
  return env.map((v) => v / scale);
}

export interface OnsetEnvelopes {
  /** Kick and snare bands weighted up, hats down: the envelope the grid is fitted to. */
  readonly beat: Float64Array;
  /** Mostly low band: used to tell a kick on the beat from one between beats. */
  readonly kick: Float64Array;
  /**
   * Median rise over all bands, as librosa's tempo estimate uses: only broadband hits count,
   * so a syncopated kick pattern (3+3+2) does not pull the tempo to 4/3 of the beat.
   */
  readonly pulse: Float64Array;
  /** Frames per second of both envelopes. */
  readonly fps: number;
}

/** Number of leading mel bands whose nominal frequency is below `hz`. */
function bandsBelow(hz: number, sampleRate: number): number {
  // The reference picks bands by mel_frequencies(96), not by the filter centres; same here.
  const freqs = melFrequencies(N_MELS, 0, sampleRate / 2);
  return freqs.filter((f) => f < hz).length;
}

export function onsetEnvelopes(signal: Float32Array, sampleRate: number): OnsetEnvelopes {
  const db = melSpectrogramDb(
    signal,
    { sampleRate, nFft: N_FFT, nMels: N_MELS, fmax: sampleRate / 2 },
    ONSET_HOP,
  );
  const low = bandsBelow(200, sampleRate);
  const mid = bandsBelow(4000, sampleRate);
  const all = { from: 0, to: N_MELS };
  const envLow = normalizeEnvelope(onsetStrength(db, { from: 0, to: low }, "mean"));
  const envMid = normalizeEnvelope(onsetStrength(db, { from: low, to: mid }, "mean"));
  const envAll = normalizeEnvelope(onsetStrength(db, all, "mean"));
  return {
    beat: envLow.map((v, i) => v + f64(envMid, i) + 0.5 * f64(envAll, i)),
    kick: envLow.map((v, i) => v + 0.5 * f64(envMid, i)),
    pulse: onsetStrength(db, all, "median"),
    fps: sampleRate / ONSET_HOP,
  };
}
