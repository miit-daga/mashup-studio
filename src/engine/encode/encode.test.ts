import { describe, expect, it, vi } from "vitest";
import { SR, sine } from "../test-support/signals";
import type { Stereo } from "../types";
import { encodeMp3 } from "./mp3";

/** Samples per channel in one MPEG-1 Layer III frame. */
const SAMPLES_PER_FRAME = 1152;

import { encodeWav } from "./wav";

// Mutation testing instruments every sample loop, which makes these renders far slower.
vi.setConfig({ testTimeout: 300_000 });

const ascii = (bytes: Uint8Array, at: number): string =>
  String.fromCharCode(...bytes.subarray(at, at + 4));
const view = (bytes: Uint8Array): DataView =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

const pair: Stereo = {
  left: Float32Array.from([0, 1, -1, 0.5, 2]),
  right: Float32Array.from([0.25, -0.5, -2, 0, 1e-6]),
  sampleRate: SR,
};

describe("encodeWav", () => {
  it.each([
    [16, 2],
    [24, 3],
  ] as const)("writes a %i-bit PCM header", (bits, width) => {
    const wav = encodeWav(pair, bits);
    const v = view(wav);
    expect([ascii(wav, 0), ascii(wav, 8), ascii(wav, 12), ascii(wav, 36)]).toEqual([
      "RIFF",
      "WAVE",
      "fmt ",
      "data",
    ]);
    expect(wav).toHaveLength(44 + 5 * 2 * width);
    expect(v.getUint32(4, true)).toBe(wav.length - 8);
    expect([v.getUint32(16, true), v.getUint16(20, true), v.getUint16(22, true)]).toEqual([
      16, 1, 2,
    ]);
    expect([
      v.getUint32(24, true),
      v.getUint32(28, true),
      v.getUint16(32, true),
      v.getUint16(34, true),
    ]).toEqual([SR, SR * 2 * width, 2 * width, bits]);
    expect(v.getUint32(40, true)).toBe(5 * 2 * width);
  });

  it("interleaves 16-bit samples left first, clipping beyond full scale", () => {
    const v = view(encodeWav(pair, 16));
    const samples = Array.from({ length: 10 }, (_, i) => v.getInt16(44 + 2 * i, true));
    expect(samples).toEqual([0, 8192, 32767, -16383, -32767, -32767, 16384, 0, 32767, 0]);
  });

  it("writes 24-bit samples as three little-endian bytes", () => {
    const wav = encodeWav(pair, 24);
    expect([...wav.subarray(44, 50)]).toEqual([0, 0, 0, 0x00, 0x00, 0x20]);
    expect([...wav.subarray(50, 56)]).toEqual([0xff, 0xff, 0x7f, 0x01, 0x00, 0xc0]);
    expect([...wav.subarray(56, 59)]).toEqual([0x01, 0x00, 0x80]);
  });
});

interface Frame {
  readonly kbps: number;
  readonly rate: number;
  readonly length: number;
}

const BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const RATES = [44100, 48000, 32000];

/** MPEG-1 Layer III frame header at `at`, or null if there is no frame sync there. */
function frameAt(bytes: Uint8Array, at: number): Frame | null {
  const b1 = bytes[at + 1] ?? 0;
  const b2 = bytes[at + 2] ?? 0;
  if (bytes[at] !== 0xff || (b1 & 0xfe) !== 0xfa) return null;
  const kbps = BITRATES[b2 >> 4] ?? 0;
  const rate = RATES[(b2 >> 2) & 3] ?? 0;
  return { kbps, rate, length: Math.floor((144 * kbps * 1000) / rate) + ((b2 >> 1) & 1) };
}

function frames(bytes: Uint8Array): Frame[] {
  const out: Frame[] = [];
  let at = 0;
  for (let f = frameAt(bytes, at); f !== null && f.length > 0; f = frameAt(bytes, at)) {
    out.push(f);
    at += f.length;
  }
  return out;
}

describe("encodeMp3", () => {
  const audio = sine(440, 2);
  const progress: number[] = [];
  const mp3 = encodeMp3(audio, 128, (f, message) => {
    progress.push(f);
    expect(message).toBe("Encoding MP3");
  });
  const parsed = frames(mp3);

  it("starts with an MPEG-1 Layer III frame sync", () => {
    expect([mp3[0], (mp3[1] ?? 0) & 0xfe]).toEqual([0xff, 0xfa]);
  });

  it("is a chain of 128 kbps, 44.1 kHz frames covering the whole file", () => {
    expect(parsed.every((f) => f.kbps === 128 && f.rate === SR)).toBe(true);
    expect(parsed.reduce((s, f) => s + f.length, 0)).toBe(mp3.length);
  });

  it("decodes to the input duration plus the encoder delay (under three frames)", () => {
    const samples = parsed.length * SAMPLES_PER_FRAME;
    expect(samples).toBeGreaterThanOrEqual(audio.left.length);
    expect(samples - audio.left.length).toBeLessThan(3 * SAMPLES_PER_FRAME);
  });

  it("reports progress up to 1", () => {
    expect(progress.at(-1)).toBe(1);
    expect(progress).toHaveLength(Math.ceil(audio.left.length / (SAMPLES_PER_FRAME * 64)));
  });

  it("encodes at the asked bitrate", () => {
    expect(frames(encodeMp3(sine(440, 0.5), 320)).every((f) => f.kbps === 320)).toBe(true);
  });
});
