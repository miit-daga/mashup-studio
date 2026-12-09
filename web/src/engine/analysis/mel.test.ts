import { describe, expect, it } from "vitest";
import { hzToMel, melFilterbank, melFrequencies, melSpectrogramDb, melToHz } from "./mel";

const OPTIONS = { sampleRate: 22_050, nFft: 1024, nMels: 96, fmax: 11_025 };

describe("Slaney mel scale", () => {
  it.each([
    [0, 0],
    [500, 7.5],
    [1000, 15],
    [6400, 42],
  ])("%d Hz is %d mel", (hz, mel) => {
    expect(hzToMel(hz)).toBeCloseTo(mel, 9);
    expect(melToHz(mel)).toBeCloseTo(hz, 6);
  });

  it("spaces frequencies evenly in mel, ends included", () => {
    expect(Array.from(melFrequencies(3, 0, 1000))).toEqual([0, 500, 1000]);
  });
});

describe("mel filterbank", () => {
  const bank = melFilterbank(OPTIONS);
  const df = OPTIONS.sampleRate / OPTIONS.nFft;
  const areas = bank.map((f) => f.weights.reduce((a, b) => a + b, 0) * df);

  it("has one filter per band, ordered by frequency", () => {
    const starts = bank.map((f) => f.start);
    expect(bank).toHaveLength(96);
    expect(starts).toEqual(starts.toSorted((a, b) => a - b));
  });

  it("scales the wide upper triangles to unit area", () => {
    expect(Math.min(...areas.slice(40))).toBeGreaterThan(0.97);
    expect(Math.max(...areas.slice(40))).toBeLessThan(1.03);
  });

  it("holds only positive weights", () => {
    expect(Math.min(...bank.flatMap((f) => Array.from(f.weights)))).toBeGreaterThan(0);
  });

  it("starts each triangle at the first bin above its lower edge", () => {
    const edges = melFrequencies(98, 0, 11_025);
    expect(bank.slice(20).map((f) => f.start)).toEqual(
      Array.from(edges.slice(20, 96), (e) => Math.floor(e / df) + 1),
    );
  });
});

describe("log-power mel spectrogram", () => {
  const tone = Float32Array.from({ length: 22_050 }, (_, t) =>
    Math.sin((2 * Math.PI * 1000 * t) / 22_050),
  );
  const db = melSpectrogramDb(tone, OPTIONS, 512);

  it("is 0 dB at the loudest cell and floored at -80 dB", () => {
    expect(Math.max(...db.data)).toBeCloseTo(0, 5);
    expect(Math.min(...db.data)).toBe(-80);
  });

  it("is loudest in the band around the tone", () => {
    const row = Array.from(db.data.slice(20 * 96, 21 * 96));
    const loudest = row.indexOf(Math.max(...row));
    const centres = melFrequencies(98, 0, 11_025);
    expect(centres[loudest + 1]).toBeGreaterThan(900);
    expect(centres[loudest + 1]).toBeLessThan(1100);
  });

  it("is all 0 dB for silence", () => {
    const silent = melSpectrogramDb(new Float32Array(2048), OPTIONS, 512);
    expect(new Set(silent.data)).toEqual(new Set([0]));
  });
});
