import { describe, expect, it } from "vitest";
import { chromaFilter, chromaVector, PITCH_CLASSES } from "./chroma";

const SR = 22_050;
const N_FFT = 4096;
const BINS = 2049;

const column = (filter: Float64Array, bins: number, k: number): number[] =>
  Array.from({ length: PITCH_CLASSES }, (_, c) => filter[c * bins + k] ?? 0);

/** Chroma of a spectrum holding a single bin. */
function chromaOfBin(filter: Float64Array, k: number): number[] {
  const spectrum = new Float64Array(BINS);
  spectrum[k] = 1;
  const out = new Float64Array(PITCH_CLASSES);
  chromaVector(filter, spectrum, out);
  return Array.from(out);
}

describe("chroma filterbank", () => {
  const flat = chromaFilter({ sampleRate: SR, nFft: N_FFT, bins: BINS, octaveWeighting: false });
  const weighted = chromaFilter({ sampleRate: SR, nFft: N_FFT, bins: BINS, octaveWeighting: true });

  it("has 12 rows of one weight per bin", () => {
    expect(flat).toHaveLength(12 * BINS);
  });

  it("ignores the DC bin", () => {
    expect(column(flat, BINS, 0)).toEqual(Array.from({ length: 12 }, () => 0));
  });

  it.each([100, 400, 1500])("gives each bin unit length over the pitch classes (bin %d)", (k) => {
    expect(Math.hypot(...column(flat, BINS, k))).toBeCloseTo(1, 9);
  });

  it.each([
    [440, 9],
    [261.63, 0],
    [392, 7],
    [1244.5, 3],
  ])("maps %d Hz to pitch class %d", (hz, pitchClass) => {
    const chroma = chromaOfBin(flat, Math.round((hz * N_FFT) / SR));
    expect(chroma.indexOf(1)).toBe(pitchClass);
  });

  it("weights bins near 880 Hz above high and low ones", () => {
    const norm = (k: number) => Math.hypot(...column(weighted, BINS, k));
    expect(norm(163)).toBeGreaterThan(0.99);
    expect(norm(20)).toBeLessThan(0.6);
    expect(norm(1900)).toBeLessThan(0.6);
  });

  it("spreads coarse low bins over neighbouring pitch classes", () => {
    const low = chromaOfBin(flat, 3).filter((v) => v > 0.5).length;
    const high = chromaOfBin(flat, 900).filter((v) => v > 0.5).length;
    expect(low).toBeGreaterThan(high);
  });

  it("leaves silence at zero instead of dividing by it", () => {
    const out = new Float64Array(12);
    chromaVector(flat, new Float64Array(BINS), out);
    expect(Array.from(out)).toEqual(Array.from({ length: 12 }, () => 0));
  });
});
