import { describe, expect, it } from "vitest";
import type { Stereo } from "../types";
import { computePeaks, PEAKS_PER_SECOND } from "./peaks";

const stereo = (left: readonly number[], right: readonly number[], sampleRate: number): Stereo => ({
  left: Float32Array.from(left),
  right: Float32Array.from(right),
  sampleRate,
});

describe("waveform peaks", () => {
  it("takes the max |sample| of either channel per bucket and drops the partial tail", () => {
    const audio = stereo([0.1, -0.5, 0.2, 0.3, 0.9], [0, 0.625, -0.25, 0, 0], 40);
    expect(computePeaks(audio)).toEqual([0.625, 0.3]);
  });

  it("rounds to 3 decimals", () => {
    expect(computePeaks(stereo([0.12345, 0], [0, -0.5], 40), 40)).toEqual([0.123, 0.5]);
  });

  it("gives 20 buckets per second by default", () => {
    const half = Array.from({ length: 44_100 }, () => 0.5);
    const audio = stereo(half, half, 44_100);
    expect(PEAKS_PER_SECOND).toBe(20);
    expect(computePeaks(audio)).toEqual(Array.from({ length: 20 }, () => 0.5));
  });

  it.each([
    ["no samples", stereo([], [], 44_100)],
    ["a rate below the bucket rate", stereo([1, 1, 1], [1, 1, 1], 10)],
  ])("is empty for %s", (_name, audio) => {
    expect(computePeaks(audio)).toEqual([]);
  });
});
