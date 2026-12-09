import type { Stereo } from "../types";
import { f32, round } from "./series";

export const PEAKS_PER_SECOND = 20;

/** Waveform overview: max |sample| of either channel per bucket, 3 decimals; partial tail dropped. */
export function computePeaks(audio: Stereo, perSecond = PEAKS_PER_SECOND): number[] {
  const hop = Math.floor(audio.sampleRate / perSecond);
  const count = hop > 0 ? Math.floor(audio.left.length / hop) : 0;
  const peaks = new Array<number>(count);
  for (let b = 0; b < count; b++) {
    let peak = 0;
    for (let i = b * hop; i < (b + 1) * hop; i++) {
      peak = Math.max(peak, Math.abs(f32(audio.left, i)), Math.abs(f32(audio.right, i)));
    }
    peaks[b] = round(peak, 3);
  }
  return peaks;
}
