import type { Stereo } from "../types";
import { butterworth2, filterCascade } from "./biquad";
import { linearOut } from "./gain";
import { gaussian } from "./noise";
import { reverb } from "./reverb";
import { mapChannels, padEnd, scaleInPlace } from "./stereo";
import { sweep } from "./sweep";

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

/** Tempo-synced echo plus reverb of `src` (the last beat), decaying over `length` seconds. */
export function echoTail(src: Stereo, beat: number, length: number): Stereo {
  const ramp = Math.min(256, src.left.length);
  const highPass = butterworth2("high", 220, src.sampleRate);
  const shaped = mapChannels(src, (ch) => {
    const x = ch.slice();
    for (let i = 0; i < ramp; i++) x[i] = (x[i] ?? 0) * (i / Math.max(1, ramp - 1));
    return filterCascade(x, highPass);
  });
  const input = padEnd(shaped, Math.trunc(length * src.sampleRate));
  const out = reverb(feedbackDelay(input, beat * 0.75, 0.45), {
    roomSize: 0.75,
    damping: 0.45,
    wetLevel: 0.35,
    dryLevel: 0.8,
    width: 1,
  });
  const n = out.left.length;
  const env = new Float32Array(n).fill(0.85);
  linearOut(env, Math.trunc(n * 0.45), n);
  for (const ch of [out.left, out.right]) {
    for (let i = 0; i < n; i++) ch[i] = (ch[i] ?? 0) * (env[i] ?? 0);
  }
  return out;
}

export interface Riser {
  readonly audio: Stereo;
  /** audio[length - tail] is the moment the build ends. */
  readonly tail: number;
}

export interface RiserOptions {
  readonly length: number;
  readonly seed: number;
  readonly sampleRate: number;
  readonly levelDb?: number;
}

function rms(audio: Stereo, from: number, to: number): number {
  let sum = 0;
  for (const ch of [audio.left, audio.right]) {
    for (let i = from; i < to; i++) sum += (ch[i] ?? 0) ** 2;
  }
  return Math.sqrt(sum / Math.max(1, 2 * (to - from)));
}

/** White noise through a rising band pass that builds into the next song. */
export function riser({ length, seed, sampleRate, levelDb = -22 }: RiserOptions): Riser {
  const n = Math.trunc(length * sampleRate);
  const noise: Stereo = {
    left: gaussian(2 * seed + 1, n),
    right: gaussian(2 * seed + 2, n),
    sampleRate,
  };
  sweep(noise, 0, n, { mode: "BPF12", f0: 300, f1: 9000, resonance: 0.45, xfade: 8 });
  for (const ch of [noise.left, noise.right]) {
    for (let i = 0; i < n; i++) ch[i] = (ch[i] ?? 0) * (i / Math.max(1, n - 1)) ** 2.2;
  }
  const tail = Math.trunc(1.5 * sampleRate);
  const audio = reverb(padEnd(noise, tail), {
    roomSize: 0.8,
    damping: 0.5,
    wetLevel: 0.3,
    dryLevel: 0.8,
    width: 1,
  });
  const level = rms(audio, Math.max(0, n - Math.floor(sampleRate / 4)), n) + 1e-9;
  scaleInPlace(audio, 10 ** (levelDb / 20) / level);
  return { audio, tail };
}
