import type { Stereo } from "../types";

const HEADER_BYTES = 44;

function writeAscii(view: DataView, at: number, text: string): void {
  for (let i = 0; i < text.length; i++) view.setUint8(at + i, text.charCodeAt(i));
}

function writeHeader(view: DataView, audio: Stereo, bits: number, dataBytes: number): void {
  const blockAlign = 2 * (bits / 8);
  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, audio.sampleRate, true);
  view.setUint32(28, audio.sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bits, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataBytes, true);
}

/** Interleaved little-endian PCM WAV, stereo; samples beyond [-1, 1] are clipped. */
export function encodeWav(audio: Stereo, bits: 16 | 24): Uint8Array {
  const bytes = bits / 8;
  const n = audio.left.length;
  const dataBytes = n * 2 * bytes;
  const out = new Uint8Array(HEADER_BYTES + dataBytes);
  writeHeader(new DataView(out.buffer), audio, bits, dataBytes);
  const full = 2 ** (bits - 1) - 1;
  let at = HEADER_BYTES;
  for (let i = 0; i < n; i++) {
    for (const ch of [audio.left, audio.right]) {
      const v = Math.round(Math.max(-1, Math.min(1, ch[i] ?? 0)) * full);
      for (let b = 0; b < bytes; b++) out[at++] = (v >> (8 * b)) & 0xff;
    }
  }
  return out;
}
