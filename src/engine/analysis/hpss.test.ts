import { describe, expect, it } from "vitest";
import { harmonicPart } from "./hpss";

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
