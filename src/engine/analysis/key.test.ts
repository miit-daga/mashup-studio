import { describe, expect, it } from "vitest";
import { chromaFrames, keyFromProfile, meanChroma } from "./key";
import { correlation } from "./series";

const SR = 22_050;
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

const rotate = (p: readonly number[], tonic: number): number[] =>
  p.map((_, i) => p[(i - tonic + 12) % 12] ?? 0);

/** Sustained notes (frequencies in Hz) with two overtones, plus clicks every half second. */
function chord(freqs: readonly number[], seconds: number, clicks = false): Float32Array {
  return Float32Array.from({ length: SR * seconds }, (_, i) => {
    const t = i / SR;
    const tones = freqs.reduce(
      (s, f) => s + Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(4 * Math.PI * f * t),
      0,
    );
    const click = Number(clicks) * (i % (SR / 2) < 20 ? 3 : 0);
    return 0.1 * tones + click;
  });
}

const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** Mean chroma of the harmonic part, the profile the key is read from. */
const profileOf = (signal: Float32Array): number[] => meanChroma(chromaFrames(signal, SR));

describe("key profiles", () => {
  it.each([
    [MAJOR, 7, "G major", "9B"],
    [MAJOR, 0, "C major", "8B"],
    [MINOR, 9, "A minor", "8A"],
    [MINOR, 4, "E minor", "9A"],
  ])("recognises the rotated profile (tonic %#)", (profile, tonic, name, camelot) => {
    const key = keyFromProfile(rotate(profile, tonic));
    expect([key.tonic, key.name, key.camelot]).toEqual([tonic, name, camelot]);
    expect(key.confidence).toBeGreaterThan(0.05);
  });

  it("reports the margin over the runner-up as confidence", () => {
    const key = keyFromProfile(rotate(MAJOR, 2));
    const runnerUp = correlation(rotate(MAJOR, 2), rotate(MINOR, 11));
    expect(key.confidence).toBeCloseTo(1 - runnerUp, 3);
  });

  it("falls back to C major with no confidence for a flat profile", () => {
    expect(keyFromProfile(Array.from({ length: 12 }, () => 1))).toEqual({
      tonic: 0,
      mode: "major",
      name: "C major",
      camelot: "8B",
      confidence: 0,
    });
  });
});

describe("key from audio", () => {
  it("puts the notes of a C major triad on top of the chroma profile", () => {
    const profile = profileOf(chord([hz(60), hz(64), hz(67)], 3));
    const top = profile
      .map((v, c) => [v, c])
      .sort((a, b) => (b[0] ?? 0) - (a[0] ?? 0))
      .slice(0, 3)
      .map(([, c]) => c);
    expect(top.toSorted((a, b) => (a ?? 0) - (b ?? 0))).toEqual([0, 4, 7]);
  });

  it("reads an A minor chord with its bass as A minor or C major", () => {
    const key = keyFromProfile(profileOf(chord([hz(57), hz(60), hz(64), hz(69), hz(45)], 4, true)));
    expect(key.camelot.slice(0, -1)).toBe("8");
  });

  it("averages over frames, so the profile does not grow with length", () => {
    const short = profileOf(chord([hz(62)], 2));
    const long = profileOf(chord([hz(62)], 6));
    expect(Math.max(...long)).toBeCloseTo(Math.max(...short), 1);
  });
});
