import type { Stereo } from "../types";

/**
 * Integrated loudness per ITU-R BS.1770-4: K-weighting (high shelf then high pass),
 * 400 ms blocks with 75% overlap, absolute gate at -70 LUFS, relative gate 10 LU below.
 * Filter design follows pyloudnorm, so results match the Python implementation.
 */

interface Biquad {
  readonly b0: number;
  readonly b1: number;
  readonly b2: number;
  readonly a1: number;
  readonly a2: number;
}

function highShelf(sampleRate: number): Biquad {
  const a = 10 ** (4 / 40);
  const w0 = (2 * Math.PI * 1500) / sampleRate;
  const alpha = Math.sin(w0) / (2 * Math.SQRT1_2);
  const cos = Math.cos(w0);
  const sq = 2 * Math.sqrt(a) * alpha;
  const a0 = a + 1 - (a - 1) * cos + sq;
  return {
    b0: (a * (a + 1 + (a - 1) * cos + sq)) / a0,
    b1: (-2 * a * (a - 1 + (a + 1) * cos)) / a0,
    b2: (a * (a + 1 + (a - 1) * cos - sq)) / a0,
    a1: (2 * (a - 1 - (a + 1) * cos)) / a0,
    a2: (a + 1 - (a - 1) * cos - sq) / a0,
  };
}

function highPass(sampleRate: number): Biquad {
  const w0 = (2 * Math.PI * 38) / sampleRate;
  const alpha = Math.sin(w0) / (2 * 0.5);
  const cos = Math.cos(w0);
  const a0 = 1 + alpha;
  return {
    b0: (1 + cos) / 2 / a0,
    b1: -(1 + cos) / a0,
    b2: (1 + cos) / 2 / a0,
    a1: (-2 * cos) / a0,
    a2: (1 - alpha) / a0,
  };
}

function filter(x: Float32Array, f: Biquad): Float64Array {
  const y = new Float64Array(x.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i] ?? 0;
    const yi = f.b0 * xi + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
    x2 = x1;
    x1 = xi;
    y2 = y1;
    y1 = yi;
    y[i] = yi;
  }
  return y;
}

function kWeighted(x: Float32Array, sampleRate: number): Float64Array {
  return filter(Float32Array.from(filter(x, highShelf(sampleRate))), highPass(sampleRate));
}

// Block boundaries are computed exactly as pyloudnorm does, so both give the same figure.
function blockPowers(channels: readonly Float64Array[], sampleRate: number): number[] {
  const length = channels[0]?.length ?? 0;
  const seconds = length / sampleRate;
  const count = Math.round((seconds - 0.4) / 0.1) + 1;
  const size = 0.4 * sampleRate;
  const powers: number[] = [];
  for (let j = 0; j < count; j++) {
    const lower = Math.trunc(0.4 * (j * 0.25) * sampleRate);
    const upper = Math.min(length, Math.trunc(0.4 * (j * 0.25 + 1) * sampleRate));
    let sum = 0;
    for (const ch of channels) {
      let s = 0;
      for (let i = lower; i < upper; i++) s += (ch[i] ?? 0) ** 2;
      sum += s / size;
    }
    powers.push(sum);
  }
  return powers;
}

const toLufs = (power: number): number => -0.691 + 10 * Math.log10(power);

const mean = (values: readonly number[]): number =>
  values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);

/** Integrated loudness in LUFS; -Infinity for silence or audio shorter than one 400 ms block. */
export function integratedLoudness(audio: Stereo): number {
  const channels = [audio.left, audio.right].map((ch) => kWeighted(ch, audio.sampleRate));
  const powers = blockPowers(channels, audio.sampleRate);
  const absolute = powers.filter((p) => toLufs(p) >= -70);
  if (absolute.length === 0) return Number.NEGATIVE_INFINITY;
  const relativeGate = toLufs(mean(absolute)) - 10;
  const gated = absolute.filter((p) => toLufs(p) > relativeGate);
  return toLufs(mean(gated));
}
