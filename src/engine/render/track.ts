import { splitBands } from "../dsp/bands";
import type { GainCurve } from "../dsp/gain";
import { SAMPLE_RATE } from "../dsp/stereo";
import { type SweepSpec, sweep } from "../dsp/sweep";
import type { SongPlan, Stereo } from "../types";

export interface SweepJob {
  readonly from: number;
  readonly to: number;
  readonly spec: SweepSpec;
}

/** Samples in `ms` milliseconds, truncated like the Python's int(SR * ms / 1000). */
export const ms = (milliseconds: number): number => Math.trunc((SAMPLE_RATE * milliseconds) / 1000);

/**
 * One song's stretched, loudness-matched audio with separate gain envelopes for the bass and
 * the rest, so transitions can swap basslines at a different moment from the rest of the mix.
 */
export class Track {
  readonly plan: SongPlan;
  readonly audio: Stereo;
  /** Output sample of audio[0]. */
  readonly offset: number;
  readonly low: Float32Array;
  readonly high: Float32Array;
  readonly sweeps: SweepJob[] = [];
  /** Set when the two bands get different envelopes or a sweep, which needs the band split. */
  split = false;

  constructor(plan: SongPlan, audio: Stereo, offset: number) {
    this.plan = plan;
    this.audio = audio;
    this.offset = offset;
    this.low = new Float32Array(audio.left.length).fill(1);
    this.high = new Float32Array(audio.left.length).fill(1);
  }

  /** Index into this track's audio of output time t (seconds). */
  idx(t: number): number {
    return Math.round(t * SAMPLE_RATE) - this.offset;
  }

  both(curve: GainCurve, a: number, b: number): void {
    curve(this.low, a, b);
    curve(this.high, a, b);
  }

  /** The audio with its envelopes and sweeps applied. */
  finish(): Stereo {
    if (!this.split && this.sweeps.length === 0) return applyGain(this.audio, this.high);
    const { low, high } = splitBands(this.audio);
    for (const job of this.sweeps) sweep(high, job.from, job.to, job.spec);
    const lowOut = applyGain(low, this.low);
    const highOut = applyGain(high, this.high);
    return {
      left: lowOut.left.map((v, i) => v + (highOut.left[i] ?? 0)),
      right: lowOut.right.map((v, i) => v + (highOut.right[i] ?? 0)),
      sampleRate: this.audio.sampleRate,
    };
  }
}

function applyGain(audio: Stereo, gain: Float32Array): Stereo {
  return {
    left: audio.left.map((v, i) => v * (gain[i] ?? 0)),
    right: audio.right.map((v, i) => v * (gain[i] ?? 0)),
    sampleRate: audio.sampleRate,
  };
}
