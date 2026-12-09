import { describe, expect, it } from "vitest";
import { fftFrequencies, forEachSpectrum, frameCount, hann, magnitudeGrid } from "./spectrogram";

const sine = (n: number, cyclesPerSample: number, amp = 1): Float32Array =>
  Float32Array.from({ length: n }, (_, t) => amp * Math.sin(2 * Math.PI * cyclesPerSample * t));

/** Power spectra of every frame, copied out of the visitor. */
function spectra(signal: Float32Array, nFft: number, hop: number): Float64Array[] {
  const out: Float64Array[] = [];
  forEachSpectrum(signal, nFft, hop, (power, t) => {
    out[t] = Float64Array.from(power);
  });
  return out;
}

describe("spectrogram", () => {
  it("uses a periodic Hann window", () => {
    expect(Array.from(hann(4), (v) => Number(v.toFixed(12)))).toEqual([0, 0.5, 1, 0.5]);
  });

  it.each([
    [1000, 128, 8],
    [1024, 128, 9],
    [0, 512, 1],
  ])("%d samples at hop %d give %d centred frames", (length, hop, expected) => {
    expect(frameCount(length, hop)).toBe(expected);
  });

  it("gives bin centre frequencies up to Nyquist", () => {
    expect(Array.from(fftFrequencies(8000, 8))).toEqual([0, 1000, 2000, 3000, 4000]);
  });

  it("visits every frame with nFft/2 + 1 bins", () => {
    const frames = spectra(new Float32Array(1000), 64, 128);
    expect(frames.map((p) => p.length)).toEqual(Array.from({ length: 8 }, () => 33));
  });

  it("measures a sine at its bin with the Hann coherent gain", () => {
    const n = 64;
    const frames = spectra(sine(4096, 8 / n, 0.5), n, 32);
    const middle = frames[40] ?? new Float64Array();
    expect(Math.sqrt(middle[8] ?? 0)).toBeCloseTo((0.5 * n) / 4, 6);
    expect(middle[20] ?? 1).toBeLessThan(1e-12);
  });

  it("zero-pads frames that overhang the ends", () => {
    const n = 16;
    const ones = new Float32Array(64).fill(1);
    const frames = spectra(ones, n, 8);
    const halfWindow = hann(n)
      .slice(n / 2)
      .reduce((a, b) => a + b, 0);
    expect(Math.sqrt(frames[0]?.[0] ?? 0)).toBeCloseTo(halfWindow, 9);
    expect(Math.sqrt(frames[4]?.[0] ?? 0)).toBeCloseTo(n / 2, 9);
    expect(Math.sqrt(frames[8]?.[0] ?? 0)).toBeCloseTo(n / 2 - halfWindow, 9);
  });

  it("keeps the first bins of the magnitude spectrogram", () => {
    const n = 64;
    const grid = magnitudeGrid(sine(640, 4 / n, 2), n, 64, 10);
    expect([grid.frames, grid.bins, grid.data.length]).toEqual([11, 10, 110]);
    expect(grid.data[5 * 10 + 4]).toBeCloseTo((2 * n) / 4, 4);
  });
});
