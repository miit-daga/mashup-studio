import { describe, expect, it } from "vitest";
import {
  type Aggregate,
  normalizeEnvelope,
  ONSET_HOP,
  onsetEnvelopes,
  onsetStrength,
} from "./onset";
import { percentile } from "./series";

const SR = 22_050;
const CLICKS = [0.5, 1.1, 1.62, 2.3];

/** Short decaying 1 kHz bursts at the given times. */
function clicks(times: readonly number[], seconds: number): Float32Array {
  const x = new Float32Array(SR * seconds);
  times.forEach((t) => {
    const start = Math.round(t * SR);
    x.set(
      Float32Array.from(
        { length: 400 },
        (_, j) => Math.sin((2 * Math.PI * 1000 * j) / SR) * Math.exp(-j / 80),
      ),
      start,
    );
  });
  return x;
}

/** Frame of the envelope maximum within 12 frames of `frame`. */
function peakNear(env: Float64Array, frame: number): number {
  const lo = frame - 12;
  const window = Array.from(env.slice(lo, frame + 12));
  return lo + window.indexOf(Math.max(...window));
}

const grid = (rows: readonly (readonly number[])[]) => ({
  frames: rows.length,
  bins: rows[0]?.length ?? 0,
  data: Float32Array.from(rows.flat()),
});

describe("onset strength", () => {
  const env = onsetEnvelopes(clicks(CLICKS, 3), SR);

  it.each(CLICKS)("peaks within ~10 ms after the click at %d s", (t) => {
    const frame = (t * SR) / ONSET_HOP;
    const lag = (peakNear(env.beat, Math.round(frame)) - frame) / env.fps;
    expect(lag).toBeGreaterThanOrEqual(0);
    expect(lag).toBeLessThan(0.012);
  });

  it("reports the envelope rate", () => {
    expect(env.fps).toBe(SR / ONSET_HOP);
    expect([env.kick.length, env.pulse.length]).toEqual([env.beat.length, env.beat.length]);
  });

  it("is delayed by nFft / (2 hop) + 1 = 5 frames and keeps only rises", () => {
    const rows = [[0], [0], [3], [1], [4], [4], [4], [4], [4], [4]];
    expect(Array.from(onsetStrength(grid(rows), { from: 0, to: 1 }, "mean"))).toEqual([
      0, 0, 0, 0, 0, 0, 3, 0, 3, 0,
    ]);
  });

  // A rise into frame 5 appears at envelope frame 9.
  const rise = (last: readonly number[]) => [
    ...Array.from({ length: 5 }, () => [0, 0, 0]),
    ...Array.from({ length: 5 }, () => last),
  ];

  const cases: [Aggregate, number][] = [
    ["mean", 2],
    ["median", 0],
  ];
  it.each(cases)("combines bands by their %s", (aggregate, expected) => {
    expect(onsetStrength(grid(rise([6, 0, 0])), { from: 0, to: 3 }, aggregate)[9]).toBe(expected);
  });

  it("covers only the requested bands", () => {
    expect(onsetStrength(grid(rise([6, 0, 9])), { from: 1, to: 3 }, "mean")[9]).toBe(4.5);
  });

  it("normalises an envelope to a 99th percentile of 1", () => {
    const scaled = normalizeEnvelope(Float64Array.from({ length: 200 }, (_, i) => i * 3));
    expect(percentile(scaled, 99)).toBeCloseTo(1, 9);
  });
});
