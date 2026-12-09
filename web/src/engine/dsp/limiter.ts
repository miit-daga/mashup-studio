import type { Stereo } from "../types";

export interface LimiterOptions {
  readonly ceilingDb?: number;
  readonly lookaheadMs?: number;
  readonly releaseMs?: number;
}

/** Minimum over the centred window [i - radius, i + radius], edges clamped (monotonic deque). */
export function runningMin(x: Float32Array, radius: number): Float32Array {
  const n = x.length;
  const out = new Float32Array(n);
  const deque = new Int32Array(n);
  let head = 0;
  let tail = 0;
  for (let j = 0; j < n + radius; j++) {
    if (j < n) {
      const v = x[j] ?? 0;
      while (tail > head && (x[deque[tail - 1] ?? 0] ?? 0) >= v) tail--;
      deque[tail++] = j;
    }
    const i = j - radius;
    if (i < 0) continue;
    while ((deque[head] ?? 0) < i - radius) head++;
    out[i] = x[deque[head] ?? 0] ?? 0;
  }
  return out;
}

/** Mean over the centred window of `size` samples, edges mirrored (scipy uniform_filter1d). */
export function runningMean(x: Float32Array, size: number): Float32Array {
  const n = x.length;
  const half = Math.floor(size / 2);
  const at = (i: number): number => {
    const r = i < 0 ? -i - 1 : i;
    return x[r < n ? r : 2 * n - r - 1] ?? 0;
  };
  const out = new Float32Array(n);
  let sum = 0;
  for (let i = -half; i < size - half; i++) sum += at(i);
  for (let i = 0; i < n; i++) {
    out[i] = sum / size;
    sum += at(i + size - half) - at(i - half);
  }
  return out;
}

/** Block minima of g with a one-pole release, interpolated back to one value per sample. */
function released(g: Float32Array, sampleRate: number, releaseMs: number): Float32Array {
  const block = 32;
  const blocks = Math.ceil(g.length / block);
  const rel = Math.exp(-block / ((sampleRate * releaseMs) / 1000));
  const smooth = new Float64Array(blocks);
  let cur = 1;
  for (let k = 0; k < blocks; k++) {
    let v = 1;
    for (const x of g.subarray(k * block, (k + 1) * block)) v = Math.min(v, x);
    cur = v < cur ? v : v + (cur - v) * rel;
    smooth[k] = cur;
  }
  const env = new Float32Array(g.length);
  for (let i = 0; i < g.length; i++) {
    const pos = Math.min(blocks - 1, Math.max(0, (i - block / 2) / block));
    const k = Math.floor(pos);
    const a = smooth[k] ?? 1;
    const b = smooth[Math.min(blocks - 1, k + 1)] ?? 1;
    env[i] = Math.min(g[i] ?? 1, a + (b - a) * (pos - k));
  }
  return env;
}

/** Look-ahead brickwall limiter; the output never exceeds the ceiling. */
export function limiter(audio: Stereo, options: LimiterOptions = {}): Stereo {
  const { ceilingDb = -1, lookaheadMs = 5, releaseMs = 120 } = options;
  const ceiling = 10 ** (ceilingDb / 20);
  const n = audio.left.length;
  const required = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = Math.max(Math.abs(audio.left[i] ?? 0), Math.abs(audio.right[i] ?? 0));
    required[i] = Math.min(1, ceiling / (p + 1e-12));
  }
  const la = Math.max(1, Math.trunc((audio.sampleRate * lookaheadMs) / 1000));
  const g = runningMean(runningMin(required, la), la + 1);
  const env = released(g, audio.sampleRate, releaseMs);
  const apply = (ch: Float32Array): Float32Array =>
    ch.map((v, i) => Math.max(-ceiling, Math.min(ceiling, v * (env[i] ?? 1))));
  return { left: apply(audio.left), right: apply(audio.right), sampleRate: audio.sampleRate };
}
