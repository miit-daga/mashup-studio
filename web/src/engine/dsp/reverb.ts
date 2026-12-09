import type { Stereo } from "../types";

/**
 * Freeverb, laid out as JUCE's Reverb (which the Python version used through pedalboard):
 * eight damped feedback combs in parallel, then four allpasses in series, per channel.
 */

export interface ReverbParams {
  readonly roomSize: number;
  readonly damping: number;
  readonly wetLevel: number;
  readonly dryLevel: number;
  readonly width: number;
}

const COMB_TUNINGS = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617] as const;
const ALLPASS_TUNINGS = [556, 441, 341, 225] as const;
const STEREO_SPREAD = 23;
const INPUT_GAIN = 0.015;

type Stage = (input: number) => number;

function comb(size: number, damp: number, feedback: number): Stage {
  const buffer = new Float64Array(size);
  let index = 0;
  let last = 0;
  return (input) => {
    const output = buffer[index] ?? 0;
    last = output * (1 - damp) + last * damp;
    buffer[index] = input + last * feedback;
    index = (index + 1) % size;
    return output;
  };
}

function allpass(size: number): Stage {
  const buffer = new Float64Array(size);
  let index = 0;
  return (input) => {
    const buffered = buffer[index] ?? 0;
    buffer[index] = input + buffered * 0.5;
    index = (index + 1) % size;
    return buffered - input;
  };
}

/** One channel's wet path; `spread` detunes the right channel so the tail is wide. */
function tank(p: ReverbParams, sampleRate: number, spread: number): Stage {
  const scale = (tuning: number): number => Math.floor((sampleRate * (tuning + spread)) / 44100);
  const damp = p.damping * 0.4;
  const feedback = p.roomSize * 0.28 + 0.7;
  const combs = COMB_TUNINGS.map((t) => comb(scale(t), damp, feedback));
  const allpasses = ALLPASS_TUNINGS.map((t) => allpass(scale(t)));
  return (input) => {
    let out = 0;
    for (const c of combs) out += c(input);
    for (const a of allpasses) out = a(out);
    return out;
  };
}

/** New buffer: the input through the reverb, same length (the caller pads for the tail). */
export function reverb(audio: Stereo, p: ReverbParams): Stereo {
  const left = tank(p, audio.sampleRate, 0);
  const right = tank(p, audio.sampleRate, STEREO_SPREAD);
  const wet = p.wetLevel * 3;
  const wet1 = 0.5 * wet * (1 + p.width);
  const wet2 = 0.5 * wet * (1 - p.width);
  const dry = p.dryLevel * 2;
  const n = audio.left.length;
  const outL = new Float32Array(n);
  const outR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const l = audio.left[i] ?? 0;
    const r = audio.right[i] ?? 0;
    const input = (l + r) * INPUT_GAIN;
    const wl = left(input);
    const wr = right(input);
    outL[i] = wl * wet1 + wr * wet2 + l * dry;
    outR[i] = wr * wet1 + wl * wet2 + r * dry;
  }
  return { left: outL, right: outR, sampleRate: audio.sampleRate };
}
