import { describe, expect, it } from "vitest";
import { isBuildRequest } from "./sw-messages";

describe("isBuildRequest", () => {
  it.each([
    ["build", true],
    ["Build", false],
    [{ type: "build" }, false],
    [null, false],
  ])("%j: %s", (data, expected) => {
    expect(isBuildRequest(data)).toBe(expected);
  });
});
