import { describe, expect, it } from "vitest";
import { camelot, camelotCompatible, keyName } from "./music";

describe("key names", () => {
  it.each([
    [0, "major", "C major", "8B"],
    [7, "major", "G major", "9B"],
    [9, "minor", "A minor", "8A"],
    [4, "minor", "E minor", "9A"],
    [12, "major", "C major", "8B"],
    [-1, "minor", "B minor", "10A"],
  ] as const)("tonic %i %s is %s, %s", (tonic, mode, name, code) => {
    expect(keyName(tonic, mode)).toBe(name);
    expect(camelot(tonic, mode)).toBe(code);
  });
});

describe("Camelot compatibility", () => {
  it.each([
    ["8B", "8B", true],
    ["8B", "9B", true],
    ["8B", "7A", true],
    ["12A", "1A", true],
    ["1B", "12B", true],
    ["8B", "8A", true],
    ["8B", "10B", false],
    ["8B", "3A", false],
  ] as const)("%s and %s: %s", (a, b, ok) => {
    expect(camelotCompatible(a, b)).toBe(ok);
  });
});
