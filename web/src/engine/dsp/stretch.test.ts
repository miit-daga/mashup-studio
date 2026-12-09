import { describe, expect, it, vi } from "vitest";
import { makeSong, median, offsets, rms, SR, sine, tickTimes } from "../test-support/signals";
import { resample, stretch } from "./stretch";

// Mutation testing instruments every sample loop, which makes these renders far slower.
vi.setConfig({ testTimeout: 300_000 });

const maxAbs = (values: readonly number[]): number => Math.max(...values.map(Math.abs));

describe("stretch", () => {
  const song = makeSong({ bpm: 120, duration: 63.5, firstBeat: 0.5, tickHz: 3000, seed: 4 });
  const fast = stretch(song.audio, 1.05, 0);

  it("returns the input untouched at rate 1 and no pitch shift", () => {
    expect(stretch(song.audio, 1, 0)).toBe(song.audio);
  });

  it("makes the output exactly length / rate samples long", () => {
    expect(fast.left).toHaveLength(Math.round(song.audio.left.length / 1.05));
  });

  it("keeps every beat within 5 ms of its ideal position over 60 s at 1.05x (no drift)", () => {
    // Inside a frame audio plays at its own speed, so the detector's latency is the same after.
    const latency = median(offsets(song.beats, tickTimes(song.audio, 3000, 0.2, 63), 0.05));
    const found = tickTimes(fast, 3000, 0.2, 60);
    const ideal = song.beats.map((b) => b / 1.05 + latency).filter((t) => t < 60);
    const err = offsets(ideal, found, 0.05);
    expect(err.length).toBeGreaterThan(ideal.length - 3);
    expect(maxAbs(err)).toBeLessThan(0.005);
    expect(Math.abs(median(err))).toBeLessThan(0.002);
  });

  it("keeps the level of a steady tone", () => {
    const tone = sine(220, 4);
    const out = stretch(tone, 0.95, 0);
    expect(rms(out, 0.5, 3.5) / rms(tone, 0.5, 3.5)).toBeCloseTo(1, 1);
  });

  it.each([
    [7, 440 * 2 ** (7 / 12)],
    [-5, 440 * 2 ** (-5 / 12)],
  ])("shifts a 440 Hz tone by %i semitones without changing its length", (semitones, hz) => {
    const tone = sine(440, 3);
    const out = stretch(tone, 1, semitones);
    expect(out.left).toHaveLength(tone.left.length);
    expect(dominantHz(out.left.subarray(SR / 2, SR / 2 + 8192))).toBeCloseTo(hz, -1);
  });

  it("slows a 440 Hz tone to 80% for practice: 1 / 0.8 times as long, same pitch", () => {
    const tone = sine(440, 3);
    const slow = stretch(tone, 0.8, 0);
    expect(slow.left).toHaveLength(Math.round(tone.left.length / 0.8));
    expect(dominantHz(slow.left.subarray(SR / 2, SR / 2 + 8192))).toBeCloseTo(440, -1);
    expect(rms(slow, 0.5, 3.2) / rms(tone, 0.5, 2.5)).toBeCloseTo(1, 1);
  });

  it("resamples by reading faster", () => {
    const ramp = {
      left: Float32Array.from([0, 1, 2, 3, 4, 5, 6, 7]),
      right: new Float32Array(8),
      sampleRate: SR,
    };
    expect([...resample(ramp, 2, 3).left]).toEqual([0, 2, 4]);
    expect([...resample(ramp, 0.5, 8).left.slice(2, 6)]).toEqual([1, 1.5, 2, 2.5]);
  });
});

/** Frequency from the zero-crossing rate, good enough for a clean tone. */
function dominantHz(x: Float32Array): number {
  let crossings = 0;
  for (let i = 1; i < x.length; i++) if ((x[i - 1] ?? 0) < 0 && (x[i] ?? 0) >= 0) crossings++;
  return (crossings * SR) / x.length;
}
