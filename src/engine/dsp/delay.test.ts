import { describe, expect, it } from "vitest";
import { SR } from "../test-support/signals";
import type { Stereo } from "../types";
import { feedbackDelay } from "./delay";

/** A one-sample click at the start of `n` samples of silence, on both sides. */
const impulse = (n: number): Stereo => {
  const left = new Float32Array(n);
  left[0] = 1;
  return { left, right: left.slice(), sampleRate: SR };
};
describe("feedbackDelay", () => {
  it("repeats an impulse every delay, each repeat `feedback` times the last", () => {
    const y = feedbackDelay(impulse(400), 100 / SR, 0.45).left;
    expect([y[0], y[100], y[200], y[300]]).toEqual([0, 1, 0.45, 0.45 * 0.45].map(Math.fround));
    expect(y[150]).toBe(0);
  });
});
