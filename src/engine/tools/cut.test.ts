import { describe, expect, it } from "vitest";
import { peak } from "../dsp/stereo";
import { levelAt, SR, sine } from "../test-support/signals";
import { cutAudio } from "./cut";

const song = sine(440, 10, 0.5);
const plain = { start: 2, end: 6, fadeIn: 0, fadeOut: 0 };

describe("cutAudio", () => {
  it("keeps exactly the samples between start and end", () => {
    const part = cutAudio(song, plain);
    expect(part.left).toHaveLength(4 * SR);
    expect(part.sampleRate).toBe(SR);
    expect(part.left[SR]).toBeCloseTo(song.left[3 * SR] ?? 0, 6);
    expect(part.right[SR]).toBeCloseTo(song.right[3 * SR] ?? 0, 6);
  });

  it("does not change the level of the music", () => {
    const part = cutAudio(song, plain);
    expect(levelAt(part, "left", 2, 0.1)).toBeCloseTo(levelAt(song, "left", 4, 0.1), 4);
    expect(peak(part)).toBeCloseTo(0.5, 3);
  });

  it("ramps both ends over a few milliseconds so the cut does not click", () => {
    const part = cutAudio(song, plain);
    expect(Math.abs(part.left[0] ?? 1)).toBeLessThan(1e-6);
    expect(Math.abs(part.left.at(-1) ?? 1)).toBeLessThan(0.01);
    expect(levelAt(part, "left", 0.02, 0.01)).toBeGreaterThan(0.3);
  });

  it("fades in and out over the requested seconds", () => {
    const part = cutAudio(song, { ...plain, fadeIn: 1, fadeOut: 2 });
    expect(levelAt(part, "left", 0.05, 0.05)).toBeLessThan(0.05);
    expect(levelAt(part, "left", 0.5, 0.05)).toBeGreaterThan(0.2);
    expect(levelAt(part, "left", 0.5, 0.05)).toBeLessThan(0.33);
    expect(levelAt(part, "left", 1.5, 0.05)).toBeCloseTo(levelAt(song, "left", 3.5, 0.05), 3);
    expect(levelAt(part, "left", 3, 0.05)).toBeLessThan(0.15);
    expect(levelAt(part, "left", 3.97, 0.02)).toBeLessThan(0.01);
  });

  it("shrinks fades that would overlap so they meet in the middle", () => {
    const part = cutAudio(song, { ...plain, end: 3, fadeIn: 3, fadeOut: 1 });
    expect(part.left).toHaveLength(SR);
    expect(levelAt(part, "left", 0.74, 0.02)).toBeGreaterThan(0.2);
    expect(levelAt(part, "left", 0.99, 0.01)).toBeLessThan(0.05);
  });

  it("clamps the end to the length of the song", () => {
    expect(cutAudio(song, { ...plain, end: 60 }).left).toHaveLength(8 * SR);
  });

  it.each([
    ["end before start", { ...plain, start: 6, end: 2 }],
    ["start past the end of the song", { ...plain, start: 12, end: 14 }],
    ["a part shorter than 0.1 s", { ...plain, end: 2.05 }],
  ])("refuses %s", (_name, options) => {
    expect(() => cutAudio(song, options)).toThrow(/end must come after the start/);
  });
});
