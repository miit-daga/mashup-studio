import type { Stereo } from "../types";

/** Every buffer the engine renders runs at this rate (the decoder resamples to it). */
export const SAMPLE_RATE = 44100;

export function silence(length: number, sampleRate: number = SAMPLE_RATE): Stereo {
  const n = Math.max(0, Math.floor(length));
  return { left: new Float32Array(n), right: new Float32Array(n), sampleRate };
}

export function mapChannels(audio: Stereo, fn: (channel: Float32Array) => Float32Array): Stereo {
  return { left: fn(audio.left), right: fn(audio.right), sampleRate: audio.sampleRate };
}

/** Copy of samples [from, to), clamped to the buffer. */
export function sliceStereo(audio: Stereo, from: number, to: number): Stereo {
  const a = Math.max(0, Math.min(audio.left.length, from));
  const b = Math.max(a, Math.min(audio.left.length, to));
  return mapChannels(audio, (ch) => ch.slice(a, b));
}

export function scaleInPlace(audio: Stereo, gain: number): void {
  for (const ch of [audio.left, audio.right]) {
    for (let i = 0; i < ch.length; i++) ch[i] = (ch[i] ?? 0) * gain;
  }
}

/** Mixes `source` into `target` with source[0] landing on target[start]; parts outside are dropped. */
export function addInto(target: Stereo, start: number, source: Stereo): void {
  const a = Math.max(0, start);
  const b = Math.min(target.left.length, start + source.left.length);
  const pairs: readonly (readonly [Float32Array, Float32Array])[] = [
    [target.left, source.left],
    [target.right, source.right],
  ];
  for (const [dst, src] of pairs) {
    for (let i = a; i < b; i++) dst[i] = (dst[i] ?? 0) + (src[i - start] ?? 0);
  }
}

/** Largest absolute sample over both channels. */
export function peak(audio: Stereo): number {
  let max = 0;
  for (const ch of [audio.left, audio.right]) {
    for (const v of ch) max = Math.max(max, Math.abs(v));
  }
  return max;
}

/** The audio followed by `extra` samples of silence. */
export function padEnd(audio: Stereo, extra: number): Stereo {
  return mapChannels(audio, (ch) => {
    const out = new Float32Array(ch.length + Math.max(0, extra));
    out.set(ch);
    return out;
  });
}
