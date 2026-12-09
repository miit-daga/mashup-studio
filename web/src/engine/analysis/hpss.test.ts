import { describe, expect, it } from "vitest";
import { harmonicPart, slidingMedian } from "./hpss";

/** Running median by sorting every window, the reference for the fast version. */
function bruteMedian(x: readonly number[], size: number): number[] {
  const half = Math.floor(size / 2);
  const clamp = (i: number): number => x[Math.min(x.length - 1, Math.max(0, i))] ?? 0;
  return x.map((_, i) => {
    const window = Array.from({ length: size }, (_, j) => clamp(i + j - half)).sort(
      (a, b) => a - b,
    );
    return window[half] ?? 0;
  });
}

const noise = (n: number, seed: number): number[] =>
  Array.from(
    { length: n },
    (_, i) => Math.round(Math.abs(Math.sin(seed * 12.9898 + i * 78.233)) * 1000) / 10,
  );

describe("sliding median", () => {
  it("matches the worked example", () => {
    expect(Array.from(slidingMedian(Float64Array.of(5, 1, 4, 2, 3), 3))).toEqual([5, 4, 2, 3, 3]);
  });

  it.each([
    [40, 3, 1],
    [40, 9, 2],
    [100, 31, 3],
    [7, 31, 4],
  ])("matches sorting every window (n=%d, size=%d, seed %d)", (n, size, seed) => {
    const x = noise(n, seed);
    expect(Array.from(slidingMedian(Float64Array.from(x), size))).toEqual(bruteMedian(x, size));
  });

  it("handles repeated values", () => {
    const x = [2, 2, 1, 2, 2, 3, 3, 1, 1, 2];
    expect(Array.from(slidingMedian(Float64Array.from(x), 5))).toEqual(bruteMedian(x, 5));
  });

  it("returns nothing for no input", () => {
    expect(slidingMedian(new Float64Array(0), 5)).toHaveLength(0);
  });
});

describe("harmonic part", () => {
  // 40 frames x 40 bins: a steady tone in bin 10, a drum hit in frame 25, quiet noise elsewhere.
  const frames = 40;
  const bins = 40;
  const data = Float32Array.from({ length: frames * bins }, (_, i) => {
    const t = Math.floor(i / bins);
    const k = i % bins;
    return 0.01 + (k === 10 ? 1 : 0) + (t === 25 ? 1 : 0);
  });
  const out = harmonicPart({ frames, bins, data }, { timeSize: 9, freqSize: 9, margin: 2 });
  const cell = (t: number, k: number): number => out.data[t * bins + k] ?? Number.NaN;

  it("keeps the steady tone", () => {
    expect(cell(5, 10)).toBeGreaterThan(0.9);
  });

  it("removes the drum hit", () => {
    expect(cell(25, 30)).toBeLessThan(0.05);
  });

  it("keeps the shape of the grid", () => {
    expect([out.frames, out.bins, out.data.length]).toEqual([frames, bins, frames * bins]);
  });

  it("maps silence to silence", () => {
    const silent = harmonicPart(
      { frames: 3, bins: 3, data: new Float32Array(9) },
      { timeSize: 3, freqSize: 3, margin: 2 },
    );
    expect(Array.from(silent.data)).toEqual(Array.from({ length: 9 }, () => 0));
  });
});
