import { describe, expect, it } from "vitest";
import { uniform } from "../test-support/synth";
import { runningMean, runningMin } from "./running";

const random = (n: number, seed: number): Float32Array => {
  const next = uniform(seed);
  return Float32Array.from({ length: n }, () => next());
};

function naiveMin(x: Float32Array, r: number): number[] {
  return [...x].map((_, i) => Math.min(...x.subarray(Math.max(0, i - r), i + r + 1)));
}

function naiveMean(x: Float32Array, size: number): number[] {
  const n = x.length;
  const mirror = (i: number): number => (i < 0 ? -i - 1 : Math.min(i, 2 * n - i - 1));
  const at = (i: number): number => x[mirror(i)] ?? 0;
  const half = Math.floor(size / 2);
  return [...x].map((_, i) => {
    let s = 0;
    for (let j = i - half; j < i - half + size; j++) s += at(j);
    return s / size;
  });
}

describe("running filters", () => {
  const x = random(200, 7);

  it.each([1, 3, 10])("takes the centred minimum, radius %i", (r) => {
    expect([...runningMin(x, r)]).toEqual(naiveMin(x, r));
  });

  it.each([3, 4, 11])("takes the centred mean with mirrored edges, size %i", (size) => {
    const got = [...runningMean(x, size)];
    const want = naiveMean(x, size);
    expect(Math.max(...got.map((v, i) => Math.abs(v - (want[i] ?? 0))))).toBeLessThan(1e-6);
  });

  it("mirrors the edges like scipy's reflect mode", () => {
    expect([...runningMean(Float32Array.from([1, 2, 3, 4]), 3)]).toEqual(
      [4 / 3, 2, 3, 11 / 3].map(Math.fround),
    );
  });
});
