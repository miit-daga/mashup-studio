import type { Stereo } from "../types";
import { mapChannels } from "./stereo";

/** Fully wet feedback delay: only the repeats come out, each `feedback` times the previous. */
export function feedbackDelay(audio: Stereo, seconds: number, feedback: number): Stereo {
  const d = Math.max(1, Math.round(seconds * audio.sampleRate));
  return mapChannels(audio, (x) => {
    const line = new Float32Array(d);
    const y = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) {
      const delayed = line[i % d] ?? 0;
      line[i % d] = (x[i] ?? 0) + feedback * delayed;
      y[i] = delayed;
    }
    return y;
  });
}
