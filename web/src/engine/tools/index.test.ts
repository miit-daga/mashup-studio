import { describe, expect, it } from "vitest";
import { analysisFor, levelAt, SR, toneSong } from "../test-support/signals";
import type { Analysis, Stereo } from "../types";
import { encodeAs, renderJob } from "./index";

const a = toneSong(440, "left", 6);
const b = toneSong(440, "right", 6);
const quiet: Stereo = { ...b.audio, right: b.audio.right.map((v) => v / 4) };
const sources = new Map<string, Stereo>([
  ["a", a.audio],
  ["b", quiet],
]);
const withLufs = (lufs: number): Analysis => ({
  ...analysisFor({ bpm: 120, duration: 6, beats: [] }),
  lufs,
});
const analyses = new Map([
  ["a", withLufs(-9)],
  ["b", withLufs(-21)],
]);

const join = { kind: "join", ids: ["a", "b"], crossfade: 0 } as const;

describe("renderJob", () => {
  it("cuts one loaded song", () => {
    const out = renderJob(
      { kind: "cut", id: "a", start: 1, end: 3, fadeIn: 0, fadeOut: 0 },
      sources,
      analyses,
    );
    expect(out.left).toHaveLength(2 * SR);
  });

  it("joins loaded songs as they are", () => {
    const out = renderJob({ ...join, matchLoudness: false }, sources, analyses);
    expect(out.left).toHaveLength(12 * SR);
    expect(levelAt(out, "right", 9, 0.1) / levelAt(out, "left", 3, 0.1)).toBeCloseTo(0.25, 2);
  });

  it("matches loudness between songs when asked", () => {
    const out = renderJob({ ...join, matchLoudness: true }, sources, analyses);
    expect(levelAt(out, "right", 9, 0.1) / levelAt(out, "left", 3, 0.1)).toBeCloseTo(1, 1);
  });

  it("says so when a song is no longer loaded", () => {
    expect(() =>
      renderJob({ ...join, ids: ["a", "gone"], matchLoudness: false }, sources, analyses),
    ).toThrow(/no longer loaded/);
  });
});

describe("encodeAs", () => {
  const audio = a.audio;
  const bits = (wav: Uint8Array): number => new DataView(wav.buffer).getUint16(34, true);

  it("writes a 24 bit WAV to keep and a 16 bit WAV to preview", () => {
    expect(bits(encodeAs(audio, "wav"))).toBe(24);
    expect(bits(encodeAs(audio, "preview"))).toBe(16);
  });

  it("writes an MP3 and reports progress", () => {
    const seen: number[] = [];
    const mp3 = encodeAs(audio, "mp3", (fraction) => seen.push(fraction));
    expect(mp3.length).toBeGreaterThan(6 * 40_000 * 0.9);
    expect(seen.at(-1)).toBe(1);
  });
});
