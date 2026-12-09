import { describe, expect, it } from "vitest";
import { audibleIn, audibleOut, fadeIn, fadeOut, type GainCurve, linearOut } from "./gain";

const run = (curve: GainCurve, a: number, b: number, n = 8): number[] => {
  const g = new Float32Array(n).fill(1);
  curve(g, a, b);
  return [...g].map((v) => Math.round(v * 1e4) / 1e4);
};

const s = (t: number): number => Math.round(Math.sin(0.5 * Math.PI * t) * 1e4) / 1e4;
const c = (t: number): number => Math.round(Math.cos(0.5 * Math.PI * t) * 1e4) / 1e4;

describe("gain curves", () => {
  it.each<[string, GainCurve, number[]]>([
    ["fadeIn", fadeIn, [0, 0, 0, s(0.25), s(0.5), s(0.75), 1, 1]],
    ["fadeOut", fadeOut, [1, 1, 1, c(0.25), c(0.5), c(0.75), 0, 0]],
    ["audibleIn", audibleIn, [0, 0, 0, 0.4375, 0.75, 0.9375, 1, 1]],
    ["audibleOut", audibleOut, [1, 1, 1, 0.5625, 0.25, 0.0625, 0, 0]],
    ["linearOut", linearOut, [1, 1, 1, 0.75, 0.5, 0.25, 0, 0]],
  ])("%s shapes [2, 6)", (_, curve, expected) => {
    expect(run(curve, 2, 6)).toEqual(expected);
  });

  it.each<[string, GainCurve, number[]]>([
    ["fadeIn", fadeIn, [s(0.5), s(0.75), 1, 1]],
    ["fadeOut", fadeOut, [c(0.5), c(0.75), 0, 0]],
  ])("%s may start before the array", (_, curve, expected) => {
    expect(run(curve, -2, 2, 4)).toEqual(expected);
  });

  it.each<[string, GainCurve, number[]]>([
    ["fadeIn", fadeIn, [0, 0, 0, 0, 1]],
    ["audibleOut", audibleOut, [1, 1, 1, 1, 0]],
  ])("%s treats an empty span as one sample", (_, curve, expected) => {
    expect(run(curve, 3, 3, 5)).toEqual(expected);
  });

  it("only touches the part inside the array", () => {
    expect(run(audibleOut, 6, 10, 8)).toEqual([1, 1, 1, 1, 1, 1, 1, 0.5625]);
    expect(run(fadeIn, 9, 12, 8)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(run(fadeOut, -6, -2, 4)).toEqual([0, 0, 0, 0]);
  });

  it("multiplies existing gain rather than replacing it", () => {
    const g = new Float32Array(4).fill(0.5);
    audibleOut(g, 0, 4);
    expect([...g]).toEqual([0.5, 0.28125, 0.125, 0.03125]);
  });
});
