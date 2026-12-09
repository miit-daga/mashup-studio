import { describe, expect, it } from "vitest";
import { roughPeriod, trackBeats } from "./tempo";

const FPS = 22_050 / 128;

/** Envelope with unit impulses every `period` frames from `first`, `length` frames long. */
function impulses(length: number, period: number, first = 0): Float64Array {
  const env = new Float64Array(length);
  const count = Math.ceil((length - first) / period);
  Array.from({ length: count }, (_, k) => Math.round(first + k * period)).forEach((f) => {
    env[f] = 1;
  });
  return env;
}

/** Smooth pulse: Gaussian bumps two frames wide every `period` frames, like a real envelope. */
const bumps = (length: number, period: number): Float64Array =>
  Float64Array.from({ length }, (_, i) => Math.exp(-0.5 * ((i % period) / 2) ** 2));

describe("rough tempo", () => {
  it.each([
    [120, 86.13],
    [100, 103.36],
    [150, 68.91],
  ])("finds the period of a %d BPM pulse", (bpm, frames) => {
    expect(roughPeriod(bumps(6000, (60 * FPS) / bpm), FPS)).toBeCloseTo(frames, 0);
  });

  it("reads a 200 BPM pulse as 100 BPM, the octave nearer 120", () => {
    expect((60 * FPS) / roughPeriod(bumps(8000, (60 * FPS) / 200), FPS)).toBeCloseTo(100, 0);
  });

  it("finds no pulse in a flat envelope", () => {
    expect(roughPeriod(new Float64Array(3000).fill(0.5), FPS)).toBe(0);
  });
});

describe("dynamic-programming beat tracker", () => {
  it("lands on every impulse of a steady pulse", () => {
    const env = impulses(4000, 80, 30);
    const expected = Array.from({ length: 50 }, (_, k) => 30 + 80 * k);
    expect(trackBeats(env, 80)).toEqual(expected);
  });

  it("follows a tempo change", () => {
    const env = new Float64Array(4000);
    const beats = [
      ...Array.from({ length: 20 }, (_, k) => 50 + 90 * k),
      ...Array.from({ length: 25 }, (_, k) => 1850 + 75 * k),
    ];
    beats.forEach((f) => {
      env[f] = 1;
    });
    expect(trackBeats(env, 82)).toEqual(beats);
  });

  it("drops the quiet intro and outro", () => {
    const env = impulses(5000, 100, 1000);
    env.fill(0, 4000);
    const beats = trackBeats(env, 100);
    expect([beats[0], beats.at(-1)]).toEqual([1000, 3900]);
  });

  it("still ends on the last frame when the score never peaks", () => {
    const beats = trackBeats(new Float64Array(500), 50);
    expect(beats.at(-1)).toBe(499);
  });
});
