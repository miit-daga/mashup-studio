import { describe, expect, it } from "vitest";
import { formatG, formatTime, round2, roundHalfEven } from "./format";
import { nearestIndex, snapSection } from "./snap";
import { bestMult, chooseTarget, foldBpm, suggestPitch } from "./tempo";

describe("tempo", () => {
  it.each([
    [60, 120],
    [80, 80],
    [159.9, 159.9],
    [160, 80],
    [344, 86],
    [35, 140],
  ])("folds %d BPM to %d", (bpm, folded) => {
    expect(foldBpm(bpm)).toBe(folded);
  });

  it.each([
    [172, 106, 0.5],
    [53, 106, 2],
    [100, 106, 1],
  ])("multiplies %d BPM to reach %d by %d", (bpm, target, mult) => {
    expect(bestMult(bpm, target)).toBe(mult);
  });

  it.each([
    [[124, 128, 100], 0.08, 126],
    [[102, 172.08, 110, 106], 0.08, 106],
    [[124], 0.08, 124],
    [[90, 120], 0.08, 90],
    [[120, 90], 0.08, 120],
    [[100, 104, 130], 0.05, 102],
    [[], 0.08, 120],
    [[0, -5], 0.08, 120],
    [[300], 0.08, 150],
    [[33], 0.08, 120],
  ])("chooses the shared tempo of %j (max stretch %d) = %d", (bpms, maxStretch, target) => {
    expect(chooseTarget(bpms, maxStretch)).toBe(target);
  });

  it("prefers the candidate with less total stretch when counts tie", () => {
    // Both 100 and 110 match all three; the median 104 needs the least stretch.
    expect(chooseTarget([110, 100, 104], 0.1)).toBe(104);
  });

  it.each([
    ["8B", 0, "major", 0],
    ["9B", 9, "major", -2],
    ["6B", 9, "major", 1],
    ["3B", 9, "major", -1],
    ["12B", 1, "major", -2],
    ["1B", 9, "major", 2],
    ["5A", 0, "minor", 0],
  ] as const)("suggests a shift from %s for tonic %i %s: %s", (from, tonic, mode, shift) => {
    expect(suggestPitch(from, tonic, mode)).toBe(shift);
  });
});

describe("snap", () => {
  const beats = Array.from({ length: 40 }, (_, i) => 1 + i * 0.5);

  it.each([
    [[0, 1, 2], 1.4, 1],
    [[0, 1, 2], 1.5, 1],
    [[0, 1, 2], 1.6, 2],
    [[0, 1, 2], -3, 0],
    [[0, 1, 2], 9, 2],
  ])("finds the nearest of %j to %d", (grid, t, index) => {
    expect(nearestIndex(grid, t)).toBe(index);
  });

  it.each([
    ["off", 2.2, 9.1, 2.2, 9.1],
    ["beat", 2.2, 9.1, 2, 9],
    ["bar", 2.2, 9.1, 3, 9],
    ["bar", 3.1, 3.4, 3, 5],
    ["phrase", 2.2, 9.1, 3, 11],
    ["phrase", 1, 20, 1, 17],
  ] as const)("%s snaps %d-%d to %d-%d", (snap, start, end, s, e) => {
    const out = snapSection({ beats, phase: 0, start, end, snap });
    expect([out.start, out.end, out.warnings]).toEqual([s, e, []]);
  });

  it("rounds phrases half to even like Python (10 bars -> 8)", () => {
    const long = Array.from({ length: 80 }, (_, i) => 1 + i * 0.5);
    const out = snapSection({ beats: long, phase: 0, start: 1, end: 21, snap: "phrase" });
    expect(out.end - out.start).toBe(16);
  });

  it("keeps phrase length when there are not enough bars left", () => {
    const out = snapSection({ beats, phase: 0, start: 15, end: 20, snap: "phrase" });
    expect([out.start, out.end]).toEqual([15, 19]);
  });

  it("uses the bar phase", () => {
    const out = snapSection({ beats, phase: 1, start: 2.2, end: 9.1, snap: "bar" });
    expect([out.start, out.end]).toEqual([1.5, 9.5]);
  });

  it("does not snap a section shorter than a bar at the end of the grid", () => {
    const out = snapSection({ beats, phase: 0, start: 19.4, end: 19.9, snap: "bar" });
    expect(out).toEqual({
      start: 19.4,
      end: 19.9,
      warnings: ["Section is shorter than a bar, so it was not snapped"],
    });
  });

  it.each([
    ["bar", [1, 1.5, 2, 2.5]],
    ["beat", [1]],
  ] as const)("leaves the section alone when the grid is too short (%s)", (snap, grid) => {
    expect(snapSection({ beats: grid, phase: 0, start: 1.2, end: 1.3, snap })).toEqual({
      start: 1.2,
      end: 1.3,
      warnings: [],
    });
  });

  it("does not snap to beats when both ends land on one beat", () => {
    expect(snapSection({ beats, phase: 0, start: 2.1, end: 2.2, snap: "beat" })).toEqual({
      start: 2.1,
      end: 2.2,
      warnings: [],
    });
  });
});

describe("format", () => {
  it.each([
    [0.5, 0],
    [1.5, 2],
    [2.5, 2],
    [-2.5, -2],
    [2.4, 2],
    [2.6, 3],
    [3, 3],
  ])("rounds %d half to even: %d", (x, r) => {
    expect(roundHalfEven(x)).toBe(r);
  });

  it.each([
    [83.5, "1:23.50"],
    [0, "0:00.00"],
    [-4, "0:00.00"],
    [59.999, "0:60.00"],
    [3723.5, "62:03.50"],
  ])("formats %d s as %s", (t, text) => {
    expect(formatTime(t)).toBe(text);
  });

  it.each([
    [2.5, "2.5"],
    [3, "3"],
    [1.3333333333, "1.33333"],
  ])("formats %d like Python's {:g}: %s", (x, text) => {
    expect(formatG(x)).toBe(text);
  });

  it("rounds to two decimals", () => {
    expect(round2(125.996)).toBe(126);
    expect(round2(1.234)).toBeCloseTo(1.23, 12);
  });
});
