import { describe, expect, it, vi } from "vitest";
import { SR, sine } from "../test-support/signals";
import { limiter } from "./limiter";
import { peak } from "./stereo";

// Mutation testing instruments every sample loop, which makes these renders far slower.
vi.setConfig({ testTimeout: 300_000 });

describe("limiter", () => {
  const ceiling = 10 ** (-1 / 20);

  it("leaves quiet audio untouched", () => {
    const quiet = sine(440, 0.5, 0.5);
    const out = limiter(quiet);
    expect([...out.left]).toEqual([...quiet.left]);
  });

  it("never lets a loud signal past the ceiling", () => {
    const loud = sine(100, 1, 1.6);
    expect(peak(limiter(loud))).toBeLessThanOrEqual(ceiling);
    expect(peak(limiter(loud, { ceilingDb: -6 }))).toBeLessThanOrEqual(10 ** (-6 / 20) + 1e-7);
  });

  it("turns down ahead of a spike and recovers afterwards", () => {
    const x = sine(440, 1, 0.3);
    x.left[SR / 2] = 2;
    const out = limiter(x);
    const gainAt = (i: number): number => (out.left[i] ?? 0) / (x.left[i] ?? 1);
    expect(Math.abs(out.left[SR / 2] ?? 0)).toBeLessThanOrEqual(ceiling);
    expect(gainAt(SR / 2 - 100)).toBeLessThan(0.9);
    expect(gainAt(SR / 2 - 400)).toBeCloseTo(1, 3);
    expect(gainAt(SR / 2 + 2000)).toBeLessThan(0.9);
    expect(gainAt(SR / 2 + 2000)).toBeGreaterThan(gainAt(SR / 2 + 300));
    expect(gainAt(SR - 10)).toBeGreaterThan(0.99);
  });

  it("uses one gain for both channels", () => {
    const x = sine(440, 0.2, 0.3);
    x.right[SR / 10] = -3;
    const out = limiter(x);
    expect((out.left[SR / 10] ?? 0) / (x.left[SR / 10] ?? 1)).toBeCloseTo(ceiling / 3, 2);
  });

  it("releases with the given time constant", () => {
    const x = sine(440, 1, 0.3);
    x.left[SR / 4] = 2;
    const fast = limiter(x, { releaseMs: 10 });
    const slow = limiter(x, { releaseMs: 500 });
    expect(Math.abs(fast.left[SR / 4 + 4410] ?? 0)).toBeGreaterThan(
      Math.abs(slow.left[SR / 4 + 4410] ?? 0),
    );
    expect(Math.abs(limiter(x, { lookaheadMs: 20 }).left[SR / 4 - 600] ?? 0)).toBeLessThan(
      Math.abs(x.left[SR / 4 - 600] ?? 0) * 0.95,
    );
  });
});
