import { audibleIn, audibleOut } from "../dsp/gain";
import { sliceStereo } from "../dsp/stereo";
import type { Stereo } from "../types";

/** One part of a song, seconds in the original, with optional fades. */
export interface CutOptions {
  readonly start: number;
  readonly end: number;
  readonly fadeIn: number;
  readonly fadeOut: number;
}

/** Even without a fade, both ends ramp over 5 ms so the cut never starts or stops with a click. */
const DECLICK = 0.005;
/** Shorter parts are almost certainly a typing mistake. */
const MIN_LENGTH = 0.1;

/** Fade lengths in samples; when they would overlap, both shrink in proportion to fit. */
function fadeSamples(options: CutOptions, length: number, sampleRate: number): [number, number] {
  const fadeIn = Math.round(Math.max(DECLICK, options.fadeIn) * sampleRate);
  const fadeOut = Math.round(Math.max(DECLICK, options.fadeOut) * sampleRate);
  const scale = Math.min(1, length / (fadeIn + fadeOut));
  return [Math.floor(fadeIn * scale), Math.floor(fadeOut * scale)];
}

/** The part of `audio` between start and end (clamped to the song), at its original level. */
export function cutAudio(audio: Stereo, options: CutOptions): Stereo {
  const rate = audio.sampleRate;
  const duration = audio.left.length / rate;
  const start = Math.min(duration, Math.max(0, options.start));
  const end = Math.min(duration, options.end);
  if (end - start < MIN_LENGTH) {
    throw new Error("The end must come after the start, and both must be inside the song.");
  }
  const part = sliceStereo(audio, Math.round(start * rate), Math.round(end * rate));
  const n = part.left.length;
  const [inLength, outLength] = fadeSamples(options, n, rate);
  const gain = new Float32Array(n).fill(1);
  audibleIn(gain, 0, inLength);
  audibleOut(gain, n - outLength, n);
  for (const channel of [part.left, part.right]) {
    for (let i = 0; i < n; i++) channel[i] = (channel[i] ?? 0) * (gain[i] ?? 0);
  }
  return part;
}
