import type { Stereo } from "../types";
import { type BiquadState, design, type FilterKind, freshState, runForward } from "./biquad";

/** 24 dB/octave low or high pass, or a 12 dB/octave band pass, like a ladder filter's modes. */
export type SweepMode = "LPF24" | "HPF24" | "BPF12";

export interface SweepSpec {
  readonly mode: SweepMode;
  /** Cutoff at the start and the end of the region; it glides exponentially between them. */
  readonly f0: number;
  readonly f1: number;
  /** 0 to 1; adds a resonant peak at the cutoff. */
  readonly resonance: number;
  /** Samples of dry-to-filtered crossfade at each end, so the region edges never click. */
  readonly xfade: number;
}

const BLOCK = 512;

interface Stage {
  readonly q: number;
  readonly state: BiquadState;
}

function stages(spec: SweepSpec): Stage[] {
  const qs =
    spec.mode === "BPF12" ? [0.7 + 3 * spec.resonance] : [0.541, 1.307 * (1 + 2 * spec.resonance)];
  return qs.map((q) => ({ q, state: freshState() }));
}

const KINDS: Readonly<Record<SweepMode, FilterKind>> = {
  LPF24: "low",
  HPF24: "high",
  BPF12: "band",
};

function filtered(region: Float32Array, spec: SweepSpec, sampleRate: number): Float32Array {
  const out = region.slice();
  const blocks = Math.ceil(out.length / BLOCK);
  const chain = stages(spec);
  const kind = KINDS[spec.mode];
  for (let k = 0; k < blocks; k++) {
    // Keep the cutoff clear of Nyquist, where the bilinear design falls apart.
    const hz = Math.min(spec.f0 * (spec.f1 / spec.f0) ** ((k + 0.5) / blocks), 0.45 * sampleRate);
    const to = Math.min(out.length, (k + 1) * BLOCK);
    for (const { q, state } of chain) {
      runForward(out, design({ kind, hz, q, sampleRate }), state, k * BLOCK, to);
    }
  }
  return out;
}

function sweepChannel(x: Float32Array, a: number, b: number, spec: SweepSpec, sr: number): void {
  const region = x.subarray(a, b);
  const wet = filtered(region, spec, sr);
  const n = region.length;
  const ramp = (i: number): number => i / (spec.xfade - 1);
  for (let i = 0; i < n; i++) {
    const w = Math.min(1, ramp(i), ramp(n - 1 - i));
    region[i] = (region[i] ?? 0) * (1 - w) + (wet[i] ?? 0) * w;
  }
}

/** In place: runs audio[a, b) through a filter whose cutoff glides from f0 to f1. */
export function sweep(audio: Stereo, a: number, b: number, spec: SweepSpec): void {
  const from = Math.max(0, a);
  const to = Math.min(audio.left.length, b);
  if (to - from < 4 * spec.xfade) return;
  sweepChannel(audio.left, from, to, spec, audio.sampleRate);
  sweepChannel(audio.right, from, to, spec, audio.sampleRate);
}
