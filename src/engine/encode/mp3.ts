import { Mp3Encoder } from "@breezystack/lamejs";
import type { Progress, Stereo } from "../types";

/** One MPEG-1 Layer III frame holds this many samples per channel. */
export const SAMPLES_PER_FRAME = 1152;
const BLOCK = SAMPLES_PER_FRAME * 64;

function toInt16(ch: Float32Array, from: number, to: number): Int16Array {
  const out = new Int16Array(to - from);
  for (let i = from; i < to; i++) {
    const v = Math.max(-1, Math.min(1, ch[i] ?? 0));
    out[i - from] = Math.round(v * 32767);
  }
  return out;
}

function concat(chunks: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(chunks.reduce((sum, c) => sum + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

/** Constant-bitrate stereo MP3 at `kbps` (lamejs). */
export function encodeMp3(audio: Stereo, kbps: number, progress?: Progress): Uint8Array {
  const encoder = new Mp3Encoder(2, audio.sampleRate, kbps);
  const n = audio.left.length;
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < n; i += BLOCK) {
    const to = Math.min(n, i + BLOCK);
    chunks.push(encoder.encodeBuffer(toInt16(audio.left, i, to), toInt16(audio.right, i, to)));
    progress?.(to / n, "Encoding MP3");
  }
  chunks.push(encoder.flush());
  return concat(chunks);
}
