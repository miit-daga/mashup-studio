import type { Stereo } from "../types";

/** Catmull-Rom read of x at fractional position pos. */
function cubicAt(x: Float32Array, pos: number): number {
  const k = Math.floor(pos);
  const f = pos - k;
  const y0 = x[k - 1] ?? 0;
  const y1 = x[k] ?? 0;
  const y2 = x[k + 1] ?? 0;
  const y3 = x[k + 2] ?? 0;
  const c1 = 0.5 * (y2 - y0);
  const c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3;
  const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
  return ((c3 * f + c2) * f + c1) * f + y1;
}

/** Reads the audio `factor` times faster: the result is shorter and higher by that factor. */
export function varispeed(audio: Stereo, factor: number, length: number): Stereo {
  const read = (ch: Float32Array): Float32Array => {
    const out = new Float32Array(length);
    for (let i = 0; i < length; i++) out[i] = cubicAt(ch, i * factor);
    return out;
  };
  return { left: read(audio.left), right: read(audio.right), sampleRate: audio.sampleRate };
}
