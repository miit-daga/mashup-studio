import { describe, expect, it } from "vitest";
import { realFft } from "./fft";

/** Deterministic pseudo-random samples in [-1, 1). */
function noise(n: number, seed: number): Float64Array {
  let s = seed;
  return Float64Array.from({ length: n }, () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 1073741824 - 1;
  });
}

/** Direct DFT bins 0..n/2, the reference the FFT must match. */
function dft(x: Float64Array): { re: number[]; im: number[] } {
  const n = x.length;
  const bins = Array.from({ length: n / 2 + 1 }, (_, k) => k);
  const term = (k: number, f: (a: number) => number): number =>
    x.reduce((sum, v, t) => sum + v * f((-2 * Math.PI * k * t) / n), 0);
  return { re: bins.map((k) => term(k, Math.cos)), im: bins.map((k) => term(k, Math.sin)) };
}

function transform(x: Float64Array): { re: number[]; im: number[] } {
  const re = new Float64Array(x.length / 2 + 1);
  const im = new Float64Array(x.length / 2 + 1);
  realFft(x.length).transform(x, re, im);
  return { re: Array.from(re), im: Array.from(im) };
}

const maxError = (a: readonly number[], b: readonly number[]): number =>
  Math.max(...a.map((v, i) => Math.abs(v - (b[i] ?? Number.NaN))));

describe("real FFT", () => {
  it.each([4, 8, 16, 64, 512, 2048])("matches a direct DFT at size %d", (n) => {
    const x = noise(n, n);
    const fast = transform(x);
    const slow = dft(x);
    expect(maxError(fast.re, slow.re)).toBeLessThan(1e-9 * n);
    expect(maxError(fast.im, slow.im)).toBeLessThan(1e-9 * n);
  });

  it("puts a cosine at its bin with amplitude n/2", () => {
    const n = 64;
    const x = Float64Array.from({ length: n }, (_, t) => Math.cos((2 * Math.PI * 5 * t) / n));
    const { re, im } = transform(x);
    expect(re[5]).toBeCloseTo(n / 2, 9);
    expect(Math.max(...re.filter((_, k) => k !== 5).map(Math.abs))).toBeLessThan(1e-9);
    expect(Math.max(...im.map(Math.abs))).toBeLessThan(1e-9);
  });

  it("can be reused for several frames", () => {
    const fft = realFft(16);
    const re = new Float64Array(9);
    const im = new Float64Array(9);
    fft.transform(noise(16, 1), re, im);
    fft.transform(
      Float64Array.from({ length: 16 }, () => 1),
      re,
      im,
    );
    expect(Array.from(re)).toEqual([16, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(fft.size).toBe(16);
  });

  it.each([2, 6, 1000, 0.5])("rejects size %d", (n) => {
    expect(() => realFft(n)).toThrow(RangeError);
  });
});
