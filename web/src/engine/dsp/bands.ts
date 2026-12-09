import type { Stereo } from "../types";
import { butterworth4, filtfilt } from "./biquad";
import { mapChannels } from "./stereo";

/** Bass and the rest are faded separately so two kick drums never play at once. */
export const BASS_SPLIT_HZ = 180;

export interface Bands {
  readonly low: Stereo;
  readonly high: Stereo;
}

/** Zero-phase split; low + high reconstructs the input exactly. */
export function splitBands(audio: Stereo, hz: number = BASS_SPLIT_HZ): Bands {
  const sections = butterworth4("low", hz, audio.sampleRate);
  const low = mapChannels(audio, (ch) => filtfilt(ch, sections));
  const high: Stereo = {
    left: audio.left.map((v, i) => v - (low.left[i] ?? 0)),
    right: audio.right.map((v, i) => v - (low.right[i] ?? 0)),
    sampleRate: audio.sampleRate,
  };
  return { low, high };
}
