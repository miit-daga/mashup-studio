import { describe, expect, it } from "vitest";
import {
  argmax,
  at,
  diff,
  f32,
  f64,
  mean,
  median,
  parabolicOffset,
  percentile,
  round,
  std,
  zScore,
} from "./series";

describe("series helpers", () => {
  it.each([
    [[1, 2, 3, 4], 2.5],
    [[], 0],
  ])("mean of %j is %d", (values, expected) => {
    expect(mean(values)).toBe(expected);
  });

  it.each([
    [[2, 4, 4, 4, 5, 5, 7, 9], 2],
    [[3, 3], 0],
    [[], 0],
  ])("population std of %j is %d", (values, expected) => {
    expect(std(values)).toBe(expected);
  });

  // Expected values from numpy.percentile (linear interpolation).
  it.each([
    [[1, 2, 3, 4], 99, 3.97],
    [[4, 1, 3, 2], 50, 2.5],
    [[3, 1, 2], 50, 2],
    [[10, 0], 25, 2.5],
    [[5], 99, 5],
    [[], 50, 0],
  ])("percentile of %j at %d is %d", (values, q, expected) => {
    expect(percentile(values, q)).toBeCloseTo(expected, 12);
  });

  it("median sorts numerically, not as text", () => {
    expect(median([10, 9, 100])).toBe(10);
  });

  it.each([
    [[1, 3, 3, 2], 0, 4, 1],
    [[1, 3, 3, 2], 2, 4, 2],
    [[5, 1, 0, 2], 1, 4, 3],
    [[5, 1, 0, 2], 1, 3, 1],
  ])("argmax of %j in [%d, %d) is %d", (values, from, to, expected) => {
    expect(argmax(values, from, to)).toBe(expected);
  });

  it("argmax defaults to the whole array", () => {
    expect(argmax([0, 2, 7, 1])).toBe(2);
  });

  it.each([
    [1, 2, 1, 0],
    [0, 1, 0.5, 1 / 6],
    [0.5, 1, 0, -1 / 6],
    [1, 1, 1, 0],
  ])("vertex offset through %d, %d, %d is %d", (y0, y1, y2, expected) => {
    expect(parabolicOffset(y0, y1, y2)).toBeCloseTo(expected, 12);
  });

  it("diff gives successive differences", () => {
    expect(diff([1, 4, 9, 16])).toEqual([3, 5, 7]);
  });

  it("zScore centres and scales", () => {
    const z = zScore([1, 2, 3]);
    expect(Array.from(z, (v) => round(v, 4))).toEqual([-1.2247, 0, 1.2247]);
  });

  it("zScore of a constant is zero, not NaN", () => {
    expect(Array.from(zScore([4, 4]))).toEqual([0, 0]);
  });

  it.each([
    [1.23456, 3, 1.235],
    [2.5, 0, 3],
    [-0.0004, 3, -0],
  ])("round(%d, %d) is %d", (value, decimals, expected) => {
    expect(round(value, decimals)).toBe(expected);
  });

  it("readers return 0 past the end", () => {
    expect([at([1], 3), f64(new Float64Array(1), 3), f32(new Float32Array(1), 3)]).toEqual([
      0, 0, 0,
    ]);
  });

  it("readers return the stored value", () => {
    expect([at([7], 0), f64(Float64Array.of(8), 0), f32(Float32Array.of(9), 0)]).toEqual([7, 8, 9]);
  });
});
