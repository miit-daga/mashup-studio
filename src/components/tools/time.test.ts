import { describe, expect, it } from "vitest";
import { formatTime, moveItem, parseTime } from "./time";

describe("parseTime", () => {
  it.each([
    ["1:05", 65],
    ["1:05.5", 65.5],
    ["83", 83],
    [" 1:02:03 ", 3723],
  ])("%j is %d seconds", (text, seconds) => {
    expect(parseTime(text)).toBe(seconds);
  });

  it.each(["", "abc", "1:", "-3", "1.2.3"])("%j is not a time", (text) => {
    expect(parseTime(text)).toBeNull();
  });
});

describe("formatTime", () => {
  it.each([
    [0, 0, "0:00"],
    [65.9, 0, "1:05"],
    [65.5, 1, "1:05.5"],
    [5, 1, "0:05.0"],
    [-3, 0, "0:00"],
  ] as const)("%d s with %d decimals reads %s", (seconds, decimals, text) => {
    expect(formatTime(seconds, decimals)).toBe(text);
  });
});

describe("moveItem", () => {
  it("moves an item to a new place", () => {
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
  });

  it.each([
    [0, -1],
    [2, 3],
    [5, 0],
  ])("leaves the list alone moving %d to %d", (from, to) => {
    expect(moveItem(["a", "b", "c"], from, to)).toEqual(["a", "b", "c"]);
  });
});
