import { describe, expect, it } from "vitest";
import { camelotCompatible } from "../music";
import { mixableKeys } from "./keys";

describe("mixableKeys", () => {
  it("lists the neighbours on the Camelot wheel and the relative key", () => {
    expect(mixableKeys("8A")).toEqual([
      { camelot: "7A", name: "D minor" },
      { camelot: "9A", name: "E minor" },
      { camelot: "8B", name: "C major" },
    ]);
  });

  it("wraps around the wheel", () => {
    expect(mixableKeys("12B").map((key) => key.camelot)).toEqual(["11B", "1B", "12A"]);
    expect(mixableKeys("1A").map((key) => key.camelot)).toEqual(["12A", "2A", "1B"]);
  });

  it.each(["1A", "5B", "8A", "12B"])(
    "only suggests keys the studio treats as fitting %s",
    (code) => {
      expect(mixableKeys(code).every((key) => camelotCompatible(code, key.camelot))).toBe(true);
    },
  );

  it.each(["", "13", "8C", "x8A"])("returns nothing for %j", (code) => {
    expect(mixableKeys(code)).toEqual([]);
  });
});
