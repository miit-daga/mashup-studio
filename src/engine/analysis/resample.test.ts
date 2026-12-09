import { describe, expect, it } from "vitest";
import { resample, sinc, toMono } from "./resample";

const sine = (hz: number, rate: number, seconds = 1): Float32Array =>
  Float32Array.from({ length: Math.round(rate * seconds) }, (_, i) =>
    Math.sin((2 * Math.PI * hz * i) / rate),
  );

/** RMS of the middle half, away from the zero-padded edges. */
function rms(x: Float32Array): number {
  const mid = x.subarray(x.length / 4, (3 * x.length) / 4);
  return Math.sqrt(mid.reduce((s, v) => s + v * v, 0) / mid.length);
}

describe("resampling", () => {
  it("copies the input when the rates match", () => {
    const x = Float32Array.of(0.1, 0.2, 0.3);
    const y = resample(x, 22_050, 22_050);
    expect(Array.from(y)).toEqual(Array.from(x));
    expect(y).not.toBe(x);
  });

  it.each([
    [44_100, 1001, 501],
    [48_000, 48_000, 22_050],
    [48_000, 1000, 460],
    [16_000, 1000, 1379],
  ])("from %d Hz turns %d samples into %d", (from, n, expected) => {
    expect(resample(new Float32Array(n), from, 22_050)).toHaveLength(expected);
  });

  it.each([
    [44_100, 1000],
    [48_000, 1000],
    [44_100, 8000],
    [48_000, 200],
  ])("passes a tone from %d Hz at %d Hz unchanged in level", (rate, hz) => {
    expect(rms(resample(sine(hz, rate), rate, 22_050))).toBeCloseTo(Math.SQRT1_2, 2);
  });

  it("keeps the waveform, not just the level", () => {
    const y = resample(sine(1000, 44_100), 44_100, 22_050);
    const expected = sine(1000, 22_050);
    const error = Math.max(
      ...y.subarray(5000, 6000).map((v, i) => Math.abs(v - (expected[5000 + i] ?? 0))),
    );
    expect(error).toBeLessThan(1e-3);
  });

  it.each([
    [44_100, 13_000],
    [48_000, 15_000],
    [44_100, 20_000],
  ])("removes a tone from %d Hz at %d Hz instead of aliasing it", (rate, hz) => {
    expect(rms(resample(sine(hz, rate), rate, 22_050))).toBeLessThan(0.003);
  });

  it("mixes stereo to mono by averaging", () => {
    const left = Float32Array.of(1, 0.5, -1);
    const right = Float32Array.of(0, 0.5, 1);
    expect(Array.from(toMono({ left, right, sampleRate: 1 }))).toEqual([0.5, 0.5, 0]);
  });

  it.each([
    [0, 1],
    [1, 0],
    [0.5, 2 / Math.PI],
    [-1.5, -2 / (3 * Math.PI)],
  ])("sinc(%d) is %d", (x, expected) => {
    expect(sinc(x)).toBeCloseTo(expected, 12);
  });
});
